import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { useDataStore } from '../store/useDataStore.js';
import { sb } from '../lib/supabase.js';
import { MAPS_PRELOAD_DELAY_MS } from '../lib/googleMapsPreload.js';

// Rapidez gama baja (10 dic 2026, «Los 5» de Jonathan): H1 splash,
// H2 experiences después, H3 rueda con eventos, H6 Maps con 30 s,
// H7 GTM quitado por completo.

const IMG = 'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/poster.jpg';
const deferred = () => { let resolve; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; };
const tick = () => new Promise((r) => setTimeout(r, 0));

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

describe('rapidez gama baja: H1 — el boot-splash sale con el fast-path', () => {
  it('App quita #boot-splash con la condición del splash de llegada (contenido real montado), sin esperar a loadData()', () => {
    const src = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
    // Misma condición que el `ready` del CityArrivalSplash: homeCoreCity
    // + pines + dbReady. En frío solo se cumple al final de la oleada.
    expect(src).toContain('dbReady && mapPinsCity === activeCity && initialBizCount !== null && homeCoreCity === activeCity && !bootingToSavedCity');
    expect(src).toContain('document.getElementById("boot-splash")?.remove()');
    // El remove del efecto de arranque sigue ahí (red de seguridad) y
    // NO es soltar el splash temprano: sigue esperando contenido real.
    expect(src).toContain('La carga inicial terminó: quitar la pantalla de arranque');
  });
});

describe('rapidez gama baja: H2+H3 — la rueda monta con eventos, experiences después', () => {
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

  it('homeSecondaryCity se fija con eventos aunque experiences siga pendiente; experiences se pide después y llega luego', async () => {
    const eventRow = { id: 'ev-1', title: 'Evento ev-1', date: '2027-06-20', status: 'approved', city_slug: 'tepic', img_url: IMG, time: '20:00', website: null };
    const experiencesDeferred = deferred();
    let experiencesRequestedWhenSecondaryReady = null;
    get.mockImplementation((table) => {
      if (table === 'cities') return Promise.resolve([{ id: 'c1', slug: 'tepic', name: 'Tepic' }]);
      if (table === 'events') return Promise.resolve([eventRow]);
      if (table === 'experiences') {
        // La petición de experiences solo sale DESPUÉS de publicar los
        // eventos: en ese momento homeSecondaryCity ya está fijada.
        experiencesRequestedWhenSecondaryReady = useDataStore.getState().homeSecondaryCity;
        return experiencesDeferred.promise;
      }
      return Promise.resolve([]);
    });
    const loading = useDataStore.getState().loadData('tepic');
    await tick();
    await tick();
    await tick();
    // La rueda ya puede montar: eventos publicados y secondary lista,
    // con experiences todavía pendiente.
    expect(useDataStore.getState().homeSecondaryCity).toBe('tepic');
    expect(useDataStore.getState().events.map((e) => e.id)).toContain('ev-1');
    expect(useDataStore.getState().experiences).toHaveLength(0);
    expect(experiencesRequestedWhenSecondaryReady).toBe('tepic');
    // Cuando resuelve experiences, llega sin tocar la rueda.
    experiencesDeferred.resolve([{ id: 'ex-1', title: 'Tour ex-1', city_slug: 'tepic' }]);
    await loading;
    await tick();
    expect(useDataStore.getState().experiences.map((e) => e.id)).toContain('ex-1');
    expect(useDataStore.getState().homeSecondaryCity).toBe('tepic');
    expect(useDataStore.getState().dbReady).toBe(true);
  });
});

describe('rapidez gama baja: H6 — la precarga de Maps espera 30 s', () => {
  it('MAPS_PRELOAD_DELAY_MS es 30 s y se usa en los dos caminos (con y sin ciudad)', () => {
    expect(MAPS_PRELOAD_DELAY_MS).toBe(30000);
    const src = readFileSync(new URL('../lib/googleMapsPreload.js', import.meta.url), 'utf8');
    expect(src).toContain('win.setTimeout(fire, MAPS_PRELOAD_DELAY_MS)');
    expect(src).toContain('}, MAPS_PRELOAD_DELAY_MS);');
    // Sin ciudad ya no hay camino de 2 s.
    expect(src).not.toContain('}, 2000);');
  });
});

describe('rapidez gama baja: H7 — GTM/GA4 quitado por completo', () => {
  it('no queda el hook de terceros ni rastro de gtag en la app', () => {
    expect(existsSync(new URL('../hooks/useThirdPartyScripts.js', import.meta.url))).toBe(false);
    const appSrc = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
    expect(appSrc).not.toContain('useThirdPartyScripts');
    expect(appSrc).not.toContain('gtag');
    expect(appSrc).not.toContain('G-TGZ7JVM90W');
    expect(appSrc).not.toContain('googletagmanager');
    const indexSrc = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    expect(indexSrc).not.toContain('gtag');
    expect(indexSrc).not.toContain('useThirdPartyScripts');
    expect(indexSrc).not.toContain('googletagmanager');
  });

  it('la visita al evento se sigue contando en la base (efecto selectedEvent), sin gtag', () => {
    const appSrc = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
    // El registro en `analytics` vive en el efecto de selectedEvent.
    expect(appSrc).toContain('lastCountedEventIdRef');
    expect(appSrc).toContain('trackEvent');
  });
});
