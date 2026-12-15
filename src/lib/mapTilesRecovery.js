// Recuperación de teselas del mapa (13 dic 2026, Jonathan, Android
// Tepic: mapa en negro con los pines flotando y, en una captura, solo
// una esquina de teselas cargada).
//
// El mapa es vectorial (WebGL, con Map ID): las teselas viven en un
// <canvas> y los pines son DOM encima. Si el canvas nace con el
// contenedor sin tamaño final, si el contexto WebGL se pierde al
// pasar la app a segundo plano (desde el 13 dic ya no hay recarga al
// reanudar: la instancia sobrevive) o si una tesela falla, el fondo
// queda en el backgroundColor oscuro (#18181B) con los pines
// flotando, y nada volvía a pedir las teselas: no había listener de
// visibilitychange, ni de webglcontextlost, ni vigilancia de
// 'tilesloaded', y el ResizeObserver solo disparaba 'resize' sin el
// micro-desplazamiento que fuerza la re-petición (refreshMapTiles ya
// existía para la brújula y para el regreso de la conexión).
//
// Estas decisiones son puras para poder probarlas sin mapa; GMap.jsx
// hace el cableado (eventos, temporizadores y el refresh en sí).

// ¿El contenedor ya tiene tamaño real? Crear el mapa con 0×0 (p. ej.
// bajo un ancestro display:none) deja el canvas en una esquina y el
// resto en negro aunque después crezca.
export function mapContainerHasSize(width, height) {
  return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0;
}

// ¿Vale la pena pedir las teselas de nuevo ahora? Solo con mapa
// creado, pestaña/app visible y contenedor con tamaño: en segundo
// plano o sin tamaño el refresh no pinta nada y al volver a verse se
// dispara otra vez (visibilitychange).
export function shouldRefreshMapTiles({ hasMap = false, documentHidden = false, width = 0, height = 0 } = {}) {
  return Boolean(hasMap) && !documentHidden && mapContainerHasSize(width, height);
}

// Vigilancia de la primera carga: si 'tilesloaded' no llegó en el
// plazo, se re-pide (con tope de intentos, para no insistir para
// siempre sin conexión: al volver la conexión ya refresca el
// listener 'online'). Con las teselas cargadas o sin visibilidad, no
// se hace nada.
export const TILES_WATCHDOG_MS = 5000;
export const TILES_WATCHDOG_MAX_ATTEMPTS = 2;

export function tilesWatchdogShouldRetry({ tilesLoaded = false, attempts = 0, documentHidden = false } = {}) {
  if (tilesLoaded || documentHidden) return false;
  return attempts < TILES_WATCHDOG_MAX_ATTEMPTS;
}
