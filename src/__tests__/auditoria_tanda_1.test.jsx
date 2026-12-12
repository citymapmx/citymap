import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { formatMenuAmount } from '../lib/menuPricing.js';
import { buildWhatsAppMessage, whatsappNumberForCountry } from '../lib/storeUtils.js';
import { computeReviewStats } from '../lib/reviewStats.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const items = [
  { id: 'i1', quantity: 1, unitTotal: 12.95, product: { name: 'Sándwich', cat_name: 'Comida' }, selectedOptions: [], specialInstructions: '' },
];

describe('auditoría 12 dic · tanda 1', () => {
  it('precio del menú exacto, sin redondear centavos', () => {
    expect(formatMenuAmount(12.95)).toBe('$12.95');
    expect(formatMenuAmount(129)).toBe('$129');
    const src = read('../components/store/BusinessStore.jsx');
    expect(src).toContain('formatMenuAmount(priceInfo.amount)');
    expect(src).not.toContain('Number(priceInfo.amount).toFixed(0)');
    expect(src).not.toContain('Number(product.old_price).toFixed(0)');
  });

  it('checkout USD dice USD, no MXN; MXN sigue igual', () => {
    const usd = buildWhatsAppMessage(items, { name: 'Katz' }, 'Ana', 'pickup', '', '', 'efectivo', 'USD');
    expect(usd).toContain('TOTAL A PAGAR: $12.95 USD');
    expect(usd).not.toContain('MXN');
    const mxn = buildWhatsAppMessage(items, { name: 'KAVA' }, 'Ana', 'pickup', '', '', 'efectivo');
    expect(mxn).toContain('TOTAL A PAGAR: $12.95 MXN');
    const cart = read('../components/store/CartDrawer.jsx');
    expect(cart).toContain('currencyForCity(business?.city_slug, cities || [])');
    expect(cart).toContain('whatsappNumberForCountry(business.whatsapp');
    expect(cart).not.toContain("'52' + waNumber");
  });

  it('prefijo WhatsApp por país, sin forzar 52 al extranjero', () => {
    expect(whatsappNumberForCountry('3112000000', 'mx')).toBe('523112000000');
    expect(whatsappNumberForCountry('+52 311 200 0000', 'mx')).toBe('523112000000');
    expect(whatsappNumberForCountry('2125550147', 'us')).toBe('12125550147');
    expect(whatsappNumberForCountry('+1 212 555 0147', 'us')).toBe('12125550147');
    expect(whatsappNumberForCountry('612345678', 'es')).toBe('34612345678');
    expect(whatsappNumberForCountry('0612345678', 'fr')).toBe('330612345678');
  });

  it('GPS detectar ciudad: sin ciudad no adivina Tepic y Nominatim tiene timeout', () => {
    const src = read('../hooks/useGeolocation.js');
    expect(src).not.toContain('|| "Tepic"');
    expect(src).toContain('AbortController');
    expect(src).toContain('nominatimCtrl.abort()');
    expect(src).toContain('cities.some(c => c.slug === slug)');
    expect(src).toContain('cities.some(c => c.slug === closestSlug)');
  });

  it('escrituras no anuncian éxito falso: patch/del lanzan con []', () => {
    const src = read('../lib/supabase.js');
    expect(src).toContain('No se guardó el cambio');
    expect(src).toContain('No se borró');
    expect(src.match(/Array\.isArray\(d\) && d\.length === 0/g)).toHaveLength(2);
  });

  it('reseña no pisa el rating si la relectura falla o trae el tope', () => {
    const nueva = { user_id: 'u1', text: 'Muy bueno', stars: 5 };
    expect(computeReviewStats(null, nueva)).toBeNull();
    expect(computeReviewStats(Array.from({ length: 100 }, () => ({ stars: 4 })), nueva)).toBeNull();
    expect(computeReviewStats([{ user_id: 'u2', text: 'Bien', stars: 4 }], nueva)).toEqual({ avg: 4.5, count: 2 });
    expect(computeReviewStats([], nueva)).toEqual({ avg: 5, count: 1 });
    const app = read('../App.jsx');
    expect(app).toContain('getBusinessReviews(bizId).catch(() => null)');
    expect(app).toContain('getExperienceReviews(expId).catch(() => null)');
    expect(app).toContain('if (stats) await dbService.updateBusinessStats');
    // Seguridad en base: experiences ya no se actualiza desde el
    // cliente (trigger en base); queda la actualización local.
    expect(app).not.toContain('dbService.updateExperienceStats');
    expect(app).toContain('setExperiences(prev => prev.map(e => e.id === expId ? { ...e, rating: avg, review_count: count } : e))');
  });
});
