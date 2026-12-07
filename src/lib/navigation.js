// Navegación guiada en vivo (30 nov 2026, Jonathan, con 2 capturas
// de referencia): al pulsar «Iniciar ruta» el mapa sigue al usuario,
// la flecha azul gira con su rumbo y el panel muestra la siguiente
// maniobra con la calle y los metros que faltan.
//
// Todo es matemática pura sobre los pasos de la ruta (los de
// `parseRouteSteps`, con su polilínea): nada de calles, instrucciones
// ni distancias inventadas. El mapa SÍ gira en navegación (30 nov
// 2026, Jonathan: que el mapa gire como Google Maps): en mapa
// vectorial (mapId) `map.setHeading` gira el mapa con el rumbo y la
// flecha apunta arriba; con norte arriba (tap en la brújula) o en
// mapa raster / oscuro (sin vector) la flecha gira con el rumbo como
// antes. Sin mapa vectorial el giro no hace nada: el código lo guarda
// con `getRenderingType() === 'VECTOR'`.
//
// El rumbo es UNO solo para la flecha, el cono y la aguja de la
// brújula (resolveNavHeading): GPS fresco cuando se mueve, orientación
// del teléfono cuando se está quieto, rumbo del primer tramo de la
// ruta al iniciar, último rumbo conocido, y norte solo si no hay nada.
//
// Umbrales: se avanza al siguiente paso cuando faltan menos de 15 m
// para terminar el paso actual; se considera desvío estar a más de
// 50 m de la polilínea que queda (en 2 fixes seguidos con buena
// precisión); se considera llegada que queden menos de 25 m de ruta
// o menos de 50 m en línea recta al destino.

import { haversineMeters } from "./placeIdMatch.js";
import { normalizeHeading, headingDelta } from "./compass.js";

// Paso máximo del giro del mapa por actualización (grados) y zona
// muerta (grados): el mapa gira suave hacia el rumbo sin dar vueltas
// completas ni temblar con cada grado que cambia el GPS.
export const NAV_MAP_HEADING_STEP_DEG = 20;
export const NAV_MAP_HEADING_DEAD_ZONE_DEG = 4;

// Épsilon de cámara quieta en navegación (4 dic 2026, mapa en blanco
// al iniciar ruta): por debajo de 1e-7° (~1 cm) el centro no se movió
// de forma apreciable. El loop rAF de GMap salta el setCenter en ese
// caso: con el GPS quieto el setCenter por frame (777 llamadas en
// ~15 s) congelaba la transición de zoom 15→18 sin completar.
export const NAV_CAM_STILL_EPS_DEG = 1e-7;

// ¿Se movió la cámara de forma apreciable? Devuelve false si el nuevo
// centro difiere del actual en menos del épsilon en lat y lng (cámara
// quieta). Sin datos válidos devuelve true (mejor centrar que quedarse
// sin centro).
export function camMoved(from, to, epsDeg = NAV_CAM_STILL_EPS_DEG) {
  if (!from || !to) return true;
  if (!Number.isFinite(from.lat) || !Number.isFinite(from.lng)
    || !Number.isFinite(to.lat) || !Number.isFinite(to.lng)) return true;
  return Math.abs(to.lat - from.lat) >= epsDeg || Math.abs(to.lng - from.lng) >= epsDeg;
}

// Paso suave del rumbo del mapa hacia el objetivo por el camino corto
// (30 nov 2026, mapa que gira en navegación): de 350° a 10° son +20°
// por el 0, no -340°; de 10° a 350° son -20°. Dentro de la zona muerta
// no se mueve (no tiembla); si el paso alcanza, llega al objetivo.
// Sin objetivo válido se queda donde está.
export function smoothMapHeading(current, target, maxStepDeg = NAV_MAP_HEADING_STEP_DEG, deadZoneDeg = NAV_MAP_HEADING_DEAD_ZONE_DEG) {
  if (!Number.isFinite(target)) return Number.isFinite(current) ? normalizeHeading(current) : 0;
  if (!Number.isFinite(current)) return normalizeHeading(target);
  const delta = headingDelta(current, target);
  if (Math.abs(delta) <= deadZoneDeg) return normalizeHeading(current);
  if (Math.abs(delta) <= maxStepDeg) return normalizeHeading(target);
  return normalizeHeading(current + Math.sign(delta) * maxStepDeg);
}

