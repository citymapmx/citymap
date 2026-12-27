import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  aggregateSiteAnalytics,
  analyticsOptedOut,
  buildSiteEvent,
  createAnalyticsQueue,
  createSearchTermSettler,
  createSiteAnalyticsSender,
  groupSearchChains,
  SEARCH_SETTLE_MS,
  exitKindFromUrl,
  normalizeSearchTerm,
  sectionFromPath,
} from '../lib/siteAnalytics.js';
import { ADMIN_TAB_TABLES, isAdminTabReady, missingAdminTables, resolveAdminTab } from '../lib/adminLoad.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('analítica propia: normalización de búsquedas', () => {
  it('agrupa acentos, mayúsculas y espacios', () => {
    expect(normalizeSearchTerm('  Tacos   al Pástor!! ')).toBe('tacos al pastor');
    expect(normalizeSearchTerm('CAFÉ')).toBe('cafe');
  });

  it('descarta datos personales y términos inútiles', () => {
    expect(normalizeSearchTerm('escríbeme a juan@correo.com')).toBeNull();
    expect(normalizeSearchTerm('3326505110')).toBeNull();
    expect(normalizeSearchTerm('33 2650 5110')).toBeNull();
    expect(normalizeSearchTerm('https://ejemplo.com/algo')).toBeNull();
    expect(normalizeSearchTerm('ab')).toBeNull();
    expect(normalizeSearchTerm('12345')).toBeNull();
    expect(normalizeSearchTerm('')).toBeNull();
    expect(normalizeSearchTerm(null)).toBeNull();
  });

  it('recorta términos largos', () => {
    expect(normalizeSearchTerm('tacos '.repeat(30)).length).toBeLessThanOrEqual(60);
  });
});

describe('analítica propia: sección y tipo de salida (listas cerradas)', () => {
  it('la sección nunca es la ruta ni el slug', () => {
    expect(sectionFromPath('/')).toBe('inicio');
    expect(sectionFromPath('/guadalajara')).toBe('inicio');
    expect(sectionFromPath('/guadalajara/tacos-pepe')).toBe('negocio');
    expect(sectionFromPath('/guadalajara/tacos-pepe/menu')).toBe('menu');
    expect(sectionFromPath('/eventos')).toBe('eventos');
    expect(sectionFromPath('/mapa')).toBe('mapa');
    expect(sectionFromPath('/revista/un-articulo')).toBe('revista');
    expect(sectionFromPath('/cuenta')).toBe('cuenta');
  });

  it('clasifica salidas sin guardar la URL y ignora lo interno', () => {
    expect(exitKindFromUrl('https://wa.me/521234567890', 'https://citymap.mx')).toBe('whatsapp');
    expect(exitKindFromUrl('tel:+523312345678', 'https://citymap.mx')).toBe('phone');
    expect(exitKindFromUrl('https://www.ticketmaster.com.mx/evento', 'https://citymap.mx')).toBe('tickets');
    expect(exitKindFromUrl('https://www.google.com/maps/dir/?api=1', 'https://citymap.mx')).toBe('maps');
    expect(exitKindFromUrl('https://instagram.com/negocio', 'https://citymap.mx')).toBe('social');
    expect(exitKindFromUrl('https://ejemplo.com', 'https://citymap.mx')).toBe('external');
    expect(exitKindFromUrl('/guadalajara/tacos', 'https://citymap.mx')).toBeNull();
    expect(exitKindFromUrl('https://citymap.mx/guadalajara', 'https://citymap.mx')).toBeNull();
    expect(exitKindFromUrl('#arriba', 'https://citymap.mx')).toBeNull();
  });
});

