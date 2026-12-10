import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { activityByBiz } from '../lib/businessAnalytics.js';

// Reversión de la Actividad del admin (10 dic 2026): filas blancas y
// compactas de nuevo, en la fila solo queda el conteo de visitas; el
// desglose y las últimas 24 h viven en la tarjeta de detalle del negocio,
// que se abre al presionar la fila. El helper activityByBiz no cambia.
const NOW = new Date(2026, 11, 10, 14, 30); // jue 10 dic 2026, 14:30 local
const BIZ = '11111111-1111-1111-1111-111111111111';
const OTHER = '22222222-2222-2222-2222-222222222222';

const rows = [
  { biz_id: BIZ, event_type: 'view', created_at: '2026-12-10T10:00:00' },
  { biz_id: BIZ, event_type: 'view', created_at: '2026-12-09T15:00:00' },
  { biz_id: BIZ, event_type: 'whatsapp', created_at: '2026-12-09T14:00:00' },
  { biz_id: BIZ, event_type: 'phone', created_at: '2026-12-08T10:00:00' },
  { biz_id: BIZ, event_type: 'maps', created_at: '2026-12-05T10:00:00' },
  { biz_id: BIZ, event_type: 'website', created_at: '2026-11-20T10:00:00' },
  { biz_id: BIZ, event_type: 'menu_order', created_at: '2026-12-10T09:00:00' },
  { biz_id: BIZ, event_type: 'view_event', created_at: '2026-12-10T10:00:00' },
  { biz_id: BIZ, event_type: 'view', created_at: null },
  { biz_id: null, event_type: 'view', created_at: '2026-12-10T10:00:00' },
  { biz_id: OTHER, event_type: 'view', created_at: '2026-12-10T10:00:00' },
  { biz_id: OTHER, event_type: 'whatsapp', created_at: '2026-12-09T10:00:00' },
];

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('activityByBiz: total, desglose y últimas 24 h por negocio', () => {
  it('en todo el tiempo suma los 6 tipos y deja fuera view_event y lo sin negocio', () => {
    const out = activityByBiz(rows, null, NOW);
    expect(out[BIZ].total).toBe(8); // 7 con fecha + 1 sin fecha
    expect(out[BIZ].breakdown).toEqual({
      view: 3, phone: 1, whatsapp: 1, menu_order: 1, maps: 1, website: 1,
    });
    expect(out[OTHER].total).toBe(2);
    expect(out[OTHER].breakdown).toEqual({
      view: 1, phone: 0, whatsapp: 1, menu_order: 0, maps: 0, website: 0,
    });
  });

  it('el corte del periodo deja fuera lo anterior (y lo sin fecha)', () => {
    const out = activityByBiz(rows, '2026-12-01T00:00:00.000Z', NOW);
    expect(out[BIZ].total).toBe(6);
    expect(out[BIZ].breakdown).toEqual({
      view: 2, phone: 1, whatsapp: 1, menu_order: 1, maps: 1, website: 0,
    });
  });

  it('las últimas 24 h son ventana móvil: dentro lo de hoy y ayer tarde, fuera lo de ayer antes y lo sin fecha', () => {
    const out = activityByBiz(rows, null, NOW);
    // 10 dic 10:00, 9 dic 15:00 y 10 dic 09:00 (menu_order); el whatsapp
    // del 9 dic 14:00 queda 30 min fuera de la ventana.
    expect(out[BIZ].last24h).toBe(3);
    expect(out[OTHER].last24h).toBe(1);
  });
});

