import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  buildShiftSummaryText, closeOwnerShift, countPendingOrders,
  openOwnerShift, readOwnerShift, summarizeShiftOrders, writeOwnerShift,
} from '../lib/ownerShift.js';
import { buildOrderTicketText, orderFolio } from '../lib/orderTicket.js';
import {
  countNewOrders, countOrdersByStatus, deleteOwnerOrder,
  fetchOwnerOrders, groupCustomers, normalizeOrderRow, summarizeDayOrders,
} from '../lib/menuOrders.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const TZ = 'America/Mexico_City'; // UTC-6
// Lunes 14 dic 2026: 09:00 local = 15:00Z, 17:00 local = 23:00Z.
const OPEN = new Date('2026-12-14T15:00:00Z');
const CLOSE = new Date('2026-12-14T23:00:00Z');

const orders = [
  // Antes del turno: no entra al corte del turno.
  { id: 'antes', status: 'entregado', total: 500, order_type: 'pickup', payment_method: 'efectivo', created_at: '2026-12-14T14:00:00Z' },
  { id: 'o1', status: 'entregado', total: 200, order_type: 'pickup', payment_method: 'efectivo', created_at: '2026-12-14T16:00:00Z' },
  { id: 'o2', status: 'nuevo', total: 300, order_type: 'delivery', payment_method: 'transferencia', created_at: '2026-12-14T18:00:00Z' },
  { id: 'o3', status: 'en_preparacion', total: 100, order_type: 'dinein', payment_method: 'tarjeta', created_at: '2026-12-14T20:00:00Z' },
  { id: 'o4', status: 'cancelado', total: 999, order_type: 'delivery', payment_method: 'efectivo', created_at: '2026-12-14T21:00:00Z' },
  // Borrado/oculto dentro del turno: no cuenta en nada.
  { id: 'o5', status: 'nuevo', total: 777, order_type: 'pickup', payment_method: 'efectivo', deleted: true, created_at: '2026-12-14T19:00:00Z' },
  // Después del cierre: fuera de la ventana.
  { id: 'despues', status: 'entregado', total: 400, order_type: 'pickup', payment_method: 'efectivo', created_at: '2026-12-15T00:30:00Z' },
];

describe('turno: persistencia por dispositivo', () => {
  it('abre, guarda, cierra y relee; dato corrupto degrada a sin turno', () => {
    const store = new Map();
    const storage = {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, v),
    };
    const opened = openOwnerShift(OPEN);
    expect(writeOwnerShift(storage, 'biz-1', opened)).toBe(true);
    expect(readOwnerShift(storage, 'biz-1')).toEqual({
      status: 'open', startedAt: OPEN.toISOString(), endedAt: null,
    });
    // Otro negocio en el mismo dispositivo: turno independiente.
    expect(readOwnerShift(storage, 'biz-2')).toBeNull();
    const closed = closeOwnerShift(opened, CLOSE);
    writeOwnerShift(storage, 'biz-1', closed);
    expect(readOwnerShift(storage, 'biz-1')).toEqual({
      status: 'closed', startedAt: OPEN.toISOString(), endedAt: CLOSE.toISOString(),
    });
    store.set('cg_owner_shift_biz-1', '{roto');
    expect(readOwnerShift(storage, 'biz-1')).toBeNull();
    expect(writeOwnerShift(null, 'biz-1', opened)).toBe(false);
  });
});

