import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  fetchAllMenuPriceRows,
  priceRangeByBusiness,
  menuBusinessesForCity,
  formatMenuPriceRangeWithCurrency,
} from '../lib/menuCarousel.js';

// Rango de precios en el carrusel (11 dic 2026, Jonathan, opción C):
// la tarjeta decía «desde $15 MXN» (Roma Pizza Artesanal, Tepic) y
// todos los mínimos se veían muy bajos/engañosos porque salen de lo
// más barato del menú (una salsa, un extra). Ahora la línea es el
// rango de comida del negocio: «$15 – $320 MXN», sin bebidas y con el
// código de moneda de la #671.
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const lib = read('../lib/menuCarousel.js');
const carousel = read('../components/home/MenuCarousel.jsx');

const row = (business_id, name, cheapest, priciest = cheapest) => ({
  business_id,
  name,
  cheapest: [{ price: cheapest }],
  priciest: [{ price: priciest }],
});

describe('carrusel de menús: rango de precios (opción C)', () => {
  it('rango con mínimo y máximo de comida entre categorías', () => {
    const map = priceRangeByBusiness([
      row('roma', 'ENTRADAS', 15, 85),
      row('roma', 'PIZZAS', 145, 320),
      row('roma', 'POSTRES', 60, 95),
    ]);
    expect(map.get('roma')).toEqual({ min: 15, max: 320 });
  });

  it('las bebidas no cuentan ni para el mínimo ni para el máximo', () => {
    const map = priceRangeByBusiness([
      row('roma', 'BEBIDAS', 25, 60),
      row('roma', 'VINOS', 450, 2800),
      row('roma', 'PIZZAS', 145, 320),
    ]);
    // Ni el refresco de $25 baja el mínimo ni la botella de $2,800
    // sube el máximo: manda la comida.
    expect(map.get('roma')).toEqual({ min: 145, max: 320 });
  });

  it('precios 0 y nulos quedan fuera de ambos extremos', () => {
    const map = priceRangeByBusiness([
      { business_id: 'a', name: 'PROMOS', cheapest: [{ price: 0 }], priciest: [{ price: 0 }] },
      { business_id: 'a', name: 'TACOS', cheapest: [{ price: null }], priciest: [{ price: 90 }] },
      { business_id: 'b', name: 'PROMOS', cheapest: [{ price: 0 }], priciest: [{ price: null }] },
    ]);
    expect(map.get('a')).toEqual({ min: 90, max: 90 });
    expect(map.has('b')).toBe(false);
  });

  it('solo bebidas con precio: el negocio sigue fuera del carrusel', () => {
    const map = priceRangeByBusiness([
      row('solo-bebidas', 'CERVEZA', 25, 80),
      row('solo-bebidas', 'VINOS', 90, 900),
    ]);
    expect(map.has('solo-bebidas')).toBe(false);
  });

  it('formato: rango con moneda una sola vez, MXN y USD', () => {
    const cities = [
      { slug: 'tepic', country_code: 'mx' },
      { slug: 'new-york', country_code: 'us' },
    ];
    expect(formatMenuPriceRangeWithCurrency(15, 320, 'tepic', cities)).toBe('$15 – $320 MXN');
    expect(formatMenuPriceRangeWithCurrency(3, 42, 'new-york', cities)).toBe('$3 – $42 USD');
  });

  it('mínimo igual a máximo (o sin máximo): un solo precio, sin rango repetido', () => {
    const cities = [{ slug: 'tepic', country_code: 'mx' }];
    expect(formatMenuPriceRangeWithCurrency(145, 145, 'tepic', cities)).toBe('$145 MXN');
    expect(formatMenuPriceRangeWithCurrency(145, null, 'tepic', cities)).toBe('$145 MXN');
    expect(formatMenuPriceRangeWithCurrency(145, undefined, 'tepic', cities)).toBe('$145 MXN');
    expect(formatMenuPriceRangeWithCurrency(null, 320, 'tepic', cities)).toBe('');
  });

  it('negocio de la segunda página entra al pool con su rango completo', async () => {
    const pages = [
      [row('campomar', 'CEVICHES', 335, 420), row('campomar', 'AGUACHILES', 335, 395)],
      [row('la-leche', 'ENTRADAS', 180, 240), row('la-leche', 'PLATOS FUERTES', 260, 480)],
    ];
    const rows = await fetchAllMenuPriceRows(
      async (offset, limit) => pages[offset / limit] || [],
      2,
    );
    const pool = [
      { id: 'la-leche', name: 'La Leche Almacén Gourmet', slug: 'puerto-vallarta-la-leche', city_slug: 'puerto-vallarta', status: 'approved', plan: 'elite', photos: [{ url: 'https://x/l.webp' }], rating: 4.8, review_count: 30 },
    ];
    const items = menuBusinessesForCity(pool, priceRangeByBusiness(rows), 'puerto-vallarta');
    expect(items).toHaveLength(1);
    expect(items[0].minPrice).toBe(180);
    expect(items[0].maxPrice).toBe(480);
  });

  it('cableado: doble embed cheapest/priciest y la tarjeta ya no dice «desde»', () => {
    expect(lib).toContain('cheapest:store_products(price)');
    expect(lib).toContain('priciest:store_products(price)');
    expect(lib).toContain('&cheapest.order=price.asc.nullslast&cheapest.limit=1');
    expect(lib).toContain('&priciest.order=price.desc.nullslast&priciest.limit=1');
    expect(carousel).toContain('formatMenuPriceRangeWithCurrency(item.minPrice, item.maxPrice, item.citySlug || activeCity, cities || [])');
    expect(carousel).not.toContain('menu_carousel_desde');
  });
});
