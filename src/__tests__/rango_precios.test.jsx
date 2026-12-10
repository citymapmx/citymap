// Rango de precios en tarjetas y ficha (28 nov 2026, Jonathan:
// «Mostrarlo en tarjetas y ficha»).
// - `businesses.price` ya viene lleno en 810/812 negocios ($ 253,
//   $$ 459, $$$ 98; medido 28 nov 2026): el trabajo es mostrarlo.
// - La tarjeta (BusinessCard, sus 3 variantes) y la ficha
//   (DetailView) lo pintan junto a la calificación: «★ 4.7 (1,234) · $$».
// - Sin price no se muestra nada; un precio no estándar («Desde $44 USD»,
//   «14 €») se muestra tal cual desde la TARJ-M2 (7 dic 2026): antes
//   formatPriceRange lo filtraba y esos negocios salían sin precio.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { formatPriceRange } from '../lib/utils.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('formatPriceRange', () => {
  it('pasa $ / $$ / $$$ / $$$$ y recorta espacios', () => {
    expect(formatPriceRange('$')).toBe('$');
    expect(formatPriceRange('$$')).toBe('$$');
    expect(formatPriceRange('$$$')).toBe('$$$');
    expect(formatPriceRange('$$$$')).toBe('$$$$');
    expect(formatPriceRange(' $$ ')).toBe('$$');
  });

  it('sin rango devuelve null', () => {
    expect(formatPriceRange(null)).toBe(null);
    expect(formatPriceRange(undefined)).toBe(null);
    expect(formatPriceRange('')).toBe(null);
    expect(formatPriceRange('   ')).toBe(null);
  });

  it('precios no estándar se muestran tal cual (TARJ-M2, 7 dic 2026)', () => {
    expect(formatPriceRange('Gratis')).toBe('Gratis');
    expect(formatPriceRange('$100')).toBe('$100');
    expect(formatPriceRange('$$$$$')).toBe('$$$$$');
    expect(formatPriceRange('Desde $44 USD')).toBe('Desde $44 USD');
    expect(formatPriceRange('14 €')).toBe('14 €');
    expect(formatPriceRange('$ $')).toBe('$ $');
  });

  it('valores no textuales devuelven null', () => {
    expect(formatPriceRange(2)).toBe(null);
    expect(formatPriceRange(0)).toBe(null);
    expect(formatPriceRange({})).toBe(null);
  });
});

describe('el store trae price en las consultas de negocios', () => {
  it('useDataStore: las 5 listas de negocios piden price (y top lugares lo hereda de cityPins)', () => {
    const store = read('../store/useDataStore.js');
    // Cada lista termina su select con ,price": principal, pines del
    // mapa, búsqueda/paginación, destacados y cerca de ti. Top lugares
    // ya no consulta: deriva de cityPins, cuyo select también trae
    // price, así que sus tarjetas siguen mostrando el rango.
    // H11 (rapidez gama baja, 10 dic 2026): el select de cityPins ya no
    // termina en ,price" sino en ,price,updated_at" (la huella de
    // cambio de la revalidación); sigue pidiendo price igual.
    expect((store.match(/,price("|,updated_at")/g) || []).length).toBe(5);
    expect(store).toContain('topLugaresCandidates(get().cityPins)');
  });

  it('GlobalHomeView: sus 2 consultas de negocios piden price', () => {
    const src = read('../views/GlobalHomeView.jsx');
    expect((src.match(/created_at,price&status/g) || []).length).toBe(2);
  });
});

describe('la tarjeta muestra el rango junto a la calificación', () => {
  it('BusinessCard: renderRatingRow pinta priceLabel con · separador', () => {
    const src = read('../components/cards/BusinessCard.jsx');
    expect(src).toContain('formatPriceRange(b?.price)');
    expect(src).toContain('{priceLabel}');
    // Las 3 variantes (compacta, destacado, featured) pasan por
    // renderRatingRow: un solo sitio pinta el precio en todas.
    expect((src.match(/renderRatingRow\(/g) || []).length).toBe(3);
  });
});

describe('la ficha muestra el rango junto a la calificación', () => {
  it('DetailView: el bloque de calificación pinta priceLabel', () => {
    const src = read('../views/DetailView.jsx');
    expect(src).toContain('formatPriceRange(business?.price)');
    expect(src).toContain('{priceLabel}');
  });

  it('DetailView: sin price no se pinta nada (el · va con el precio)', () => {
    const src = read('../views/DetailView.jsx');
    // El separador · solo existe dentro del bloque {priceLabel && ...}.
    const idx = src.indexOf('formatPriceRange(business?.price)');
    expect(idx).toBeGreaterThan(-1);
    expect(src.indexOf('{priceLabel && (', idx)).toBeGreaterThan(-1);
  });
});
