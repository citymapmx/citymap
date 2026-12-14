/* global process */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  buildMenuOrderPayload,
  fetchMyOrders,
  normalizeOrderRow,
} from '../lib/menuOrders.js';
import { handleMyOrders as handler, orderCustomerUserId } from '../../server/myOrders.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// «Mis pedidos» en Mi actividad del cliente, con estado, y Mi Negocio
// con Pedidos → Clientes → Reservaciones primero (14 dic 2026,
// Jonathan). La tabla real menu_orders no tiene customer_user_id: el
// pedido con sesión lleva `cliente=<uid>` en el marcador de notes y
// ?action=mis-pedidos (consolidado en api/delete-account.js por el
// límite Hobby de 12 funciones) valida el JWT y devuelve solo los suyos.
const items = [{
  id: 'i1', quantity: 2, unitTotal: 95,
  product: { id: 'p1', name: 'Taco al pastor', price: 90 },
  selectedOptions: [],
}];
const business = { id: 'biz-1', name: 'Tacos Uno', city_slug: 'guadalajara', plan: 'elite', status: 'approved' };

describe('mis pedidos: vínculo pedido ↔ cliente', () => {
  it('con sesión, el marcador lleva cliente=<uid>; de invitado, no', () => {
    const conSesion = buildMenuOrderPayload({
      business, items, customerName: 'Ana', customerPhone: '3312345678',
      clientToken: 'tok-1', customerUserId: 'user-123',
    });
    expect(conSesion.notes).toContain('cliente=user-123');
    // Sigue siendo solo columnas reales: nada de customer_user_id en
    // la fila (esa columna no existe y daría PGRST204).
    expect(Object.keys(conSesion)).not.toContain('customer_user_id');
    const row = normalizeOrderRow({ ...conSesion, status: 'preparing' });
    expect(row.customer_user_id).toBe('user-123');
    expect(row.status).toBe('en_preparacion');
    expect(row.notes).toBeNull();

    const invitado = buildMenuOrderPayload({
      business, items, customerName: 'Ana', customerPhone: '3312345678',
    });
    expect(invitado.notes).not.toContain('cliente=');
    expect(normalizeOrderRow(invitado).customer_user_id).toBeNull();
  });

  it('fetchMyOrders pide con el JWT, normaliza estado y deduplica por token', async () => {
    const fetchFn = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        orders: [
          { id: 'o2', biz_id: 'biz-1', biz_name: 'Tacos Uno', status: 'preparing', total: 190, items: [], notes: '[citymap pago=efectivo tipo=pickup moneda=MXN token=tok-1 cliente=user-123]' },
          { id: 'o1', biz_id: 'biz-1', biz_name: 'Tacos Uno', status: 'new', total: 190, items: [], notes: '[citymap pago=efectivo tipo=pickup moneda=MXN token=tok-1 cliente=user-123]' },
          { id: 'o3', biz_id: 'biz-1', biz_name: 'Tacos Uno', status: 'delivered', total: 95, items: [], notes: null },
        ],
      }),
    }));
    const rows = await fetchMyOrders({ token: 'jwt-cliente', fetchFn });
    expect(fetchFn).toHaveBeenCalledWith('/api/delete-account?action=mis-pedidos', {
      headers: { Authorization: 'Bearer jwt-cliente' },
    });
    expect(rows.map((r) => r.id)).toEqual(['o2', 'o3']);
    expect(rows[0].status).toBe('en_preparacion');
    expect(rows[1].status).toBe('entregado');
    await expect(fetchMyOrders({ token: null, fetchFn })).rejects.toThrow();
  });
});

