import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { eventCalendarDay, isListedEvent, isPastEvent, eventLastDay, upcomingEvents, formatEventCardDate, showEventCardDatePill, formatWheelDayPill, nextOccurrenceDate, eventCoversDay, isEventToday, eventOverlapsRange, matchesDateFilter, matchesEventSearch, monthLabel, groupEventsByMonth } from '../lib/eventListing.js';
describe('event listings', () => {
  const today = '2026-10-18';
  it('removes expired events with database times that contain seconds', () => {
    expect(isListedEvent({active:true,date:'2026-10-11',time:'18:30:00'}, today)).toBe(false);
  });
  it('keeps events through their last calendar day', () => {
    expect(isListedEvent({active:true,date:'2026-10-01',end_date:today,time:'09:00:00'}, today)).toBe(true);
    expect(isListedEvent({active:true,date:'2026-10-01',end_date:'2026-10-17'}, today)).toBe(false);
  });
  it('excludes unapproved events and allows undated announcements', () => {
    expect(isListedEvent({active:true,status:'pending'}, today)).toBe(false);
    expect(isListedEvent({active:false}, today)).toBe(false);
    expect(isListedEvent({active:true}, today)).toBe(true);
  });
  it('excludes private events even when approved and active', () => {
    expect(isListedEvent({active:true,status:'approved',visibility:'private',date:'2026-12-20'}, today)).toBe(false);
    expect(isListedEvent({active:true,status:'approved',visibility:'public',date:'2026-12-20'}, today)).toBe(true);
  });
  it('uses the city day when a visitor is in another timezone', () => {
    expect(eventCalendarDay(Date.parse('2026-10-19T01:00:00Z'), 'America/Mazatlan')).toBe(today);
  });
  it('labels ranges that cross months accurately', () => {
    const label = formatEventCardDate({date:'2026-10-20',end_date:'2026-11-26'});
    expect(label).toContain('oct'); expect(label).toContain('nov');
  });
  it('gives undated and today events clear labels', () => {
    expect(formatEventCardDate({})).toBe('Fecha por confirmar');
    expect(formatEventCardDate({date:today},{today})).toBe('Hoy');
  });
  it('detects past events by their last day', () => {
    expect(eventLastDay({date:'2026-10-01',end_date:'2026-10-03'})).toBe('2026-10-03');
    expect(eventLastDay({date:'2026-10-01'})).toBe('2026-10-01');
    expect(isPastEvent({date:'2026-10-17'}, today)).toBe(true);
    expect(isPastEvent({date:'2026-10-01',end_date:today}, today)).toBe(false);
    expect(isPastEvent({date:today}, today)).toBe(false);
    expect(isPastEvent({date:'2026-10-19'}, today)).toBe(false);
    expect(isPastEvent({}, today)).toBe(false);
  });
  it('picks upcoming events in the same city, excluding the past one', () => {
    const past = {id:1,active:true,date:'2026-10-10',city_slug:'tepic'};
    const all = [
      past,
      {id:2,active:true,date:'2026-10-19',city_slug:'tepic',title:'A'},
      {id:3,active:true,date:'2026-10-18',city_slug:'tepic',title:'B'},
      {id:4,active:true,date:'2026-10-20',city_slug:'guadalajara',title:'C'},
      {id:5,active:true,date:'2026-10-15',city_slug:'tepic',title:'D'},
      {id:6,active:true,date:'2026-10-21',city_slug:'all',title:'E'},
    ];
    expect(upcomingEvents(all, past, today).map(e => e.id)).toEqual([3, 2, 6]);
  });
});

