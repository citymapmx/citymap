import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { useDataStore } from '../store/useDataStore.js';
import { sb } from '../lib/supabase.js';
import { scheduleGoogleMapsPreload, shouldSkipMapsPreload } from '../lib/googleMapsPreload.js';
import { whenFirstScreenReady } from '../lib/homeReadiness.js';
import { isPlainRootWithSavedCity } from '../lib/arranque.js';

// Los 5 arreglos de rendimiento gama baja (2 dic 2026): el carrusel no
// espera a rifas/promos/cupones, el fallo de pines ya no es un callejón
// sin salida, la precarga de Maps espera a la primera pantalla, las
// descargas grandes salen en paralelo con refreshCities y el muro no se
// pide en `/` cuando hay redirect a la ciudad guardada.

const IMG = 'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/poster.jpg';

const deferred = () => { let resolve; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; };
const tick = () => new Promise((r) => setTimeout(r, 0));

function ev(id, date, city = 'tepic') {
  return { id, title: `Evento ${id}`, date, status: 'approved', city_slug: city, img_url: IMG, time: '20:00' };
}

function biz(id, city, lat = 20.6, lng = -103.3) {
  return { id, name: `Negocio ${id}`, title: `Negocio ${id}`, city_slug: city, lat, lng, plan: 'free', rating: 4.5, photos: [], schedule: null, social_links: null };
}

// Documento falso (la suite no tiene jsdom): solo lo que usa el store
// para precargar la primera imagen del carrusel.
function makeDoc() {
  const links = [];
  const head = {
    querySelector: () => links[0] || null,
    appendChild: (el) => { links.push(el); return el; },
  };
  return {
    head,
    links,
    createElement: () => {
      const attrs = {};
      const el = {
        attrs,
        setAttribute: (k, v) => { attrs[k] = String(v); },
        getAttribute: (k) => (k in attrs ? attrs[k] : null),
        remove: () => { const i = links.indexOf(el); if (i >= 0) links.splice(i, 1); },
      };
      return el;
    },
  };
}

// Documento falso para la señal de primera pantalla: un home de ciudad
// con una imagen visible (completa o no, según `ready`).
function makeSchedDoc({ ready = true } = {}) {
  const scripts = [];
  const heroImg = {
    complete: ready,
    naturalWidth: ready ? 800 : 0,
    getBoundingClientRect: () => ({ width: 100, height: 100, top: 0, left: 0, bottom: 100, right: 100 }),
  };
  const home = {
    getAttribute: (k) => (k === 'data-city-home' ? 'tepic' : null),
    querySelectorAll: (sel) => (sel === 'img' ? [heroImg] : []),
  };
  return {
    scripts,
    head: { appendChild: (el) => { scripts.push(el); return el; } },
    getElementById: () => null,
    querySelectorAll: (sel) => (sel === '[data-city-home]' ? [home] : []),
    querySelector: () => null,
    createElement: (tag) => {
      const el = { tagName: tag.toUpperCase() };
      el.setAttribute = (k, v) => { el[k] = v; };
      el.getAttribute = (k) => (k in el ? el[k] : null);
      return el;
    },
  };
}

function makeWin({ saveData = false, effectiveType = '4g' } = {}) {
  return {
    innerWidth: 390,
    innerHeight: 844,
    navigator: { connection: { saveData, effectiveType } },
    setTimeout: (...args) => setTimeout(...args),
    clearTimeout: (...args) => clearTimeout(...args),
    requestIdleCallback: (cb) => { cb(); return 0; },
    cancelIdleCallback: () => {},
  };
}

