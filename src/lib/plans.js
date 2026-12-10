// Reglas de los planes de negocio (compartidas por BusinessLanding,
// PlanPaymentModal y sus tests).
// El servidor aplica la misma regla en la sesión de Stripe
// (trial_period_days en api/stripe-checkout.js).
export const TRIAL_DAYS = 7;

// Prueba gratis: los tres planes de pago, en mensual Y en anual
// (15 nov 2026). El servidor además niega la prueba si el negocio ya
// tuvo una suscripción (anti-repetición, ver stripe-checkout.js).
export const isTrialSelection = (planKey, billing) => ['pro', 'elite', 'fideliza'].includes(planKey) && (billing === 'monthly' || billing === 'annual');

// ¿Este negocio ya tuvo una suscripción de Stripe? Es la misma marca
// que lee el servidor para negar la prueba (stripe_customer_id o
// stripe_subscription_id, que el webhook escribe al completarse el
// primer checkout). La prueba prometida por el modal debe ser la que el
// servidor va a dar (PLAN-E4, 9 dic 2026): si ya tuvo suscripción, el
// modal no promete los 7 días gratis.
export const hadStripeSubscription = (biz) => Boolean(biz?.stripe_customer_id || biz?.stripe_subscription_id);
export const isTrialEligible = (planKey, billing, biz) => isTrialSelection(planKey, billing) && !hadStripeSubscription(biz);
