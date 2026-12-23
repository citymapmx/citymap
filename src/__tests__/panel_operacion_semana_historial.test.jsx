import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  canTransitionOrder, normalizeOrderRow, summarizeDayOrders, updateOrderStatus,
} from '../lib/menuOrders.js';
import {
  buildShiftSummaryText, countPendingOrders, summarizeShiftOrders,
} from '../lib/ownerShift.js';
import {
  buildWeekSummaryText, carriedDaysAgo, countDayOrdersByStatus,
  dayViewOrders, isShiftFromPreviousDay, orderTimerBucket, orderTimerInfo,
  searchOrderHistory, selectDayOrders, summarizeWeekOrders, weekStartDateKey,
} from '../lib/ownerOrdersOps.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const TZ = 'America/Mexico_City';
// Lunes 14 dic 2026, 15:00 hora de la ciudad (UTC-6).
const NOW = new Date('2026-12-14T21:00:00Z');

const order = (over) => ({
  id: over.id, status: 'nuevo', total: 100, order_type: 'pickup',
  payment_method: 'efectivo', customer_name: 'Ana', customer_phone: '3312345678',
  items: [], created_at: '2026-12-14T18:00:00Z', ...over,
});

describe('A1 · abrir en Activos y cola de cocina (KDS)', () => {
  const orders = [
    order({ id: 'nuevo-tarde', status: 'nuevo', created_at: '2026-12-14T20:00:00Z' }),
    order({ id: 'nuevo-temprano', status: 'nuevo', created_at: '2026-12-14T18:00:00Z' }),
    order({ id: 'prep', status: 'en_preparacion', created_at: '2026-12-14T17:00:00Z' }),
    order({ id: 'listo', status: 'listo', created_at: '2026-12-14T16:00:00Z' }),
    order({ id: 'entregado', status: 'entregado', created_at: '2026-12-14T19:00:00Z' }),
  ];

  it('Activos agrupa nuevo+preparando+listo en cola; cada paso filtra solo', () => {
    const rows = selectDayOrders(orders, { filter: 'activos', now: NOW, timeZone: TZ });
    expect(rows.map((o) => o.id)).toEqual([
      'listo', 'prep', 'nuevo-temprano', 'nuevo-tarde',
    ]);
    expect(selectDayOrders(orders, { filter: 'nuevo', now: NOW, timeZone: TZ })
      .map((o) => o.id)).toEqual(['nuevo-temprano', 'nuevo-tarde']);
    expect(selectDayOrders(orders, { filter: 'en_preparacion', now: NOW, timeZone: TZ })
      .map((o) => o.id)).toEqual(['prep']);
    expect(selectDayOrders(orders, { filter: 'listo', now: NOW, timeZone: TZ })
      .map((o) => o.id)).toEqual(['listo']);
  });

  it('Todos: activos primero en cola KDS y luego entregados recientes', () => {
    const rows = selectDayOrders(orders, { filter: 'todos', now: NOW, timeZone: TZ });
    expect(rows.map((o) => o.id)).toEqual([
      'listo', 'prep', 'nuevo-temprano', 'nuevo-tarde', 'entregado',
    ]);
  });

  it('el panel abre en Activos, filtros de cocina desplazables en orden', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain("useState('activos')");
    expect(panel).toContain("setTab('pedidos'); setFilter('activos')");
    expect(panel).toContain("overflowX: 'auto'");
    const idx = (txt) => panel.indexOf(txt);
    const activosIdx = idx("['activos',");
    const nuevoIdx = idx("['nuevo', statusLabel('nuevo'), counts.nuevo]");
    const prepIdx = idx("['en_preparacion', statusLabel('en_preparacion'), counts.en_preparacion]");
    const listoIdx = idx("['listo', statusLabel('listo'), counts.listo]");
    const entregadoIdx = idx("['entregado', statusLabel('entregado'), counts.entregado]");
    const canceladoIdx = idx("['cancelado', statusLabel('cancelado'), counts.cancelado]");
    const todosIdx = idx("['todos', t('pedidos_todos', 'Todos'), 0]");
    // Conteo solo si hay pedidos: sin ceros (21 dic 2026).
    expect(panel).toContain("{label}{count > 0 ? ` ${count}` : ''}");
    expect(activosIdx).toBeGreaterThan(-1);
    expect(nuevoIdx).toBeGreaterThan(activosIdx);
    expect(prepIdx).toBeGreaterThan(nuevoIdx);
    expect(listoIdx).toBeGreaterThan(prepIdx);
    expect(entregadoIdx).toBeGreaterThan(listoIdx);
    expect(canceladoIdx).toBeGreaterThan(entregadoIdx);
    expect(todosIdx).toBeGreaterThan(canceladoIdx);
  });
});

