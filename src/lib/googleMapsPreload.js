import { GMAPS_KEY } from './supabase.js';
import { whenFirstScreenReady } from './homeReadiness.js';

// El script de Google Maps, en UN solo lugar (M18, 21 nov 2026): lo usan
// tanto la precarga como los dos useGMaps (el mapa principal y el del
// admin). Mismo id (#gms) y misma URL, así que el segundo que llega
// encuentra el script ya creado y no descarga nada dos veces.
//
// La URL es la que necesita el mapa principal: `libraries=places,marker`
// y `v=weekly` (el `marker` lo usan los pines del mapa; sin él, si la
// precarga creara el script con solo `places`, el mapa montaría sin la
// librería de marcadores). La copia del admin solo pedía `places`, que
// va incluida, así que el cambio es un superconjunto para ella. La
// librería `routes` (clase Route) ya no se pide: las rutas por las
// calles usan DirectionsService/DirectionsRenderer, que viven en el
// núcleo de la API (30 nov 2026).
export function ensureGoogleMapsScript(doc = document) {
  const existing = doc.getElementById('gms');
  if (existing) return existing;
  const el = doc.createElement('script');
  el.id = 'gms';
  el.src = `https://maps.googleapis.com/maps/api/js?key=${GMAPS_KEY}&libraries=places,marker&v=weekly`;
  el.async = true;
  doc.head.appendChild(el);
  return el;
}

// Carga bajo demanda con promesa compartida (S6, 2 dic 2026): la ficha
// de negocio ya no descarga el script al montar, solo cuando el usuario
// se acerca a las reseñas de Google. A diferencia de
// ensureGoogleMapsScript (singleton solo de elemento), aquí el singleton
// es la PROMESA: dos llamadores concurrentes comparten la misma descarga
// y ambos resuelven en `load`. La promesa se clavea por documento (en
// producción solo hay uno): así cada documento tiene su propia carga.
//
// Manejo de error + reintento: si el script falla (sin internet,
// bloqueo), el elemento `#gms` se quita del DOM y la promesa se limpia,
// así un reintento posterior vuelve a inyectarlo. Sin esto el elemento
// fallido bloqueaba cualquier reintento en la sesión. La promesa
// rechaza para que el llamador pueda colapsar en silencio (ficha) o
// mostrar reintento (mapa, pendiente).
const sharedMapsPromises = new WeakMap();

export function loadGoogleMapsScript(doc = document) {
  if (typeof window !== 'undefined' && window.google?.maps) return Promise.resolve();
  const shared = sharedMapsPromises.get(doc);
  if (shared) return shared;
  const el = ensureGoogleMapsScript(doc);
  const promise = new Promise((resolve, reject) => {
    const onLoad = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      // Quitar el elemento fallido: si quedara, ensureGoogleMapsScript
      // lo devolvería en el reintento y nunca se descargaría de nuevo.
      if (typeof el.remove === 'function') el.remove();
      else if (el.parentNode && typeof el.parentNode.removeChild === 'function') el.parentNode.removeChild(el);
      sharedMapsPromises.delete(doc);
      reject(new Error('Google Maps script failed to load'));
    };
    const cleanup = () => {
      el.removeEventListener('load', onLoad);
      el.removeEventListener('error', onError);
    };
    el.addEventListener('load', onLoad);
    el.addEventListener('error', onError);
    // Si otro camino creó el elemento y ya cargó entre medias.
    if (typeof window !== 'undefined' && window.google?.maps) onLoad();
  });
  sharedMapsPromises.set(doc, promise);
  return promise;
}
// datos activado o conexión lenta (2G/3G) la descarga de 426 KB roba
// ancho de banda a las fotos de la primera pantalla y el usuario quizá
// ni abra el mapa: en ese caso el script se baja solo al abrir el mapa
// (useGMaps), nunca en segundo plano. Sin Network Information API no se
// salta nada (escritorio y navegadores sin la API siguen como antes).
export function shouldSkipMapsPreload(win = typeof window !== 'undefined' ? window : undefined) {
  const conn = win?.navigator?.connection;
  if (!conn) return false;
  if (conn.saveData) return true;
  return conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g' || conn.effectiveType === '3g';
}