// Desplazamiento del pin con el mapa girado (30 nov 2026): el pin va
// yOffsetPx debajo del centro de la pantalla. Con rumbo 0 ese «abajo»
// es el sur en el mundo (dx 0, dy -yOffset, como siempre); con el mapa
// girado H, el «abajo» de la pantalla es el rumbo 180 + H en el
// mundo: (sin H * yOffset, -cos H * yOffset). Devuelve el vector en
// las mismas unidades que yOffsetPx (el llamador lo divide por la
// escala del zoom destino, como hacía antes con la y sola).
export function pinOffsetForHeading(yOffsetPx, headingDeg) {
  const rad = (normalizeHeading(Number.isFinite(headingDeg) ? headingDeg : 0) * Math.PI) / 180;
  return { dx: Math.sin(rad) * yOffsetPx, dy: -Math.cos(rad) * yOffsetPx };
}

// Flecha de navegación baja en pantalla (30 nov 2026, Jonathan: con
// la flecha al centro se ve poca ruta por delante; 6 dic 2026,
// Jonathan: más centrada): en navegación la flecha queda al 60% del
// alto visible del mapa, para ver más ruta por delante sin que el
// punto quede tan abajo. El desplazamiento respecto al centro es esa
// fracción menos la mitad (0.10 del alto del mapa).
export const NAV_ARROW_SCREEN_FRACTION = 0.60;
export function navArrowOffsetPx(containerHeightPx) {
  if (!Number.isFinite(containerHeightPx) || containerHeightPx <= 0) return 0;
  return Math.round(containerHeightPx * (NAV_ARROW_SCREEN_FRACTION - 0.5));
}

export const NAV_STEP_ADVANCE_METERS = 15;
export const NAV_OFF_ROUTE_METERS = 50;
export const NAV_ARRIVAL_METERS = 25;

// Llegada también por proximidad en línea recta al destino
// (30 nov 2026, análisis de la sección): si la calle termina a más
// de 25 m del local (plaza, centro comercial), la llegada por ruta
// restante no se dispara nunca y solo queda pulsar «Finalizar».
export const NAV_ARRIVAL_STRAIGHT_METERS = 50;

// Un fix de GPS con precisión peor que esto no es fiable para decir
// que el usuario se desvió (30 nov 2026, análisis de la sección):
// entre edificios la precisión baja a 100–200 m y un solo fix malo
// disparaba «Recalculando ruta…» y reseteaba los pasos.
export const NAV_BAD_FIX_ACCURACY_METERS = 65;
// Y aun con buena precisión, el desvío tiene que repetirse en 2
// fixes seguidos antes de recalcular: un salto aislado no basta.
export const NAV_OFF_ROUTE_FIXES = 2;
// Desvío grande (6 dic 2026, arreglo del recálculo al desviarse):
// un desvío de más de 150 m es casi seguro otro camino, no un salto
// del GPS. Entre edificios la precisión cae a 100–200 m y con la
// puerta vieja (2 fixes seguidos con ≤65 m) la racha nunca se
// completaba y el recálculo nunca se disparaba: el aviso
// «Recalculando ruta…» no salió nunca (Jonathan, 6 dic 2026).
// Con un desvío así basta UN fix, aunque su precisión sea mediocre
// (hasta 200 m). Un recálculo falso cuesta poco —una petición de
// ruta y el aviso— y la ruta nueva vuelve a pegarse al camino; un
// desvío grande con precisión peor que 200 m sigue sin contar
// (salto de torre o fix sin fiabilidad alguna).
export const NAV_BIG_OFF_ROUTE_METERS = 150;
export const NAV_BIG_OFF_ROUTE_MAX_ACCURACY_METERS = 200;
// Para salir del modo de baja precisión (MAPA-M12): hacen falta
// 3 fixes seguidos con buena precisión (<= 65 m); uno solo puede
// ser suerte (un fix bueno aislado entre túneles).
export const NAV_LOW_ACCURACY_RECOVER_FIXES = 3;

// Un rumbo de GPS se considera fresco (manda sobre la orientación
// del teléfono) si llegó hace menos de 5 s: quieto, el GPS deja de
// entregar rumbo y la orientación del teléfono toma el relevo.
export const NAV_GPS_FRESH_MS = 5000;

