// Actualización sin aviso (10 dic 2026, pedido de Jonathan: quitar el
// banner «Nueva versión disponible»): cuando hay un despliegue nuevo,
// el SW nuevo ya toma el control en segundo plano (skipWaiting +
// clientsClaim en vite.config.js) y la página sigue con el JS viejo en
// memoria hasta que el usuario refresca o reabre la app — ahí ya llega
// lo nuevo, sin haber visto ningún aviso.
//
// Eso bastaba en citymap.mx, que es el origen donde arranca la app
// Capacitor (server.url): cada reapertura es una carga nueva y toma la
// versión recién activada. Pero en citymap.world no (11 dic 2026,
// Jonathan: Guadalajara con lo nuevo y Madrid con el diseño viejo
// aunque cerrara y reabriera): la app nunca arranca en .world, se
// llega por salto de dominio y esa navegación la sirve el SW viejo de
// ese origen desde su precaché (navigateFallback). El chequeo de
// actualización sí corría y el SW nuevo sí se activaba en segundo
// plano, pero onNeedReload no hacía nada y la visita seguía con el JS
// viejo; la siguiente entrada volvía a depender de que esa activación
// hubiera terminado antes del salto. Resultado: las ciudades del
// extranjero se quedaban atrás sin que borrar caché fuera opción.
//
// Arreglo: solo en citymap.world, cuando el SW nuevo ya se activó, la
// página se recarga UNA vez para tomar la versión nueva, con guardias:
// nunca con una navegación en curso (lección #617/#622: la recarga
// mata navActive y la ruta), nunca en segundo plano (se espera a que
// vuelva a primer plano, como la recarga silenciosa al reanudar) y
// nunca en bucle (marca en sessionStorage con intervalo mínimo; si
// algo la bloquea, queda pendiente y se reintenta al volver a primer
// plano o al minuto). En citymap.mx no cambia nada: sigue aplicando
// al refrescar o reabrir, sin recargar mientras se usa.
//
// OJO con vite-plugin-pwa (cliente 1.3.0, rama auto): en `activated`
// hace «si hay onNeedReload, lo llama; si no, recarga la página por
// su cuenta». Por eso onNeedReload DEBE existir: sin este callback,
// el cliente recargaría solo en cada despliegue también en .mx. Lo
// mismo vale para onNeedRefresh en la rama `prompt`. Aquí la recarga
// la decide este módulo, con las guardias de arriba.

export const SW_UPDATE_RELOAD_GUARD_KEY = 'cg_sw_update_reload_at';
export const SW_UPDATE_RELOAD_MIN_INTERVAL_MS = 60 * 1000;
export const SW_UPDATE_CHECK_MIN_INTERVAL_MS = 60 * 1000;

export function isWorldHostname(hostname = '') {
  return String(hostname).endsWith('citymap.world');
}

