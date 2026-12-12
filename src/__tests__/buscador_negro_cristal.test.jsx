import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import DebouncedSearchBar from '../components/home/DebouncedSearchBar.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Buscador del hero con cristal (2 dic 2026, Jonathan, sobre sus
// capturas de la home en Android: negro con cristal y letras blancas
// con azul, como el buscador del selector de ciudad; y el degradado
// sobre la foto de la ciudad negro ligero). 3 dic 2026, Jonathan
// eligió la variante D de `propuestas-buscador-glass`: el cristal
// negro se reemplaza por vidrio con tinte celeste/aurora, por modo.
// 4 dic 2026, Jonathan eligió C+A de
// `propuestas-buscador-modo-claro` para el modo CLARO: píldora
// blanca sólida y textos más oscuros; el modo OSCURO queda con la D.
// Este archivo se actualizó a C+A en claro; el nombre viene del
// cambio #559.
describe('buscador del hero con cristal tintado (D en oscuro, C+A en claro)', () => {
  const heroSrc = read('../components/home/HomeHero.jsx');
  const barSrc = read('../components/home/DebouncedSearchBar.jsx');
  const pickerSrc = read('../components/CountryPickerDropdown.jsx');

  it('la píldora usa el vidrio con tinte en oscuro y blanco sólido en claro', () => {
    // Oscuro: celeste → gris oscuro → violeta. Claro: blanco sólido
    // #FFFFFF (la D en claro quedó reemplazada por la C).
    // Blur 24px + saturate(160%) solo en oscuro.
    expect(heroSrc).toContain('linear-gradient(115deg, rgba(56,150,255,0.45), rgba(45,45,49,0.72) 55%, rgba(150,90,255,0.40))');
    expect(heroSrc).toContain("' : '#FFFFFF'");
    expect(heroSrc).toContain("backdrop-filter: ${dark ? 'blur(8px) saturate(140%)' : 'none'};");
    // Bordes: D en oscuro, C en claro; el borde viejo del cristal
    // negro ya no está.
    expect(heroSrc).toContain("1px solid rgba(147,197,253,0.38)");
    expect(heroSrc).toContain("1.5px solid #C7D6F5");
    expect(heroSrc).not.toContain('1px solid rgba(255,255,255,0.14)');
    // Ya no hay píldora negra en el hero ni borde claro sólido.
    expect(heroSrc).not.toContain('rgba(45,45,49,0.55)');
    expect(heroSrc).not.toContain("1px solid #ECEFF2");
    expect(heroSrc).not.toContain("1px solid #3F3F46");
  });

  it('el texto es blanco en oscuro y oscuro en claro; el placeholder gris por modo', () => {
    expect(heroSrc).toContain("color: ${dark ? '#FFFFFF' : '#111827'} !important;");
    expect(heroSrc).toContain("color: ${dark ? '#CCD6E4' : '#374151'} !important;");
    expect(heroSrc).toContain('outline: 2px solid #A1A1AA !important;');
  });

  it('la pista se parte como en el selector: «Buscar » gris + palabra azul', () => {
    expect(barSrc).toContain('hint.slice(0, 7)');
    expect(barSrc).toContain('hint.slice(7)');
    expect(barSrc).toContain("color: dark ? '#60A5FA' : '#1D4ED8'");
    // La lupa y la X cambian por modo (antes grises fijos).
    expect(barSrc).toContain("color={dark ? '#DBEAFE' : '#1F2937'}");
    expect(barSrc).toContain('color: dark ? "#F4F4F5" : "#20242C"');
  });

  it('el selector de ciudad no se tocó (solo se copiaron sus valores)', () => {
    expect(pickerSrc).toContain('background: dark ? "#2D2D31" : "#FFFFFF"');
    expect(pickerSrc).toContain('hintText.slice(0, 7)');
    expect(pickerSrc).toContain('hintText.slice(7)');
    expect(pickerSrc).toContain('"#2563EB"');
    expect(pickerSrc).toContain('color={dark ? "#A1A1AA" : "#64748b"}');
  });

  it('el degradado anterior solo queda fuera de la foto que se disuelve', () => {
    expect(heroSrc).toContain('{!dissolvingPhoto && (');
    // Claro: negro puro 0.48/0.40/0.48 (antes 0.60/0.55/0.65, que sobre
    // foto clara se veía gris). Oscuro: negro puro 0.40/0.32/0.42 en
    // lugar del azul marino (6,11,20), que daba el tinte gris-azulado.
    expect(heroSrc).toContain('rgba(0,0,0,0.48) 0%, rgba(0,0,0,0.40) 45%, rgba(0,0,0,0.48) 100%');
    expect(heroSrc).toContain('rgba(0,0,0,0.40) 0%, rgba(0,0,0,0.32) 45%, rgba(0,0,0,0.42) 100%');
    expect(heroSrc).not.toContain('rgba(6,11,20');
    expect(heroSrc).not.toContain('rgba(0,0,0,0.60)');
    expect(heroSrc).not.toContain('rgba(0,0,0,0.65)');
  });

  it('el buscador del muro no cambió su píldora (solo lo alcanza el componente compartido)', () => {
    const wallSrc = read('../views/GlobalHomeView.jsx');
    expect(wallSrc).toContain("rgba(255,255,255,0.82)");
  });

  it('en el render la pista lleva el azul y la lupa va en el color de cada modo', () => {
    const light = renderToStaticMarkup(
      <DebouncedSearchBar initialValue="" onSearch={() => {}} dark={false} />,
    );
    expect(light).toContain('#1D4ED8');
    expect(light).toContain('#374151');
    expect(light).toContain('#1F2937');
    expect(light).toContain('typewriter-caret');
    const dark = renderToStaticMarkup(
      <DebouncedSearchBar initialValue="" onSearch={() => {}} dark />,
    );
    expect(dark).toContain('#60A5FA');
    expect(dark).toContain('#CCD6E4');
    expect(dark).toContain('#DBEAFE');
  });
});
