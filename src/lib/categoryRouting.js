import { CATEGORY_SLUGS, SYSTEM_FIRST_SEGMENTS } from './seoRoutes.js';

// La forma directa /:ciudad/:categoria es una ruta de categoría, no el
// detalle de un negocio: el sitemap la emite así (`/guadalajara/restaurantes`)
// y el arranque (useAppInitialization) ya la resuelve como categoría. El
// router, en cambio, la trataba como detalle (/:ciudad/:slug) y dejaba la
// vista de categoría inerte: se veía pero ningún clic respondía.
export function isDirectCategorySegments(segments, world = false) {
  const offset = world ? 1 : 0;
  return segments.length === offset + 2 && CATEGORY_SLUGS.includes(segments[offset + 1].toLowerCase());
}

export function isDirectCategoryPath(pathname, world = false) {
  return isDirectCategorySegments(pathname.split('/').filter(Boolean), world);
}

// La ruta de detalle de un negocio: /:ciudad/:slug y
// /:ciudad/:slug/reservar (en .world con prefijo de país:
// /cc/:ciudad/:slug). No es categoría directa (eso lo cubre
// isDirectCategoryPath) ni sección ni ruta de sistema
// (SYSTEM_FIRST_SEGMENTS, en seoRoutes.js): /mapa/:ciudad,
// /eventos/:ciudad, /revista/:ciudad y /evento/:ciudad tienen la
// misma forma que un detalle pero su primer segmento es de sistema.
// Otras sub-rutas del detalle (/:ciudad/:slug/menu, ...) quedan fuera
// a propósito: siguen el comportamiento actual.
export function isBusinessDetailPath(pathname, world = false) {
  const segments = (pathname || '').split('/').filter(Boolean);
  const offset = world ? 1 : 0;
  if (segments.length !== offset + 2 && segments.length !== offset + 3) return false;
  if (segments.length === offset + 3 && segments[offset + 2] !== 'reservar') return false;
  // Ruta vieja al Panel de administración /<slug>/panel (15 dic
  // 2026, redirige a /mipanel): 2 segmentos sin ciudad, no es ficha.
  // /mipanel es 1 segmento y tampoco entra aquí.
  if (segments.length === 2 && segments[1] === 'panel') return false;
  if (SYSTEM_FIRST_SEGMENTS.has(segments[offset].toLowerCase())) return false;
  if (isDirectCategoryPath(pathname, world)) return false;
  return true;
}

// Return null outside category routes; preserve category IDs containing hyphens.
export function categoryFromUrl(pathname, search = '', categories = [], world = false) {
  const segments = pathname.split('/').filter(Boolean);
  const offset = world ? 1 : 0;
  const slug = segments.length === offset + 3 && segments[offset + 1] === 'c'
    ? segments[offset + 2]
    : isDirectCategorySegments(segments, world)
      ? segments[offset + 1]
      : new URLSearchParams(search).get('cat');
  if (!slug) return null;
  const normalized = slug.toLowerCase().replace(/\s+/g, '-');
  return categories.find(category => String(category.id).toLowerCase().replace(/\s+/g, '-') === normalized)?.id
    || slug.replace(/-/g, ' ');
}
