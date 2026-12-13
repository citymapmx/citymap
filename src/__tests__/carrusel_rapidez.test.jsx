import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  fetchAllMenuPriceRows,
  priceRangeByBusiness,
  menuPriceRangesDayKey,
  readCachedMenuPriceRanges,
  writeCachedMenuPriceRanges,
  MENU_PRICE_RANGES_CACHE_KEY,
  MENU_PRICES_PARALLEL_PAGES,
} from '../lib/menuCarousel.js';

// Rapidez del carrusel de menús (11 dic 2026, Jonathan, captura en
// Tlaquepaque: «lo del menú tarda mucho en cargar, es lo que más
// tarda»). Medido: la consulta de precios tardaba ~6,6 s con las dos
// tandas secuenciales (el costo está en el cálculo del servidor) y
// cada arranque en frío la repetía. Arreglos de código: tandas en
// paralelo (~3,9 s medidos) y caché en localStorage (visitas repetidas
// al instante, refresco en segundo plano). El índice en la base va
// aparte por editor SQL. 13 dic 2026 (opción A, «que se quede la
// información»): la caché ya no vence a medianoche, vale 72 h desde
// que se guardó (mismo TTL que la caché de ciudad, lib/cacheTtl.js).
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const lib = read('../lib/menuCarousel.js');
const src = read('../components/home/MenuCarousel.jsx');

const row = (business_id, name, price, maxPrice = price) => ({
  business_id,
  name,
  cheapest: [{ price }],
  priciest: [{ price: maxPrice }],
});

const fakeStorage = (initial = {}) => {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
  };
};

describe('carrusel de menús: tandas en paralelo', () => {
  it('pide las dos primeras tandas a la vez, sin esperar a que resuelva la primera', async () => {
    expect(MENU_PRICES_PARALLEL_PAGES).toBe(2);
    const requested = [];
    const resolvers = new Map();
    const promise = fetchAllMenuPriceRows((offset, limit) => {
      requested.push([offset, limit]);
      return new Promise((resolve) => { resolvers.set(offset, resolve); });
    }, 2);
    // Antes de resolver ninguna, ya se pidieron los offsets 0 y 2.
    expect(requested).toEqual([[0, 2], [2, 2]]);
    // La segunda resuelve primero: el orden de las filas no cambia.
    resolvers.get(2)([row('b', 'TACOS', 60)]);
    resolvers.get(0)([row('a', 'TACOS', 50), row('a', 'POSTRES', 70)]);
    const rows = await promise;
    expect(rows.map((r) => r.business_id)).toEqual(['a', 'a', 'b']);
    expect(priceRangeByBusiness(rows).get('a')).toEqual({ min: 50, max: 70 });
  });

  it('si la primera tanda falla y la especulativa no, no se muestra nada (semántica de siempre)', async () => {
    const rows = await fetchAllMenuPriceRows(async (offset) => {
      if (offset === 0) throw new Error('sin red');
      return [row('b', 'TACOS', 60), row('c', 'TACOS', 70)];
    }, 2);
    expect(rows).toEqual([]);
    expect(priceRangeByBusiness(rows).size).toBe(0);
  });

  it('si falla una tanda posterior, se usa lo acumulado y no se piden más rondas', async () => {
    const calls = [];
    const rows = await fetchAllMenuPriceRows(async (offset, limit) => {
      calls.push(offset);
      if (offset === 0) return [row('a', 'TACOS', 50), row('b', 'TACOS', 60)];
      throw new Error('sin red');
    }, 2);
    expect(rows).toHaveLength(2);
    expect(calls).toEqual([0, 2]);
  });

  it('la tanda corta marca el final: lo especulativo posterior se descarta', async () => {
    const rows = await fetchAllMenuPriceRows(async (offset) => (
      offset === 0
        ? [row('a', 'TACOS', 50)]
        : [row('fantasma', 'TACOS', 10), row('fantasma', 'POSTRES', 20)]
    ), 2);
    expect(rows).toHaveLength(1);
    expect(priceRangeByBusiness(rows).has('fantasma')).toBe(false);
  });
});

