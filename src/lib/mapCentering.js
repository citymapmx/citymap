// Centro del mapa por ciudad.
//
// Las ciudades traen lat/lng en la tabla cities. Si una ciudad no tiene
// coordenadas, se usa el centroide de sus negocios cargados, y si tampoco
// hay negocios, el centro histórico de Tepic (el valor fijo que usaba el
// mapa antes y que dejaba a Guadalajara centrada en Tepic).
import { getKm } from './utils.js';

export const DEFAULT_MAP_CENTER = { lat: 21.5042, lng: -104.8944 };

function toNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function getCityCenter(city, pins) {
  const lat = toNumber(city?.lat);
  const lng = toNumber(city?.lng);
  if (lat !== null && lng !== null) return { lat, lng };

  const pts = (pins || [])
    .map((p) => ({ lat: toNumber(p?.lat), lng: toNumber(p?.lng) }))
    .filter((p) => p.lat !== null && p.lng !== null);
  if (pts.length > 0) {
    return {
      lat: pts.reduce((sum, p) => sum + p.lat, 0) / pts.length,
      lng: pts.reduce((sum, p) => sum + p.lng, 0) / pts.length,
    };
  }

  return { ...DEFAULT_MAP_CENTER };
}

// Hueco para la ruta al encuadrarla con fitBounds (MAPA-R10, tanda
// 1): arriba va el borde inferior REAL de la tarjeta del pin —
// pinCenterOffset es (alto de la tarjeta + su distancia a la parte
// superior del mapa) / 2, así que el borde inferior es el doble. El
// 248 fijo de antes quedaba corto con la tarjeta completa de evento
// (~390-430 px) y el borde superior de la ruta quedaba escondido
// detrás de ella. Abajo va la barra de vista previa (~72 px) +
// safe-area (hasta ~34 px en iPhone con notch): el 60 fijo dejaba el
// borde inferior bajo la barra.
export function routeFitPadding(pinCenterOffsetPx = 0) {
  return {
    top: pinCenterOffsetPx > 0 ? Math.ceil(pinCenterOffsetPx * 2) : 248,
    bottom: 106,
    left: 40,
    right: 40,
  };
}

// ¿El centro aplicado es el fallback de Tepic? (MAPA-R13, tanda 3:
// la ciudad no tiene coords y aún no había pines cuando se centró.)
export function isFallbackCenter(center) {
  if (!center || !Number.isFinite(Number(center.lat)) || !Number.isFinite(Number(center.lng))) return false;
  return getKm(center.lat, center.lng, DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng) <= 0.1;
}

// ¿Recentrar cuando llegan los pines? (MAPA-R13, tanda 3, 4 dic 2026)
// Solo si el centro aplicado era el fallback de Tepic y el nuevo centro
// es un centro real, a más de 1 km del fallback. Si el centro aplicado
// ya era real (coords de la ciudad o centroide de pines), NO se recentra:
// el usuario ya pudo mover el mapa y no se le quita. Pura, para
// probarla sin mapa.
export function shouldRecenterOnPinsArrival(lastAppliedCenter, nextCenter) {
  if (!lastAppliedCenter || !nextCenter) return false;
  if (!isFallbackCenter(lastAppliedCenter)) return false;
  return getKm(nextCenter.lat, nextCenter.lng, DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng) > 1;
}

// Distancia en píxeles de pantalla entre dos coordenadas al zoom actual,
// con la misma proyección Mercator que usa Google Maps (mundo de 256 px en zoom 0).
export function latLngToWorldPoint(lat, lng) {
  const sin = Math.sin((lat * Math.PI) / 180);
  const x = ((lng + 180) / 360) * 256;
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * 256;
  return { x, y };
}

// NOTA (30 nov 2026, análisis de la sección, E17): el reporte las
// marcó como código muerto porque ningún componente las llama hoy.
// Se CONSERVAN (no se borran): `map_centering.test.js` las cubre y
// son la base del futuro «acercar por pin vecino» — decidir si al
// tocar un pin conviene acercar el mapa en vez de abrir su tarjeta
// cuando hay otro pin pegado en pantalla. Borrarlas rompería esos
// tests y esa opción futura.
export function screenPixelDistance(a, b, zoom) {
  const pa = latLngToWorldPoint(a.lat, a.lng);
  const pb = latLngToWorldPoint(b.lat, b.lng);
  const scale = Math.pow(2, zoom);
  const dx = (pb.x - pa.x) * scale;
  const dy = (pb.y - pa.y) * scale;
  return Math.sqrt(dx * dx + dy * dy);
}

// ¿Hay otro pin pegado a este en pantalla? Sirve para decidir si al tocar
// un pin conviene acercar el mapa en vez de abrir su tarjeta.
export function hasCloseNeighbor(target, others, zoom, thresholdPx = 44) {
  return (others || []).some((o) => screenPixelDistance(target, o, zoom) < thresholdPx);
}

// Al abrir la tarjeta de un pin, acercar hasta 15 si el mapa está lejos,
// pero nunca alejar si el usuario ya está cerca.
export function selectionZoom(currentZoom) {
  return Math.max(currentZoom || 13, 15);
}
