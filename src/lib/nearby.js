// «Cerca de ti» por distancia real (28 nov 2026): la app filtraba todo
// por la ciudad activa, así que estando en Plaza Punto Sur (ciudad
// detectada «San Agustín», que ni existe en la base) decía que estaba
// vacía aunque Campomar, Aloft y los demás están a metros, registrados
// como Guadalajara. Estas funciones calculan la distancia real por GPS
// sin importar la ciudad en la que el negocio esté registrado.
//
// Misma fórmula que getKm en utils.js (haversine, R = 6371 km), para
// que la distancia de esta sección coincida con la que ya muestran las
// tarjetas de búsqueda y de categoría.
export const NEARBY_DEFAULT_RADIUS_KM = 15;
export const NEARBY_MAX_RESULTS = 20;

const EARTH_RADIUS_KM = 6371;
const DEG_TO_RAD = Math.PI / 180;
const KM_PER_DEG_LAT = 111.32;

export function haversineKm(lat1, lng1, lat2, lng2) {
  if (
    lat1 == null || lng1 == null || lat2 == null || lng2 == null ||
    Number.isNaN(Number(lat1)) || Number.isNaN(Number(lng1)) ||
    Number.isNaN(Number(lat2)) || Number.isNaN(Number(lng2))
  ) return null;
  const dLat = (Number(lat2) - Number(lat1)) * DEG_TO_RAD;
  const dLng = (Number(lng2) - Number(lng1)) * DEG_TO_RAD;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(Number(lat1) * DEG_TO_RAD) * Math.cos(Number(lat2) * DEG_TO_RAD) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Caja que encierra el círculo de `radiusKm` alrededor del punto: es lo
// que se le pide a PostgREST (lat/lng con gte/lte); el corte exacto por
// distancia lo hace sortNearbyBusinesses en cliente.
export function boundingBox(lat, lng, radiusKm = NEARBY_DEFAULT_RADIUS_KM) {
  const dLat = radiusKm / KM_PER_DEG_LAT;
  const dLng = radiusKm / (KM_PER_DEG_LAT * Math.cos(Number(lat) * DEG_TO_RAD));
  return {
    minLat: Number(lat) - dLat,
    maxLat: Number(lat) + dLat,
    minLng: Number(lng) - dLng,
    maxLng: Number(lng) + dLng,
  };
}

// Clave de caché del loader: coordenadas redondeadas a 2 decimales
// (celda de ~1,1 km) + radio. Moverse dentro de la misma celda no
// vuelve a pedir al servidor.
export function nearbyCacheKey(lat, lng, radiusKm = NEARBY_DEFAULT_RADIUS_KM) {
  return `${Number(lat).toFixed(2)},${Number(lng).toFixed(2)},${radiusKm}`;
}

// Distancia en español, mismo estilo que las tarjetas («800m»/«3.2km»
// pero con espacio y «a», como se lee en la sección): «a 800 m»,
// «a 3.2 km».
export function formatDistanceKm(km) {
  if (km == null || Number.isNaN(Number(km))) return null;
  const d = Number(km);
  if (d < 1) return `a ${Math.round(d * 1000)} m`;
  return `a ${d.toFixed(1)} km`;
}

// Negocios ordenados por distancia real: descarta los sin coordenadas o
// fuera del radio, anota `distanceKm` (y `_km`, el alias que ya usan las
// tarjetas de «Lo más cerca de ti» en MapView) y se queda los 20 más
// cercanos. Pura, para probarla sin red.
export function sortNearbyBusinesses(rows, lat, lng, radiusKm = NEARBY_DEFAULT_RADIUS_KM, maxResults = NEARBY_MAX_RESULTS) {
  if (!Array.isArray(rows) || lat == null || lng == null) return [];
  return rows
    .map((b) => {
      const distanceKm = haversineKm(lat, lng, b?.lat, b?.lng);
      return distanceKm == null ? null : { ...b, distanceKm, _km: distanceKm };
    })
    .filter((b) => b && b.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, maxResults);
}
