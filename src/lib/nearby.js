// «Cerca de ti» por distancia real (28 nov 2026): la app filtraba todo
// por la ciudad activa, así que estando en Plaza Punto Sur (ciudad
// detectada «San Agustín», que ni existe en la base) decía que estaba
// vacía aunque Campomar, Aloft y los demás están a metros, registrados
// como Guadalajara. Estas funciones calculan la distancia real por GPS
// sin importar la ciudad en la que el negocio esté registrado.
import { METRO_ZONES } from "./utils.js";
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

// «Cerca de ti» solo en la ciudad activa (29 nov 2026): el loader es por
// GPS y no conoce la ciudad activa, así que al cambiar de ciudad la lista
// vieja se pintaba bajo la ciudad nueva (Madrid con los negocios de
// Guadalajara, que es donde está el GPS). El gate es por `city_slug` —
// NO por distancia al centro de la ciudad activa: Punto Sur está a
// ~16 km del centro de Guadalajara y un gate de distancia rompería el
// caso #490 que motivó esta sección. Mismo patrón de pertenencia que
// `isNear` (utils.js: ciudad activa + zona metropolitana + "all"), sin
// su rama de distancia: esa rama dejaría pasar negocios de Guadalajara
// cerca del GPS aunque la ciudad activa sea Madrid.
export function belongsToActiveCity(biz, activeCity) {
  if (!biz || !activeCity) return false;
  const allowed = ["all"];
  if (METRO_ZONES[activeCity]) allowed.push(...METRO_ZONES[activeCity]);
  else allowed.push(activeCity);
  const slugs = String(biz.city_slug || "").split(",").map((s) => s.trim()).filter(Boolean);
  return slugs.some((s) => allowed.includes(s));
}

// Solo los cercanos que pertenecen a la ciudad activa (o su zona
// metropolitana). Pura, para probarla sin red. Sin `city_slug` no se
// puede comprobar la pertenencia: el negocio queda fuera.
export function filterNearbyByActiveCity(rows, activeCity) {
  if (!Array.isArray(rows)) return [];
  return rows.filter((b) => belongsToActiveCity(b, activeCity));
}

// «Cerca de ti» re-evaluado con los cityPins (fluidez 4ª pasada, nov
// 2026): el loader se quedaba con la lista calculada sobre el pool
// corto (mapPins, primeros 20 por plan) aunque luego llegaran los
// cityPins (la ciudad completa ligera). La guarda por clave impedía
// re-evaluar aunque el efecto se re-disparara. Estos helpers deciden
// si el pool mejoró desde el cálculo: 'cityPins:<ciudad>' es la ciudad
// completa; 'mapPins' son los 20 por plan; 'network' es el top 20
// completo del servidor para la celda (en local no hay nada que
// mejorar). Puros, para probarlos sin red.
export function nearbyPoolKind(cityPins, cityPinsCity) {
  if (Array.isArray(cityPins) && cityPins.length > 0 && cityPinsCity) return `cityPins:${cityPinsCity}`;
  return 'mapPins';
}

export function shouldRecomputeNearby(storedPool, poolKind) {
  if (!storedPool || storedPool === 'network') return false;
  if (storedPool === poolKind) return false;
  // De los 20 por plan a la ciudad completa, o cambio de ciudad en los
  // cityPins: el pool mejoró. Al revés (ciudad completa → 20 por plan)
  // es un empeoramiento y no se re-evalúa.
  if (storedPool === 'mapPins') return poolKind.startsWith('cityPins:');
  if (storedPool.startsWith('cityPins:')) return poolKind.startsWith('cityPins:');
  return false;
}
