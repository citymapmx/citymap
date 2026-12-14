// Auditoría de regresiones 14 dic 2026 (Jonathan 00:50: «Más lenta
// con muchos Bugs, ahorita me apareció un mensaje que no pudo
// encontrar los datos y me iba mostrar lo guardado»).
//
// Causa raíz del mensaje: #741 recortó el select de categories e
// incluyó `emoji`, columna que NO existe en categories (verificado
// en vivo contra PostgREST: 400 42703 «column categories.emoji
// does not exist», en cada arranque y cambio de ciudad; sin emoji
// responde 200 con 14 filas). Ese fallo marcaba coreError →
// dbError → toast «Problema de conexión o base de datos. Mostrando
// info guardada.» en uso normal, dejaba las categorías sin
// refrescar y cityWaveLoadedAt sin marcar, así que la oleada de
// ciudad se repetía entera (mensaje y lentitud: mismo bug).
//
// Arreglos cubiertos aquí:
// 1. Select de categories sin emoji.
// 2. dbError solo si TODAS las fuentes core fallan; una tabla que
//    falla con las demás bien se queda con su caché en silencio.
// 3. El núcleo (banners/categorías/ciudades) no espera pines ni
//    favoritos globales; experiences no espera rifas/promos/cupones.
// 4. Admin: analytics-all no se descarga dos veces a la vez y una
//    tabla que falla se reintenta al volver a su pestaña.
// 5. Póster deportivo: objeto cacheado por título (memo efectivo)
//    y un solo drop-shadow por escudo en tarjeta/mini; ficha y
//    compartir conservan el doble. Peso medido en vivo 14 dic:
//    escudo 200contain mediana 7,6 KB (original 28,3 KB, 400contain
//    15,0 KB); tarjeta de listado ≈15 KB de escudos, menos que una
//    foto de tarjeta (400/800w).
import fs from 'node:fs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import React from 'react';
import { useDataStore, isCoreDataFailure } from '../store/useDataStore.js';
import { sb } from '../lib/supabase.js';
import { sportsPosterForEvent } from '../lib/sportsEvent.js';
import SportsEventPoster from '../components/events/SportsEventPoster.jsx';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const CITIES = [{ slug: 'tepic', name: 'Tepic', state: 'Nayarit', lat: 21.5, lng: -104.9 }];

describe('mensaje «Mostrando info guardada»: causa raíz y silencio en uso normal', () => {
  it('el select de categories no pide emoji (columna inexistente, 400 en vivo)', () => {
    const store = read('../store/useDataStore.js');
    expect(store).toContain('categories", "?select=slug,name,icon,img_url,subtitle,sort_order');
    expect(store).not.toContain('icon,emoji,img_url');
  });

  it('isCoreDataFailure: solo si fallan todas las fuentes core', () => {
    expect(isCoreDataFailure([null, null, null, null])).toBe(true);
    expect(isCoreDataFailure([null, [], [], CITIES])).toBe(false);
    expect(isCoreDataFailure([[], null, [], []])).toBe(false);
    expect(isCoreDataFailure([[], [], [], []])).toBe(false);
    expect(isCoreDataFailure([])).toBe(false);
  });
});