describe('analítica propia: privacidad de la fila', () => {
  it('solo salen las claves de la lista blanca', () => {
    const row = buildSiteEvent('exit', {
      city: 'Guadalajara', kind: 'tickets', section: 'evento',
      url: 'https://boletos.example/123', user_id: 'u1', ip: '1.2.3.4',
      user_agent: 'Mozilla', session_id: 'abc',
    });
    expect(row).toEqual({
      biz_id: null, event_type: 'exit', city_slug: 'guadalajara',
      meta: { v: 1, kind: 'tickets', section: 'evento' },
    });
    expect(JSON.stringify(row)).not.toContain('boletos.example');
    expect(JSON.stringify(row)).not.toContain('u1');
  });

  it('rechaza tipos desconocidos y búsquedas personales', () => {
    expect(buildSiteEvent('pageview', { city: 'tepic' })).toBeNull();
    expect(buildSiteEvent('search', { city: 'tepic', term: 'a@b.com' })).toBeNull();
    expect(buildSiteEvent('session_start', { city: 'TEPIC', section: 'inicio' }).city_slug).toBe('tepic');
    expect(buildSiteEvent('session_start', { city: '' }).city_slug).toBe('sin-ciudad');
  });

  it('respeta Do Not Track, GPC y bots de prueba', () => {
    expect(analyticsOptedOut({ doNotTrack: '1' })).toBe(true);
    expect(analyticsOptedOut({ globalPrivacyControl: true })).toBe(true);
    expect(analyticsOptedOut({ webdriver: true })).toBe(true);
    expect(analyticsOptedOut({})).toBe(false);
    expect(analyticsOptedOut(null)).toBe(false);
  });
});

describe('analítica propia: sender con respaldo sin columna meta', () => {
  it('con meta manda un solo lote', async () => {
    const postAnalytics = vi.fn(async () => []);
    const send = createSiteAnalyticsSender({ postAnalytics, postSearchLog: vi.fn() });
    const rows = [buildSiteEvent('session_start', { city: 'tepic', section: 'inicio' })];
    await expect(send(rows)).resolves.toEqual({ sent: 1, metaUnavailable: false });
    expect(postAnalytics).toHaveBeenCalledTimes(1);
    expect(postAnalytics.mock.calls[0][0][0].meta).toEqual({ v: 1, section: 'inicio' });
  });

  it('sin meta reintenta sin detalle y las búsquedas van a search_logs', async () => {
    const calls = [];
    const postAnalytics = vi.fn(async (rows) => {
      calls.push(rows);
      if (rows.some((r) => r.meta)) throw new Error("Could not find the 'meta' column of 'analytics' in the schema cache");
      return [];
    });
    const postSearchLog = vi.fn(async () => []);
    const send = createSiteAnalyticsSender({ postAnalytics, postSearchLog });
    const rows = [
      buildSiteEvent('session_start', { city: 'tepic', section: 'inicio' }),
      buildSiteEvent('search', { city: 'tepic', term: 'Tacos', section: 'inicio' }),
      buildSiteEvent('exit', { city: 'tepic', kind: 'whatsapp', section: 'negocio' }),
    ];
    const result = await send(rows);
    expect(result).toEqual({ sent: 3, metaUnavailable: true });
    expect(calls[1]).toEqual([
      { biz_id: null, event_type: 'session_start', city_slug: 'tepic' },
      { biz_id: null, event_type: 'exit', city_slug: 'tepic' },
    ]);
    expect(postSearchLog).toHaveBeenCalledWith([{ query: 'tacos', city_slug: 'tepic' }]);
    // Ya detectado: el siguiente lote no vuelve a intentar con meta.
    await send([buildSiteEvent('session_end', { city: 'tepic', section: 'mapa' })]);
    expect(calls[calls.length - 1][0].meta).toBeUndefined();
  });

  it('un fallo de red es silencioso y no reintenta', async () => {
    const postAnalytics = vi.fn(async () => { throw new Error('Failed to fetch'); });
    const send = createSiteAnalyticsSender({ postAnalytics, postSearchLog: vi.fn() });
    await expect(send([buildSiteEvent('session_start', { city: 'tepic' })]))
      .resolves.toEqual({ sent: 0, metaUnavailable: false });
    expect(postAnalytics).toHaveBeenCalledTimes(1);
  });
});

