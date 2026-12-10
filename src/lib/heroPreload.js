import { getThumbSrcSet, getThumbUrl, SRCSET_BANNER, SRCSET_CARD } from './utils.js';

// Precarga genérica de una imagen con su propio enlace (data-<key>): si ya
// hay un enlace con esa clave para la misma URL, no duplica; si cambia, lo
// reemplaza; con url null, lo quita. El enlace usa los mismos href /
// imagesrcset / imagesizes que usará el <img>, para que el navegador
// reutilice la descarga y no pida la imagen dos veces. Sin document
// (pruebas sin DOM) no hace nada. Devuelve true si dejó el enlace puesto.
export function preloadImageLink({ key, url, width, height = null, srcSetWidths = null, sizes = null, doc = typeof document !== 'undefined' ? document : null }) {
  if (!doc || !doc.head || typeof doc.createElement !== 'function') return false;
  const attr = `data-${key}`;
  const existing = doc.head.querySelector(`link[${attr}]`);
  if (!url || typeof url !== 'string') {
    if (existing) existing.remove();
    return false;
  }
  if (existing) {
    if (existing.getAttribute(attr) === url) return true;
    existing.remove();
  }
  const srcSet = srcSetWidths ? getThumbSrcSet(url, srcSetWidths, height) : undefined;
  const link = doc.createElement('link');
  link.setAttribute('rel', 'preload');
  link.setAttribute('as', 'image');
  link.setAttribute('fetchpriority', 'high');
  link.setAttribute(attr, url);
  link.setAttribute('href', getThumbUrl(url, width, height));
  if (srcSet) {
    link.setAttribute('imagesrcset', srcSet);
    if (sizes) link.setAttribute('imagesizes', sizes);
  }
  doc.head.appendChild(link);
  return true;
}

// El héroe de la ciudad (HomeHero) mide ~228 px de alto a 100vw de ancho:
// OptimizedImage con widthRequest 800, srcSetWidths SRCSET_CARD [400, 800]
// y sizes "100vw". Con el mismo srcset y sizes que el <img>, la precarga
// se reutiliza y el navegador no descarga la imagen dos veces.
export const HERO_IMG_W = 800;
export const HERO_PRELOAD_SIZES = '100vw';

// Precarga el héroe en cuanto se conoce la ciudad (bg_image llega con la
// oleada 1 de ciudades), para que al pintar el héroe ya esté en caché: el
// héroe solo se renderiza cuando sale el splash y HomeView (lazy) monta,
// así que sin esto se pedía a t≈22 s y era el LCP (26,1 s en frío, medido
// 5 dic 2026). Con imagesrcset/imagesizes iguales a los del <img>, la
// precarga se reutiliza y no hay doble descarga. Si ya hay un enlace para
// otra imagen (cambio de ciudad), se reemplaza; si ya no hay héroe (otra
// ruta, ciudad sin foto), se quita. Sin document (pruebas sin DOM) no
// hace nada. Devuelve true si dejó el enlace puesto.
export function preloadCityHeroImage(bgImage, doc = typeof document !== 'undefined' ? document : null) {
  return preloadImageLink({ key: 'hero-preload', url: bgImage, width: HERO_IMG_W, srcSetWidths: SRCSET_CARD, sizes: HERO_PRELOAD_SIZES, doc });
}

// Rapidez H9 (10 dic 2026): la foto de la ficha y el póster del evento se
// precargan en cuanto resuelve su propio dato (selected / selectedEvent),
// sin esperar a que monte el chunk perezoso de la vista. Mismos href /
// srcset / sizes que el <img> que las renderiza, para que el navegador
// reutilice la descarga.

// La ficha (DetailView.jsx:505): <img src={getThumbUrl(heroUrl, 1200, 900)}
// srcSet={getThumbSrcSet(heroUrl, SRCSET_BANNER, 900)}
// sizes="(max-width: 600px) 100vw, 600px">, donde heroUrl es
// photos.find(p => p.url)?.url || banner_url || logo_url.
export const DETAIL_HERO_W = 1200;
export const DETAIL_HERO_H = 900;
export const DETAIL_HERO_SIZES = '(max-width: 600px) 100vw, 600px';
export function preloadDetailHeroImage(heroUrl, doc = typeof document !== 'undefined' ? document : null) {
  return preloadImageLink({ key: 'detail-hero-preload', url: heroUrl, width: DETAIL_HERO_W, height: DETAIL_HERO_H, srcSetWidths: SRCSET_BANNER, sizes: DETAIL_HERO_SIZES, doc });
}

// El póster del evento (EventPoster.jsx): <img src={getThumbUrl(src, 1200)}
// fetchPriority="high", sin srcset. Se precarga solo el detalle a 1200 px
// (la vista previa a 400 px es pequeña y baja rápido por su cuenta).
export const EVENT_POSTER_W = 1200;
export function preloadEventPosterImage(imgUrl, doc = typeof document !== 'undefined' ? document : null) {
  return preloadImageLink({ key: 'event-poster-preload', url: imgUrl, width: EVENT_POSTER_W, doc });
}
