// Velocidad H2 (5 dic 2026, PR velocidad-h2) + opción A (13 dic 2026,
// Jonathan: «que se quede la información»):
// El splash no confiaba en la caché: la 2ª visita tardaba 16 s con todo
// cacheado porque homeCoreCity solo se fijaba al final de loadData, tras
// la ronda de red, aunque la restauración síncrona ya tuviera los datos.
// Fast-path: si la caché local está COMPLETA (pines + eventos +
// experiencias + ciudades) y dentro del TTL de 72 h (savedAt estampado
// por updateCityCache en cada escritura de red; las cachés viejas solo
// con savedDay se interpretan como guardadas al inicio de ese día),
// homeCoreCity se fija al restaurar, y el splash sale con lo guardado
// sin esperar la red (la red sigue refrescando en segundo plano). Antes
// vencía a medianoche: la caché completa de ayer esperaba la red tras
// el splash. NO es soltar el splash antes: sin sello, con sello de más
// de 72 h, sin pines o sin alguna sección core, no se toma el
// fast-path y todo sigue como antes (primer arranque cargando todo).
// Además homeSecondaryCity se fija desde la caché restaurada: la rueda
// de eventos y el carrusel pintan lo guardado sin esqueleto.
import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { useDataStore } from '../store/useDataStore.js';
import { sb } from '../lib/supabase.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

const todayStr = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};
const yesterdayStr = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const CITIES = [
  { slug: 'guadalajara', name: 'Guadalajara', state: 'Jalisco;zapopan', lat: 20.65, lng: -103.34, bg_image: 'guadalajara-bg-v2.webp' },
  { slug: 'zapopan', name: 'Zapopan', state: 'Jalisco;guadalajara', lat: 20.7, lng: -103.4 },
  { slug: 'tlaquepaque', name: 'Tlaquepaque', state: 'Jalisco;guadalajara', lat: 20.64, lng: -103.31 },
];

const makeStorage = (seed = {}) => {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
};

const seedCache = (storage, { savedDay, savedAt, withPins = true, events } = {}) => {
  const today = todayStr();
  const cache = {
    e: events ?? [{ id: 1, title: 'FIL Guadalajara', city_slug: 'guadalajara', date: today, status: 'approved' }],
    ex: [{ id: 10, title: 'Tour Centro', city_slug: 'guadalajara', status: 'approved' }],
    ci: CITIES,
  };
  if (savedDay !== undefined) cache.savedDay = savedDay;
  if (savedAt !== undefined) cache.savedAt = savedAt;
  storage.setItem('cg_data_guadalajara_v5', JSON.stringify(cache));
  if (withPins) {
    storage.setItem('cg_mapPins_guadalajara', JSON.stringify([
      { id: 100, name: 'Café Test', city_slug: 'guadalajara', lat: 20.65, lng: -103.34, schedule: null, social_links: null, photos: null },
    ]));
  }
};

const mockNetwork = () => {
  const getSpy = vi.spyOn(sb, 'get').mockImplementation(async (table) => {
    if (table === 'cities') return CITIES;
    if (table === 'events') return [{ id: 1, title: 'FIL Guadalajara', city_slug: 'guadalajara', date: todayStr(), status: 'approved', img_url: null, website: null }];
    if (table === 'experiences') return [{ id: 10, title: 'Tour Centro', city_slug: 'guadalajara', status: 'approved' }];
    if (table === 'businesses') return [{ id: 100, name: 'Café Test', city_slug: 'guadalajara', lat: 20.65, lng: -103.34, schedule: null, social_links: null, photos: null }];
    return [];
  });
  const rpcSpy = vi.spyOn(sb, 'rpc').mockResolvedValue([]);
  return { getSpy, rpcSpy };
};

describe('H2: fast-path del splash desde la caché (fuente)', () => {
  const src = () => read('../../src/store/useDataStore.js');

  it('updateCityCache estampa savedAt (y savedDay por compatibilidad) en cada escritura de red', () => {
    const s = src();
    expect(s).toContain('savedDay: localTodayStr(), savedAt: Date.now()');
  });

  it('la restauración fija homeCoreCity solo con caché completa dentro del TTL de 72 h', () => {
    const s = src();
    expect(s).toContain('const cacheFresh = isCacheFresh(c, now.getTime());');
    expect(s).toContain('const pinsCached = Boolean(localStorage.getItem(`cg_mapPins_${rawTarget}`));');
    expect(s).toContain('const coreComplete = Array.isArray(c.e) && Array.isArray(c.ex) && Array.isArray(c.ci) && c.ci.length > 0;');
    expect(s).toContain('if (pinsCached && coreComplete && cacheFresh) {');
    expect(s).toContain('set({ homeCoreCity: rawTarget });');
    // Ya no vence a medianoche.
    expect(s).not.toContain('c.savedDay === todayStr');
  });

  it('la secundaria se fija desde la caché restaurada (sin esqueleto con datos guardados)', () => {
    const s = src();
    expect(s).toContain('set({ homeSecondaryCity: rawTarget });');
  });

  it('al final de loadData homeCoreCity se sigue fijando por red (la red manda después)', () => {
    const s = src();
    expect(s).toContain('homeCoreCity:targetCity');
  });
});

