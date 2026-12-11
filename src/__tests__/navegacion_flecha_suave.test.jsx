import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  projectOnPolyline,
  nearestOnPolyline,
  NAV_OFF_ROUTE_METERS,
} from '../lib/navigation.js';
import {
  snapNavPosition,
  smoothNavStep,
  NAV_SNAP_METERS,
  NAV_SMOOTH_TAU_MS,
  NAV_SMOOTH_TELEPORT_METERS,
} from '../lib/navSmoothing.js';
import { haversineMeters } from '../lib/placeIdMatch.js';

const gmapSrc = readFileSync(new URL('../components/GMap.jsx', import.meta.url), 'utf8');
const mapSrc = readFileSync(new URL('../views/MapView.jsx', import.meta.url), 'utf8');
const smoothSrc = readFileSync(new URL('../lib/navSmoothing.js', import.meta.url), 'utf8');

// 1 dic 2026 (Jonathan: el movimiento del pin se siente a jaloneos
// y rebotes): suavizado completo — la flecha se pega a la ruta (map
// matching), se desliza entre fixes con requestAnimationFrame y la
// cámara la sigue con easing. El progreso, la desviación y la llegada
// se siguen midiendo con la posición GPS CRUDA, no con la pegada: si
// no, el desvío nunca se detectaría.

// Ruta de prueba: dos pasos en línea recta hacia el norte, de ~111 m
// cada uno (0.001 grados de latitud ≈ 111 m).
const stepA = {
  text: 'Dirígete al norte por C. Lomita',
  distanceMeters: 111,
  maneuver: 'straight',
  path: [{ lat: 20.6, lng: -103.4 }, { lat: 20.601, lng: -103.4 }],
  startLocation: { lat: 20.6, lng: -103.4 },
  endLocation: { lat: 20.601, lng: -103.4 },
};
const stepB = {
  text: 'Gira a la derecha en C. Cardenal',
  distanceMeters: 111,
  maneuver: 'turn-right',
  path: [{ lat: 20.601, lng: -103.4 }, { lat: 20.602, lng: -103.4 }],
  startLocation: { lat: 20.601, lng: -103.4 },
  endLocation: { lat: 20.602, lng: -103.4 },
};
const STEPS = [stepA, stepB];

describe('projectOnPolyline: la proyección sobre la ruta', () => {
  it('un punto al lado del tramo cae sobre el tramo, con su distancia y su avance', () => {
    // ~11 m al este de la mitad del tramo (0.0001 grados de lng).
    const p = projectOnPolyline({ lat: 20.6005, lng: -103.3999 }, stepA.path);
    expect(p.distanceMeters).toBeGreaterThan(5);
    expect(p.distanceMeters).toBeLessThan(15);
    // La proyección cae en la mitad del tramo: ~55 m de avance.
    expect(p.alongMeters).toBeGreaterThan(45);
    expect(p.alongMeters).toBeLessThan(65);
    // El punto proyectado está sobre la línea (misma longitud).
    expect(Math.abs(p.lng - (-103.4))).toBeLessThan(0.00001);
    expect(Math.abs(p.lat - 20.6005)).toBeLessThan(0.00001);
  });

  it('un punto más allá del final se fija al extremo del tramo', () => {
    const p = projectOnPolyline({ lat: 20.602, lng: -103.4 }, stepA.path);
    expect(p.lat).toBeCloseTo(20.601, 6);
    expect(p.lng).toBeCloseTo(-103.4, 6);
    expect(p.alongMeters).toBeCloseTo(111, 0);
  });

  it('sin polilínea no hay proyección', () => {
    const p = projectOnPolyline({ lat: 20.6, lng: -103.4 }, []);
    expect(p.distanceMeters).toBe(Infinity);
    expect(p.lat).toBeNull();
  });

  it('nearestOnPolyline sigue devolviendo lo mismo tras la refactorización', () => {
    const on = nearestOnPolyline({ lat: 20.6005, lng: -103.4 }, stepA.path);
    expect(on.distanceMeters).toBeLessThan(1);
    expect(on.alongMeters).toBeGreaterThan(45);
    expect(on.alongMeters).toBeLessThan(65);
    const off = nearestOnPolyline({ lat: 20.6005, lng: -103.399 }, stepA.path);
    expect(off.distanceMeters).toBeGreaterThan(50);
    expect(nearestOnPolyline({ lat: 20.6, lng: -103.4 }, []).distanceMeters).toBe(Infinity);
  });
});