// Rumbo en grados (0 = norte, 90 = este) entre dos puntos.
export function bearingBetween(a, b) {
  if (!a || !b) return null;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const deg = (Math.atan2(y, x) * 180) / Math.PI;
  return (deg + 360) % 360;
}

// Rumbo del primer tramo de la ruta desde una posición: el rumbo
// hacia el primer punto de la polilínea que esté a más de 5 m, para
// que al iniciar la navegación (quieto, sin rumbo de GPS ni de
// brújula) la flecha apunte por donde va la ruta y no al norte
// (30 nov 2026, Jonathan: quieto la flecha marcaba el norte mientras
// la ruta salía hacia el sur por C. Río Tlapa). Si la ruta es más
// corta que 5 m, el rumbo es hacia su último punto.
export function routeStartBearing(steps, position) {
  if (!position || !Number.isFinite(position.lat) || !Number.isFinite(position.lng)) return null;
  const path = [];
  for (const s of Array.isArray(steps) ? steps : []) {
    const p = Array.isArray(s?.path) ? s.path : [];
    if (p.length > 0) path.push(...p);
  }
  if (path.length === 0) return null;
  for (const pt of path) {
    if (!Number.isFinite(pt?.lat) || !Number.isFinite(pt?.lng)) continue;
    if (haversineMeters(position.lat, position.lng, pt.lat, pt.lng) > 5) {
      return bearingBetween(position, pt);
    }
  }
  const last = path[path.length - 1];
  if (!Number.isFinite(last?.lat) || !Number.isFinite(last?.lng)) return null;
  if (haversineMeters(position.lat, position.lng, last.lat, last.lng) < 0.5) return null;
  return bearingBetween(position, last);
}

// Rumbo por desplazamiento ACUMULADO desde un ancla (2 dic 2026,
// Jonathan: en Chrome Android el mapa no giraba al doblar en ciudad):
// el GPS no entrega rumbo parado o despacio y el `coords.heading`
// de Chrome es null a baja velocidad. El respaldo viejo pedía más
// de 5 m entre DOS fixes seguidos (~1 s), así que a menos de
// ~18 km/h nunca salía rumbo y el mapa se quedaba en el rumbo
// inicial, sin girar en las esquinas. Con ancla, el desplazamiento
// se acumula entre fixes hasta pasar los 5 m y el rumbo sale aunque
// se vaya despacio; el llamador mueve el ancla a la posición actual
// cada vez que hay rumbo (del GPS o de aquí), así que el ancla no
// se queda atrás. Parado (velocidad conocida <0,5 m/s) o con
// precisión mala no se calcula: el jitter del GPS giraría el mapa
// solo. Sin ancla o sin posición, null.
export const NAV_BEARING_MIN_METERS = 5;
export const NAV_BEARING_MIN_SPEED_MPS = 0.5;
export function bearingFromAnchor(anchor, next, { speed = null, accuracy = null } = {}) {
  if (!anchor || !next) return null;
  if (Number.isFinite(speed) && speed < NAV_BEARING_MIN_SPEED_MPS) return null;
  if (Number.isFinite(accuracy) && accuracy > NAV_BAD_FIX_ACCURACY_METERS) return null;
  if (haversineMeters(anchor.lat, anchor.lng, next.lat, next.lng) < NAV_BEARING_MIN_METERS) return null;
  return bearingBetween(anchor, next);
}

// Rumbo unificado de navegación (30 nov 2026): UNA sola fuente para
// la flecha azul, el cono y la aguja de la brújula, todos con la misma
// convención (0° = norte, sentido horario). Prioridad: (1) rumbo del
// GPS si está fresco (menos de NAV_GPS_FRESH_MS); (2) orientación del
// teléfono (brújula del dispositivo, que sí sabe hacia dónde se está
// volteando aunque no se mueva); (3) rumbo del primer tramo de la
// ruta; (4) último rumbo conocido; (5) norte (0°). Un valor `null`
// en una fuente significa que esa fuente no tiene rumbo.
export function resolveNavHeading({ gpsHeading, gpsHeadingAtMs, deviceHeading, routeBearing, lastHeading, now = Date.now() }) {
  if (
    Number.isFinite(gpsHeading) &&
    Number.isFinite(gpsHeadingAtMs) &&
    now - gpsHeadingAtMs < NAV_GPS_FRESH_MS
  ) {
    return gpsHeading;
  }
  if (Number.isFinite(deviceHeading)) return deviceHeading;
  if (Number.isFinite(routeBearing)) return routeBearing;
  if (Number.isFinite(lastHeading)) return lastHeading;
  return 0;
}

