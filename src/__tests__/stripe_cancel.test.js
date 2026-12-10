import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';

// PLAN-E2 (9 dic 2026): cancelar la suscripción desde la app
// (acción 'cancel' en api/stripe-checkout.js + botón bajo
// «Tu plan actual» en /negocios). Vive en el endpoint del checkout para
// no superar el límite de 12 funciones serverless del plan Hobby.
// La cancelación es al final del periodo pagado: el negocio conserva su
// plan hasta entonces y después el webhook lo baja a Gratuito (PLAN-E1).
const { getUserMock, maybeSingleMock, retrieveMock, updateMock } = vi.hoisted(() => ({
  getUserMock: vi.fn(),
  maybeSingleMock: vi.fn(),
  retrieveMock: vi.fn(),
  updateMock: vi.fn(),
}));

let lastCancelUpdatePayload = null;
let lastCancelEqArgs = null;

vi.mock('stripe', () => {
  function MockStripe() {
    this.subscriptions = { retrieve: retrieveMock, update: updateMock };
  }
  return { default: MockStripe };
});

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn((_url, key) => {
    if (key === 'anon-key') return { auth: { getUser: getUserMock } };
    return {
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: maybeSingleMock }) }),
        update: (payload) => {
          lastCancelUpdatePayload = payload;
          return {
            eq: (col, val) => {
              lastCancelEqArgs = [col, val];
              return Promise.resolve({ error: null });
            },
          };
        },
      }),
    };
  }),
}));

import handler from '../../api/stripe-checkout.js';

function mockRes() {
  const res = {};
  res.setHeader = vi.fn();
  res.status = vi.fn((code) => { res.statusCode = code; return res; });
  res.json = vi.fn((body) => { res.body = body; return res; });
  res.end = vi.fn();
  return res;
}

function post(body, headers = { authorization: 'Bearer valid-token' }) {
  return { method: 'POST', body, headers };
}

const OWNER_USER = { id: 'user-1', email: 'owner@test.com', app_metadata: {} };
const ACTIVE_SUB = {
  id: 'sub_123',
  status: 'active',
  cancel_at_period_end: false,
  current_period_end: 1790000000,
};

beforeEach(() => {
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_123');
  vi.stubEnv('VITE_SUPABASE_URL', 'https://test.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
  getUserMock.mockReset();
  maybeSingleMock.mockReset();
  retrieveMock.mockReset();
  updateMock.mockReset();
  lastCancelUpdatePayload = null;
  lastCancelEqArgs = null;
  getUserMock.mockResolvedValue({ data: { user: OWNER_USER }, error: null });
  maybeSingleMock.mockResolvedValue({
    data: { owner_id: 'user-1', stripe_subscription_id: 'sub_123', plan: 'pro' },
    error: null,
  });
  retrieveMock.mockResolvedValue({ ...ACTIVE_SUB });
  updateMock.mockResolvedValue({ ...ACTIVE_SUB, cancel_at_period_end: true });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('stripe cancel: cancelar al final del periodo (PLAN-E2)', () => {
  it('cancela al final del periodo y devuelve la fecha de fin', async () => {
    const res = mockRes();
    await handler(post({ action: 'cancel', biz_id: 'b1' }), res);
    expect(res.statusCode).toBe(200);
    expect(updateMock).toHaveBeenCalledWith('sub_123', { cancel_at_period_end: true });
    expect(res.body).toEqual({ canceled: true, already_canceled: false, current_period_end: 1790000000 });
    // La base se marca de inmediato (sin esperar al webhook).
    expect(lastCancelUpdatePayload).toEqual({ plan_status: 'canceling' });
    expect(lastCancelEqArgs).toEqual(['id', 'b1']);
  });

  it('no vuelve a cancelar si ya estaba programada (idempotente)', async () => {
    retrieveMock.mockResolvedValue({ ...ACTIVE_SUB, cancel_at_period_end: true });
    const res = mockRes();
    await handler(post({ action: 'cancel', biz_id: 'b1' }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.already_canceled).toBe(true);
    expect(res.body.current_period_end).toBe(1790000000);
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('rechaza cancelar una suscripción ya cancelada', async () => {
    retrieveMock.mockResolvedValue({ ...ACTIVE_SUB, status: 'canceled' });
    const res = mockRes();
    await handler(post({ action: 'cancel', biz_id: 'b1' }), res);
    expect(res.statusCode).toBe(400);
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('rechaza sin suscripción en Stripe (planes puestos a mano)', async () => {
    maybeSingleMock.mockResolvedValue({
      data: { owner_id: 'user-1', stripe_subscription_id: null, plan: 'elite' },
      error: null,
    });
    const res = mockRes();
    await handler(post({ action: 'cancel', biz_id: 'b1' }), res);
    expect(res.statusCode).toBe(400);
    expect(retrieveMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('si la suscripción ya no existe en Stripe, baja el plan a free', async () => {
    const gone = new Error('No such subscription');
    gone.statusCode = 404;
    gone.code = 'resource_missing';
    retrieveMock.mockRejectedValue(gone);
    const res = mockRes();
    await handler(post({ action: 'cancel', biz_id: 'b1' }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.already_gone).toBe(true);
    expect(lastCancelUpdatePayload).toEqual({ plan: 'free', plan_status: 'canceled' });
  });

  it('returns 401 without a token and never touches Stripe', async () => {
    const res = mockRes();
    await handler(post({ action: 'cancel', biz_id: 'b1' }, {}), res);
    expect(res.statusCode).toBe(401);
    expect(retrieveMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('returns 403 when the caller does not own the business', async () => {
    maybeSingleMock.mockResolvedValueOnce({
      data: { owner_id: 'other-user', stripe_subscription_id: 'sub_123', plan: 'pro' },
      error: null,
    });
    const res = mockRes();
    await handler(post({ action: 'cancel', biz_id: 'b1' }), res);
    expect(res.statusCode).toBe(403);
    expect(retrieveMock).not.toHaveBeenCalled();
  });

  it('returns 404 when the business does not exist', async () => {
    maybeSingleMock.mockResolvedValueOnce({ data: null, error: null });
    const res = mockRes();
    await handler(post({ action: 'cancel', biz_id: 'b1' }), res);
    expect(res.statusCode).toBe(404);
    expect(retrieveMock).not.toHaveBeenCalled();
  });
});

describe('stripe cancel: el botón vive en /negocios bajo «Tu plan actual»', () => {
  const src = fs.readFileSync(new URL('../../src/components/BusinessLanding.jsx', import.meta.url), 'utf8');

  it('la tarjeta del plan actual muestra «Cancelar suscripción» solo con suscripción en Stripe', () => {
    expect(src).toContain('cuenta_cancelar_suscripcion');
    expect(src).toContain("biz?.stripe_subscription_id");
    expect(src).toContain('/api/stripe-checkout');
    expect(src).toContain("action: \"cancel\"");
  });

  it('si ya se cancela al final del periodo, se muestra el aviso en vez del botón', () => {
    expect(src).toContain("plan_status === \"canceling\"");
    expect(src).toContain('cuenta_cancelada_periodo');
  });
});
