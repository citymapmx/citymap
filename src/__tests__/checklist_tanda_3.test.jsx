import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  getCityCenter,
  DEFAULT_MAP_CENTER,
  isFallbackCenter,
  shouldRecenterOnPinsArrival,
} from '../lib/mapCentering.js';
import { sb } from '../lib/supabase.js';
import {
  fetchStoreCategoryNames,
  fetchStoreProductsByCategory,
} from '../lib/storeCategories.js';
import {
  saveMenuCache,
  saveMenuNamesCache,
} from '../lib/offlineCache.js';
import { belongsToActiveCity } from '../lib/nearby.js';
import { updateMetroZones } from '../lib/utils.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Tanda 3 de la checklist (4 dic 2026, Jonathan marcó 8 más: 40/167).
// Entran 6 de código; MAPA-R12 queda FUERA a propósito (ver abajo) y
// DATOS-X-7 es de datos, no va en esta PR.
//
// MAPA-R12 — NO entra: su detalle dice «Al arreglar N-E2 vuelve a su
// forma original; rellenar coordenadas en base». El lado de código ya
// se hizo en la #591 (N-E2); lo que queda es DATOS-C-1 (rellenar lat/lng
// en cities, NO elegido). Sin centro no hay distancia que medir y pasar
// el centroide de los pines por los 6+ llamadores del gate no encaja
// limpio. Se deja el gate permisivo y se anota en el cuerpo de la PR.

// localStorage fiel para la caché offline (mismo patrón que
// sin_internet_ultimo_visto.test.jsx).
function makeStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  const storage = {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
    key: (i) => [...map.keys()][i] ?? null,
  };
  Object.defineProperty(storage, 'length', { get: () => map.size });
  return storage;
}

describe('MAPA-N-R1: la preview del mapa resetea al cambiar de negocio', () => {
  it('DetailView remonta BusinessMapPreview por negocio (key por id/slug)', () => {
    const detail = read('../views/DetailView.jsx');
    expect(detail).toContain('<BusinessMapPreview key={business?.id || business?.slug}');
  });

  it('el componente sigue escondiéndose solo con onError (404 → null)', () => {
    const preview = read('../components/detail/BusinessMapPreview.jsx');
    expect(preview).toContain('if (!business || !url || failed) return null;');
    expect(preview).toContain('onError={() => setFailed(true)}');
  });
});

describe('MAPA-N-N1: la flecha queda al 60% con zoom libre en navegación', () => {
  it('navCameraTarget usa el zoom actual del mapa, no la escala fija de 18', () => {
    const gmap = read('../components/GMap.jsx');
    const start = gmap.indexOf('function navCameraTarget(');
    expect(start).toBeGreaterThan(-1);
    const end = gmap.indexOf('\n}\n', start);
    const fn = gmap.slice(start, end);
    expect(fn).toContain('mapInstance.getZoom()');
    expect(fn).toContain('Math.pow(2, zoom)');
    expect(fn).not.toContain('Math.pow(2, 18)');
  });

  it('flyToLocation sigue usando su zoom destino (no se tocó)', () => {
    const gmap = read('../components/GMap.jsx');
    expect(gmap).toContain('const scale = Math.pow(2, targetZoom);');
  });

  it('el loop de navegación sigue llamando a navCameraTarget por frame', () => {
    const gmap = read('../components/GMap.jsx');
    expect(gmap).toContain('navCameraTarget(map.current, ref.current, next.lat, next.lng)');
  });
});