// Longitud de una polilínea en metros (suma de haversine tramo a tramo).
export function polylineLength(path) {
  if (!Array.isArray(path) || path.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    total += haversineMeters(path[i - 1].lat, path[i - 1].lng, path[i].lat, path[i].lng);
  }
  return total;
}

// Punto más cercano de una polilínea (proyección equirectangular,
// válida a la escala de una ruta urbana): el punto proyectado sobre
// la polilínea, su distancia en metros y cuántos metros hay desde el
// inicio de la polilínea hasta ese punto. Es la base del map matching
// de la flecha (1 dic 2026, Jonathan: que no se sientan jaloneos):
// la flecha se muestra sobre la calle, no sobre el punto crudo del
// GPS con sus metros de ruido.
export function projectOnPolyline(point, path) {
  if (!point || !Array.isArray(path) || path.length === 0) {
    return { lat: null, lng: null, distanceMeters: Infinity, alongMeters: 0 };
  }
  if (path.length === 1) {
    return {
      lat: path[0].lat,
      lng: path[0].lng,
      distanceMeters: haversineMeters(point.lat, point.lng, path[0].lat, path[0].lng),
      alongMeters: 0,
    };
  }
  // Equirectangular: 1 grado de latitud ~111320 m; la longitud se
  // ajusta por el coseno de la latitud media.
  const latRef = (point.lat * Math.PI) / 180;
  const kx = 111320 * Math.cos(latRef);
  const ky = 111320;
  const px = point.lng * kx;
  const py = point.lat * ky;
  let best = { lat: null, lng: null, distanceMeters: Infinity, alongMeters: 0 };
  let acc = 0;
  for (let i = 1; i < path.length; i++) {
    const ax = path[i - 1].lng * kx;
    const ay = path[i - 1].lat * ky;
    const bx = path[i].lng * kx;
    const by = path[i].lat * ky;
    const dx = bx - ax;
    const dy = by - ay;
    const segLen = Math.hypot(dx, dy);
    const t = segLen === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (segLen * segLen)));
    const cx = ax + dx * t;
    const cy = ay + dy * t;
    const dist = Math.hypot(px - cx, py - cy);
    if (dist < best.distanceMeters) {
      best = { lat: cy / ky, lng: cx / kx, distanceMeters: dist, alongMeters: acc + segLen * t };
    }
    acc += segLen;
  }
  return best;
}

// Distancia mínima a una polilínea y metros hasta ese punto (misma
// proyección que projectOnPolyline, sin el punto).
export function nearestOnPolyline(point, path) {
  const p = projectOnPolyline(point, path);
  return { distanceMeters: p.distanceMeters, alongMeters: p.alongMeters };
}

// Racha de fixes seguidos fuera de ruta (30 nov 2026, análisis de
// la sección): un fix con mala precisión (accuracy mayor que
// NAV_BAD_FIX_ACCURACY_METERS) no cuenta y resetea la racha, porque
// su posición no es fiable; un fix dentro de ruta también la resetea.
// Solo con NAV_OFF_ROUTE_FIXES seguidos fuera se recalcula.
// Desvío grande (6 dic 2026): con más de NAV_BIG_OFF_ROUTE_METERS
// de la polilínea basta UN fix, aunque su precisión sea mediocre
// (hasta NAV_BIG_OFF_ROUTE_MAX_ACCURACY_METERS) —entre edificios la
// precisión cae a 100–200 m y la racha de 2 fixes buenos nunca se
// completaba—. Devuelve NAV_OFF_ROUTE_FIXES para que el que llama
// dispare el recálculo en ese mismo fix. Sin offRouteMeters (el que
// llama no lo pasa) se comporta como antes.
export function nextOffRouteStreak(streak, offRoute, accuracy, offRouteMeters) {
  if (!offRoute) return 0;
  if (Number.isFinite(offRouteMeters) && offRouteMeters >= NAV_BIG_OFF_ROUTE_METERS) {
    const tooBad = Number.isFinite(accuracy) && accuracy > NAV_BIG_OFF_ROUTE_MAX_ACCURACY_METERS;
    if (!tooBad) return NAV_OFF_ROUTE_FIXES;
  }
  if (Number.isFinite(accuracy) && accuracy > NAV_BAD_FIX_ACCURACY_METERS) return 0;
  return (Number.isFinite(streak) ? streak : 0) + 1;
}

