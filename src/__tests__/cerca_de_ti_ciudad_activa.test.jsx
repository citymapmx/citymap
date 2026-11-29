import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  belongsToActiveCity,
  filterNearbyByActiveCity,
} from '../lib/nearby.js';
import { updateMetroZones, METRO_ZONES } from '../lib/utils.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// «Cerca de ti» solo en la ciudad activa (29 nov 2026): al cambiar de
// ciudad (Guadalajara → Madrid) la sección seguía mostrando los negocios
// de Guadalajara, porque el loader es por GPS y no conoce la ciudad
// activa. El gate es por `city_slug` (ciudad activa + zona
// metropolitana), NO por distancia al centro: Punto Sur está a ~16 km
// del centro de Guadalajara y un gate de distancia rompería el caso
// #490.

const GDL = { id: 'esperanza', name: 'Pastelería Esperanza', city_slug: 'guadalajara', lat: 20.6597, lng: -103.3496 };
const ZAPOPAN = { id: 'zap', name: 'Negocio de Zapopan', city_slug: 'zapopan', lat: 20.72, lng: -103.39 };
const MADRID = { id: 'mad', name: 'Negocio de Madrid', city_slug: 'madrid', lat: 40.4168, lng: -3.7038 };
const ALL = { id: 'all', name: 'Cadena en todas', city_slug: 'all', lat: 20.6597, lng: -103.3496 };
const MULTI = { id: 'multi', name: 'Dos ciudades', city_slug: 'guadalajara,zapopan', lat: 20.7, lng: -103.37 };
const SIN_SLUG = { id: 'sin-slug', name: 'Sin ciudad', city_slug: null, lat: 20.6597, lng: -103.3496 };

describe('belongsToActiveCity', () => {
  let snapshot;
  beforeAll(() => {
    snapshot = { ...METRO_ZONES };
    updateMetroZones([
      { slug: 'guadalajara', state: 'Jalisco', metro_zone: 'guadalajara' },
      { slug: 'zapopan', state: 'Jalisco;guadalajara' },
      { slug: 'tlaquepaque', state: 'Jalisco;guadalajara' },
      { slug: 'madrid', state: 'Madrid' },
    ]);
  });
  afterAll(() => {
    Object.keys(METRO_ZONES).forEach((k) => delete METRO_ZONES[k]);
    Object.assign(METRO_ZONES, snapshot);
  });

  it('el caso reportado: un negocio de Guadalajara NO pertenece a Madrid', () => {
    expect(belongsToActiveCity(GDL, 'madrid')).toBe(false);
    expect(belongsToActiveCity(MADRID, 'madrid')).toBe(true);
  });

  it('el negocio de Guadalajara sí pertenece a Guadalajara', () => {
    expect(belongsToActiveCity(GDL, 'guadalajara')).toBe(true);
  });

  it('Zapopan (zona metropolitana) pertenece a Guadalajara', () => {
    expect(belongsToActiveCity(ZAPOPAN, 'guadalajara')).toBe(true);
    expect(belongsToActiveCity(ZAPOPAN, 'zapopan')).toBe(true);
    expect(belongsToActiveCity(ZAPOPAN, 'madrid')).toBe(false);
  });

  it('city_slug "all" pertenece a cualquier ciudad', () => {
    expect(belongsToActiveCity(ALL, 'madrid')).toBe(true);
    expect(belongsToActiveCity(ALL, 'guadalajara')).toBe(true);
  });

  it('slug multi-ciudad con coma se maneja (con o sin espacio)', () => {
    expect(belongsToActiveCity(MULTI, 'guadalajara')).toBe(true);
    expect(belongsToActiveCity(MULTI, 'zapopan')).toBe(true);
    expect(belongsToActiveCity(MULTI, 'madrid')).toBe(false);
    expect(belongsToActiveCity({ ...MULTI, city_slug: 'guadalajara, zapopan' }, 'zapopan')).toBe(true);
  });

  it('sin city_slug o sin ciudad activa no pertenece', () => {
    expect(belongsToActiveCity(SIN_SLUG, 'guadalajara')).toBe(false);
    expect(belongsToActiveCity(GDL, null)).toBe(false);
    expect(belongsToActiveCity(GDL, '')).toBe(false);
    expect(belongsToActiveCity(null, 'guadalajara')).toBe(false);
  });

  it('Punto Sur se preserva: un negocio de Guadalajara a ~16 km del centro sigue perteneciendo (el gate NO es por distancia)', () => {
    const campomar = { id: 'campomar', name: 'Campomar Punto Sur', city_slug: 'guadalajara', lat: 20.56855, lng: -103.452988 };
    expect(belongsToActiveCity(campomar, 'guadalajara')).toBe(true);
    expect(belongsToActiveCity(campomar, 'madrid')).toBe(false);
  });
});

