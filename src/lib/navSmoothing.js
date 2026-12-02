// Suavizado de la flecha de navegación (1 dic 2026, Jonathan: el
// movimiento del pin se siente a jaloneos y rebotes): la flecha ya no
// salta de un fix de GPS al siguiente. Tres piezas, todas puras y
// probadas sin el mapa:
//
// 1. snapNavPosition: proyecta el fix crudo sobre la polilínea de la
//    ruta que queda (map matching). La flecha se muestra sobre la
//    calle, sin brincos laterales por el ruido del GPS.
// 2. smoothNavStep: entre fixes, la posición mostrada se desliza
//    hacia el objetivo con un suavizado exponencial (constante de
//    tiempo ~350 ms): llega casi al objetivo antes del siguiente fix
//    (~1 s) sin pararse en seco ni pasarse de largo.
// 3. La cámara sigue a la posición interpolada, no al fix crudo
//    (eso vive en GMap: setCenter por frame en el loop rAF).
//
// Decisión documentada (el encargo la pedía explícita): el PROGRESO
// (avance de pasos, metros restantes, llegada) y la DESVIACIÓN
// (>50 m, 2 fixes) se miden SIEMPRE con la posición GPS CRUDA, no
// con la pegada a la ruta. Si se midieran con la pegada, el desvío
// nunca se detectaría (la proyección siempre cae sobre la ruta) y
// el avance se quedaría quieto en los tramos sin polilínea. La
// posición pegada + interpolada es SOLO presentación: la flecha y
// la cámara. Por eso el snap vive en MapView (donde están los pasos
// y la posición cruda) y la interpolación en GMap (donde están el
// marcador y el mapa).

import { haversineMeters } from "./placeIdMatch.js";
import { projectOnPolyline, NAV_OFF_ROUTE_METERS } from "./navigation.js";

// Radio de pegado a la ruta (m): el mismo que define estar fuera de
// ruta (NAV_OFF_ROUTE_METERS). Dentro de 50 m se considera que se va
// por la ruta (el GPS tiene ruido) y la flecha se muestra sobre
// ella; más lejos, se muestra la posición cruda y el desvío dispara
// el recálculo solo. Así, al desviarse o durante el recálculo, la
// flecha vuelve sola a la posición cruda sin código especial.
export const NAV_SNAP_METERS = NAV_OFF_ROUTE_METERS;

// Constante de tiempo del deslizamiento (ms): con fixes cada ~1 s,
// la flecha cubre ~94% del tramo antes del siguiente fix (1 -
// e^(-1000/350)): se desliza de forma continua sin llegar a pararse
// del todo. Con fixes más rápidos converge igual sin pasarse.
export const NAV_SMOOTH_TAU_MS = 350;

// Salto mayor que esto (m) no se desliza: la flecha salta directo al
// objetivo (primer fix tras iniciar, o salto grande del GPS). Si no,
// tardaría segundos en cruzar el mapa con el deslizamiento.
export const NAV_SMOOTH_TELEPORT_METERS = 150;

// Proyecta una posición cruda sobre la polilínea de la ruta que queda
// (desde stepIndex en adelante). Devuelve el punto proyectado si está
// a menos de NAV_SNAP_METERS de la ruta; si no, la posición cruda tal
// cual. Sin pasos, también la cruda. Nunca inventa posición: solo
// elige entre la cruda y su proyección.
export function snapNavPosition(raw, steps, stepIndex = 0) {
  if (!raw || !Number.isFinite(raw.lat) || !Number.isFinite(raw.lng)) return raw;
  const list = Array.isArray(steps) ? steps : [];
  const path = [];
  for (let i = Math.max(0, stepIndex || 0); i < list.length; i++) {
    const p = Array.isArray(list[i]?.path) ? list[i].path : [];
    if (p.length > 0) path.push(...p);
  }
  if (path.length === 0) return raw;
  const proj = projectOnPolyline(raw, path);
  if (!Number.isFinite(proj.lat) || !Number.isFinite(proj.lng)) return raw;
  if (proj.distanceMeters > NAV_SNAP_METERS) return raw;
  return { lat: proj.lat, lng: proj.lng };
}

// Un paso del deslizamiento: mueve `displayed` hacia `target` según
// el tiempo transcurrido (dtMs) con suavizado exponencial. Sin
// sobrepasar el objetivo (el factor es < 1) y sin moverse si no hay
// tiempo o no hay objetivo. Si están a más de `teleportMeters`, devuelve
// el objetivo directo (la flecha no cruza el mapa deslizándose en el
// primer fix; la cámara pasa Infinity para volar suave incluso lejos).
export function smoothNavStep(displayed, target, dtMs, teleportMeters = NAV_SMOOTH_TELEPORT_METERS) {
  if (!target || !Number.isFinite(target.lat) || !Number.isFinite(target.lng)) return displayed;
  if (!displayed || !Number.isFinite(displayed.lat) || !Number.isFinite(displayed.lng)) return target;
  const gap = haversineMeters(displayed.lat, displayed.lng, target.lat, target.lng);
  if (gap > teleportMeters) return target;
  if (gap < 0.01) return target;
  const dt = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
  if (dt <= 0) return displayed;
  const alpha = 1 - Math.exp(-dt / NAV_SMOOTH_TAU_MS);
  return {
    lat: displayed.lat + (target.lat - displayed.lat) * alpha,
    lng: displayed.lng + (target.lng - displayed.lng) * alpha,
  };
}