describe('A2 · día limpio con arrastre de pendientes', () => {
  const orders = [
    order({ id: 'hoy-entregado', status: 'entregado', created_at: '2026-12-14T18:00:00Z' }),
    order({ id: 'ayer-entregado', status: 'entregado', created_at: '2026-12-13T18:00:00Z' }),
    order({ id: 'ayer-cancelado', status: 'cancelado', created_at: '2026-12-13T19:00:00Z' }),
    order({ id: 'ayer-nuevo', status: 'nuevo', created_at: '2026-12-13T20:00:00Z' }),
    order({ id: 'ayer-prep', status: 'en_preparacion', created_at: '2026-12-13T17:00:00Z' }),
    order({ id: 'viejo-listo', status: 'listo', created_at: '2026-12-11T18:00:00Z' }),
  ];

  it('entregados/cancelados de ayer salen de la vista; pendientes se arrastran', () => {
    const ids = dayViewOrders(orders, { now: NOW, timeZone: TZ }).map((o) => o.id);
    expect(ids).toContain('hoy-entregado');
    expect(ids).toContain('ayer-nuevo');
    expect(ids).toContain('ayer-prep');
    expect(ids).toContain('viejo-listo');
    expect(ids).not.toContain('ayer-entregado');
    expect(ids).not.toContain('ayer-cancelado');
  });

  it('marca de arrastre: ayer = 1, más viejo = días, hoy/entregado = null', () => {
    const byId = Object.fromEntries(orders.map((o) => [o.id, o]));
    expect(carriedDaysAgo(byId['ayer-nuevo'], { now: NOW, timeZone: TZ })).toBe(1);
    expect(carriedDaysAgo(byId['viejo-listo'], { now: NOW, timeZone: TZ })).toBe(3);
    expect(carriedDaysAgo(byId['hoy-entregado'], { now: NOW, timeZone: TZ })).toBeNull();
    expect(carriedDaysAgo(byId['ayer-entregado'], { now: NOW, timeZone: TZ })).toBeNull();
  });

  it('conteos del día no incluyen lo cerrado de ayer; el resumen arranca en cero', () => {
    const counts = countDayOrdersByStatus(orders, { now: NOW, timeZone: TZ });
    // Cada arrastrado cuenta en su paso de cocina.
    expect(counts).toMatchObject({
      nuevo: 1, en_preparacion: 1, listo: 1, entregado: 1, cancelado: 0, total: 4,
    });
    // Al día siguiente, sin pedidos de ese día, el resumen es cero
    // aunque ayer hubiera ventas (nada se borra: va al historial).
    const manana = summarizeDayOrders(orders, {
      now: new Date('2026-12-15T21:00:00Z'), timeZone: TZ,
    });
    expect(manana).toMatchObject({ orders: 0, sales: 0, averageTicket: 0 });
  });

  it('turno abierto de un día anterior se detecta para avisar', () => {
    expect(isShiftFromPreviousDay(
      { status: 'open', startedAt: '2026-12-13T18:00:00Z' }, { now: NOW, timeZone: TZ },
    )).toBe(true);
    expect(isShiftFromPreviousDay(
      { status: 'open', startedAt: '2026-12-14T15:00:00Z' }, { now: NOW, timeZone: TZ },
    )).toBe(false);
    expect(isShiftFromPreviousDay(
      { status: 'closed', startedAt: '2026-12-13T18:00:00Z' }, { now: NOW, timeZone: TZ },
    )).toBe(false);
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain('pedidos_turno_ayer');
    expect(panel).toContain('pedidos_de_ayer');
  });
});