describe('rendimiento: arreglo 1a — el carrusel no espera a rifas/promos/cupones', () => {
  const eventRow = { ...ev('ev-1', '2027-06-20'), website: null };
  let get;
  beforeEach(() => {
    const cache = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (key) => cache.get(key) ?? null,
      setItem: (key, value) => cache.set(key, value),
      removeItem: (key) => cache.delete(key),
    });
    vi.stubGlobal('document', makeDoc());
    localStorage.setItem('cg_city_slug', 'tepic');
    useDataStore.setState({ events: [], experiences: [], mapPins: [], mapPinsCity: null, initialBizCount: null, dbReady: false, cities: [], homeSecondaryCity: null, homeCoreError: false });
    get = vi.spyOn(sb, 'get');
    vi.spyOn(sb, 'rpc').mockResolvedValue([]);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('fija homeSecondaryCity con eventos aunque experiences y rifas/promos/cupones sigan pendientes', async () => {
    const round2 = deferred();
    get.mockImplementation((table) => {
      if (table === 'cities') return Promise.resolve([{ id: 'c1', slug: 'tepic', name: 'Tepic' }]);
      if (table === 'events') return Promise.resolve([eventRow]);
      if (table === 'experiences') return Promise.resolve([]);
      if (table === 'raffles' || table === 'promos' || table === 'coupons') return round2.promise;
      return Promise.resolve([]);
    });
    const loading = useDataStore.getState().loadData('tepic');
    await tick();
    await tick();
    // Las tres consultas vacías siguen pendientes, pero el carrusel ya salió.
    expect(get.mock.calls.filter(([t]) => t === 'raffles' || t === 'promos' || t === 'coupons')).toHaveLength(3);
    expect(useDataStore.getState().homeSecondaryCity).toBe('tepic');
    expect(useDataStore.getState().events.map((e) => e.id)).toContain('ev-1');
    // Cuando resuelven con 0 filas, el carrusel sigue fuera del esqueleto.
    round2.resolve([]);
    await loading;
    await tick();
    expect(useDataStore.getState().homeSecondaryCity).toBe('tepic');
    expect(useDataStore.getState().dbReady).toBe(true);
  });
});

describe('rendimiento: arreglo 1b — el fallo de loadMapPins ya no es un callejón sin salida', () => {
  let get;
  beforeEach(() => {
    const cache = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (key) => cache.get(key) ?? null,
      setItem: (key, value) => cache.set(key, value),
      removeItem: (key) => cache.delete(key),
    });
    vi.stubGlobal('document', makeDoc());
    useDataStore.setState({ events: [], experiences: [], mapPins: [], mapPinsCity: null, initialBizCount: null, dbReady: false, cities: [], homeSecondaryCity: null, homeCoreError: false });
    get = vi.spyOn(sb, 'get');
    vi.spyOn(sb, 'rpc').mockResolvedValue([]);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('fija initialBizCount 0 + homeCoreError, deja salir el splash y reintenta loadData una sola vez', async () => {
    vi.useFakeTimers();
    localStorage.setItem('cg_city_slug', 'colima');
    let bizCalls = 0;
    get.mockImplementation((table, query = '') => {
      if (table === 'cities') return Promise.resolve([{ id: 'c1', slug: 'colima', name: 'Colima' }]);
      if (table === 'businesses' && query.includes('limit=20')) {
        bizCalls += 1;
        if (bizCalls === 1) return Promise.reject(new Error('red caída'));
        return Promise.resolve([biz('b-col', 'colima')]);
      }
      return Promise.resolve([]);
    });
    await useDataStore.getState().loadData('colima');
    // Sin pines, el conteo ya no queda en null: el splash sale y la
    // home pinta con lo que hay, con el error y su «Reintentar».
    expect(useDataStore.getState().initialBizCount).toBe(0);
    expect(useDataStore.getState().homeCoreError).toBe(true);
    expect(useDataStore.getState().dbReady).toBe(true);
    expect(bizCalls).toBe(1);
    // El reintento único dispara a los 4 s y esta vez la red responde.
    await vi.advanceTimersByTimeAsync(4000);
    await vi.waitFor(() => expect(useDataStore.getState().mapPins.length).toBe(1));
    expect(bizCalls).toBe(2);
    expect(useDataStore.getState().initialBizCount).toBe(1);
    // Y no hay un tercer intento: el reintento que tuvo éxito resetea
    // la marca, y uno que volviera a fallar no programa otro.
    await vi.advanceTimersByTimeAsync(60000);
    expect(bizCalls).toBe(2);
  });
});

