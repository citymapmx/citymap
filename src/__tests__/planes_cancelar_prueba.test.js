import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { getBusinessPricing } from '../lib/businessPlans.js';

// PLAN-R2 (parte, 9 dic 2026): Bogotá y Tokio cobran en dólares, como
// Nueva York. Antes caían al default MXN por no tener rama propia.
describe('Bogotá y Tokio en dólares', () => {
  it('Colombia cobra en USD ($9.99/$19.99/$29.99, $99/$199/$299 al año)', () => {
    const co = getBusinessPricing('co');
    expect(co.currency).toBe('USD');
    expect(co.symbol).toBe('$');
    expect(co.proMonthly).toBe('$9.99');
    expect(co.eliteMonthly).toBe('$19.99');
    expect(co.fidelizaMonthly).toBe('$29.99');
    expect(co.proAnnual).toBe('$99');
    expect(co.eliteAnnual).toBe('$199');
    expect(co.fidelizaAnnual).toBe('$299');
  });

  it('Japón cobra en USD, igual que Colombia', () => {
    const jp = getBusinessPricing('jp');
    expect(jp.currency).toBe('USD');
    expect(jp.symbol).toBe('$');
    expect(jp.proMonthly).toBe('$9.99');
    expect(jp.eliteMonthly).toBe('$19.99');
    expect(jp.fidelizaMonthly).toBe('$29.99');
    expect(jp.proAnnual).toBe('$99');
    expect(jp.eliteAnnual).toBe('$199');
    expect(jp.fidelizaAnnual).toBe('$299');
  });

  it('los demás países no cambian', () => {
    const mx = getBusinessPricing('mx');
    expect(mx.currency).toBe('MXN');
    expect(mx.proMonthly).toBe('$99');
    expect(mx.eliteMonthly).toBe('$199');
    expect(mx.fidelizaMonthly).toBe('$299');
    expect(mx.proAnnual).toBe('$990');

    const es = getBusinessPricing('es');
    expect(es.currency).toBe('EUR');
    expect(es.proMonthly).toBe('9.99€');

    const us = getBusinessPricing('us');
    expect(us.currency).toBe('USD');
    expect(us.proMonthly).toBe('$9.99');
  });
});

// PLAN-E3 (9 dic 2026): el aviso de «Pago cancelado» nunca se mostraba.
// El regreso de Stripe iba a /precios?canceled=true y /precios redirigía
// a /negocios sin conservar el parámetro.
describe('aviso de pago cancelado (PLAN-E3)', () => {
  it('el checkout regresa directo a /negocios?canceled=true', () => {
    const src = fs.readFileSync(new URL('../../api/stripe-checkout.js', import.meta.url), 'utf8');
    expect(src).toContain('cancel_url: `${host}/negocios?canceled=true`');
    expect(src).not.toContain('/precios?canceled=true');
  });

  it('la redirección de /precios conserva la búsqueda', () => {
    const src = fs.readFileSync(new URL('../../src/router/AppRouter.jsx', import.meta.url), 'utf8');
    expect(src).toContain('pathname: "/negocios"');
    expect(src).toContain('search: location.search');
  });

  it('App sigue leyendo ?canceled=true para mostrar el aviso', () => {
    const src = fs.readFileSync(new URL('../../src/App.jsx', import.meta.url), 'utf8');
    expect(src).toContain(".get('canceled') === 'true'");
    expect(src).toContain('Pago cancelado. Tu plan no cambió.');
  });

  it('el aviso se dispara DESPUÉS de quitar el boot-splash (si no, no se ve)', () => {
    const src = fs.readFileSync(new URL('../../src/App.jsx', import.meta.url), 'utf8');
    // El toast vive 3 s y el boot-splash (z-index 9999999) lo tapa: el
    // aviso tiene que dispararse tras el remove, no al montar.
    const splashIdx = src.indexOf('getElementById("boot-splash")?.remove()');
    const toastIdx = src.indexOf("toast$('Pago cancelado. Tu plan no cambió.');");
    expect(splashIdx).toBeGreaterThan(-1);
    expect(toastIdx).toBeGreaterThan(splashIdx);
  });
});

// PLAN-E4 (9 dic 2026): el modal promete la prueba solo si aplica.
describe('el modal de pago no promete la prueba cuando no aplica (PLAN-E4)', () => {
  it('usa la elegibilidad real (con el dato de Stripe del negocio)', () => {
    const src = fs.readFileSync(new URL('../../src/components/PlanPaymentModal.jsx', import.meta.url), 'utf8');
    expect(src).toContain('isTrialEligible');
    expect(src).toContain('isTrialEligible(selectedPlan?.plan?.key, selectedPlan?.billing, biz)');
    expect(src).not.toContain('isTrialSelection(');
    // La marca de Stripe vive en plans.js (hadStripeSubscription), que
    // es la misma que lee el servidor para negar la prueba.
    const plansSrc = fs.readFileSync(new URL('../../src/lib/plans.js', import.meta.url), 'utf8');
    expect(plansSrc).toContain('stripe_customer_id');
    expect(plansSrc).toContain('stripe_subscription_id');
  });
});