// La maniobra que se muestra es la del SIGUIENTE paso (la que hay que
// hacer al terminar el paso actual), y los metros son lo que queda del
// paso actual. En el último paso no hay siguiente: se muestra el propio
// paso con lo que falta para llegar.
// La instrucción de Google viene en una sola frase («Gira a la derecha
// en C. Lomita»): se parte por la última preposición (en / por /
// hacia) para que la acción quede arriba en chico y la calle abajo en
// grande, como en la referencia. La preposición se queda en la acción
// («Gira a la derecha en» + «C. Lomita»). «Con dirección a» / «en
// dirección a» es relleno de Google y NO se queda: «Gira a la derecha
// con dirección a Río Tizapan» parte en acción «Gira a la derecha» y
// calle «Río Tizapan» (30 nov 2026: antes no se partía y el panel
// mostraba la frase entera arriba y repetida y truncada abajo).
// Fuera de México las instrucciones llegan en el idioma local, así
// que también se parte por las preposiciones en inglés (onto / on /
// toward / towards / to / at): «Turn right onto Main St» parte en
// acción «Turn right onto» y calle «Main St» (30 nov 2026, análisis
// de la sección). Y en francés (sur / vers), alemán (auf / in) y
// portugués (em / para) (MAPA-M13, tanda 2): «Tournez à droite sur
// la Rue de la Paix» parte en acción «Tournez à droite sur» y calle
// «la Rue de la Paix»; sin ellas el panel mostraba la frase entera
// arriba sin calle en grande. Sin preposición, todo es acción.
export function splitStepInstruction(text) {
  const clean = String(text || "").trim();
  if (!clean) return { action: "", street: "" };
  const matches = [...clean.matchAll(/ (con dirección a|en dirección a|dirección a|hacia|en|por|onto|on|toward|towards|to|at|sur|vers|auf|in|em|para) /gi)];
  if (matches.length === 0) return { action: clean, street: "" };
  const last = matches[matches.length - 1];
  const street = clean.slice(last.index + last[0].length).trim();
  // «dirección a» se quita de la acción; la preposición simple se queda.
  const action = /dirección a$/i.test(last[1])
    ? clean.slice(0, last.index).trim()
    : clean.slice(0, last.index + last[0].length).trim();
  // Calle demasiado larga para el panel: no se parte, se muestra la
  // frase entera arriba.
  if (!street || street.length > 48) return { action: clean, street: "" };
  return { action, street };
}

// Lo que queda de un paso desde la posición del usuario: con
// polilínea, lo que falta de ella desde el punto más cercano; sin
// polilínea, la distancia entera del paso (no se puede medir el
// avance dentro de él, y nunca se avanza solo por geometría).
function stepRemaining(position, step) {
  const path = Array.isArray(step?.path) ? step.path : [];
  if (path.length >= 2) {
    const nearest = nearestOnPolyline(position, path);
    return Math.max(0, polylineLength(path) - nearest.alongMeters);
  }
  return Number.isFinite(step?.distanceMeters) ? step.distanceMeters : 0;
}

