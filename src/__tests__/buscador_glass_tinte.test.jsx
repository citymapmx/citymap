// Buscador con efecto glass, variante D elegida por Jonathan
// (3 dic 2026, de `propuestas-buscador-glass`): vidrio con tinte
// celeste/aurora sobre la foto + blur 24px.
// 4 dic 2026, Jonathan eligió C+A de
// `propuestas-buscador-modo-claro` para el modo CLARO: píldora
// blanca sólida, sin degradado ni desenfoque, textos más oscuros.
// El modo OSCURO queda con la D. Este archivo cubre la D en oscuro
// y los valores C+A en claro.
// Valores exactos:
// - Oscuro (D): degradado 115deg celeste rgba(56,150,255,0.30) →
//   rgba(45,45,49,0.42) 55% → violeta rgba(150,90,255,0.22);
//   borde rgba(147,197,253,0.38); texto #FFFFFF; pista #CCD6E4;
//   lupa #DBEAFE; palabra azul #60A5FA.
// - Claro (C+A): fondo #FFFFFF sólido; borde 1.5px #C7D6F5;
//   sombra 0 4px 16px rgba(96,165,250,0.25); texto #111827;
//   pista #374151; lupa #1F2937; palabra azul #1D4ED8.
// - Blur 24px + saturate(160%) solo en oscuro.
// La palabra azul #60A5FA queda solo en oscuro, el subtítulo
// rotativo y el comportamiento de búsqueda NO se tocan (el dado del
// botón se cambió el 6 dic 2026 por la mini ruleta, opción 2 de
// `propuestas-boton-ruleta`).
import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import DebouncedSearchBar from '../components/home/DebouncedSearchBar.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

const DARK_GRADIENT =
  'linear-gradient(115deg, rgba(56,150,255,0.30), rgba(45,45,49,0.42) 55%, rgba(150,90,255,0.22))';
const LIGHT_GRADIENT =
  'linear-gradient(115deg, rgba(125,199,255,0.48), rgba(255,255,255,0.45) 55%, rgba(196,181,253,0.42))';