describe('corte del turno: ventana, totales sin cancelados y desgloses', () => {
  const shift = { status: 'closed', startedAt: OPEN.toISOString(), endedAt: CLOSE.toISOString() };
  const corte = summarizeShiftOrders(orders, { shift, now: CLOSE, timeZone: TZ });

  it('solo pedidos de la ventana; cancelados y borrados fuera de ventas', () => {
    expect(corte.period).toBe('turno');
    expect(corte.totalOrders).toBe(4);
    expect(corte.orders).toBe(3);
    expect(corte.sales).toBe(600);
    expect(corte.averageTicket).toBe(200);
    expect(corte.cancelledOrders).toBe(1);
    expect(corte.cancelledSales).toBe(999);
    expect(corte.pendingOrders).toBe(2);
  });

  it('desglose por estado, tipo y pago', () => {
    expect(corte.byStatus).toEqual({
      nuevo: 2, en_preparacion: 0, listo: 0, entregado: 1, cancelado: 1,
    });
    expect(corte.byType.pickup).toEqual({ orders: 1, sales: 200 });
    expect(corte.byType.delivery).toEqual({ orders: 1, sales: 300 });
    expect(corte.byType.dinein).toEqual({ orders: 1, sales: 100 });
    expect(corte.byPayment.efectivo).toEqual({ orders: 1, sales: 200 });
    expect(corte.byPayment.transferencia).toEqual({ orders: 1, sales: 300 });
    expect(corte.byPayment.tarjeta).toEqual({ orders: 1, sales: 100 });
    expect(corte.byPayment.sin_pago).toEqual({ orders: 0, sales: 0 });
  });

  it('sin turno el corte es de hoy (día de la ciudad) y se etiqueta día', () => {
    const dia = summarizeShiftOrders(orders, { shift: null, now: CLOSE, timeZone: TZ });
    expect(dia.period).toBe('dia');
    // Hoy local entran antes+o1+o2+o3 (cancelado aparte, borrado fuera);
    // «despues» es 18:30 local del mismo día: también entra.
    expect(dia.orders).toBe(5);
    expect(dia.sales).toBe(1500);
  });

  it('pendientes para confirmar el cierre: nuevos + en preparación, sin borrados', () => {
    expect(countPendingOrders(orders)).toBe(2);
    expect(countPendingOrders([])).toBe(0);
  });

  it('texto del corte compartible con moneda y sin datos de clientes', () => {
    const text = buildShiftSummaryText(corte, {
      bizName: 'Barbarella', currency: 'MXN', lang: 'es', timeZone: TZ,
      labels: { title: 'Corte del turno', shift: 'Turno' },
    });
    expect(text).toContain('Corte del turno · Barbarella');
    expect(text).toContain('Ventas: $600 MXN');
    expect(text).toContain('Cancelados: 1 · $999 MXN');
    expect(text).toContain('Domicilio: 1 · $300 MXN');
    expect(text).not.toContain('citymap');
  });
});

describe('ticket: contenido sin marcador interno', () => {
  const order = {
    id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    folio: 12,
    customer_name: 'Daniel', customer_phone: '3112047441',
    order_type: 'delivery', address: 'Calle 1 #2', total: 260,
    status: 'en_preparacion', payment_method: 'transferencia',
    created_at: '2026-12-14T18:30:00Z',
    notes: '[citymap pago=transferencia tipo=delivery moneda=MXN token=secreto]\nSin cebolla',
    items: [
      {
        quantity: 2, name: 'Taco', line_total: 160,
        options: [{ name: 'Salsa', labels: ['Verde'], extra_price: 0 }],
      },
      { quantity: 1, name: 'Agua', line_total: 100, options: [], notes: 'Bien fría' },
    ],
  };
  const labels = {
    ticket: 'Ticket de pedido', folio: 'Folio', customer: 'Cliente',
    phone: 'Teléfono', type: 'Tipo', orderType: 'Domicilio',
    address: 'Dirección de envío', statusLabel: 'Estado',
    status: 'En preparación', note: 'Nota', subtotal: 'Subtotal',
    total: 'Total', paymentLabel: 'Pago', payment: 'Transferencia',
    notes: 'Notas para el negocio',
  };

  it('negocio, folio, cliente, tipo, dirección, artículos, totales y pago', () => {
    const text = buildOrderTicketText(order, {
      bizName: 'Barbarella', currency: 'MXN', lang: 'es', timeZone: TZ, labels,
    });
    expect(orderFolio(order)).toBe('12');
    expect(text).toContain('Barbarella');
    expect(text).toContain('Folio: #12');
    expect(text).toContain('12:30'); // 18:30Z = 12:30 p. m. local, 12 h
    expect(text).toContain('Cliente: Daniel');
    expect(text).toContain('Tipo: Domicilio');
    expect(text).toContain('Dirección de envío: Calle 1 #2');
    expect(text).toContain('2× Taco');
    expect(text).toContain('Subtotal  $260 MXN');
    expect(text).toContain('Total  $260 MXN');
    expect(text).toContain('Pago: Transferencia');
    expect(text).toContain('Notas para el negocio: Sin cebolla');
  });

  it('nunca imprime el marcador [citymap ...] ni el token', () => {
    const text = buildOrderTicketText(order, { bizName: 'X', labels });
    expect(text).not.toContain('[citymap');
    expect(text).not.toContain('secreto');
  });
});

