import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  MENU_CARD_CUISINE_COLORS,
  menuCardColorForCuisine,
  normalizeCuisineName,
  menuCardColors,
  relativeLuminance,
  menuBusinessesForCity,
} from '../lib/menuCarousel.js';

// Tarjeta del menú con COLOR POR COCINA (10 dic 2026, Jonathan,
// opción B): el panel de texto toma el color de la cocina
// (subcategoría) del negocio. Antes era una paleta fija por hash del
// id (PR #666) y el color NO se relacionaba con el negocio: a Varadero
// (Mariscos, logo azul marino) le tocó rojo, a Akami Sushi verde y a
// Don Birrias Campestre magenta. Texto y botón por luminancia, no a
// ojo. Tabla medida en base: 23 negocios con menú activo.
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const contrast = (a, b) => {
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return (hi + 0.05) / (lo + 0.05);
};

describe('menuCarousel: color por cocina', () => {
  it('los 3 colores fijos que eligió Jonathan en la preview', () => {
    expect(menuCardColorForCuisine('Mariscos')).toBe('#0369A1');
    expect(menuCardColorForCuisine('Sushi')).toBe('#DC2626');
    expect(menuCardColorForCuisine('Tacos')).toBe('#EA580C');
  });

  it('todas las cocinas de los 23 negocios con menú activo tienen su color', () => {
    // Medido en base 10 dic 2026: Mariscos 5, Hamburguesas 5, Tacos 4,
    // Sushi 1, Comida Asiática 1, Snacks 1, Ramen 1 (y 5 sin
    // subcategoría, que quedan en neutro).
    expect(menuCardColorForCuisine('Hamburguesas')).toBe('#92400E');
    expect(menuCardColorForCuisine('Comida Asiática')).toBe('#A16207');
    expect(menuCardColorForCuisine('Snacks')).toBe('#DB2777');
    expect(menuCardColorForCuisine('Ramen')).toBe('#0F766E');
  });

  it('la misma cocina siempre da el mismo color (todos los negocios de esa cocina comparten color)', () => {
    expect(menuCardColorForCuisine('Mariscos')).toBe(menuCardColorForCuisine('Mariscos'));
    expect(menuCardColorForCuisine('Tacos')).toBe(menuCardColorForCuisine('Tacos'));
  });

  it('la clave se normaliza: mayúsculas, espacios y acentos no importan', () => {
    expect(normalizeCuisineName('MARISCOS')).toBe('mariscos');
    expect(normalizeCuisineName('  Sushi  ')).toBe('sushi');
    expect(normalizeCuisineName('Comida Asiática')).toBe('comida asiatica');
    expect(normalizeCuisineName('Café')).toBe('cafe');
    expect(menuCardColorForCuisine('MARISCOS')).toBe('#0369A1');
    expect(menuCardColorForCuisine('Comida Asiática')).toBe('#A16207');
    expect(menuCardColorForCuisine('Café')).toBe('#78350F');
  });

  it('alias habituales: la taquería es tacos', () => {
    expect(menuCardColorForCuisine('Taquería')).toBe('#EA580C');
    expect(menuCardColorForCuisine('Hamburguesa')).toBe('#92400E');
    expect(menuCardColorForCuisine('Café de Especialidad')).toBe('#78350F');
    expect(menuCardColorForCuisine('Cafetería')).toBe('#78350F');
  });

  it('cocina desconocida o sin subcategoría ⇒ null: la tarjeta queda en neutro', () => {
    expect(menuCardColorForCuisine(null)).toBeNull();
    expect(menuCardColorForCuisine(undefined)).toBeNull();
    expect(menuCardColorForCuisine('')).toBeNull();
    // 'restaurantes' es la categoría genérica que heredan los negocios
    // sin subcategoría: NO está en la tabla, quedan en neutro.
    expect(menuCardColorForCuisine('restaurantes')).toBeNull();
    expect(menuCardColorForCuisine('Hotel')).toBeNull();
    expect(menuCardColorForCuisine('Museo')).toBeNull();
    expect(menuCardColorForCuisine('Comida Francesa')).toBeNull();
    expect(menuCardColors(null)).toBeNull();
    expect(menuCardColors('')).toBeNull();
  });
});