describe('carrusel de menús: caché con TTL de 72 h en localStorage', () => {
  const now = new Date(2026, 11, 13, 12, 0).getTime();
  const today = '2026-12-13';
  const ranges = new Map([
    ['roma-pizza', { min: 15, max: 260 }],
    ['campomar', { min: 335, max: 890 }],
  ]);

  it('guardar y leer devuelve los rangos tal cual', () => {
    const storage = fakeStorage();
    writeCachedMenuPriceRanges(ranges, storage, now);
    const cached = readCachedMenuPriceRanges(storage, now);
    expect(cached).toBeInstanceOf(Map);
    expect(cached.get('roma-pizza')).toEqual({ min: 15, max: 260 });
    expect(cached.get('campomar')).toEqual({ min: 335, max: 890 });
  });

  it('la caché de ayer (y la de hace 71 h) SÍ se sirve: ya no vence a medianoche', () => {
    const storage = fakeStorage();
    writeCachedMenuPriceRanges(ranges, storage, now - 24 * 60 * 60 * 1000);
    expect(readCachedMenuPriceRanges(storage, now)?.get('roma-pizza'))
      .toEqual({ min: 15, max: 260 });
    const casi = fakeStorage();
    writeCachedMenuPriceRanges(ranges, casi, now - 71 * 60 * 60 * 1000);
    expect(readCachedMenuPriceRanges(casi, now)).not.toBeNull();
  });

  it('pasadas las 72 h la caché vence y se carga normal', () => {
    const storage = fakeStorage();
    writeCachedMenuPriceRanges(ranges, storage, now - 73 * 60 * 60 * 1000);
    expect(readCachedMenuPriceRanges(storage, now)).toBeNull();
  });

  it('caché vieja solo con day (formato anterior): la de ayer entra, la de hace 4 días no', () => {
    const ayer = fakeStorage({
      [MENU_PRICE_RANGES_CACHE_KEY]: JSON.stringify({
        day: '2026-12-12',
        ranges: { 'roma-pizza': [15, 260] },
      }),
    });
    expect(readCachedMenuPriceRanges(ayer, now)?.get('roma-pizza'))
      .toEqual({ min: 15, max: 260 });
    const vieja = fakeStorage({
      [MENU_PRICE_RANGES_CACHE_KEY]: JSON.stringify({
        day: '2026-12-09',
        ranges: { 'roma-pizza': [15, 260] },
      }),
    });
    expect(readCachedMenuPriceRanges(vieja, now)).toBeNull();
  });

  it('caché corrupto se ignora sin lanzar', () => {
    const roto = fakeStorage({ [MENU_PRICE_RANGES_CACHE_KEY]: '{esto no es json' });
    expect(readCachedMenuPriceRanges(roto, now)).toBeNull();
    const formaRara = fakeStorage({
      [MENU_PRICE_RANGES_CACHE_KEY]: JSON.stringify({ day: today, ranges: [1, 2, 3] }),
    });
    expect(readCachedMenuPriceRanges(formaRara, now)).toBeNull();
    const sinSello = fakeStorage({
      [MENU_PRICE_RANGES_CACHE_KEY]: JSON.stringify({ ranges: { a: [10, 20] } }),
    });
    expect(readCachedMenuPriceRanges(sinSello, now)).toBeNull();
  });

  it('entradas imposibles se saltan; las sanas se quedan', () => {
    const storage = fakeStorage({
      [MENU_PRICE_RANGES_CACHE_KEY]: JSON.stringify({
        day: today,
        ranges: {
          bueno: [50, 120],
          cero: [0, 100],
          invertido: [200, 100],
          texto: ['abc', 100],
          corto: [50],
        },
      }),
    });
    const cached = readCachedMenuPriceRanges(storage, now);
    expect([...cached.keys()]).toEqual(['bueno']);
    expect(cached.get('bueno')).toEqual({ min: 50, max: 120 });
  });

  it('sin storage o con storage que lanza, no rompe nada', () => {
    expect(readCachedMenuPriceRanges(null, now)).toBeNull();
    const explota = {
      getItem: () => { throw new Error('modo privado'); },
      setItem: () => { throw new Error('cuota'); },
    };
    expect(readCachedMenuPriceRanges(explota, now)).toBeNull();
    expect(() => writeCachedMenuPriceRanges(ranges, explota, now)).not.toThrow();
  });

  it('un resultado vacío no pisa el caché bueno', () => {
    const storage = fakeStorage();
    writeCachedMenuPriceRanges(ranges, storage, now);
    writeCachedMenuPriceRanges(new Map(), storage, now);
    expect(readCachedMenuPriceRanges(storage, now).get('roma-pizza'))
      .toEqual({ min: 15, max: 260 });
  });

  it('la clave del día es la fecha local', () => {
    expect(menuPriceRangesDayKey(new Date(2026, 11, 11, 23, 59))).toBe('2026-12-11');
    expect(menuPriceRangesDayKey(new Date(2027, 0, 5, 0, 1))).toBe('2027-01-05');
  });

  it('cableado: el componente arranca con el caché y refresca en segundo plano', () => {
    expect(src).toContain('getCachedMenuPriceRanges');
    expect(src).toContain('useState(() => getCachedMenuPriceRanges())');
    expect(src).toContain('loadMenuPriceRanges()');
    // Si el refresco falla y ya se veía el caché, no desaparece; y
    // si trae lo mismo, no se repinta (opción B).
    expect(src).toContain('sameMenuPriceRanges(prev, map) ? prev : map');
    expect(lib).toContain('if (complete) writeCachedMenuPriceRanges(priceRanges)');
    expect(lib).toContain(MENU_PRICE_RANGES_CACHE_KEY);
  });
});
