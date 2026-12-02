// «Tu mes en CityMap» (P2, 29 nov 2026, elegido por Jonathan): tarjeta-
// resumen del mes en curso en Mi Perfil, estilo Wrapped. SOLO datos
// reales del usuario; si un dato no existe o no se puede verificar, su
// bloque no se muestra — nunca se inventa una cifra.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  currentMonthRange,
  inMonthRange,
  eventInMonth,
  visitedBizIds,
  topFavoriteCategories,
  buildMonthSummary,
  buildMonthShareText,
} from '../lib/monthWrapped.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
// 29 nov 2026, el día que Jonathan eligió la función.
const NOW = new Date(2026, 10, 29, 12, 0, 0);
const RANGE = currentMonthRange(NOW);

describe('currentMonthRange: el mes en curso, en fecha local', () => {
  it('noviembre 2026: del 1 nov al 1 dic (límite exclusivo)', () => {
    expect(RANGE.start).toBe('2026-11-01');
    expect(RANGE.end).toBe('2026-12-01');
    expect(RANGE.label).toBe('noviembre de 2026');
    expect(RANGE.monthKey).toBe('2026-11');
  });

  it('diciembre cruza de año: del 1 dic al 1 ene 2027', () => {
    const dec = currentMonthRange(new Date(2026, 11, 5, 12, 0, 0));
    expect(dec.start).toBe('2026-12-01');
    expect(dec.end).toBe('2027-01-01');
    expect(dec.label).toBe('diciembre de 2026');
  });

  it('inMonthRange: el 1 entra, el 1 del mes siguiente ya no', () => {
    expect(inMonthRange('2026-11-01', RANGE)).toBe(true);
    expect(inMonthRange('2026-11-30', RANGE)).toBe(true);
    expect(inMonthRange('2026-12-01', RANGE)).toBe(false);
    expect(inMonthRange('2026-10-31', RANGE)).toBe(false);
    expect(inMonthRange('2026-11-15T22:47:00Z', RANGE)).toBe(true);
    expect(inMonthRange(null, RANGE)).toBe(false);
  });
});

describe('E-B (1 dic 2026): la atribución de mes es por fecha LOCAL (America/Mexico_City), no UTC', () => {
  const DEC = currentMonthRange(new Date(2026, 11, 5, 12, 0, 0));

  it('la ventana del mes empieza a las 00:00 locales, no a las 18:00 del día anterior', () => {
    expect(RANGE.startISO).toBe('2026-11-01T06:00:00.000Z');
    expect(RANGE.endISO).toBe('2026-12-01T06:00:00.000Z');
    expect(DEC.startISO).toBe('2026-12-01T06:00:00.000Z');
    expect(DEC.endISO).toBe('2027-01-01T06:00:00.000Z');
  });

  it('una reseña del 30 nov a las 22:47 local (1 dic 04:47 UTC) cae en noviembre, no en diciembre', () => {
    expect(inMonthRange('2026-12-01T04:47:00Z', RANGE)).toBe(true);
    expect(inMonthRange('2026-12-01T04:47:00Z', DEC)).toBe(false);
  });

  it('una reseña del 1 dic a las 02:00 local (08:00 UTC) cae en diciembre, no en noviembre', () => {
    expect(inMonthRange('2026-12-01T08:00:00Z', DEC)).toBe(true);
    expect(inMonthRange('2026-12-01T08:00:00Z', RANGE)).toBe(false);
  });

  it('buildMonthSummary cuenta esa reseña en noviembre y no en diciembre', () => {
    const reviews = [{ id: 'r', biz_id: 'g', created_at: '2026-12-01T04:47:00Z' }];
    const nov = buildMonthSummary({ reservations: [], reviews, savedEvents: [], favorites: [], businesses: [], now: NOW });
    expect(nov.reviewsCount).toBe(1);
    const dec = buildMonthSummary({ reservations: [], reviews, savedEvents: [], favorites: [], businesses: [], now: new Date(2026, 11, 5, 12, 0, 0) });
    expect(dec.reviewsCount).toBe(0);
  });
});

describe('eventInMonth: eventos guardados que caen en el mes', () => {
  it('la fecha dentro del mes cuenta; fuera, no; sin fecha no se puede ubicar', () => {
    expect(eventInMonth({ date: '2026-11-12' }, RANGE)).toBe(true);
    expect(eventInMonth({ date: '2026-12-05' }, RANGE)).toBe(false);
    expect(eventInMonth({ date: null }, RANGE)).toBe(false);
    expect(eventInMonth({}, RANGE)).toBe(false);
  });

  it('un evento de varios días que cubre parte del mes cuenta', () => {
    expect(eventInMonth({ date: '2026-10-28', end_date: '2026-11-02' }, RANGE)).toBe(true);
    expect(eventInMonth({ date: '2026-11-28', end_date: '2026-12-03' }, RANGE)).toBe(true);
    expect(eventInMonth({ date: '2026-10-01', end_date: '2026-10-20' }, RANGE)).toBe(false);
  });
});