// H1 (velocidad, 5 dic 2026): el arreglo 4 cambió de contrato. Antes
// las descargas grandes salían en paralelo con refreshCities, estrechas,
// y se repetían con el filtro ancho al resolverse la zona (~208 KB
// duplicados + ~5 s secuenciales). Ahora cities se resuelve primero si
// la zona no se conoce (una ronda chica, 3,3 KB) y la única oleada ya
// sale con el filtro ancho: los pines ya no arrancan antes de cities
// ni se repiten. La red de seguridad de la #166 (refetch de
// fetchSecondary si el early fetch sale estrecho) sigue intacta.
describe('rendimiento: arreglo 4 — cities primero y una sola oleada ancha (H1)', () => {
  const eventRow = { ...ev('ev-1', '2027-06-20'), website: null };
  let get;
  beforeEach(() => {
    const cache = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (key) => cache.get(key) ?? null,
      setItem: (key, value) => cache.set(key, value),
      removeItem: (key) => cache.delete(key),
    });
    vi.stubGlobal('document', makeDoc());
    useDataStore.setState({ events: [], experiences: [], mapPins: [], mapPinsCity: null, initialBizCount: null, dbReady: false, cities: [], homeSecondaryCity: null, homeCoreError: false });
    get = vi.spyOn(sb, 'get');
    vi.spyOn(sb, 'rpc').mockResolvedValue([]);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('en frío, los pines esperan a cities y salen una sola vez (H1)', async () => {
    localStorage.setItem('cg_city_slug', 'tepic');
    const citiesGate = deferred();
    get.mockImplementation((table) => {
      if (table === 'cities') return citiesGate.promise;
      if (table === 'events') return Promise.resolve([eventRow]);
      return Promise.resolve([]);
    });
    const loading = useDataStore.getState().loadData('tepic');
    await tick();
    await tick();
    // H1: en frío la zona no se conoce y cities se resuelve primero
    // (una ronda chica) para que la única oleada ya salga ancha: los
    // pines ya NO arrancan antes de que resuelva refreshCities.
    const pinCalls = get.mock.calls.filter(([t, q = '']) => t === 'businesses' && q.includes('limit=20'));
    expect(pinCalls.length).toBe(0);
    citiesGate.resolve([{ id: 'c1', slug: 'tepic', name: 'Tepic' }]);
    await loading;
    expect(useDataStore.getState().dbReady).toBe(true);
    // Y los pines se pidieron una sola vez (la promesa temprana se reutiliza).
    expect(get.mock.calls.filter(([t, q = '']) => t === 'businesses' && q.includes('limit=20'))).toHaveLength(1);
  });

  it('con zona más ancha, los pines salen anchos desde la primera llamada, sin repetirse (H1)', async () => {
    localStorage.setItem('cg_city_slug', 'guadalajara');
    const citiesGate = deferred();
    const gdlRow = biz('b-gdl', 'guadalajara');
    const zapRow = biz('b-zap', 'zapopan');
    get.mockImplementation((table, query = '') => {
      if (table === 'cities') return citiesGate.promise;
      if (table === 'businesses' && query.includes('limit=20')) {
        // Ancho desde el inicio: Guadalajara + Zapopan.
        return Promise.resolve(query.includes('zapopan') ? [gdlRow, zapRow] : [gdlRow]);
      }
      return Promise.resolve([]);
    });
    const loading = useDataStore.getState().loadData('guadalajara');
    await tick();
    await tick();
    // H1: la primera llamada de pines todavía no salió — cities se
    // resuelve primero para conocer la zona.
    const narrow = get.mock.calls.filter(([t, q = '']) => t === 'businesses' && q.includes('limit=20'));
    expect(narrow).toHaveLength(0);
    citiesGate.resolve([
      // MAPA-N-E2: el enlace de zona ya no sale de metro_zone
      // (columna inexistente), sino de `state` con `;`.
      { id: 'c1', slug: 'guadalajara', name: 'Guadalajara', state: 'Jalisco;zapopan' },
      { id: 'c2', slug: 'zapopan', name: 'Zapopan', state: 'Jalisco;guadalajara' },
    ]);
    await loading;
    await tick();
    await tick();
    // Una sola llamada de pines, ya con el filtro ancho, y los pines de
    // Zapopan están en el resultado (lo de la #166, sin segunda oleada).
    const wide = get.mock.calls.filter(([t, q = '']) => t === 'businesses' && q.includes('limit=20'));
    expect(wide).toHaveLength(1);
    expect(wide[0][1]).toContain('zapopan');
    expect(useDataStore.getState().mapPins.map((b) => b.id)).toEqual(['b-gdl', 'b-zap']);
    expect(useDataStore.getState().initialBizCount).toBe(2);
  });
});