// H6 (rapidez gama baja, 10 dic 2026): la precarga espera 30 s tras la
// primera pantalla lista (antes: en cuanto estaba lista + reposo). La
// ejecución del script (1,7–2,6 s de bloqueo medidos) caía a los ~18 s,
// justo cuando el usuario empieza a desplazar. Con 30 s de colchón, si
// el usuario abre el mapa antes, useGMaps lo carga bajo demanda (1–2 s
// más lento la primera vez, costo aceptado por Jonathan); si lo abre
// después, la precarga ya lo hizo. No toca pines ni su easing.
export const MAPS_PRELOAD_DELAY_MS = 30000;
//
// 2 dic 2026 (rendimiento gama baja): la precarga caía a los 2–4 s del
// arranque, justo cuando la rueda empezaba a pedir sus imágenes (426 KB
// compitiendo con ~26 fotos a ~1 s de TTFB). Ahora espera a que la
// primera pantalla esté pintada CON fotos (cuando hay ciudad: señal
// `visual==='ready'` del splash, con tope de 10 s) y se salta con
// ahorro de datos o conexión lenta. Sin ciudad (o sin DOM, en pruebas)
// sigue el camino viejo de espera + reposo, con la misma espera larga
// de 30 s (H6). El trueque aceptado por Jonathan: el mapa tarda un poco
// más solo la primera vez que se abre.
export function scheduleGoogleMapsPreload(win = window, doc = document, opts = {}) {
  if (shouldSkipMapsPreload(win)) return () => {};
  const { citySlug = null, maxWaitMs = 10000 } = opts || {};
  if (citySlug && doc && typeof doc.querySelectorAll === 'function') {
    let cancelWait = null;
    let cancelIdle = null;
    let delayTimer;
    let fired = false;
    const fire = () => {
      if (fired) return;
      fired = true;
      if (win.requestIdleCallback) {
        // Por la carga con promesa (S6): si el script falla, el
        // elemento fallido se quita y un reintento posterior puede
        // volver a inyectarlo; el .catch evita una promesa rechazada
        // sin manejar en la precarga, que es fuego y olvido.
        const idle = win.requestIdleCallback(() => { loadGoogleMapsScript(doc).catch(() => {}); }, { timeout: 2000 });
        cancelIdle = () => win.cancelIdleCallback?.(idle);
      } else {
        loadGoogleMapsScript(doc).catch(() => {});
      }
    };
    // H6: la espera larga (30 s) corre tras la primera pantalla lista,
    // no antes: el script no compite con las fotos ni se ejecuta en
    // plena interacción inicial.
    const fireDelayed = () => {
      delayTimer = win.setTimeout(fire, MAPS_PRELOAD_DELAY_MS);
    };
    cancelWait = whenFirstScreenReady(doc, citySlug, fireDelayed, {
      maxWaitMs,
      viewport: { width: win.innerWidth || 0, height: win.innerHeight || 0 },
    });
    return () => {
      cancelWait?.();
      cancelIdle?.();
      if (delayTimer !== undefined) win.clearTimeout(delayTimer);
    };
  }
  let idle;
  const timer = win.setTimeout(() => {
    if (win.requestIdleCallback) idle = win.requestIdleCallback(() => { loadGoogleMapsScript(doc).catch(() => {}); }, { timeout: 2000 });
    else loadGoogleMapsScript(doc).catch(() => {});
  }, MAPS_PRELOAD_DELAY_MS);
  return () => {
    win.clearTimeout(timer);
    if (idle !== undefined) win.cancelIdleCallback?.(idle);
  };
}
