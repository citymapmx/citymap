import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  buildMenuOrderPayload,
  canReceivePanelOrders,
  canShowOrdersPanel,
  canTransitionOrder,
  countNewOrders,
  countOrdersByStatus,
  customerPhoneKey,
  fetchOwnerOrders,
  formatOrderMoney,
  formatOrderTime,
  groupCustomers,
  isMissingOrdersTableError,
  isValidCustomerPhone,
  normalizeOrderRow,
  submitMenuOrder,
  summarizeDayOrders,
  updateOrderStatus,
} from '../lib/menuOrders.js';
import { canShareMenuKit } from '../lib/menuShareKit.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Pedidos al panel del negocio + clientes (14 dic 2026, Jonathan):
// el pedido se guarda siempre en menu_orders y solo lo ve su dueño;
// WhatsApp es adicional. Sin WhatsApp ya se puede pedir (antes visor).
const bizConWhatsApp = {
  id: 'biz-1', name: 'Tacos Uno', slug: 'guadalajara-tacos-uno',
  city_slug: 'guadalajara', plan: 'elite', status: 'approved',
  whatsapp: '3312345678', owner_id: 'dueno-1',
};
const bizSinWhatsApp = { ...bizConWhatsApp, id: 'biz-2', whatsapp: null };

const items = [
  {
    id: 'i1', quantity: 2, unitTotal: 95, specialInstructions: 'Sin cebolla',
    product: { id: 'p1', name: 'Taco al pastor', cat_name: 'Tacos', price: 90 },
    selectedOptions: [{ name: 'Salsa', value: [{ label: 'Verde', extra_price: 5 }] }],
  },
  {
    id: 'i2', quantity: 1, unitTotal: 40,
    product: { id: 'p2', name: 'Agua fresca', cat_name: 'Bebidas', price: 40 },
    selectedOptions: [],
  },
];

describe('pedidos al panel: quién puede recibir y quién puede ver', () => {
  it('planes con menú de pedido reciben; Presencia (pro) y free no', () => {
    expect(canReceivePanelOrders(bizConWhatsApp)).toBe(true);
    expect(canReceivePanelOrders({ ...bizConWhatsApp, plan: 'fideliza' })).toBe(true);
    expect(canReceivePanelOrders({ ...bizConWhatsApp, plan: 'pro' })).toBe(false);
    expect(canReceivePanelOrders({ ...bizConWhatsApp, plan: 'free' })).toBe(false);
    expect(canReceivePanelOrders({ ...bizConWhatsApp, status: 'pending' })).toBe(false);
  });

  it('sin WhatsApp también recibe pedidos al panel (ya no es visor)', () => {
    expect(canReceivePanelOrders(bizSinWhatsApp)).toBe(true);
    expect(canShareMenuKit(bizSinWhatsApp, { isOwner: true })).toBe(true);
  });

  it('solo el dueño (owner_id o user_id) o el admin ven pedidos/clientes', () => {
    expect(canShowOrdersPanel(bizConWhatsApp, { userId: 'dueno-1' })).toBe(true);
    expect(canShowOrdersPanel({ ...bizConWhatsApp, owner_id: null, user_id: 'dueno-2' }, { userId: 'dueno-2' })).toBe(true);
    expect(canShowOrdersPanel(bizConWhatsApp, { userId: 'otro' })).toBe(false);
    expect(canShowOrdersPanel(bizConWhatsApp, { userId: null })).toBe(false);
    expect(canShowOrdersPanel(bizConWhatsApp, { userId: 'otro', isAdmin: true })).toBe(true);
    expect(canShowOrdersPanel({ ...bizConWhatsApp, plan: 'pro' }, { userId: 'dueno-1' })).toBe(false);
  });
});