describe('H2: fast-path del splash desde la caché (comportamiento)', () => {
  it('caché completa del día: homeCoreCity queda fijado EN EL ACTO, sin esperar la red', async () => {
    const storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
    seedCache(storage, { savedDay: todayStr() });
    const { getSpy, rpcSpy } = mockNetwork();
    try {
      const p = useDataStore.getState().loadData('guadalajara');
      // En el mismo tick: todo el gate del splash ya está satisfecho
      // solo con la caché (la red ni siquiera ha resuelto).
      const s = useDataStore.getState();
      expect(s.homeCoreCity).toBe('guadalajara');
      expect(s.dbReady).toBe(true);
      expect(s.mapPinsCity).toBe('guadalajara');
      expect(s.initialBizCount).toBe(1);
      await p;
      expect(useDataStore.getState().homeCoreCity).toBe('guadalajara');
    } finally {
      getSpy.mockRestore();
      rpcSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('caché de ayer (solo savedDay, formato viejo): SÍ se toma el fast-path y la secundaria pinta sin esqueleto', async () => {
    const storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
    seedCache(storage, { savedDay: yesterdayStr() });
    const { getSpy, rpcSpy } = mockNetwork();
    try {
      const p = useDataStore.getState().loadData('guadalajara');
      // En el mismo tick, sin esperar la red: core y secundaria
      // listos desde la caché de ayer.
      expect(useDataStore.getState().homeCoreCity).toBe('guadalajara');
      expect(useDataStore.getState().homeSecondaryCity).toBe('guadalajara');
      await p;
      expect(useDataStore.getState().homeCoreCity).toBe('guadalajara');
    } finally {
      getSpy.mockRestore();
      rpcSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('caché con savedAt de hace 71 h: fast-path; de hace 73 h: espera a la red', async () => {
    const storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
    const { getSpy, rpcSpy } = mockNetwork();
    try {
      seedCache(storage, { savedAt: Date.now() - 71 * 60 * 60 * 1000 });
      const p1 = useDataStore.getState().loadData('guadalajara');
      expect(useDataStore.getState().homeCoreCity).toBe('guadalajara');
      await p1;
      seedCache(storage, { savedAt: Date.now() - 73 * 60 * 60 * 1000 });
      const p2 = useDataStore.getState().loadData('guadalajara');
      expect(useDataStore.getState().homeCoreCity).toBeNull();
      await p2;
      expect(useDataStore.getState().homeCoreCity).toBe('guadalajara');
    } finally {
      getSpy.mockRestore();
      rpcSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('eventos pasados de la caché no pintan: se filtran al restaurar aunque la caché sea de ayer', async () => {
    const storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
    seedCache(storage, {
      savedDay: yesterdayStr(),
      events: [
        { id: 1, title: 'Ya pasó', city_slug: 'guadalajara', date: yesterdayStr(), status: 'approved' },
        { id: 2, title: 'Vigente', city_slug: 'guadalajara', date: todayStr(), status: 'approved' },
      ],
    });
    const { getSpy, rpcSpy } = mockNetwork();
    try {
      const p = useDataStore.getState().loadData('guadalajara');
      expect(useDataStore.getState().events.map((e) => e.id)).toEqual([2]);
      expect(useDataStore.getState().homeSecondaryCity).toBe('guadalajara');
      await p;
    } finally {
      getSpy.mockRestore();
      rpcSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('caché vencida con todos los eventos pasados: la secundaria espera a la red (no pinta «sin eventos» falso)', async () => {
    const storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
    seedCache(storage, {
      savedAt: Date.now() - 96 * 60 * 60 * 1000,
      events: [{ id: 1, title: 'Ya pasó', city_slug: 'guadalajara', date: yesterdayStr(), status: 'approved' }],
    });
    const { getSpy, rpcSpy } = mockNetwork();
    try {
      const p = useDataStore.getState().loadData('guadalajara');
      expect(useDataStore.getState().homeSecondaryCity).toBeNull();
      await p;
    } finally {
      getSpy.mockRestore();
      rpcSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('caché vieja sin sello: NO se toma el fast-path', async () => {
    const storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
    seedCache(storage, { savedDay: undefined });
    const { getSpy, rpcSpy } = mockNetwork();
    try {
      const p = useDataStore.getState().loadData('guadalajara');
      expect(useDataStore.getState().homeCoreCity).toBeNull();
      await p;
      expect(useDataStore.getState().homeCoreCity).toBe('guadalajara');
    } finally {
      getSpy.mockRestore();
      rpcSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('caché del día pero sin pines: NO se toma el fast-path (caché incompleta)', async () => {
    const storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
    seedCache(storage, { savedDay: todayStr(), withPins: false });
    const { getSpy, rpcSpy } = mockNetwork();
    try {
      const p = useDataStore.getState().loadData('guadalajara');
      expect(useDataStore.getState().homeCoreCity).toBeNull();
      await p;
      expect(useDataStore.getState().homeCoreCity).toBe('guadalajara');
    } finally {
      getSpy.mockRestore();
      rpcSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('la escritura de red estampa savedAt: la siguiente carga toma el fast-path', async () => {
    const storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
    seedCache(storage, { savedAt: Date.now() - 96 * 60 * 60 * 1000 });
    const { getSpy, rpcSpy } = mockNetwork();
    try {
      // Primera carga: caché vencida, la red escribe y estampa ahora.
      await useDataStore.getState().loadData('guadalajara');
      const written = JSON.parse(storage.getItem('cg_data_guadalajara_v5'));
      expect(written.savedDay).toBe(todayStr());
      expect(Math.abs(Date.now() - written.savedAt)).toBeLessThan(60 * 1000);
      // Segunda carga: fast-path en el acto.
      const p = useDataStore.getState().loadData('guadalajara');
      expect(useDataStore.getState().homeCoreCity).toBe('guadalajara');
      await p;
    } finally {
      getSpy.mockRestore();
      rpcSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
