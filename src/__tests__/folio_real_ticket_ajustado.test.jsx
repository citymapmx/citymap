import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  buildMenuOrderPayload, normalizeOrderRow, orderFolioDisplay,
  realOrderFolio,
} from '../lib/menuOrders.js';
import {
  buildOrderTicketText, orderFolio, orderFolioRef, ORDER_TICKET_PRINT_CSS,
} from '../lib/orderTicket.js';
import { buildShiftSummaryText, summarizeShiftOrders } from '../lib/ownerShift.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const TZ = 'America/Mexico_City';

// Folio real + ticket ajustado (14 dic 2026, Jonathan): el folio era
// los últimos 6 del id («Folio: #50F290») y en iPhone la vista previa
// salía en Carta con el ticket chico centrado y un blanco enorme.
// Ahora el folio es el consecutivo por negocio guardado en la fila
// (columna folio + trigger, SQL en supabase/migrations) y el ticket
// ocupa el ancho útil de cualquier papel con letra que escala.
describe('folio real guardado en el pedido', () => {
  it('normalizeOrderRow lee el folio de la fila; sin columna, null honesto', () => {
    expect(normalizeOrderRow({ id: 'o1', status: 'new', folio: 12 }).folio).toBe(12);
    expect(normalizeOrderRow({ id: 'o1', status: 'new', folio: '7' }).folio).toBe(7);
    expect(normalizeOrderRow({ id: 'o1', status: 'new' }).folio).toBeNull();
    expect(normalizeOrderRow({ id: 'o1', status: 'new', folio: 0 }).folio).toBeNull();
    expect(normalizeOrderRow({ id: 'o1', status: 'new', folio: -3 }).folio).toBeNull();
    expect(realOrderFolio({ folio: 2.5 })).toBeNull();
  });

  it('el cliente nunca manda folio: lo asigna la base al insertar', () => {
    const payload = buildMenuOrderPayload({
      business: { id: 'biz-1' },
      items: [{ quantity: 1, product: { name: 'Taco', price: 50 } }],
      customerName: 'Daniel', customerPhone: '3112047441',
    });
    expect(payload).not.toHaveProperty('folio');
  });

  it('mismo identificador en panel, ticket y Mis pedidos; ref. sin SQL', () => {
    const conFolio = { id: 'a1b2c3d4-e5f6-7890-abcd-ef1250f290', folio: 12 };
    expect(orderFolioDisplay(conFolio)).toEqual({ kind: 'folio', text: '#12' });
    expect(orderFolio(conFolio)).toBe('12');

    const sinFolio = { id: 'a1b2c3d4-e5f6-7890-abcd-ef1250f290' };
    expect(orderFolioDisplay(sinFolio)).toEqual({ kind: 'ref', text: '#50F290' });
    expect(orderFolio(sinFolio)).toBe('');
    expect(orderFolioRef(sinFolio)).toBe('50F290');
    expect(orderFolioDisplay({})).toBeNull();
  });

  it('el ticket imprime el folio real; sin él, «sin asignar» con referencia', () => {
    const base = {
      id: 'a1b2c3d4-e5f6-7890-abcd-ef1250f290',
      customer_name: 'Daniel', order_type: 'pickup', total: 50,
      created_at: '2026-12-14T18:30:00Z',
      items: [{ quantity: 1, name: 'Taco', line_total: 50, options: [] }],
    };
    const labelsEs = {
      ticket: 'Ticket de pedido', folio: 'Folio',
      folioPending: 'sin asignar', folioRef: 'Ref.',
    };
    const conFolio = buildOrderTicketText(
      { ...base, folio: 12 },
      { bizName: 'Barbarella', lang: 'es', timeZone: TZ, labels: labelsEs },
    );
    expect(conFolio).toContain('Folio: #12');
    expect(conFolio).not.toContain('50F290');

    const sinFolio = buildOrderTicketText(base, {
      bizName: 'Barbarella', lang: 'es', timeZone: TZ, labels: labelsEs,
    });
    expect(sinFolio).toContain('Folio: sin asignar (Ref. #50F290)');
    expect(sinFolio).not.toContain('Folio: #50F290');

    const en = buildOrderTicketText(base, {
      bizName: 'Barbarella', lang: 'en', timeZone: TZ,
      labels: { ticket: 'Order ticket', folio: 'Folio', folioPending: 'not assigned yet', folioRef: 'Ref.' },
    });
    expect(en).toContain('Folio: not assigned yet (Ref. #50F290)');
  });
});