describe('pedidos al panel: payload', () => {
  it('guarda foto de renglones, total y cliente, solo columnas reales de la base', () => {
    const payload = buildMenuOrderPayload({
      business: bizConWhatsApp, items, customerName: ' Daniel ',
      customerPhone: '+52 311 204 7441', orderType: 'delivery',
      address: 'Calle 1', references: 'Portón negro', notes: 'Tocar timbre',
      paymentMethod: 'tarjeta', currency: 'MXN', clientToken: 'tok-1',
    });
    expect(payload.biz_id).toBe('biz-1');
    expect(payload.customer_name).toBe('Daniel');
    expect(payload.customer_phone).toBe('523112047441');
    expect(payload.address).toBe('Calle 1 (Ref: Portón negro)');
    expect(payload.total).toBe(230);
    // Esquema real verificado en vivo (14 dic, Barbarella): status en
    // inglés y SOLO columnas que existen; mandar city_slug, currency,
    // channel, client_token, payment_method o subtotal da PGRST204 y
    // el pedido no se guarda. Domicilio nunca tarjeta: el pago viaja
    // en el marcador de notes ya normalizado a efectivo.
    expect(payload.status).toBe('new');
    expect(Object.keys(payload).sort()).toEqual([
      'address', 'biz_id', 'customer_name', 'customer_phone', 'items',
      'notes', 'order_type', 'status', 'total',
    ]);
    expect(payload.notes).toContain('[citymap pago=efectivo tipo=delivery moneda=MXN token=tok-1]');
    expect(payload.notes).toContain('Tocar timbre');
    expect(payload.items[0]).toMatchObject({
      name: 'Taco al pastor', quantity: 2, unit_price: 95, line_total: 190,
      notes: 'Sin cebolla',
    });
    expect(payload.items[0].options[0]).toMatchObject({ name: 'Salsa', labels: ['Verde'] });
  });

  it('recoger conserva tarjeta y moneda en el marcador; comer en el lugar no viola el check', () => {
    const payload = buildMenuOrderPayload({
      business: bizSinWhatsApp, items, customerName: 'Ana',
      customerPhone: '3312345678', orderType: 'pickup',
      paymentMethod: 'tarjeta', currency: 'USD',
    });
    expect(payload.notes).toContain('pago=tarjeta');
    expect(payload.notes).toContain('moneda=USD');
    expect(payload.address).toBeNull();
    // La base solo acepta order_type pickup/delivery: dinein viaja
    // como pickup + tipo=dinein en el marcador y el panel lo lee bien.
    const dinein = buildMenuOrderPayload({
      business: bizSinWhatsApp, items, customerName: 'Ana',
      customerPhone: '3312345678', orderType: 'dinein',
    });
    expect(dinein.order_type).toBe('pickup');
    expect(normalizeOrderRow(dinein).order_type).toBe('dinein');
  });

  it('fila real de la base se lee en español, sin marcador y con pago/moneda', () => {
    const row = normalizeOrderRow({
      id: 'o9', biz_id: 'biz-1', status: 'new', order_type: 'pickup',
      total: 230, customer_name: 'Daniel', customer_phone: '3112047441',
      notes: '[citymap pago=transferencia tipo=dinein moneda=USD token=tok-9]\nMesa para 4',
      items: [], created_at: '2026-12-14T22:00:00Z',
    });
    expect(row).toMatchObject({
      status: 'nuevo', order_type: 'dinein', payment_method: 'transferencia',
      currency: 'USD', client_token: 'tok-9', notes: 'Mesa para 4',
    });
    expect(normalizeOrderRow({ status: 'preparing', notes: null }).status).toBe('en_preparacion');
    expect(normalizeOrderRow({ status: 'ready', notes: null }).status).toBe('listo');
    expect(normalizeOrderRow({ status: 'delivered', notes: null }).status).toBe('entregado');
    expect(normalizeOrderRow({ status: 'cancelled', notes: null }).status).toBe('cancelado');
    expect(normalizeOrderRow({ status: 'confirmed', notes: null }).status).toBe('nuevo');
  });

  it('teléfono: válido 10 dígitos o con +52; clave últimos 10', () => {
    expect(isValidCustomerPhone('311 204 7441')).toBe(true);
    expect(isValidCustomerPhone('+52 311 204 7441')).toBe(true);
    expect(isValidCustomerPhone('123')).toBe(false);
    expect(customerPhoneKey('+52 311 204 7441')).toBe('3112047441');
    expect(customerPhoneKey('3112047441')).toBe('3112047441');
  });
});

