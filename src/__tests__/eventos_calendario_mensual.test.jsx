// Calendario mensual al inicio de Eventos (E1, 29 nov 2026, elegido por
// Jonathan): el mes en cuadrícula con un punto por día que tiene eventos
// — rojo si hay concierto, verde si hay evento gratis —; al tocar un día,
// abajo salen solo sus eventos (filtro de fecha personalizada que ya
// existe). Con flechas para pasar de mes. La lista y los filtros actuales
// no cambian: el calendario va arriba de la lista, no la reemplaza.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  calendarMonthWeeks,
  calendarDayMarks,
  isConcertEvent,
} from '../lib/eventListing.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const isFree = (ev) => ev.price_type === 'gratis';

describe('calendarMonthWeeks: la cuadrícula del mes, lunes primero', () => {
  it('noviembre 2026: 6 semanas; el 1 cae domingo (última columna)', () => {
    const weeks = calendarMonthWeeks(2026, 11);
    expect(weeks).toHaveLength(6);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0]).toEqual([null, null, null, null, null, null, '2026-11-01']);
    expect(weeks[5][0]).toBe('2026-11-30');
    expect(weeks[5].slice(1)).toEqual([null, null, null, null, null, null]);
  });

  it('febrero 2027 (28 días, el 1 es lunes): 4 semanas exactas, sin huecos', () => {
    const weeks = calendarMonthWeeks(2027, 2);
    expect(weeks).toHaveLength(4);
    expect(weeks[0][0]).toBe('2027-02-01');
    expect(weeks[3][6]).toBe('2027-02-28');
    expect(weeks.flat().some((d) => d === null)).toBe(false);
  });
});

describe('calendarDayMarks: puntos rojo (concierto) y verde (gratis)', () => {
  it('un concierto de pago marca rojo; un gratis marca verde; el mismo día con los dos marca los dos', () => {
    const events = [
      { date: '2026-12-05', event_category: 'Concierto', price_type: 'paid' },
      { date: '2026-12-05', price_type: 'gratis' },
    ];
    const marks = calendarDayMarks(events, 2026, 12, isFree);
    expect(marks.get(5)).toEqual({ concert: true, free: true, count: 2 });
    expect(marks.size).toBe(1);
  });

  it('un evento de varios días marca todos sus días', () => {
    const events = [{ date: '2026-12-10', end_date: '2026-12-12', price_type: 'paid' }];
    const marks = calendarDayMarks(events, 2026, 12, isFree);
    expect([...marks.keys()].sort((a, b) => a - b)).toEqual([10, 11, 12]);
  });

  it('un recurrente semanal solo marca su día de la semana (martes de diciembre 2026)', () => {
    const events = [{ date: '2026-12-01', end_date: '2026-12-29', is_recurring: true, price_type: 'paid' }];
    const marks = calendarDayMarks(events, 2026, 12, isFree);
    expect([...marks.keys()].sort((a, b) => a - b)).toEqual([1, 8, 15, 22, 29]);
  });

  it('los eventos sin fecha válida no marcan ningún día: no rompen el calendario', () => {
    const events = [
      { price_type: 'gratis' },
      { date: '2026-13-40', price_type: 'paid' },
      { date: 'no-una-fecha', event_category: 'Concierto' },
      { date: '2027-01-05', price_type: 'gratis' },
    ];
    expect(calendarDayMarks(events, 2026, 12, isFree).size).toBe(0);
  });
});

describe('isConcertEvent', () => {
  it('concierto por categoría o por título; cultura no es concierto', () => {
    expect(isConcertEvent({ event_category: 'Concierto' })).toBe(true);
    expect(isConcertEvent({ title: 'Concierto de gala' })).toBe(true);
    expect(isConcertEvent({ event_category: 'Música en vivo' })).toBe(true);
    expect(isConcertEvent({ event_category: 'Cultura' })).toBe(false);
    expect(isConcertEvent({})).toBe(false);
  });
});

describe('EventMonthCalendar: el componente', () => {
  const cal = read('../components/events/EventMonthCalendar.jsx');

  it('usa la cuadrícula y las marcas de eventListing.js (no reinventa las fechas)', () => {
    expect(cal).toContain('calendarMonthWeeks');
    expect(cal).toContain('calendarDayMarks');
  });

  it('el punto de concierto es rojo y el de gratis es verde', () => {
    expect(cal).toContain('#EF4444');
    expect(cal).toContain('#22C55E');
  });

  it('tiene flechas para pasar de mes, con etiquetas accesibles', () => {
    expect(cal).toContain('eventos_calendario_mes_anterior');
    expect(cal).toContain('eventos_calendario_mes_siguiente');
    expect(cal).toContain('shiftMonth(v, -1)');
    expect(cal).toContain('shiftMonth(v, 1)');
  });

  it('los días pasados no se pueden tocar', () => {
    expect(cal).toContain('dayStr < today');
    expect(cal).toContain('disabled={disabled}');
  });

  it('los días sin eventos no se pueden tocar (sin punto no hay nada que ver)', () => {
    expect(cal).toContain('const disabled = isPast || !mark;');
  });

  it('el día seleccionado se resalta y se puede quitar el filtro', () => {
    expect(cal).toContain('aria-pressed={isSelected}');
    expect(cal).toContain('eventos_calendario_quitar');
  });

  it('la fecha sin validar no rompe nada: el día sin eventos no marca', () => {
    expect(cal).toContain('marks.get(day)');
  });
});

describe('EventsView: el calendario al inicio de la sección', () => {
  const ev = read('../views/EventsView.jsx');

  it('importa el componente del calendario', () => {
    expect(ev).toContain('import EventMonthCalendar from "../components/events/EventMonthCalendar.jsx";');
  });

  it('el calendario se pinta al inicio del listado, arriba de las tarjetas', () => {
    const listing = ev.indexOf('EVENT LISTING');
    const cal = ev.indexOf('<EventMonthCalendar');
    const groups = ev.indexOf('monthGroups.map');
    expect(listing).toBeGreaterThan(-1);
    expect(cal).toBeGreaterThan(listing);
    expect(cal).toBeLessThan(groups);
  });

  it('solo se muestra cuando la ciudad tiene eventos', () => {
    const cal = ev.indexOf('<EventMonthCalendar');
    const guard = ev.lastIndexOf('visibleEvents.length > 0', cal);
    expect(guard).toBeGreaterThan(-1);
  });

  it('el día seleccionado se deriva del filtro de fecha personalizada (una sola fuente de verdad)', () => {
    expect(ev).toContain('selectedDate={dateFilter === "custom" ? customDate : null}');
  });

  it('tocar un día filtra a ese día; tocarlo otra vez quita el filtro', () => {
    expect(ev).toContain('const handleCalendarDay = (day) => {');
    expect(ev).toContain('setDateFilter("custom");');
    expect(ev).toContain('setCustomDate(day);');
    expect(ev).toContain('if (dateFilter === "custom" && customDate === day) {');
    expect(ev).toContain('onSelectDay={handleCalendarDay}');
  });

  it('la lista y los filtros actuales no se tocan: el calendario no reemplaza nada', () => {
    expect(ev).toContain('monthGroups.map');
    expect(ev).toContain('eventos_ver_mas_eventos');
  });
});