describe('visitedBizIds: lugares visitados, solo con evidencia', () => {
  const reservations = [
    { biz_id: 'a', date: '2026-11-10', status: 'confirmed' },
    { biz_id: 'b', date: '2026-11-20', status: 'completed' },
    { biz_id: 'a', date: '2026-11-12', status: 'confirmed' },
    { biz_id: 'c', date: '2026-11-28', status: 'pending' },
    { biz_id: 'd', date: '2026-11-05', status: 'cancelled' },
    { biz_id: 'e', date: '2026-11-30', status: 'confirmed' },
    { biz_id: 'f', date: '2026-10-31', status: 'confirmed' },
  ];
  const reviews = [
    { biz_id: 'g', created_at: '2026-11-15T10:00:00Z' },
    { experience_id: 'x1', created_at: '2026-11-18T10:00:00Z' },
    { biz_id: 'h', created_at: '2026-10-30T10:00:00Z' },
    { biz_id: 'i' },
  ];

  it('confirmada/completada ya pasada + negocio reseñado en el mes; el resto no', () => {
    const ids = visitedBizIds({ reservations, reviews, range: RANGE, todayYMD: '2026-11-29' });
    expect(ids.sort()).toEqual(['a', 'b', 'g']);
  });

  it('una reservación de hoy sí cuenta (ya es el día de la visita)', () => {
    const ids = visitedBizIds({
      reservations: [{ biz_id: 'z', date: '2026-11-29', status: 'confirmed' }],
      reviews: [], range: RANGE, todayYMD: '2026-11-29',
    });
    expect(ids).toEqual(['z']);
  });
});

describe('topFavoriteCategories: las 3 más repetidas entre favoritos', () => {
  const businesses = [
    { id: 'b1', subcategory: 'Tacos' },
    { id: 'b2', subcategory: 'Tacos' },
    { id: 'b3', subcategory: 'Café' },
    { id: 'b4', category: 'Restaurantes' },
    { id: 'b5', subcategory: '' },
  ];

  it('subcategoría primero, categoría si no hay; sin categoría no entra', () => {
    expect(topFavoriteCategories(['b1', 'b2', 'b3', 'b4', 'b5', 'desconocido'], businesses)).toEqual([
      { name: 'Tacos', count: 2 },
      { name: 'Café', count: 1 },
      { name: 'Restaurantes', count: 1 },
    ]);
  });

  it('sin favoritos no hay categorías', () => {
    expect(topFavoriteCategories([], businesses)).toEqual([]);
  });
});

describe('buildMonthSummary: el resumen, solo con datos reales', () => {
  const input = {
    reservations: [
      { biz_id: 'a', date: '2026-11-10', status: 'confirmed' },
      { biz_id: 'b', date: '2026-11-20', status: 'completed' },
      { biz_id: 'c', date: '2026-11-28', status: 'pending' },
    ],
    reviews: [
      { id: 'r1', biz_id: 'g', created_at: '2026-11-15T10:00:00Z' },
      { id: 'r2', experience_id: 'x1', created_at: '2026-11-18T10:00:00Z' },
      { id: 'r3', biz_id: 'h', created_at: '2026-10-30T10:00:00Z' },
    ],
    savedEvents: [
      { id: 'e1', date: '2026-11-12' },
      { id: 'e2', date: '2026-12-05' },
      { id: 'e3', date: '2026-10-28', end_date: '2026-11-02' },
    ],
    favorites: ['b1', 'b2', 'b3'],
    businesses: [
      { id: 'b1', subcategory: 'Tacos' },
      { id: 'b2', subcategory: 'Tacos' },
      { id: 'b3', subcategory: 'Café' },
    ],
    now: NOW,
  };

  it('cuenta lugares (reservas + reseñas), eventos guardados del mes y reseñas del mes', () => {
    const s = buildMonthSummary(input);
    expect(s.monthLabel).toBe('noviembre de 2026');
    expect(s.visitedCount).toBe(3);
    expect(s.savedEventsCount).toBe(2);
    expect(s.reviewsCount).toBe(2);
    expect(s.topCategories).toEqual([
      { name: 'Tacos', count: 2 },
      { name: 'Café', count: 1 },
    ]);
    expect(s.hasData).toBe(true);
  });

  it('sin nada: todo en cero y hasData falso (nada que mostrar, nada inventado)', () => {
    const s = buildMonthSummary({ reservations: [], reviews: [], savedEvents: [], favorites: [], businesses: [], now: NOW });
    expect(s.visitedCount).toBe(0);
    expect(s.savedEventsCount).toBe(0);
    expect(s.reviewsCount).toBe(0);
    expect(s.topCategories).toEqual([]);
    expect(s.hasData).toBe(false);
  });

  it('una fuente no verificable (null) se marca como no disponible, sin tumbar el resto', () => {
    const s = buildMonthSummary({ ...input, reservations: null });
    expect(s.reservationsAvailable).toBe(false);
    expect(s.reviewsAvailable).toBe(true);
    // Los visitados quedan solo con las reseñas (1: el negocio 'g').
    expect(s.visitedCount).toBe(1);
  });
});

