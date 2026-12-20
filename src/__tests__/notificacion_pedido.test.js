import fs from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
// send-notification.js importa firebase-admin: se simula como en reserva.
const mocks = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock('firebase-admin/app', () => ({ getApps: () => [{}], initializeApp: vi.fn(), cert: vi.fn() }));
vi.mock('firebase-admin/messaging', () => ({ getMessaging: () => ({ sendEachForMulticast: mocks.send }) }));
import {
  buildOrderMessage,
  countRecentOrderNotifications,
  isDuplicateOrderNotification,
  notifyOrder,
  orderRecipients,
  ORDER_NOTIFICATION_HOURLY_CAP,
  ORDER_NOTIFICATION_TYPE,
} from '../lib/orderNotifications.js';

const OWNER_ID = '431c8b4a-83e3-4ca3-ac85-7c0d8730da3b';
const ADMIN_ID = 'b414890a-6ed8-4c9b-8c28-f4874051671a';
const CLIENT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const BIZ_ID = 'dc66830f-b566-4ed8-bdb8-b09d3f566f59';
const ORDER_ID = '9c8f2766-ca61-4f6a-b333-87ae2230b45b';
const CLIENT_TOKEN = '123e4567-e89b-42d3-a456-426614174000';

const BIZ = {
  id: BIZ_ID,
  name: 'Carrito La Paz',
  slug: 'tepic-carrito-la-paz',
  owner_id: OWNER_ID,
  user_id: null,
  logo_url: 'https://cdn.example.com/carrito.jpg',
  banner_url: null,
  photos: [],
};

const freshOrder = (overrides = {}) => ({
  id: ORDER_ID,
  biz_id: BIZ_ID,
  customer_phone: '3117407811',
  total: 210,
  order_type: 'pickup',
  notes: `[citymap pago=efectivo tipo=pickup moneda=MXN token=${CLIENT_TOKEN}]`,
  status: 'new',
  folio: 1,
  created_at: new Date().toISOString(),
  ...overrides,
});

const ABSOLUTE_LINK = 'https://citymap.mx/mipanel';
const BODY = 'Folio #1 · $210 MXN · Para recoger';

describe('aviso pedido: payload del aviso', () => {
  it('lleva folio, total y recoger, con imagen y enlace a /mipanel, sin teléfono', () => {
    const built = buildOrderMessage({ order: freshOrder(), business: BIZ });
    expect(built).toEqual({
      title: 'Nuevo pedido en Carrito La Paz',
      body: BODY,
      deepLink: '/mipanel',
      imageUrl: 'https://cdn.example.com/carrito.jpg',
    });
    expect(built.body).not.toContain('3117407811');
  });
  it('domicilio y comer en el lugar se nombran bien', () => {
    expect(buildOrderMessage({ order: freshOrder({ order_type: 'delivery' }), business: BIZ }).body)
      .toContain('Entrega a domicilio');
    expect(buildOrderMessage({
      order: freshOrder({ notes: `[citymap tipo=dinein moneda=USD token=${CLIENT_TOKEN}]`, total: 12.5 }),
      business: BIZ,
    }).body).toBe('Folio #1 · $12.50 USD · Comer en el lugar');
  });
  it('sin imagen del negocio no lleva imageUrl (el aviso se manda igual)', () => {
    const built = buildOrderMessage({ order: freshOrder(), business: { ...BIZ, logo_url: null } });
    expect(built.imageUrl).toBeUndefined();
  });
});

describe('aviso pedido: destinatarios', () => {
  it('con dueño avisa solo al dueño, aunque él mismo haya pedido', () => {
    expect(orderRecipients({ ownerId: OWNER_ID, adminIds: [ADMIN_ID] })).toEqual([OWNER_ID]);
  });
  it('sin dueño avisa a los admins sin repetidos', () => {
    expect(orderRecipients({ ownerId: null, adminIds: [ADMIN_ID, ADMIN_ID, null] })).toEqual([ADMIN_ID]);
  });
});

describe('aviso pedido: anti-duplicados y tope', () => {
  it('mismo aviso en ventana es duplicado; otro folio no', () => {
    const since = new Date(Date.now() - 30 * 60000).toISOString();
    const rows = [{
      user_id: OWNER_ID, type: ORDER_NOTIFICATION_TYPE, title: 'Nuevo pedido en Carrito La Paz',
      deep_link: ABSOLUTE_LINK, body: BODY, created_at: new Date().toISOString(),
    }];
    expect(isDuplicateOrderNotification(rows, OWNER_ID, ABSOLUTE_LINK, BODY, since)).toBe(true);
    expect(isDuplicateOrderNotification(rows, OWNER_ID, ABSOLUTE_LINK, 'Folio #2 · $210 MXN · Para recoger', since)).toBe(false);
    expect(countRecentOrderNotifications(rows, 'Nuevo pedido en Carrito La Paz', since)).toBe(1);
  });
});

