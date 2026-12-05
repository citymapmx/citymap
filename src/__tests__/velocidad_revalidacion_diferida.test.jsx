// Velocidad — revalidación diferida (5 dic 2026, arreglo nº 1 del
// perfilado del arranque en caliente):
// En la 2ª visita la oleada de revalidación (cities, events,
// businesses ×2, experiences) se disparaba al arrancar y sus callbacks
// (112–517 ms de supabase-js) competían con el montaje del fast-path
// (H2): si las respuestas llegaban primero, el contenido salía a los
// ~3,2 s; si ganaba el montaje, a los ~1,9 s. Con el fast-path tomado
// (caché completa y del día) la oleada se lanza tras el primer pintado
// (requestIdleCallback con tope, o doble rAF / setTimeout donde no hay
// idle callback) y el contenido monta siempre en el tiempo del caso
// rápido. La revalidación sigue ocurriendo igual (mismas consultas,
// mismos set): solo se mueve en el tiempo. En frío (sin fast-path) la
// oleada sale inmediata, como siempre: ahí la red ES el contenido. El
// splash no se toca: homeCoreCity ya se fijó por el fast-path antes de
// la oleada.
import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { useDataStore } from '../store/useDataStore.js';
import { sb } from '../lib/supabase.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

const todayStr = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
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

const seedCache = (storage, city, { savedDay } = {}) => {
  const today = todayStr();
  const cache = {
    e: [{ id: 1, title: 'FIL Guadalajara', city_slug: city, date: today, status: 'approved' }],
    ex: [{ id: 10, title: 'Tour Centro', city_slug: city, status: 'approved' }],
    ci: CITIES,
  };
  if (savedDay !== undefined) cache.savedDay = savedDay;
  storage.setItem(`cg_data_${city}_v5`, JSON.stringify(cache));
  storage.setItem(`cg_mapPins_${city}`, JSON.stringify([
    { id: 100, name: 'Café Test', city_slug: city, lat: 20.65, lng: -103.34, schedule: null, social_links: null, photos: null },
  ]));
};

// La red devuelve un evento NUEVO (id 999) que no está en la caché: si
// la revalidación ocurre y publica, tiene que aparecer en el estado.
const mockNetwork = () => {
  const calls = [];
  const getSpy = vi.spyOn(sb, 'get').mockImplementation(async (table, query = '') => {
    calls.push({ table, query: String(query) });
    if (table === 'cities') return CITIES;
    if (table === 'events') return [
      { id: 1, title: 'FIL Guadalajara', city_slug: 'guadalajara', date: todayStr(), status: 'approved', img_url: null, website: null },
      { id: 999, title: 'Evento Nuevo De La Red', city_slug: 'guadalajara', date: todayStr(), status: 'approved', img_url: null, website: null },
    ];
    if (table === 'experiences') return [{ id: 10, title: 'Tour Centro', city_slug: 'guadalajara', status: 'approved' }];
    if (table === 'businesses') return [{ id: 100, name: 'Café Test', city_slug: 'guadalajara', lat: 20.65, lng: -103.34, schedule: null, social_links: null, photos: null }];
    return [];
  });
  const rpcSpy = vi.spyOn(sb, 'rpc').mockResolvedValue([]);
  return { getSpy, rpcSpy, calls };
};

const tick = (ms = 50) => new Promise((r) => setTimeout(r, ms));

describe('Revalidación diferida (fuente)', () => {
  const src = () => read('../../src/store/useDataStore.js');

  it('la oleada se programa con requestIdleCallback y tope de 1500 ms', () => {
    const s = src();
    expect(s).toContain('requestIdleCallback(fire, { timeout: REVALIDATION_IDLE_TIMEOUT_MS })');
    expect(s).toContain('const REVALIDATION_IDLE_TIMEOUT_MS = 1500;');
  });

  it('hay fallback a doble rAF y a setTimeout donde no hay idle callback', () => {
    const s = src();
    expect(s).toContain('deferredRevalidationRafId = requestAnimationFrame(() => {');
    expect(s).toContain('requestAnimationFrame(fire);');
    expect(s).toContain('deferredRevalidationFallbackTimer = setTimeout(fire, 0);');
    expect(s).toContain('deferredRevalidationTimer = setTimeout(fire, REVALIDATION_IDLE_TIMEOUT_MS);');
  });

  it('la deferencia solo se toma con el fast-path de H2 (caché completa y del día)', () => {
    const s = src();
    expect(s).toContain('let fastPathTaken = false;');
    expect(s).toContain('fastPathTaken = true;');
    expect(s).toContain('if (fastPathTaken) {');
    expect(s).toContain('scheduleDeferredRevalidation(rawTarget, runWave)');
  });

  it('sin fast-path la oleada sale inmediata, como siempre', () => {
    const s = src();
    expect(s).toContain('return runWave();');
  });

  it('cambiar de ciudad cancela la oleada pendiente de la anterior', () => {
    const s = src();
    expect(s).toContain('if (deferredRevalidationCity !== null && deferredRevalidationCity !== rawTarget) {');
    expect(s).toContain('cancelDeferredRevalidation();');
  });

  it('la cancelación anula también los callbacks que no se pueden limpiar (guarda de generación)', () => {
    const s = src();
    expect(s).toContain('deferredRevalidationGen');
    expect(s).toContain('if (fired || gen !== deferredRevalidationGen) return;');
  });

  it('con fast-path, los primeros 20 pines se restauran en el acto (gate del splash completo sin esperar la oleada)', () => {
    const s = src();
    expect(s).toContain('const restoredPins = pinRows.slice(0, 20);');
    expect(s).toContain('set({ mapPinsCity: rawTarget, mapPins: restoredPins, initialBizCount: restoredPins.length });');
  });
});

