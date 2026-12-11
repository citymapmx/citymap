import { describe, it, expect } from 'vitest';
import { displayRating, formatReviewCount, googleAggregateRating, rankTopRated } from '../lib/googleRatings.js';

describe('displayRating: conteo de Google en tarjetas y ficha', () => {
  it('usa el dato de Google cuando hay caché vigente para el negocio de pago', () => {
    const biz = { id: 'biz-1', plan: 'premium', rating: 5.0, review_count: 1 };
    const map = { 'biz-1': { rating: 4.8, count: 8824 } };
    expect(displayRating(biz, map)).toEqual({ rating: 4.8, count: 8824, source: 'google' });
  });

  it('usa el dato de Google también en Destacado', () => {
    const biz = { id: 'biz-1b', plan: 'destacado', rating: 5.0, review_count: 1 };
    const map = { 'biz-1b': { rating: 4.5, count: 120 } };
    expect(displayRating(biz, map)).toEqual({ rating: 4.5, count: 120, source: 'google' });
  });

  it('usa el conteo de CityMap cuando no hay dato de Google', () => {
    const biz = { id: 'biz-2', rating: 5.0, review_count: 1 };
    expect(displayRating(biz, {})).toEqual({ rating: 5.0, count: 1, source: 'citymap' });
    expect(displayRating(biz, null)).toEqual({ rating: 5.0, count: 1, source: 'citymap' });
  });

  it('ignora el dato de Google si no trae calificación numérica', () => {
    const biz = { id: 'biz-3', rating: '4,5', review_count: 12 };
    const map = { 'biz-3': { rating: null, count: 0 } };
    expect(displayRating(biz, map)).toEqual({ rating: 4.5, count: 12, source: 'citymap' });
  });

  it('convierte rating en texto con coma y conteo ausente en 0', () => {
    expect(displayRating({ id: 'x', rating: '4,5' }, {})).toEqual({ rating: 4.5, count: 0, source: 'citymap' });
    expect(displayRating({ id: 'x', rating: 'no-numerico', review_count: 3 }, {})).toEqual({ rating: null, count: 3, source: 'citymap' });
    expect(displayRating(null, {})).toEqual({ rating: null, count: 0, source: 'citymap' });
  });
});

describe('displayRating: solo Destacado y Premium muestran Google (regla 12 nov 2026)', () => {
  it('ignora el dato de Google cuando el plan es gratuito, aunque haya caché vigente', () => {
    const biz = { id: 'biz-free', plan: 'free', rating: 4.9, review_count: 300 };
    const map = { 'biz-free': { rating: 4.2, count: 5000 } };
    expect(displayRating(biz, map)).toEqual({ rating: 4.9, count: 300, source: 'citymap' });
  });

  it('un plan null o distinto se trata como gratuito', () => {
    const map = { x: { rating: 4.8, count: 8824 } };
    expect(displayRating({ id: 'x', rating: 4.9, review_count: 10 }, map)).toEqual({ rating: 4.9, count: 10, source: 'citymap' });
    expect(displayRating({ id: 'x', plan: null, rating: 4.9, review_count: 10 }, map)).toEqual({ rating: 4.9, count: 10, source: 'citymap' });
    expect(displayRating({ id: 'x', plan: 'enterprise', rating: 4.9, review_count: 10 }, map)).toEqual({ rating: 4.9, count: 10, source: 'citymap' });
  });

  it('Dalila (ejemplo gratuito) no muestra su dato de Google del caché', () => {
    const DALILA_ID = '6b146d7a-2bd9-41c6-9947-799cc68e1267';
    const disp = displayRating({ id: DALILA_ID, plan: 'free' }, { [DALILA_ID]: { rating: 4.9, count: 762 } });
    expect(disp.source).toBe('citymap');
    expect(disp.rating).toBeNull();
  });
});

