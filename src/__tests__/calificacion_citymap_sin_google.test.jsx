// Calificación CityMap cuando no hay Google (18 dic 2026, caso Beto
// Romano Tepic): encabezado «Sin reseñas aún» y tarjeta con estrellas
// vacías, aunque businesses traía rating 5.0 / review_count 1 y la
// tabla reviews tenía esa reseña de 5 estrellas. Regla de Jonathan:
// prioridad a Google; sin Google, promedio y conteo CityMap arriba,
// etiquetados. «Sin reseñas aún» solo sin ninguna de las dos.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { displayRating, shouldShowRating } from '../lib/googleRatings.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('prioridad Google y respaldo CityMap', () => {
  const beto = {
    id: 'beto-romano',
    name: 'Beto Romano',
    plan: 'fideliza',
    rating: 5.0,
    review_count: 1,
  };

  it('Beto Romano sin fila Google muestra 5.0 CityMap con 1 reseña', () => {
    const disp = displayRating(beto, {});
    expect(disp).toEqual({ rating: 5.0, count: 1, source: 'citymap' });
    expect(shouldShowRating(disp)).toBe(true);
  });

  it('con rating Google real manda Google y no mezcla el conteo CityMap', () => {
    const disp = displayRating(
      beto,
      { 'beto-romano': { rating: 4.4, count: 1291 } },
      [{ id: 'r1', stars: 5 }],
    );
    expect(disp).toEqual({ rating: 4.4, count: 1291, source: 'google' });
    expect(shouldShowRating(disp)).toBe(true);
  });

  it('en la ficha usa las reseñas reales sin sumarlas al agregado guardado', () => {
    const disp = displayRating(
      { ...beto, rating: 5.0, review_count: 99 },
      {},
      [
        { id: 'r1', stars: 5 },
        { id: 'r1', stars: 5 },
        { id: 'r2', stars: 3 },
      ],
    );
    expect(disp).toEqual({ rating: 4.0, count: 2, source: 'citymap' });
  });

  it('si el agregado quedó en cero, una reseña cargada basta para mostrarla', () => {
    const disp = displayRating(
      { ...beto, rating: 4.5, review_count: 0 },
      {},
      [{ id: 'r1', stars: 5 }],
    );
    expect(disp).toEqual({ rating: 5.0, count: 1, source: 'citymap' });
    expect(shouldShowRating(disp)).toBe(true);
  });

  it('sin Google ni CityMap no inventa calificación', () => {
    const disp = displayRating({ ...beto, rating: 4.5, review_count: 0 }, {}, []);
    expect(disp).toEqual({ rating: 4.5, count: 0, source: 'citymap' });
    expect(shouldShowRating(disp)).toBe(false);
    expect(shouldShowRating({ rating: 5.5, count: 3, source: 'citymap' })).toBe(false);
    expect(shouldShowRating({ rating: 0, count: 3, source: 'citymap' })).toBe(false);
  });
});

describe('cableado y etiquetas', () => {
  it('tarjeta: G para Google y texto CityMap para el respaldo', () => {
    const card = read('../components/cards/BusinessCard.jsx');
    expect(card).toContain('disp.source === "google"');
    expect(card).toContain('/googlelogo.svg');
    expect(card).toContain('>CityMap</span>');
  });

  it('encabezado: pasa las reseñas del negocio y etiqueta la fuente', () => {
    const detail = read('../views/DetailView.jsx');
    expect(detail).toContain('displayRating(business, googleRatings, bizReviews)');
    expect(detail).toContain("'detalle_citymap_conteo_uno'");
    expect(detail).toContain("'en CityMap · {n} reseña'");
    expect(detail).toContain("'detalle_citymap_conteo'");
    expect(detail).toContain("'en CityMap · {n} reseñas'");
    expect(detail).toContain("t('detalle_sin_resenas', 'Sin reseñas aún')");
  });

  it('i18n ES/EN trae singular y plural de CityMap y Google', () => {
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    expect(es).toContain('"detalle_citymap_conteo_uno": "en CityMap · {n} reseña"');
    expect(es).toContain('"detalle_citymap_conteo": "en CityMap · {n} reseñas"');
    expect(es).toContain('"detalle_google_conteo_uno": "en Google · {n} reseña"');
    expect(en).toContain('"detalle_citymap_conteo_uno": "on CityMap · {n} review"');
    expect(en).toContain('"detalle_citymap_conteo": "on CityMap · {n} reviews"');
    expect(en).toContain('"detalle_google_conteo_uno": "on Google · {n} review"');
  });

  it('mini tarjeta del mapa usa la misma fuente etiquetada', () => {
    const map = read('../views/MapView.jsx');
    expect(map).toContain('displayRating(mapPin, googleRatings)');
    expect(map).toContain('<span>CityMap</span>');
  });
});