// Avance de la navegación en un instante: dado el paso actual y la
// posición del usuario, devuelve el paso en el que va, los metros
// hasta la siguiente maniobra, lo que queda de ruta, si se desvió y
// si ya llegó. `totalDurationSeconds` es el tiempo total de la ruta
// (Directions): el tiempo restante se escala por la distancia que
// queda, porque Directions no da tiempos por tramo.
// `options.anchor` ({lat, lng}, solo lo pasa MapView en Transporte):
// posición donde se entró al tramo actual. Histéresis (MAPA-N7,
// tanda 2): parado en una parada o un semáforo, la deriva del GPS
// hace que lo que falta del tramo baje de 15 m y el avance salte al
// tramo siguiente, y el recálculo lo devolvía al anterior (el
// flip-flop de la barra azul); el avance exige además haberse
// desplazado de verdad ≥15 m desde el ancla. Sin ancla, como antes.
export function updateNavigation(steps, stepIndex, position, totalDistanceMeters, totalDurationSeconds, options = {}) {
  const list = Array.isArray(steps) ? steps : [];
  if (list.length === 0 || !position) {
    return { stepIndex: 0, metersToTurn: null, remainingMeters: null, remainingSeconds: null, offRoute: false, offRouteMeters: null, arrived: false };
  }
  let idx = Math.max(0, Math.min(stepIndex || 0, list.length - 1));

  // Distancia a la polilínea que queda (paso actual en adelante): si
  // es más de 50 m, el usuario ya no va por la ruta. Se devuelve
  // también en metros (`offRouteMeters`) para que el que llama
  // distinga un desvío grande de uno chico (6 dic 2026).
  const remainingPath = [];
  for (let i = idx; i < list.length; i++) {
    const p = Array.isArray(list[i].path) ? list[i].path : [];
    if (p.length > 0) remainingPath.push(...p);
  }
  const offRouteMeters = remainingPath.length > 0
    ? nearestOnPolyline(position, remainingPath).distanceMeters
    : null;
  const offRoute = offRouteMeters != null
    ? offRouteMeters > NAV_OFF_ROUTE_METERS
    : false;

  // Avanzar de paso: si ya casi termina el paso actual (menos de 15 m
  // para su final) se pasa al siguiente; en cadena si los pasos son
  // muy cortos. Sin desviarse: el avance solo usa la posición sobre
  // la polilínea del paso, no la distancia en línea recta al final.
  // Con ancla (MAPA-N7, solo Transporte): parado, la deriva del GPS
  // no basta para avanzar — hay que haberse alejado ≥15 m del punto
  // donde se entró al tramo. Sin ancla, como antes.
  const anchor = options?.anchor ?? null;
  const anchorOk = !anchor || !Number.isFinite(anchor?.lat) || !Number.isFinite(anchor?.lng)
    || haversineMeters(anchor.lat, anchor.lng, position.lat, position.lng) >= NAV_STEP_ADVANCE_METERS;
  let current = list[idx];
  let remainingInStep = stepRemaining(position, current);
  while (idx < list.length - 1 && remainingInStep < NAV_STEP_ADVANCE_METERS && anchorOk) {
    idx += 1;
    current = list[idx];
    remainingInStep = stepRemaining(position, current);
  }

  // Lo que queda: lo del paso actual + los pasos enteros que faltan
  // (su distancia de Directions si la trae, si no su polilínea).
  let remainingMeters = remainingInStep;
  for (let i = idx + 1; i < list.length; i++) {
    const s = list[i];
    remainingMeters += Number.isFinite(s.distanceMeters) && s.distanceMeters > 0
      ? s.distanceMeters
      : polylineLength(Array.isArray(s.path) ? s.path : []);
  }
  const remainingSeconds =
    Number.isFinite(totalDurationSeconds) && Number.isFinite(totalDistanceMeters) && totalDistanceMeters > 0
      ? Math.max(0, Math.round((totalDurationSeconds * remainingMeters) / totalDistanceMeters))
      : null;

  // Llegada: por ruta restante (menos de 25 m) o por proximidad en
  // línea recta al destino (menos de 50 m, 30 nov 2026, análisis de
  // la sección): si la calle termina antes del local (plaza, centro
  // comercial), la ruta restante nunca baja de 25 m y el «Llegaste»
  // automático no saldría nunca.
  const dest = list.length ? list[list.length - 1]?.endLocation : null;
  const straightToDest =
    dest && Number.isFinite(dest?.lat) && Number.isFinite(dest?.lng)
      ? haversineMeters(position.lat, position.lng, dest.lat, dest.lng)
      : Infinity;

  return {
    stepIndex: idx,
    metersToTurn: Math.round(remainingInStep),
    remainingMeters: Math.round(remainingMeters),
    remainingSeconds,
    offRoute,
    offRouteMeters: offRouteMeters == null ? null : Math.round(offRouteMeters),
    arrived: remainingMeters < NAV_ARRIVAL_METERS || straightToDest < NAV_ARRIVAL_STRAIGHT_METERS,
  };
}