describe('filterNearbyByActiveCity', () => {
  let snapshot;
  beforeAll(() => {
    snapshot = { ...METRO_ZONES };
    updateMetroZones([
      { slug: 'guadalajara', state: 'Jalisco', metro_zone: 'guadalajara' },
      { slug: 'zapopan', state: 'Jalisco;guadalajara' },
      { slug: 'madrid', state: 'Madrid' },
    ]);
  });
  afterAll(() => {
    Object.keys(METRO_ZONES).forEach((k) => delete METRO_ZONES[k]);
    Object.assign(METRO_ZONES, snapshot);
  });

  const rows = [GDL, ZAPOPAN, MADRID, ALL, MULTI, SIN_SLUG];

  it('bajo Madrid solo queda el de city_slug "all" y el de Madrid', () => {
    expect(filterNearbyByActiveCity(rows, 'madrid').map((b) => b.id)).toEqual(['mad', 'all']);
  });

  it('bajo Guadalajara quedan los de GDL, Zapopan, "all" y multi-ciudad, en el mismo orden', () => {
    expect(filterNearbyByActiveCity(rows, 'guadalajara').map((b) => b.id)).toEqual(['esperanza', 'zap', 'all', 'multi']);
  });

  it('sin filas o con filas no válidas devuelve lista vacía', () => {
    expect(filterNearbyByActiveCity([], 'madrid')).toEqual([]);
    expect(filterNearbyByActiveCity(null, 'madrid')).toEqual([]);
    expect(filterNearbyByActiveCity(undefined, 'madrid')).toEqual([]);
  });
});

describe('Cableado: «Cerca de ti» solo en la ciudad activa', () => {
  it('HomeView filtra por ciudad activa y monta la sección con la lista filtrada', () => {
    const src = read('../views/HomeView.jsx');
    expect(src).toContain('filterNearbyByActiveCity(nearbyBusinesses, activeCity)');
    expect(src).toContain('nearbyInCity');
    expect(src).toContain('!search && activeCat === "explorar" && nearbyInCity.length > 0');
    expect(src).toContain('list={nearbyInCity}');
  });

  it('MapView aplica el mismo filtro y conserva el fallback a allNearby', () => {
    const src = read('../views/MapView.jsx');
    expect(src).toContain('filterNearbyByActiveCity(nearbyBusinesses, activeCity)');
    expect(src).toContain('allNearby.filter(b => displayedPinIds.has(b.id))');
  });

  it('nearby.js exporta los helpers y documenta por qué el gate no es por distancia', () => {
    const src = read('../lib/nearby.js');
    expect(src).toContain('export function belongsToActiveCity');
    expect(src).toContain('export function filterNearbyByActiveCity');
    expect(src).toContain('Punto Sur');
  });
});

describe('Cableado: el gate no se queda pegado con la zona metropolitana estrecha (fluidez 4ª pasada, nº 3)', () => {
  it('el memo nearbyInCity depende de cities.length', () => {
    const src = read('../views/HomeView.jsx');
    const at = src.indexOf('filterNearbyByActiveCity(nearbyBusinesses, activeCity)');
    expect(at).toBeGreaterThan(0);
    const deps = src.slice(at, src.indexOf(');', at));
    expect(deps).toContain('cities.length');
  });

  it('belongsToActiveCity con METRO_ZONES vacío y tras updateMetroZones (la carrera)', () => {
    // Sin zonas pobladas, Zapopan no pertenece a Guadalajara...
    Object.keys(METRO_ZONES).forEach((k) => delete METRO_ZONES[k]);
    expect(belongsToActiveCity(ZAPOPAN, 'guadalajara')).toBe(false);
    // ...y en cuanto se pueblan (mismo flujo que set({ cities })), sí.
    updateMetroZones([
      { slug: 'guadalajara', state: 'Jalisco', metro_zone: 'guadalajara' },
      { slug: 'zapopan', state: 'Jalisco;guadalajara' },
    ]);
    expect(belongsToActiveCity(ZAPOPAN, 'guadalajara')).toBe(true);
    // Limpieza: no dejar la zona poblada para otros archivos.
    Object.keys(METRO_ZONES).forEach((k) => delete METRO_ZONES[k]);
  });
});
