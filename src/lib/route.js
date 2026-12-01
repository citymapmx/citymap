// Rutas en vivo en el mapa (M1, 29 nov 2026, Jonathan: «Rutas dentro
// de la app»).
//
// La ruta por las calles la dibuja `DirectionsService` /
// `DirectionsRenderer` de Google Maps (ver `GMap.jsx`), con su guarda:
// solo si las clases existen. La #519 afirmó que esas clases se habían
// eliminado de la API weekly (v3.66) y las reemplazó por la clase
// `Route` (Routes API, que NO está habilitada para la llave → 403) con
// una línea recta punteada «aproximada» como respaldo. Esa afirmación
// era falsa: verificado en vivo 30 nov 2026, el archivo weekly SÍ
// exporta `DirectionsService` y `DirectionsRenderer` (el constructor
// solo avisa deprecación por consola, sin fecha de retirada). La línea
// punteada se quitó por completo el 30 nov 2026 (Jonathan: «Eso de la
// línea punteada quítalo, no es necesario»): si Directions no existe o
// la ruta falla, no se dibuja ninguna línea, solo se acerca al pin.
//
// Este archivo ya solo guarda los modos de ruta y el formato del
// resumen que muestra la tarjeta del pin (distancia y tiempo de la
// ruta real). Los controles viven dentro de la tarjeta (`MapView.jsx`,
// `routeControls`), no en un panel flotante: el panel quedaba tapado
// detrás de la tarjeta (30 nov 2026).

// Modos de ruta (M1): a pie, en auto y en bici.
export const ROUTE_MODES = [
  { id: "DRIVING", label: "Auto", emoji: "🚗", kmh: 28 },
  { id: "WALKING", label: "A pie", emoji: "🚶", kmh: 5 },
  { id: "BICYCLING", label: "Bici", emoji: "🚲", kmh: 15 },
];

export function getRouteMode(id) {
  return ROUTE_MODES.find((m) => m.id === id) || ROUTE_MODES[0];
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
