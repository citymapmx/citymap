import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  buildOrderMetaNote, normalizeOrderRow, summarizeOrderCollection,
  updateOrderPayment,
} from '../lib/menuOrders.js';
import { buildTodayHeaderText } from '../lib/ownerOrdersOps.js';
import {
  buildShiftSummaryText, summarizeShiftOrders,
} from '../lib/ownerShift.js';
import {
  buildWeekSummaryText, summarizeWeekOrders,
} from '../lib/ownerOrdersOps.js';
import {
  markOrderPrinted, ordersToAutoPrint, readAutoPrintState, writeAutoPrintState,
} from '../lib/ownerAutoPrint.js';
import { findNewOrders } from '../lib/newOrderAlert.js';
import { cashChange, parseCashInput, quickCashAmounts } from '../lib/ownerCash.js';
import { buildOrderTicketText } from '../lib/orderTicket.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const TZ = 'America/Mexico_City';
const NOW = new Date('2026-12-14T21:00:00Z');

const order = (over) => ({
  id: over.id, status: 'nuevo', total: 100, order_type: 'pickup',
  payment_method: 'efectivo', customer_name: 'Ana', customer_phone: '3312345678',
  items: [], created_at: '2026-12-14T18:00:00Z', notes: null, ...over,
});

describe('encabezado de hoy en una línea', () => {
  it('0 pedidos: sin ticket promedio', () => {
    expect(buildTodayHeaderText({ orders: 0, sales: 0, averageTicket: 0 }))
      .toBe('Hoy $0 MXN · 0 pedidos');
  });

  it('1 pedido: no repite el mismo número como ticket', () => {
    const text = buildTodayHeaderText({ orders: 1, sales: 530, averageTicket: 530 });
    expect(text).toBe('Hoy $530 MXN · 1 pedido');
    expect(text).not.toContain('ticket');
  });

  it('2 o más: ticket promedio sin repetir la moneda, miles con coma', () => {
    expect(buildTodayHeaderText({ orders: 2, sales: 1465, averageTicket: 732.5 }))
      .toBe('Hoy $1,465 MXN · 2 pedidos · ticket $732.50');
    expect(buildTodayHeaderText(
      { orders: 3, sales: 60, averageTicket: 20 },
      {
        currency: 'USD',
        labels: { today: 'Today', order: 'order', orders: 'orders', ticket: 'ticket' },
      },
    )).toBe('Today $60 USD · 3 orders · ticket $20');
  });

  it('el panel lo pinta en la línea resumen turno+hoy (21 dic 2026, A limpio)', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain('buildTodayHeaderText(summary');
    expect(panel).toContain("order: t('pedidos_pedido_de_hoy', 'pedido de hoy')");
    expect(panel).toContain("orders: t('pedidos_pedidos_de_hoy', 'pedidos de hoy')");
    expect(panel).toContain('carriedActiveCount');
    expect(panel).not.toContain('pedidos_resumen_hoy');
  });
});

