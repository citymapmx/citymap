// Encabezado de Revista y Eventos al bajar (29 nov 2026, capturas de
// Jonathan en modo oscuro): al bajar, el encabezado se veía mal.
// Causa raíz: DOS encabezados apilados — la barra global fija de App.jsx
// (zIndex 998, 50px + safe-area) y el encabezado propio de cada vista
// (sticky en top: 0, zIndex 40). El de la vista quedaba DETRÁS de la
// barra global (su fila del logo tapada) y, como era tan alto (Eventos
// ~110px, Revista ~200px con dos filas de píldoras), el buscador, las
// píldoras y la parte superior de las primeras tarjetas se cortaban a la
// mitad al deslizarse por debajo.
// Arreglo: la marca (logo + subtítulo) ya NO es sticky — se desplaza con
// la página como el hero del inicio — y solo queda pegado lo funcional
// (Eventos: buscador + píldoras; Revista: las dos filas de píldoras),
// en top igual a la altura de la barra global para que se pegue DEBAJO
// de ella y nada quede cortado. El encabezado del inicio (#515) no se toca.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Altura de la barra global fija de App.jsx: el top de las barras pegadas
// de las vistas debe ser EXACTAMENTE este, o vuelven a quedar detrás de ella.
const GLOBAL_BAR_TOP = 'calc(50px + env(safe-area-inset-top, 0px))';

function stickyTops(src) {
  // El sticky de Eventos va en varias líneas y el de Revista en una sola:
  // \s+ casa ambos casos.
  return [...src.matchAll(/position: "sticky",\s+top: "([^"]+)"/g)].map((m) => m[1]);
}

describe('encabezado de Eventos al bajar', () => {
  const ev = read('../views/EventsView.jsx');
  const app = read('../App.jsx');

  it('la barra global fija mide 50px + safe-area (referencia del top)', () => {
    expect(app).toContain(`height: "${GLOBAL_BAR_TOP}"`);
  });

  it('queda UN solo sticky y su top es la altura de la barra global', () => {
    const tops = stickyTops(ev);
    expect(tops).toHaveLength(1);
    expect(tops[0]).toBe(GLOBAL_BAR_TOP);
  });

  it('la marca (logo + subtítulo) va ANTES de la barra pegada: se desplaza con la página', () => {
    const brand = ev.indexOf('planes_subtitulo');
    const sticky = ev.indexOf(`top: "${GLOBAL_BAR_TOP}"`);
    expect(brand).toBeGreaterThan(-1);
    expect(sticky).toBeGreaterThan(-1);
    expect(brand).toBeLessThan(sticky);
  });

  it('el buscador vive DENTRO de la barra pegada, nunca bajo ella', () => {
    const sticky = ev.indexOf(`top: "${GLOBAL_BAR_TOP}"`);
    const search = ev.indexOf('Buscar evento o lugar');
    const listing = ev.indexOf('EVENT LISTING');
    expect(search).toBeGreaterThan(sticky);
    expect(search).toBeLessThan(listing);
  });

  it('las píldoras de categorías viven DENTRO de la barra pegada', () => {
    const sticky = ev.indexOf(`top: "${GLOBAL_BAR_TOP}"`);
    const chips = ev.indexOf('Piedras de categorías');
    const listing = ev.indexOf('EVENT LISTING');
    expect(chips).toBeGreaterThan(sticky);
    expect(chips).toBeLessThan(listing);
  });

  it('la barra pegada es opaca (fondo del tema), para que el contenido no se transparente por debajo', () => {
    const sticky = ev.indexOf(`top: "${GLOBAL_BAR_TOP}"`);
    const block = ev.slice(sticky, sticky + 400);
    expect(block).toContain('background: T.bg');
  });

  it('el salto a un mes libra las dos barras (global 50 + barra funcional)', () => {
    expect(ev).toContain('scrollMarginTop: 180');
  });
});

describe('encabezado de Revista al bajar', () => {
  const trips = read('../components/TripsView.jsx');

  it('queda UN solo sticky y su top es la altura de la barra global', () => {
    const tops = stickyTops(trips);
    expect(tops).toHaveLength(1);
    expect(tops[0]).toBe(GLOBAL_BAR_TOP);
  });

  it('la marca (logo + subtítulo) va ANTES de la barra pegada: se desplaza con la página', () => {
    const brand = trips.indexOf('revista_subtitulo');
    const sticky = trips.indexOf(`top: "${GLOBAL_BAR_TOP}"`);
    expect(brand).toBeGreaterThan(-1);
    expect(sticky).toBeGreaterThan(-1);
    expect(brand).toBeLessThan(sticky);
  });

  it('las píldoras de tipos viven DENTRO de la barra pegada', () => {
    const sticky = trips.indexOf(`top: "${GLOBAL_BAR_TOP}"`);
    const pills = trips.indexOf('<SectionCategoryBar dark={dark} selectedKey={typeFilter}');
    const content = trips.indexOf('Planes de la Comunidad');
    expect(pills).toBeGreaterThan(sticky);
    expect(pills).toBeLessThan(content);
  });

  it('la barra pegada mantiene el cristal y el borde, para que el contenido no se transparente por debajo', () => {
    const sticky = trips.indexOf(`top: "${GLOBAL_BAR_TOP}"`);
    const block = trips.slice(sticky, sticky + 500);
    expect(block).toContain('background: T.glassBg');
    expect(block).toContain('T.glassBorder');
  });

  it('ninguna vista deja un sticky en top: 0 detrás de la barra global', () => {
    expect(trips).not.toMatch(/position: "sticky",\s+top: 0,/);
  });
});