describe('A3 · cronómetro por pedido activo', () => {
  it('rangos de color: 0–10 normal, 10–20 ámbar, +20 rojo', () => {
    expect(orderTimerBucket(0)).toBe('normal');
    expect(orderTimerBucket(9)).toBe('normal');
    expect(orderTimerBucket(10)).toBe('ambar');
    expect(orderTimerBucket(19)).toBe('ambar');
    expect(orderTimerBucket(20)).toBe('rojo');
    expect(orderTimerBucket(90)).toBe('rojo');
  });

  it('nuevo con +5 min sin atender se marca; entregado no lleva cronómetro', () => {
    const nuevo = order({ id: 'n', status: 'nuevo', created_at: '2026-12-14T20:40:00Z' });
    expect(orderTimerInfo(nuevo, NOW)).toMatchObject({
      minutes: 20, bucket: 'rojo', unattended: true,
    });
    const prep = order({ id: 'p', status: 'en_preparacion', created_at: '2026-12-14T20:40:00Z' });
    // Preparando ya fue atendido: lleva cronómetro, sin marca de sin atender.
    expect(orderTimerInfo(prep, NOW)).toMatchObject({ minutes: 20, unattended: false });
    const entregado = order({ id: 'e', status: 'entregado', created_at: '2026-12-14T18:00:00Z' });
    expect(orderTimerInfo(entregado, NOW)).toBeNull();
  });

  it('el reloj del panel es ligero (30 s), no cada segundo', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain('setInterval(() => setNowTick(new Date()), 30000)');
    expect(panel).toContain('pedidos_sin_atender');
  });
});

describe('A4 · encabezado compacto', () => {
  it('una fila de hoy y turno compacto, sin las 3 tarjetas grandes', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain('buildTodayHeaderText');
    expect(panel).toContain('pedidos_sin_turno');
    expect(panel).not.toContain("gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 16");
    expect(panel).not.toContain('pedidos_turno_desc');
  });
});

describe('A5 · flujo completo de cocina (20 dic 2026, Jonathan opción A)', () => {
  it('Nuevo → Preparando → Listo → Entregado, cancelar en cada paso, sin saltos', () => {
    expect(canTransitionOrder('nuevo', 'en_preparacion')).toBe(true);
    expect(canTransitionOrder('en_preparacion', 'listo')).toBe(true);
    expect(canTransitionOrder('listo', 'entregado')).toBe(true);
    expect(canTransitionOrder('nuevo', 'listo')).toBe(false);
    expect(canTransitionOrder('nuevo', 'entregado')).toBe(false);
    expect(canTransitionOrder('en_preparacion', 'entregado')).toBe(false);
    ['nuevo', 'en_preparacion', 'listo'].forEach((st) => {
      expect(canTransitionOrder(st, 'cancelado')).toBe(true);
    });
    expect(canTransitionOrder('entregado', 'nuevo')).toBe(false);
    expect(canTransitionOrder('cancelado', 'entregado')).toBe(false);
  });

  it('preparing/ready de base se leen Preparando/Listo y se escriben igual, sin SQL', async () => {
    expect(normalizeOrderRow({ status: 'ready', notes: null }).status).toBe('listo');
    expect(normalizeOrderRow({ status: 'preparing', notes: null }).status).toBe('en_preparacion');
    expect(normalizeOrderRow({ status: 'confirmed', notes: null }).status).toBe('nuevo');
    const db = { patch: vi.fn(async (table, id, body) => [{ id, ...body }]) };
    const saved = await updateOrderStatus(
      db, { id: 'o1', status: 'nuevo' }, 'en_preparacion', NOW,
    );
    expect(saved.status).toBe('en_preparacion');
    expect(db.patch).toHaveBeenCalledWith('menu_orders', 'o1', {
      status: 'preparing', updated_at: NOW.toISOString(),
    });
    const saved2 = await updateOrderStatus(
      db, { id: 'o1', status: 'en_preparacion' }, 'listo', NOW,
    );
    expect(saved2.status).toBe('listo');
    expect(db.patch).toHaveBeenLastCalledWith('menu_orders', 'o1', {
      status: 'ready', updated_at: NOW.toISOString(),
    });
  });

  it('pendientes al cerrar y corte cuentan cada paso; texto con Preparando/Listos', () => {
    const orders = [
      order({ id: 'a', status: 'listo' }),
      order({ id: 'b', status: 'nuevo' }),
      order({ id: 'd', status: 'en_preparacion' }),
      order({ id: 'c', status: 'entregado' }),
    ];
    expect(countPendingOrders(orders)).toBe(3);
    const corte = summarizeShiftOrders(orders, { shift: null, now: NOW, timeZone: TZ });
    expect(corte.byStatus).toMatchObject({
      nuevo: 1, en_preparacion: 1, listo: 1, entregado: 1,
    });
    expect(corte.pendingOrders).toBe(3);
    const text = buildShiftSummaryText(corte, { labels: {} });
    expect(text).toContain('Nuevos: 1');
    expect(text).toContain('Preparando: 1');
    expect(text).toContain('Listos: 1');
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain("statusLabel('en_preparacion')");
    expect(panel).toContain("statusLabel('listo')");
    expect(panel).toContain('counts.nuevo');
  });

  it('tarjeta: una píldora, botón siguiente paso, cobrar aparte, cancelar en tres puntos', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain('NEXT_ORDER_STATUS');
    expect(panel).toContain('pedidos_aceptar_preparar');
    expect(panel).toContain('pedidos_marcar_listo');
    expect(panel).toContain('pedidos_marcar_entregado');
    expect(panel).toContain('more_horizontal');
    expect(panel).toContain('pedidos_cancelar_pedido');
    expect(panel).toContain("t('pedidos_cobrar', 'Cobrar')");
    // Pago/tiempo ya no son píldoras: van como texto en la tarjeta.
    expect(panel).not.toContain("t('pedidos_pendiente_pago', 'Pendiente')");
  });

  it('imprimir automático vive en icono + hojita, no en la pantalla principal', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain('name="printer"');
    expect(panel).toContain('printSettingsOpen');
    expect(panel).toContain('pedidos_imprimir_auto_nota');
    // El bloque grande ya no está dentro de la tarjeta de turno:
    // el interruptor solo aparece en la hojita (un role=switch de
    // impresión) y la preferencia sigue en toggleAutoPrint.
    expect(panel.match(/aria-label=\{t\('pedidos_imprimir_auto'/g)).toHaveLength(3);
    expect(panel).toContain('toggleAutoPrint');
  });

  it('el cliente ve Preparando/Listo en Mis pedidos', () => {
    const mine = read('../components/MyOrdersPanel.jsx');
    expect(mine).toContain('visibleOrderStatus');
    expect(mine).toContain("listo: 'Listo'");
    expect(mine).toContain("en_preparacion: 'Preparando'");
  });
});

