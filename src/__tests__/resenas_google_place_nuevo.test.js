// Reseñas de Google con la clase Place nueva (17 dic 2026, caso
// Donatella): PlacesService ya no existe en el canal weekly, la ficha
// lanzaba al construirlo, el catch lo tragaba y la sección «Reseñas en
// Google» no aparecía en ningún negocio de pago.
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeGooglePlace, fetchGooglePlaceReviews } from '../lib/googlePlaceReviews.js';

const read = (rel) => fs.readFileSync(path.join(__dirname, rel), 'utf8');

describe('normalizeGooglePlace', () => {
  it('mapea rating, conteo y reseñas al formato de GoogleReviewItem', () => {
    const data = normalizeGooglePlace({
      rating: 4.3,
      userRatingCount: 1855,
      reviews: [{
        rating: 5,
        text: 'Muy rico',
        relativePublishTimeDescription: 'hace 2 semanas',
        authorAttribution: { displayName: 'Ana', photoURI: 'https://x/foto.jpg' },
      }],
    });
    expect(data).toEqual({
      rating: 4.3,
      count: 1855,
      reviews: [{
        author_name: 'Ana',
        profile_photo_url: 'https://x/foto.jpg',
        relative_time_description: 'hace 2 semanas',
        rating: 5,
        text: 'Muy rico',
      }],
    });
  });

  it('sin reseñas o sin atribución no rompe', () => {
    expect(normalizeGooglePlace({ rating: 4.5, userRatingCount: 10 }))
      .toEqual({ rating: 4.5, count: 10, reviews: [] });
    expect(normalizeGooglePlace({ reviews: [{}] }).reviews[0])
      .toEqual({ author_name: '', profile_photo_url: '', relative_time_description: '', rating: null, text: '' });
    expect(normalizeGooglePlace(null)).toBeNull();
  });
});

describe('fetchGooglePlaceReviews', () => {
  it('usa importLibrary + Place + fetchFields con rating, conteo y reseñas', async () => {
    const fetchFields = vi.fn(async function () {
      this.rating = 4.3; this.userRatingCount = 1855; this.reviews = [];
    });
    class FakePlace { constructor({ id }) { this.id = id; } }
    FakePlace.prototype.fetchFields = fetchFields;
    const google = { maps: { importLibrary: vi.fn(async () => ({ Place: FakePlace })) } };
    const data = await fetchGooglePlaceReviews('ChIJdonatella', google);
    expect(google.maps.importLibrary).toHaveBeenCalledWith('places');
    expect(fetchFields).toHaveBeenCalledWith({ fields: ['rating', 'userRatingCount', 'reviews'] });
    expect(data).toEqual({ rating: 4.3, count: 1855, reviews: [] });
  });

  it('sin place_id, sin librería o con fallo devuelve null sin lanzar', async () => {
    expect(await fetchGooglePlaceReviews('', {})).toBeNull();
    expect(await fetchGooglePlaceReviews('ChIJx', undefined)).toBeNull();
    const google = { maps: { importLibrary: async () => { throw new Error('cuota'); } } };
    expect(await fetchGooglePlaceReviews('ChIJx', google)).toBeNull();
  });
});

describe('cableado en la ficha', () => {
  const detail = read('../views/DetailView.jsx');

  it('ya no se usa PlacesService ni getDetails en la ficha', () => {
    expect(detail).not.toContain('new window.google.maps.places.PlacesService');
    expect(detail).not.toContain('service.getDetails');
    expect(detail).toContain('fetchGooglePlaceReviews(googlePlaceId)');
  });

  it('la respuesta de un negocio anterior no se pinta en el nuevo', () => {
    expect(detail).toContain('let alive = true;');
    expect(detail).toContain('if (!alive || !data) return;');
    expect(detail).toContain('setGoogleData(data);');
    expect(detail).toContain('return () => { alive = false; };');
  });
});