describe('mis pedidos: ruta consolidada ?action=mis-pedidos', () => {
  const originalFetch = globalThis.fetch;
  const originalEnv = { ...process.env };
  afterEach(() => {
    globalThis.fetch = originalFetch;
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  function mockRes() {
    const res = {
      statusCode: null, body: null, headers: {},
      setHeader(k, v) { this.headers[k] = v; },
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; },
      end() { return this; },
    };
    return res;
  }

  it('sin sesión responde 401 y no toca la base', async () => {
    const res = mockRes();
    await handler({ method: 'GET', headers: {} }, res);
    expect(res.statusCode).toBe(401);
  });

  it('devuelve solo los pedidos con el marcador exacto del usuario del JWT', async () => {
    process.env.VITE_SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key-de-prueba';
    const calls = [];
    globalThis.fetch = vi.fn(async (url) => {
      calls.push(String(url));
      if (String(url).includes('/auth/v1/user')) {
        return { ok: true, status: 200, json: async () => ({ id: 'user-123' }) };
      }
      if (String(url).includes('/rest/v1/menu_orders')) {
        return {
          ok: true, status: 200,
          json: async () => [
            { id: 'o1', biz_id: 'biz-1', status: 'preparing', total: 190, items: [], notes: '[citymap pago=efectivo tipo=pickup moneda=MXN token=t1 cliente=user-123]' },
            { id: 'o2', biz_id: 'biz-1', status: 'new', total: 95, items: [], notes: '[citymap pago=efectivo tipo=pickup moneda=MXN token=t2 cliente=user-1234]' },
            { id: 'o3', biz_id: 'biz-9', status: 'new', total: 50, items: [], notes: 'sin marcador' },
          ],
        };
      }
      if (String(url).includes('/rest/v1/businesses')) {
        return { ok: true, status: 200, json: async () => [{ id: 'biz-1', name: 'Tacos Uno', city_slug: 'guadalajara' }] };
      }
      throw new Error(`fetch inesperado: ${url}`);
    });
    const res = mockRes();
    await handler({ method: 'GET', headers: { authorization: 'Bearer jwt-cliente' } }, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.orders.map((o) => o.id)).toEqual(['o1']);
    expect(res.body.orders[0].biz_name).toBe('Tacos Uno');
    // La consulta acota por el marcador del uid del JWT y no pide
    // nombre/teléfono del cliente.
    const ordersCall = calls.find((u) => u.includes('/rest/v1/menu_orders'));
    expect(ordersCall).toContain(encodeURIComponent('*cliente=user-123*'));
    expect(ordersCall).not.toContain('customer_phone');
    expect(ordersCall).not.toContain('customer_name');
  });

  it('sin función nueva: se despacha desde delete-account (límite Hobby 12/12)', () => {
    const api = read('../../api/delete-account.js');
    expect(api).toContain("req.query?.action === 'mis-pedidos'");
    expect(api).toContain('handleMyOrders(req, res)');
  });

  it('orderCustomerUserId lee solo el marcador de la primera línea', () => {
    expect(orderCustomerUserId('[citymap pago=efectivo cliente=user-9]\nNota')).toBe('user-9');
    expect(orderCustomerUserId('cliente=user-9 sin marcador')).toBeNull();
    expect(orderCustomerUserId(null)).toBeNull();
  });
});

describe('mis pedidos: cableado en Mi Perfil', () => {
  it('Mi actividad ofrece «Mis pedidos» y abre el panel lazy con estado', () => {
    const account = read('../components/AccountView.jsx');
    expect(account).toContain('act: "my_orders"');
    expect(account).toContain('t("mis_pedidos", "Mis pedidos")');
    expect(account).toContain("lazyWithTimeout(() => import('./MyOrdersPanel.jsx'))");
    expect(account).toContain('else if (act === "my_orders") setShowMyOrders(true)');
    // Mi pedidos va antes que Mis Favoritos en Mi actividad.
    expect(account.indexOf('act: "my_orders"')).toBeLessThan(account.indexOf('act: "favs"'));

    const panel = read('../components/MyOrdersPanel.jsx');
    expect(panel).toContain('fetchMyOrders');
    expect(panel).toContain('statusLabel(order.status)');
    expect(panel).toContain("t('mis_pedidos_vacio_desc'");
    expect(panel).toContain('30000');
    // Solo lectura: el cliente no cambia estados desde aquí.
    expect(panel).not.toContain('updateOrderStatus');
  });

  it('en Mi Negocio el código define Pedidos, Clientes y Reservaciones antes que el resto', () => {
    const account = read('../components/AccountView.jsx');
    const pedidos = account.indexOf('act: `owner_orders_${b.id}`');
    const clientes = account.indexOf('act: `owner_customers_${b.id}`');
    const reservaciones = account.indexOf('act: `owner_res_${b.id}`');
    const estadisticas = account.indexOf('act: `owner_stats_${b.id}`');
    expect(pedidos).toBeGreaterThan(-1);
    expect(clientes).toBeGreaterThan(pedidos);
    expect(reservaciones).toBeGreaterThan(clientes);
    expect(estadisticas).toBeGreaterThan(reservaciones);
  });

  it('el checkout ya pasaba customerUserId y ahora el payload lo usa', () => {
    const cart = read('../components/store/CartDrawer.jsx');
    expect(cart).toContain('customerUserId,');
    const lib = read('../lib/menuOrders.js');
    expect(lib).toContain('cliente=${customerUserId}');
  });

  it('textos nuevos en ES y EN', () => {
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    ['mis_pedidos', 'mis_pedidos_vacio', 'mis_pedidos_vacio_desc', 'mis_pedidos_error']
      .forEach((key) => {
        expect(es).toContain(`"${key}"`);
        expect(en).toContain(`"${key}"`);
      });
  });
});
