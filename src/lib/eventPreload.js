import { CITY_TZ } from './constants.js';
import { eventDayKey, selectHomeEvents } from './homeEventSelection.js';
import { getThumbSrcSet, getThumbUrl, isNear, photoCrossOrigin, SRCSET_CARD } from './utils.js';

// Tamaño que el carrusel de eventos muestra en la primera tarjeta: ~110 px
// CSS en teléfono (3 dic 2026, Jonathan: tarjetas chicas, min(28%, 300px)),
// ~330 px de dispositivo a 3x, así que el póster va a 400 px (SRCSET_CARD),
// con el mismo srcset y sizes que el <img>, para que la precarga y el <img>
// pidan el mismo candidato y el navegador no descargue la imagen dos veces.
// En escritorio la tarjeta llega a 300 px y el srcset sigue ofreciendo 800w.
export const EVENT_IMG_W = 400;
export const EVENT_PRELOAD_SIZES = '(max-width: 640px) 28vw, 300px';

// El primer evento del carrusel, con la misma selección que HomeEvents:
// eventos de la ciudad (o su zona metropolitana), ordenados por fecha.
// Sin coordenadas del usuario — el store no las tiene y en el primer
// render del carrusel tampoco están — así que isNear filtra solo por ciudad.
export function firstHomeEvent(events, citySlug, today = eventDayKey(new Date(), CITY_TZ[citySlug])) {
  const list = (events || []).filter((ev) => isNear(ev, null, citySlug));
  const { featured, seasonal } = selectHomeEvents(list, today);
  const all = [...featured, ...seasonal].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  return all[0] || null;
}

export function firstEventImageUrl(events, citySlug, today) {
  const first = firstHomeEvent(events, citySlug, today);
  if (!first) return null;
  const img = first.img_url || first.img || first.poster_url;
  return typeof img === 'string' && img ? img : null;
}

// Precarga la primera imagen del carrusel en cuanto se conocen los datos,
// para que al pintar el carrusel ya esté en caché y no se vea la tarjeta
// vacía: el carrusel es el LCP de la página de ciudad y su primera imagen
// no se descubría hasta que llegaban los datos, porque la consulta de
// eventos esperaba a refreshCities. Con imagesrcset/imagesizes iguales a
// los del <img>, la precarga se reutiliza y no hay doble descarga. Si ya
// hay un enlace para otra imagen (cambio de ciudad), se reemplaza; si ya
// no hay primera imagen (sin eventos próximos), se quita. Sin document
// (pruebas sin DOM) no hace nada. Devuelve true si dejó el enlace puesto.
export function preloadFirstEventImage(events, citySlug, doc = typeof document !== 'undefined' ? document : null, today) {
  if (!doc || !doc.head || typeof doc.createElement !== 'function') return false;
  const existing = doc.head.querySelector('link[data-event-preload]');
  const img = firstEventImageUrl(events, citySlug, today);
  if (!img) {
    if (existing) existing.remove();
    return false;
  }
  if (existing) {
    if (existing.getAttribute('data-event-preload') === img) return true;
    existing.remove();
  }
  const srcSet = getThumbSrcSet(img, SRCSET_CARD);
  const link = doc.createElement('link');
  link.setAttribute('rel', 'preload');
  link.setAttribute('as', 'image');
  link.setAttribute('fetchpriority', 'high');
  link.setAttribute('data-event-preload', img);
  link.setAttribute('href', getThumbUrl(img, EVENT_IMG_W));
  // Mismo modo CORS que el <img> del carrusel (13 dic 2026, opción
  // A): si la precarga va no-cors y el <img> con CORS, el navegador
  // las trata como peticiones distintas y descarga dos veces; con
  // CORS en ambas, la respuesta 200 además entra a la caché SW.
  const crossOrigin = photoCrossOrigin(img);
  if (crossOrigin) link.setAttribute('crossorigin', crossOrigin);
  if (srcSet) {
    link.setAttribute('imagesrcset', srcSet);
    link.setAttribute('imagesizes', EVENT_PRELOAD_SIZES);
  }
  doc.head.appendChild(link);
  return true;
}
