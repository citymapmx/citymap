import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  fetchAllMenuMinPriceRows,
  minPriceByBusiness,
  menuBusinessesForCity,
  MENU_MIN_PRICES_PAGE_SIZE,
} from '../lib/menuCarousel.js';

// Paginación de precios mínimos del carrusel (11 dic 2026, Jonathan:
// La Leche, La Palapa y Hacienda San Ángel, con menú cargado y plan
// Ventas en Puerto Vallarta, no salían en el carrusel; solo Campomar).
// Causa: loadMenuMinPrices pedía store_categories sin paginar y
// PostgREST devuelve máximo 1.000 filas; la tabla ya pasó de 1.000
// categorías (1.451 filas / 91 negocios medidos en la API real), así
// que los negocios cargados después no tenían precio mínimo en la
// respuesta y menuBusinessesForCity los excluía del pool.
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const lib = read('../lib/menuCarousel.js');

const row = (business_id, name, price) => ({
  business_id,
  name,
  store_products: [{ price }],
});

describe('carrusel de menús: paginación de precios mínimos', () => {
  it('el tamaño de página es el tope de PostgREST (1.000)', () => {
    expect(MENU_MIN_PRICES_PAGE_SIZE).toBe(1000);
  });

  it('con más de una página, un negocio de la segunda entra al pool con su mínimo', async () => {
    // Página de 2 filas: Campomar llena la primera; La Leche solo
    // aparece en la segunda, como pasaba en producción.
    const pages = [
      [row('campomar', 'CEVICHES', 335), row('campomar', 'AGUACHILES', 335)],
      [row('la-leche', 'ENTRADAS', 180), row('la-leche', 'PLATOS FUERTES', 320)],
      [row('la-palapa', 'MARISCOS', 250)],
    ];
    const calls = [];
    const rows = await fetchAllMenuMinPriceRows(async (offset, limit) => {
      calls.push([offset, limit]);
      return pages[offset / limit] || [];
    }, 2);
    expect(calls).toEqual([[0, 2], [2, 2], [4, 2]]);
    expect(rows).toHaveLength(5);

    const minPrices = minPriceByBusiness(rows);
    expect(minPrices.get('la-leche')).toBe(180);
    expect(minPrices.get('la-palapa')).toBe(250);

    const pool = [
      { id: 'campomar', name: 'Campomar', slug: 'puerto-vallarta-campomar', city_slug: 'puerto-vallarta', status: 'approved', plan: 'fideliza', photos: [{ url: 'https://x/c.webp' }], rating: 4.6, review_count: 20 },
      { id: 'la-leche', name: 'La Leche Almacén Gourmet', slug: 'puerto-vallarta-la-leche', city_slug: 'puerto-vallarta', status: 'approved', plan: 'elite', photos: [{ url: 'https://x/l.webp' }], rating: 4.8, review_count: 30 },
      { id: 'la-palapa', name: 'La Palapa Restaurant', slug: 'puerto-vallarta-la-palapa', city_slug: 'puerto-vallarta', status: 'approved', plan: 'elite', photos: [{ url: 'https://x/p.webp' }], rating: 4.7, review_count: 25 },
    ];
    const items = menuBusinessesForCity(pool, minPrices, 'puerto-vallarta');
    expect(items.map((i) => i.id).sort()).toEqual(['campomar', 'la-leche', 'la-palapa']);
    expect(items.find((i) => i.id === 'la-leche').minPrice).toBe(180);
  });

  it('una sola página (menos filas que el tamaño) hace una sola petición', async () => {
    let calls = 0;
    const rows = await fetchAllMenuMinPriceRows(async () => {
      calls += 1;
      return [row('a', 'TACOS', 50)];
    }, 1000);
    expect(calls).toBe(1);
    expect(rows).toHaveLength(1);
    expect(minPriceByBusiness(rows).get('a')).toBe(50);
  });

  it('total exacto múltiplo de la página: pide una tanda más, vacía, y para', async () => {
    const pages = [
      [row('a', 'TACOS', 50), row('b', 'TACOS', 60)],
      [],
    ];
    let calls = 0;
    const rows = await fetchAllMenuMinPriceRows(async (offset, limit) => {
      calls += 1;
      return pages[offset / limit] || [];
    }, 2);
    expect(calls).toBe(2);
    expect(rows).toHaveLength(2);
  });

  it('fallo de red en la primera tanda: sin filas, sin lanzar (carrusel oculto, como antes)', async () => {
    const rows = await fetchAllMenuMinPriceRows(async () => {
      throw new Error('sin red');
    }, 2);
    expect(rows).toEqual([]);
    expect(minPriceByBusiness(rows).size).toBe(0);
  });

  it('fallo en una tanda posterior: se usa lo acumulado, el carrusel no desaparece', async () => {
    let calls = 0;
    const rows = await fetchAllMenuMinPriceRows(async () => {
      calls += 1;
      if (calls === 1) return [row('a', 'TACOS', 50), row('b', 'TACOS', 60)];
      throw new Error('sin red');
    }, 2);
    expect(rows).toHaveLength(2);
    expect(minPriceByBusiness(rows).get('a')).toBe(50);
  });

  it('la regla sin bebidas sigue intacta entre páginas', async () => {
    const pages = [
      [row('a', 'TACOS', 90), row('a', 'BEBIDAS', 30)],
      [row('a', 'POSTRES', 70)],
    ];
    const rows = await fetchAllMenuMinPriceRows(
      async (offset, limit) => pages[offset / limit] || [],
      2,
    );
    // El refresco de $30 no es el «desde $X»: manda la comida ($70).
    expect(minPriceByBusiness(rows).get('a')).toBe(70);
  });

  it('cableado: loadMenuMinPrices pagina con limit/offset y orden estable, cacheada por sesión', () => {
    expect(lib).toContain('fetchAllMenuMinPriceRows((offset, limit) =>');
    expect(lib).toContain('&order=id.asc&limit=${limit}&offset=${offset}');
    expect(lib).toContain('minPricesPromise');
    expect(lib).toContain('store_products.limit=1');
  });
});