describe('borrar pedido: real si la RLS deja, oculto si no, fallo honesto', () => {
  const order = normalizeOrderRow({
    id: 'o1', status: 'new', total: 200,
    notes: '[citymap pago=efectivo tipo=pickup moneda=MXN token=t1 cliente=u1]\nSin picante',
  });

  it('DELETE real cuando la base lo permite', async () => {
    const db = { del: vi.fn(async () => true), patch: vi.fn() };
    await expect(deleteOwnerOrder(db, order)).resolves.toEqual({ mode: 'deleted' });
    expect(db.del).toHaveBeenCalledWith('menu_orders', 'o1');
    expect(db.patch).not.toHaveBeenCalled();
  });

  it('si la RLS bloquea DELETE ([]), oculta con borrado=1 conservando el marcador', async () => {
    const db = {
      del: vi.fn(async () => { throw new Error('No se borró. Inténtalo de nuevo.'); }),
      patch: vi.fn(async (table, id, body) => [{ id, status: 'new', notes: body.notes }]),
    };
    await expect(deleteOwnerOrder(db, order, CLOSE)).resolves.toEqual({ mode: 'hidden' });
    const body = db.patch.mock.calls[0][2];
    expect(body.notes).toContain('borrado=1');
    expect(body.notes).toContain('pago=efectivo');
    expect(body.notes).toContain('cliente=u1');
    expect(body.notes).toContain('Sin picante');
    expect(normalizeOrderRow({ notes: body.notes }).deleted).toBe(true);
  });

  it('si todo falla, lanza: el pedido sigue visible', async () => {
    const db = {
      del: vi.fn(async () => { throw new Error('RLS'); }),
      patch: vi.fn(async () => { throw new Error('RLS'); }),
    };
    await expect(deleteOwnerOrder(db, order)).rejects.toThrow('RLS');
  });

  it('el borrado no sale en panel ni cuenta en badge/resumen/clientes', async () => {
    const db = {
      get: vi.fn(async () => [
        { id: 'o1', status: 'new', total: 200, customer_phone: '3112047441', created_at: '2026-12-14T18:00:00Z', notes: '[citymap pago=efectivo borrado=1]', items: [] },
        { id: 'o2', status: 'new', total: 100, customer_phone: '3112047441', created_at: '2026-12-14T19:00:00Z', notes: '[citymap pago=efectivo]', items: [] },
      ]),
    };
    const rows = await fetchOwnerOrders(db, 'biz-1');
    expect(rows.map((r) => r.id)).toEqual(['o2']);
    await expect(countNewOrders(db, 'biz-1')).resolves.toBe(1);

    const withDeleted = [...rows, { ...rows[0], id: 'o1', deleted: true, total: 200 }];
    expect(countOrdersByStatus(withDeleted).total).toBe(1);
    expect(summarizeDayOrders(withDeleted, { now: CLOSE, timeZone: TZ }).sales).toBe(100);
    expect(groupCustomers(withDeleted)[0].orderCount).toBe(1);
  });
});

describe('turno/corte/ticket/borrar: cableado e i18n', () => {
  it('tarjeta de turno, píldora Corte, compartir/copiar/imagen', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain("t('pedidos_abrir_turno'");
    expect(panel).toContain("t('pedidos_cerrar_turno'");
    expect(panel).toContain("setTab('corte')");
    expect(panel).toContain('summarizeShiftOrders(orders');
    expect(panel).toContain('navigator.share');
    expect(panel).toContain('navigator.clipboard.writeText(activeCorteText())');
    expect(panel).toContain("'corte.png'");
    // Cerrar confirma con pendientes, sin pasos de liquidación.
    expect(panel).toContain("t('pedidos_cerrar_pendientes'");
    expect(panel).not.toContain('asignar repartidor');
  });

  it('ticket con @media print 80mm y borrado con confirmación', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain("t('pedidos_imprimir_ticket'");
    expect(panel).toContain('window.print()');
    // El CSS de impresión vive en orderTicket.js (14 dic 2026: solo
    // el ticket, ocultando toda la app; ver
    // ticket_impresion_solo_ticket.test.jsx).
    const ticketLib = read('../lib/orderTicket.js');
    expect(ticketLib).toContain('@media print');
    expect(ticketLib).toContain('size: 80mm auto');
    expect(panel).toContain('cg-ticket-print');
    expect(panel).toContain("t('pedidos_borrar'");
    expect(panel).toContain("'pedidos_borrar_confirmar'");
    expect(panel).toContain('deleteOwnerOrder(sb, order)');
    // Mis pedidos también excluye el borrado/oculto.
    const mine = read('../../server/myOrders.js');
    expect(mine).toContain('borrado=1');
  });

  it('textos nuevos en ES y EN', () => {
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    [
      'pedidos_turno_abierto_desde', 'pedidos_abrir_turno', 'pedidos_cerrar_turno',
      'pedidos_corte', 'pedidos_corte_turno', 'pedidos_corte_hoy',
      'pedidos_corte_compartir', 'pedidos_corte_copiar', 'pedidos_corte_imagen',
      'pedidos_cerrar_pendientes', 'pedidos_imprimir_ticket', 'pedidos_ticket',
      'pedidos_borrar', 'pedidos_borrar_confirmar', 'pedidos_borrado_ok',
    ].forEach((key) => {
      expect(es).toContain(`"${key}"`);
      expect(en).toContain(`"${key}"`);
    });
  });
});