describe('filtros de la página de Eventos', () => {
  // Domingo 8 de noviembre de 2026: el fin de semana en curso es vie 6 – dom 8.
  const today = '2026-11-08';
  it('cubre un día dentro de un evento de varios días', () => {
    expect(eventCoversDay({ date: '2026-11-08' }, today)).toBe(true);
    expect(eventCoversDay({ date: '2026-11-09' }, today)).toBe(false);
    expect(eventCoversDay({ date: '2026-11-07', end_date: '2026-11-10' }, today)).toBe(true);
    expect(eventCoversDay({ date: '2026-11-01', end_date: '2026-11-07' }, today)).toBe(false);
    expect(eventCoversDay({}, today)).toBe(true);
  });
  it('dice si el evento es hoy, incluido dentro de un rango de fechas (píldora «Hoy» de la rueda)', () => {
    // De un día, hoy.
    expect(isEventToday({ date: '2026-11-08' }, today)).toBe(true);
    // De un día, otro día.
    expect(isEventToday({ date: '2026-11-09' }, today)).toBe(false);
    expect(isEventToday({ date: '2026-11-07' }, today)).toBe(false);
    // De varios días con hoy dentro (Morat 20–21 nov): «Hoy» el 20 y el 21.
    expect(isEventToday({ date: '2026-11-07', end_date: '2026-11-10' }, today)).toBe(true);
    expect(isEventToday({ date: '2026-11-08', end_date: '2026-11-08' }, today)).toBe(true);
    // De varios días sin hoy dentro.
    expect(isEventToday({ date: '2026-11-01', end_date: '2026-11-07' }, today)).toBe(false);
    expect(isEventToday({ date: '2026-11-09', end_date: '2026-11-12' }, today)).toBe(false);
    // Sin fecha o sin «hoy»: nunca «Hoy» (a diferencia de eventCoversDay,
    // que no excluye a los sin fecha).
    expect(isEventToday({}, today)).toBe(false);
    expect(isEventToday({ date: '2026-11-08' }, '')).toBe(false);
    expect(isEventToday({ date: '2026-11-08' }, null)).toBe(false);
  });
  it('detecta si un rango se cruza con otro', () => {
    expect(eventOverlapsRange({ date: '2026-11-05', end_date: '2026-11-07' }, '2026-11-06', '2026-11-08')).toBe(true);
    expect(eventOverlapsRange({ date: '2026-11-09', end_date: '2026-11-12' }, '2026-11-06', '2026-11-08')).toBe(false);
    expect(eventOverlapsRange({ date: '2026-11-08' }, '2026-11-06', '2026-11-08')).toBe(true);
  });
  it('filtra por hoy y mañana', () => {
    expect(matchesDateFilter({ date: '2026-11-08' }, 'hoy', today)).toBe(true);
    expect(matchesDateFilter({ date: '2026-11-09' }, 'hoy', today)).toBe(false);
    expect(matchesDateFilter({ date: '2026-11-07', end_date: '2026-11-10' }, 'hoy', today)).toBe(true);
    expect(matchesDateFilter({ date: '2026-11-09' }, 'manana', today)).toBe(true);
    expect(matchesDateFilter({ date: '2026-11-08' }, 'manana', today)).toBe(false);
    expect(matchesDateFilter({ date: '2026-11-10' }, 'todos', today)).toBe(true);
  });
  it('filtra por el fin de semana en curso (vie–dom)', () => {
    expect(matchesDateFilter({ date: '2026-11-06' }, 'finde', today)).toBe(true);
    expect(matchesDateFilter({ date: '2026-11-08' }, 'finde', today)).toBe(true);
    expect(matchesDateFilter({ date: '2026-11-09' }, 'finde', today)).toBe(false);
    expect(matchesDateFilter({ date: '2026-11-05', end_date: '2026-11-07' }, 'finde', today)).toBe(true);
    // Un lunes toma el fin de semana que viene, no el pasado.
    expect(matchesDateFilter({ date: '2026-11-13' }, 'finde', '2026-11-09')).toBe(true);
    expect(matchesDateFilter({ date: '2026-11-08' }, 'finde', '2026-11-09')).toBe(false);
  });
  it('filtra por el mes en curso', () => {
    expect(matchesDateFilter({ date: '2026-11-30' }, 'mes', today)).toBe(true);
    expect(matchesDateFilter({ date: '2026-12-01' }, 'mes', today)).toBe(false);
    expect(matchesDateFilter({ date: '2026-10-30', end_date: '2026-11-02' }, 'mes', today)).toBe(true);
    expect(matchesDateFilter({ date: '2026-10-01', end_date: '2026-10-31' }, 'mes', today)).toBe(false);
  });
  it('busca por nombre, lugar y categoría sin importar mayúsculas', () => {
    const ev = { title: 'Calaverandia 2026', venue_name: 'Parque Ávila Camacho', event_category: 'Festival' };
    expect(matchesEventSearch(ev, 'calaverandia')).toBe(true);
    expect(matchesEventSearch(ev, 'avila camacho')).toBe(true);
    expect(matchesEventSearch(ev, 'festival calaverandia')).toBe(true);
    expect(matchesEventSearch(ev, 'concierto')).toBe(false);
    expect(matchesEventSearch(ev, '')).toBe(true);
  });
  it('busca también en el título y la descripción en inglés (fase 2 i18n)', () => {
    const ev = { title: 'Noche de Museos', title_en: 'Museum Night', description_en: 'A night walk through the museums of the city', venue_name: 'Centro', event_category: 'Cultura' };
    expect(matchesEventSearch(ev, 'museum night')).toBe(true);
    expect(matchesEventSearch(ev, 'night walk')).toBe(true);
    expect(matchesEventSearch(ev, 'museos')).toBe(true);
    expect(matchesEventSearch(ev, 'concert')).toBe(false);
  });
  it('agrupa por mes con etiqueta en español y los sin fecha al final', () => {
    expect(monthLabel('2026-11')).toBe('Noviembre 2026');
    expect(monthLabel('2027-01')).toBe('Enero 2027');
    expect(monthLabel('sin-fecha')).toBe('Sin fecha');
    const groups = groupEventsByMonth([
      { id: 1, date: '2026-12-05' },
      { id: 2, date: '2026-11-08' },
      { id: 3, date: '2026-11-20' },
      { id: 4 },
    ]);
    // Los grupos salen en orden cronológico aunque la entrada no lo esté.
    expect(groups.map(g => g.key)).toEqual(['2026-11', '2026-12', 'sin-fecha']);
    expect(groups.map(g => g.label)).toEqual(['Noviembre 2026', 'Diciembre 2026', 'Sin fecha']);
    expect(groups[0].events.map(e => e.id)).toEqual([2, 3]);
  });
  // R18/R19 (UX 26 nov 2026).
  it('busca también en la descripción en español', () => {
    const ev = { title: 'Noche de Museos', description: 'Recorrido guiado con música en vivo por el centro histórico', venue_name: 'Centro', event_category: 'Cultura' };
    expect(matchesEventSearch(ev, 'música en vivo')).toBe(true);
    expect(matchesEventSearch(ev, 'recorrido guiado')).toBe(true);
    expect(matchesEventSearch(ev, 'teatro')).toBe(false);
  });
  it('muestra la próxima ocurrencia de un recurrente, no el rango del serial', () => {
    // Martes de Glamour: 17 nov 2026 – 12 ene 2027, solo martes.
    const ev = { date: '2026-11-17', end_date: '2027-01-12', is_recurring: true };
    expect(nextOccurrenceDate(ev, '2026-11-26')).toBe('2026-12-01');
    expect(nextOccurrenceDate(ev, '2026-12-01')).toBe('2026-12-01');
    expect(nextOccurrenceDate(ev, '2027-01-13')).toBeNull();
    expect(nextOccurrenceDate({ ...ev, is_recurring: false }, '2026-11-26')).toBeNull();
    expect(formatEventCardDate(ev, { today: '2026-11-26', tomorrow: '2026-11-27' })).toContain('dic');
    expect(formatEventCardDate(ev, { today: '2026-12-01', tomorrow: '2026-12-02' })).toBe('Hoy');
    // Sin `today` cae al rango de siempre; un no recurrente no cambia.
    expect(formatEventCardDate(ev)).toContain('nov');
    expect(formatEventCardDate({ date: '2026-10-20', end_date: '2026-11-26' })).toContain('oct');
  });
});

