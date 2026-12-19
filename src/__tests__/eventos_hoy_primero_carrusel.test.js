import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { isMultiDayEvent, partitionEventsTodayMultiDay } from '../lib/eventListing.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const TODAY = '2026-12-18'; // viernes

const ev = (id, date, end_date = null, extra = {}) => ({ id, title: id, date, end_date, ...extra });

describe('Hoy primero + carrusel de varios días (opción A, 18 dic 2026)', () => {
  it('isMultiDayEvent: rango real sí, recurrente semanal no', () => {
    expect(isMultiDayEvent(ev('navidalia', '2026-12-04', '2026-12-30'))).toBe(true);
    expect(isMultiDayEvent(ev('hoy', '2026-12-18'))).toBe(false);
    expect(isMultiDayEvent(ev('mismo-dia', '2026-12-18', '2026-12-18'))).toBe(false);
    expect(isMultiDayEvent(ev('glamour', '2026-11-17', '2027-01-12', { is_recurring: true }))).toBe(false);
    expect(isMultiDayEvent(ev('sin-fecha', null))).toBe(false);
  });

  it('particiona sin duplicar: varios días que cubren hoy van solo al carrusel', () => {
    const list = [
      ev('navidalia', '2026-12-04', '2026-12-30'),
      ev('cascanueces', '2026-12-11', '2026-12-20'),
      ev('cotorrisa-hoy', '2026-12-18'),
      ev('cacao', '2026-12-18', '2026-12-20'),
      ev('bukis', '2026-12-18', '2026-12-19'),
      ev('manana', '2026-12-19'),
      ev('sin-fecha', null),
    ];
    const { today, multiDay, rest } = partitionEventsTodayMultiDay(list, TODAY);
    expect(today.map(e => e.id)).toEqual(['cotorrisa-hoy']);
    // En curso primero por fecha de término: bukis 19, cascanueces/cacao 20, navidalia 30.
    expect(multiDay.map(e => e.id)).toEqual(['bukis', 'cascanueces', 'cacao', 'navidalia']);
    expect(rest.map(e => e.id)).toEqual(['manana', 'sin-fecha']);
    const all = [...today, ...multiDay, ...rest].map(e => e.id);
    expect(new Set(all).size).toBe(list.length);
  });

  it('recurrente «Cada semana»: en su día va a Hoy, en otro día al resto, nunca al carrusel', () => {
    // 2026-12-15 es martes; 2026-12-18 es viernes.
    const glamour = ev('glamour', '2026-12-15', '2027-01-12', { is_recurring: true });
    const viernes = partitionEventsTodayMultiDay([glamour], '2026-12-18');
    expect(viernes.today).toEqual([]);
    expect(viernes.multiDay).toEqual([]);
    expect(viernes.rest.map(e => e.id)).toEqual(['glamour']);
    const martes = partitionEventsTodayMultiDay([glamour], '2026-12-22');
    expect(martes.today.map(e => e.id)).toEqual(['glamour']);
    expect(martes.multiDay).toEqual([]);
  });

  it('varios días futuros van tras los que están en curso, por inicio', () => {
    const { multiDay } = partitionEventsTodayMultiDay([
      ev('feria-futura', '2026-12-25', '2026-12-28'),
      ev('en-curso', '2026-12-10', '2026-12-31'),
      ev('otra-futura', '2026-12-20', '2026-12-21'),
    ], TODAY);
    expect(multiDay.map(e => e.id)).toEqual(['en-curso', 'otra-futura', 'feria-futura']);
  });

  it('sin eventos hoy o sin varios días no rompe: listas vacías', () => {
    expect(partitionEventsTodayMultiDay([], TODAY)).toEqual({ today: [], multiDay: [], rest: [] });
    const soloHoy = partitionEventsTodayMultiDay([ev('a', TODAY)], TODAY);
    expect(soloHoy.multiDay).toEqual([]);
    expect(soloHoy.rest).toEqual([]);
  });

  it('EventsView: secciones Hoy y Varios días solo en vista por defecto, carrusel con snap', () => {
    const src = read('../views/EventsView.jsx');
    expect(src).toContain('partitionEventsTodayMultiDay(filteredEvents, todayLocal)');
    expect(src).toContain('const isDefaultLayout = searchQuery.trim() === "" && dateFilter === "todos" && eventCategoryFilter === "Todos" && priceFilter === "todos" && sortBy === "fecha"');
    expect(src).toContain('data-testid="eventos-varios-dias-carrusel"');
    expect(src).toContain('scrollSnapType: "x mandatory"');
    expect(src).toContain('scrollSnapAlign: "start"');
    expect(src).toContain('t("eventos_varios_dias", "Varios días")');
    // Hoy va antes que el carrusel y el carrusel antes que los meses.
    expect(src.indexOf('todayEvents.map')).toBeLessThan(src.indexOf('multiDayEvents.map'));
    expect(src.indexOf('multiDayEvents.map')).toBeLessThan(src.indexOf('monthGroups.map'));
    // Misma tarjeta compartida en los tres sitios (corazón, píldoras, escudos).
    expect(src).toContain('const renderEventCard = (ev, index, cardStyle)');
    expect(src).toContain('SaveHeartButton');
    expect(src).toContain('SportsEventPoster');
    // La paginación corre sobre el resto, no sobre Hoy/carrusel.
    expect(src).toContain('restEvents.slice(0, visibleCount)');
    expect(src).toContain('{restEvents.length > visibleCount && (');
  });
});