describe('Revalidación diferida (comportamiento)', () => {
  it('con fast-path: cero llamadas de red en el mismo tick; la revalidación llega después y aplica los datos frescos', async () => {
    const storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
    seedCache(storage, 'guadalajara', { savedDay: todayStr() });
    const { getSpy, rpcSpy, calls } = mockNetwork();
    try {
      const p = useDataStore.getState().loadData('guadalajara');
      // El contenido ya está (fast-path) y la red aún no se ha tocado.
      expect(useDataStore.getState().homeCoreCity).toBe('guadalajara');
      expect(getSpy).not.toHaveBeenCalled();
      expect(rpcSpy).not.toHaveBeenCalled();
      // Tras el tick del programador (sin idle callback en Node, el
      // fallback es setTimeout 0), la oleada ya salió.
      await tick();
      expect(getSpy).toHaveBeenCalled();
      // La oleada completa: los datos frescos llegan y se publican.
      await p;
      const ids = useDataStore.getState().events.map((e) => e.id);
      expect(ids).toContain(999);
      expect(useDataStore.getState().homeSecondaryCity).toBe('guadalajara');
      expect(useDataStore.getState().homeCoreCity).toBe('guadalajara');
    } finally {
      getSpy.mockRestore();
      rpcSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('sin caché (frío): la oleada sale inmediata, en el mismo tick', async () => {
    const storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
    const { getSpy, rpcSpy } = mockNetwork();
    try {
      const p = useDataStore.getState().loadData('guadalajara');
      expect(getSpy).toHaveBeenCalled();
      await p;
      expect(useDataStore.getState().homeCoreCity).toBe('guadalajara');
    } finally {
      getSpy.mockRestore();
      rpcSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('dos llamadas a la misma ciudad con la oleada pendiente devuelven la misma promesa (una sola oleada)', async () => {
    const storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
    seedCache(storage, 'guadalajara', { savedDay: todayStr() });
    const { getSpy, rpcSpy } = mockNetwork();
    try {
      const p1 = useDataStore.getState().loadData('guadalajara');
      const p2 = useDataStore.getState().loadData('guadalajara');
      expect(p2).toBe(p1);
      await p1;
      // Una sola oleada: una sola consulta de eventos.
      const eventCalls = getSpy.mock.calls.filter(([t]) => t === 'events');
      expect(eventCalls.length).toBe(1);
    } finally {
      getSpy.mockRestore();
      rpcSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('cambiar de ciudad cancela la oleada pendiente: la ciudad vieja nunca pide a la red', async () => {
    const storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
    seedCache(storage, 'guadalajara', { savedDay: todayStr() });
    const { getSpy, rpcSpy, calls } = mockNetwork();
    try {
      const p1 = useDataStore.getState().loadData('guadalajara');
      expect(getSpy).not.toHaveBeenCalled();
      // Cambio de ciudad antes de que dispare la oleada de Guadalajara.
      const p2 = useDataStore.getState().loadData('zapopan');
      // Zapopan no tiene caché: su oleada sale inmediata.
      expect(getSpy).toHaveBeenCalled();
      await tick();
      await p2;
      // La promesa cancelada resuelve (no se queda colgada).
      await p1;
      const cityCalls = calls.filter((c) => c.table === 'events' || c.table === 'experiences' || c.table === 'businesses');
      expect(cityCalls.length).toBeGreaterThan(0);
      // Todas las consultas de ciudad son de la oleada de Zapopan (su
      // zona metropolitana incluye Guadalajara por el `state` con `;`,
      // así que «guadalajara» aparece en el filtro: lo que delata la
      // cancelación es que hay UNA sola consulta de eventos, no dos).
      expect(cityCalls.every((c) => c.query.includes('zapopan'))).toBe(true);
      expect(calls.filter((c) => c.table === 'events').length).toBe(1);
    } finally {
      getSpy.mockRestore();
      rpcSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