describe('píldora de fecha de la rueda (formatWheelDayPill, 27 nov 2026)', () => {
  // Sábado 24 oct 2026 (verificado con `date -d`: 27 oct 2026 es martes).
  const today = '2026-10-24';
  it('dice «Hoy» y «Mañana» para hoy y mañana', () => {
    expect(formatWheelDayPill({ date: '2026-10-24' }, { today })).toBe('Hoy');
    expect(formatWheelDayPill({ date: '2026-10-25' }, { today })).toBe('Mañana');
    expect(formatWheelDayPill({ date: '2026-10-24' }, { today, lang: 'en' })).toBe('Today');
    expect(formatWheelDayPill({ date: '2026-10-25' }, { today, lang: 'en' })).toBe('Tomorrow');
  });
  it('dice día de la semana + número, sin mes, para fechas posteriores', () => {
    expect(formatWheelDayPill({ date: '2026-10-27' }, { today })).toBe('Martes 27');
    expect(formatWheelDayPill({ date: '2026-10-27' }, { today, lang: 'en' })).toBe('Tuesday 27');
    expect(formatWheelDayPill({ date: '2026-10-31' }, { today })).toBe('Sábado 31');
  });
  it('en varios días manda la cobertura: hoy o mañana dentro del rango', () => {
    expect(formatWheelDayPill({ date: '2026-10-23', end_date: '2026-10-27' }, { today })).toBe('Hoy');
    expect(formatWheelDayPill({ date: '2026-10-25', end_date: '2026-10-28' }, { today })).toBe('Mañana');
    // Fuera del rango de hoy/mañana: día de la semana del inicio.
    expect(formatWheelDayPill({ date: '2026-10-27', end_date: '2026-10-30' }, { today })).toBe('Martes 27');
  });
  it('en un recurrente semanal muestra la próxima ocurrencia', () => {
    // Martes de Glamour: 17 nov 2026 – 12 ene 2027, solo martes.
    const ev = { date: '2026-11-17', end_date: '2027-01-12', is_recurring: true };
    expect(formatWheelDayPill(ev, { today: '2026-11-21' })).toBe('Martes 24'); // sábado → próximo martes
    expect(formatWheelDayPill(ev, { today: '2026-11-24' })).toBe('Hoy'); // martes, su día
    expect(formatWheelDayPill(ev, { today: '2026-11-23' })).toBe('Mañana'); // lunes → mañana es martes
    expect(formatWheelDayPill(ev, { today: '2027-01-19' })).toBeNull(); // serial terminado
  });
  it('sin fecha no hay píldora', () => {
    expect(formatWheelDayPill({}, { today })).toBeNull();
    expect(formatWheelDayPill({ title: 'Sin fecha' }, { today })).toBeNull();
  });
});

