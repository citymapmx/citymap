import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { activityByBiz } from '../lib/businessAnalytics.js';

// Rediseño premium de la Actividad del admin (10 dic 2026):
// tarjetas negras, desglose por tipo, últimas 24 h y Menú solo con menú.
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

describe('AdminActivityTab: tarjetas negras sin cajas de colores', () => {
  const src = read('../components/admin/AdminActivityTab.jsx');

  it('la fila es caja negra con texto claro', () => {
    expect(src).toContain('CARD_BG = "#111111"');
    expect(src).toContain('CARD_TEXT = "#FFFFFF"');
    expect(src).toContain('CARD_SUB = "#A1A1AA"');
    expect(src).toContain('background: CARD_BG');
  });

  it('no queda categoría ni icono: la lista no trae esos datos', () => {
    expect(src).not.toContain('Sin categoría');
    expect(src).not.toContain('🏪');
    expect(src).not.toContain('img1');
  });

  it('no quedan fondos de color: ni en los chips ni en el badge de vistas', () => {
    expect(src).not.toContain('#FEF2F2');
    expect(src).not.toContain('#FFFBEB');
    expect(src).not.toContain('#ECFDF5');
  });

  it('el número de visitas sí cambia de color con los umbrales sin tocar', () => {
    expect(src).toContain('TRAFFIC_THRESHOLDS');
    expect(src).toContain('"#EF4444"');
    expect(src).toContain('"#F59E0B"');
    expect(src).toContain('"#10B981"');
    expect(src).toContain('trafficColor(b.views)');
  });

  it('muestra desglose por tipo, últimas 24 h y Menú solo con menú', () => {
    expect(src).toContain('activityByBiz');
    expect(src).toContain('Últimas 24 h:');
    expect(src).toContain('"Vistas"');
    expect(src).toContain('"WhatsApp"');
    expect(src).toContain('"Llamadas"');
    expect(src).toContain('"Mapa"');
    expect(src).toContain('"Web"');
    expect(src).toContain('"Menú"');
    // Menú: misma comprobación que la ficha (plan de pago + fila en
    // store_categories); sin menú no sale la línea, nunca «Menú: 0».
    expect(src).toContain('store_categories');
    expect(src).toContain('MENU_PLANS');
    expect(src).toContain('menu_order');
  });

  it('conserva filtros, resumen, eliminar sin tráfico y «Todo el tiempo» bajo demanda', () => {
    expect(src).toContain('load("analytics-all")');
    expect(src).toContain('load("businesses")');
    expect(src).toContain('Sin tráfico');
    expect(src).toContain('Bajo tráfico');
    expect(src).toContain('Activos');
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