describe('corte con rango de folios', () => {
  const order = (folio, status = 'entregado') => ({
    folio, status, total: 100, order_type: 'pickup',
    payment_method: 'efectivo', created_at: '2026-12-14T18:00:00Z',
  });
  const now = new Date('2026-12-14T23:00:00Z');

  it('rango del periodo si todos traen folio; se omite si falta alguno', () => {
    const corte = summarizeShiftOrders(
      [order(3), order(4, 'cancelado'), order(5)],
      { now, timeZone: TZ },
    );
    expect(corte.folioRange).toEqual({ from: 3, to: 5 });
    const text = buildShiftSummaryText(corte, {
      bizName: 'Barbarella', lang: 'es', timeZone: TZ,
      labels: { title: 'Corte de hoy', folios: 'Folios' },
    });
    expect(text).toContain('Folios: #3–#5');

    const parcial = summarizeShiftOrders(
      [order(3), { ...order(null), folio: null }],
      { now, timeZone: TZ },
    );
    expect(parcial.folioRange).toBeNull();

    const uno = summarizeShiftOrders([order(9)], { now, timeZone: TZ });
    expect(uno.folioRange).toEqual({ from: 9, to: 9 });
    expect(buildShiftSummaryText(uno, { labels: { folios: 'Folios' } }))
      .toContain('Folios: #9');
  });
});

describe('ticket ajustado a cualquier impresora', () => {
  it('ancho completo del papel y tipografía proporcional, sin fijo 72mm', () => {
    expect(ORDER_TICKET_PRINT_CSS).toContain('width: 100%');
    expect(ORDER_TICKET_PRINT_CSS).not.toContain('width: 72mm');
    expect(ORDER_TICKET_PRINT_CSS).not.toContain('margin: 0 auto');
    // 58mm ≈ 11px, 80mm ≈ 14px, Carta/A4 ≈ 28px (tope).
    expect(ORDER_TICKET_PRINT_CSS).toContain('font-size: clamp(11px, 4.6vw, 28px)');
    expect(ORDER_TICKET_PRINT_CSS).toContain('font-size: clamp(11px, 4.6cqw, 28px)');
    expect(ORDER_TICKET_PRINT_CSS).toContain('container-type: inline-size');
    expect(ORDER_TICKET_PRINT_CSS).toContain('.cg-ticket-line-big');
    expect(ORDER_TICKET_PRINT_CSS).toContain('font-size: 1.3em');
    expect(ORDER_TICKET_PRINT_CSS).toContain('.cg-ticket-sep');
    // Negro sólido, una sola zona imprimible, sin páginas extra.
    expect(ORDER_TICKET_PRINT_CSS).toContain('color: #000 !important');
    expect(ORDER_TICKET_PRINT_CSS).toContain('> *:not(.cg-ticket-print)');
    expect(ORDER_TICKET_PRINT_CSS).toContain('min-height: 0 !important');
  });

  it('el panel ya no fija la letra del ticket en px', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain("className={line.big ? 'cg-ticket-line-big' : undefined}");
    expect(panel).toContain('className="cg-ticket-sep"');
    expect(panel).toContain('className="cg-ticket-inner"');
    expect(panel).not.toContain('fontSize: line.big ? 17 : 13');
  });
});

describe('folio: cableado panel, Mis pedidos, servidor, SQL e i18n', () => {
  it('panel y Mis pedidos muestran el mismo folioText', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain('orderFolioDisplay');
    expect(panel).toContain('folioText(order)');
    expect(panel).toContain("t('pedidos_folio_sin_asignar'");
    expect(panel).toContain('corte.folioRange');

    const mine = read('../components/MyOrdersPanel.jsx');
    expect(mine).toContain('orderFolioDisplay');
    expect(mine).toContain('folioText(order)');
  });

  it('la ruta de Mis pedidos pide folio y degrada sin la columna', () => {
    const server = read('../../server/myOrders.js');
    expect(server).toContain('id,folio,biz_id');
    // Reintento sin folio: antes del SQL, Mis pedidos no se rompe.
    expect(server).toContain('if (!ordersRes.ok) ordersRes = await fetchOrders(baseSelect);');
  });

  it('SQL versionado: columna, backfill por negocio, contador y trigger', () => {
    const sql = read(
      '../../supabase/migrations/20261215052156_menu_orders_folio_por_negocio.sql',
    );
    expect(sql).toContain('add column if not exists folio bigint');
    expect(sql).toContain('row_number() over');
    expect(sql).toContain('partition by o.biz_id');
    expect(sql).toContain('order by o.created_at asc, o.id asc');
    expect(sql).toContain('create table if not exists public.menu_order_folios');
    expect(sql).toContain('on conflict (biz_id) do update');
    expect(sql).toContain('create unique index if not exists menu_orders_biz_folio_key');
    expect(sql).toContain('before insert or update on public.menu_orders');
    expect(sql).toContain('security definer');
    expect(sql).toContain('grant select (folio) on public.menu_orders to authenticated');
    expect(sql).toContain('sin_folio');
    expect(sql).toContain("notify pgrst, 'reload schema'");
    // Sin UUIDs pegados: el editor SQL de Supabase ya los mutiló.
    expect(sql).not.toMatch(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
    );
  });

  it('textos nuevos en ES y EN', () => {
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    ['pedidos_ref', 'pedidos_folio_sin_asignar', 'pedidos_corte_folios']
      .forEach((key) => {
        expect(es).toContain(`"${key}"`);
        expect(en).toContain(`"${key}"`);
      });
    expect(es).toContain('"pedidos_folio_sin_asignar": "sin asignar"');
    expect(en).toContain('"pedidos_folio_sin_asignar": "not assigned yet"');
  });
});
