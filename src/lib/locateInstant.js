// Botón «Mi ubicación» instantáneo (15 dic 2026, Jonathan: el botón
// tarda). Causa raíz: el botón solo volaba en el callback de
// `requestLocation`, que espera un fix fresco de alta precisión
// (timeout 10 s) aunque la última ubicación conocida ya estuviera
// pintada en el mapa (`userCoords` nace de `cg_coords` sin TTL).
// La cámara quedaba quieta hasta que el GPS respondía.
//
// Ahora: al tocar, la cámara vuela AL INSTANTE a la última ubicación
// conocida (memoria o `cg_coords`) con el vuelo suave de siempre, y
// el fix fresco se pide en paralelo solo para refinar. Si el usuario
// arrastró el mapa mientras el GPS respondía, no se le roba la
// cámara: solo se refina si no interactuó, o si el centro sigue a
// menos de 150 m del punto al que se voló (un arrastre mínimo o
// accidental no cancela el refinado; explorar otra zona, sí).
// Este módulo es puro para probarlo sin mapa ni GPS.

export const LOCATE_REFINE_NEAR_CENTER_M = 150;
export const LOCATE_REFINE_MIN_MOVE_M = 10;

export function isValidCoords(coords) {
  return !!coords
    && Number.isFinite(coords.lat)
    && Number.isFinite(coords.lng)
    && Math.abs(coords.lat) <= 90
    && Math.abs(coords.lng) <= 180;
}

// Última ubicación guardada (`cg_coords`), sin TTL: la misma que
// pinta el punto al abrir. Respaldo por si la de memoria viniera
// vacía; el formato viejo sin `ts` también vale para centrar.
export function parseStoredCoords(raw) {
  try {
    const v = JSON.parse(raw);
    if (!isValidCoords(v)) return null;
    return { lat: v.lat, lng: v.lng };
  } catch {
    return null;
  }
}

export function haversineMeters(a, b) {
  if (!isValidCoords(a) || !isValidCoords(b)) return Infinity;
  const R = 6371000;
  const dLat = (b.lat - a.lat) * Math.PI / 180;
  const dLng = (b.lng - a.lng) * Math.PI / 180;
  const s = Math.sin(dLat / 2) ** 2
    + Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180)
    * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

// ¿Refinar la cámara con el fix fresco? Sin interacción manual,
// siempre (el tap fue explícito). Con arrastre mientras se esperaba,
// solo si el centro sigue cerca del destino instantáneo (o del fix
// si no había última ubicación): si el usuario se fue a mirar otra
// zona, su cámara manda y el punto se actualiza sin moverla.
export function shouldRefineCamera({ interacted = false, center = null, instantTarget = null, fresh = null } = {}) {
  if (!isValidCoords(fresh)) return false;
  if (!interacted) return true;
  const anchor = isValidCoords(instantTarget) ? instantTarget : fresh;
  if (!isValidCoords(center)) return false;
  return haversineMeters(center, anchor) <= LOCATE_REFINE_NEAR_CENTER_M;
}

// Orquesta un tap en «Mi ubicación»:
// 1. Vuelo inmediato a la última ubicación, si hay (síncrono, antes
//    de pedir nada: la cámara nunca espera al GPS).
// 2. Fix fresco en paralelo (`requestFresh` devuelve coords o null
//    si falló/permiso denegado; el aviso al usuario lo da quien
//    pide, aquí solo se garantiza que el estado de carga se limpia).
// 3. Refinado suave al llegar, salvo que el usuario haya movido el
//    mapa (ver shouldRefineCamera) o que el fix caiga encima del
//    punto ya centrado (<10 m: re-volar sería parpadeo gratis).
// Sin última ubicación: no hay vuelo inmediato y se centra al
// llegar el fix, como antes, con `onLoading` marcando la espera.
export async function runInstantLocate({
  lastKnown = null,
  fly,
  requestFresh,
  getCenter = () => null,
  wasInteracted = () => false,
  onLoading = () => {},
} = {}) {
  const instantTarget = isValidCoords(lastKnown)
    ? { lat: lastKnown.lat, lng: lastKnown.lng }
    : null;
  if (instantTarget) fly?.(instantTarget);
  if (typeof requestFresh !== 'function') {
    return { status: instantTarget ? 'instant-only' : 'no-location', instantTarget, fresh: null, refined: false };
  }
  onLoading(true);
  try {
    const fresh = await requestFresh();
    if (!isValidCoords(fresh)) {
      return { status: 'error', instantTarget, fresh: null, refined: false };
    }
    const freshCoords = { lat: fresh.lat, lng: fresh.lng };
    const alreadyThere = instantTarget
      && haversineMeters(instantTarget, freshCoords) < LOCATE_REFINE_MIN_MOVE_M;
    const refined = !alreadyThere && shouldRefineCamera({
      interacted: !!wasInteracted(),
      center: getCenter(),
      instantTarget,
      fresh: freshCoords,
    });
    if (refined) fly?.(freshCoords);
    return { status: 'ok', instantTarget, fresh: freshCoords, refined };
  } catch {
    return { status: 'error', instantTarget, fresh: null, refined: false };
  } finally {
    onLoading(false);
  }
}