describe('buildMonthShareText: compartir con las cifras reales', () => {
  it('incluye mes y cada bloque con datos, en singular/plural correctos', () => {
    const text = buildMonthShareText({
      monthLabel: 'noviembre de 2026',
      visitedCount: 3,
      savedEventsCount: 2,
      reviewsCount: 2,
      topCategories: [{ name: 'Tacos', count: 2 }, { name: 'Café', count: 1 }],
      hasData: true,
    });
    expect(text).toContain('noviembre de 2026');
    expect(text).toContain('3 lugares visitados');
    expect(text).toContain('2 eventos guardados');
    expect(text).toContain('2 reseñas escritas');
    expect(text).toContain('Tacos');
  });

  it('singular: 1 lugar visitado, 1 evento guardado, 1 reseña escrita', () => {
    const text = buildMonthShareText({
      monthLabel: 'noviembre de 2026',
      visitedCount: 1,
      savedEventsCount: 1,
      reviewsCount: 1,
      topCategories: [],
      hasData: true,
    });
    expect(text).toContain('1 lugar visitado');
    expect(text).toContain('1 evento guardado');
    expect(text).toContain('1 reseña escrita');
  });

  it('sin datos no hay texto para compartir (el botón no se muestra)', () => {
    expect(buildMonthShareText({ monthLabel: 'noviembre de 2026', visitedCount: 0, savedEventsCount: 0, reviewsCount: 0, topCategories: [], hasData: false })).toBeNull();
  });
});

describe('MonthWrapped: el componente solo usa datos reales del usuario', () => {
  const src = read('../components/MonthWrapped.jsx');

  it('las consultas van filtradas por el usuario y por el mes en curso', () => {
    expect(src).toContain('sb.get("reservations"');
    expect(src).toContain('user_id=eq.');
    expect(src).toContain('sb.get("reviews"');
    expect(src).toContain('created_at=gte.');
    expect(src).toContain('created_at=lt.');
    expect(src).toContain('sb.get("events"');
  });

  it('E-B (1 dic 2026): la consulta de reseñas usa la ventana en instantes UTC locales (startISO/endISO)', () => {
    expect(src).toContain('created_at=gte.${range.startISO}');
    expect(src).toContain('created_at=lt.${range.endISO}');
  });

  it('si una consulta falla, ese dato queda como no verificable (null), no como cero inventado', () => {
    expect(src).toContain('setReservations(null)');
    expect(src).toContain('setReviews(null)');
    expect(src).toContain('setSavedEvents(null)');
  });

  it('sin datos y sin servidor verificado, la tarjeta no se muestra (no un vacío falso)', () => {
    expect(src).toContain('if (!summary.hasData && !serverOk) return null;');
  });

  it('cada bloque solo se muestra si su cifra real es mayor que cero', () => {
    expect(src).toContain('summary.visitedCount > 0 &&');
    expect(src).toContain('summary.savedEventsCount > 0 &&');
    expect(src).toContain('summary.reviewsCount > 0 &&');
    expect(src).toContain('summary.topCategories.length > 0 &&');
  });

  it('las cifras que se pintan salen del resumen, no de literales', () => {
    expect(src).toContain('stat("pin", summary.visitedCount,');
    expect(src).toContain('stat("calendar", summary.savedEventsCount,');
    expect(src).toContain('stat("star", summary.reviewsCount,');
    expect(src).toContain('{summary.monthLabel}');
  });

  it('compartir usa el texto real del resumen (navigator.share, con copiar como respaldo)', () => {
    expect(src).toContain('buildMonthShareText(summary)');
    expect(src).toContain('navigator.share');
    expect(src).toContain('navigator.clipboard');
  });
});

describe('AccountView monta Tu mes en CityMap', () => {
  const acc = read('../components/AccountView.jsx');

  it('importa el componente y lo monta después del carrusel de lealtad', () => {
    expect(acc).toContain("import MonthWrapped from './MonthWrapped.jsx';");
    const carousel = acc.indexOf('<ProfileLoyaltyCarousel');
    const wrapped = acc.indexOf('<MonthWrapped');
    const wallet = acc.indexOf('Mi Billetera');
    expect(carousel).toBeGreaterThan(-1);
    expect(wrapped).toBeGreaterThan(carousel);
    expect(wrapped).toBeLessThan(wallet);
  });

  it('le pasa los datos reales del usuario (favoritos, negocios, eventos, guardados)', () => {
    const tag = acc.slice(acc.indexOf('<MonthWrapped'), acc.indexOf('<MonthWrapped') + 300);
    expect(tag).toContain('favIds={favIds}');
    expect(tag).toContain('biz={biz}');
    expect(tag).toContain('events={events}');
    expect(tag).toContain('savedEventIds={savedEventIds}');
  });
});
