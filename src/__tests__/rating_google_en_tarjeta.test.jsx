import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { displayRating, googleAggregateRating, shouldShowRating } from '../lib/googleRatings.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// 13 dic 2026, Jonathan (capturas Barbarella): «Copia el rating de
// Google y ponlo en la reseña porque aparecen vacíos». Causa: el caché
// de Google venció el 10 dic y el store lo filtraba por expires_at,
// así que tarjeta y ficha caían al conteo propio (5.0 con 1 reseña,
// oculto por la regla anterior de 0–1) y salían estrellas vacías / «Sin
// reseñas aún» teniendo el dato en base (4.5 · 4,569).
describe('rating de Google cacheado en tarjeta y ficha', () => {
  const barbarella = { id: 'biz-1', plan: 'fideliza', rating: 5.0, review_count: 1 };
  const cacheVencido = { 'biz-1': { rating: 4.5, count: 4569, expiresAt: '2026-12-10T19:36:56.526Z' } };

  it('con caché vencido se muestra el rating de Google, no estrellas vacías', () => {
    const disp = displayRating(barbarella, cacheVencido);
    expect(disp).toEqual({ rating: 4.5, count: 4569, source: 'google' });
    expect(shouldShowRating(disp)).toBe(true);
  });

  it('sin dato Google muestra la reseña propia CityMap, aunque sea una', () => {
    const disp = displayRating(barbarella, {});
    expect(disp).toEqual({ rating: 5.0, count: 1, source: 'citymap' });
    expect(shouldShowRating(disp)).toBe(true);
  });

  it('plan gratuito no muestra el dato de Google aunque haya caché; usa CityMap', () => {
    const disp = displayRating({ ...barbarella, plan: 'free' }, cacheVencido);
    expect(disp).toEqual({ rating: 5.0, count: 1, source: 'citymap' });
    expect(shouldShowRating(disp)).toBe(true);
  });

  it('caché inválido (rating fuera de rango o conteo 0) no se muestra como Google', () => {
    expect(displayRating(barbarella, { 'biz-1': { rating: 5.5, count: 10 } }).source).toBe('citymap');
    expect(displayRating(barbarella, { 'biz-1': { rating: 4.5, count: 0 } }).source).toBe('citymap');
  });

  it('JSON-LD: el caché vencido no se declara; el vigente sí', () => {
    expect(googleAggregateRating(barbarella, cacheVencido['biz-1'])).toBeNull();
    const vigente = { rating: 4.5, count: 4569, expiresAt: new Date(Date.now() + 86400000).toISOString() };
    expect(googleAggregateRating(barbarella, vigente)).toEqual({ rating: 4.5, count: 4569 });
  });

  it('el store carga el caché completo con expires_at, sin filtrar vencidos', () => {
    const store = read('../store/useDataStore.js');
    expect(store).toContain('sb.getAll("google_ratings_cache", "?select=business_id,rating,review_count,expires_at&order=business_id.asc")');
    expect(store).not.toContain('google_ratings_cache", `?select=business_id,rating,review_count&expires_at=gt.');
  });

  it('la ficha etiqueta el dato como Google y la tarjeta lleva su G', () => {
    const detail = read('../views/DetailView.jsx');
    expect(detail).toContain("'detalle_google_conteo'");
    expect(detail).toContain("'en Google · {n} reseñas'");
    expect(read('../lib/i18n.js')).toContain('"detalle_google_conteo": "en Google · {n} reseñas"');
    expect(read('../lib/i18n-en.js')).toContain('"detalle_google_conteo": "on Google · {n} reviews"');
    const card = read('../components/cards/BusinessCard.jsx');
    expect(card).toContain('disp.source === "google"');
    expect(card).toContain('/googlelogo.svg');
  });
});
