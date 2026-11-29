import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import {
  haversineKm,
  boundingBox,
  nearbyCacheKey,
  formatDistanceKm,
  sortNearbyBusinesses,
  NEARBY_DEFAULT_RADIUS_KM,
  NEARBY_MAX_RESULTS,
} from '../lib/nearby.js';
import SquareCarousel from '../components/home/SquareCarousel.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// «Cerca de ti» por distancia real (28 nov 2026): la sección que carga
// los negocios a ≤15 km del GPS sin importar su ciudad. Caso real:
// Plaza Punto Sur (20.5685, -103.4522) con la ciudad detectada «San
// Agustín» y los negocios de la plaza registrados como Guadalajara.

const PUNTO_SUR = { lat: 20.5685, lng: -103.4522 };
const GDL_CENTRO = { lat: 20.6597, lng: -103.3496 };
const T = { text: '#111', sub: '#666', bg: '#fff', white: '#fff', border: '#eee', shadow: 'none' };
const CAT_EMOJI = { restaurantes: '🍽️', cafeterias: '☕' };

describe('nearby.js: haversine', () => {
  it('el mismo punto da 0', () => {
    expect(haversineKm(20.5, -103.4, 20.5, -103.4)).toBe(0);
  });

  it('centro de Guadalajara → Plaza Punto Sur ≈ 14.7 km', () => {
    // Medido con node antes de escribir el test: 14.726 km.
    expect(haversineKm(GDL_CENTRO.lat, GDL_CENTRO.lng, PUNTO_SUR.lat, PUNTO_SUR.lng)).toBeCloseTo(14.73, 1);
  });

  it('1 grado de latitud ≈ 111.19 km', () => {
    expect(haversineKm(20, -103, 21, -103)).toBeCloseTo(111.19, 1);
  });

  it('dos pines del mismo lugar (Campomar y Aloft en Punto Sur) < 100 m', () => {
    expect(haversineKm(20.5685, -103.4522, 20.56855, -103.452988)).toBeLessThan(0.1);
  });

  it('sin coordenadas devuelve null, no 9999 ni NaN', () => {
    expect(haversineKm(null, -103.4, 20.5, -103.4)).toBeNull();
    expect(haversineKm(20.5, -103.4, 20.5, null)).toBeNull();
    expect(haversineKm(20.5, -103.4, 20.5, 'no-numero')).toBeNull();
  });

  it('acepta lat/lng como texto (la base los trae como número o texto)', () => {
    expect(haversineKm('20.6597', '-103.3496', '20.5685', '-103.4522')).toBeCloseTo(14.73, 1);
  });
});

describe('nearby.js: boundingBox', () => {
  it('encierra el círculo de 15 km y es simétrica', () => {
    const box = boundingBox(PUNTO_SUR.lat, PUNTO_SUR.lng, 15);
    expect(box.minLat).toBeLessThan(PUNTO_SUR.lat);
    expect(box.maxLat).toBeGreaterThan(PUNTO_SUR.lat);
    expect(box.minLng).toBeLessThan(PUNTO_SUR.lng);
    expect(box.maxLng).toBeGreaterThan(PUNTO_SUR.lng);
    // 15 km ≈ 0.1347° de latitud.
    expect(box.maxLat - box.minLat).toBeCloseTo(0.269, 2);
    // En longitud el ancho es mayor (se divide por cos(lat)).
    expect(box.maxLng - box.minLng).toBeGreaterThan(box.maxLat - box.minLat);
  });

  it('un punto a 20 km queda fuera de la caja de 15 km', () => {
    const box = boundingBox(PUNTO_SUR.lat, PUNTO_SUR.lng, 15);
    // 20 km al norte de Punto Sur.
    const farLat = PUNTO_SUR.lat + 20 / 111.32;
    expect(farLat > box.minLat && farLat < box.maxLat).toBe(false);
    // Pero el centro de Guadalajara (14.7 km) sí queda dentro.
    expect(GDL_CENTRO.lat > box.minLat && GDL_CENTRO.lat < box.maxLat).toBe(true);
  });
});