describe('pedidos al panel: guardado y degradado sin tabla', () => {
  it('inserta con return=minimal (anon inserta, no lee)', async () => {
    const db = { post: vi.fn(async () => []) };
    const payload = buildMenuOrderPayload({
      business: bizSinWhatsApp, items, customerName: 'Ana', customerPhone: '3312345678',
    });
    await expect(submitMenuOrder(db, payload)).resolves.toMatchObject({ ok: true });
    expect(db.post).toHaveBeenCalledWith('menu_orders', payload, { minimal: true, keepalive: true });
  });

  it('tabla inexistente degrada sin lanzar y se reconoce', async () => {
    const err = new Error("Could not find the table 'public.menu_orders' in the schema cache");
    expect(isMissingOrdersTableError(err)).toBe(true);
    const db = { post: vi.fn(async () => { throw err; }) };
    const payload = buildMenuOrderPayload({
      business: bizConWhatsApp, items, customerName: 'Ana', customerPhone: '3312345678',
    });
    await expect(submitMenuOrder(db, payload)).resolves.toMatchObject({ ok: false, missingTable: true });
  });

  it('si el insert con sesión es rechazado, reintenta como anon (Barbarella, 14 dic)', async () => {
    // La inserción pública verificada en vivo es la de anon (201 con
    // el payload exacto); con JWT del usuario la base puede rechazar
    // (política/grant solo anon o sesión vencida) y el pedido no debe
    // perderse: segundo intento sin JWT, mismo payload y token.
    const calls = [];
    const db = {
      post: vi.fn(async (table, body, opts) => {
        calls.push(opts);
        if (!opts.anon) throw new Error('new row violates row-level security policy for table "menu_orders"');
        return [];
      }),
    };
    const payload = buildMenuOrderPayload({
      business: bizConWhatsApp, items, customerName: 'Jonathan García',
      customerPhone: '3312345678', clientToken: 'tok-reintento',
    });
    await expect(submitMenuOrder(db, payload)).resolves.toMatchObject({ ok: true, retriedAnon: true });
    expect(calls).toEqual([
      { minimal: true, keepalive: true },
      { minimal: true, keepalive: true, anon: true },
    ]);
  });

  it('con tope de espera, el timeout viaja al insert y al reintento', async () => {
    const calls = [];
    const db = {
      post: vi.fn(async (table, body, opts) => {
        calls.push(opts);
        if (!opts.anon) throw new Error('AbortError');
        return [];
      }),
    };
    const payload = buildMenuOrderPayload({
      business: bizConWhatsApp, items, customerName: 'Ana', customerPhone: '3312345678',
    });
    await expect(submitMenuOrder(db, payload, { timeoutMs: 4000 })).resolves.toMatchObject({ ok: true });
    expect(calls[0]).toMatchObject({ timeoutMs: 4000 });
    expect(calls[1]).toMatchObject({ timeoutMs: 4000, anon: true });
  });

  it('duplicado por client_token cuenta como guardado', async () => {
    const db = { post: vi.fn(async () => { throw new Error('duplicate key value violates unique constraint menu_orders_client_token_key'); }) };
    const payload = buildMenuOrderPayload({
      business: bizConWhatsApp, items, customerName: 'Ana', customerPhone: '3312345678', clientToken: 'tok-1',
    });
    await expect(submitMenuOrder(db, payload)).resolves.toMatchObject({ ok: true, duplicate: true });
  });

  it('error de columna NO es tabla faltante (Barbarella, 14 dic: business_id vs biz_id)', async () => {
    // La tabla existía creada con `business_id`; el panel consultaba
    // `biz_id` y el detector lo leía como «aún no están activados».
    const colSelect = new Error('column menu_orders.biz_id does not exist');
    const colInsert = new Error("Could not find the 'biz_id' column of 'menu_orders' in the schema cache");
    expect(isMissingOrdersTableError(colSelect)).toBe(false);
    expect(isMissingOrdersTableError(colInsert)).toBe(false);
    const db = { post: vi.fn(async () => { throw colInsert; }) };
    const payload = buildMenuOrderPayload({
      business: bizConWhatsApp, items, customerName: 'Ana', customerPhone: '3312345678',
    });
    await expect(submitMenuOrder(db, payload)).resolves.toMatchObject({ ok: false, missingTable: false });
    // Y la tabla de verdad ausente sí se sigue reconociendo.
    expect(isMissingOrdersTableError(new Error('relation "public.menu_orders" does not exist'))).toBe(true);
  });

  it('el panel consulta por biz_id, normaliza estados y deduplica por token', async () => {
    const db = {
      get: vi.fn(async () => [
        { id: 'o2', status: 'new', notes: '[citymap pago=efectivo tipo=pickup moneda=MXN token=tok-1]', items: [] },
        { id: 'o1', status: 'new', notes: '[citymap pago=efectivo tipo=pickup moneda=MXN token=tok-1]', items: [] },
        { id: 'o3', status: 'delivered', notes: null, items: [] },
      ]),
    };
    const rows = await fetchOwnerOrders(db, 'biz-9');
    expect(db.get).toHaveBeenCalledWith(
      'menu_orders',
      '?biz_id=eq.biz-9&order=created_at.desc&limit=300',
    );
    expect(rows.map((r) => r.id)).toEqual(['o2', 'o3']);
    expect(rows[0].status).toBe('nuevo');
    expect(rows[1].status).toBe('entregado');
  });

  it('badge cuenta nuevos y viejos preparing/ready/confirmed, excluye borrados', async () => {
    const db = {
      get: vi.fn(async () => [
        { id: 'o1', status: 'new', notes: '[citymap pago=efectivo]' },
        { id: 'o2', status: 'new', notes: '[citymap pago=efectivo borrado=1]' },
        { id: 'o3', status: 'new', notes: null },
      ]),
    };
    await expect(countNewOrders(db, 'biz-1')).resolves.toBe(2);
    expect(db.get).toHaveBeenCalledWith(
      'menu_orders',
      '?biz_id=eq.biz-1&status=in.(new,confirmed)&select=id,notes&limit=300',
    );
  });

  it('conteo de nuevos sin tabla es 0 (badge apagado)', async () => {
    const db = { get: vi.fn(async () => { throw new Error('relation "public.menu_orders" does not exist'); }) };
    await expect(countNewOrders(db, 'biz-1')).resolves.toBe(0);
  });
});