describe('MAPA-N-N2: eventos de municipios conurbados con pin', () => {
  beforeEach(() => {
    updateMetroZones([
      { slug: 'guadalajara', name: 'Guadalajara', state: 'Jalisco', lat: 20.6597, lng: -103.3496 },
      { slug: 'zapopan', name: 'Zapopan', state: 'Jalisco;guadalajara', lat: 20.7236, lng: -103.3979 },
      { slug: 'tlaquepaque', name: 'Tlaquepaque', state: 'Jalisco;guadalajara', lat: 20.6407, lng: -103.3114 },
    ]);
  });
  it('mapEvents usa la misma pertenencia que los negocios (zona metropolitana)', () => {
    const map = read('../views/MapView.jsx');
    expect(map).toContain("belongsToActiveCity(e, activeCity)");
    expect(map).toContain("e.city_slug === 'all' || belongsToActiveCity(e, activeCity)");
  });

  it('mapEvents ya no filtra por igualdad exacta de city_slug', () => {
    const map = read('../views/MapView.jsx');
    const start = map.indexOf('const mapEvents = useMemo(');
    expect(start).toBeGreaterThan(-1);
    const end = map.indexOf(');', start);
    expect(map.slice(start, end)).not.toContain('e.city_slug === activeCity');
  });

  it('belongsToActiveCity incluye la zona metropolitana y "all"', () => {
    expect(belongsToActiveCity({ city_slug: 'zapopan' }, 'guadalajara')).toBe(true);
    expect(belongsToActiveCity({ city_slug: 'guadalajara' }, 'guadalajara')).toBe(true);
    expect(belongsToActiveCity({ city_slug: 'all' }, 'guadalajara')).toBe(true);
    expect(belongsToActiveCity({ city_slug: 'madrid' }, 'guadalajara')).toBe(false);
    expect(belongsToActiveCity({ city_slug: 'tlaquepaque' }, 'guadalajara')).toBe(true);
  });
});

describe('MAPA-R13: al llegar los pines se corrige el centro', () => {
  const TEPIC = { ...DEFAULT_MAP_CENTER };
  const GDL = { lat: 20.6597, lng: -103.3496 };
  const BCN = { lat: 41.3874, lng: 2.1686 };

  it('el fallback es el centro de Tepic', () => {
    expect(isFallbackCenter(TEPIC)).toBe(true);
    expect(isFallbackCenter(GDL)).toBe(false);
    expect(isFallbackCenter(null)).toBe(false);
  });

  it('recentra solo de fallback a centro real lejano', () => {
    expect(shouldRecenterOnPinsArrival(TEPIC, BCN)).toBe(true);
    expect(shouldRecenterOnPinsArrival(TEPIC, GDL)).toBe(true);
    // Centroide a menos de 1 km del fallback: ya está en Tepic.
    expect(shouldRecenterOnPinsArrival(TEPIC, { lat: 21.505, lng: -104.895 })).toBe(false);
  });

  it('no recentra si el centro aplicado ya era real', () => {
    expect(shouldRecenterOnPinsArrival(GDL, BCN)).toBe(false);
    expect(shouldRecenterOnPinsArrival(BCN, GDL)).toBe(false);
  });

  it('no recentra sin centro aplicado o sin centro nuevo', () => {
    expect(shouldRecenterOnPinsArrival(null, BCN)).toBe(false);
    expect(shouldRecenterOnPinsArrival(TEPIC, null)).toBe(false);
  });

  it('getCityCenter pasa del fallback al centroide cuando llegan los pines', () => {
    expect(getCityCenter({ slug: 'barcelona', lat: null, lng: null }, [])).toEqual(TEPIC);
    expect(getCityCenter({ slug: 'barcelona', lat: null, lng: null }, [{ lat: 41.38, lng: 2.17 }])).toEqual({ lat: 41.38, lng: 2.17 });
  });

  it('GMap usa el helper al recentrar y no toca el zoom en la corrección', () => {
    const gmap = read('../components/GMap.jsx');
    expect(gmap).toContain('shouldRecenterOnPinsArrival');
    expect(gmap).toContain('lastAppliedCenter');
    // La corrección por pines hace panTo sin setZoom(13): el zoom ya
    // es del usuario. El setZoom(13) solo queda en el centrado por
    // cambio de ciudad.
    const start = gmap.indexOf('shouldRecenterOnPinsArrival(lastAppliedCenter.current, cityCenter)');
    expect(start).toBeGreaterThan(-1);
    const block = gmap.slice(start, start + 600);
    expect(block).toContain('map.current.panTo(cityCenter);');
    expect(block).not.toContain('setZoom(13)');
    // Y respeta el GPS: si está cerca de la ciudad activa, no corrige.
    expect(block).toContain('isGpsNearActiveCity(userLocation, cityKey)');
  });
});

