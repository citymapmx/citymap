// Encabezado de Revista y Eventos al bajar (29 nov 2026, capturas de
// Jonathan en modo oscuro): al bajar, el encabezado se veía mal.
// Causa raíz: DOS encabezados apilados — la barra global fija de App.jsx
// (zIndex 998, 50px + safe-area) y el encabezado propio de cada vista
// (sticky en top: 0, zIndex 40). El de la vista quedaba DETRÁS de la
// barra global (su fila del logo tapada) y, como era tan alto (Eventos
// ~110px, Revista ~200px con dos filas de píldoras), el buscador, las
// píldoras y la parte superior de las primeras tarjetas se cortaban a la
// mitad al deslizarse por debajo.
// Arreglo (#518): la marca ya NO era sticky en top: 0 y solo quedaba
// pegado lo funcional, en top igual a la altura de la barra global.
// Evolución (29 nov 2026, Jonathan: «Deben estar unificados»): eso se
// veía en dos tiempos — la marca se iba primero y las categorías
// después — así que ahora marca + buscador + categorías son UNA sola
// pieza pegada (un solo sticky por vista, mismo fondo, una sola
// costura) que se oculta JUNTA al bajar y reaparece JUNTA al subir,
// con UN solo gancho y UNA sola transición. El encabezado del inicio
// (#515) no se toca.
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

  it('la marca (logo + subtítulo) vive DENTRO del bloque pegado unificado: no se desplaza sola por un lado', () => {
    const brand = ev.indexOf('planes_subtitulo');
    const sticky = ev.indexOf(`top: "${GLOBAL_BAR_TOP}"`);
    const listing = ev.indexOf('EVENT LISTING');
    expect(brand).toBeGreaterThan(sticky);
    expect(brand).toBeLessThan(listing);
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

  it('la marca (logo + subtítulo) vive DENTRO del bloque pegado unificado: no se desplaza sola por un lado', () => {
    const brand = trips.indexOf('revista_subtitulo');
    const sticky = trips.indexOf(`top: "${GLOBAL_BAR_TOP}"`);
    const content = trips.indexOf('Planes de la Comunidad');
    expect(brand).toBeGreaterThan(sticky);
    expect(brand).toBeLessThan(content);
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

// Encabezado UNIFICADO al bajar (29 nov 2026, Jonathan: «Las categorías
// se sienten despegadas del encabezado... Deben estar unificados» y
// «También la barra de búsqueda se debe ocultar junto con las
// categorías»). Antes la marca se desplazaba con la página por un lado y
// las categorías colapsaban después por otro: dos tiempos distintos y
// dos piezas separadas. Ahora marca + buscador + categorías son UNA sola
// pieza: un solo gancho (useHideOnScrollDown), un solo contenedor con
// UNA sola transición (maxHeight + opacidad). Al bajar, TODO se oculta
// junto; al subir o al volver arriba, TODO reaparece junto. En Revista
// no hay buscador: marca + las DOS filas de píldoras.
describe('useHideOnScrollDown: el gancho compartido', () => {
  const hook = read('../lib/useHideOnScrollDown.js');

  it('escucha el scroll de la ventana con listener pasivo (mismo patrón que App.jsx)', () => {
    expect(hook).toContain("window.addEventListener(\"scroll\", onScroll, { passive: true })");
    expect(hook).toContain("window.removeEventListener(\"scroll\", onScroll)");
  });

  it('oculta al bajar y muestra al subir, por dirección (compara con la última posición)', () => {
    expect(hook).toContain('y > lastY');
    expect(hook).toContain('y < lastY');
  });

  it('arriba del todo siempre visible (umbral)', () => {
    expect(hook).toContain('y <= threshold');
  });
});

describe('encabezado unificado al bajar en Eventos', () => {
  const ev = read('../views/EventsView.jsx');

  it('UN solo disparador: el gancho se llama una sola vez en la vista', () => {
    expect(ev).toContain('useHideOnScrollDown');
    expect(ev).toContain('hideHeader');
    expect(ev).not.toContain('hideCategoryChips');
    expect([...ev.matchAll(/= useHideOnScrollDown\(\)/g)]).toHaveLength(1);
  });

  it('UNA sola transición: el contenedor unificado colapsa con maxHeight + opacidad, y no hay otro colapso', () => {
    expect(ev).toContain('maxHeight: hideHeader ? 0 : 300');
    expect(ev).toContain('opacity: hideHeader ? 0 : 1');
    expect(ev).toContain('transition: "max-height 0.3s ease, opacity 0.25s ease"');
    expect([...ev.matchAll(/maxHeight: hideHeader/g)]).toHaveLength(1);
  });

  it('marca, buscador y categorías viven DENTRO del mismo contenedor que colapsa, en ese orden', () => {
    const container = ev.indexOf('maxHeight: hideHeader ? 0 : 300');
    const brand = ev.indexOf('planes_subtitulo');
    const search = ev.indexOf('Buscar evento o lugar');
    const chips = ev.indexOf('availableCategoryChips.map');
    const listing = ev.indexOf('EVENT LISTING');
    expect(container).toBeGreaterThan(-1);
    expect(brand).toBeGreaterThan(container);
    expect(search).toBeGreaterThan(brand);
    expect(chips).toBeGreaterThan(search);
    expect(listing).toBeGreaterThan(chips);
  });

  it('el calendario mensual no se oculta con el encabezado (va en el listado, fuera del bloque)', () => {
    const container = ev.indexOf('maxHeight: hideHeader ? 0 : 300');
    const cal = ev.indexOf('<EventMonthCalendar');
    expect(cal).toBeGreaterThan(container);
  });

  it('el salto a un mes sigue librando la barra global (el bloque está oculto al bajar)', () => {
    expect(ev).toContain('scrollMarginTop: 180');
  });
});

describe('encabezado unificado al bajar en Revista', () => {
  const trips = read('../components/TripsView.jsx');

  it('UN solo disparador: el gancho se llama una sola vez en la vista', () => {
    expect(trips).toContain('useHideOnScrollDown');
    expect(trips).toContain('hideHeader');
    expect(trips).not.toContain('hidePills');
    expect([...trips.matchAll(/= useHideOnScrollDown\(\)/g)]).toHaveLength(1);
  });

  it('UNA sola transición: el contenedor unificado colapsa con maxHeight + opacidad, y no hay otro colapso', () => {
    expect(trips).toContain('maxHeight: hideHeader ? 0 : 280');
    expect(trips).toContain('opacity: hideHeader ? 0 : 1');
    expect(trips).toContain('transition: "max-height 0.3s ease, opacity 0.25s ease"');
    expect([...trips.matchAll(/maxHeight: hideHeader/g)]).toHaveLength(1);
    // Sin el colapso viejo de solo-píldoras ni su paddingTop aparte.
    expect(trips).not.toContain('paddingTop: hidePills');
    expect(trips).not.toContain('maxHeight: hidePills');
  });

  it('marca y las DOS filas (tipos y temas) viven DENTRO del mismo contenedor que colapsa, en ese orden', () => {
    const container = trips.indexOf('maxHeight: hideHeader ? 0 : 280');
    const brand = trips.indexOf('revista_subtitulo');
    const types = trips.indexOf('<SectionCategoryBar dark={dark} selectedKey={typeFilter}');
    const themes = trips.indexOf('<SectionCategoryBar dark={dark} selectedKey={themeFilter');
    const content = trips.indexOf('Planes de la Comunidad');
    expect(container).toBeGreaterThan(-1);
    expect(brand).toBeGreaterThan(container);
    expect(types).toBeGreaterThan(brand);
    expect(themes).toBeGreaterThan(types);
    expect(themes).toBeLessThan(content);
  });

  it('el bloque unificado tiene UN solo fondo de cristal y UNA sola costura abajo', () => {
    const line = trips.split('\n').find((l) => l.includes('maxHeight: hideHeader ? 0 : 280'));
    expect(line).toContain('background: T.glassBg');
    expect(line).toContain('T.glassBorder');
  });

  it('al volver de un artículo, la tarjeta sigue librando el encabezado (margen sin cambio)', () => {
    expect(trips).toContain('scrollMarginTop: 140');
  });
});