describe('rendimiento: arreglo 2 — precarga de Google Maps tras la primera pantalla', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('shouldSkipMapsPreload: ahorro de datos y 2G/3G la saltan; 4G o sin API no', () => {
    expect(shouldSkipMapsPreload({ navigator: { connection: { saveData: true, effectiveType: '4g' } } })).toBe(true);
    expect(shouldSkipMapsPreload({ navigator: { connection: { saveData: false, effectiveType: '2g' } } })).toBe(true);
    expect(shouldSkipMapsPreload({ navigator: { connection: { saveData: false, effectiveType: '3g' } } })).toBe(true);
    expect(shouldSkipMapsPreload({ navigator: { connection: { saveData: false, effectiveType: 'slow-2g' } } })).toBe(true);
    expect(shouldSkipMapsPreload({ navigator: { connection: { saveData: false, effectiveType: '4g' } } })).toBe(false);
    expect(shouldSkipMapsPreload({ navigator: {} })).toBe(false);
    expect(shouldSkipMapsPreload({})).toBe(false);
  });

  it('con ciudad y primera pantalla lista, espera 30 s tras el primer sondeo; antes, nada', async () => {
    vi.useFakeTimers();
    const doc = makeSchedDoc({ ready: true });
    scheduleGoogleMapsPreload(makeWin(), doc, { citySlug: 'tepic' });
    await vi.advanceTimersByTimeAsync(0);
    expect(doc.scripts).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(500);
    // El sondeo disparó, pero la espera larga (H6) aún no termina.
    expect(doc.scripts).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(30000);
    expect(doc.scripts).toHaveLength(1);
    expect(doc.scripts[0].src).toContain('maps.googleapis.com/maps/api/js');
  });

  it('con la primera pantalla sin pintar, espera al tope de 10 s y luego 30 s más', async () => {
    vi.useFakeTimers();
    const doc = makeSchedDoc({ ready: false });
    scheduleGoogleMapsPreload(makeWin(), doc, { citySlug: 'tepic' });
    await vi.advanceTimersByTimeAsync(5000);
    expect(doc.scripts).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(5000);
    // Tope de 10 s alcanzado: arranca la espera larga, aún sin script.
    expect(doc.scripts).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(30000);
    expect(doc.scripts).toHaveLength(1);
  });

  it('cancelar la espera impide la inyección aunque lleguen el tope y los 30 s', async () => {
    vi.useFakeTimers();
    const doc = makeSchedDoc({ ready: false });
    const cancel = scheduleGoogleMapsPreload(makeWin(), doc, { citySlug: 'tepic' });
    cancel();
    await vi.advanceTimersByTimeAsync(45000);
    expect(doc.scripts).toHaveLength(0);
  });

  it('con ahorro de datos no se programa nada', async () => {
    vi.useFakeTimers();
    const doc = makeSchedDoc({ ready: true });
    scheduleGoogleMapsPreload(makeWin({ saveData: true }), doc, { citySlug: 'tepic' });
    await vi.advanceTimersByTimeAsync(45000);
    expect(doc.scripts).toHaveLength(0);
  });

  it('sin ciudad sigue el camino viejo pero con 30 s + reposo', async () => {
    vi.useFakeTimers();
    const doc = makeSchedDoc({ ready: true });
    scheduleGoogleMapsPreload(makeWin(), doc);
    await vi.advanceTimersByTimeAsync(29999);
    expect(doc.scripts).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(doc.scripts).toHaveLength(1);
  });
});