describe('AdminActivityTab: filas blancas compactas, solo el conteo', () => {
  const src = read('../components/admin/AdminActivityTab.jsx');

  it('la fila es blanca y compacta, no negra', () => {
    expect(src).not.toContain('CARD_BG');
    expect(src).not.toContain('#111111');
    expect(src).not.toContain('#262626');
    expect(src).not.toContain('#A1A1AA');
    expect(src).toContain('background: LT.bg');
    expect(src).toContain('padding: "12px 14px"');
    expect(src).toContain('borderRadius: 12');
  });

  it('no queda categoría ni icono: la lista no trae esos datos', () => {
    expect(src).not.toContain('Sin categoría');
    expect(src).not.toContain('🏪');
    expect(src).not.toContain('img1');
  });

  it('en la fila no hay desglose ni últimas 24 h: eso vive en el detalle', () => {
    expect(src).not.toContain('Últimas 24 h:');
    expect(src).not.toContain('Sin actividad en este periodo');
    expect(src).not.toContain('BREAKDOWN_LABELS');
    expect(src).not.toContain('"Vistas"');
    expect(src).not.toContain('"WhatsApp"');
    expect(src).not.toContain('"Llamadas"');
    expect(src).not.toContain('"Mapa"');
    expect(src).not.toContain('"Web"');
    expect(src).not.toContain('"Menú"');
    expect(src).not.toContain('menu_order');
    expect(src).not.toContain('store_categories');
    expect(src).not.toContain('MENU_PLANS');
    // El conteo total sí se sigue calculando con el helper.
    expect(src).toContain('activityByBiz');
  });

  it('no quedan fondos de color: ni en los chips ni en el botón de eliminar', () => {
    expect(src).not.toContain('#FEF2F2');
    expect(src).not.toContain('#FFFBEB');
    expect(src).not.toContain('#ECFDF5');
    expect(src).not.toContain('#FECACA');
  });

  it('el número de visitas sí cambia de color con los umbrales sin tocar', () => {
    expect(src).toContain('TRAFFIC_THRESHOLDS');
    expect(src).toContain('"#EF4444"');
    expect(src).toContain('"#F59E0B"');
    expect(src).toContain('"#10B981"');
    expect(src).toContain('trafficColor(b.views)');
  });

  it('al presionar la fila se abre la tarjeta de detalle del negocio', () => {
    expect(src).toContain('onOpenAnalytics');
    expect(src).toContain('role="button"');
    expect(src).toContain('onClick={() => onOpenAnalytics?.(b.id)}');
    // Eliminar no abre el detalle.
    expect(src).toContain('e.stopPropagation()');
  });

  it('conserva filtros, resumen, eliminar sin tráfico y «Todo el tiempo» bajo demanda', () => {
    expect(src).toContain('load("analytics-all")');
    expect(src).toContain('load("businesses")');
    expect(src).toContain('Sin tráfico');
    expect(src).toContain('Bajo tráfico');
    expect(src).toContain('Activos');
  });
});

describe('AdminPanel: el detalle del negocio tiene Últimas 24 horas y vuelve a la pestaña de origen', () => {
  const src = read('../components/AdminPanel.jsx');

  it('la tarjeta de detalle agrega la métrica Últimas 24 horas', () => {
    expect(src).toContain('activityByBiz');
    expect(src).toContain('aLast24h');
    expect(src).toContain('label="Últimas 24 horas"');
    expect(src).toContain('icon="clock"');
  });

  it('la fila de Actividad abre el detalle y la X vuelve a Actividad', () => {
    expect(src).toContain('onOpenAnalytics={(id) => { openAnalytics(id, "activity"); setTab("analytics"); }}');
    expect(src).toContain('analyticsBackTab');
    expect(src).toContain('setTab(analyticsBackTab)');
  });

  it('el detalle de Negocios sigue volviendo a Negocios', () => {
    expect(src).toContain('setAnalyticsTarget={openAnalytics}');
  });
});

describe('AdminBizTab: sin los 3 botones que Jonathan no usa', () => {
  const src = read('../components/admin/AdminBizTab.jsx');

  it('no existen Completar Place IDs, Actualizar reseñas de Google ni Nuevo', () => {
    expect(src).not.toContain('Completar Place IDs');
    expect(src).not.toContain('Actualizar reseñas de Google');
    expect(src).not.toContain('completarPlaceIds');
    expect(src).not.toContain('actualizarResenasGoogle');
    expect(src).not.toContain('Nuevo</button>');
    expect(src).not.toContain('_new: true');
  });

  it('el formulario de Menú del día sigue con su botón de guardar', () => {
    expect(src).toContain('DailySpecialForm');
    expect(src).toContain('Listado de negocios');
    expect(read('../components/admin/DailySpecialForm.jsx')).toContain('Guardar especial de hoy');
  });
});
