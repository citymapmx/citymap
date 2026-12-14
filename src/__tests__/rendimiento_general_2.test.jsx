// Rendimiento general 2 (14 dic 2026, Jonathan 13 dic 22:01:
// «Necesito un buen análisis, todo en general lo estoy sintiendo
// más lento», Notificaciones se queda en «Cargando actividad...»,
// «Al cambiar la ciudad también se siente pesado»).
//
// Medido en vivo el 14 dic 2026 (anon, desde la VM; en el teléfono
// la latencia cambia pero el orden de magnitud manda):
// - Cada consulta a Supabase: ~0,6–1,1 s. La oleada de ciudad son
//   ~13 consultas y se repetía ENTERA al volver a una ciudad
//   visitada un minuto antes, aunque todo siguiera en caché.
//   Eventos GDL zona: 103 filas, 24,6 KB gzip. cityPins GDL: 270
//   filas, 40 KB gzip. categories/city_categories/favoritos
//   globales se re-descargaban en cada cambio sin depender de la
//   ciudad.
// - Notificaciones: 3 fuentes en paralelo + 4ª en serie (negocio
//   de cada pedido), timeout de 15 s por fuente y sin caché: con
//   la red colgada, «Cargando actividad...» hasta ~30 s. Además no
//   renovaba el token (401 en silencio con la app viva horas).
// - Admin: progresivo desde #739, pero al abrir descargaba las 13
//   tablas (277 KB cable / 1,66 MB JSON del 13 dic) aunque Inicio
//   no lee ninguna; Panel descargaba la actividad dos veces
//   (90 días + historia completa).
// - Splash de ciudad: sondeo cada 300 ms + timer de salida de
//   100 ms = hasta 400 ms de pantalla negra con todo ya listo.
//   El mínimo de 600 ms y el tope de 3 s NO se tocan.
// - Bundle de arranque (build 14 dic): index 76 KB gzip + react
//   59 + App 53 + HomeView 56 + useDataStore 28 ≈ 272 KB gzip.
//   Aurora, cristal y pines con easing intactos.
import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  loadAdminNotifItems,
  readCachedAdminNotifs,
  writeCachedAdminNotifs,
  ADMIN_NOTIFS_CACHE_KEY,
  ADMIN_NOTIFS_TIMEOUT_MS,
} from '../lib/adminNotifs.js';
import { missingAdminTables, ADMIN_TAB_TABLES } from '../lib/adminLoad.js';
import { useDataStore, GLOBAL_TABLES_FRESH_MS, CITY_WAVE_FRESH_MS } from '../store/useDataStore.js';
import { sb } from '../lib/supabase.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const fakeStorage = (initial = {}) => {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
};

describe('notificaciones: caché, progresivo y sin 4ª ronda en serie', () => {
  it('la caché guarda solo lo que la lista pinta y se lee con fechas', () => {
    const storage = fakeStorage();
    writeCachedAdminNotifs([
      { id: 'o_1', type: 'order', title: 'Pedido por WhatsApp', desc: 'Tacos', city: 'tepic', date: new Date('2026-12-13T20:00:00Z'), raw: { secreto: 1 } },
    ], storage);
    const cached = readCachedAdminNotifs(storage);
    expect(cached).toHaveLength(1);
    expect(cached[0].desc).toBe('Tacos');
    expect(cached[0].date).toEqual(new Date('2026-12-13T20:00:00Z'));
    expect(storage.getItem(ADMIN_NOTIFS_CACHE_KEY)).not.toContain('secreto');
    expect(readCachedAdminNotifs(fakeStorage({ [ADMIN_NOTIFS_CACHE_KEY]: 'roto' }))).toEqual([]);
  });

  it('el negocio del pedido viene embebido: 3 consultas, no 4', async () => {
    const calls = [];
    const fakeSb = {
      get: vi.fn(async (table, params, timeoutMs) => {
        calls.push({ table, params, timeoutMs });
        if (table === 'analytics') {
          return [{ id: 'a1', biz_id: 'b1', city_slug: 'tepic', created_at: '2026-12-13T20:00:00Z', businesses: { name: 'Tacos', city_slug: 'tepic' } }];
        }
        return [];
      }),
    };
    const partials = [];
    const items = await loadAdminNotifItems(fakeSb, { onPartial: (rows) => partials.push(rows.length) });
    expect(calls).toHaveLength(3);
    expect(calls.every((c) => c.timeoutMs === ADMIN_NOTIFS_TIMEOUT_MS)).toBe(true);
    expect(calls.find((c) => c.table === 'analytics').params).toContain('businesses(name,city_slug)');
    expect(items[0].desc).toBe('Tacos');
    // Publicó parciales por fuente antes de terminar.
    expect(partials.length).toBeGreaterThan(0);
  });

  it('sin negocio embebido ni en recientes, la 4ª consulta es el respaldo', async () => {
    const calls = [];
    const fakeSb = {
      get: vi.fn(async (table, params) => {
        calls.push({ table, params });
        if (table === 'analytics') {
          return [{ id: 'a1', biz_id: 'b9', city_slug: 'tepic', created_at: '2026-12-13T20:00:00Z', businesses: null }];
        }
        if (params.includes('id=in.(b9)')) return [{ id: 'b9', name: 'Respaldo', city_slug: 'tepic' }];
        return [];
      }),
    };
    const items = await loadAdminNotifItems(fakeSb, { sinceIso: '2026-12-13T00:00:00.000Z' });
    expect(calls).toHaveLength(4);
    expect(items[0].desc).toBe('Respaldo');
  });

  it('si fallan las tres fuentes lanza (error visible), no lista vacía mintiendo', async () => {
    const fakeSb = { get: vi.fn(async () => { throw new Error('red colgada'); }) };
    await expect(loadAdminNotifItems(fakeSb, { sinceIso: '2026-12-12T00:00:00.000Z' })).rejects.toThrow('No se pudo cargar la actividad');
  });

  it('si falla una fuente, las demás pintan', async () => {
    const fakeSb = {
      get: vi.fn(async (table) => {
        if (table === 'profiles') throw new Error('401');
        if (table === 'businesses') return [{ id: 'b1', name: 'Nuevo', category: 'tacos', status: 'approved', city_slug: 'tepic', created_at: '2026-12-13T20:00:00Z' }];
        return [];
      }),
    };
    const items = await loadAdminNotifItems(fakeSb, { sinceIso: '2026-12-11T00:00:00.000Z' });
    expect(items).toHaveLength(1);
    expect(items[0].desc).toBe('Nuevo (tacos)');
  });

  it('la pantalla pinta la caché, renueva sesión y ofrece reintento', () => {
    const src = read('../components/AdminNotifs.jsx');
    expect(src).toContain('readCachedAdminNotifs()');
    expect(src).toContain('sb.ensureFreshSession');
    expect(src).toContain('onPartial');
    expect(src).toContain('Reintentar');
    expect(src).toContain('No se pudo cargar la actividad.');
    const hook = read('../hooks/useAdminNotifUnread.js');
    expect(hook).toContain('sb.ensureFreshSession');
    expect(hook).toContain("endsWith('/admin_notifs')");
  });
});