describe('analítica propia: cola en lote con tope', () => {
  it('junta eventos y manda un solo lote al vaciar', async () => {
    const send = vi.fn(async () => {});
    let timerFn = null;
    const queue = createAnalyticsQueue({
      send, flushMs: 4000,
      setTimer: (fn) => { timerFn = fn; return 1; },
      clearTimer: () => {},
    });
    queue.enqueue(buildSiteEvent('session_start', { city: 'tepic' }));
    queue.enqueue(buildSiteEvent('exit', { city: 'tepic', kind: 'phone', section: 'negocio' }));
    expect(send).not.toHaveBeenCalled();
    expect(queue.pending()).toBe(2);
    timerFn();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toHaveLength(2);
  });

  it('respeta el tope de eventos por sesión', () => {
    const queue = createAnalyticsQueue({ send: vi.fn(async () => {}), maxPerSession: 2, setTimer: () => 1, clearTimer: () => {} });
    expect(queue.enqueue(buildSiteEvent('exit', { city: 'tepic', kind: 'phone' }))).toBe(true);
    expect(queue.enqueue(buildSiteEvent('exit', { city: 'tepic', kind: 'phone' }))).toBe(true);
    expect(queue.enqueue(buildSiteEvent('exit', { city: 'tepic', kind: 'phone' }))).toBe(false);
  });
});

describe('analítica propia: agregación para Admin', () => {
  const now = new Date('2026-12-14T12:00:00');
  const row = (event_type, city_slug, created_at, meta) => ({ event_type, city_slug, created_at, meta });
  const rows = [
    row('session_start', 'guadalajara', '2026-12-14T09:00:00', { v: 1, section: 'inicio' }),
    row('session_start', 'guadalajara', '2026-12-13T09:00:00', { v: 1, section: 'inicio' }),
    row('session_start', 'tepic', '2026-12-14T10:00:00', { v: 1, section: 'eventos' }),
    row('session_start', 'tepic', '2026-11-01T10:00:00', { v: 1, section: 'inicio' }),
    row('search', 'guadalajara', '2026-12-14T09:05:00', { v: 1, term: 'Tacos al pastor', section: 'inicio' }),
    row('search', 'guadalajara', '2026-12-14T09:06:00', { v: 1, term: 'tacos al pástor', section: 'inicio' }),
    row('exit', 'guadalajara', '2026-12-14T09:10:00', { v: 1, kind: 'tickets', section: 'evento' }),
    row('exit', 'tepic', '2026-12-14T09:11:00', {}),
    row('session_end', 'guadalajara', '2026-12-14T09:20:00', { v: 1, section: 'negocio' }),
    row('whatsapp', 'guadalajara', '2026-12-14T09:12:00', null),
    row('menu_order', 'tepic', '2026-12-14T09:13:00', null),
    row('view', 'guadalajara', '2026-12-14T09:14:00', null),
  ];
  const searchLogs = [
    { query: 'Birria', city_slug: 'tepic', created_at: '2026-12-14T08:00:00' },
    { query: 'juan@correo.com', city_slug: 'tepic', created_at: '2026-12-14T08:01:00' },
  ];

  it('hoy: visitas, ciudad, búsquedas top, salidas y última sección', () => {
    const s = aggregateSiteAnalytics(rows, searchLogs, 'today', now);
    expect(s.visits).toBe(2);
    expect(s.byCity).toEqual([
      { key: 'guadalajara', count: 1 },
      { key: 'tepic', count: 1 },
    ]);
    expect(s.searches).toBe(3);
    expect(s.topSearches[0]).toEqual({ key: 'tacos al pastor', count: 2 });
    // exit boletos + exit sin detalle + whatsapp legacy + pedido menú.
    expect(s.exits).toBe(4);
    expect(s.exitsByKind).toContainEqual({ key: 'tickets', count: 1 });
    expect(s.exitsByKind).toContainEqual({ key: 'whatsapp', count: 1 });
    expect(s.exitsByKind).toContainEqual({ key: 'unknown', count: 1 });
    expect(s.lastSections).toEqual([{ key: 'negocio', count: 1 }]);
    expect(s.byDay).toHaveLength(1);
  });

  it('7 días incluye ayer y 30 días no resucita noviembre', () => {
    expect(aggregateSiteAnalytics(rows, [], '7', now).visits).toBe(3);
    expect(aggregateSiteAnalytics(rows, [], '30', now).visits).toBe(3);
    expect(aggregateSiteAnalytics(rows, [], '7', now).byDay).toHaveLength(7);
  });

  it('sin datos devuelve ceros, no rompe', () => {
    const s = aggregateSiteAnalytics([], [], '7', now);
    expect(s.visits).toBe(0);
    expect(s.topSearches).toEqual([]);
    expect(aggregateSiteAnalytics(null, null, 'today', now).exits).toBe(0);
  });
});