describe('buscador del hero: cristal tintado (D) en oscuro, blanca sólida (C+A) en claro', () => {
  const heroSrc = read('../components/home/HomeHero.jsx');
  const barSrc = read('../components/home/DebouncedSearchBar.jsx');

  it('la píldora lleva el degradado con tinte en oscuro y blanco sólido en claro', () => {
    // El degradado oscuro es la rama `dark` del ternario y el blanco
    // sólido la rama clara: no basta con que existan, cada uno va en
    // su modo.
    expect(heroSrc).toMatch(
      /dark \? 'linear-gradient\(115deg, rgba\(56,150,255,0\.30\)/,
    );
    expect(heroSrc).toContain(DARK_GRADIENT);
    expect(heroSrc).toContain("' : '#FFFFFF'");
    // El degradado claro de la D ya no existe (solo queda en
    // comentarios que explican el reemplazo).
    const code = heroSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    expect(code).not.toContain(LIGHT_GRADIENT);
    // El degradado oscuro vive en .hero-search-magic-inner (la capa
    // de vidrio detrás del input), antes de .hero-search-input.
    const innerAt = heroSrc.indexOf('.hero-search-magic-inner {');
    const inputAt = heroSrc.indexOf('.hero-search-input {');
    expect(innerAt).toBeGreaterThanOrEqual(0);
    expect(heroSrc.indexOf(DARK_GRADIENT)).toBeGreaterThan(innerAt);
    expect(heroSrc.indexOf(DARK_GRADIENT)).toBeLessThan(inputAt);
  });

  it('blur 24px + saturate 160% con prefijo para iOS, solo en oscuro', () => {
    expect(heroSrc).toContain(
      "backdrop-filter: ${dark ? 'blur(24px) saturate(160%)' : 'none'};",
    );
    expect(heroSrc).toContain(
      "-webkit-backdrop-filter: ${dark ? 'blur(24px) saturate(160%)' : 'none'};",
    );
  });

  it('el borde es el de la maqueta D en oscuro y el de la C en claro', () => {
    expect(heroSrc).toContain("1px solid rgba(147,197,253,0.38)");
    expect(heroSrc).toContain("1.5px solid #C7D6F5");
    expect(heroSrc).toContain('0 4px 16px rgba(96,165,250,0.25)');
  });

  it('el cristal negro anterior ya no existe en el hero', () => {
    // Se mira el código sin comentarios: el comentario del cambio
    // menciona los valores viejos solo para explicar el reemplazo.
    const code = heroSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    expect(code).not.toContain('rgba(45,45,49,0.55)');
    expect(code).not.toContain('1px solid rgba(255,255,255,0.14)');
    // El brillo interior del cristal negro se quitó (la maqueta D no
    // lo lleva); queda solo la sombra suave (sin tinte en oscuro,
    // con tinte en claro, C).
    expect(code).not.toContain('inset 0 1px 1px rgba(255,255,255,0.15)');
    expect(code).toContain("box-shadow: ${dark ? '0 4px 12px rgba(0,0,0,0.1)' : '0 4px 16px rgba(96,165,250,0.25)'}");
  });

  it('el texto tecleado y el placeholder cambian por modo (D en oscuro, A en claro)', () => {
    expect(heroSrc).toContain("color: ${dark ? '#FFFFFF' : '#111827'} !important;");
    expect(heroSrc).toContain("color: ${dark ? '#CCD6E4' : '#374151'} !important;");
    expect(heroSrc).toContain("-webkit-text-fill-color: ${dark ? '#CCD6E4' : '#374151'} !important;");
  });

  it('la pista partida sigue igual, solo cambian sus colores por modo', () => {
    expect(barSrc).toContain('hint.slice(0, 7)');
    expect(barSrc).toContain('hint.slice(7)');
    // La palabra azul es #60A5FA en oscuro y azul rey #1D4ED8 en claro.
    expect(barSrc).toContain("color: dark ? '#60A5FA' : '#1D4ED8'");
    // «Buscar » en gris por modo (antes #A1A1AA fijo).
    expect(barSrc).toContain("color: dark ? '#CCD6E4' : '#374151'");
    expect(barSrc).not.toContain("color:'#A1A1AA'");
  });

  it('la lupa y la X cambian por modo (antes grises fijos)', () => {
    expect(barSrc).toContain("color={dark ? '#DBEAFE' : '#1F2937'}");
    expect(barSrc).toContain('color: dark ? "#F4F4F5" : "#20242C"');
    expect(barSrc).not.toContain('color="#A1A1AA"');
    expect(barSrc).not.toContain('color: "#F4F4F5"');
  });

  it('en el render, la pista y la lupa llevan los colores de cada modo', () => {
    const light = renderToStaticMarkup(
      <DebouncedSearchBar initialValue="" onSearch={() => {}} dark={false} />,
    );
    expect(light).toContain('#374151');
    expect(light).toContain('#1F2937');
    expect(light).toContain('#1D4ED8');
    expect(light).toContain('#111827');
    expect(light).toContain('typewriter-caret');
    const dark = renderToStaticMarkup(
      <DebouncedSearchBar initialValue="" onSearch={() => {}} dark />,
    );
    expect(dark).toContain('#CCD6E4');
    expect(dark).toContain('#DBEAFE');
    expect(dark).toContain('#60A5FA');
  });

  it('la mini ruleta, el subtítulo y el comportamiento de búsqueda no se tocaron', () => {
    expect(heroSrc).not.toContain('🎲');
    expect(heroSrc).toContain('MiniRouletteWheel');
    expect(heroSrc).toContain('getHeroSubtitle');
    expect(heroSrc).toContain('contextMessage');
    // Debounce de 300 ms y envío con Enter, como antes.
    expect(barSrc).toContain('}, 300)');
    expect(barSrc).toContain("event.key === 'Enter'");
    expect(barSrc).toContain('SEARCH_HINT_KEYS');
  });

  it('el buscador del muro conserva su vidrio (solo hereda los grises del componente compartido)', () => {
    const wallSrc = read('../views/GlobalHomeView.jsx');
    expect(wallSrc).toContain("rgba(45,45,49,0.55)");
    expect(wallSrc).toContain("rgba(255,255,255,0.55)");
    // Y esos grises se leen bien sobre su vidrio: en oscuro el vidrio
    // es oscuro (pista clara #CCD6E4), en claro es claro (pista oscura
    // #374151, más oscura que la #59616C anterior). El texto tecleado
    // del muro no cambia (#F4F4F5 / #111).
    expect(wallSrc).toContain("color: ${dark ? '#F4F4F5' : '#111'} !important;");
  });
});