describe('impresión automática', () => {
  const fresh = [order({ id: 'n1' }), order({ id: 'n2' })];

  it('apagado por defecto y apagado no imprime', () => {
    const storage = { getItem: () => null, setItem: vi.fn() };
    expect(readAutoPrintState(storage, 'biz1')).toEqual({ enabled: false, printedIds: [] });
    expect(ordersToAutoPrint(fresh, { enabled: false })).toEqual([]);
  });

  it('prendido imprime solo el nuevo, una vez; no reimprime ni encola doble', () => {
    expect(ordersToAutoPrint(fresh, { enabled: true }).map((o) => o.id))
      .toEqual(['n1', 'n2']);
    const printed = markOrderPrinted([], 'n1');
    expect(ordersToAutoPrint(fresh, { enabled: true, printedIds: printed })
      .map((o) => o.id)).toEqual(['n2']);
    expect(ordersToAutoPrint(fresh, { enabled: true, queuedIds: ['n1', 'n2'] }))
      .toEqual([]);
    // Cancelado/borrado que «entre» no se imprime solo.
    expect(ordersToAutoPrint(
      [order({ id: 'c1', status: 'cancelado' }), order({ id: 'd1', deleted: true })],
      { enabled: true },
    )).toEqual([]);
  });

  it('no imprime viejos al abrir el panel ni al prender el interruptor', () => {
    // Primera lectura (panel recién abierto): findNewOrders no trae
    // «nuevos», así que no hay nada que imprimir aunque esté prendido.
    const alAbrir = findNewOrders(null, fresh);
    expect(alAbrir).toEqual([]);
    expect(ordersToAutoPrint(alAbrir, { enabled: true })).toEqual([]);
    // Prender el interruptor no dispara nada por sí solo: solo se
    // encola desde la detección de pedidos que entren después.
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    const toggle = panel.slice(panel.indexOf('const toggleAutoPrint'));
    expect(toggle.slice(0, toggle.indexOf('};'))).not.toContain('enqueuePrint');
  });

  it('interruptor e impresos se guardan por negocio en el dispositivo', () => {
    const data = {};
    const storage = {
      getItem: (k) => data[k] ?? null,
      setItem: (k, v) => { data[k] = v; },
    };
    writeAutoPrintState(storage, 'biz1', { enabled: true, printedIds: ['n1'] });
    expect(readAutoPrintState(storage, 'biz1'))
      .toEqual({ enabled: true, printedIds: ['n1'] });
    expect(readAutoPrintState(storage, 'biz2'))
      .toEqual({ enabled: false, printedIds: [] });
    // Dato corrupto degrada a apagado.
    data[Object.keys(data)[0]] = '{roto';
    expect(readAutoPrintState(storage, 'biz1').enabled).toBe(false);
  });

  it('el panel encola uno por uno con el mecanismo de ticket existente', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain('pedidos_imprimir_auto');
    expect(panel).toContain('role="switch"');
    expect(panel).toContain('enqueuePrint(order, { auto: true })');
    expect(panel).toContain('printQueueRef');
    expect(panel).toContain('afterprint');
    expect(panel).toContain('TICKET_PRINT_BODY_CLASS');
    expect(panel).toContain('window.print()');
  });
});

describe('caja simple: cambio y montos rápidos', () => {
  it('cambio correcto, pago exacto y monto menor bloqueado', () => {
    expect(cashChange(530, 1000)).toMatchObject({ valid: true, change: 470 });
    expect(cashChange(530, 530)).toMatchObject({ valid: true, change: 0 });
    expect(cashChange(530, 500)).toMatchObject({ valid: false, missing: 30 });
    expect(cashChange(530, '')).toMatchObject({ valid: false, change: null });
    expect(cashChange(99.5, 100)).toMatchObject({ valid: true, change: 0.5 });
  });

  it('montos rápidos según total y moneda', () => {
    expect(quickCashAmounts(80, 'MXN')).toEqual([100, 200, 500, 1000]);
    expect(quickCashAmounts(530, 'MXN')).toEqual([1000]);
    expect(quickCashAmounts(1200, 'MXN')).toEqual([]);
    expect(quickCashAmounts(12, 'USD')).toEqual([20, 50, 100]);
    expect(parseCashInput('$1,000')).toBe(1000);
    expect(parseCashInput('abc')).toBeNull();
  });
});