describe('analítica propia: cableado', () => {
  it('App mide en ocioso, en lote y sin bloquear el arranque', () => {
    const app = read('../App.jsx');
    expect(app).toContain("from './lib/siteAnalytics.js'");
    expect(app).toContain('requestIdleCallback(fire, { timeout: 3000 })');
    expect(app).toContain('createAnalyticsQueue');
    expect(app).toContain('keepalive: true');
    expect(app).toContain('analyticsOptedOut');
    expect(app).toContain('data-cg-admin');
    // La búsqueda se anota solo asentada (4 s), no por pausa corta.
    expect(app).toContain('createSearchTermSettler');
    expect(app).not.toContain('}, 1500);\n  }, [search, activeCity]);');
  });

  it('vive arriba de Actividad fusionada, perezosa y sin descargar al entrar al Admin', () => {
    // La pestaña «📈 Visitas» se fusionó en «📊 Actividad»: el id
    // viejo redirige y la sección pide las tablas de negocios.
    expect(resolveAdminTab('site-analytics')).toBe('activity');
    expect(ADMIN_TAB_TABLES['site-analytics']).toBeUndefined();
    expect(missingAdminTables('site-analytics', new Set())).toEqual(['businesses', 'analytics']);
    expect(isAdminTabReady('site-analytics', new Set())).toBe(false);
    const panel = read('../components/AdminPanel.jsx');
    expect(panel).toContain("lazyWithTimeout(() => import('./admin/AdminSiteAnalyticsTab.jsx'))");
    expect(panel).toContain('["activity", "📊 Actividad"]');
    expect(panel).not.toContain('["site-analytics", "📈 Visitas"]');
    const tab = read('../components/admin/AdminSiteAnalyticsTab.jsx');
    expect(tab).toContain('aggregateSiteAnalytics');
    expect(tab).toContain('Reintentar');
    expect(tab).toContain('Todavía no hay datos');
  });
});

