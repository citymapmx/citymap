import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  fetchAllMenuPriceRows,
  priceRangeByBusiness,
  menuBusinessesForCity,
  MENU_PRICES_PAGE_SIZE,
} from '../lib/menuCarousel.js';

// Paginación de precios mínimos del carrusel (11 dic 2026, Jonathan:
// La Leche, La Palapa y Hacienda San Ángel, con menú cargado y plan
// Ventas en Puerto Vallarta, no salían en el carrusel; solo Campomar).
// Causa: la carga de precios pedía store_categories sin paginar y
// PostgREST devuelve máximo 1.000 filas; la tabla ya pasó de 1.000
// categorías (1.451 filas / 91 negocios medidos en la API real), así
// que los negocios cargados después no tenían precios en la
// respuesta y menuBusinessesForCity los excluía del pool.
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const lib = read('../lib/menuCarousel.js');

const row = (business_id, name, price, maxPrice = price) => ({
  business_id,
  name,
  cheapest: [{ price }],
  priciest: [{ price: maxPrice }],
});

describe('carrusel de menús: paginación de precios mínimos', () => {
  it('el tamaño de página es el tope de PostgREST (1.000)', () => {
    expect(MENU_PRICES_PAGE_SIZE).toBe(1000);
  });

  it('con más de una página, un negocio de la segunda entra al pool con su rango', async () => {
    // Página de 2 filas: Campomar llena la primera; La Leche solo
    // aparece en la segunda, como pasaba en producción.
    const pages = [
      [row('campomar', 'CEVICHES', 335), row('campomar', 'AGUACHILES', 335)],
      [row('la-leche', 'ENTRADAS', 180, 240), row('la-leche', 'PLATOS FUERTES', 260, 320)],
      [row('la-palapa', 'MARISCOS', 250)],
    ];
    const calls = [];
    const rows = await fetchAllMenuPriceRows(async (offset, limit) => {
      calls.push([offset, limit]);
      return pages[offset / limit] || [];
    }, 2);
    // Tandas en paralelo (11 dic 2026): la primera ronda pide los
    // offsets 0 y 2 a la vez; como ambas vienen llenas, la segunda
    // ronda pide 4 y 6 (la 6 es especulativa y regresa vacía).
    expect(calls).toEqual([[0, 2], [2, 2], [4, 2], [6, 2]]);
    expect(rows).toHaveLength(5);

    const priceRanges = priceRangeByBusiness(rows);
    expect(priceRanges.get('la-leche')).toEqual({ min: 180, max: 320 });
    expect(priceRanges.get('la-palapa')).toEqual({ min: 250, max: 250 });

    const pool = [
      { id: 'campomar', name: 'Campomar', slug: 'puerto-vallarta-campomar', city_slug: 'puerto-vallarta', status: 'approved', plan: 'fideliza', photos: [{ url: 'https://x/c.webp' }], rating: 4.6, review_count: 20 },
      { id: 'la-leche', name: 'La Leche Almacén Gourmet', slug: 'puerto-vallarta-la-leche', city_slug: 'puerto-vallarta', status: 'approved', plan: 'elite', photos: [{ url: 'https://x/l.webp' }], rating: 4.8, review_count: 30 },
      { id: 'la-palapa', name: 'La Palapa Restaurant', slug: 'puerto-vallarta-la-palapa', city_slug: 'puerto-vallarta', status: 'approved', plan: 'elite', photos: [{ url: 'https://x/p.webp' }], rating: 4.7, review_count: 25 },
    ];
    const items = menuBusinessesForCity(pool, priceRanges, 'puerto-vallarta');
    expect(items.map((i) => i.id).sort()).toEqual(['campomar', 'la-leche', 'la-palapa']);
    expect(items.find((i) => i.id === 'la-leche').minPrice).toBe(180);
    expect(items.find((i) => i.id === 'la-leche').maxPrice).toBe(320);
  });

  it('una sola página (menos filas que el tamaño): la tanda especulativa regresa vacía y se descarta', async () => {
    const calls = [];
    const rows = await fetchAllMenuPriceRows(async (offset, limit) => {
      calls.push([offset, limit]);
      return offset === 0 ? [row('a', 'TACOS', 50)] : [];
    }, 1000);
    // En paralelo se piden los offsets 0 y 1.000 a la vez; la primera
    // tanda corta marca el final y la especulativa no aporta filas.
    expect(calls).toEqual([[0, 1000], [1000, 1000]]);
    expect(rows).toHaveLength(1);
    expect(priceRangeByBusiness(rows).get('a')).toEqual({ min: 50, max: 50 });
  });

  it('total exacto múltiplo de la página: pide una tanda más, vacía, y para', async () => {
    const pages = [
      [row('a', 'TACOS', 50), row('b', 'TACOS', 60)],
      [],
    ];
    let calls = 0;
    const rows = await fetchAllMenuPriceRows(async (offset, limit) => {
      calls += 1;
      return pages[offset / limit] || [];
    }, 2);
    expect(calls).toBe(2);
    expect(rows).toHaveLength(2);
  });

  it('fallo de red en la primera tanda: sin filas, sin lanzar (carrusel oculto, como antes)', async () => {
    const rows = await fetchAllMenuPriceRows(async () => {
      throw new Error('sin red');
    }, 2);
    expect(rows).toEqual([]);
    expect(priceRangeByBusiness(rows).size).toBe(0);
  });

  it('fallo en una tanda posterior: se usa lo acumulado, el carrusel no desaparece', async () => {
    let calls = 0;
    const rows = await fetchAllMenuPriceRows(async () => {
      calls += 1;
      if (calls === 1) return [row('a', 'TACOS', 50), row('b', 'TACOS', 60)];
      throw new Error('sin red');
    }, 2);
    expect(rows).toHaveLength(2);
    expect(priceRangeByBusiness(rows).get('a')).toEqual({ min: 50, max: 50 });
  });

  it('la regla sin bebidas sigue intacta entre páginas', async () => {
    const pages = [
      [row('a', 'TACOS', 90, 90), row('a', 'BEBIDAS', 30, 45)],
      [row('a', 'POSTRES', 70)],
    ];
    const rows = await fetchAllMenuPriceRows(
      async (offset, limit) => pages[offset / limit] || [],
      2,
    );
    // El refresco de $30 no entra al rango: manda la comida ($70-$90).
    expect(priceRangeByBusiness(rows).get('a')).toEqual({ min: 70, max: 90 });
  });

  it('cableado: loadMenuPriceRanges pagina con limit/offset y orden estable, cacheada por sesión', () => {
    expect(lib).toContain('fetchAllMenuPriceRowsWithStatus((offset, limit) =>');
    expect(lib).toContain('&order=id.asc&limit=${limit}&offset=${offset}');
    expect(lib).toContain('priceRangesPromise');
    expect(lib).toContain('cheapest.limit=1');
    expect(lib).toContain('priciest.limit=1');
  });
});
