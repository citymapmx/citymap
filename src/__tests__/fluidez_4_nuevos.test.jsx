import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { nearbyPoolKind, shouldRecomputeNearby } from '../lib/nearby.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Fluidez 4ª pasada (29 nov 2026), nº 2: «Cerca de ti» se quedaba con la
// lista calculada sobre el pool corto (mapPins, primeros 20 por plan)
// aunque luego llegaran los cityPins (la ciudad completa ligera). La
// guarda por clave (`nearbyBusinessesKey`) impedía re-evaluar aunque el
// efecto se re-disparara: añadir la dependencia al efecto sin tocar la
// guarda no arreglaba nada. La lista guarda ahora de qué pool salió
// (`nearbyBusinessesPool`) y solo se re-evalúa si el pool mejoró, en
// local y sin descargar nada.

describe('nearbyPoolKind', () => {
  const pins = [{ id: 'a' }, { id: 'b' }];

  it('cityPins con ciudad → cityPins:<ciudad>', () => {
    expect(nearbyPoolKind(pins, 'guadalajara')).toBe('cityPins:guadalajara');
  });

  it('cityPins vacíos o sin ciudad → mapPins', () => {
    expect(nearbyPoolKind([], 'guadalajara')).toBe('mapPins');
    expect(nearbyPoolKind(pins, null)).toBe('mapPins');
    expect(nearbyPoolKind(null, 'guadalajara')).toBe('mapPins');
    expect(nearbyPoolKind(undefined, undefined)).toBe('mapPins');
  });
});

describe('shouldRecomputeNearby', () => {
  it('mapPins → cityPins re-evalúa (el pool mejoró)', () => {
    expect(shouldRecomputeNearby('mapPins', 'cityPins:guadalajara')).toBe(true);
  });

  it('cambio de ciudad en cityPins re-evalúa', () => {
    expect(shouldRecomputeNearby('cityPins:guadalajara', 'cityPins:zapopan')).toBe(true);
  });

  it('mismo pool no re-evalúa', () => {
    expect(shouldRecomputeNearby('mapPins', 'mapPins')).toBe(false);
    expect(shouldRecomputeNearby('cityPins:guadalajara', 'cityPins:guadalajara')).toBe(false);
  });

  it('network nunca re-pide (top 20 completo del servidor)', () => {
    expect(shouldRecomputeNearby('network', 'cityPins:guadalajara')).toBe(false);
    expect(shouldRecomputeNearby('network', 'mapPins')).toBe(false);
  });

  it('de ciudad completa a 20 por plan no re-evalúa (empeoramiento)', () => {
    expect(shouldRecomputeNearby('cityPins:guadalajara', 'mapPins')).toBe(false);
  });

  it('sin pool guardado no re-evalúa', () => {
    expect(shouldRecomputeNearby(null, 'cityPins:guadalajara')).toBe(false);
    expect(shouldRecomputeNearby(undefined, 'cityPins:guadalajara')).toBe(false);
  });
});

describe('Cableado: re-evaluación con los cityPins', () => {
  it('HomeView re-dispara el loader cuando llegan los cityPins', () => {
    const src = read('../views/HomeView.jsx');
    expect(src).toContain('cityPins.length');
    const at = src.indexOf('loadNearbyBusinesses(userCoords.lat, userCoords.lng)');
    expect(at).toBeGreaterThan(0);
    const deps = src.slice(at, src.indexOf(']);', at));
    expect(deps).toContain('cityPinsLength');
  });

  it('MapView re-dispara con cityPinsFull.length', () => {
    const src = read('../views/MapView.jsx');
    const at = src.indexOf('loadNearbyBusinesses(userCoords.lat, userCoords.lng)');
    expect(at).toBeGreaterThan(0);
    const deps = src.slice(at, src.indexOf(']);', at));
    expect(deps).toContain('cityPinsFull.length');
  });

  it('el loader guarda el pool y re-evalúa solo si mejoró (sin bucle)', () => {
    const src = read('../store/useDataStore.js');
    const at = src.indexOf('loadNearbyBusinesses: async');
    expect(at).toBeGreaterThan(0);
    const fn = src.slice(at, src.indexOf('loadData:', at));
    expect(fn).toContain('nearbyBusinessesPool');
    expect(fn).toContain('shouldRecomputeNearby');
    expect(fn).toContain('nearbyPoolKind');
    // El loader solo lee cityPins, nunca los escribe: si los tocara, el
    // efecto que depende de cityPins.length se re-dispararía en bucle.
    expect(fn).not.toContain('set({ cityPins');
    expect(fn).not.toContain('cityPins:');
  });
});
