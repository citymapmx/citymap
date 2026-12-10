import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  EVENT_VIEWS_START_YMD,
  countEventViews,
  countEventViewsLast24h,
  eventViewsInPeriod,
} from '../lib/businessAnalytics.js';

// Visitas a eventos (10 dic 2026): se cuentan desde hoy, en el Resumen
// del admin junto a «Vistas a negocios», con las últimas 24 horas.
// Las fechas van sin zona horaria ("2026-12-10T10:00:00" = hora local)
// para que el test no dependa de la zona del equipo, igual que la
// gráfica, que agrupa por día local.
const NOW = new Date(2026, 11, 10, 14, 30); // jue 10 dic 2026, 14:30 local

const rows = [
  { event_type: 'view_event', created_at: '2026-12-09T15:00:00' }, // anterior al inicio: fuera (aunque cae en 24 h)
  { event_type: 'view_event', created_at: '2026-12-09T10:00:00' }, // anterior al inicio: fuera
  { event_type: 'view_event', created_at: '2026-12-04T10:00:00' }, // en 7 días pero anterior al inicio: fuera
  { event_type: 'view_event', created_at: '2026-11-20T10:00:00' }, // historial viejo: fuera
  { event_type: 'view_event', created_at: '2026-12-10T08:00:00' }, // hoy: dentro
  { event_type: 'view_event', created_at: '2026-12-10T13:00:00' }, // hoy: dentro
  { event_type: 'view_event', created_at: '2026-12-10T14:35:00' }, // hoy, 5 min en el futuro: dentro del periodo, fuera de 24 h
  { event_type: 'view', created_at: '2026-12-10T10:00:00' }, // vista a negocio: no es visita a evento
  { event_type: 'view_event', created_at: null }, // sin fecha: fuera
];

describe('Visitas a eventos: el conteo arranca el 10 dic 2026', () => {
  it('el inicio del conteo es el 10 dic 2026', () => {
    expect(EVENT_VIEWS_START_YMD).toBe('2026-12-10');
  });

  it('el historial anterior no se mezcla: solo cuentan las de hoy en adelante', () => {
    expect(countEventViews(rows, '7', NOW)).toBe(3);
    expect(countEventViews(rows, 'all', NOW)).toBe(3);
    expect(eventViewsInPeriod(rows, 'all', NOW).map((r) => r.created_at)).toEqual([
      '2026-12-10T08:00:00',
      '2026-12-10T13:00:00',
      '2026-12-10T14:35:00',
    ]);
  });

  it('en 7 días y en todo el tiempo el número es el mismo mientras no haya más historia', () => {
    expect(countEventViews(rows, '30', NOW)).toBe(3);
    expect(countEventViews(rows, '90', NOW)).toBe(3);
  });

  it('las últimas 24 horas son ventana móvil y respetan el inicio del conteo', () => {
    // Dentro: 08:00 y 13:00 de hoy. Fuera: la de ayer a las 15:00 cae en
    // la ventana pero es anterior al inicio; la de las 14:35 es futura.
    expect(countEventViewsLast24h(rows, NOW)).toBe(2);
  });

  it('al día siguiente la ventana de 24 horas ya deja fuera la mañana anterior', () => {
    const tomorrow = new Date(2026, 11, 11, 14, 30);
    expect(countEventViewsLast24h(rows, tomorrow)).toBe(1);
    expect(countEventViews(rows, '7', tomorrow)).toBe(3);
  });

  it('sin filas o sin fecha no hay nada que contar', () => {
    expect(countEventViews([], 'all', NOW)).toBe(0);
    expect(countEventViewsLast24h([], NOW)).toBe(0);
    expect(countEventViews([{ event_type: 'view_event', created_at: null }], 'all', NOW)).toBe(0);
  });
});

describe('El registro de la visita al abrir un evento', () => {
  const app = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
  const db = readFileSync(new URL('../services/dbService.js', import.meta.url), 'utf8');

  it('se registra al cambiar el evento abierto, venga de donde venga', () => {
    expect(app).toContain('trackEventView');
    expect(app).toContain('lastCountedEventIdRef');
    expect(app).toContain('useEffect(() => {');
    expect(app).toContain('selectedEvent, trackEventView');
  });

  it('se guarda el id del evento (event_id), el negocio si lo tiene y la ciudad', () => {
    expect(app).toContain('{ event_id: ev.id }');
    expect(app).toContain('ev.biz_id || null');
    expect(app).toContain('ev.city_slug || activeCity');
    expect(db).toContain('trackAnalyticsEvent = async (bizId, type, citySlug, extra = {})');
    expect(db).toContain('...extra');
  });

  it('el id del evento nunca se manda como id de negocio', () => {
    expect(app).not.toContain('if (ev.biz_id) trackEvent(ev.biz_id, "view_event")');
  });

  it('reponer el mismo evento abierto no cuenta dos veces, y reabrirlo sí', () => {
    expect(app).toContain('lastCountedEventIdRef.current === ev.id');
    expect(app).toContain('lastCountedEventIdRef.current = null');
  });
});

describe('La tarjeta «Vistas a eventos» del Resumen del admin', () => {
  const tab = readFileSync(new URL('../components/admin/AdminDashboardTab.jsx', import.meta.url), 'utf8');

  it('está junto a «Vistas a negocios» con su línea de últimas 24 horas', () => {
    expect(tab).toContain('Vistas a negocios');
    expect(tab).toContain('Vistas a eventos');
    expect(tab).toContain('Últimas 24 horas:');
    expect(tab).toContain('countEventViews(dashAn, dashAnalyticsPeriod)');
    expect(tab).toContain('countEventViewsLast24h(dashAn)');
    // La tarjeta de negocios no se toca: sigue con su mismo conteo.
    expect(tab).toContain('event_type === "view"');
  });

  it('usa el mismo selector de periodo del Resumen', () => {
    expect(tab).toContain('DASHBOARD_ANALYTICS_PERIODS');
    expect(tab).toContain('dashAnalyticsPeriod');
  });
});
