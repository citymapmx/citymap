// Rutas en vivo en el mapa (M1, 29 nov 2026, Jonathan: «Rutas dentro
// de la app»).
//
// La ruta real la calcula la clase `Route` de la librería "routes" de
// Google Maps (reemplazo de DirectionsService/DirectionsRenderer,
// eliminados de la API weekly v3.66). OJO: la Routes API NO está
// habilitada para la llave del sitio (verificado 29 nov 2026:
// 403 PERMISSION_DENIED en routes.googleapis.com, mientras la Places
// API (New) con la misma llave responde 200). Mientras no se habilite
// en Google Cloud Console, `computeRouteOnMap` cae al fallback: línea
// punteada entre los dos puntos con la distancia en línea recta y el
// tiempo estimado por modo, marcado como «aproximada». En cuanto se
// habilite la Routes API, la misma llamada devuelve la ruta real sin
// tocar código.

import { getKm } from "./utils.js";

// Modos de ruta (M1): a pie, en auto y en bici, con su velocidad media
// urbana para estimar el tiempo cuando no hay ruta real.
export const ROUTE_MODES = [
  { id: "DRIVING", label: "En auto", emoji: "🚗", kmh: 28 },
  { id: "WALKING", label: "A pie", emoji: "🚶", kmh: 5 },
  { id: "BICYCLING", label: "En bici", emoji: "🚲", kmh: 15 },
];

export function getRouteMode(id) {
  return ROUTE_MODES.find((m) => m.id === id) || ROUTE_MODES[0];
}

// Estimación sin ruta real: distancia en línea recta (haversine) y
// tiempo por la velocidad media del modo. Siempre aproximada.
export function estimateRoute(origin, destination, travelMode = "DRIVING") {
  const mode = getRouteMode(travelMode);
  const km = getKm(origin.lat, origin.lng, destination.lat, destination.lng);
  const distanceMeters = Math.round(km * 1000);
  const durationSeconds = Math.round((km / mode.kmh) * 3600);
  return { distanceMeters, durationSeconds, approximate: true };
}

export function formatRouteDistance(distanceMeters) {
  if (!Number.isFinite(distanceMeters)) return "";
  if (distanceMeters < 1000) return `${Math.round(distanceMeters)} m`;
  return `${(distanceMeters / 1000).toFixed(1)} km`;
}

export function formatRouteDuration(seconds) {
  if (!Number.isFinite(seconds)) return "";
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

// La duración de la clase Route viene en segundos (número); la de la
// Routes API REST viene como texto ("312s"). Aceptar las dos.
export function parseRouteDuration(value) {
  if (typeof value === "number") return value;
  if (typeof value === "string") return parseFloat(value);
  return NaN;
}

function fitRouteBounds(google, map, points) {
  const bounds = new google.maps.LatLngBounds();
  points.forEach((p) => bounds.extend(p));
  // Arriba se deja hueco para la tarjeta del pin (como el fitBounds
  // viejo de DirectionsRenderer, que usaba top: 360).
  map.fitBounds(bounds, { top: 360, bottom: 60, left: 40, right: 40 });
}

// Dibuja la ruta en el mapa y devuelve { distanceMeters,
// durationSeconds, approximate, polylines }. Si la Routes API falla
// (hoy: 403 porque no está habilitada para la llave), dibuja la línea
// punteada aproximada en vez de dejar el mapa sin ruta.
export async function computeRouteOnMap({ google, map, origin, destination, travelMode = "DRIVING" }) {
  try {
    const { Route } = await google.maps.importLibrary("routes");
    const { routes } = await Route.computeRoutes({
      origin: { lat: origin.lat, lng: origin.lng },
      destination: { lat: destination.lat, lng: destination.lng },
      travelMode,
      fields: ["path", "duration", "distanceMeters"],
    });
    if (!routes || !routes.length || !routes[0].path) throw new Error("Sin rutas");
    const route = routes[0];
    const polylines = route.createPolylines();
    polylines.forEach((p) => {
      p.setOptions({ strokeColor: "#6366F1", strokeWeight: 5, strokeOpacity: 0.85 });
      p.setMap(map);
    });
    fitRouteBounds(google, map, route.path);
    return {
      distanceMeters: route.distanceMeters,
      durationSeconds: parseRouteDuration(route.duration),
      approximate: false,
      polylines,
    };
  } catch {
    // Fallback aproximado: línea punteada + estimación por modo.
    const est = estimateRoute(origin, destination, travelMode);
    const polyline = new google.maps.Polyline({
      path: [origin, destination],
      geodesic: true,
      strokeColor: "#6366F1",
      strokeOpacity: 0,
      icons: [
        {
          icon: {
            path: "M 0,-1 0,1",
            strokeColor: "#6366F1",
            strokeOpacity: 1,
            scale: 4,
          },
          offset: "0",
          repeat: "20px",
        },
      ],
      map,
    });
    fitRouteBounds(google, map, [origin, destination]);
    return { ...est, polylines: [polyline] };
  }
}

export function clearRoutePolylines(polylines) {
  (polylines || []).forEach((p) => p.setMap(null));
}