describe('píldora de fecha de la lista de Eventos (3 dic 2026, Jonathan)', () => {
  // Hoy: jueves 3 dic 2026 (verificado con `date -d`).
  const today = '2026-12-03';
  // (a) Recurrente semanal: sin píldora de fecha (queda solo «Cada semana»).
  it('un recurrente semanal no lleva píldora de fecha', () => {
    expect(showEventCardDatePill({ date: '2026-11-20', end_date: '2027-01-15', is_recurring: true }, today)).toBe(false);
    expect(showEventCardDatePill({ date: '2026-12-03', is_recurring: true }, today)).toBe(false);
  });
  // (b) Varias fechas con inicio en un mes pasado: sin píldora.
  it('un evento de varias fechas que empezó en un mes pasado no lleva píldora', () => {
    // Serial Internacional de Novilladas: 8 nov – 13 dic 2026, visto en diciembre.
    expect(showEventCardDatePill({ date: '2026-11-08', end_date: '2026-12-13' }, today)).toBe(false);
    expect(showEventCardDatePill({ date: '2026-10-20', end_date: '2026-12-26' }, today)).toBe(false);
  });
  // (c) Varias fechas dentro del mes actual: conserva el rango.
  it('un evento de varias fechas dentro del mes actual conserva la píldora', () => {
    expect(showEventCardDatePill({ date: '2026-12-04', end_date: '2026-12-06' }, today)).toBe(true);
    expect(showEventCardDatePill({ date: '2026-12-03', end_date: '2026-12-05' }, today)).toBe(true);
    // Y uno que empieza en un mes futuro, también.
    expect(showEventCardDatePill({ date: '2027-01-10', end_date: '2027-01-12' }, today)).toBe(true);
  });
  // (e) Un evento normal de un solo día sigue igual.
  it('un evento de un solo día conserva la píldora', () => {
    expect(showEventCardDatePill({ date: '2026-12-13' }, today)).toBe(true);
    expect(showEventCardDatePill({ date: '2026-11-08' }, today)).toBe(true);
    expect(showEventCardDatePill({}, today)).toBe(true);
  });
  // (d) Agrupación por mes vigente con today=2026-12-03.
  it('agrupa Novilladas y un semanal bajo Diciembre 2026 con today', () => {
    const groups = groupEventsByMonth([
      { id: 1, title: 'Serial Internacional de Novilladas', date: '2026-11-08', end_date: '2026-12-13' },
      { id: 2, title: 'Andador de Jala en Tepic', date: '2026-11-20', end_date: '2027-01-15', is_recurring: true },
      { id: 3, title: 'Croquetón 2026', date: '2026-12-13' },
      { id: 4, title: 'Evento viejo de noviembre', date: '2026-11-20' },
      { id: 5 },
    ], { today });
    expect(groups.map(g => g.key)).toEqual(['2026-11', '2026-12', 'sin-fecha']);
    expect(groups.map(g => g.label)).toEqual(['Noviembre 2026', 'Diciembre 2026', 'Sin fecha']);
    expect(groups[1].events.map(e => e.id)).toEqual([1, 2, 3]);
    expect(groups[0].events.map(e => e.id)).toEqual([4]);
    // Sin `today` el comportamiento es el de siempre: por mes de inicio.
    const legacy = groupEventsByMonth([
      { id: 1, date: '2026-11-08', end_date: '2026-12-13' },
      { id: 2, date: '2026-11-20', end_date: '2027-01-15', is_recurring: true },
      { id: 3, date: '2026-12-13' },
    ]);
    expect(legacy.map(g => g.key)).toEqual(['2026-11', '2026-12']);
    expect(legacy[0].events.map(e => e.id)).toEqual([1, 2]);
  });
  // La tarjeta de EventsView: la píldora de fecha está condicionada y la
  // de «Cada semana» sigue para recurrentes; el aria-label sigue con fecha.
  it('la tarjeta condiciona la píldora de fecha y conserva «Cada semana»', () => {
    const src = readFileSync(new URL('../views/EventsView.jsx', import.meta.url), 'utf8');
    expect(src).toContain('showEventCardDatePill(ev, todayLocal) &&');
    expect(src).toContain("ev.is_recurring && ");
    expect(src).toContain("evento_cada_semana");
    expect(src).toContain('aria-label={`${localizedTitle(ev, lang) || \'Evento\'}. ${fmtCardDate(ev)}`}');
    expect(src).toContain('groupEventsByMonth(renderedEvents, { today: todayLocal })');
    expect(src).toContain('groupEventsByMonth(filteredEvents, { today: todayLocal })');
  });
});
