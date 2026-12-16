export const isOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;

export function isChunkError(error) {
  const message = String(error?.message || error || '');
  return error?.name === 'ChunkLoadError' || /dynamically imported|module script|JavaScript MIME|MIME type.*module|text\/html/i.test(message);
}

export function isStaleAssetError(error) {
  const message = String(error?.message || error || '');
  return /not a valid JavaScript MIME type|MIME type.*module|text\/html/i.test(message);
}

export function isLoadTimeoutError(error) {
  const message = String(error?.message || error || '');
  return error?.name === 'LazyImportTimeoutError'
    || error?.code === 'LAZY_IMPORT_TIMEOUT'
    || /Lazy import timed out/i.test(message);
}

// Fallos que pueden desaparecer en un segundo intento sin afirmar que
// haya una versión nueva: chunk que no llegó, import colgado o red que
// cortó a mitad de camino. Sirve para el mensaje honesto de la vista;
// la política de reintento de abajo también cubre un crash de render
// transitorio, pero siempre con tope para no entrar en bucle.
export function isTransientLoadError(error) {
  const message = String(error?.message || error || '');
  return isChunkError(error)
    || isLoadTimeoutError(error)
    || /failed to fetch|networkerror|network error|load failed/i.test(message);
}

// Un chunk que ya no existe en el servidor tras un despliegue también es
// evidencia de una versión nueva: Vite renombra los chunks en cada build y
// el import() falla con "Failed to fetch dynamically imported module" o
// "Loading chunk … failed" (ChunkLoadError). Un fallo genérico de red
// ("Importing a module script failed.") NO lo es: sin red no hay forma de
// saber si hay versión nueva, así que ese no se auto-recupera.
export function isRecoverableChunkError(error) {
  const message = String(error?.message || error || '');
  return error?.name === 'ChunkLoadError' || /Loading chunk \d+ failed|Failed to fetch dynamically imported module/i.test(message);
}

// Un fallo de red/importación por sí solo no es evidencia de una versión
// nueva. Un asset obsoleto o un chunk que ya no existe sí lo son: en ese
// caso la app recarga sola una vez, con el guardia de 15 s para no entrar
// en bucle.
export function canAutoRecover(error, now = Date.now()) {
  if (!isOnline() || (!isStaleAssetError(error) && !isRecoverableChunkError(error))) return false;
  try {
    const last = Number(sessionStorage.getItem('chunk_reload_guard') || '0');
    return Number.isFinite(last) && now - last > 15000;
  } catch { return false; }
}

export function claimAutoRecovery(error) {
  if (!canAutoRecover(error)) return false;
  try { sessionStorage.setItem('chunk_reload_guard', String(Date.now())); return true; } catch { return false; }
}

// ── Reintento automático antes de rendirse (11-12 dic 2026) ─────────
// La pantalla «Algo salió mal» la dispara el ErrorBoundary cuando el
// chunk de la vista tarda demasiado, llega mezclado tras un despliegue
// o la vista truena al pintar. La primera versión (11 dic) reintentaba
// RECARGANDO la página, con tope global de 2 por 5 min: con despliegues
// frecuentes, Jonathan agotaba el tope entrando a dos secciones y la
// tarjeta aparecía ya en todo, además de sentirse como «refresca la
// página» (reporte 12 dic). Ahora el boundary reintenta EN EL LUGAR
// (remonta la sección; lazyWithTimeout ya no guarda la promesa
// rechazada) con esta espera creciente y tope por episodio, mostrando
// solo los tres puntos de carga. Esta política de recarga con tope por
// ventana queda solo para el fallo de arranque (main.jsx), donde no
// hay nada montado que remontar. La caché de datos vive en
// localStorage y no se toca.
export const LOAD_FAILURE_AUTO_RETRY_DELAYS_MS = [600, 1500, 3500, 7000, 15000, 30000];
export const LOAD_FAILURE_IN_PLACE_RETRY_DELAYS_MS = LOAD_FAILURE_AUTO_RETRY_DELAYS_MS;
export const LOAD_FAILURE_AUTO_RETRY_WINDOW_MS = 5 * 60 * 1000;
const LOAD_FAILURE_AUTO_RETRY_KEY = 'load_failure_auto_retry_attempts';

function recentAutoRetryAttempts(now = Date.now()) {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(LOAD_FAILURE_AUTO_RETRY_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(ts => Number.isFinite(ts) && now - ts < LOAD_FAILURE_AUTO_RETRY_WINDOW_MS);
  } catch { return null; }
}

// 16 dic 2026, Jonathan: «Nunca esa pantalla». Ya no hay tope que
// desemboque en la tarjeta «No pudimos cargar esta sección»: el
// reintento sigue siempre, con espera creciente hasta 30 s. Con
// despliegues frecuentes el tope de 4 por 5 min se agotaba y la
// tarjeta salía aunque el servidor ya estuviera bien.
export function canAutoRetryLoadFailure(error) {
  return Boolean(error) && isOnline();
}

