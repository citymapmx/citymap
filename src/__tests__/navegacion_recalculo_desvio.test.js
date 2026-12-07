// Recálculo al desviarse: desvío grande recalcula con un solo fix
// (6 dic 2026, Jonathan: se fue por otro camino y la ruta no se
// actualizaba, el aviso «Recalculando ruta…» nunca salió).
//
// Causa: `nextOffRouteStreak` exigía 2 fixes seguidos fuera de ruta
// CON buena precisión (≤65 m) y un fix con peor precisión reseteaba
// la racha. Entre edificios la precisión cae a 100–200 m, así que la
// racha nunca se completaba. Arreglo por magnitud: desvío grande
// (>150 m de la polilínea) recalcula con UN fix aunque su precisión
// sea mediocre (hasta 200 m); desvío chico (50–150 m) mantiene la
// regla vieja de 2 fixes buenos.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  updateNavigation,
  nextOffRouteStreak,
  NAV_OFF_ROUTE_FIXES,
  NAV_OFF_ROUTE_METERS,
  NAV_BAD_FIX_ACCURACY_METERS,
  NAV_BIG_OFF_ROUTE_METERS,
  NAV_BIG_OFF_ROUTE_MAX_ACCURACY_METERS,
} from '../lib/navigation.js';

const mapSrc = readFileSync(new URL('../views/MapView.jsx', import.meta.url), 'utf8');
const navSrc = readFileSync(new URL('../lib/navigation.js', import.meta.url), 'utf8');

// Ruta recta de prueba: un solo paso de ~1 km hacia el este, sobre
// el paralelo 20.6 (1° de longitud ≈ 104 km ahí, así que 0.001° ≈
// 104 m). El destino está al final del paso.
const straightStep = (fromLng = -103.4, toLng = -103.39) => ({
  path: [
    { lat: 20.6, lng: fromLng },
    { lat: 20.6, lng: toLng },
  ],
  startLocation: { lat: 20.6, lng: fromLng },
  endLocation: { lat: 20.6, lng: toLng },
  distanceMeters: 1040,
});

describe('recálculo al desviarse: umbrales del desvío grande', () => {
  it('el desvío grande son 150 m y la precisión mediocre llega a 200 m', () => {
    expect(NAV_OFF_ROUTE_METERS).toBe(50);
    expect(NAV_BIG_OFF_ROUTE_METERS).toBe(150);
    expect(NAV_BIG_OFF_ROUTE_MAX_ACCURACY_METERS).toBe(200);
    expect(NAV_BAD_FIX_ACCURACY_METERS).toBe(65);
    expect(NAV_OFF_ROUTE_FIXES).toBe(2);
  });

  it('desvío grande con mala precisión: UN solo fix dispara el recálculo', () => {
    // El caso de Jonathan: entre edificios, accuracy 100–200 m.
    expect(nextOffRouteStreak(0, true, 100, 200)).toBe(NAV_OFF_ROUTE_FIXES);
    expect(nextOffRouteStreak(0, true, 150, 300)).toBe(NAV_OFF_ROUTE_FIXES);
    expect(nextOffRouteStreak(0, true, 200, 150)).toBe(NAV_OFF_ROUTE_FIXES);
    // Sin accuracy (el fix no la trae): se confía en él, como antes.
    expect(nextOffRouteStreak(0, true, null, 500)).toBe(NAV_OFF_ROUTE_FIXES);
    expect(nextOffRouteStreak(0, true, undefined, 500)).toBe(NAV_OFF_ROUTE_FIXES);
  });

  it('desvío grande con precisión peor que 200 m sigue sin contar', () => {
    // Salto de torre: la posición no es fiable ni para un desvío grande.
    expect(nextOffRouteStreak(0, true, 201, 500)).toBe(0);
    expect(nextOffRouteStreak(1, true, 500, 500)).toBe(0);
  });

  it('desvío chico con mala precisión: sigue sin contar (regla vieja)', () => {
    // Un salto aislado de 80 m con accuracy 150 no dispara nada.
    expect(nextOffRouteStreak(0, true, 150, 80)).toBe(0);
    expect(nextOffRouteStreak(1, true, 100, 100)).toBe(0);
    // Justo por debajo del umbral grande tampoco es desvío grande.
    expect(nextOffRouteStreak(0, true, 150, 149)).toBe(0);
  });

  it('desvío chico con buena precisión: hacen falta 2 fixes seguidos', () => {
    expect(nextOffRouteStreak(0, true, 20, 80)).toBe(1);
    expect(nextOffRouteStreak(1, true, 20, 80)).toBe(2);
    expect(nextOffRouteStreak(1, true, 65, 80)).toBe(2);
    // Un fix dentro de ruta resetea la racha, también con desvío grande previo.
    expect(nextOffRouteStreak(1, false, 20, 0)).toBe(0);
  });

  it('sin el cuarto argumento se comporta como antes (compatibilidad)', () => {
    expect(nextOffRouteStreak(0, true, 20)).toBe(1);
    expect(nextOffRouteStreak(1, true, 20)).toBe(2);
    expect(nextOffRouteStreak(1, true, 150)).toBe(0);
    expect(nextOffRouteStreak(1, true, null)).toBe(2);
  });
});

describe('recálculo al desviarse: updateNavigation devuelve la magnitud del desvío', () => {
  it('posición a ~200 m de la ruta: offRoute y offRouteMeters ≈ 200', () => {
    const steps = [straightStep()];
    // 0.002° de latitud ≈ 222 m al norte de la ruta.
    const progress = updateNavigation(steps, 0, { lat: 20.602, lng: -103.395 }, 1040, 300);
    expect(progress.offRoute).toBe(true);
    expect(progress.offRouteMeters).toBeGreaterThanOrEqual(200);
    expect(progress.offRouteMeters).toBeLessThanOrEqual(250);
  });

  it('posición a ~30 m de la ruta: no es desvío y la magnitud es ≈ 30', () => {
    const steps = [straightStep()];
    const progress = updateNavigation(steps, 0, { lat: 20.60027, lng: -103.395 }, 1040, 300);
    expect(progress.offRoute).toBe(false);
    expect(progress.offRouteMeters).toBeGreaterThanOrEqual(20);
    expect(progress.offRouteMeters).toBeLessThanOrEqual(45);
  });

  it('sin ruta no hay magnitud', () => {
    const progress = updateNavigation([], 0, { lat: 20.6, lng: -103.395 }, 0, 0);
    expect(progress.offRoute).toBe(false);
    expect(progress.offRouteMeters).toBe(null);
  });
});

describe('recálculo al desviarse: el watch pasa la magnitud y conserva el resto', () => {
  it('la llamada al watch lleva progress.offRouteMeters', () => {
    expect(mapSrc).toContain('nextOffRouteStreak(offRouteStreakRef.current, progress.offRoute, accuracy, progress.offRouteMeters)');
    expect(navSrc).toContain('NAV_BIG_OFF_ROUTE_METERS');
    expect(navSrc).toContain('NAV_BIG_OFF_ROUTE_MAX_ACCURACY_METERS');
  });

  it('el toast y la conservación de la ruta vieja siguen intactos', () => {
    expect(mapSrc).toContain('toast$("Recalculando ruta…")');
    expect(mapSrc).toContain('setNavRecalcSeq((s) => s + 1)');
  });
});