describe('pedidos al panel: estados', () => {
  it('flujo de cocina nuevo → preparando → listo → entregado; sin saltos', () => {
    expect(canTransitionOrder('nuevo', 'en_preparacion')).toBe(true);
    expect(canTransitionOrder('nuevo', 'listo')).toBe(false);
    expect(canTransitionOrder('nuevo', 'entregado')).toBe(false);
    expect(canTransitionOrder('nuevo', 'cancelado')).toBe(true);
    expect(canTransitionOrder('en_preparacion', 'listo')).toBe(true);
    expect(canTransitionOrder('en_preparacion', 'entregado')).toBe(false);
    expect(canTransitionOrder('listo', 'entregado')).toBe(true);
    expect(canTransitionOrder('listo', 'cancelado')).toBe(true);
    expect(canTransitionOrder('entregado', 'nuevo')).toBe(false);
    expect(canTransitionOrder('cancelado', 'entregado')).toBe(false);
  });

  it('actualiza estado con sello y rechaza transición inválida sin tocar la base', async () => {
    const db = { patch: vi.fn(async (table, id, body) => [{ id, ...body }]) };
    const order = { id: 'o1', status: 'listo' };
    const saved = await updateOrderStatus(db, order, 'entregado', new Date('2026-12-14T18:00:00Z'));
    expect(saved.status).toBe('entregado');
    // Solo columnas reales: status en inglés, sin status_updated_at
    // (no existe en base; mandarla daba PGRST204).
    expect(db.patch).toHaveBeenCalledWith('menu_orders', 'o1', {
      status: 'delivered', updated_at: '2026-12-14T18:00:00.000Z',
    });
    await expect(updateOrderStatus(db, { id: 'o2', status: 'entregado' }, 'nuevo'))
      .rejects.toThrow();
    expect(db.patch).toHaveBeenCalledTimes(1);
  });
});

