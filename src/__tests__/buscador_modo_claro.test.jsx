// Buscador del hero en modo claro dentro de la opción B neutra
// «Gris suave / Grafito» (15 dic 2026, elección de Jonathan):
// píldora superficie #FFFFFF sólida, borde #E4E4E7, sombra neutra,
// texto #18181B y pista/muted #71717A, sin tinte azul.
// Contraste WCAG sobre la píldora blanca: texto 17.72:1,
// muted 4.83:1 (AA normal). En oscuro: superficie #27272A,
// texto #FAFAFA (14.27:1), muted #A1A1AA (5.81:1).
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

describe('buscador del hero en modo claro (opción B neutra)', () => {
  const heroSrc = read('../components/home/HomeHero.jsx');
  const barSrc = read('../components/home/DebouncedSearchBar.jsx');

  it('la píldora en claro es superficie blanca sólida, sin degradado ni desenfoque', () => {
    expect(heroSrc).toContain("background: ${dark ? '#27272A' : '#FFFFFF'};");
    const code = heroSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    expect(code).not.toContain('rgba(125,199,255');
    expect(code).not.toContain('rgba(56,150,255');
    expect(heroSrc).toContain('backdrop-filter: none;');
    expect(heroSrc).toContain('-webkit-backdrop-filter: none;');
  });

  it('el borde y la sombra en claro son neutros B', () => {
    expect(heroSrc).toContain("border: ${dark ? '1px solid #3F3F46' : '1px solid #E4E4E7'};");
    expect(heroSrc).toContain(
      "box-shadow: ${dark ? '0 4px 12px rgba(0,0,0,0.25)' : '0 4px 16px rgba(0,0,0,0.08)'};",
    );
    expect(heroSrc).not.toContain('#C7D6F5');
    expect(heroSrc).not.toContain('rgba(96,165,250');
  });

  it('los textos en claro son texto/muted de la preview', () => {
    expect(heroSrc).toContain("color: ${dark ? '#FAFAFA' : '#18181B'} !important;");
    expect(heroSrc).toContain("color: ${dark ? '#A1A1AA' : '#71717A'} !important;");
    expect(heroSrc).toContain("-webkit-text-fill-color: ${dark ? '#A1A1AA' : '#71717A'} !important;");
    expect(barSrc).toContain('color: dark ? "#FAFAFA" : "#18181B"');
    expect(barSrc).toContain("color: dark ? '#A1A1AA' : '#71717A'");
    expect(barSrc).toContain("color={dark ? '#A1A1AA' : '#71717A'}");
    expect(barSrc).not.toContain('#1D4ED8');
    expect(barSrc).not.toContain('#60A5FA');
  });

  it('el contraste medido pasa AA normal en claro y en oscuro', () => {
    expect(contrast('#18181B', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#71717A', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#18181B', '#FFFFFF')).toBeCloseTo(17.72, 1);
    expect(contrast('#71717A', '#FFFFFF')).toBeCloseTo(4.83, 1);
    expect(contrast('#FAFAFA', '#27272A')).toBeCloseTo(14.27, 1);
    expect(contrast('#A1A1AA', '#27272A')).toBeCloseTo(5.81, 1);
  });

  it('el modo oscuro lleva la superficie grafito de la preview', () => {
    expect(heroSrc).toContain("background: ${dark ? '#27272A' : '#FFFFFF'};");
    const dark = renderToStaticMarkup(
      <DebouncedSearchBar initialValue="" onSearch={() => {}} dark />,
    );
    expect(dark).toContain('#A1A1AA');
    expect(dark).toContain('#FAFAFA');
    expect(dark).not.toContain('#60A5FA');
    expect(dark).not.toContain('#374151');
  });

  it('en el render, el claro lleva los colores B y no los viejos', () => {
    const light = renderToStaticMarkup(
      <DebouncedSearchBar initialValue="" onSearch={() => {}} dark={false} />,
    );
    expect(light).toContain('#71717A');
    expect(light).toContain('#18181B');
    expect(light).toContain('typewriter-caret');
    expect(light).not.toContain('#374151');
    expect(light).not.toContain('#1D4ED8');
    expect(light).not.toContain('#111827');
  });

  it('la mini ruleta y la búsqueda siguen; ya no hay frases en el inicio', () => {
    expect(heroSrc).not.toContain('🎲');
    expect(heroSrc).toContain('MiniRouletteWheel');
    expect(heroSrc).not.toContain('getHeroSubtitle');
    expect(heroSrc).not.toContain('contextMessage');
    expect(barSrc).toContain('}, 300)');
    expect(barSrc).toContain("event.key === 'Enter'");
    expect(barSrc).toContain('SEARCH_HINT_KEYS');
    expect(barSrc).toContain('hint.slice(0, 7)');
    expect(barSrc).toContain('hint.slice(7)');
  });

  it('el buscador del muro conserva su vidrio neutro', () => {
    const wallSrc = read('../views/GlobalHomeView.jsx');
    expect(wallSrc).toContain('rgba(24,24,27,0.82)');
    expect(wallSrc).toContain('rgba(255,255,255,0.82)');
    expect(wallSrc).toContain("color: ${dark ? '#FAFAFA' : '#18181B'} !important;");
  });
});