describe('caja simple: marcar y desmarcar pagado (marcador en notes)', () => {
  const baseRow = {
    id: 'o1', status: 'new', order_type: 'pickup', total: 530,
    customer_name: 'Ana', customer_phone: '3312345678', items: [],
    created_at: '2026-12-14T18:00:00Z',
    notes: '[citymap pago=transferencia tipo=pickup moneda=MXN token=t1 cliente=u1]\nSin cebolla',
  };

  it('el marcador guarda pagado/cobro/recibido sin pisar lo demás y no se muestra', async () => {
    const normalized = normalizeOrderRow(baseRow);
    expect(normalized.paid).toBe(false);
    const db = {
      patch: vi.fn(async (table, id, body) => [{ ...baseRow, ...body }]),
    };
    const saved = await updateOrderPayment(db, normalized, {
      paid: true, method: 'efectivo', cashReceived: 1000,
    }, NOW);
    expect(db.patch).toHaveBeenCalledWith('menu_orders', 'o1', {
      notes: '[citymap pago=transferencia tipo=pickup moneda=MXN token=t1 cliente=u1 pagado=1 cobro=efectivo recibido=1000]\nSin cebolla',
      updated_at: NOW.toISOString(),
    });
    expect(saved).toMatchObject({
      paid: true, paid_method: 'efectivo', cash_received: 1000,
      payment_method: 'transferencia', notes: 'Sin cebolla',
    });
  });

  it('desmarcar quita el cobro y deja el pago elegido intacto', async () => {
    const paidRow = {
      ...baseRow,
      notes: '[citymap pago=transferencia tipo=pickup moneda=MXN token=t1 cliente=u1 pagado=1 cobro=efectivo recibido=1000]\nSin cebolla',
    };
    const db = {
      patch: vi.fn(async (table, id, body) => [{ ...paidRow, ...body }]),
    };
    const saved = await updateOrderPayment(
      db, normalizeOrderRow(paidRow), { paid: false }, NOW,
    );
    expect(db.patch.mock.calls[0][2].notes)
      .toBe('[citymap pago=transferencia tipo=pickup moneda=MXN token=t1 cliente=u1]\nSin cebolla');
    expect(saved).toMatchObject({
      paid: false, paid_method: null, cash_received: null,
      payment_method: 'transferencia',
    });
  });

  it('efectivo menor que el total se rechaza sin tocar la base', async () => {
    const db = { patch: vi.fn() };
    await expect(updateOrderPayment(db, normalizeOrderRow(baseRow), {
      paid: true, method: 'efectivo', cashReceived: 500,
    })).rejects.toThrow();
    expect(db.patch).not.toHaveBeenCalled();
  });

  it('buildOrderMetaNote sin pagado no inventa cobro', () => {
    expect(buildOrderMetaNote({ paymentMethod: 'efectivo' }))
      .toBe('[citymap pago=efectivo]');
    expect(normalizeOrderRow({
      ...baseRow, notes: '[citymap pago=efectivo pagado=1 cobro=tarjeta]',
    })).toMatchObject({ paid: true, paid_method: 'tarjeta', cash_received: null });
  });
});

describe('corte por forma de pago: cobrado y pendiente', () => {
  const orders = [
    order({
      id: 'a', status: 'entregado', total: 200, payment_method: 'efectivo',
      paid: true, paid_method: 'efectivo', cash_received: 200,
    }),
    order({
      id: 'b', status: 'listo', total: 300, payment_method: 'efectivo',
      paid: true, paid_method: 'transferencia',
    }),
    order({
      id: 'c', status: 'nuevo', total: 150, payment_method: 'transferencia',
      paid: false,
    }),
    order({
      id: 'd', status: 'cancelado', total: 999, payment_method: 'efectivo',
      paid: true, paid_method: 'efectivo', cash_received: 999,
    }),
  ];

  it('resumen de cobro: cancelado fuera, cobro real manda', () => {
    const summary = summarizeOrderCollection(orders);
    expect(summary.collected.efectivo).toEqual({ orders: 1, sales: 200 });
    expect(summary.collected.transferencia).toEqual({ orders: 1, sales: 300 });
    expect(summary.collectedOrders).toBe(2);
    expect(summary.collectedSales).toBe(500);
    expect(summary.pendingCollectionOrders).toBe(1);
    expect(summary.pendingCollectionSales).toBe(150);
  });

  it('corte diario y su texto traen cobrado y pendiente', () => {
    const corte = summarizeShiftOrders(orders, { shift: null, now: NOW, timeZone: TZ });
    expect(corte.collected.efectivo).toEqual({ orders: 1, sales: 200 });
    expect(corte.pendingCollectionSales).toBe(150);
    // pendingOrders sigue siendo «sin entregar», no se pisa.
    expect(corte.pendingOrders).toBe(2);
    const text = buildShiftSummaryText(corte, { bizName: 'Barbarella' });
    expect(text).toContain('Cobrado por forma de pago:');
    expect(text).toContain('Efectivo: 1 · $200 MXN');
    expect(text).toContain('Transferencia: 1 · $300 MXN');
    expect(text).toContain('Pendiente por cobrar: 1 · $150 MXN');
  });

  it('semana y su texto traen cobrado y pendiente', () => {
    const week = summarizeWeekOrders(orders, { now: NOW, timeZone: TZ });
    expect(week.collectedSales).toBe(500);
    expect(week.pendingCollectionOrders).toBe(1);
    const text = buildWeekSummaryText(week, { bizName: 'Barbarella' });
    expect(text).toContain('Cobrado por forma de pago:');
    expect(text).toContain('Pendiente por cobrar: 1 · $150 MXN');
  });

  it('el panel muestra Cobrar, pago en texto y grupo de caja en el corte', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain('pedidos_cobrar');
    expect(panel).toContain('pedidos_pagado');
    expect(panel).toContain('pedidos_corte_pendiente_cobrar');
    expect(panel).not.toContain('pedidos_pendiente_pago');
    expect(panel).toContain('pedidos_corte_cobrado');
    expect(panel).toContain('collectedRows(week)');
    expect(panel).toContain('collectedRows(corte)');
    expect(panel).toContain('quickCashAmounts');
    expect(panel).toContain('cashChange(cashOrder.total, received)');
  });
});

