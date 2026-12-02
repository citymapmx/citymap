// Arranque con menos peticiones (A9/A10/A11, 21 nov 2026): la primera
// visita a "/" cargaba la ciudad entera (~16-18 peticiones) además del
// muro, eventos/experiencias se pedían 2 veces en frío, y «Explora por
// ciudad» disparaba 80 HEAD en cada montaje.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  shouldSkipCityLoadOnRoot,
  readCachedPopCounts,
  savePopCounts,
  isPlainRootWithSavedCity,
  POP_COUNTS_KEY,
  POP_COUNTS_TTL_MS,
} from '../lib/arranque.js';
import { useDataStore } from '../store/useDataStore.js';
import { sb } from '../lib/supabase.js';
import { METRO_ZONES, updateMetroZones } from '../lib/utils.js';

const makeStorage = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    _map: m,
  };
};

describe('A9: en "/" sin ciudad guardada no se carga la ciudad', () => {
  it('salta loadData en la primera visita plana a "/"', () => {
    expect(shouldSkipCityLoadOnRoot({ citySlugIsDefault: true, pathname: '/', hasDeepLink: false })).toBe(true);
  });

  it('no salta con ciudad guardada', () => {
    expect(shouldSkipCityLoadOnRoot({ citySlugIsDefault: false, pathname: '/', hasDeepLink: false })).toBe(false);
  });

  it('no salta fuera de "/"', () => {
    expect(shouldSkipCityLoadOnRoot({ citySlugIsDefault: true, pathname: '/guadalajara', hasDeepLink: false })).toBe(false);
  });

  it('no salta con enlace profundo (?b=, ?ev=, ?vista=...)', () => {
    expect(shouldSkipCityLoadOnRoot({ citySlugIsDefault: true, pathname: '/', hasDeepLink: true })).toBe(false);
  });
});

describe('A11: conteos de popularidad con caché de 6 h', () => {
  let storage;
  beforeEach(() => {
    storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('guarda y lee los conteos', () => {
    const counts = { guadalajara: { biz: 10, ev: 5, total: 15 } };
    savePopCounts(counts);
    expect(readCachedPopCounts()).toEqual(counts);
  });

  it('caducan pasadas 6 h', () => {
    const counts = { guadalajara: { biz: 10, ev: 5, total: 15 } };
    storage.setItem(POP_COUNTS_KEY, JSON.stringify({ savedAt: Date.now() - POP_COUNTS_TTL_MS - 1000, counts }));
    expect(readCachedPopCounts()).toBeNull();
  });

  it('un valor roto no rompe el arranque', () => {
    storage.setItem(POP_COUNTS_KEY, 'esto no es json');
    expect(readCachedPopCounts()).toBeNull();
  });

  it('la visita que va a redirigir a la ciudad guardada no pide conteos', () => {
    expect(isPlainRootWithSavedCity('/', '', '', 'guadalajara')).toBe(true);
  });

  it('con query, hash, otra ruta o sin ciudad guardada sí se piden', () => {
    expect(isPlainRootWithSavedCity('/', '?vista=eventos', '', 'guadalajara')).toBe(false);
    expect(isPlainRootWithSavedCity('/', '', '#algo', 'guadalajara')).toBe(false);
    expect(isPlainRootWithSavedCity('/guadalajara', '', '', 'guadalajara')).toBe(false);
    expect(isPlainRootWithSavedCity('/', '', '', null)).toBe(false);
  });
});

describe('A10: eventos/experiencias en arranque en frío (revertido 2 dic 2026, rendimiento gama baja)', () => {
  const CITIES = [
    { slug: 'guadalajara', name: 'Guadalajara', state: 'Jalisco', lat: 20.6597, lng: -103.3496 },
    { slug: 'zapopan', name: 'Zapopan', state: 'Jalisco;guadalajara', lat: 20.7214, lng: -103.3918 },
    { slug: 'tlaquepaque', name: 'Tlaquepaque', state: 'Jalisco;guadalajara', lat: 20.64, lng: -103.31 },
  ];
  let get;
  let storage;

  beforeEach(() => {
    storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
    Object.keys(METRO_ZONES).forEach((k) => delete METRO_ZONES[k]);
    useDataStore.setState({
      dbReady: false, homeCoreCity: null, homeCoreError: false,
      mapPinsCity: null, cityPins: [], cityPinsCity: null,
      timeBasedBiz: [], timeBasedBizCity: null,
      cities: [], events: [], experiences: [],
    });
    get = vi.spyOn(sb, 'get').mockImplementation(async (table) => {
      if (table === 'cities') return CITIES;
      return [];
    });
    vi.spyOn(sb, 'rpc').mockResolvedValue([]);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  const eventCalls = () => get.mock.calls.filter(([t]) => t === 'events');
  const expCalls = () => get.mock.calls.filter(([t]) => t === 'experiences');

  // D2 (2 dic 2026, rendimiento gama baja): A10 se revierte en frío.
  // El serial de A10 dejaba ~1 s muerto antes de que empezara ninguna
  // descarga grande (el hueco hero → listas del Android de Jonathan).
  // Ahora el early fetch sale en frío, estrecho, y el refetch de zona
  // cubre la zona ancha: 2 consultas en la primera carga en frío, con
  // el estado final igual al de antes (eventos de toda la zona).
  it('en frío: el early fetch sale estrecho y el refetch de zona completa (2 consultas, estado final con la zona)', async () => {
    const gdlEvent = { id: 'ev-gdl', title: 'GDL', date: '2027-06-20', status: 'approved', city_slug: 'guadalajara' };
    const zapEvent = { id: 'ev-zap', title: 'ZAP', date: '2027-06-21', status: 'approved', city_slug: 'zapopan' };
    get.mockImplementation(async (table, query = '') => {
      if (table === 'cities') return CITIES;
      if (table === 'events') return query.includes('zapopan') ? [gdlEvent, zapEvent] : [gdlEvent];
      if (table === 'experiences') return [];
      return [];
    });
    await useDataStore.getState().loadData('guadalajara');
    const ev = eventCalls();
    expect(ev).toHaveLength(2);
    // La primera salió estrecha (antes de que resolvieran las ciudades)
    // y la segunda ya con la zona metropolitana.
    expect(ev[0][1]).not.toContain('zapopan');
    expect(ev[1][1]).toContain('zapopan');
    expect(ev[1][1]).toContain('tlaquepaque');
    expect(expCalls()).toHaveLength(2);
    // El estado final es el mismo que con A10: eventos de toda la zona.
    expect(useDataStore.getState().events.map((e) => e.id).sort()).toEqual(['ev-gdl', 'ev-zap']);
  });

  it('en caliente (ciudades en caché): el paralelo se mantiene y tampoco se repite', async () => {
    useDataStore.setState({ cities: CITIES });
    updateMetroZones(CITIES);
    await useDataStore.getState().loadData('guadalajara');
    const ev = eventCalls();
    expect(ev).toHaveLength(1);
    expect(ev[0][1]).toContain('zapopan');
    expect(expCalls()).toHaveLength(1);
  });
});