describe('nearby.js: caché por celda', () => {
  it('moverse dentro de la misma celda (~1,1 km) da la misma clave', () => {
    expect(nearbyCacheKey(20.5685, -103.4522)).toBe(nearbyCacheKey(20.5691, -103.4529));
  });

  it('otra ciudad u otro radio dan otra clave', () => {
    expect(nearbyCacheKey(20.5685, -103.4522)).not.toBe(nearbyCacheKey(20.6597, -103.3496));
    expect(nearbyCacheKey(20.5685, -103.4522, 15)).not.toBe(nearbyCacheKey(20.5685, -103.4522, 25));
  });
});

describe('nearby.js: formato de distancia', () => {
  it('menos de 1 km en metros', () => {
    expect(formatDistanceKm(0.8)).toBe('a 800 m');
    expect(formatDistanceKm(0.0822)).toBe('a 82 m');
  });

  it('1 km o más con un decimal', () => {
    expect(formatDistanceKm(3.24)).toBe('a 3.2 km');
    expect(formatDistanceKm(14.726)).toBe('a 14.7 km');
  });

  it('sin distancia devuelve null', () => {
    expect(formatDistanceKm(null)).toBeNull();
    expect(formatDistanceKm(undefined)).toBeNull();
  });
});

describe('nearby.js: sortNearbyBusinesses', () => {
  const rows = [
    { id: 'campomar', name: 'Campomar Punto Sur', city_slug: 'guadalajara', lat: 20.56855, lng: -103.452988 },
    { id: 'aloft', name: 'Aloft Guadalajara Sur', city_slug: 'guadalajara', lat: 20.56855, lng: -103.452988 },
    { id: 'ramada', name: 'Ramada Encore GDL Sur', city_slug: 'guadalajara', lat: 20.586768, lng: -103.44638 },
    { id: 'gdl-centro', name: 'Lejos (centro GDL)', city_slug: 'guadalajara', lat: 20.6597, lng: -103.3496 },
    { id: 'sin-coords', name: 'Sin coordenadas', city_slug: 'tepic', lat: null, lng: null },
    { id: 'tepic', name: 'En Tepic', city_slug: 'tepic', lat: 21.5, lng: -104.9 },
  ];

  it('ordena por distancia y anota distanceKm y _km', () => {
    const out = sortNearbyBusinesses(rows, PUNTO_SUR.lat, PUNTO_SUR.lng, 15);
    expect(out.map(b => b.id)).toEqual(['campomar', 'aloft', 'ramada', 'gdl-centro']);
    expect(out[0].distanceKm).toBeLessThan(0.1);
    expect(out[0]._km).toBe(out[0].distanceKm);
    expect(out[3].distanceKm).toBeCloseTo(14.73, 1);
  });

  it('descarta los fuera del radio y los sin coordenadas, sin importar la ciudad', () => {
    const out = sortNearbyBusinesses(rows, PUNTO_SUR.lat, PUNTO_SUR.lng, 5);
    expect(out.map(b => b.id)).toEqual(['campomar', 'aloft', 'ramada']);
    // El de Tepic no entra aunque el radio fuera enorme para GDL:
    // está a ~170 km.
    expect(out.find(b => b.id === 'tepic')).toBeUndefined();
  });

  it('corta a los 20 más cercanos', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({
      id: `b-${i}`, name: `Lugar ${i}`, lat: PUNTO_SUR.lat + i * 0.001, lng: PUNTO_SUR.lng,
    }));
    const out = sortNearbyBusinesses(many, PUNTO_SUR.lat, PUNTO_SUR.lng, 15);
    expect(out).toHaveLength(NEARBY_MAX_RESULTS);
    expect(out[0].id).toBe('b-0');
  });

  it('sin filas o sin coordenadas devuelve lista vacía', () => {
    expect(sortNearbyBusinesses([], PUNTO_SUR.lat, PUNTO_SUR.lng)).toEqual([]);
    expect(sortNearbyBusinesses(rows, null, null)).toEqual([]);
  });

  it('los valores por defecto son radio 15 km y tope 20', () => {
    expect(NEARBY_DEFAULT_RADIUS_KM).toBe(15);
    expect(NEARBY_MAX_RESULTS).toBe(20);
  });
});

