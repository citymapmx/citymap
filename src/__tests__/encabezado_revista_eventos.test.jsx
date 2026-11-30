// Encabezado de Revista y Eventos (29 nov 2026, Jonathan: «Fíjate
// primero como funciona el inicio, así está perfecto»): en Inicio el
// hero completo se desplaza con la página y NADA queda pegado salvo la
// barra global. En Revista y Eventos igual: marca + buscador +
// categorías van en flujo normal y se van con la página al bajar. Nada
// de sticky, nada de colapso rápido con maxHeight/opacidad (eso se
// sentía mal: las categorías se ocultaban de golpe), nada de gancho de
// ocultar-al-bajar. El título «Noviembre 2026» del calendario y la
// primera tarjeta de Revista nunca quedan cubiertos por el encabezado:
// los saltos solo libran la barra global.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Lo que tapa arriba al saltar: SOLO la barra global fija de App.jsx
// (50px + safe-area). Ya no hay bloque pegado de la vista que librar.
const GLOBAL_BAR_CLEARANCE = 'calc(50px + env(safe-area-inset-top, 0px) + 12px)';

describe('encabezado de Eventos: en flujo normal, como el hero de Inicio', () => {
  const ev = read('../views/EventsView.jsx');
  const app = read('../App.jsx');

  it('la barra global fija sigue existiendo (referencia: 50px + safe-area)', () => {
    expect(app).toContain('height: "calc(50px + env(safe-area-inset-top, 0px))"');
  });

  it('NO hay ningún sticky en la vista', () => {
    expect(ev).not.toContain('position: "sticky"');
  });

  it('NO usa el gancho de ocultar al bajar ni colapsa las categorías', () => {
    expect(ev).not.toContain('useHideOnScrollDown');
    expect(ev).not.toContain('hideCategoryChips');
    expect(ev).not.toContain('maxHeight: hideCategoryChips');
    expect(ev).not.toContain('max-height 0.3s ease');
  });

  it('la marca va antes que el buscador y las píldoras, todo en flujo normal', () => {
    const brand = ev.indexOf('planes_subtitulo');
    const search = ev.indexOf('Buscar evento o lugar');
    const chips = ev.indexOf('availableCategoryChips.map');
    const listing = ev.indexOf('EVENT LISTING');
    expect(brand).toBeGreaterThan(-1);
    expect(search).toBeGreaterThan(brand);
    expect(chips).toBeGreaterThan(search);
    expect(chips).toBeLessThan(listing);
  });

  it('el calendario mensual sigue al inicio de la sección, fuera del encabezado', () => {
    const cal = ev.indexOf('<EventMonthCalendar');
    const listing = ev.indexOf('EVENT LISTING');
    expect(cal).toBeGreaterThan(listing);
  });

  it('el salto a un mes solo libra la barra global (no el bloque pegado, que ya no existe)', () => {
    expect(ev).toContain(`scrollMarginTop: "${GLOBAL_BAR_CLEARANCE}"`);
    expect(ev).not.toContain('scrollMarginTop: 180');
  });
});

describe('encabezado de Revista: en flujo normal, como el hero de Inicio', () => {
  const trips = read('../components/TripsView.jsx');

  it('NO hay ningún sticky en la vista', () => {
    expect(trips).not.toContain('position: "sticky"');
  });

  it('NO usa el gancho de ocultar al bajar ni colapsa las píldoras', () => {
    expect(trips).not.toContain('useHideOnScrollDown');
    expect(trips).not.toContain('hidePills');
    expect(trips).not.toContain('maxHeight: hidePills');
    expect(trips).not.toContain('paddingTop: hidePills');
  });

  it('la marca va antes que las píldoras, todo en flujo normal', () => {
    const brand = trips.indexOf('revista_subtitulo');
    const pills = trips.indexOf('<SectionCategoryBar dark={dark} selectedKey={typeFilter}');
    const content = trips.indexOf('Planes de la Comunidad');
    expect(brand).toBeGreaterThan(-1);
    expect(pills).toBeGreaterThan(brand);
    expect(pills).toBeLessThan(content);
  });

  it('las DOS filas de píldoras (tipos y temas) siguen ahí, sin envoltorio que colapse', () => {
    expect(trips).toContain('<SectionCategoryBar dark={dark} selectedKey={typeFilter}');
    expect(trips).toContain('<SectionCategoryBar dark={dark} selectedKey={themeFilter');
  });

  it('al volver de un artículo, la tarjeta solo libra la barra global', () => {
    expect(trips).toContain(`scrollMarginTop: "${GLOBAL_BAR_CLEARANCE}"`);
    expect(trips).not.toContain('scrollMarginTop: 140');
  });
});

describe('el gancho de ocultar al bajar ya no existe', () => {
  it('el archivo src/lib/useHideOnScrollDown.js fue borrado', () => {
    expect(existsSync(new URL('../lib/useHideOnScrollDown.js', import.meta.url))).toBe(false);
  });

  it('ninguna vista lo importa', () => {
    const ev = read('../views/EventsView.jsx');
    const trips = read('../components/TripsView.jsx');
    expect(ev + trips).not.toContain('useHideOnScrollDown');
  });
});