describe('pedidos al panel: resumen del día y clientes', () => {
  const orders = [
    { id: 'o1', status: 'nuevo', total: 230, currency: 'MXN', customer_name: 'Daniel', customer_phone: '523112047441', created_at: '2026-12-14T18:00:00Z', items: [] },
    { id: 'o2', status: 'entregado', total: 170, currency: 'MXN', customer_name: 'Daniel', customer_phone: '3112047441', created_at: '2026-12-14T19:00:00Z', items: [] },
    { id: 'o3', status: 'cancelado', total: 999, currency: 'MXN', customer_name: 'Daniel', customer_phone: '3112047441', created_at: '2026-12-14T20:00:00Z', items: [] },
    { id: 'o4', status: 'entregado', total: 100, currency: 'MXN', customer_name: 'Ana', customer_phone: '3311112222', created_at: '2026-12-13T19:00:00Z', items: [] },
  ];

  it('resumen de hoy sin cancelados: pedidos, ventas, ticket promedio', () => {
    const summary = summarizeDayOrders(orders, {
      now: new Date('2026-12-14T21:00:00Z'), timeZone: 'America/Mexico_City',
    });
    expect(summary).toMatchObject({ orders: 2, sales: 400, averageTicket: 200, newOrders: 1 });
    expect(countOrdersByStatus(orders)).toMatchObject({ nuevo: 1, entregado: 2, cancelado: 1, total: 4 });
  });

  it('clientes agrupados por teléfono (con y sin +52), historial y total sin cancelados', () => {
    const customers = groupCustomers(orders);
    expect(customers).toHaveLength(2);
    const daniel = customers.find((c) => c.name === 'Daniel');
    expect(daniel.orderCount).toBe(3);
    expect(daniel.totalSpent).toBe(400);
    expect(daniel.orders).toHaveLength(3);
    expect(daniel.lastOrderAt).toBe('2026-12-14T20:00:00Z');
  });

  it('hora 12 h y monto con código de moneda', () => {
    expect(formatOrderTime('2026-12-14T18:30:00Z', { lang: 'es', timeZone: 'America/Mexico_City' }))
      .toMatch(/12:30/);
    expect(formatOrderMoney(260, 'MXN')).toBe('$260 MXN');
    expect(formatOrderMoney(12.5, 'USD')).toBe('$12.50 USD');
  });
});

