import { describe, expect, it } from 'vitest';
import { isTrialSelection, isTrialEligible, hadStripeSubscription } from '../lib/plans.js';

// La prueba gratis de 7 días es la regla que usan /negocios (BusinessLanding,
// nota bajo el precio y FAQ) y el modal de pago (PlanPaymentModal). La antigua
// página de planes (PlansPage) se eliminó el 10 nov 2026: /negocios es ahora
// LA página de planes y el pago vive en PlanPaymentModal.
describe('reglas de la prueba gratis de los planes', () => {
  it('ofrece 7 días gratis en los tres planes de pago, en mensual y en anual', () => {
    for (const key of ['pro', 'elite', 'fideliza']) {
      expect(isTrialSelection(key, 'monthly')).toBe(true);
      expect(isTrialSelection(key, 'annual')).toBe(true);
    }
    expect(isTrialSelection('free', 'monthly')).toBe(false);
    expect(isTrialSelection('free', 'annual')).toBe(false);
  });
});

// PLAN-E4 (9 dic 2026): el modal solo promete la prueba si el servidor la
// va a dar. Un negocio que ya tuvo suscripción de Stripe no recibe otra
// prueba (el servidor pone trialDays = 0), así que el modal no debe
// prometer «7 días gratis» en ese caso.
describe('elegibilidad real de la prueba gratis (servidor)', () => {
  it('hadStripeSubscription lee la misma marca que el servidor', () => {
    expect(hadStripeSubscription({ stripe_customer_id: 'cus_1' })).toBe(true);
    expect(hadStripeSubscription({ stripe_subscription_id: 'sub_1' })).toBe(true);
    expect(hadStripeSubscription({ stripe_customer_id: 'cus_1', stripe_subscription_id: 'sub_1' })).toBe(true);
    expect(hadStripeSubscription({ stripe_customer_id: null, stripe_subscription_id: null })).toBe(false);
    expect(hadStripeSubscription({})).toBe(false);
    expect(hadStripeSubscription(null)).toBe(false);
    expect(hadStripeSubscription(undefined)).toBe(false);
  });

  it('negocio nuevo: la prueba aplica en los tres planes de pago', () => {
    const fresh = { stripe_customer_id: null, stripe_subscription_id: null };
    for (const key of ['pro', 'elite', 'fideliza']) {
      expect(isTrialEligible(key, 'monthly', fresh)).toBe(true);
      expect(isTrialEligible(key, 'annual', fresh)).toBe(true);
    }
    expect(isTrialEligible('pro', 'monthly', null)).toBe(true);
    expect(isTrialEligible('pro', 'monthly', undefined)).toBe(true);
    expect(isTrialEligible('free', 'monthly', fresh)).toBe(false);
  });

  it('negocio que ya tuvo suscripción: sin prueba, aunque el plan sea de pago', () => {
    const used = { stripe_customer_id: 'cus_1', stripe_subscription_id: 'sub_1' };
    for (const key of ['pro', 'elite', 'fideliza']) {
      expect(isTrialEligible(key, 'monthly', used)).toBe(false);
      expect(isTrialEligible(key, 'annual', used)).toBe(false);
    }
    // Basta con uno de los dos IDs para perder la prueba.
    expect(isTrialEligible('pro', 'monthly', { stripe_customer_id: 'cus_1' })).toBe(false);
    expect(isTrialEligible('pro', 'monthly', { stripe_subscription_id: 'sub_1' })).toBe(false);
  });
});