describe('analítica propia: captura solo del término asentado', () => {
  function fakeSettler() {
    const settled = [];
    let timerFn = null;
    const settler = createSearchTermSettler({
      onSettle: (term, city) => settled.push([term, city]),
      setTimer: (fn) => { timerFn = fn; return 1; },
      clearTimer: () => { timerFn = null; },
    });
    return { settled, settler, fire: () => { const fn = timerFn; timerFn = null; fn?.(); }, hasTimer: () => timerFn !== null };
  }

  it('teclear despacio no deja prefijos: cada tecla reinicia el reloj', () => {
    const { settled, settler, fire } = fakeSettler();
    expect(SEARCH_SETTLE_MS).toBe(4000);
    for (const partial of ['eag', 'eagle', 'eagle point', 'eagle point 161 city road']) {
      settler.offer(partial, 'londres');
    }
    expect(settled).toEqual([]);
    fire();
    expect(settled).toEqual([['eagle point 161 city road', 'londres']]);
  });

  it('una vez por término y ciudad; borrar cancela el pendiente', () => {
    const { settled, settler, fire, hasTimer } = fakeSettler();
    settler.offer('tacos', 'tepic');
    fire();
    settler.offer('tacos', 'tepic');
    expect(hasTimer()).toBe(false);
    settler.offer('birria', 'tepic');
    settler.offer('', 'tepic');
    expect(hasTimer()).toBe(false);
    fire();
    expect(settled).toEqual([['tacos', 'tepic']]);
  });

  it('al salir (flush) se anota el término final visible, no se pierde', () => {
    const { settled, settler } = fakeSettler();
    settler.offer('south bank centre', 'londres');
    expect(settler.flush()).toBe(true);
    expect(settled).toEqual([['south bank centre', 'londres']]);
    expect(settler.flush()).toBe(false);
  });
});

describe('analítica propia: cadenas de tecleo en el Admin', () => {
  const base = new Date('2026-12-27T12:00:00').getTime();
  const ev = (term, seconds, city = 'londres') => ({ term, city, t: base + seconds * 1000 });

  it('la captura de Jonathan se lee como 3 búsquedas, no 16', () => {
    const events = [
      // Cadena Southbank con typos y retrocesos.
      ev('south', 0), ev('south bank', 8), ev('south bank centre', 20),
      ev('south bs', 35), ev('southbankcentrr', 50), ev('southbank', 65),
      // La misma búsqueda leída otra vez, ya asentada.
      ev('southbank', 600),
      // Cadena Eagle Point, pausa por pausa.
      ev('eag', 1200), ev('eagle', 1210), ev('eagle point', 1225),
      ev('eagle point 161', 1240), ev('eagle point 161 cit', 1255),
      ev('eagle point 161 city', 1270), ev('eagle point 161 city road', 1290),
      // Transporte incompleto.
      ev('tra', 1800), ev('transporte a', 1815),
    ];
    const grouped = groupSearchChains(events);
    expect(Object.fromEntries(grouped)).toEqual({
      'south bank centre': 2,
      'eagle point 161 city road': 1,
      'transporte a': 1,
    });
  });

  it('no fusiona búsquedas legítimas distintas que comparten prefijo', () => {
    const events = [
      ev('tacos', 0, 'guadalajara'),
      ev('tacos al pastor', 3600, 'guadalajara'), // una hora después
      ev('tacos de birria', 3700, 'guadalajara'),
      ev('tacos', 3800, 'tepic'), // otra ciudad
      ev('pizza', 3900, 'guadalajara'),
      ev('pizza hut', 7200, 'guadalajara'),
    ];
    expect(Object.fromEntries(groupSearchChains(events))).toEqual({
      tacos: 2,
      'tacos al pastor': 1,
      'tacos de birria': 1,
      pizza: 1,
      'pizza hut': 1,
    });
  });

  it('el término exacto repetido cuenta otra vez', () => {
    const events = [ev('birria', 0, 'tepic'), ev('birria', 30, 'tepic')];
    expect(groupSearchChains(events).get('birria')).toBe(2);
  });

  it('aggregateSiteAnalytics agrupa el histórico y el total no se infla', () => {
    const now = new Date('2026-12-27T14:00:00');
    const row = (term, seconds) => ({
      event_type: 'search', city_slug: 'londres',
      created_at: new Date(base + seconds * 1000).toISOString(),
      meta: { v: 1, term, section: 'inicio' },
    });
    const rows = [row('eag', 0), row('eagle', 10), row('eagle point', 25), row('eagle point 161 city road', 60)];
    const s = aggregateSiteAnalytics(rows, [], 'today', now);
    expect(s.searches).toBe(1);
    expect(s.topSearches).toEqual([{ key: 'eagle point 161 city road', count: 1 }]);
  });
});
