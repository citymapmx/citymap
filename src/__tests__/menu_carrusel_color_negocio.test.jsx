import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  MENU_CARD_PALETTE,
  menuCardColorForId,
  menuCardColors,
  relativeLuminance,
} from '../lib/menuCarousel.js';

// Tarjeta del menú con COLOR DEL NEGOCIO (10 dic 2026, Jonathan,
// opción C): el panel de texto toma un color propio de cada negocio
// (paleta fija determinista por id, no color dominante de la foto:
// medir la foto es asíncrono, depende de CORS y el color llegaría
// después del primer pintado). Texto y botón por luminancia, no a ojo.
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const contrast = (a, b) => {
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return (hi + 0.05) / (lo + 0.05);
};

describe('menuCarousel: color del negocio estable por id', () => {
  it('el mismo id siempre da el mismo color', () => {
    const id = '2be62012-466e-40b8-96fb-b7bdb267f5f8';
    expect(menuCardColorForId(id)).toBe(menuCardColorForId(id));
    expect(MENU_CARD_PALETTE).toContain(menuCardColorForId(id));
  });

  it('negocios distintos reparten la paleta (no todos del mismo color)', () => {
    const ids = [
      'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j',
      'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't',
      '2be62012-466e-40b8-96fb-b7bdb267f5f8',
      'ee3d0527-52eb-4ae5-ac8d-5b56612f2afe',
    ];
    const distinct = new Set(ids.map((id) => menuCardColorForId(id)));
    expect(distinct.size).toBeGreaterThanOrEqual(8);
  });

  it('sin id no hay color: la tarjeta queda con el neutro de hoy', () => {
    expect(menuCardColorForId(null)).toBeNull();
    expect(menuCardColorForId(undefined)).toBeNull();
    expect(menuCardColorForId('')).toBeNull();
    expect(menuCardColors(null)).toBeNull();
    expect(menuCardColors('')).toBeNull();
  });
});

describe('menuCarousel: contraste por luminancia', () => {
  it('luminancia: blanco 1, negro 0, inválido 0', () => {
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, 3);
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#B91C1C')).toBeGreaterThan(0.05);
    expect(relativeLuminance('#B91C1C')).toBeLessThan(0.2);
    expect(relativeLuminance('zzz')).toBe(0);
    expect(relativeLuminance('#123')).toBe(0);
    expect(relativeLuminance(null)).toBe(0);
  });

  it('fondo oscuro ⇒ texto blanco y botón blanco; fondo claro ⇒ texto y botón oscuros', () => {
    const dark = menuCardColors('#B91C1C');
    expect(dark.text).toBe('#FFFFFF');
    expect(dark.buttonBg).toBe('#FFFFFF');
    expect(dark.buttonText).toBe('#111111');
    const light = menuCardColors('#F59E0B');
    expect(light.text).toBe('#111111');
    expect(light.buttonBg).toBe('#111111');
    expect(light.buttonText).toBe('#FFFFFF');
  });

  it('toda la paleta pasa ≥ 4,5 de contraste con su texto y su botón', () => {
    for (const bg of MENU_CARD_PALETTE) {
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

describe('MenuCarousel: cableado del color del negocio', () => {
  const src = read('../components/home/MenuCarousel.jsx');

  it('usa el color por id con texto y botón por luminancia', () => {
    expect(src).toContain('menuCardColorForId');
    expect(src).toContain('menuCardColors');
    expect(src).toContain('menuCardColors(menuCardColorForId(item.id))');
  });

  it('el panel de texto lleva el fondo del negocio y el botón su color', () => {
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
