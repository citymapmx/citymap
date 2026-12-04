// Buscador con efecto glass, variante D elegida por Jonathan
// (3 dic 2026, de `propuestas-buscador-glass`): vidrio con tinte
// celeste/aurora sobre la foto + blur 24px, en los dos modos.
// Valores exactos de la maqueta D:
// - Oscuro: degradado 115deg celeste rgba(56,150,255,0.30) →
//   rgba(45,45,49,0.42) 55% → violeta rgba(150,90,255,0.22);
//   borde rgba(147,197,253,0.38); texto #FFFFFF; pista #CCD6E4;
//   lupa #DBEAFE.
// - Claro: degradado 115deg celeste rgba(125,199,255,0.48) →
//   rgba(255,255,255,0.45) 55% → violeta rgba(196,181,253,0.42);
//   borde rgba(255,255,255,0.62); texto #20242C; pista #59616C;
//   lupa #374151.
// - Blur 24px + saturate(160%) en los dos modos.
// La palabra azul #60A5FA, el dado, el subtítulo rotativo y el
// comportamiento de búsqueda NO se tocan.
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

describe('buscador del hero con cristal tintado (variante D)', () => {
  const heroSrc = read('../components/home/HomeHero.jsx');
  const barSrc = read('../components/home/DebouncedSearchBar.jsx');

  it('la píldora lleva el degradado con tinte de la maqueta D, por modo', () => {
    // El degradado oscuro es la rama `dark` del ternario y el claro
    // la otra rama: no basta con que existan, cada uno va en su modo.
    expect(heroSrc).toMatch(
      /dark \? 'linear-gradient\(115deg, rgba\(56,150,255,0\.30\)/,
    );
    expect(heroSrc).toContain(DARK_GRADIENT);
    expect(heroSrc).toContain(LIGHT_GRADIENT);
    // Los dos degradados viven en .hero-search-magic-inner (la capa
    // de vidrio detrás del input), antes de .hero-search-input.
    const innerAt = heroSrc.indexOf('.hero-search-magic-inner {');
    const inputAt = heroSrc.indexOf('.hero-search-input {');
    expect(innerAt).toBeGreaterThanOrEqual(0);
    expect(heroSrc.indexOf(DARK_GRADIENT)).toBeGreaterThan(innerAt);
    expect(heroSrc.indexOf(DARK_GRADIENT)).toBeLessThan(inputAt);
    expect(heroSrc.indexOf(LIGHT_GRADIENT)).toBeGreaterThan(innerAt);
    expect(heroSrc.indexOf(LIGHT_GRADIENT)).toBeLessThan(inputAt);
  });

  it('blur 24px + saturate 160% con prefijo para iOS, en los dos modos', () => {
    expect(heroSrc).toContain('backdrop-filter: blur(24px) saturate(160%)');
    expect(heroSrc).toContain('-webkit-backdrop-filter: blur(24px) saturate(160%)');
  });

  it('el borde es el de la maqueta D, por modo', () => {
    expect(heroSrc).toContain("1px solid rgba(147,197,253,0.38)");
    expect(heroSrc).toContain("1px solid rgba(255,255,255,0.62)");
  });

  it('el cristal negro anterior ya no existe en el hero', () => {
    // Se mira el código sin comentarios: el comentario del cambio
    // menciona los valores viejos solo para explicar el reemplazo.
    const code = heroSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    expect(code).not.toContain('rgba(45,45,49,0.55)');
    expect(code).not.toContain('1px solid rgba(255,255,255,0.14)');
    // El brillo interior del cristal negro se quitó (la maqueta D no
    // lo lleva); queda solo la sombra suave.
    expect(code).not.toContain('inset 0 1px 1px rgba(255,255,255,0.15)');
    expect(code).toContain('box-shadow: 0 4px 12px rgba(0,0,0,0.1)');
  });

  it('el texto tecleado y el placeholder cambian por modo (maqueta D)', () => {
    expect(heroSrc).toContain("color: ${dark ? '#FFFFFF' : '#20242C'} !important;");
    expect(heroSrc).toContain("color: ${dark ? '#CCD6E4' : '#59616C'} !important;");
    expect(heroSrc).toContain("-webkit-text-fill-color: ${dark ? '#CCD6E4' : '#59616C'} !important;");
  });

  it('la pista partida sigue igual, solo cambian sus grises por modo', () => {
    expect(barSrc).toContain('hint.slice(0, 7)');
    expect(barSrc).toContain('hint.slice(7)');
    // La palabra azul NO se toca.
    expect(barSrc).toContain("color: '#60A5FA'");
    // «Buscar » en gris por modo (antes #A1A1AA fijo).
    expect(barSrc).toContain("color: dark ? '#CCD6E4' : '#59616C'");
    expect(barSrc).not.toContain("color:'#A1A1AA'");
  });

  it('la lupa y la X cambian por modo (antes grises fijos)', () => {
    expect(barSrc).toContain("color={dark ? '#DBEAFE' : '#374151'}");
    expect(barSrc).toContain('color: dark ? "#F4F4F5" : "#20242C"');
    expect(barSrc).not.toContain('color="#A1A1AA"');
    expect(barSrc).not.toContain('color: "#F4F4F5"');
  });

  it('en el render, la pista y la lupa llevan los colores D en cada modo', () => {
    const light = renderToStaticMarkup(
      <DebouncedSearchBar initialValue="" onSearch={() => {}} dark={false} />,
    );
    expect(light).toContain('#59616C');
    expect(light).toContain('#374151');
    expect(light).toContain('#60A5FA');
    expect(light).toContain('typewriter-caret');
    const dark = renderToStaticMarkup(
      <DebouncedSearchBar initialValue="" onSearch={() => {}} dark />,
    );
    expect(dark).toContain('#CCD6E4');
    expect(dark).toContain('#DBEAFE');
    expect(dark).toContain('#60A5FA');
  });

  it('el dado, el subtítulo y el comportamiento de búsqueda no se tocaron', () => {
    expect(heroSrc).toContain('🎲');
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
    // #59616C). El texto tecleado del muro no cambia (#F4F4F5 / #111).
    expect(wallSrc).toContain("color: ${dark ? '#F4F4F5' : '#111'} !important;");
  });
});
