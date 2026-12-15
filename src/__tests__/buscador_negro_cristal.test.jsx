import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import DebouncedSearchBar from '../components/home/DebouncedSearchBar.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Buscador del hero neutro (15 dic 2026, opción B «Gris suave /
// Grafito» elegida por Jonathan en la preview de colores): la
// píldora es la superficie sólida de la preview (#27272A en oscuro,
// #FFFFFF en claro) con borde #3F3F46 / #E4E4E7, texto #FAFAFA /
// #18181B y pista muted #A1A1AA / #71717A. Sustituye el cristal
// celeste/violeta anterior; el nombre del archivo viene del #559.
describe('buscador del hero neutro de la opción B', () => {
  const heroSrc = read('../components/home/HomeHero.jsx');
  const barSrc = read('../components/home/DebouncedSearchBar.jsx');
  const pickerSrc = read('../components/CountryPickerDropdown.jsx');

  it('la píldora es la superficie de la preview en ambos modos, sin tinte', () => {
    expect(heroSrc).toContain("background: ${dark ? '#27272A' : '#FFFFFF'};");
    expect(heroSrc).toContain('backdrop-filter: none;');
    expect(heroSrc).toContain("border: ${dark ? '1px solid #3F3F46' : '1px solid #E4E4E7'};");
    expect(heroSrc).not.toContain('rgba(56,150,255');
    expect(heroSrc).not.toContain('rgba(150,90,255');
    expect(heroSrc).not.toContain('#C7D6F5');
  });

  it('el texto es el de la preview y el placeholder muted por modo', () => {
    expect(heroSrc).toContain("color: ${dark ? '#FAFAFA' : '#18181B'} !important;");
    expect(heroSrc).toContain("color: ${dark ? '#A1A1AA' : '#71717A'} !important;");
    expect(heroSrc).toContain('outline: 2px solid #A1A1AA !important;');
  });

  it('la pista se parte: «Buscar » muted + palabra en el texto de la preview', () => {
    expect(barSrc).toContain('hint.slice(0, 7)');
    expect(barSrc).toContain('hint.slice(7)');
    expect(barSrc).toContain("color: dark ? '#FAFAFA' : '#18181B'");
    expect(barSrc).toContain("color={dark ? '#A1A1AA' : '#71717A'}");
    expect(barSrc).toContain('color: dark ? "#FAFAFA" : "#18181B"');
    expect(barSrc).not.toContain('#60A5FA');
    expect(barSrc).not.toContain('#1D4ED8');
  });

  it('el selector de ciudad comparte la pista neutra', () => {
    expect(pickerSrc).toContain('background: dark ? "#27272A" : "#FFFFFF"');
    expect(pickerSrc).toContain('hintText.slice(0, 7)');
    expect(pickerSrc).toContain('hintText.slice(7)');
    expect(pickerSrc).toContain('color: dark ? "#FAFAFA" : "#18181B"');
    expect(pickerSrc).not.toContain('"#2563EB"');
  });

  it('el degradado anterior solo queda fuera de la foto que se disuelve', () => {
    expect(heroSrc).toContain('{!dissolvingPhoto && (');
    // Claro: negro puro 0.48/0.40/0.48 (antes 0.60/0.55/0.65, que sobre
    // foto clara se veía gris). Oscuro: negro puro 0.40/0.32/0.42 en
    // lugar del azul marino (6,11,20), que daba el tinte gris-azulado.
    expect(heroSrc).toContain('rgba(0,0,0,0.48) 0%, rgba(0,0,0,0.40) 45%, rgba(0,0,0,0.48) 100%');
    expect(heroSrc).toContain('rgba(0,0,0,0.40) 0%, rgba(0,0,0,0.32) 45%, rgba(0,0,0,0.42) 100%');
    expect(heroSrc).not.toContain('rgba(45,45,49');
    expect(heroSrc).not.toContain('rgba(0,0,0,0.60)');
    expect(heroSrc).not.toContain('rgba(0,0,0,0.65)');
  });

  it('el buscador del muro no cambió su píldora (solo lo alcanza el componente compartido)', () => {
    const wallSrc = read('../views/GlobalHomeView.jsx');
    expect(wallSrc).toContain("rgba(255,255,255,0.82)");
  });

  it('en el render la pista y la lupa van en muted/texto de la preview por modo', () => {
    const light = renderToStaticMarkup(
      <DebouncedSearchBar initialValue="" onSearch={() => {}} dark={false} />,
    );
    expect(light).toContain('#18181B');
    expect(light).toContain('#71717A');
    expect(light).not.toContain('#1D4ED8');
    expect(light).toContain('typewriter-caret');
    const dark = renderToStaticMarkup(
      <DebouncedSearchBar initialValue="" onSearch={() => {}} dark />,
    );
    expect(dark).toContain('#FAFAFA');
    expect(dark).toContain('#A1A1AA');
    expect(dark).not.toContain('#60A5FA');
  });
});