describe('B6/B8 · registro semanal, top productos y horas pico', () => {
  const orders = [
    // Semana anterior (lun 7 – dom 13 dic)
    order({
      id: 'prev1', status: 'entregado', total: 100, created_at: '2026-12-07T18:00:00Z',
      items: [{ name: 'Taco al pastor', quantity: 2, line_total: 100 }],
    }),
    order({
      id: 'prev2', status: 'entregado', total: 100, order_type: 'delivery',
      payment_method: 'transferencia', created_at: '2026-12-09T18:00:00Z',
      items: [{ name: 'Agua fresca', quantity: 1, line_total: 100 }],
    }),
    // Esta semana (lun 14 – dom 20 dic)
    order({
      id: 'w1', status: 'entregado', total: 300, created_at: '2026-12-14T18:00:00Z',
      items: [
        { name: 'Taco al pastor', quantity: 3, line_total: 240 },
        { name: 'Agua fresca', quantity: 1, line_total: 60 },
      ],
    }),
    order({
      id: 'w2', status: 'listo', total: 100, payment_method: 'tarjeta',
      created_at: '2026-12-14T19:00:00Z',
      items: [{ name: 'Taco al pastor', quantity: 1, line_total: 100 }],
    }),
    order({
      id: 'w3', status: 'entregado', total: 200, order_type: 'delivery',
      payment_method: 'transferencia', created_at: '2026-12-16T18:00:00Z',
      items: [{ name: 'Agua fresca', quantity: 2, line_total: 200 }],
    }),
    order({
      id: 'w4', status: 'entregado', total: 200, order_type: 'delivery',
      created_at: '2026-12-18T01:00:00Z', // jue 17, 7:00 p.m. local
      items: [{ name: 'Taco al pastor', quantity: 2, line_total: 200 }],
    }),
    order({
      id: 'w5', status: 'cancelado', total: 999, created_at: '2026-12-19T18:00:00Z',
      items: [{ name: 'Taco al pastor', quantity: 9, line_total: 999 }],
    }),
  ];
  const SUNDAY = new Date('2026-12-20T20:00:00Z');

  it('semana lunes a domingo en hora de la ciudad', () => {
    expect(weekStartDateKey(NOW, { timeZone: TZ })).toBe('2026-12-14');
    expect(weekStartDateKey(SUNDAY, { timeZone: TZ })).toBe('2026-12-14');
    const week = summarizeWeekOrders(orders, { now: SUNDAY, timeZone: TZ });
    expect(week.startKey).toBe('2026-12-14');
    expect(week.endKey).toBe('2026-12-20');
    expect(week.days).toHaveLength(7);
    expect(week.days[0]).toMatchObject({ dateKey: '2026-12-14', orders: 2, sales: 400, averageTicket: 200 });
    expect(week.days[2]).toMatchObject({ dateKey: '2026-12-16', orders: 1, sales: 200 });
  });

  it('totales sin cancelados, mejor día y desgloses', () => {
    const week = summarizeWeekOrders(orders, { now: SUNDAY, timeZone: TZ });
    expect(week).toMatchObject({
      orders: 4, sales: 800, averageTicket: 200,
      cancelledOrders: 1, cancelledSales: 999,
    });
    expect(week.bestDay.dateKey).toBe('2026-12-14');
    expect(week.byType.pickup).toEqual({ orders: 2, sales: 400 });
    expect(week.byType.delivery).toEqual({ orders: 2, sales: 400 });
    expect(week.byPayment.efectivo).toEqual({ orders: 2, sales: 500 });
    expect(week.byPayment.tarjeta).toEqual({ orders: 1, sales: 100 });
    expect(week.byStatus).toMatchObject({ nuevo: 0, listo: 1, entregado: 3, cancelado: 1 });
  });

  it('top productos y horas pico de pedidos reales (cancelado fuera)', () => {
    const week = summarizeWeekOrders(orders, { now: SUNDAY, timeZone: TZ });
    expect(week.topProducts[0]).toMatchObject({ name: 'Taco al pastor', quantity: 6, sales: 540 });
    expect(week.topProducts[1]).toMatchObject({ name: 'Agua fresca', quantity: 3, sales: 260 });
    expect(week.peakHours[0]).toMatchObject({ hour: 12, orders: 2 });
    expect(week.peakHours.map((h) => h.hour)).toContain(19);
  });

  it('comparación contra la semana anterior y navegación de semanas', () => {
    const week = summarizeWeekOrders(orders, { now: SUNDAY, timeZone: TZ });
    expect(week.previous).toEqual({ orders: 2, sales: 200 });
    expect(week.comparison).toEqual({
      salesDiff: 600, salesPct: 300, ordersDiff: 2, ordersPct: 100,
    });
    const prevWeek = summarizeWeekOrders(orders, { now: SUNDAY, timeZone: TZ, weekOffset: -1 });
    expect(prevWeek.startKey).toBe('2026-12-07');
    expect(prevWeek).toMatchObject({ orders: 2, sales: 200 });
    // Semana anterior en cero: % null, no se inventa porcentaje.
    const first = summarizeWeekOrders(orders, { now: SUNDAY, timeZone: TZ, weekOffset: -2 });
    expect(first.comparison.salesPct).toBeNull();
  });

  it('texto compartible de la semana con top, horas pico y comparación', () => {
    const week = summarizeWeekOrders(orders, { now: SUNDAY, timeZone: TZ });
    const text = buildWeekSummaryText(week, {
      bizName: 'Barbarella', currency: 'MXN',
      dayLabel: (k) => k, hourLabel: (h) => `${h}:00`,
      labels: { title: 'Registro de la semana' },
    });
    expect(text).toContain('Registro de la semana · Barbarella');
    expect(text).toContain('Ventas: $800 MXN');
    expect(text).toContain('6× Taco al pastor');
    expect(text).toContain('12:00: 2 pedidos');
    expect(text).toContain('Cancelados: 1 · $999 MXN');
  });

  it('la vista Semana vive en Corte con compartir/copiar/imagen', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain("setCortePeriod('semana')");
    expect(panel).toContain('pedidos_semana_top');
    expect(panel).toContain('pedidos_semana_horas_pico');
    expect(panel).toContain('setWeekOffset');
    expect(panel).toContain('activeCorteText');
  });
});