export function createSwUpdateHandlers(options = {}) {
  const hostname = options.hostname
    ?? (typeof window !== 'undefined' ? window.location.hostname : '');
  const isWorld = isWorldHostname(hostname);
  const isNavigationActive = options.isNavigationActive || (() => false);
  const reload = options.reload
    || (() => { if (typeof window !== 'undefined') window.location.reload(); });
  const storage = options.storage
    ?? (typeof window !== 'undefined' ? window.sessionStorage : null);
  const isHidden = options.isHidden
    || (() => typeof document !== 'undefined' && document.hidden);
  const now = options.now || (() => Date.now());
  const setTimeoutFn = options.setTimeoutFn || ((fn, ms) => setTimeout(fn, ms));
  const setIntervalFn = options.setIntervalFn || ((fn, ms) => setInterval(fn, ms));
  const addEventListenerFn = options.addEventListenerFn
    || ((target, type, fn) => target?.addEventListener?.(type, fn));

  let registration = null;
  let pendingReload = false;
  let retryScheduled = false;
  let lastCheckAt = 0;

  function scheduleRetry() {
    if (retryScheduled) return;
    retryScheduled = true;
    setTimeoutFn(() => {
      retryScheduled = false;
      tryPendingReload();
    }, SW_UPDATE_RELOAD_MIN_INTERVAL_MS);
  }

  // Recarga segura tras activarse el SW nuevo: solo .world, solo a
  // primer plano, nunca navegando y nunca en bucle. Si algo la
  // bloquea queda pendiente y se reintenta (primer plano o al minuto).
  function tryPendingReload() {
    if (!pendingReload || !isWorld) return false;
    if (isHidden() || isNavigationActive()) {
      scheduleRetry();
      return false;
    }
    try {
      const last = Number(storage?.getItem(SW_UPDATE_RELOAD_GUARD_KEY) || '0');
      if (Number.isFinite(last) && last > 0 && now() - last < SW_UPDATE_RELOAD_MIN_INTERVAL_MS) {
        scheduleRetry();
        return false;
      }
      storage?.setItem(SW_UPDATE_RELOAD_GUARD_KEY, String(now()));
    } catch {
      // Sin sessionStorage no hay guardia anti-bucle: no recargar.
      return false;
    }
    pendingReload = false;
    reload();
    return true;
  }

  function requestReload() {
    if (!isWorld) return;
    pendingReload = true;
    tryPendingReload();
  }

  // Chequeo de actualización con tope: al registrar, cada hora y al
  // volver a primer plano (la app puede llevar horas en segundo plano
  // en .world y el intervalo horario no corre dormida).
  function checkForUpdate() {
    if (!registration?.update) return;
    const t = now();
    if (t - lastCheckAt < SW_UPDATE_CHECK_MIN_INTERVAL_MS) return;
    lastCheckAt = t;
    try {
      const p = registration.update();
      if (p?.catch) p.catch(() => {});
    } catch { /* sin red: el próximo chequeo lo intenta */ }
  }

  function onForeground() {
    if (isHidden()) return;
    checkForUpdate();
    tryPendingReload();
  }

  return {
    // Registro inmediato: sin esperar al evento load, el chequeo de
    // actualización arranca en cuanto se entra al origen (en .world
    // se entra por salto de dominio y cada segundo cuenta para que
    // la activación llegue en esta misma visita).
    immediate: true,
    onNeedRefresh() {
      // Rama `prompt` (no corre con registerType 'autoUpdate', pero se
      // mantiene como guarda): en .world se toma la versión nueva con
      // la recarga segura; en .mx solo se anota, como siempre.
      console.log('[SW] Update ready in background; will apply on next load.');
      requestReload();
    },
    onNeedReload() {
      // Rama auto: el SW nuevo ya se activó (skipWaiting). En .mx la
      // página sigue con el JS viejo hasta refrescar o reabrir; en
      // .world, donde la app nunca arranca, se recarga una vez con
      // guardias para no quedarse con el diseño viejo.
      console.log('[SW] Update ready in background; will apply on next load.');
      requestReload();
    },
    onRegistered(r) {
      registration = r || null;
      // Si un SW quedó esperando (p. ej. instalado por una versión
      // anterior sin skipWaiting), pedirle que se active ya con el
      // mensaje estándar; si no escucha, no pasa nada.
      try { registration?.waiting?.postMessage?.({ type: 'SKIP_WAITING' }); } catch { /* noop */ }
      // Revisar si hay versión nueva en cuanto arranca (no solo cada
      // hora) y al volver a primer plano. Solo comprueba; la recarga,
      // si toca, la decide onNeedReload con sus guardias.
      lastCheckAt = 0;
      checkForUpdate();
      setIntervalFn(checkForUpdate, 60 * 60 * 1000);
      addEventListenerFn(typeof document !== 'undefined' ? document : null, 'visibilitychange', onForeground);
      addEventListenerFn(typeof window !== 'undefined' ? window : null, 'focus', onForeground);
    },
    onRegisterError(error) { console.error('SW registration error', error); },
  };
}