describe('SquareCarousel con showDistance', () => {
  const list = [
    { id: 'campomar', name: 'Campomar Punto Sur', category: 'restaurantes', photos: [{ url: 'https://example.org/campomar.jpg' }], distanceKm: 0.08, _km: 0.08 },
    { id: 'aloft', name: 'Aloft Guadalajara Sur', category: 'hoteles', photos: [{ url: 'https://example.org/aloft.jpg' }], distanceKm: 0.09, _km: 0.09 },
  ];

  it('muestra la distancia de cada tarjeta cuando showDistance es true', () => {
    const html = renderToStaticMarkup(
      <SquareCarousel title="Cerca de ti" list={list} handleCardTap={() => {}} getThumbUrl={(u) => u} CAT_EMOJI={CAT_EMOJI} T={T} FONT_BIZ="sans-serif" showDistance />,
    );
    expect(html).toContain('Campomar Punto Sur');
    expect(html).toContain('a 80 m');
    expect(html).toContain('a 90 m');
  });

  it('sin showDistance no muestra distancias', () => {
    const html = renderToStaticMarkup(
      <SquareCarousel title="Para cerrar el día" list={list} handleCardTap={() => {}} getThumbUrl={(u) => u} CAT_EMOJI={CAT_EMOJI} T={T} FONT_BIZ="sans-serif" />,
    );
    expect(html).not.toContain('a 80 m');
    expect(html).toContain('Campomar Punto Sur');
  });

  it('con un solo negocio muestra la distancia en el diseño de fila', () => {
    const html = renderToStaticMarkup(
      <SquareCarousel title="Cerca de ti" list={list.slice(0, 1)} handleCardTap={() => {}} getThumbUrl={(u) => u} CAT_EMOJI={CAT_EMOJI} T={T} FONT_BIZ="sans-serif" showDistance />,
    );
    expect(html).toContain('a 80 m');
  });
});

describe('Cableado: la sección «Cerca de ti»', () => {
  it('HomeView monta la sección solo con cercanos y ANTES del aviso de ciudad vacía', () => {
    const src = read('../views/HomeView.jsx');
    expect(src).toContain('nearbyBusinesses');
    expect(src).toContain('loadNearbyBusinesses');
    expect(src).toContain('showDistance');
    expect(src).toContain('home_cerca_de_ti');
    // La sección va antes del estado vacío en el archivo.
    const sectionAt = src.indexOf('home_cerca_de_ti');
    const emptyAt = src.indexOf('EMPTY CITY STATE');
    expect(sectionAt).toBeGreaterThan(0);
    expect(emptyAt).toBeGreaterThan(0);
    expect(sectionAt).toBeLessThan(emptyAt);
    // No se monta sin cercanos ni buscando ni en otra categoría.
    // Solo con cercanos de la ciudad activa (29 nov 2026): al cambiar
    // de ciudad la lista vieja del GPS no se pinta bajo la ciudad nueva.
    expect(src).toContain('!search && activeCat === "explorar" && nearbyInCity.length > 0');
    expect(src).toContain('filterNearbyByActiveCity(nearbyBusinesses, activeCity)');
  });

  it('el store consulta por bounding box sin filtro de ciudad', () => {
    const src = read('../store/useDataStore.js');
    expect(src).toContain('loadNearbyBusinesses');
    expect(src).toContain('nearbyBusinesses');
    expect(src).toContain('boundingBox(');
    expect(src).toContain('sortNearbyBusinesses(');
    // La consulta no lleva getCityFilterEq: es por distancia, no por ciudad.
    const fnAt = src.indexOf('loadNearbyBusinesses: async');
    const fnEnd = src.indexOf('loadData:', fnAt);
    const fnSrc = src.slice(fnAt, fnEnd);
    expect(fnSrc).not.toContain('getCityFilterEq');
    expect(fnSrc).toContain('lat=gte.');
    expect(fnSrc).toContain('lng=lte.');
  });

  it('MapView usa el mismo loader para «Lo más cerca de ti» con fallback al camino viejo', () => {
    const src = read('../views/MapView.jsx');
    expect(src).toContain('loadNearbyBusinesses');
    expect(src).toContain('nearbyBusinesses');
    expect(src).toContain('nearbyFiltered');
    expect(src).toContain('allNearby.filter(b => displayedPinIds.has(b.id))');
  });

  it('la clave i18n existe en español y en inglés', async () => {
    const { TRANSLATIONS, ensureEnglishTranslations } = await import('../lib/i18n.js');
    await ensureEnglishTranslations();
    expect(TRANSLATIONS.es.home_cerca_de_ti).toBe('Cerca de ti');
    expect(TRANSLATIONS.en.home_cerca_de_ti).toBe('Near you');
  });
});
