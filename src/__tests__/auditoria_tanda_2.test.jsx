import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { cityDateParts, wrapSlotTime, formatClock12 } from '../lib/bookingTime.js';
import { shouldShowRating, displayRating } from '../lib/googleRatings.js';
import { isSafeUrl, sanitizeStyle } from '../components/admin/blogSanitizer.js';
import { searchMatches } from '../lib/utils.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('auditoría 12 dic · tanda 2', () => {
  it('tope 1.000 filas: getAll pagina y se usa en selector, admin, dueño y menús cercanos', () => {
    const sb = read('../lib/supabase.js');
    expect(sb).toContain('async getAll(table, params = "")');
    expect(sb).toContain('limit=1000&offset=${offset}');
    expect(read('../components/CountryPickerDropdown.jsx')).toContain('sb.getAll("businesses"');
    const admin = read('../components/AdminPanel.jsx');
    expect(admin).toContain('sb.getAll("businesses"');
    // 13 dic 2026: la actividad pagina en paralelo especulativo
    // (fetchAnalyticsPages, rondas de 4) en vez de en serie; el
    // orden y el tamaño de página se conservan.
    expect(admin).toContain('fetchAnalyticsPages((offset, limit) =>');
    expect(admin).toContain('order=created_at.asc,id.asc&limit=${limit}&offset=${offset}');
    expect(read('../services/dbService.js')).toContain('sb.getAll("analytics"');
    const landing = read('../components/store/NoMenuLanding.jsx');
    expect(landing).toContain('store_products!inner(id)');
    expect(landing).not.toContain("sb.get('store_categories', '?select=business_id,store_products(id)')");
  });

  it('reservas: select mínimo, sin 25:00 y hoy en hora de la ciudad', () => {
    const src = read('../components/BookingModal.jsx');
    // Seguridad en base: la capacidad va por RPC reservation_slots;
    // el select mínimo queda solo como fallback en el helper.
    expect(src).toContain('fetchReservationSlots(sb, biz.id, date)');
    expect(read('../lib/reservationSlots.js')).toContain('?select=time,status,service&biz_id=');
    expect(src).toContain('wrapSlotTime(m)');
    expect(src).toContain('cityDateParts(CITY_TZ[biz.city_slug]');
    expect(wrapSlotTime(25 * 60)).toBe('01:00');
    expect(wrapSlotTime(1440)).toBe('00:00');
    expect(formatClock12('25:00')).toBe('1:00 a.m.');
    expect(formatClock12('18:30')).toBe('6:30 p.m.');
    // 2026-12-13T05:30Z = 12 dic 23:30 en Guadalajara (UTC-6)
    const parts = cityDateParts('America/Mexico_City', Date.parse('2026-12-13T05:30:00Z'));
    expect(parts.date).toBe('2026-12-12');
    expect(parts.minutes).toBe(23 * 60 + 30);
  });

  it('rating: una reseña CityMap sí se muestra; sin reseñas no; Google tal cual', () => {
    expect(shouldShowRating(displayRating({ rating: 5, review_count: 1 }, null))).toBe(true);
    expect(shouldShowRating(displayRating({ rating: 5, review_count: 0 }, null))).toBe(false);
    expect(shouldShowRating(displayRating({ rating: 4.5, review_count: 2 }, null))).toBe(true);
    expect(shouldShowRating({ rating: 5, count: 1, source: 'google' })).toBe(true);
    const detail = read('../views/DetailView.jsx');
    // 14 dic 2026: ese literal vivía en el cálculo de la medalla
    // de nivel junto al nombre, ya quitada; el rating de la ficha
    // sigue saliendo de displayRating/shouldShowRating.
    expect(detail).toContain('const disp = displayRating(business, googleRatings, bizReviews)');
    expect(detail).toContain('shouldShowRating(disp)');
    expect(detail).not.toContain('getBizTier');
    expect(detail).not.toContain('business.reviews_count');
    expect(detail).not.toContain('business.rating || 5');
    expect(read('../components/cards/BusinessCard.jsx')).toContain('shouldShowRating(disp)');
  });

  it('JSON-LD sin Review vacía ni 5 inventado', () => {
    const seo = read('../hooks/useAppSEO.js');
    expect(seo).toContain('const realReviews');
    expect(seo).not.toContain('String(r.rating || 5)');
    const og = read('../../api/og.js');
    expect(og).toContain('Number(r.stars) > 0');
    expect(og).not.toContain('String(r.stars || 5)');
  });

  it('buscadores de menú y Revista sin acentos y con descripción', () => {
    expect(searchMatches('guia', 'Guía de la ciudad', '')).toBe(true);
    expect(searchMatches('mole', 'Platillo', 'con mole poblano')).toBe(true);
    expect(read('../components/store/BusinessStore.jsx')).toContain('searchMatches(searchLower, p.name, p.description)');
    expect(read('../components/TripsView.jsx')).toContain('searchMatches(searchQ,');
  });

  it('admin confirma borrados; enlaces markdown y estilos seguros', () => {
    expect(read('../components/admin/AdminPromosTab.jsx')).toContain('confirm("¿Seguro que quieres borrar esta promo?")');
    expect(read('../components/admin/AdminRafflesTab.jsx')).toContain('confirm("¿Seguro que quieres borrar este sorteo?")');
    expect(read('../components/admin/AdminCitiesTab.jsx')).toContain('confirm("¿Quitar la foto de esta ciudad?")');
    expect(isSafeUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeUrl('//evil.example/x')).toBe(false);
    expect(isSafeUrl('https://citymap.mx')).toBe(true);
    expect(isSafeUrl('/guadalajara')).toBe(true);
    expect(sanitizeStyle('position:fixed;inset:0;color:red;background:url(javascript:x)')).toBe('color:red');
    expect(read('../components/ExperienceViewer.jsx')).toContain('isSafeUrl(linkMatch[2])');
  });

  it('checkout: menu_order al confirmar, vaciar visible, datos recordados, inglés', () => {
    const cart = read('../components/store/CartDrawer.jsx');
    const confirmIdx = cart.indexOf('Sí, ya lo envié');
    // Con WhatsApp, menu_order sigue contándose en la confirmación
    // (el primer menu_order es el del pedido solo-panel, 14 dic 2026).
    expect(cart.indexOf('event_type: "menu_order"', cart.indexOf('showSentConfirm &&')))
      .toBeGreaterThan(cart.indexOf('showSentConfirm &&'));
    expect(confirmIdx).toBeGreaterThan(0);
    expect(cart).toContain('orderCountedRef');
    expect(cart).toContain("color: '#B91C1C'");
    expect(cart).toContain('cg_checkout_datos');
    expect(cart).toContain("t('pedido_titulo', 'Tu pedido')");
    const en = read('../lib/i18n-en.js');
    expect(en).toContain('"pedido_titulo": "Your order"');
    expect(en).toContain('"revista_buscar": "Search the Magazine"');
  });

  it('hoy local y sitemap sin categorías vacías', () => {
    expect(read('../components/admin/AdminBannersTab.jsx')).not.toContain('toISOString().split("T")[0]');
    expect(read('../components/events/EventMonthCalendar.jsx')).not.toContain('toISOString().slice(0, 10)');
    expect(read('../../api/sitemap.xml.js')).toContain('catMod.has(`${norm}|${category}`)');
  });
});
