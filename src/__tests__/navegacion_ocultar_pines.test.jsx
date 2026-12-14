import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  NAV_DESTINATION_UTILITY_TOLERANCE_M,
  markerLatLng,
  isMarkerNearPosition,
  isDestinationUtilityPin,
  navHiddenPins,
} from '../lib/navPins.js';

const gmapSrc = readFileSync(new URL('../components/GMap.jsx', import.meta.url), 'utf8');

// 6 dic 2026 (Jonathan: más rápido y limpio al manejar): al iniciar
// la navegación se ocultan TODOS los pines menos el del destino y la
// flecha; al salir vuelven. La línea de la ruta se queda y en la
// vista previa los pines se quedan como hoy.

const latLngMarker = (lat, lng) => ({
  getPosition: () => ({ lat: () => lat, lng: () => lng }),
});
const plainMarker = (lat, lng) => ({
  getPosition: () => ({ lat, lng }),
});

describe('navPins: lectura de posición del marcador', () => {
  it('lee LatLng con funciones y objeto plano, y null si no hay posición', () => {
    expect(markerLatLng(latLngMarker(20.676, -103.335))).toEqual({ lat: 20.676, lng: -103.335 });
    expect(markerLatLng(plainMarker(20.676, -103.335))).toEqual({ lat: 20.676, lng: -103.335 });
    expect(markerLatLng({})).toBeNull();
    expect(markerLatLng(null)).toBeNull();
    expect(markerLatLng({ getPosition: () => ({ lat: NaN, lng: -103.335 }) })).toBeNull();
  });

  it('mide cercanía: ~10 m sí, ~110 m no', () => {
    const pos = { lat: 20.676, lng: -103.335 };
    expect(isMarkerNearPosition(plainMarker(20.67609, -103.335), pos, 15)).toBe(true);
    expect(isMarkerNearPosition(plainMarker(20.677, -103.335), pos, 15)).toBe(false);
    expect(isMarkerNearPosition(plainMarker(20.67609, -103.335), null, 15)).toBe(false);
  });
});

describe('navPins: destino de servicio y lista a esconder', () => {
  it('la tolerancia del destino-servicio es 15 m', () => {
    expect(NAV_DESTINATION_UTILITY_TOLERANCE_M).toBe(15);
  });

  it('una gasolinera a 10 m del destino ES el destino; a 110 m no', () => {
    const selected = { lat: '20.676', lng: '-103.335' };
    expect(isDestinationUtilityPin(plainMarker(20.67609, -103.335), selected)).toBe(true);
    expect(isDestinationUtilityPin(plainMarker(20.677, -103.335), selected)).toBe(false);
    expect(isDestinationUtilityPin(plainMarker(20.67609, -103.335), null)).toBe(false);
    expect(isDestinationUtilityPin(plainMarker(20.67609, -103.335), { lat: null, lng: '-103.335' })).toBe(false);
  });

  it('navHiddenPins esconde todos menos el destino', () => {
    const a = {}; const b = {}; const c = {};
    expect(navHiddenPins([a, b, c], b)).toEqual([a, c]);
    expect(navHiddenPins([a, b, c], null)).toEqual([a, b, c]);
    expect(navHiddenPins([], b)).toEqual([]);
  });
});

describe('GMap: el pin del destino se marca al seleccionar', () => {
  it('el bucle de negocios marca selectedPinRef cuando sel', () => {
    const start = gmapSrc.indexOf('businesses.forEach(biz => {');
    expect(start).toBeGreaterThan(-1);
    const end = gmapSrc.indexOf('// PINES DE EVENTOS', start);
    expect(end).toBeGreaterThan(start);
    const loop = gmapSrc.slice(start, end);
    expect(loop).toContain('if (sel) selectedPinRef.current = m;');
  });

  it('el bucle de eventos marca selectedPinRef cuando sel', () => {
    const start = gmapSrc.indexOf('events.forEach(ev => {');
    expect(start).toBeGreaterThan(-1);
    const end = gmapSrc.indexOf('const oldPinsSet', start);
    expect(end).toBeGreaterThan(start);
    const loop = gmapSrc.slice(start, end);
    expect(loop).toContain('if (sel) selectedPinRef.current = m;');
  });

  it('el ref se limpia al inicio del efecto de pines', () => {
    const start = gmapSrc.indexOf('const newPins = [];');
    expect(start).toBeGreaterThan(-1);
    const head = gmapSrc.slice(start, start + 400);
    expect(head).toContain('selectedPinRef.current = null;');
  });
});

describe('GMap: ocultar y reponer pines en navegación', () => {
  it('el efecto usa removeMarkers al entrar y addMarkers al salir', () => {
    expect(gmapSrc).toContain('clusterer.current.removeMarkers(toHide, false)');
    // La reposición filtra los retenidos contra los que siguen (tanda 2,
    // N8: los que llegaron navegando no se reponen).
    expect(gmapSrc).toContain('clusterer.current.addMarkers(stillThere, false)');
    expect(gmapSrc).toContain('hiddenNavPinsRef.current.filter((p) => pins.current.includes(p))');
    expect(gmapSrc).toContain('navHiddenPins(pins.current, selectedPinRef.current)');
    expect(gmapSrc).toContain('hiddenNavPinsRef.current = toHide;');
  });

  it('los servicios se esconden salvo el destino y se reponen al salir', () => {
    expect(gmapSrc).toContain('if (isDestinationUtilityPin(m, selected)) return;');
    expect(gmapSrc).toContain('if (!m.getMap()) m.setMap(map.current);');
  });

  it('los servicios que nacen en navegación nacen sin mapa', () => {
    expect(gmapSrc).toContain('map: navActiveRef.current ? null : map.current,');
  });

  it('el efecto corre con navActive (y selected) y no toca la flecha ni la ruta', () => {
    expect(gmapSrc).toContain('}, [ok, mapReady, navActive, selected]);');
    // La línea de la ruta sigue con suppressMarkers: el destino se
    // ve por su pin, no por un marcador del renderer.
    expect(gmapSrc).toContain('suppressMarkers: true');
    // La flecha sigue creándose solo en navegación.
    expect(gmapSrc).toContain("if (!navActive || !navPosition?.lat || !navPosition?.lng) {");
  });
});