// Reclama un reintento y devuelve {attempt, delayMs} (attempt 1-based).
// Solo devuelve null sin conexión (ahí se espera al evento 'online');
// ni el tope ni un sessionStorage bloqueado detienen la recuperación.
export function claimAutoRetryLoadFailure(error, now = Date.now()) {
  if (!error || !isOnline()) return null;
  const attempts = recentAutoRetryAttempts(now) || [];
  try {
    sessionStorage.setItem(LOAD_FAILURE_AUTO_RETRY_KEY, JSON.stringify([...attempts, now]));
  } catch { /* sin registro igual se reintenta, con espera larga */ }
  const attempt = attempts.length + 1;
  const delayMs = LOAD_FAILURE_AUTO_RETRY_DELAYS_MS[
    Math.min(attempt - 1, LOAD_FAILURE_AUTO_RETRY_DELAYS_MS.length - 1)
  ];
  return { attempt, delayMs };
}

// Espera del reintento en el lugar (ErrorBoundary): misma escalera,
// sin tope de intentos; el último escalón (30 s) se repite.
export function inPlaceRetryDelayMs(attempt) {
  const index = Math.min(Math.max(attempt - 1, 0), LOAD_FAILURE_AUTO_RETRY_DELAYS_MS.length - 1);
  return LOAD_FAILURE_AUTO_RETRY_DELAYS_MS[index];
}

// ¿Hay contenido del inicio guardado en este dispositivo? Es la misma
// caché que loadData restaura síncrono (cg_data_<ciudad>_v5 /
// cg_mapPins_<ciudad>): si existe, al recargar la home pinta con lo
// guardado aunque la red siga fallando, y la vista de fallo lo dice
// en vez de culpar a la conexión. Solo lee claves, no parsea datos.
export function hasCachedHomeContent() {
  try {
    const city = localStorage.getItem('cg_city_slug');
    if (!city) return false;
    return Boolean(
      localStorage.getItem(`cg_data_${city}_v5`)
      || localStorage.getItem(`cg_mapPins_${city}`),
    );
  } catch { return false; }
}

export async function reloadClearingStaleAssets() {
  if (!isOnline()) return false;
  try {
    if (window.caches) {
      const keys = await window.caches.keys();
      if (!isOnline()) return false;
      await Promise.all(keys.map(key => window.caches.delete(key)));
    }
    if (navigator.serviceWorker) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const registration of registrations) {
        if (!isOnline()) return false;
        const script = (registration.active || registration.waiting || registration.installing)?.scriptURL || '';
        if (!script.includes('firebase-messaging-sw.js')) await registration.unregister();
      }
    }
  } catch (error) { console.warn('Cache cleanup error:', error); }
  if (!isOnline()) return false;
  window.location.reload();
  return true;
}

export function retryPageLoad(error, { clearStaleAssets = false } = {}) {
  if (!isOnline()) return false;
  // El segundo reintento automático de un chunk/timeout sí limpia las
  // cachés del SW: si la primera recarga volvió a caer, la mezcla de
  // versiones (shell viejo + chunks nuevos) es la sospechosa y hay que
  // romperla. La caché de datos de localStorage no se toca.
  if (isStaleAssetError(error) || clearStaleAssets) return reloadClearingStaleAssets();
  window.location.reload();
  return true;
}

// ── Pantalla blanca al reanudar en una ficha (nov 2026) ───────────────
// La ficha depende de `selected` / `selectedEvent` en memoria. Al
// reanudar tras horas en segundo plano, si la ruta es de detalle pero
// el seleccionado ya no está, la vista queda en blanco para siempre:
// DetailView devuelve null sin `selected` y el modal de evento solo se
// monta con `selectedEvent`; para /evento/ ni siquiera se renderiza el
// inicio detrás. Nada lo vuelve a resolver: el resolver del arranque
// solo corre una vez y un cuelgue no tira ningún error (por eso no
// salta el ErrorBoundary ni el aviso de «Sin conexión»).
// La recuperación es recargar una vez, con guardia: el arranque vuelve
// a correr, la ficha se restaura desde la URL o cae en la lista. Es
// invisible (sin botón ni mensaje) y solo dispara cuando la app ya está
// rota: ruta de detalle + seleccionado ausente + suspensión real.
// La extensión de dic 2026 (recargar en CUALQUIER ruta tras 10 min
// oculto, «sesión rancia») se quitó el 13 dic 2026 (opción A de
// Jonathan, «que se quede la información»): volver a la app era un
// arranque en frío con splash, scroll y memoria perdidos, justo lo
// contrario de que la información se quede. Tras 10 min oculto ahora
// solo se refrescan los datos en silencio con loadData()
// (shouldRefreshOnResume, cableado en App.jsx): lo que se ve no se
// mueve y lo fresco llega por detrás. La recarga queda solo para la
// ficha rota, donde no hay nada que preservar porque la vista ya
// está en blanco.