describe('EVENTOS-R1: el fallo de red del menú ya no se traga en silencio', () => {
  let storage;
  let getSpy;

  beforeEach(() => {
    storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
    getSpy = vi.spyOn(sb, 'get');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('sin red y sin copia guardada, el fetcher de nombres LANZA (para que react-query reintente)', async () => {
    getSpy.mockRejectedValue(new Error('Failed to fetch'));
    await expect(fetchStoreCategoryNames('biz-1')).rejects.toThrow('Failed to fetch');
  });

  it('sin red y sin copia guardada, el fetcher de productos LANZA', async () => {
    getSpy.mockRejectedValue(new Error('Failed to fetch'));
    await expect(fetchStoreProductsByCategory('biz-1', 'cat-1')).rejects.toThrow('Failed to fetch');
  });

  it('sin red pero con copia guardada, devuelve la caché sin lanzar', async () => {
    saveMenuNamesCache('biz-1', [{ id: 'cat-1', name: 'Tacos', sort_order: 1 }]);
    saveMenuCache('biz-1', [{ id: 'cat-1', name: 'Tacos', store_products: [{ id: 'p1', name: 'Pastor', sort_order: 1 }] }]);
    getSpy.mockRejectedValue(new Error('Failed to fetch'));
    await expect(fetchStoreCategoryNames('biz-1')).resolves.toEqual([{ id: 'cat-1', name: 'Tacos', sort_order: 1 }]);
    await expect(fetchStoreProductsByCategory('biz-1', 'cat-1')).resolves.toEqual([{ id: 'p1', name: 'Pastor', sort_order: 1 }]);
  });

  it('con red, devuelve los datos del servidor como antes', async () => {
    getSpy.mockResolvedValueOnce([{ id: 'cat-1', name: 'Tacos', sort_order: 1 }]);
    await expect(fetchStoreCategoryNames('biz-1')).resolves.toEqual([{ id: 'cat-1', name: 'Tacos', sort_order: 1 }]);
    getSpy.mockResolvedValueOnce([{ id: 'cat-1', store_products: [{ id: 'p1', name: 'Pastor', sort_order: 1 }] }]);
    await expect(fetchStoreProductsByCategory('biz-1', 'cat-1')).resolves.toEqual([{ id: 'p1', name: 'Pastor', sort_order: 1 }]);
  });

  it('MenuView reintenta en silencio las consultas del menú (sin botón visible)', () => {
    const menu = read('../views/MenuView.jsx');
    expect(menu).toContain('retry: MENU_QUERY_RETRY');
    expect(menu).toContain('retryDelay: MENU_RETRY_DELAY');
    // El reintento está en nombres, productos y prefetch.
    expect((menu.match(/retry: MENU_QUERY_RETRY/g) || []).length).toBe(3);
    // Sin botón «Reintentar» nuevo: el arreglo es invisible (regla de la casa).
    expect(menu).not.toContain('Reintentar');
    expect(menu).not.toContain('reintentar');
  });
});

describe('EVENTOS-R2: consultas de eventos con limit y order', () => {
  it('las 3 consultas de eventos llevan order=date.asc&limit=1000', () => {
    const store = read('../store/useDataStore.js');
    const queries = store.match(/sb\.get\("events", `[^`]*`\)/g) || [];
    expect(queries).toHaveLength(3);
    queries.forEach((q) => {
      expect(q).toContain('order=date.asc&limit=1000');
    });
  });

  it('siguen siendo 3 las consultas que empiezan por ?select=${EVENTS_SELECT}', () => {
    const store = read('../store/useDataStore.js');
    expect(store.match(/\?select=\$\{EVENTS_SELECT\}/g)).toHaveLength(3);
  });
});
