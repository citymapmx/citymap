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

// ¿Conviene saltarse la precarga en este dispositivo? Con ahorro de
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

// Inyecta el script de Google Maps en segundo plano, cuando el navegador
// está en reposo (o a los 2 s como tope), para que el mapa abra casi al
// instante la primera vez que se toca. No calienta tiles (dependen del
// viewport) ni los logos de los pines. Costo: la descarga ocurre aunque
// el usuario nunca abra el mapa; el script queda cacheado entre
// sesiones, así que en visitas repetidas es casi gratis.
//
// 2 dic 2026 (rendimiento gama baja): la precarga caía a los 2–4 s del
// arranque, justo cuando la rueda empezaba a pedir sus imágenes (426 KB
// compitiendo con ~26 fotos a ~1 s de TTFB). Ahora espera a que la
// primera pantalla esté pintada CON fotos (cuando hay ciudad: señal
// `visual==='ready'` del splash, con tope de 10 s) y se salta con
// ahorro de datos o conexión lenta. Sin ciudad (o sin DOM, en pruebas)
// sigue el camino viejo de 2 s + reposo. El trueque aceptado por
// Jonathan: el mapa tarda un poco más solo la primera vez que se abre.
export function scheduleGoogleMapsPreload(win = window, doc = document, opts = {}) {
  if (shouldSkipMapsPreload(win)) return () => {};
  const { citySlug = null, maxWaitMs = 10000 } = opts || {};
  if (citySlug && doc && typeof doc.querySelectorAll === 'function') {
    let cancelWait = null;
    let cancelIdle = null;
    let fired = false;
    const fire = () => {
      if (fired) return;
      fired = true;
      if (win.requestIdleCallback) {
        const idle = win.requestIdleCallback(() => ensureGoogleMapsScript(doc), { timeout: 2000 });
        cancelIdle = () => win.cancelIdleCallback?.(idle);
      } else {
        ensureGoogleMapsScript(doc);
      }
    };
    cancelWait = whenFirstScreenReady(doc, citySlug, fire, {
      maxWaitMs,
      viewport: { width: win.innerWidth || 0, height: win.innerHeight || 0 },
    });
    return () => {
      cancelWait?.();
      cancelIdle?.();
    };
  }
  let idle;
  const timer = win.setTimeout(() => {
    if (win.requestIdleCallback) idle = win.requestIdleCallback(() => ensureGoogleMapsScript(doc), { timeout: 2000 });
    else ensureGoogleMapsScript(doc);
  }, 2000);
  return () => {
    win.clearTimeout(timer);
    if (idle !== undefined) win.cancelIdleCallback?.(idle);
  };
}