describe('rendimiento: whenFirstScreenReady (señal que usa la precarga de Maps)', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('dispara en el primer sondeo si la pantalla ya está lista', async () => {
    vi.useFakeTimers();
    const onReady = vi.fn();
    whenFirstScreenReady(makeSchedDoc({ ready: true }), 'tepic', onReady, { pollMs: 500 });
    await vi.advanceTimersByTimeAsync(500);
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it('dispara al tope aunque la pantalla siga cargando', async () => {
    vi.useFakeTimers();
    const onReady = vi.fn();
    whenFirstScreenReady(makeSchedDoc({ ready: false }), 'tepic', onReady, { maxWaitMs: 1000, pollMs: 200, viewport: { width: 390, height: 844 } });
    await vi.advanceTimersByTimeAsync(999);
    expect(onReady).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it('cancelar impide el disparo', async () => {
    vi.useFakeTimers();
    const onReady = vi.fn();
    const cancel = whenFirstScreenReady(makeSchedDoc({ ready: false }), 'tepic', onReady, { maxWaitMs: 1000, pollMs: 200, viewport: { width: 390, height: 844 } });
    cancel();
    await vi.advanceTimersByTimeAsync(2000);
    expect(onReady).not.toHaveBeenCalled();
  });

  it('sin documento o sin ciudad no programa nada', () => {
    const onReady = vi.fn();
    whenFirstScreenReady(null, 'tepic', onReady);
    whenFirstScreenReady(makeSchedDoc(), null, onReady);
    expect(onReady).not.toHaveBeenCalled();
  });
});

describe('rendimiento: arreglo 5 — muro en / con ciudad guardada + tours a 60', () => {
  it('isPlainRootWithSavedCity detecta la raíz plana con ciudad guardada', () => {
    expect(isPlainRootWithSavedCity('/', '', '', 'tepic')).toBe(true);
    expect(isPlainRootWithSavedCity('/', '?ciudad=tepic', '', 'tepic')).toBe(false);
    expect(isPlainRootWithSavedCity('/', '', '#eventos', 'tepic')).toBe(false);
    expect(isPlainRootWithSavedCity('/guadalajara', '', '', 'tepic')).toBe(false);
    expect(isPlainRootWithSavedCity('/', '', '', null)).toBe(false);
    expect(isPlainRootWithSavedCity('/', '', '', '')).toBe(false);
  });

  it('GlobalHomeView salta el muro con ciudad guardada y topa los tours a 60', () => {
    const src = readFileSync(new URL('../views/GlobalHomeView.jsx', import.meta.url), 'utf8');
    expect(src).toContain('isPlainRootWithSavedCity');
    expect(src).toContain('limit=60');
    expect(src).not.toContain('limit=200');
  });
});

describe('rendimiento: arreglo 3 — modulepreload', () => {
  it('vite.config.js inyecta modulepreload solo de App: HomeView ya no se precarga en fichas (ficha lenta S2)', () => {
    const src = readFileSync(new URL('../../vite.config.js', import.meta.url), 'utf8');
    expect(src).toContain('modulepreload');
    expect(src).toContain('transformIndexHtml');
    expect(src).toContain("'App'");
    expect(src).not.toContain("'HomeView'");
  });

  it('AppRouter monta HomeView detrás del detalle solo con background (ficha lenta S2)', () => {
    const src = readFileSync(new URL('../router/AppRouter.jsx', import.meta.url), 'utf8');
    // Enlace frío (detalle sin background): HomeView no se monta, su
    // chunk no se descarga hasta volver a la home.
    expect(src).toContain('showDetail && !background');
    // Con background (tap desde la home) se monta como siempre.
    expect(src).toContain('isHomePath(contentLocation.pathname)');
    // isHomePath no se toca: una ficha fría sigue siendo home path.
    expect(src).toContain('function isHomePath(pathname)');
  });

  // La rueda 3D difería la precarga de sus caras vecinas hasta la
  // primera pantalla (whenFirstScreenReady, maxWaitMs 8000) y HomeEvents
  // le pasaba la ciudad. El carrusel B no precarga vecinas: no hay
  // nada que diferir. La única precarga que queda es la de la primera
  // imagen, en la tienda al cargar los datos (ver event_preload.test.js).
});