describe('loadData: una tabla core que falla no marca dbError; todas sí', () => {
  let storage;
  beforeEach(() => {
    useDataStore.setState({
      events: [], experiences: [], banners: [], promos: [], coupons: [],
      mapPins: [], cityPins: [], cityPinsCity: null, mapPinsCity: null,
      initialBizCount: null, dbReady: false, dbError: false,
      homeCoreCity: null, homeSecondaryCity: null, homeCoreError: false,
      homeSecondaryError: false, homeCacheAvailable: false, cities: [],
    });
    storage = new Map([['cg_city_slug', 'tepic']]);
    vi.stubGlobal('localStorage', {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('categories falla (como el 400 de emoji) y lo demás llega: dbError queda en false', async () => {
    const getSpy = vi.spyOn(sb, 'get').mockImplementation(async (table) => {
      if (table === 'categories') throw new Error('column categories.emoji does not exist');
      if (table === 'cities') return CITIES;
      return [];
    });
    const rpc = vi.spyOn(sb, 'rpc').mockResolvedValue([]);
    try {
      await useDataStore.getState().loadData('tepic');
      const s = useDataStore.getState();
      expect(s.dbReady).toBe(true);
      expect(s.dbError).toBe(false);
      expect(s.homeCoreCity).toBe('tepic');
    } finally { getSpy.mockRestore(); rpc.mockRestore(); }
  });

  it('sin red (todo falla): dbError true, el aviso de lo guardado es verdad', async () => {
    const getSpy = vi.spyOn(sb, 'get').mockImplementation(async () => { throw new Error('Failed to fetch'); });
    const rpc = vi.spyOn(sb, 'rpc').mockRejectedValue(new Error('Failed to fetch'));
    try {
      // Sin ciudad explícita: no se reusan las globales frescas en
      // sesión del test anterior, todo sale a la red y todo falla.
      await useDataStore.getState().loadData();
      const s = useDataStore.getState();
      expect(s.dbError).toBe(true);
      expect(s.dbReady).toBe(true);
    } finally { getSpy.mockRestore(); rpc.mockRestore(); }
  });

  it('el núcleo no espera pines ni favoritos; experiences no espera rifas/promos/cupones', () => {
    const store = read('../store/useDataStore.js');
    expect(store).toContain('const [bn, ca, cc, ci] = await Promise.all([pBanners, pCats, pCityCats, pCities]);');
    expect(store).not.toContain('pCities, pFavs, pPins]');
    expect(store).toContain("publishSecondary('experiences', 'ex', rows)");
  });
});

describe('Admin: sin descarga duplicada de actividad y reintento tras fallo', () => {
  it('load() deduplica en vuelo y un fallo no deja la tabla como pedida', () => {
    const panel = read('../components/AdminPanel.jsx');
    expect(panel).toContain('inFlightTablesRef');
    expect(panel).toContain('requestedTablesRef.current.delete(t);');
    // El doble disparo de Panel sigue existiendo (efecto por pestaña
    // + efecto dashboard) pero comparte una sola descarga.
    expect(panel).toContain('missingAdminTables(tab, requestedTablesRef.current)');
    expect(panel).toContain('if (tab === "dashboard" && !analyticsFullRef.current) load("analytics-all");');
  });
});

describe('póster deportivo: peso y render en listado', () => {
  const ev = { title: 'Chivas vs América — Clausura 2027', event_category: 'Deportes' };

  it('mismo título devuelve el mismo objeto (memo del póster efectivo)', () => {
    const a = sportsPosterForEvent(ev);
    const b = sportsPosterForEvent({ ...ev });
    expect(a).toBe(b);
    expect(a.home.crestUrl).toContain('/escudos/chivas.webp');
    // Con foto elegida no hay póster, como siempre.
    expect(sportsPosterForEvent({ ...ev, img_url: 'https://x/y.jpg' })).toBeNull();
  });

  it('tarjeta: un solo drop-shadow por escudo; ficha: el doble de la preview', () => {
    const poster = sportsPosterForEvent(ev);
    const card = renderToStaticMarkup(<SportsEventPoster poster={poster} />);
    expect(card.match(/drop-shadow/g)).toHaveLength(2); // 1 por escudo
    expect(card).toContain('loading="lazy"');
    expect(card).toContain('200w');
    const detail = renderToStaticMarkup(<SportsEventPoster poster={poster} variant="detail" />);
    expect(detail.match(/drop-shadow/g)).toHaveLength(4); // 2 por escudo
    // Los rayos sutiles siguen en ambas (diseño elegido intacto).
    expect(card).toContain('data-sports-sunburst');
    expect(detail).toContain('data-sports-sunburst');
  });
});
