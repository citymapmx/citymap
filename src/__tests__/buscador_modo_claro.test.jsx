// Buscador del hero en modo claro, combinación C + A elegida por
// Jonathan (4 dic 2026, de `propuestas-buscador-modo-claro`):
// - C: píldora blanca sólida #FFFFFF (sin degradado ni desenfoque),
//   borde 1.5px #C7D6F5, sombra con tinte
//   0 4px 16px rgba(96,165,250,0.25). El tinte queda solo como acento
//   en borde y sombra.
// - A: textos más oscuros/intensos: pista #374151, palabra azul
//   #1D4ED8 (sigue azul, azul rey), tecleado #111827, lupa #1F2937.
// Contraste WCAG medido sobre la píldora blanca sólida (fondo
// independiente de la foto que haya detrás):
//   pista #374151 → 10.31:1, palabra #1D4ED8 → 6.70:1,
//   tecleado #111827 → 17.74:1, lupa #1F2937 → 14.68:1.
// Todo pasa AA normal (4.5:1). Antes, sobre el cristal con tinte de
// la D (#581), la pista estaba en 3.04 y la palabra en 1.23 sobre la
// foto real de Tokio.
// El modo OSCURO queda como está (variante D de la #581): degradado
// con tinte, blur 24px + saturate(160%), pista #CCD6E4, palabra azul
// #60A5FA, tecleado #FFFFFF, lupa #DBEAFE.
// El subtítulo rotativo y el comportamiento de búsqueda NO
// se tocan (el dado del botón se cambió el 6 dic 2026 por la mini
// ruleta, opción 2 de `propuestas-boton-ruleta`). La X de borrar tampoco (no está en la maqueta; #20242C
// sobre blanco es 15.55:1).
import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import DebouncedSearchBar from '../components/home/DebouncedSearchBar.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

