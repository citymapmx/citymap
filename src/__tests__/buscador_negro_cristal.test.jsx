import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import DebouncedSearchBar from '../components/home/DebouncedSearchBar.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Buscador negro con cristal + degradado negro ligero (2 dic 2026,
// Jonathan, sobre sus capturas de la home en Android): la barra de
// búsqueda del hero es negra con más efecto cristal y letras blancas
// con azul, como el buscador del selector de ciudad; y el degradado
// sobre la foto de la ciudad es negro ligero (hoy se veía gris).
describe('buscador del hero negro con cristal, como el selector de ciudad', () => {
  const heroSrc = read('../components/home/HomeHero.jsx');
  const barSrc = read('../components/home/DebouncedSearchBar.jsx');
  const pickerSrc = read('../components/CountryPickerDropdown.jsx');

  it('la píldora usa el negro del selector hecho cristal, en los dos modos', () => {
    // #2D2D31 es el fondo del campo del selector en oscuro
    // (CountryPickerDropdown.jsx); aquí va translúcido para el cristal.
    expect(heroSrc).toContain('rgba(45,45,49,0.55)');
    expect(heroSrc).toContain('backdrop-filter: blur(24px)');
    // El borde es el del selector en oscuro.
    expect(heroSrc).toContain('1px solid rgba(255,255,255,0.14)');
    // Ya no hay píldora blanca en el hero (modo claro) ni borde claro.
    expect(heroSrc).not.toContain('rgba(255,255,255,0.55)');
    expect(heroSrc).not.toContain("1px solid #ECEFF2");
    expect(heroSrc).not.toContain("1px solid #3F3F46");
  });

  it('el texto es blanco y el placeholder gris, en los dos modos', () => {
    expect(heroSrc).toContain("color: #F4F4F5 !important;");
    expect(heroSrc).toContain("color: #A1A1AA !important;");
    expect(heroSrc).toContain('outline: 2px solid #A1A1AA !important;');
  });

  it('la pista se parte como en el selector: «Buscar » gris + palabra azul', () => {
    expect(barSrc).toContain('hint.slice(0, 7)');
    expect(barSrc).toContain('hint.slice(7)');
    expect(barSrc).toContain("color: '#60A5FA'");
    // La lupa es la gris del selector en oscuro y la X es blanca.
    expect(barSrc).toContain('color="#A1A1AA"');
    expect(barSrc).toContain('color: "#F4F4F5"');
  });

  it('el selector de ciudad no se tocó (solo se copiaron sus valores)', () => {
    expect(pickerSrc).toContain('background: dark ? "#2D2D31" : "#FFFFFF"');
    expect(pickerSrc).toContain('hintText.slice(0, 7)');
    expect(pickerSrc).toContain('hintText.slice(7)');
    expect(pickerSrc).toContain('"#2563EB"');
    expect(pickerSrc).toContain('color={dark ? "#A1A1AA" : "#64748b"}');
  });

  it('el degradado sobre la foto es negro ligero y parejo, no gris', () => {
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
    expect(wallSrc).toContain("rgba(255,255,255,0.55)");
  });

  it('en el render la pista lleva el azul y la lupa va en gris', () => {
    const html = renderToStaticMarkup(
      <DebouncedSearchBar initialValue="" onSearch={() => {}} dark={false} />,
    );
    expect(html).toContain('#60A5FA');
    expect(html).toContain('#A1A1AA');
    expect(html).toContain('typewriter-caret');
  });
});
