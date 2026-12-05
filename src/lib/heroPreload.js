import { getThumbSrcSet, getThumbUrl, SRCSET_CARD } from './utils.js';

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
  if (!doc || !doc.head || typeof doc.createElement !== 'function') return false;
  const existing = doc.head.querySelector('link[data-hero-preload]');
  if (!bgImage || typeof bgImage !== 'string') {
    if (existing) existing.remove();
    return false;
  }
  if (existing) {
    if (existing.getAttribute('data-hero-preload') === bgImage) return true;
    existing.remove();
  }
  const srcSet = getThumbSrcSet(bgImage, SRCSET_CARD);
  const link = doc.createElement('link');
  link.setAttribute('rel', 'preload');
  link.setAttribute('as', 'image');
  link.setAttribute('fetchpriority', 'high');
  link.setAttribute('data-hero-preload', bgImage);
  link.setAttribute('href', getThumbUrl(bgImage, HERO_IMG_W));
  if (srcSet) {
    link.setAttribute('imagesrcset', srcSet);
    link.setAttribute('imagesizes', HERO_PRELOAD_SIZES);
  }
  doc.head.appendChild(link);
  return true;
}
