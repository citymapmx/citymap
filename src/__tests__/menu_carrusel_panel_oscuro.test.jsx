import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// Tarjeta del menú con PANEL OSCURO fijo (10 dic 2026, Jonathan,
// opción A «Oscura» de la preview de colores): después de probar el
// color por negocio (PR #666, paleta por hash del id) y el color por
// cocina (PR #667), Jonathan dijo «Mejor esta opción» y señaló la A:
// panel negro #18181B para TODAS las tarjetas, texto blanco y botón
// ámbar con texto oscuro, igual que era antes del color. El color por
// cocina se quita del todo: sus helpers y su tabla ya no existen.
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const compSrc = read('../components/home/MenuCarousel.jsx');
const libSrc = read('../lib/menuCarousel.js');

const luminance = (hex) => {
  const v = parseInt(hex.slice(1), 16);
  const ch = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * ch((v >> 16) & 0xff) + 0.7152 * ch((v >> 8) & 0xff) + 0.0722 * ch(v & 0xff);
};
const contrast = (a, b) => {
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return (hi + 0.05) / (lo + 0.05);
};

describe('MenuCarousel: panel oscuro fijo', () => {
  it('el panel es #18181B, texto blanco y botón ámbar con texto oscuro', () => {
    expect(compSrc).toContain('const panelBg = "#18181B"');
    expect(compSrc).toContain('const panelText = "#FFFFFF"');
    expect(compSrc).toContain('const panelBtnBg = "#f59e0b"');
    expect(compSrc).toContain('const panelBtnText = "#111"');
  });

  it('el panel de texto lleva el fondo oscuro y el botón su color', () => {
    expect(compSrc).toContain('background: panelBg');
    expect(compSrc).toContain('color: panelText');
    expect(compSrc).toContain('background: panelBtnBg');
    expect(compSrc).toContain('color: panelBtnText');
  });

  it('el color por cocina ya no existe en el componente ni en el lib', () => {
    for (const src of [compSrc, libSrc]) {
      expect(src).not.toContain('menuCardColorForCuisine');
      expect(src).not.toContain('menuCardColors');
      expect(src).not.toContain('MENU_CARD_CUISINE_COLORS');
      expect(src).not.toContain('menuCardColorForId');
      expect(src).not.toContain('MENU_CARD_PALETTE');
    }
    expect(libSrc).not.toContain('relativeLuminance');
    expect(libSrc).not.toContain('normalizeCuisineName');
  });

  it('el blanco sobre #18181B y el #111 sobre ámbar pasan ≥ 4,5 de contraste', () => {
    expect(contrast(luminance('#18181B'), luminance('#FFFFFF'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(luminance('#f59e0b'), luminance('#111111'))).toBeGreaterThanOrEqual(4.5);
  });

  it('el resto del carrusel queda intacto', () => {
    expect(compSrc).toContain('createMenuCarouselAutoplay');
    expect(compSrc).toContain('shuffleMenuItems');
    expect(compSrc).toContain('reorderMenuItemsByIds');
    expect(compSrc).toContain('width: "58%"');
    expect(compSrc).toContain('menuBusinessesForCity');
    expect(compSrc).toContain('formatMenuPrice');
  });
});