describe('menuCarousel: el color llega desde la cocina real del negocio', () => {
  // Casos reales de Tepic (10 dic 2026): Varadero es Mariscos y antes
  // le tocaba rojo por hash; Akami es Sushi; Don Birrias es Tacos.
  const varadero = { id: 'v1', name: 'Varadero Restaurant Bar', slug: 'tepic-varadero-restaurant-bar', city_slug: 'tepic', status: 'approved', plan: 'fideliza', category: 'restaurantes', subcategory: 'Mariscos', photos: [], rating: 5.0, review_count: 1 };
  const akami = { id: 'akami', name: 'Akami Sushi', slug: 'tepic-akami-sushi', city_slug: 'tepic', status: 'approved', plan: 'fideliza', category: 'restaurantes', subcategory: 'Sushi', photos: [], rating: 5.0, review_count: 10 };
  const birrias = { id: 'b1', name: 'Don Birrias Campestre', slug: 'tepic-don-birrias-campestre', city_slug: 'tepic', status: 'approved', plan: 'fideliza', category: 'restaurantes', subcategory: 'Tacos', photos: [], rating: 5.0, review_count: 2 };
  const tiaSinSub = { id: 't1', name: 'Tía Martina ciudad del Valle', slug: 'tepic-tia-martina-ciudad-del-valle', city_slug: 'tepic', status: 'approved', plan: 'fideliza', category: 'restaurantes', subcategory: null, photos: [], rating: 5.0, review_count: 3 };
  // KAVA: uno de los 9 negocios free de Tepic que subieron a elite esa
  // misma noche por instrucción de Jonathan; su cocina es 'Café de
  // Especialidad' y entra por el alias de café.
  const kava = { id: 'k1', name: 'KAVA', slug: 'tepic-kava', city_slug: 'tepic', status: 'approved', plan: 'elite', category: 'cafeterias', subcategory: 'Café de Especialidad', photos: [], rating: 5.0, review_count: 1 };
  const prices = new Map([['v1', 18], ['akami', 50], ['b1', 15], ['t1', 40], ['k1', 25]]);

  it('cada negocio sale con el color de SU cocina, no del hash de su id', () => {
    const items = menuBusinessesForCity([varadero, akami, birrias, tiaSinSub, kava], prices, 'tepic');
    const byId = new Map(items.map((i) => [i.id, i]));
    expect(menuCardColorForCuisine(byId.get('v1').cuisine)).toBe('#0369A1');
    expect(menuCardColorForCuisine(byId.get('akami').cuisine)).toBe('#DC2626');
    expect(menuCardColorForCuisine(byId.get('b1').cuisine)).toBe('#EA580C');
    expect(menuCardColorForCuisine(byId.get('k1').cuisine)).toBe('#78350F');
  });

  it('sin subcategoría la cocina es la genérica y el color es neutro', () => {
    const items = menuBusinessesForCity([tiaSinSub], prices, 'tepic');
    expect(items[0].cuisine).toBe('restaurantes');
    expect(menuCardColorForCuisine(items[0].cuisine)).toBeNull();
  });
});

describe('menuCarousel: contraste por luminancia', () => {
  it('luminancia: blanco 1, negro 0, inválido 0', () => {
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, 3);
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#0369A1')).toBeGreaterThan(0.05);
    expect(relativeLuminance('#0369A1')).toBeLessThan(0.2);
    expect(relativeLuminance('zzz')).toBe(0);
    expect(relativeLuminance('#123')).toBe(0);
    expect(relativeLuminance(null)).toBe(0);
  });

  it('fondo oscuro ⇒ texto blanco y botón blanco; fondo claro ⇒ texto y botón oscuros', () => {
    const dark = menuCardColors('#0369A1');
    expect(dark.text).toBe('#FFFFFF');
    expect(dark.buttonBg).toBe('#FFFFFF');
    expect(dark.buttonText).toBe('#111111');
    const light = menuCardColors('#F59E0B');
    expect(light.text).toBe('#111111');
    expect(light.buttonBg).toBe('#111111');
    expect(light.buttonText).toBe('#FFFFFF');
  });

  it('el naranja de Tacos lleva texto oscuro por luminancia (blanco solo da 3,6)', () => {
    expect(menuCardColors('#EA580C').text).toBe('#111111');
    expect(menuCardColors('#EA580C').buttonBg).toBe('#111111');
  });

  it('toda la tabla pasa ≥ 4,5 de contraste con su texto y su botón', () => {
    for (const bg of Object.values(MENU_CARD_CUISINE_COLORS)) {
      expect(bg).toMatch(/^#[0-9a-fA-F]{6}$/);
      const c = menuCardColors(bg);
      const L = relativeLuminance(bg);
      // El texto va sobre el panel; el texto del botón va sobre el
      // botón, y el botón mismo debe distinguirse del panel.
      expect(contrast(L, relativeLuminance(c.text))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(L, relativeLuminance(c.buttonBg))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(relativeLuminance(c.buttonBg), relativeLuminance(c.buttonText))).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('MenuCarousel: cableado del color por cocina', () => {
  const src = read('../components/home/MenuCarousel.jsx');

  it('usa el color por cocina con texto y botón por luminancia', () => {
    expect(src).toContain('menuCardColorForCuisine');
    expect(src).toContain('menuCardColors');
    expect(src).toContain('menuCardColors(menuCardColorForCuisine(item.cuisine))');
    expect(src).not.toContain('menuCardColorForId');
  });

  it('el panel de texto lleva el fondo de la cocina y el botón su color', () => {
    expect(src).toContain('background: panelBg');
    expect(src).toContain('color: panelText');
    expect(src).toContain('background: panelBtnBg');
    expect(src).toContain('color: panelBtnText');
  });

  it('sin color cae al neutro de hoy (tema + botón ámbar)', () => {
    expect(src).toContain('cardColors ? cardColors.text : T.text');
    expect(src).toContain('"#f59e0b"');
  });

  it('el resto del carrusel queda intacto', () => {
    expect(src).toContain('createMenuCarouselAutoplay');
    expect(src).toContain('shuffleMenuItems');
    expect(src).toContain('reorderMenuItemsByIds');
    expect(src).toContain('width: "58%"');
    expect(src).toContain('menuBusinessesForCity');
  });
});
