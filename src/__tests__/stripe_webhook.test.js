import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

// PLAN-E1 (9 dic 2026): cancelar la suscripción debe bajar el plan a
// Gratuito. Antes el webhook solo escribía plan_status y nada en la app
// lo leía, así que el plan de pago quedaba para siempre.
const { constructEventMock } = vi.hoisted(() => ({
  constructEventMock: vi.fn(),
}));

let lastUpdatePayload = null;
let lastEqArgs = null;

vi.mock('stripe', () => {
  function MockStripe() {
    this.webhooks = { constructEvent: constructEventMock };
  }
  return { default: MockStripe };
});

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: () => ({
      update: (payload) => {
        lastUpdatePayload = payload;
        return {
          eq: (col, val) => {
            lastEqArgs = [col, val];
            return Promise.resolve({ error: null });
          },
        };
      },
    }),
  })),
}));

import handler from '../../api/stripe-webhook.js';

function mockRes() {
  const res = {};
  res.status = vi.fn((code) => { res.statusCode = code; return res; });
  res.send = vi.fn((body) => { res.body = body; return res; });
  res.json = vi.fn((body) => { res.body = body; return res; });
  return res;
}

function webhookReq(event) {
  // constructEvent es síncrono en la API real de Stripe (el handler no
  // lleva await): el mock debe devolver el evento, no una promesa.
  constructEventMock.mockReturnValue(event);
  return {
    method: 'POST',
    headers: { 'stripe-signature': 'sig_test' },
    [Symbol.asyncIterator]: async function* () { yield Buffer.from('{}'); },
  };
}

const CUSTOMER = 'cus_123';

beforeEach(() => {
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_123');
  vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'whsec_test');
  vi.stubEnv('VITE_SUPABASE_URL', 'https://test.supabase.co');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
  constructEventMock.mockReset();
  lastUpdatePayload = null;
  lastEqArgs = null;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function handle(event) {
  const res = mockRes();
  await handler(webhookReq(event), res);
  expect(res.statusCode).toBeUndefined();
  expect(res.body).toEqual({ received: true });
  expect(lastEqArgs).toEqual(['stripe_customer_id', CUSTOMER]);
  return lastUpdatePayload;
}

describe('stripe webhook: cancelar baja el plan (PLAN-E1)', () => {
  it('customer.subscription.deleted baja el plan a free y marca canceled', async () => {
    const payload = await handle({
      type: 'customer.subscription.deleted',
      data: { object: { customer: CUSTOMER, status: 'canceled' } },
    });
    expect(payload).toEqual({ plan: 'free', plan_status: 'canceled' });
  });

  it('customer.subscription.updated con status canceled baja el plan a free', async () => {
    const payload = await handle({
      type: 'customer.subscription.updated',
      data: { object: { customer: CUSTOMER, status: 'canceled', cancel_at_period_end: false } },
    });
    expect(payload).toEqual({ plan: 'free', plan_status: 'canceled' });
  });

  it('updated con active y cancel_at_period_end marca canceling sin tocar el plan', async () => {
    const payload = await handle({
      type: 'customer.subscription.updated',
      data: { object: { customer: CUSTOMER, status: 'active', cancel_at_period_end: true } },
    });
    expect(payload).toEqual({ plan_status: 'canceling' });
    expect(payload.plan).toBeUndefined();
  });

  it('updated con active sin cancelación pendiente sigue active sin tocar el plan', async () => {
    const payload = await handle({
      type: 'customer.subscription.updated',
      data: { object: { customer: CUSTOMER, status: 'active', cancel_at_period_end: false } },
    });
    expect(payload).toEqual({ plan_status: 'active' });
    expect(payload.plan).toBeUndefined();
  });

  it('updated con trialing sigue active (la prueba no es un vencimiento)', async () => {
    const payload = await handle({
      type: 'customer.subscription.updated',
      data: { object: { customer: CUSTOMER, status: 'trialing', cancel_at_period_end: false } },
    });
    expect(payload).toEqual({ plan_status: 'active' });
  });

  it('updated con past_due solo marca el estado, el plan se mantiene', async () => {
    const payload = await handle({
      type: 'customer.subscription.updated',
      data: { object: { customer: CUSTOMER, status: 'past_due', cancel_at_period_end: false } },
    });
    expect(payload).toEqual({ plan_status: 'past_due' });
    expect(payload.plan).toBeUndefined();
  });

  it('no borra los IDs de Stripe al bajar el plan (son la marca anti-prueba)', async () => {
    const payload = await handle({
      type: 'customer.subscription.deleted',
      data: { object: { customer: CUSTOMER, status: 'canceled' } },
    });
    expect(payload).not.toHaveProperty('stripe_customer_id');
    expect(payload).not.toHaveProperty('stripe_subscription_id');
  });
});
