// Pines ocultos en navegación (6 dic 2026, Jonathan: más rápido y
// limpio al manejar): al iniciar la navegación se ocultan TODOS los
// pines menos el del destino y la flecha; al salir vuelven. Solo
// ayudantes puros; el cableado vive en GMap.jsx.
import { haversineMeters } from "./placeIdMatch.js";

// Distancia máxima entre un pin de servicio (gasolinera/cajero) y el
// destino elegido para considerarlo EL pin del destino y no
// esconderlo: el destino también puede ser una gasolinera o un
// cajero elegido desde su tarjeta. 15 m cubre el jitter de los
// pines sin tragarse al vecino de enfrente.
export const NAV_DESTINATION_UTILITY_TOLERANCE_M = 15;

// Posición { lat, lng } de un marcador, sea HTMLMarker (getPosition
// devuelve LatLng con .lat()/.lng()) o createOverlayMarker (devuelve
// el objeto { lat, lng } tal cual). null si no se puede leer.
export function markerLatLng(marker) {
  const pos = marker?.getPosition?.();
  if (!pos) return null;
  const lat = typeof pos.lat === "function" ? pos.lat() : pos.lat;
  const lng = typeof pos.lng === "function" ? pos.lng() : pos.lng;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

// ¿Está el marcador a menos de `meters` de `pos`?
export function isMarkerNearPosition(marker, pos, meters) {
  if (!pos || !Number.isFinite(pos.lat) || !Number.isFinite(pos.lng)) return false;
  const at = markerLatLng(marker);
  if (!at) return false;
  return haversineMeters(pos.lat, pos.lng, at.lat, at.lng) < meters;
}

// ¿Es este pin de servicio el destino elegido? (El destino de una
// ruta puede ser una gasolinera o un cajero: su tarjeta también abre
// la ruta.) `selected` es el pin destino con lat/lng.
export function isDestinationUtilityPin(marker, selected, toleranceM = NAV_DESTINATION_UTILITY_TOLERANCE_M) {
  if (!selected) return false;
  // lat/lng llegan como texto de la base (como en el resto de GMap,
  // que usa parseFloat(selected.lat)): el parseFloat va ANTES de la
  // guarda, porque Number.isFinite('20.676') es falso.
  const pos = { lat: parseFloat(selected.lat), lng: parseFloat(selected.lng) };
  if (!Number.isFinite(pos.lat) || !Number.isFinite(pos.lng)) return false;
  return isMarkerNearPosition(marker, pos, toleranceM);
}

// De la lista de pines del clusterer, los que se esconden al iniciar
// la navegación: todos menos el pin del destino (`keep`, que puede
// ser null si el destino no es un pin de negocio/evento). La lista
// que devuelve es la que hay que volver a agregar al salir.
export function navHiddenPins(pins, keep) {
  return (pins || []).filter((p) => p !== keep);
}