describe('B7 · historial buscable', () => {
  const orders = [
    order({
      id: 'h1', folio: 12, status: 'entregado', customer_name: 'Daniel García',
      customer_phone: '523112047441', created_at: '2026-12-13T18:00:00Z',
    }),
    order({
      id: 'h2', folio: 13, status: 'cancelado', customer_name: 'Ana',
      customer_phone: '3311112222', created_at: '2026-12-14T18:00:00Z',
    }),
    order({
      id: 'h3', folio: 5, status: 'entregado', customer_name: 'Luis',
      customer_phone: '3333334444', created_at: '2026-12-01T18:00:00Z',
    }),
  ];

  it('busca por folio con o sin #, cliente sin acentos y teléfono', () => {
    const byFolio = searchOrderHistory(orders, { query: '#12', now: NOW, timeZone: TZ });
    expect(byFolio.map((o) => o.id)).toEqual(['h1']);
    expect(searchOrderHistory(orders, { query: '12', now: NOW, timeZone: TZ })
      .map((o) => o.id)).toEqual(['h1']);
    expect(searchOrderHistory(orders, { query: 'garcia', now: NOW, timeZone: TZ })
      .map((o) => o.id)).toEqual(['h1']);
    expect(searchOrderHistory(orders, { query: '311204', now: NOW, timeZone: TZ })
      .map((o) => o.id)).toEqual(['h1']);
  });

  it('filtro por fecha Hoy/Semana/Todo, del más nuevo al más viejo', () => {
    expect(searchOrderHistory(orders, { range: 'hoy', now: NOW, timeZone: TZ })
      .map((o) => o.id)).toEqual(['h2']);
    // Semana lun 14–dom 20: el de ayer (dom 13) queda fuera.
    expect(searchOrderHistory(orders, { range: 'semana', now: NOW, timeZone: TZ })
      .map((o) => o.id)).toEqual(['h2']);
    expect(searchOrderHistory(orders, { range: 'todo', now: NOW, timeZone: TZ })
      .map((o) => o.id)).toEqual(['h2', 'h1', 'h3']);
  });

  it('incluye entregados/cancelados de días anteriores y dice el límite', () => {
    const all = searchOrderHistory(orders, { now: NOW, timeZone: TZ });
    expect(all.map((o) => o.status)).toContain('entregado');
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain("setTab('historial')");
    expect(panel).toContain('pedidos_historial_buscar');
    expect(panel).toContain('OWNER_ORDERS_HISTORY_LIMIT');
    expect(panel).toContain('pedidos_historial_limite');
    // Desde el historial se abre el mismo detalle (ticket/borrar).
    expect(panel).toContain('historyResults.map(renderOrder)');
  });
});