describe('pedidos al panel: cableado en la app', () => {
  it('el menú ya no fuerza visor sin WhatsApp; solo Presencia (pro)', () => {
    const store = read('../components/store/BusinessStore.jsx');
    expect(store).toContain("forceLocal: business?.plan === 'pro'");
    expect(store).not.toContain("!hasWhatsApp");
    const strip = read('../components/store/CartStrip.jsx');
    expect(strip).toContain("business?.plan === 'pro'");
    expect(strip).not.toContain('businessHasWhatsApp');
  });

  it('checkout guarda al panel siempre y WhatsApp es adicional', () => {
    const cart = read('../components/store/CartDrawer.jsx');
    expect(cart).toContain('submitMenuOrder(sb, payload)');
    expect(cart).toContain("t('pedido_enviar_negocio'");
    expect(cart).toContain("t('pedido_telefono'");
    expect(cart).toContain('isValidCustomerPhone(customerPhone)');
    // El flujo de WhatsApp de hoy se conserva (abrir + confirmar).
    expect(cart).toContain('window.open(url');
    expect(cart).toContain('showSentConfirm');
    // Fallo al guardar en el panel ya no es silencioso con WhatsApp.
    expect(cart).toContain('setPanelSaveFailed(true)');
    expect(cart).toContain("t('pedido_panel_no_guardado'");
    // El guardado se espera ANTES de abrir WhatsApp (Barbarella, 14
    // dic: en paralelo, iOS suspende el WebView al salir a WhatsApp,
    // el fetch puede no salir y el aviso llegaba tarde o nunca).
    const saveIdx = cart.indexOf('await submitMenuOrder(sb, payload, { timeoutMs: 4000 })');
    const openIdx = cart.indexOf('window.open(url');
    expect(saveIdx).toBeGreaterThan(-1);
    expect(openIdx).toBeGreaterThan(saveIdx);
    expect(cart).not.toContain('.then((result) => { if (!result.ok) setPanelSaveFailed(true); })');
    // sb.post sabe insertar como anon y con tope de espera propio.
    const supa = read('../lib/supabase.js');
    expect(supa).toContain('publicHeaders()');
    expect(supa).toContain('anon ? sb.publicHeaders() : sb.restHeaders()');
    expect(cart).not.toContain('no tiene número de WhatsApp configurado');
  });

  it('Mi Negocio ofrece Pedidos con badge y Clientes, panel lazy', () => {
    const account = read('../components/AccountView.jsx');
    expect(account).toContain('owner_orders_');
    expect(account).toContain('owner_customers_');
    expect(account).toContain("lazyWithTimeout(() => import('./owner/OwnerOrdersPanel.jsx'))");
    expect(account).toContain('countNewOrders(sb, id)');
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain('summarizeDayOrders');
    expect(panel).toContain('groupCustomers');
    expect(panel).toContain("t('pedidos_falta_activar'");
    // Conteo ligero de nuevos cada 15 s para el aviso/sonido.
    expect(panel).toContain('}, 15000);');
    const adminBiz = read('../components/admin/AdminBizTab.jsx');
    expect(adminBiz).toContain('canReceivePanelOrders(b)');
    expect(adminBiz).toContain('<OwnerOrdersPanel');
  });

  it('«Clientes» abre directo en Clientes y «Pedidos» en Pedidos', () => {
    const account = read('../components/AccountView.jsx');
    expect(account).toContain("setOrdersTab('clientes'); setOrdersBiz(b)");
    expect(account).toContain("setOrdersTab('pedidos'); setOrdersBiz(b)");
    expect(account).toContain('initialTab={ordersTab}');
    // Remonta por negocio+pestaña: no hereda la apertura anterior.
    expect(account).toContain('key={`${ordersBiz.id}-${ordersTab}`}');
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain("initialTab === 'clientes' ? 'clientes' : initialTab === 'menu' ? 'menu' : 'pedidos'");
    // Título «Panel de administración» en una línea (15 dic 2026);
    // «Clientes» ya no es píldora dentro del panel: es acceso
    // separado desde Mi Negocio y abre directo en Clientes.
    expect(panel).toContain("t('pedidos_panel_administracion', 'Panel de administración')");
    expect(panel).toContain("const customersOnly = initialTab === 'clientes';");
    expect(panel).toContain("t('pedidos_clientes', 'Clientes')");
    expect(panel).not.toContain("onClick={() => setTab('clientes')}");
    expect(panel).toContain("gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 14");
  });

  it('textos nuevos en ES y EN', () => {
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    ['pedidos_titulo', 'pedidos_clientes', 'pedido_telefono', 'pedidos_estado_nuevo', 'pedido_panel_no_guardado']
      .forEach((key) => {
        expect(es).toContain(`"${key}"`);
        expect(en).toContain(`"${key}"`);
      });
  });
});