describe('admin por pestaña: solo se descarga lo que se abre', () => {
  it('Inicio y Push no piden ninguna tabla', () => {
    expect(missingAdminTables('welcome', new Set())).toEqual([]);
    expect(missingAdminTables('push', new Set())).toEqual([]);
  });

  it('cada pestaña pide solo las suyas y no repite las ya pedidas', () => {
    expect(missingAdminTables('biz', new Set())).toEqual(ADMIN_TAB_TABLES.biz);
    expect(missingAdminTables('biz', new Set(['businesses', 'cities']))).toEqual(['categories', 'city_categories']);
    expect(missingAdminTables('biz', new Set(ADMIN_TAB_TABLES.biz))).toEqual([]);
    expect(missingAdminTables('cities', new Set())).toEqual(['cities']);
  });

  it('Panel cubre analytics con la historia completa, sin descargar los 90 días antes', () => {
    const missing = missingAdminTables('dashboard', new Set());
    expect(missing).toContain('analytics-all');
    expect(missing).not.toContain('analytics');
  });

  it('AdminPanel ya no descarga las 13 tablas al montar', () => {
    const panel = read('../components/AdminPanel.jsx');
    expect(panel).not.toContain('useEffect(() => { load(); }, []);');
    expect(panel).toContain('missingAdminTables(tab, requestedTablesRef.current)');
    expect(panel).toContain('const tabLoading = !isAdminTabReady(tab, loadedTables);');
  });
});

describe('cambio de ciudad: frescura en sesión', () => {
  it('TTL acotados: globales 5 min, oleada de ciudad 3 min', () => {
    expect(GLOBAL_TABLES_FRESH_MS).toBe(5 * 60 * 1000);
    expect(CITY_WAVE_FRESH_MS).toBe(3 * 60 * 1000);
  });

  it('volver a una ciudad recién cargada no re-dispara la oleada; loadData() sin ciudad sí revalida', () => {
    const store = read('../store/useDataStore.js');
    expect(store).toContain('fastPathTaken && cityOverride && prevCity && prevCity !== rawTarget && isFreshAt(cityWaveLoadedAt.get(rawTarget)');
    expect(store).toContain('const reuseGlobals = Boolean(cityOverride);');
    // Selects recortados de las globales (antes select=*).
    expect(store).toContain('categories", "?select=slug,name,icon,img_url,subtitle,sort_order'); // sin emoji: no existe en categories (400 en vivo, 14 dic)
    expect(store).toContain('city_categories", "?select=city_slug,category_slug"');
  });

  it('refreshCities reusa las ciudades frescas y el Admin puede forzar', async () => {
    const get = vi.spyOn(sb, 'get').mockResolvedValue([
      { slug: 'tepic', name: 'Tepic', state: 'Nayarit' },
    ]);
    try {
      const first = await useDataStore.getState().refreshCities(true);
      expect(first).toHaveLength(1);
      const callsAfterFirst = get.mock.calls.length;
      const second = await useDataStore.getState().refreshCities();
      expect(second).toEqual(first);
      expect(get.mock.calls.length).toBe(callsAfterFirst);
      await useDataStore.getState().refreshCities(true);
      expect(get.mock.calls.length).toBe(callsAfterFirst + 1);
    } finally {
      get.mockRestore();
    }
    const citiesTab = read('../components/admin/AdminCitiesTab.jsx');
    expect(citiesTab).toContain('refreshCities(true)');
  });
});

describe('splash de ciudad sin tiempos muertos', () => {
  it('sondeo de 100 ms acotado al splash y salida sin timer extra; mínimo/tope intactos', () => {
    const src = read('../components/CityArrivalSplash.jsx');
    expect(src).toContain('setInterval(inspect, 100)');
    expect(src).not.toContain('exitTimer');
    const lib = read('../lib/homeReadiness.js');
    expect(lib).toContain('SPLASH_MINIMUM_MS = 600');
    expect(lib).toContain('SPLASH_MAX_WAIT_MS = 3000');
  });
});