describe('snapNavPosition: la flecha sobre la calle', () => {
  it('un fix con ruido al lado de la ruta se pega a la polilínea', () => {
    const raw = { lat: 20.6005, lng: -103.3999 };
    const snapped = snapNavPosition(raw, STEPS, 0);
    expect(Math.abs(snapped.lng - (-103.4))).toBeLessThan(0.00001);
    expect(Math.abs(snapped.lat - 20.6005)).toBeLessThan(0.00001);
  });

  it('el snap solo usa la polilínea que queda desde el paso actual', () => {
    // Fix con ruido (~11 m al este) cerca del final del tramo A, ya
    // recorrido: con paso 0 se pegaría sobre A, pero con paso 1 solo
    // queda B y la proyección se fija a su inicio (20.601), no vuelve
    // hacia atrás sobre A.
    const raw = { lat: 20.6009, lng: -103.3999 };
    const snapped = snapNavPosition(raw, STEPS, 1);
    expect(snapped.lat).toBeCloseTo(20.601, 6);
    expect(snapped.lng).toBeCloseTo(-103.4, 6);
    expect(snapped).not.toEqual(raw);
  });

  it('fuera de ruta (más de 50 m) la flecha vuelve a la posición cruda', () => {
    // ~111 m al este de la ruta: más que el radio de pegado.
    const raw = { lat: 20.6005, lng: -103.399 };
    const snapped = snapNavPosition(raw, STEPS, 0);
    expect(snapped).toEqual(raw);
  });

  it('sin pasos no hay a qué pegarse: se muestra la cruda', () => {
    const raw = { lat: 20.6005, lng: -103.3999 };
    expect(snapNavPosition(raw, [], 0)).toEqual(raw);
    expect(snapNavPosition(raw, null, 0)).toEqual(raw);
  });

  it('el radio de pegado es el mismo que define estar fuera de ruta', () => {
    expect(NAV_SNAP_METERS).toBe(NAV_OFF_ROUTE_METERS);
  });
});

describe('smoothNavStep: el deslizamiento entre fixes', () => {
  it('se acerca al objetivo sin pasarse y converge', () => {
    const from = { lat: 20.6, lng: -103.4 };
    const to = { lat: 20.601, lng: -103.4 }; // ~111 m al norte
    let pos = from;
    // Con fixes cada ~1 s, tras 1 s (60 frames de ~16 ms) debe
    // haber cubierto casi todo el tramo (tau 350 ms: 1 - e^-2.85).
    for (let i = 0; i < 60; i++) pos = smoothNavStep(pos, to, 16);
    expect(haversineMeters(pos.lat, pos.lng, to.lat, to.lng)).toBeLessThan(10);
    // Nunca se pasa del objetivo (la latitud no supera la del destino).
    expect(pos.lat).toBeLessThanOrEqual(to.lat);
    // Sin tiempo no se mueve.
    expect(smoothNavStep(from, to, 0)).toEqual(from);
    // Sin posición mostrada, arranca en el objetivo.
    expect(smoothNavStep(null, to, 16)).toEqual(to);
  });

  it('un salto grande no se desliza: salta directo al objetivo', () => {
    const from = { lat: 20.6, lng: -103.4 };
    const far = { lat: 20.62, lng: -103.4 }; // ~2,2 km
    expect(smoothNavStep(from, far, 16)).toEqual(far);
    expect(NAV_SMOOTH_TELEPORT_METERS).toBe(150);
  });

  it('la constante de tiempo es de ~350 ms', () => {
    expect(NAV_SMOOTH_TAU_MS).toBe(350);
  });

  it('la cámara puede volar sin teletransporte (parámetro explícito)', () => {
    const from = { lat: 20.6, lng: -103.4 };
    const far = { lat: 20.62, lng: -103.4 };
    const step = smoothNavStep(from, far, 16, Infinity);
    // Se mueve hacia el objetivo sin saltar directo a él.
    expect(step.lat).toBeGreaterThan(from.lat);
    expect(step.lat).toBeLessThan(far.lat);
  });
});

