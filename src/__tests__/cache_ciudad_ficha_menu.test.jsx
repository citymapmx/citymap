// Opción B de Jonathan (13 dic 2026): ciudad completa persistida en
// IndexedDB, ficha y menú stale-while-revalidate (pintan lo guardado
// al instante y refrescan por detrás), sin esqueleto teniendo datos
// y TTL por sección sin revalidar ratings/precios innecesariamente.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  CITY_PINS_CACHE_TTL_MS,
  BIZ_DETAIL_CACHE_TTL_MS,
  MENU_CACHE_TTL_MS,
  MENU_PRICE_RANGES_REVALIDATE_MS,
  GOOGLE_RATINGS_CACHE_TTL_MS,
  isSavedAtFresh,
} from '../lib/cacheTtl.js';
import {
  readCityPinsCache,
  writeCityPinsCache,
  isCityPinsCacheFresh,
  cityPinsZoneCovers,
  cityPinsCitiesToEvict,
} from '../lib/cityPinsCache.js';
import {
  saveBizCache,
  readBizCacheEntry,
  readBizCacheEntryBySlug,
  mergeCachedBusiness,
  saveMenuCache,
  saveMenuNamesCache,
  saveMenuCategoryProducts,
  readMenuNamesCacheEntry,
  readMenuCategoryProductsEntry,
  readMenuCategoryProductsEntries,
  readCachedHasMenuEntry,
  readCachedMenuPromotionsEntry,
} from '../lib/offlineCache.js';
import {
  readCachedGoogleRatings,
  writeCachedGoogleRatings,
  GOOGLE_RATINGS_CACHE_KEY,
} from '../lib/googleRatings.js';
import {
  fetchAllMenuPriceRowsWithStatus,
  readCachedMenuPriceRangesEntry,
  writeCachedMenuPriceRanges,
  sameMenuPriceRanges,
} from '../lib/menuCarousel.js';
import { useDataStore as store } from '../store/useDataStore.js';
import { sb as db } from '../lib/supabase.js';
import { updateMetroZones } from '../lib/utils.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const H = 60 * 60 * 1000;

function makeStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  const storage = {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
    key: (i) => [...map.keys()][i] ?? null,
  };
  Object.defineProperty(storage, 'length', { get: () => map.size });
  storage._map = map;
  return storage;
}

