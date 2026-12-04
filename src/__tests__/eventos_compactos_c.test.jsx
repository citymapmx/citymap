// Sección de Eventos compacta, variante C (3 dic 2026, elegida por
// Jonathan): buscador y píldora de fecha en una sola fila, categorías
// en fila compacta debajo sin contenedor gris, calendario mensual
// oculto por defecto que se despliega en línea al tocar la píldora,
// tamaños compactos estilo Revista (buscador ~42 px, píldoras ~36 px)
// y sin espacio muerto arriba del buscador. La regla de sin-fecha de
// la #572 (recurrentes y seriales sin píldora de fecha, agrupados en
// el mes actual) sigue intacta.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('Eventos compactos C: buscador y píldora de fecha en una sola fila', () => {
  const ev = read('../views/EventsView.jsx');

  it('la píldora de fecha existe y va en la misma fila que el buscador', () => {
    expect(ev).toContain('data-testid="event-date-pill"');
    const row = ev.indexOf('alignItems: "stretch"');
    const search = ev.indexOf('Buscar evento o lugar');
    const pill = ev.indexOf('data-testid="event-date-pill"');
    const chips = ev.indexOf('availableCategoryChips.map');
    expect(row).toBeGreaterThan(-1);
    expect(search).toBeGreaterThan(row);
    expect(pill).toBeGreaterThan(search);
    expect(chips).toBeGreaterThan(pill);
  });

  it('la píldora muestra el mes (el del día seleccionado, o el actual)', () => {
    expect(ev).toContain('monthLabel(pillMonthKey)');
    expect(ev).toContain('(dateFilter === "custom" && customDate ? customDate : todayLocal).slice(0, 7)');
    expect(ev).toContain('📅 {pillMonthLabel}');
  });

  it('el buscador es compacto, 42 px: botón de filtros de 36 px + 2 px de padding vertical + 2 px de borde', () => {
    expect(ev).toContain('padding: "2px 2px 2px 14px"');
    expect(ev).not.toContain('padding: "6px 6px 6px 14px"');
  });

  it('la píldora de fecha mide lo mismo que el buscador (fila con stretch, sin alto propio)', () => {
    const pill = ev.indexOf('data-testid="event-date-pill"');
    const style = ev.indexOf('alignItems: "center", gap: 6', pill);
    expect(style).toBeGreaterThan(pill);
    expect(ev).toContain('aria-expanded={calendarOpen}');
  });
});

describe('Eventos compactos C: píldoras de categoría compactas, sin contenedor gris', () => {
  const ev = read('../views/EventsView.jsx');

  it('las píldoras miden ~36 px: ya medían 35 px en vivo con 8 px verticales (10 px las dejaba en 39 px)', () => {
    const start = ev.indexOf('const chipStyle = (selected) => ({');
    const end = ev.indexOf('});', start);
    const chip = ev.slice(start, end);
    expect(chip).toContain('padding: "8px 16px"');
    expect(chip).not.toContain('padding: "10px 16px"');
  });

  it('la fila de categorías no tiene contenedor gris (chipRowStyle sin fondo)', () => {
    const start = ev.indexOf('const chipRowStyle = {');
    const end = ev.indexOf('};', start);
    expect(start).toBeGreaterThan(-1);
    expect(ev.slice(start, end)).not.toContain('background');
  });
});

describe('Eventos compactos C: calendario oculto por defecto, en línea al tocar la píldora', () => {
  const ev = read('../views/EventsView.jsx');

  it('el calendario nace cerrado', () => {
    expect(ev).toContain('const [calendarOpen, setCalendarOpen] = useState(false);');
  });

  it('tocar la píldora alterna el calendario (abre y cierra)', () => {
    expect(ev).toContain('setCalendarOpen((v) => !v)');
    expect(ev).toContain('aria-expanded={calendarOpen}');
  });

  it('el calendario solo se pinta con eventos y con la píldora abierta, en su mismo sitio (arriba de la lista)', () => {
    expect(ev).toContain('visibleEvents.length > 0 && calendarOpen && (');
    const listing = ev.indexOf('EVENT LISTING');
    const cal = ev.indexOf('<EventMonthCalendar');
    const groups = ev.indexOf('monthGroups.map');
    expect(cal).toBeGreaterThan(listing);
    expect(cal).toBeLessThan(groups);
  });

  it('el calendario, sus puntos y su navegación por meses no se tocan', () => {
    const cal = read('../components/events/EventMonthCalendar.jsx');
    expect(cal).toContain('calendarMonthWeeks');
    expect(cal).toContain('calendarDayMarks');
    expect(cal).toContain('shiftMonth(v, -1)');
    expect(cal).toContain('shiftMonth(v, 1)');
    expect(ev).toContain('onSelectDay={handleCalendarDay}');
  });
});

describe('Eventos compactos C: sin espacio muerto arriba del buscador', () => {
  const ev = read('../views/EventsView.jsx');

  it('el encabezado de marca va pegado a la barra del buscador', () => {
    expect(ev).toContain('padding: "calc(env(safe-area-inset-top, 0px) + 10px) 20px 4px"');
    expect(ev).toContain('marginBottom: 4');
    expect(ev).toContain('padding: "8px 20px 12px"');
  });
});

describe('Eventos compactos C: lo que NO cambia', () => {
  const ev = read('../views/EventsView.jsx');

  it('la regla de sin-fecha de la #572 sigue intacta', () => {
    expect(ev).toContain('showEventCardDatePill');
    expect(ev).toContain('groupEventsByMonth(renderedEvents, { today: todayLocal })');
  });

  it('el botón de filtros, la búsqueda y la lista no se tocan', () => {
    expect(ev).toContain('aria-label={t("eventos_filtros", "Filtros de eventos")}');
    expect(ev).toContain('setSearchQuery(e.target.value)');
    expect(ev).toContain('monthGroups.map');
    expect(ev).toContain('eventos_ver_mas_eventos');
  });

  it('la marca va antes que el buscador, las píldoras y la lista, todo en flujo normal', () => {
    const brand = ev.indexOf('planes_subtitulo');
    const search = ev.indexOf('Buscar evento o lugar');
    const chips = ev.indexOf('availableCategoryChips.map');
    const listing = ev.indexOf('EVENT LISTING');
    expect(brand).toBeGreaterThan(-1);
    expect(search).toBeGreaterThan(brand);
    expect(chips).toBeGreaterThan(search);
    expect(chips).toBeLessThan(listing);
  });
});