describe('textos ES/EN de la tanda A+B', () => {
  it('claves nuevas en ambos idiomas', () => {
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    [
      'pedidos_estado_nuevo', 'pedidos_estado_entregado', 'pedidos_estado_cancelado',
      'pedidos_marcar_entregado', 'pedidos_de_ayer', 'pedidos_sin_atender',
      'pedidos_turno_ayer', 'pedidos_historial', 'pedidos_historial_buscar',
      'pedidos_historial_limite', 'pedidos_corte_semana', 'pedidos_semana_titulo',
      'pedidos_semana_mejor_dia', 'pedidos_semana_top', 'pedidos_semana_horas_pico',
      'pedidos_semana_vs',
    ].forEach((key) => {
      expect(es).toContain(`"${key}"`);
      expect(en).toContain(`"${key}"`);
    });
    // Flujo de cocina (20 dic 2026): claves de pasos y acciones.
    ['pedidos_estado_en_preparacion', 'pedidos_estado_listo',
      'pedidos_activos', 'pedidos_aceptar_preparar', 'pedidos_marcar_listo',
      'pedidos_opciones', 'pedidos_cancelar_pedido', 'pedidos_de_hace_dias',
    ].forEach((key) => {
      expect(es).toContain(`"${key}"`);
      expect(en).toContain(`"${key}"`);
    });
  });
});
