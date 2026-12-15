// Buscador del hero en la opción B neutra «Gris suave / Grafito»
// (15 dic 2026, elección de Jonathan): superficie sólida de la
// preview en ambos modos, sin el degradado celeste/violeta ni el
// cristal tintado anteriores.
// - Oscuro: superficie #27272A, borde #3F3F46, texto #FAFAFA,
//   pista/muted #A1A1AA, palabra en texto #FAFAFA.
// - Claro: superficie #FFFFFF, borde #E4E4E7, texto #18181B,
//   pista/muted #71717A, palabra en texto #18181B.
// Sin desenfoque: la píldora es sólida. El subtítulo rotativo, la
// mini ruleta y el comportamiento de búsqueda no se tocan.
import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import DebouncedSearchBar from '../components/home/DebouncedSearchBar.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('buscador del hero: superficie neutra B en claro y oscuro', () => {
  const heroSrc = read('../components/home/HomeHero.jsx');
  const barSrc = read('../components/home/DebouncedSearchBar.jsx');

  it('la píldora es la superficie de la preview en cada modo', () => {
    const innerAt = heroSrc.indexOf('.hero-search-magic-inner {');
    const inputAt = heroSrc.indexOf('.hero-search-input {');
    expect(innerAt).toBeGreaterThanOrEqual(0);
    const block = heroSrc.slice(innerAt, inputAt);
    expect(block).toContain("background: ${dark ? '#27272A' : '#FFFFFF'};");
    expect(block).toContain("border: ${dark ? '1px solid #3F3F46' : '1px solid #E4E4E7'};");
    expect(block).not.toContain('linear-gradient');
    expect(block).not.toContain('rgba(56,150,255');
    expect(block).not.toContain('rgba(150,90,255');
  });

  it('sin desenfoque: la píldora sólida no lleva backdrop-filter', () => {
    expect(heroSrc).toContain('backdrop-filter: none;');
    expect(heroSrc).toContain('-webkit-backdrop-filter: none;');
    expect(heroSrc).not.toContain('blur(8px) saturate(140%)');
  });

  it('la sombra es neutra, sin tinte azul', () => {
    expect(heroSrc).toContain("box-shadow: ${dark ? '0 4px 12px rgba(0,0,0,0.25)' : '0 4px 16px rgba(0,0,0,0.08)'};");
    expect(heroSrc).not.toContain('rgba(96,165,250');
    expect(heroSrc).not.toContain('#C7D6F5');
  });

  it('el cristal tintado anterior ya no existe en el hero', () => {
    const code = heroSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    expect(code).not.toContain('rgba(56,150,255');
    expect(code).not.toContain('rgba(150,90,255');
    expect(code).not.toContain('rgba(147,197,253');
    expect(code).not.toContain('inset 0 1px 1px rgba(255,255,255,0.15)');
  });

  it('el texto tecleado y el placeholder son texto/muted de la preview', () => {
    expect(heroSrc).toContain("color: ${dark ? '#FAFAFA' : '#18181B'} !important;");
    expect(heroSrc).toContain("color: ${dark ? '#A1A1AA' : '#71717A'} !important;");
    expect(heroSrc).toContain("-webkit-text-fill-color: ${dark ? '#A1A1AA' : '#71717A'} !important;");
  });

  it('la pista partida sigue igual, con muted y palabra en texto B', () => {
    expect(barSrc).toContain('hint.slice(0, 7)');
    expect(barSrc).toContain('hint.slice(7)');
    expect(barSrc).toContain("color: dark ? '#A1A1AA' : '#71717A'");
    expect(barSrc).toContain("color: dark ? '#FAFAFA' : '#18181B'");
    expect(barSrc).not.toContain('#60A5FA');
    expect(barSrc).not.toContain('#1D4ED8');
  });

  it('la lupa va en muted y la X en texto, por modo', () => {
    expect(barSrc).toContain("color={dark ? '#A1A1AA' : '#71717A'}");
    expect(barSrc).toContain('color: dark ? "#FAFAFA" : "#18181B"');
  });

  it('en el render, la pista y la lupa llevan los colores de cada modo', () => {
    const light = renderToStaticMarkup(
      <DebouncedSearchBar initialValue="" onSearch={() => {}} dark={false} />,
    );
    expect(light).toContain('#71717A');
    expect(light).toContain('#18181B');
    expect(light).toContain('typewriter-caret');
    const dark = renderToStaticMarkup(
      <DebouncedSearchBar initialValue="" onSearch={() => {}} dark />,
    );
    expect(dark).toContain('#A1A1AA');
    expect(dark).toContain('#FAFAFA');
  });

  it('la mini ruleta, el subtítulo y el comportamiento de búsqueda no se tocaron', () => {
    expect(heroSrc).not.toContain('🎲');
    expect(heroSrc).toContain('MiniRouletteWheel');
    expect(heroSrc).toContain('getHeroSubtitle');
    expect(heroSrc).toContain('contextMessage');
    expect(barSrc).toContain('}, 300)');
    expect(barSrc).toContain("event.key === 'Enter'");
    expect(barSrc).toContain('SEARCH_HINT_KEYS');
  });

  it('el buscador del muro conserva su vidrio neutro', () => {
    const wallSrc = read('../views/GlobalHomeView.jsx');
    expect(wallSrc).toContain('rgba(24,24,27,0.82)');
    expect(wallSrc).toContain('rgba(255,255,255,0.82)');
    expect(wallSrc).toContain("color: ${dark ? '#FAFAFA' : '#18181B'} !important;");
  });
});