describe('googleAggregateRating: JSON-LD solo con la calificación real de Google', () => {
  it('plan de pago con caché vigente declara rating y conteo reales', () => {
    const biz = { id: 'biz-1', plan: 'fideliza', rating: 5.0, review_count: 1 };
    expect(googleAggregateRating(biz, { rating: 4.8, count: 6 })).toEqual({ rating: 4.8, count: 6 });
    expect(googleAggregateRating(biz, { rating: 4.8, review_count: 6 })).toEqual({ rating: 4.8, count: 6 });
  });

  it('sin caché vigente se omite: nunca cae al 5.0 interno', () => {
    const biz = { id: 'biz-1', plan: 'fideliza', rating: 5.0, review_count: 1 };
    expect(googleAggregateRating(biz, null)).toBeNull();
    expect(googleAggregateRating(biz, undefined)).toBeNull();
    expect(googleAggregateRating(biz, {})).toBeNull();
  });

  it('plan gratuito se omite aunque haya caché vigente', () => {
    const biz = { id: 'biz-free', plan: 'free', rating: 5.0, review_count: 1 };
    expect(googleAggregateRating(biz, { rating: 4.8, count: 6 })).toBeNull();
    expect(googleAggregateRating({ ...biz, plan: null }, { rating: 4.8, count: 6 })).toBeNull();
  });

  it('dato incompleto o imposible se omite', () => {
    const biz = { id: 'biz-1', plan: 'elite', rating: 5.0, review_count: 1 };
    expect(googleAggregateRating(biz, { rating: 4.8, count: 0 })).toBeNull();
    expect(googleAggregateRating(biz, { rating: 0, count: 6 })).toBeNull();
    expect(googleAggregateRating(biz, { rating: 5.5, count: 6 })).toBeNull();
    expect(googleAggregateRating(biz, { rating: 'no-numerico', count: 6 })).toBeNull();
  });
});

describe('formatReviewCount', () => {
  it('pone separador de miles', () => {
    expect(formatReviewCount(8824)).toBe('8,824');
    expect(formatReviewCount(12)).toBe('12');
    expect(formatReviewCount(0)).toBe('0');
  });
});

describe('rankTopRated: "Los más valorados" por Google con mínimo de reseñas', () => {
  const biz = (id, rating, review_count, plan = 'premium') => ({ id, rating, review_count, plan });

  it('un 2.5 de Google con 82 reseñas no queda en #1 aunque tenga 5.0 interno (caso Café Drama)', () => {
    const list = [biz('drama', 5.0, 2), biz('andares', 4.7, 259), biz('paulette', 4.5, 2224)];
    const map = {
      drama: { rating: 2.5, count: 82 },
      andares: { rating: 4.7, count: 259 },
      paulette: { rating: 4.5, count: 2224 },
    };
    expect(rankTopRated(list, map).map((b) => b.id)).toEqual(['andares', 'paulette', 'drama']);
  });

  it('exige 50 reseñas: un 5.0 con pocas no entra cuando ya hay 10 calificados', () => {
    const many = Array.from({ length: 10 }, (_, i) => biz(`top-${i}`, 4.6, 100 + i));
    const map = Object.fromEntries(many.map((b) => [b.id, { rating: 4.6, count: b.review_count }]));
    const ranked = rankTopRated([...many, biz('chico', 5.0, 2)], map);
    expect(ranked).toHaveLength(10);
    expect(ranked.map((b) => b.id)).not.toContain('chico');
  });

  it('completa la lista con los mejores restantes cuando hay menos de 10 calificados', () => {
    const list = [biz('a', 4.9, 200), biz('b', 4.8, 30), biz('c', 4.7, 10)];
    expect(rankTopRated(list, {}).map((b) => b.id)).toEqual(['a', 'b', 'c']);
  });

  it('usa el conteo de CityMap cuando no hay dato de Google', () => {
    const list = [biz('a', 4.9, 120), biz('b', 4.5, 300)];
    expect(rankTopRated(list, {}).map((b) => b.id)).toEqual(['a', 'b']);
  });

  it('descarta negocios sin calificación', () => {
    const list = [biz('a', 4.9, 120), { id: 'b', plan: 'premium', rating: null, review_count: 500 }];
    expect(rankTopRated(list, {}).map((b) => b.id)).toEqual(['a']);
  });

  it('un gratuito con 5.0 en Google no supera a un Premium: ordena por su conteo propio', () => {
    const list = [
      { id: 'gratis', plan: 'free', rating: 4.0, review_count: 100 },
      biz('pago', 4.6, 200),
    ];
    const map = {
      gratis: { rating: 5.0, count: 9000 },
      pago: { rating: 4.6, count: 200 },
    };
    expect(rankTopRated(list, map).map((b) => b.id)).toEqual(['pago', 'gratis']);
  });
});