describe('cableado: snap en MapView, loop en GMap, cruda para la lógica', () => {
  it('MapView pega la posición mostrada a la ruta en cada fix', () => {
    expect(mapSrc).toContain('snapNavPosition');
    // `steps` es el alias de navRouteStepsRef.current: tramos en
    // Transporte, pasos crudos en los demás modos.
    expect(mapSrc).toContain('setNavPosition(snapNavPosition(next, steps, navStepIndexRef.current))');
    expect(mapSrc).toContain('import { snapNavPosition } from "../lib/navSmoothing.js"');
    // Sin ruta todavía, se muestra la cruda.
    expect(mapSrc).toContain('if (!info || !steps?.length) { setNavPosition(next); return; }');
  });

  it('el progreso, el desvío y la llegada siguen usando la posición cruda', () => {
    // updateNavigation recibe `next` (cruda), no la pegada; en Transporte
    // además lleva el ancla de histéresis (tanda 2, 7 dic 2026).
    expect(mapSrc).toContain('updateNavigation(steps, navStepIndexRef.current, next, info.distanceMeters, info.durationSeconds,');
    expect(mapSrc).toContain('routeMode === "TRANSIT" ? { anchor: navStepAnchorRef.current } : undefined);');
    expect(mapSrc).toContain('setNavOrigin(next)');
    // El rumbo del GPS también sale del desplazamiento crudo, acumulado
    // desde un ancla (2 dic 2026, giro en Chrome Android).
    expect(mapSrc).toContain('bearingFromAnchor(headingAnchorRef.current, next, { speed, accuracy })');
  });

  it('GMap anima la flecha con requestAnimationFrame y limpia el loop', () => {
    expect(gmapSrc).toContain('requestAnimationFrame(tick)');
    // Limpieza del loop (tanda 3: el loop además duerme al llegar y
    // despierta con cada fix; la limpieza sigue cancelando el frame).
    expect(gmapSrc).toContain('cancelAnimationFrame(rafId);');
    // La posición animada vive en refs, no en estado (sin
    // re-renders por frame).
    expect(gmapSrc).toContain('navDisplayRef');
    expect(gmapSrc).toContain('navTargetRef');
    expect(gmapSrc).toContain('smoothNavStep(navDisplayRef.current, target, dt)');
    // Al salir de navegación se resetean las refs del deslizamiento.
    expect(gmapSrc).toContain('navDisplayRef.current = null');
    expect(gmapSrc).toContain('navCameraRef.current = null');
  });

  it('la cámara sigue con setCenter por frame (no panTo por fix) y se desliza', () => {
    expect(gmapSrc).toContain('map.current.setCenter(cam)');
    expect(gmapSrc).toContain('smoothNavStep(navCameraRef.current ?? camTarget, camTarget, dt, Infinity)');
    // El panTo por fix en seguimiento ya no existe.
    expect(gmapSrc).not.toContain('map.current.panTo(navCameraTarget(map.current, ref.current, navPosition.lat, navPosition.lng))');
    // En modo explorar la cámara no se toca (solo se sincroniza).
    expect(gmapSrc).toContain('if (navFollowRef.current) {');
  });

  it('al salir de navegación no queda trabajo en segundo plano', () => {
    // stopNavigation limpia la posición y el loop de GMap se cancela
    // por su cleanup (cancelAnimationFrame) al apagarse navActive.
    expect(mapSrc).toContain('setNavPosition(null)');
    expect(gmapSrc).toContain('if (!ok || !map.current || !navActive) return;');
  });
});