// Prefijos de sistema (espejo de NON_HOME_PREFIXES en AppRouter.jsx):
// una ruta que empieza por uno de ellos nunca es una ficha.
const DETAIL_SYSTEM_PREFIXES = ['/mapa', '/eventos', '/explorar', '/mis-planes', '/revista', '/experiencias', '/tours', '/negocios', '/planes', '/favoritos', '/cuenta', '/itinerarios', '/itinerario', '/plan', '/about', '/privacy', '/terms', '/admin_notifs', '/user_notifs', '/manage', '/stats', '/precios', '/lealtad', '/wallet', '/scan', '/login', '/reservar'];

// 'event' | 'business' | null: qué ficha (si alguna) representa la ruta.
export function detailKindForPath(pathname, isWorld = false) {
  if (!pathname || pathname === '/') return null;
  if (pathname.startsWith('/evento/')) return 'event';
  const segments = pathname.split('/').filter(Boolean);
  if (isWorld) {
    if (segments.length === 3) return 'business';
    if (segments.length === 4 && segments[3] === 'reservar') return 'business';
    return null;
  }
  if (segments.length === 2) {
    if (DETAIL_SYSTEM_PREFIXES.some(p => pathname.startsWith(p))) return null;
    return 'business';
  }
  if (segments.length === 3 && segments[2] === 'reservar') return 'business';
  return null;
}

export const RESUME_MIN_HIDDEN_MS = 60000;
const RESUME_RELOAD_GUARD_KEY = 'resume_reload_guard';
const RESUME_RELOAD_MIN_INTERVAL_MS = 60000;

// Refresco silencioso al reanudar (13 dic 2026, opción A): a partir
// de 10 min oculto los datos se consideran viejos y App.jsx llama a
// loadData() sin recargar la página — la oleada de red actualiza el
// store por detrás (con la caché vigente el fast-path mantiene
// homeCoreCity/homeSecondaryCity en el mismo tick, sin splash ni
// esqueletos) y el scroll, la ruta y los formularios a medias se
// quedan como estaban. Antes ese umbral recargaba la app entera en
// cualquier ruta («sesión rancia», dic 2026): se quitó porque
// convertía cada regreso en un arranque en frío. Si el estado quedó
// a medio morir (transición colgada, chunk a medias), las vías que
// quedan son el reintento en el lugar del ErrorBoundary y la recarga
// de ficha rota de abajo; un cuelgue sin error fuera de una ficha ya
// no se auto-recupera — es el precio de no perder la sesión, y es lo
// que Jonathan eligió.
export const RESUME_REFRESH_MS = 10 * 60 * 1000;
// Nombre viejo del umbral, conservado como alias para lectores y
// tests anteriores: ya no significa «recargar», solo «refrescar».
export const RESUME_STALE_SESSION_MS = RESUME_REFRESH_MS;

export function shouldRefreshOnResume({ hiddenMs, navActive = false } = {}) {
  if (!Number.isFinite(hiddenMs) || hiddenMs < RESUME_REFRESH_MS) return false;
  // MAPA-N6: con una navegación en curso no se toca nada al reanudar
  // — ni recarga (la mata) ni refresco de datos (loadData resetea
  // pines y secciones que la navegación está usando). Al terminar la
  // navegación, la siguiente reanudación larga refresca igual.
  if (navActive) return false;
  return true;
}

export function shouldReloadOnResume({ hiddenMs, pathname, hasSelected, hasSelectedEvent, isWorld = false, navActive = false, now = Date.now() } = {}) {
  if (!Number.isFinite(hiddenMs) || hiddenMs < RESUME_MIN_HIDDEN_MS) return false;
  // MAPA-N6 (tanda 1, regresión de la #617): con una navegación en
  // curso NO se recarga nunca — la recarga pierde navActive,
  // navOrigin, navProgress y la ruta (viven en memoria) y el usuario
  // vuelve al mapa sin navegación tras bloquear el teléfono 10+ min.
  if (navActive) return false;
  const kind = detailKindForPath(pathname, isWorld);
  const detailBroken = !!kind && ((kind === 'event' && !hasSelectedEvent) || (kind === 'business' && !hasSelected));
  // Solo la ficha rota recarga (13 dic 2026, opción A): sin
  // seleccionado la vista está en blanco y no hay sesión que perder.
  // Una ficha sana, el inicio o /cuenta tras horas ocultos NO
  // recargan: refrescan datos en silencio (shouldRefreshOnResume).
  if (!detailBroken) return false;
  try {
    const last = Number(sessionStorage.getItem(RESUME_RELOAD_GUARD_KEY) || '0');
    if (!Number.isFinite(last) || now - last <= RESUME_RELOAD_MIN_INTERVAL_MS) return false;
  } catch { return false; }
  return true;
}

export function claimResumeReload(now = Date.now()) {
  try { sessionStorage.setItem(RESUME_RELOAD_GUARD_KEY, String(now)); return true; } catch { return false; }
}