describe('ticket con pagado, sin marcador', () => {
  it('dice Pagado · Efectivo con recibido y cambio; el marcador no sale', () => {
    const text = buildOrderTicketText({
      id: 'abc123def456', folio: 12, total: 530, order_type: 'pickup',
      customer_name: 'Ana', created_at: '2026-12-14T18:00:00Z',
      items: [{ name: 'Taco', quantity: 1, line_total: 530, options: [] }],
      notes: '[citymap pago=transferencia pagado=1 cobro=efectivo recibido=1000]\nSin cebolla',
      paid: true, paid_method: 'efectivo', cash_received: 1000,
      payment_method: 'transferencia',
    }, {
      bizName: 'Barbarella', currency: 'MXN', lang: 'es', timeZone: TZ,
      labels: { payment: 'Transferencia', paid: 'Pagado', paidMethod: 'Efectivo' },
    });
    expect(text).toContain('Pagado · Efectivo');
    expect(text).toContain('Recibido  $1000 MXN');
    expect(text).toContain('Cambio  $470 MXN');
    expect(text).toContain('Sin cebolla');
    expect(text).not.toContain('[citymap');
    expect(text).not.toContain('pagado=1');
  });

  it('sin pagar no inventa Pagado', () => {
    const text = buildOrderTicketText({
      id: 'abc123def456', total: 100, order_type: 'pickup',
      created_at: '2026-12-14T18:00:00Z',
      items: [{ name: 'Taco', quantity: 1, line_total: 100, options: [] }],
      notes: '[citymap pago=efectivo]',
    }, { bizName: 'Barbarella', labels: { payment: 'Efectivo' } });
    expect(text).not.toContain('Pagado');
    expect(text).not.toContain('[citymap');
  });
});

describe('textos ES/EN de encabezado, impresión y caja', () => {
  it('claves nuevas en ambos idiomas', () => {
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    [
      'pedidos_imprimir_auto', 'pedidos_imprimir_auto_nota',
      'pedidos_imprimir_auto_error', 'pedidos_cobrar', 'pedidos_pagado',
      'pedidos_pendiente_pago', 'pedidos_cobrar_titulo', 'pedidos_cobrar_forma',
      'pedidos_cobrar_con_cuanto', 'pedidos_cobrar_exacto', 'pedidos_cobrar_cambio',
      'pedidos_cobrar_recibido', 'pedidos_cobrar_falta', 'pedidos_cobrar_confirmar',
      'pedidos_cobrar_guardado', 'pedidos_cobrar_error', 'pedidos_cobrar_corregir',
      'pedidos_cobrar_desmarcar', 'pedidos_cobrar_desmarcar_confirmar',
      'pedidos_cobrar_desmarcado', 'pedidos_cobrar_tarjeta_manual',
      'pedidos_corte_cobrado', 'pedidos_corte_pendiente_cobrar',
    ].forEach((key) => {
      expect(es).toContain(`"${key}"`);
      expect(en).toContain(`"${key}"`);
    });
  });
});