describe('aviso pedido: disparo desde el cliente', () => {
  it('manda pedido:true con negocio, token y teléfono, con keepalive si se pide', async () => {
    const fetchSpy = vi.fn(async () => ({ ok: true, status: 200 }));
    vi.stubGlobal('fetch', fetchSpy);
    await expect(notifyOrder({
      bizId: BIZ_ID, clientToken: CLIENT_TOKEN, clientPhone: '311 740 7811', token: 'jwt', keepalive: true,
    })).resolves.toBe(true);
    const [url, opts] = fetchSpy.mock.calls[0];
    expect(url).toContain('/api/send-notification');
    expect(opts.keepalive).toBe(true);
    expect(opts.headers.Authorization).toBe('Bearer jwt');
    expect(JSON.parse(opts.body)).toEqual({
      pedido: true, bizId: BIZ_ID, clientToken: CLIENT_TOKEN, clientPhone: '3117407811',
    });
  });
  it('si el fetch falla devuelve false y queda en consola (nunca lanza)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('red caída'); }));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(notifyOrder({ bizId: BIZ_ID, clientPhone: '3117407811' })).resolves.toBe(false);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

// ── Modo aviso de pedido en api/send-notification.js (fetch simulado) ──

const makeRes = () => {
  const res = {
    statusCode: null,
    body: null,
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(o) { this.body = o; return this; },
    end() { return this; },
  };
  return res;
};

let handler;
let sendCalls;
let mockOrders;
let mockBiz;
let mockAdminProfiles;
let mockAuthUsers;
let mockRecentNotifs;
let authUser;

const req = ({ jwt = false, body = {} } = {}) => ({
  method: 'POST',
  query: {},
  headers: jwt ? { authorization: 'Bearer test-jwt' } : {},
  body: { pedido: true, bizId: BIZ_ID, clientToken: CLIENT_TOKEN, clientPhone: '3117407811', ...body },
});

beforeEach(async () => {
  vi.resetModules();
  vi.stubEnv('CRON_SECRET', 'test-cron-secret');
  vi.stubEnv('ADMIN_EMAILS', 'jgarana18@gmail.com');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-service-key');
  vi.stubEnv('VITE_SUPABASE_URL', 'https://dpkjxhjkzdlkvyotoeai.supabase.co');
  mockOrders = [freshOrder()];
  mockBiz = [BIZ];
  mockAdminProfiles = [];
  mockAuthUsers = [{ id: ADMIN_ID, email: 'jgarana18@gmail.com', app_metadata: {} }];
  mockRecentNotifs = [];
  authUser = { id: CLIENT_ID, email: 'ana@example.com', email_confirmed_at: '2025-01-01T00:00:00Z', app_metadata: {} };
  sendCalls = [];
  vi.stubGlobal('fetch', vi.fn(async (url, opts) => {
    const u = String(url);
    if (u.includes('/auth/v1/admin/users')) {
      return { ok: true, json: async () => ({ users: mockAuthUsers, next_page: null }) };
    }
    if (u.includes('/auth/v1/user')) {
      return authUser ? { ok: true, json: async () => authUser } : { ok: false, json: async () => ({}) };
    }
    if (u.includes('/rest/v1/menu_orders')) return { ok: true, json: async () => mockOrders };
    if (u.includes('/rest/v1/businesses')) return { ok: true, json: async () => mockBiz };
    if (u.includes('/rest/v1/profiles')) return { ok: true, json: async () => mockAdminProfiles };
    if (u.includes('/rest/v1/notifications') && opts?.method === 'POST') {
      const rows = JSON.parse(opts?.body || '[]');
      for (const row of rows) sendCalls.push({ url: u, body: row });
      return { ok: true, json: async () => [] };
    }
    if (u.includes('/rest/v1/notifications')) return { ok: true, json: async () => mockRecentNotifs };
    if (u.includes('/rest/v1/push_tokens')) return { ok: true, json: async () => [] };
    throw new Error(`unexpected fetch ${url}`);
  }));
  handler = (await import('../../api/send-notification.js')).default;
});

describe('aviso pedido: modo aviso de pedido en api/send-notification.js', () => {
  it('un invitado (sin JWT) avisa al dueño con folio, imagen y /mipanel', async () => {
    const res = makeRes();
    await handler(req(), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.sent.map((s) => s.userId)).toEqual([OWNER_ID]);
    expect(sendCalls).toHaveLength(1);
    expect(sendCalls[0].body).toMatchObject({
      title: 'Nuevo pedido en Carrito La Paz',
      body: BODY,
      type: 'order',
      deep_link: ABSOLUTE_LINK,
    });
  });
  it('si el dueño pide en su propio negocio SÍ recibe el aviso', async () => {
    mockOrders = [freshOrder({
      notes: `[citymap tipo=pickup moneda=MXN token=${CLIENT_TOKEN} cliente=${OWNER_ID}]`,
    })];
    authUser = { id: OWNER_ID, email: 'dueno@example.com', email_confirmed_at: '2025-01-01T00:00:00Z', app_metadata: {} };
    const res = makeRes();
    await handler(req({ jwt: true }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.sent.map((s) => s.userId)).toEqual([OWNER_ID]);
  });
  it('sin dueño avisa a los admins', async () => {
    mockBiz = [{ ...BIZ, owner_id: null, user_id: null }];
    const res = makeRes();
    await handler(req(), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.sent.map((s) => s.userId)).toEqual([ADMIN_ID]);
  });
  it('un usuario que no hizo el pedido no puede disparar avisos (403)', async () => {
    mockOrders = [freshOrder({
      notes: `[citymap tipo=pickup moneda=MXN token=${CLIENT_TOKEN} cliente=${CLIENT_ID}]`,
    })];
    authUser = { id: 'ffffffff-ffff-4fff-8fff-ffffffffffff', email: 'otro@example.com', email_confirmed_at: '2025-01-01T00:00:00Z', app_metadata: {} };
    const res = makeRes();
    await handler(req({ jwt: true }), res);
    expect(res.statusCode).toBe(403);
    expect(sendCalls).toHaveLength(0);
  });
  it('teléfono equivocado o token equivocado no avisa (404)', async () => {
    const res = makeRes();
    await handler(req({ body: { clientPhone: '3110000000' } }), res);
    expect(res.statusCode).toBe(404);
    const res2 = makeRes();
    await handler(req({ body: { clientToken: '223e4567-e89b-42d3-a456-426614174000' } }), res2);
    expect(res2.statusCode).toBe(404);
    expect(sendCalls).toHaveLength(0);
  });
  it('un pedido viejo o ya entregado no avisa', async () => {
    mockOrders = [freshOrder({ created_at: new Date(Date.now() - 60 * 60000).toISOString() })];
    const res = makeRes();
    await handler(req(), res);
    expect(res.statusCode).toBe(400);
    mockOrders = [freshOrder({ status: 'delivered' })];
    const res2 = makeRes();
    await handler(req(), res2);
    expect(res2.statusCode).toBe(400);
    expect(sendCalls).toHaveLength(0);
  });
  it('el mismo aviso en 30 minutos se omite para el dueño', async () => {
    mockRecentNotifs = [{
      user_id: OWNER_ID, type: ORDER_NOTIFICATION_TYPE, title: 'Nuevo pedido en Carrito La Paz',
      deep_link: ABSOLUTE_LINK, body: BODY, created_at: new Date().toISOString(),
    }];
    const res = makeRes();
    await handler(req(), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.skipped).toBe(1);
    expect(sendCalls).toHaveLength(0);
  });
  it('tope por hora: con el tope alcanzado no avisa más', async () => {
    mockRecentNotifs = Array.from({ length: ORDER_NOTIFICATION_HOURLY_CAP }, (_, i) => ({
      user_id: OWNER_ID, type: ORDER_NOTIFICATION_TYPE, title: 'Nuevo pedido en Carrito La Paz',
      deep_link: ABSOLUTE_LINK, body: `Folio #${100 + i} · $100 MXN · Para recoger`,
      created_at: new Date().toISOString(),
    }));
    const res = makeRes();
    await handler(req(), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.capped).toBe(true);
    expect(sendCalls).toHaveLength(0);
  });
  it('sin bizId o teléfono devuelve 400', async () => {
    const res = makeRes();
    await handler(req({ body: { bizId: '' } }), res);
    expect(res.statusCode).toBe(400);
    const res2 = makeRes();
    await handler(req({ body: { clientPhone: '' } }), res2);
    expect(res2.statusCode).toBe(400);
    expect(sendCalls).toHaveLength(0);
  });
});

// ── Cableado (fuente) ───────────────────────────────────────────────────────

describe('aviso pedido: cableado (fuente)', () => {
  it('CartDrawer dispara notifyOrder tras guardar, con keepalive antes de WhatsApp', () => {
    const src = fs.readFileSync(new URL('../components/store/CartDrawer.jsx', import.meta.url), 'utf8');
    expect(src).toContain('notifyOrder');
    expect(src).toContain('keepalive: true');
    expect(src.indexOf('notifyOrder')).toBeLessThan(src.indexOf("window.open(url, '_blank')"));
  });
  it('el endpoint despacha el modo pedido antes del 401 de admin', () => {
    const src = fs.readFileSync(new URL('../../api/send-notification.js', import.meta.url), 'utf8');
    expect(src).toContain('reqBody.pedido === true');
    expect(src.indexOf('runOrderNotification(req, res, verifiedUserId)'))
      .toBeLessThan(src.indexOf("if (!isAuthorized)"));
  });
});