// IndexedDB falso mínimo: open/upgrade, transacciones con
// get/put/delete/getAll y oncomplete. Clona por JSON como haría el
// structured clone con datos planos.
function makeFakeIndexedDB() {
  const databases = new Map();
  const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

  function makeDb(name) {
    const stores = new Map();
    const dbObj = {
      name,
      objectStoreNames: { contains: (storeName) => stores.has(storeName) },
      createObjectStore: (storeName) => { stores.set(storeName, new Map()); },
      close: () => {},
      transaction: () => {
        const tx = { oncomplete: null, onerror: null, onabort: null, error: null, _pending: 0, _completed: false };
        // La compleción de una transacción real es una tarea, no una
        // microtarea: el código asigna oncomplete tras sus await.
        const scheduleComplete = () => setTimeout(() => {
          if (tx._pending === 0 && !tx._completed && tx.oncomplete) {
            tx._completed = true;
            tx.oncomplete();
          }
        }, 0);
        const runRequest = (produce) => {
          const request = { result: undefined, error: null, onsuccess: null, onerror: null };
          tx._pending++;
          queueMicrotask(() => {
            try {
              request.result = produce();
              request.onsuccess?.();
            } catch (err) {
              request.error = err;
              request.onerror?.();
            }
            tx._pending--;
            scheduleComplete();
          });
          return request;
        };
        tx.objectStore = (storeName) => {
          const rows = stores.get(storeName);
          return {
            get: (key) => runRequest(() => clone(rows.get(key))),
            put: (value) => runRequest(() => { rows.set(value.city, clone(value)); return value.city; }),
            delete: (key) => runRequest(() => { rows.delete(key); }),
            getAll: () => runRequest(() => [...rows.values()].map(clone)),
          };
        };
        return tx;
      },
      _stores: stores,
    };
    return dbObj;
  }

  return {
    open: (name) => {
      const request = { result: undefined, error: null, onsuccess: null, onerror: null, onupgradeneeded: null, onblocked: null };
      queueMicrotask(() => {
        const isNew = !databases.has(name);
        if (isNew) databases.set(name, makeDb(name));
        request.result = databases.get(name);
        if (isNew) request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    },
    _databases: databases,
  };
}

const pin = (id, city = 'tepic') => ({
  id, name: `Lugar ${id}`, lat: 21.5, lng: -104.9, category: 'restaurantes',
  emoji: '🍽️', logo_url: null, plan: 'free', slug: `${city}-lugar-${id}`,
  city_slug: city, status: 'approved', schedule: {}, rating: 4.5,
  review_count: 3, photos: [], booking_config: {}, updated_at: '2026-12-13T00:00:00Z',
});

describe('TTL por sección (opción B)', () => {
  it('ciudad 6 h, ficha 1 min, menú 30 min, precios 24 h, ratings 7 días', () => {
    expect(CITY_PINS_CACHE_TTL_MS).toBe(6 * H);
    expect(BIZ_DETAIL_CACHE_TTL_MS).toBe(60 * 1000);
    expect(MENU_CACHE_TTL_MS).toBe(30 * 60 * 1000);
    expect(MENU_PRICE_RANGES_REVALIDATE_MS).toBe(24 * H);
    expect(GOOGLE_RATINGS_CACHE_TTL_MS).toBe(7 * 24 * H);
  });

  it('caso Tela: ficha guardada hace 2 min revalida al abrir; hace 30 s no repite', () => {
    const now = Date.now();
    expect(isSavedAtFresh(now - 2 * 60 * 1000, now, BIZ_DETAIL_CACHE_TTL_MS)).toBe(false);
    expect(isSavedAtFresh(now - 30 * 1000, now, BIZ_DETAIL_CACHE_TTL_MS)).toBe(true);
  });

  it('sin sello no hay frescura; sello futuro lejano tampoco', () => {
    const now = Date.now();
    expect(isSavedAtFresh(now - H, now, 6 * H)).toBe(true);
    expect(isSavedAtFresh(now - 7 * H, now, 6 * H)).toBe(false);
    expect(isSavedAtFresh(0, now, 6 * H)).toBe(false);
    expect(isSavedAtFresh(undefined, now, 6 * H)).toBe(false);
    expect(isSavedAtFresh(now + 24 * H, now, 6 * H)).toBe(false);
  });
});

describe('cityPins en IndexedDB: LRU de 2 ciudades y zona', () => {
  it('guarda, lee y poda la ciudad menos usada al guardar la tercera', async () => {
    const idb = makeFakeIndexedDB();
    const now = Date.now();
    await writeCityPinsCache('tepic', [pin(1)], { zone: ['tepic'], nowMs: now - 3000, idbFactory: idb });
    await writeCityPinsCache('mazatlan', [pin(2, 'mazatlan')], { zone: ['mazatlan'], nowMs: now - 2000, idbFactory: idb });
    // Leer tepic la vuelve la más usada: la que sale es mazatlán.
    const readTepic = await readCityPinsCache('tepic', { idbFactory: idb });
    expect(readTepic.pins).toHaveLength(1);
    expect(readTepic.zone).toEqual(['tepic']);
    await writeCityPinsCache('guadalajara', [pin(3, 'guadalajara')], { zone: ['guadalajara', 'zapopan'], nowMs: now, idbFactory: idb });
    expect(await readCityPinsCache('mazatlan', { idbFactory: idb })).toBeNull();
    expect((await readCityPinsCache('tepic', { idbFactory: idb }))?.pins).toHaveLength(1);
    expect((await readCityPinsCache('guadalajara', { idbFactory: idb }))?.zone).toEqual(['guadalajara', 'zapopan']);
  });

  it('sin IndexedDB leer es null y guardar false, sin lanzar', async () => {
    vi.stubGlobal('indexedDB', undefined);
    await expect(readCityPinsCache('tepic')).resolves.toBeNull();
    await expect(writeCityPinsCache('tepic', [pin(1)])).resolves.toBe(false);
    vi.unstubAllGlobals();
  });

  it('frescura de 6 h y cobertura de zona', () => {
    const now = Date.now();
    expect(isCityPinsCacheFresh({ savedAt: now - 5 * H }, now)).toBe(true);
    expect(isCityPinsCacheFresh({ savedAt: now - 7 * H }, now)).toBe(false);
    expect(cityPinsZoneCovers(['guadalajara', 'zapopan'], ['guadalajara'])).toBe(true);
    expect(cityPinsZoneCovers(['guadalajara'], ['guadalajara', 'zapopan'])).toBe(false);
    expect(cityPinsZoneCovers([], ['tepic'])).toBe(false);
    expect(cityPinsZoneCovers(['tepic'], [])).toBe(false);
    expect(cityPinsCitiesToEvict([
      { city: 'a', lastUsedAt: 1 }, { city: 'b', lastUsedAt: 2 }, { city: 'c', lastUsedAt: 3 },
    ], 'c')).toEqual(['a']);
  });
});

describe('loadCityPins pinta IndexedDB y revalida solo si toca', () => {
  let storage;
  let get;

  beforeEach(() => {
    storage = makeStorage({ cg_city_slug: 'tepic' });
    vi.stubGlobal('localStorage', storage);
    updateMetroZones([{ slug: 'tepic', name: 'Tepic', state: 'Nayarit' }]);
    store.setState({
      cityPins: [], cityPinsCity: null, timeBasedBiz: [], timeBasedBizCity: null,
      cities: [{ slug: 'tepic', name: 'Tepic', state: 'Nayarit' }],
    });
    get = vi.spyOn(db, 'get');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    updateMetroZones([]);
  });

  it('guardado fresco: pinta la ciudad completa sin pedir a la red', async () => {
    const idb = makeFakeIndexedDB();
    vi.stubGlobal('indexedDB', idb);
    await writeCityPinsCache('tepic', [pin(1), pin(2)], { zone: ['tepic'], idbFactory: idb });
    get.mockRejectedValue(new Error('no debería pedir'));
    await store.getState().loadCityPins('tepic');
    expect(get).not.toHaveBeenCalled();
    expect(store.getState().cityPins).toHaveLength(2);
    expect(store.getState().timeBasedBiz).toHaveLength(2);
    expect(store.getState().timeBasedBizCity).toBe('tepic');
  });

  it('guardado viejo: pinta lo guardado y refresca por detrás', async () => {
    const idb = makeFakeIndexedDB();
    vi.stubGlobal('indexedDB', idb);
    await writeCityPinsCache('tepic', [pin(1)], { zone: ['tepic'], nowMs: Date.now() - 7 * H, idbFactory: idb });
    get.mockResolvedValue([pin(1), pin(2), pin(3)]);
    await store.getState().loadCityPins('tepic');
    expect(get).toHaveBeenCalledTimes(1);
    expect(store.getState().cityPins).toHaveLength(3);
    // La ciudad refrescada queda guardada para el próximo arranque.
    await vi.waitFor(async () => {
      const entry = await readCityPinsCache('tepic', { idbFactory: idb });
      expect(entry.pins).toHaveLength(3);
      expect(isCityPinsCacheFresh(entry)).toBe(true);
    });
  });

  it('sin red con guardado viejo: se queda lo guardado, no se vacía', async () => {
    const idb = makeFakeIndexedDB();
    vi.stubGlobal('indexedDB', idb);
    await writeCityPinsCache('tepic', [pin(1), pin(2)], { zone: ['tepic'], nowMs: Date.now() - 7 * H, idbFactory: idb });
    get.mockRejectedValue(new Error('offline'));
    await store.getState().loadCityPins('tepic');
    expect(store.getState().cityPins).toHaveLength(2);
    expect(store.getState().cityPinsCity).toBe('tepic');
  });

  it('una respuesta estrecha no pisa la ciudad ancha guardada', async () => {
    const idb = makeFakeIndexedDB();
    vi.stubGlobal('indexedDB', idb);
    updateMetroZones([]);
    store.setState({ cities: [] });
    const wide = [pin(1, 'guadalajara'), pin(2, 'zapopan')];
    await writeCityPinsCache('guadalajara', wide, {
      zone: ['guadalajara', 'zapopan'], nowMs: Date.now() - 7 * H, idbFactory: idb,
    });
    get.mockResolvedValue([pin(1, 'guadalajara')]);
    await store.getState().loadCityPins('guadalajara');
    expect(store.getState().cityPins).toHaveLength(2);
    const entry = await readCityPinsCache('guadalajara', { idbFactory: idb });
    expect(entry.pins).toHaveLength(2);
    expect(entry.zone).toEqual(['guadalajara', 'zapopan']);
  });

  it('en frío sin guardado la red sigue siendo el contenido', async () => {
    const idb = makeFakeIndexedDB();
    vi.stubGlobal('indexedDB', idb);
    get.mockResolvedValue([pin(1)]);
    await store.getState().loadCityPins('tepic');
    expect(get).toHaveBeenCalledTimes(1);
    expect(store.getState().cityPins).toHaveLength(1);
  });
});

describe('ficha y menú guardados con sello por sección', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', makeStorage());
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('la ficha se lee con su savedAt y por slug con ciudad', () => {
    const now = Date.now();
    saveBizCache('biz-1', {
      id: 'biz-1', slug: 'tepic-umami', city_slug: 'tepic', name: 'Umami',
      schedule: '{"type":"regular"}', photos: '[{"url":"https://ejemplo/f.webp"}]',
    }, now - H);
    const entry = readBizCacheEntry('biz-1');
    expect(entry.savedAt).toBe(now - H);
    expect(entry.data.schedule).toEqual({ type: 'regular' });
    expect(entry.data.photos[0].url).toContain('f.webp');
    expect(readBizCacheEntryBySlug(['umami', 'tepic-umami'], { citySlug: 'tepic' })?.data.id).toBe('biz-1');
    // Misma slug corto en otra ciudad no pinta la ficha equivocada.
    expect(readBizCacheEntryBySlug(['tepic-umami'], { citySlug: 'mazatlan' })).toBeNull();
  });

  it('mergeCachedBusiness: la tarjeta manda, lo guardado completa', () => {
    const merged = mergeCachedBusiness(
      { id: 'biz-1', name: 'Umami Nuevo', plan: 'elite', photos: [], description: '' },
      { id: 'biz-1', name: 'Umami Viejo', plan: 'free', description: 'Ramen', address: 'Calle 1', photos: [{ url: 'x' }] },
    );
    expect(merged.name).toBe('Umami Nuevo');
    expect(merged.plan).toBe('elite');
    expect(merged.description).toBe('Ramen');
    expect(merged.address).toBe('Calle 1');
    expect(merged.photos).toEqual([{ url: 'x' }]);
  });

  it('menú: nombres, productos por categoría y promos con su sello', () => {
    const now = Date.now();
    const tree = [
      { id: 'c1', name: 'Ramen', sort_order: 1, store_products: [{ id: 'p1', name: 'Shoyu', price: 120, sort_order: 1, promotion: { enabled: true } }] },
      { id: 'c2', name: 'Bebidas', sort_order: 2, store_products: [{ id: 'p2', name: 'Té', price: 40, sort_order: 1 }] },
    ];
    saveMenuCache('biz-1', tree, now - 2 * H);
    // Refrescar una categoría no rejuvenece a la otra.
    saveMenuCategoryProducts('biz-1', 'c1', tree[0].store_products, now);
    expect(readMenuCategoryProductsEntry('biz-1', 'c1').savedAt).toBe(now);
    expect(readMenuCategoryProductsEntry('biz-1', 'c2').savedAt).toBe(now - 2 * H);
    const entries = readMenuCategoryProductsEntries('biz-1', ['c1', 'c2', 'cX']);
    expect([...entries.keys()]).toEqual(['c1', 'c2']);
    // Nombres derivados del árbol completo, con el sello del árbol.
    const names = readMenuNamesCacheEntry('biz-1');
    expect(names.data.map((c) => c.name)).toEqual(['Ramen', 'Bebidas']);
    expect(names.savedAt).toBe(now - 2 * H);
    // Promos derivadas solo con el árbol completo; sello conservador.
    const promos = readCachedMenuPromotionsEntry('biz-1');
    expect(promos.data.map((p) => p.id)).toEqual(['p1']);
    expect(promos.data[0].cat_name).toBe('Ramen');
    expect(promos.savedAt).toBe(now - 2 * H);
    expect(readCachedHasMenuEntry('biz-1')).toEqual({ data: true, savedAt: now - 2 * H });
  });

  it('árbol parcial no sirve como nombres ni como promos', () => {
    saveMenuCategoryProducts('biz-2', 'c1', [{ id: 'p1', promotion: { enabled: true } }]);
    expect(readMenuNamesCacheEntry('biz-2')).toBeNull();
    expect(readCachedMenuPromotionsEntry('biz-2')).toBeNull();
    // Pero sí sabe que hay menú.
    expect(readCachedHasMenuEntry('biz-2')?.data).toBe(true);
  });

  it('nombres vacíos guardados = no hay menú sabido', () => {
    const now = Date.now();
    saveMenuNamesCache('biz-3', [], now);
    expect(readCachedHasMenuEntry('biz-3')).toEqual({ data: false, savedAt: now });
    expect(readCachedHasMenuEntry('biz-sin-nada')).toBeNull();
  });
});

describe('ratings de Google guardados en el teléfono', () => {
  let storage;
  beforeEach(() => {
    storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
    store.setState({ googleRatings: {}, googleRatingsLoaded: false });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('roundtrip con expiresAt y corrupto devuelve null', () => {
    const now = Date.now();
    writeCachedGoogleRatings({ 'biz-1': { rating: 4.5, count: 4569, expiresAt: '2026-12-10T00:00:00Z' } }, storage, now);
    const entry = readCachedGoogleRatings(storage);
    expect(entry.savedAt).toBe(now);
    expect(entry.ratings['biz-1']).toEqual({ rating: 4.5, count: 4569, expiresAt: '2026-12-10T00:00:00Z' });
    storage.setItem(GOOGLE_RATINGS_CACHE_KEY, '{roto');
    expect(readCachedGoogleRatings(storage)).toBeNull();
  });

  it('fresco (<7 días): pinta lo guardado sin re-leer la tabla', async () => {
    writeCachedGoogleRatings({ 'biz-1': { rating: 4.5, count: 10, expiresAt: null } }, storage, Date.now() - 24 * H);
    const getAll = vi.spyOn(db, 'getAll').mockRejectedValue(new Error('no debería pedir'));
    await store.getState().loadGoogleRatings();
    expect(getAll).not.toHaveBeenCalled();
    expect(store.getState().googleRatings['biz-1'].rating).toBe(4.5);
    expect(store.getState().googleRatingsLoaded).toBe(true);
  });

  it('viejo (>7 días): pinta lo guardado y re-lee la tabla por detrás', async () => {
    writeCachedGoogleRatings({ 'biz-1': { rating: 4.5, count: 10, expiresAt: null } }, storage, Date.now() - 8 * 24 * H);
    const getAll = vi.spyOn(db, 'getAll').mockResolvedValue([
      { business_id: 'biz-1', rating: 4.6, review_count: 12, expires_at: '2027-01-01T00:00:00Z' },
    ]);
    await store.getState().loadGoogleRatings();
    expect(getAll).toHaveBeenCalledTimes(1);
    expect(store.getState().googleRatings['biz-1']).toEqual({ rating: 4.6, count: 12, expiresAt: '2027-01-01T00:00:00Z' });
    expect(readCachedGoogleRatings(storage).ratings['biz-1'].rating).toBe(4.6);
  });

  it('sin red con guardado viejo: se queda el rating pintado', async () => {
    writeCachedGoogleRatings({ 'biz-1': { rating: 4.5, count: 10, expiresAt: null } }, storage, Date.now() - 8 * 24 * H);
    vi.spyOn(db, 'getAll').mockRejectedValue(new Error('offline'));
    await store.getState().loadGoogleRatings();
    expect(store.getState().googleRatings['biz-1'].rating).toBe(4.5);
  });
});

describe('precios del carrusel: no revalidar la consulta cara sin necesidad', () => {
  let storage;
  beforeEach(() => {
    storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('la entrada trae su sello y sameMenuPriceRanges detecta igualdad', () => {
    const now = Date.now();
    const ranges = new Map([['biz-1', { min: 15, max: 260 }]]);
    writeCachedMenuPriceRanges(ranges, storage, now - 30 * H);
    const entry = readCachedMenuPriceRangesEntry(storage, now);
    expect(entry.savedAt).toBe(now - 30 * H);
    expect(sameMenuPriceRanges(entry.ranges, ranges)).toBe(true);
    expect(sameMenuPriceRanges(entry.ranges, new Map([['biz-1', { min: 15, max: 300 }]]))).toBe(false);
    expect(sameMenuPriceRanges(null, ranges)).toBe(false);
  });

  it('paginación: completa con tanda corta, parcial si una tanda falla antes', async () => {
    const shortThenFail = async (offset) => {
      if (offset === 0) return [{ business_id: 'a' }];
      throw new Error('offline');
    };
    await expect(fetchAllMenuPriceRowsWithStatus(shortThenFail, 2))
      .resolves.toEqual({ rows: [{ business_id: 'a' }], complete: true });
    const fullThenFail = async (offset) => {
      if (offset === 0) return [{ business_id: 'a' }, { business_id: 'b' }];
      throw new Error('offline');
    };
    const partial = await fetchAllMenuPriceRowsWithStatus(fullThenFail, 2);
    expect(partial.complete).toBe(false);
    expect(partial.rows).toHaveLength(2);
  });

  it('caché de menos de 24 h: loadMenuPriceRanges no pide a la red', async () => {
    vi.resetModules();
    const { sb } = await import('../lib/supabase.js');
    const get = vi.spyOn(sb, 'get').mockRejectedValue(new Error('no debería pedir'));
    writeCachedMenuPriceRanges(new Map([['biz-1', { min: 15, max: 260 }]]), storage, Date.now() - H);
    const lib = await import('../lib/menuCarousel.js');
    const ranges = await lib.loadMenuPriceRanges();
    expect(get).not.toHaveBeenCalled();
    expect(ranges.get('biz-1')).toEqual({ min: 15, max: 260 });
  });

  it('caché de 30 h: pinta hasta 72 h y refresca por detrás', async () => {
    vi.resetModules();
    const { sb } = await import('../lib/supabase.js');
    const get = vi.spyOn(sb, 'get').mockResolvedValue([
      { business_id: 'biz-1', name: 'Tacos', cheapest: [{ price: 20 }], priciest: [{ price: 300 }] },
    ]);
    writeCachedMenuPriceRanges(new Map([['biz-1', { min: 15, max: 260 }]]), storage, Date.now() - 30 * H);
    const lib = await import('../lib/menuCarousel.js');
    const ranges = await lib.loadMenuPriceRanges();
    expect(get).toHaveBeenCalled();
    expect(ranges.get('biz-1')).toEqual({ min: 20, max: 300 });
    expect(readCachedMenuPriceRangesEntry(storage).savedAt).toBeGreaterThan(Date.now() - H);
  });
});

describe('cableado SWR: ficha, menú y enlace directo pintan lo guardado', () => {
  it('DetailView: initialData de la ficha guardada con su sello y revalidación a 1 min', () => {
    const src = read('../views/DetailView.jsx');
    expect(src).toContain('readBizCacheEntry(selectedId)');
    expect(src).toContain('mergeCachedBusiness(selected, cachedBizEntry.data)');
    expect(src).toContain('initialDataUpdatedAt: cachedBizEntry ? cachedBizEntry.savedAt : undefined');
    expect(src).toContain('BIZ_DETAIL_CACHE_TTL_MS');
    expect(src).toContain('readCachedHasMenuEntry(selectedId)');
  });

  it('MenuView: negocio, nombres, productos y promos con initialData guardado', () => {
    const src = read('../views/MenuView.jsx');
    expect(src).toContain('readBizCacheEntryBySlug');
    expect(src).toContain('initialData: cachedNamesEntry ? cachedNamesEntry.data : undefined');
    expect(src).toContain('readMenuCategoryProductsEntries(bizId, names.map((c) => c.id))');
    expect(src).toContain('readCachedMenuPromotionsEntry(bizId)');
    expect(src).toContain('saveBizCache(businessData.id, businessData)');
    // Sin datos guardados, la única pantalla de carga de siempre.
    expect(src).toContain('if (loading || (biz && namesLoading))');
    expect(src).toContain('<MenuLoadingScreen business={biz || null} storeLabel="menú" dark={dark} />');
  });

  it('App: enlace directo pinta la ficha guardada y refresca detrás', () => {
    const src = read('../App.jsx');
    expect(src).toContain('readBizCacheEntryBySlug([urlB, shortSlug]');
    expect(src).toContain('isSavedAtFresh(cachedEntry.savedAt, Date.now(), BIZ_DETAIL_CACHE_TTL_MS)');
    expect(src).toContain('saveBizCache(parsedB.id, parsedB)');
  });

  it('store: cityPins se lee y se guarda en IndexedDB', () => {
    const src = read('../store/useDataStore.js');
    expect(src).toContain('readCityPinsCache(targetCity)');
    expect(src).toContain('writeCityPinsCache(targetCity, pins, { zone: currentZone })');
    expect(src).toContain('readCachedGoogleRatings()');
    expect(src).toContain('GOOGLE_RATINGS_CACHE_TTL_MS');
  });

  it('panel del dueño: el árbol editado actualiza la copia del teléfono', () => {
    const src = read('../components/store/StoreAdminPanel.jsx');
    expect(src).toContain('saveMenuCache(business.id, data)');
    expect(src).toContain('saveMenuNamesCache(business.id,');
  });
});