function luminance(hex) {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const f = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = rgb.map(f);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(fg, bg) {
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

describe('buscador del hero en modo claro (C + A)', () => {
  const heroSrc = read('../components/home/HomeHero.jsx');
  const barSrc = read('../components/home/DebouncedSearchBar.jsx');

  it('la píldora en claro es blanca sólida, sin degradado ni desenfoque', () => {
    // La rama clara del ternario de background es '#FFFFFF'.
    expect(heroSrc).toContain(
      "linear-gradient(115deg, rgba(56,150,255,0.30), rgba(45,45,49,0.42) 55%, rgba(150,90,255,0.22))' : '#FFFFFF'",
    );
    // El degradado claro de la D ya no existe en el hero (solo queda
    // en comentarios que explican el reemplazo).
    const code = heroSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    expect(code).not.toContain('rgba(125,199,255,0.48)');
    expect(code).not.toContain('rgba(196,181,253,0.42)');
    expect(code).not.toContain('1px solid rgba(255,255,255,0.62)');
    // El desenfoque solo vive en oscuro (con fondo sólido no haría
    // nada, y la maqueta C dice "sin desenfoque").
    expect(heroSrc).toContain(
      "backdrop-filter: ${dark ? 'blur(24px) saturate(160%)' : 'none'};",
    );
    expect(heroSrc).toContain(
      "-webkit-backdrop-filter: ${dark ? 'blur(24px) saturate(160%)' : 'none'};",
    );
  });

  it('el borde y la sombra en claro llevan el tinte (C)', () => {
    expect(heroSrc).toContain("1.5px solid #C7D6F5");
    expect(heroSrc).toContain('0 4px 16px rgba(96,165,250,0.25)');
    // La sombra suave sin tinte queda solo en oscuro.
    expect(heroSrc).toContain(
      "box-shadow: ${dark ? '0 4px 12px rgba(0,0,0,0.1)' : '0 4px 16px rgba(96,165,250,0.25)'};",
    );
  });

  it('los textos en claro son los oscuros de la A', () => {
    expect(heroSrc).toContain("color: ${dark ? '#FFFFFF' : '#111827'} !important;");
    expect(heroSrc).toContain("color: ${dark ? '#CCD6E4' : '#374151'} !important;");
    expect(heroSrc).toContain("-webkit-text-fill-color: ${dark ? '#CCD6E4' : '#374151'} !important;");
    expect(barSrc).toContain('color: dark ? "#FFFFFF" : "#111827"');
    expect(barSrc).toContain("color: dark ? '#CCD6E4' : '#374151'");
    // La palabra azul en claro es azul rey #1D4ED8; en oscuro sigue
    // #60A5FA (el ternario, no un color fijo).
    expect(barSrc).toContain("color: dark ? '#60A5FA' : '#1D4ED8'");
    expect(barSrc).not.toContain("color: '#60A5FA'");
    expect(barSrc).toContain("color={dark ? '#DBEAFE' : '#1F2937'}");
  });

  it('el contraste medido en claro pasa AA normal en todo', () => {
    const white = '#FFFFFF';
    expect(contrast('#374151', white)).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#1D4ED8', white)).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#111827', white)).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#1F2937', white)).toBeGreaterThanOrEqual(4.5);
    // Valores medidos (fórmula WCAG 2.x): pista 10.31, palabra 6.70,
    // tecleado 17.74, lupa 14.68 — por encima de la C sola (7.56 /
    // 5.17 / 17.74) porque la A oscurece los textos.
    expect(contrast('#374151', white)).toBeCloseTo(10.31, 1);
    expect(contrast('#1D4ED8', white)).toBeCloseTo(6.7, 1);
    expect(contrast('#111827', white)).toBeCloseTo(17.74, 1);
  });

  it('el modo oscuro queda intacto (variante D de la #581)', () => {
    expect(heroSrc).toContain(
      'linear-gradient(115deg, rgba(56,150,255,0.30), rgba(45,45,49,0.42) 55%, rgba(150,90,255,0.22))',
    );
    expect(heroSrc).toContain("1px solid rgba(147,197,253,0.38)");
    expect(barSrc).toContain("color: dark ? '#CCD6E4' : '#374151'");
    expect(barSrc).toContain("color: dark ? '#60A5FA' : '#1D4ED8'");
    expect(barSrc).toContain("color={dark ? '#DBEAFE' : '#1F2937'}");
    const dark = renderToStaticMarkup(
      <DebouncedSearchBar initialValue="" onSearch={() => {}} dark />,
    );
    expect(dark).toContain('#CCD6E4');
    expect(dark).toContain('#DBEAFE');
    expect(dark).toContain('#60A5FA');
    expect(dark).not.toContain('#1D4ED8');
    expect(dark).not.toContain('#374151');
  });

  it('en el render, el claro lleva los colores C+A y no los viejos', () => {
    const light = renderToStaticMarkup(
      <DebouncedSearchBar initialValue="" onSearch={() => {}} dark={false} />,
    );
    expect(light).toContain('#374151');
    expect(light).toContain('#1D4ED8');
    expect(light).toContain('#1F2937');
    expect(light).toContain('#111827');
    expect(light).toContain('typewriter-caret');
    expect(light).not.toContain('#59616C');
    expect(light).not.toContain('#60A5FA');
    expect(light).not.toContain('#20242C');
  });

  it('la mini ruleta, el subtítulo y el comportamiento de búsqueda no se tocaron', () => {
    expect(heroSrc).not.toContain('🎲');
    expect(heroSrc).toContain('MiniRouletteWheel');
    expect(heroSrc).toContain('getHeroSubtitle');
    expect(heroSrc).toContain('contextMessage');
    expect(barSrc).toContain('}, 300)');
    expect(barSrc).toContain("event.key === 'Enter'");
    expect(barSrc).toContain('SEARCH_HINT_KEYS');
    expect(barSrc).toContain('hint.slice(0, 7)');
    expect(barSrc).toContain('hint.slice(7)');
  });

  it('el buscador del muro conserva su vidrio (solo hereda los textos más oscuros)', () => {
    const wallSrc = read('../views/GlobalHomeView.jsx');
    expect(wallSrc).toContain('rgba(45,45,49,0.55)');
    expect(wallSrc).toContain('rgba(255,255,255,0.55)');
    expect(wallSrc).toContain("color: ${dark ? '#F4F4F5' : '#111'} !important;");
  });
});
