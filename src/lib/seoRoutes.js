// Slugs de ciudad viejos que quedaron en la base (cities.slug) con
// mayúsculas y tildes: se corrigen a minúsculas sin tildes con 308 y con
// el SQL del PR de la Fase 3 (punto 6). La forma canónica es la
// normalizada; el sitemap y og.js solo emiten esa.
export const LEGACY_CITY_SLUGS = {
  'Barcelona': 'barcelona',
  'San-Pedro-Garza-García': 'san-pedro-garza-garcia',
  'San-Miguel-de-allende': 'san-miguel-de-allende',
};

// Forma canónica de un slug de ciudad: minúsculas sin tildes. Es
// idempotente y deja intactos los slugs ya normalizados; cualquier
// segmento de ciudad con mayúsculas o tildes es una forma vieja.
export function normalizeCitySlug(slug) {
  const s = String(slug || '');
  return LEGACY_CITY_SLUGS[s] || s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

// Forma vieja de un slug ya normalizado, para buscar en base mientras
// no se aplica el SQL que corrige cities.slug (og.js busca por ambas
// formas y así la URL nueva funciona antes y después del SQL). null si
// no hay forma vieja conocida.
export function legacyCitySlug(slug) {
  const s = String(slug || '');
  for (const [oldSlug, normalized] of Object.entries(LEGACY_CITY_SLUGS)) {
    if (normalized === s) return oldSlug;
  }
  return null;
}

export function seoSite(host = '') {
  const hostname = host.toLowerCase().split(':')[0];
  const isWorld = hostname === 'citymap.world' || hostname === 'www.citymap.world';
  return { isWorld, origin: isWorld ? 'https://www.citymap.world' : 'https://citymap.mx' };
}

// Ciudades fuera de México: viven en citymap.world (la versión
// internacional); citymap.mx es solo México. Verificado por PostgREST:
// de las 40 ciudades en base, 26 son MX y 14 internacionales (las de
// esta lista). La base (tabla cities, country_code) es la fuente de
// verdad; esta lista es la copia que usan el middleware y og.js para
// decidir el dominio sin consultar la base en cada petición. Al dar de
// alta una ciudad fuera de México, añadir su slug y su código de país
// aquí (y quitarla si se da de baja). Nueva York vivió en .mx por
// omisión hasta nov 2026 (C2): el selector la mandaba a .world por
// country_code pero crossDomainCityUrl la devolvía a .mx — doble salto
// y muro vacío. Ahora está aquí, como las demás internacionales.
export const WORLD_CITIES = {
  barcelona: 'es', bogota: 'co', 'buenos-aires': 'ar', kioto: 'jp',
  londres: 'gb', 'los-angeles': 'us', madrid: 'es', medellin: 'co',
  'new-york': 'us', paris: 'fr', 'san-antonio': 'us', 'san-diego': 'us',
  tokio: 'jp', vancouver: 'ca',
};

export function isWorldCitySlug(slug = '') {
  return Object.prototype.hasOwnProperty.call(WORLD_CITIES, String(slug || '').toLowerCase());
}

// Código de país de una ciudad internacional (p. ej. 'fr' para París);
// null si la ciudad no es internacional.
export function worldCityCountry(slug = '') {
  return WORLD_CITIES[String(slug || '').toLowerCase()] || null;
}

export const SEO_COUNTRIES = new Set(['mx', 'us', 'es', 'ca', 'ar', 'co', 'fr', 'gb', 'jp']);

// Categorías de nivel superior de la app (useAppInitialization.js validCats):
// las que tienen página propia /:ciudad/:categoria y salen en el sitemap.
// Fuente única de verdad: middleware, sitemap y og la importan de aquí.
export const CATEGORY_SLUGS = [
  'restaurantes', 'cafe', 'salud', 'belleza', 'fitness', 'compras', 'tech',
  'ocio', 'hoteles', 'educacion', 'antros-y-bares', 'servicios', 'mascotas',
];

export function seoSegments(pathname, isWorld) {
  const parts = pathname.split('/').filter(Boolean);
  // El prefijo de país nunca es una ciudad, en ningún dominio: en .mx
  // /us/los-angeles dejaba «us» como primer segmento y la ciudad salía
  // fantasma (20 nov 2026). Se quita aquí igual que en .world.
  while (parts.length > 0 && SEO_COUNTRIES.has(parts[0])) parts.shift();
  return parts;
}

// Primeros segmentos que NUNCA son ciudad: rutas del sistema y secciones
// de nivel superior. Cualquier otro primer segmento es la ciudad por el
// propio enrutado de la app (/:ciudad, /:ciudad/:categoria,
// /:ciudad/:negocio).
export const SYSTEM_FIRST_SEGMENTS = new Set([
  'mapa', 'admin', 'mis-planes', 'planes', 'cuenta', 'eventos', 'explorar',
  'admin_notifs', 'user_notifs', 'about', 'privacy', 'terms', 'favoritos',
  'explorer', 'itinerarios', 'revista', 'experiencias', 'manage', 'stats',
  'itinerario', 'plan', 'evento', 'precios', 'lealtad', 'wallet', 'scan',
  'login', 'tours', 'negocios', 'reservar', 'herramientas', 'mipanel',
]);

// Ciudad de la URL, sin depender de la tienda de datos (que carga
// después): en /tepic es 'tepic'; en / y en rutas del sistema es ''.
// La URL es la fuente de verdad de la ciudad — el canonical y el título
// de la página de ciudad deben salir de aquí, no de activeCity, que en
// la primera pintura puede ser la ciudad guardada o venir vacío (en ese
// caso el canonical caía a la raíz y PageSpeed lo marcaba inválido).
export function citySlugFromPath(pathname, isWorld = false) {
  const parts = seoSegments(pathname || '', isWorld);
  if (parts.length === 0) return '';
  const first = String(parts[0] || '').toLowerCase();
  if (SYSTEM_FIRST_SEGMENTS.has(first)) return '';
  // Ruta vieja /<slug>/panel (redirige a /mipanel): el primer
  // segmento es el negocio, no una ciudad.
  if (parts.length === 2 && String(parts[1]).toLowerCase() === 'panel') return '';
  return normalizeCitySlug(first);
}

// Slug de la ciudad cuando la ruta ES la página principal de una
// ciudad (/:ciudad o /:cc/:ciudad), o null en cualquier otro caso.
// Solo usa listas estáticas, sin depender de la tienda de datos (que
// carga después): navigate() resolvía la ciudad con
// cities.find(c => buildCityPath(c.slug) === v), y en citymap.world
// buildCityPath('madrid') devuelve '/es/madrid', que nunca es igual a
// '/madrid' — la URL cambiaba pero el contenido se quedaba en la ciudad
// anterior (21 nov 2026: «Madrid me abría París», y con la lista del
// store vacía todas las ciudades dejaban la ciudad guardada).
export function cityHomeSlugFromPath(pathname, isWorld = false) {
  const slug = citySlugFromPath(pathname, isWorld);
  if (!slug) return null;
  const bare = `/${slug}`;
  if (pathname === bare) return slug;
  if (isWorld) {
    if (isWorldCitySlug(slug) && pathname === `/${worldCityCountry(slug)}${bare}`) return slug;
    if (!isWorldCitySlug(slug) && pathname === `/mx${bare}`) return slug;
  }
  return null;
}

// ── Títulos y descripciones en UN solo módulo (C3, 21 nov 2026) ──
// Antes había TRES títulos distintos para la misma página de ciudad:
// web-next («Qué hacer en X… — CityMap»), og.js para bots («CityMap
// México X — La guía de tu ciudad») y useAppSEO.js para la SPA
// («Qué hacer en X… | CityMap»). web-next ya no sirve nada (sus rewrites
// en vercel.json están muertos y se quitaron); og.js y la SPA usan estas
// funciones, así que bots y usuarios ven el mismo título y la misma
// descripción. Reciben el NOMBRE REAL de la ciudad (p. ej. «San Pedro
// Garza García»), no el slug.
// Nombre de exhibición de una ciudad: «Guadalajara, Jalisco»,
// «Tepic, Nayarit», «Madrid». Es la misma regla que usa useGeolocation
// (el nombre que ve el usuario en la app): el estado es la primera
// parte antes del «;» (Tepic guarda «Nayarit;Xalisco»); sin estado, solo
// el nombre. og.js la usa para que el título del bot sea el mismo que
// el de la SPA.
export function cityDisplayName(name, state) {
  const realState = state ? String(state).split(';')[0].trim() : '';
  return realState ? `${name}, ${realState}` : name;
}
export function cityPageTitle(cityName) {
  return `Qué hacer en ${cityName}: Dónde comer, eventos y lugares | CityMap`;
}

export function cityPageDescription(cityName) {
  return `Descubre dónde comer, qué hacer y qué está pasando en ${cityName}. Encuentra lugares, explora experiencias y organiza tu próximo plan con CityMap.`;
}

export function homePageTitle() {
  return 'CityMap — Descubre negocios, lugares y eventos de todas las ciudades';
}

export function homePageDescription(isWorld = false) {
  return isWorld
    ? 'Descubre negocios, lugares, artículos y eventos de París y todas nuestras ciudades internacionales. Encuentra dónde comer, qué hacer y qué está pasando con CityMap.'
    : 'Descubre negocios, lugares, artículos y eventos de todas nuestras ciudades: Guadalajara, Tepic, Puerto Vallarta, Zapopan, Ciudad de México y más. Encuentra dónde comer, qué hacer y qué está pasando con CityMap.';
}

// URL canónica de la ciudad de esta ruta cuando vive en el OTRO dominio,
// o null si ya está en su dominio. Es el espejo en el cliente de la
// redirección del middleware (21 nov 2026, PR #418): el Service Worker
// sirve las navegaciones desde caché (navigateFallback a index.html) y la
// petición nunca llega a la red, así que el 308 del servidor no dispara
// para quien ya tiene la app instalada. La app misma debe saltar.
// Solo rutas de ciudad (/:ciudad[/...]); los enlaces profundos (evento,
// revista, mapa…) los resuelve la SPA y no se tocan.
// Parámetro de versión del salto entre dominios (11 dic 2026, Madrid
// seguía con el diseño viejo en la app pese a la #694): la recarga de
// la #694 vive en el JS nuevo, y si la copia guardada de citymap.world
// nunca carga ese JS, nunca corre. La evidencia (precaché sano, chequeo
// de actualización en cada entrada y aun así diseño viejo horas
// después) apunta a la caché HTTP de la WebView sirviendo el
// index.html viejo de ese origen: la app arranca en .mx (ahí sí llega
// lo nuevo) y a .world se llega por salto, con la misma URL de siempre,
// así que la WebView reusa su copia. El salto lleva ?cg_v=<id del
// despliegue>: con despliegue nuevo la URL cambia y la navegación pide
// el HTML fresco al servidor; sin despliegue nuevo, la URL es la misma
// y no se fuerza nada. App.jsx quita el parámetro al aterrizar para que
// la URL visible quede limpia. El SW nuevo además excluye cg_v del
// navigateFallback (vite.config.js) para no servir el precaché en ese
// salto donde el SW sí controla.
// La #697 cubrió este salto por ruta, pero el camino real de
// Jonathan es el selector de ciudades (citySelectionTarget en
// domain.js), que no llevaba cg_v: por eso Madrid siguió viejo.
// withCrossDomainVersion vive en domain.js y se re-exporta aquí.
import { withCrossDomainVersion } from './domain.js';
export { CROSS_DOMAIN_VERSION_PARAM, withCrossDomainVersion } from './domain.js';

export function crossDomainCityUrl(pathname, isWorld, search = '', buildId = import.meta.env?.VITE_BUILD_ID) {
  const parts = seoSegments(pathname || '', isWorld);
  if (parts.length === 0) return null;
  const city = normalizeCitySlug(parts[0]);
  if (SYSTEM_FIRST_SEGMENTS.has(city)) return null;
  // Ruta vieja /<slug>/panel: no saltar de dominio, redirige a /mipanel.
  if (parts.length === 2 && String(parts[1]).toLowerCase() === 'panel') return null;
  const rest = [city, ...parts.slice(1)].join('/');
  if (isWorldCitySlug(city)) {
    if (isWorld) return null;
    return withCrossDomainVersion(`https://www.citymap.world/${worldCityCountry(city)}/${rest}${search || ''}`, buildId);
  }
  if (isWorld) return withCrossDomainVersion(`https://citymap.mx/${rest}${search || ''}`, buildId);
  return null;
}

// ── hreflang entre dominios (12 dic 2026, auditoría SEO) ──
// citymap.mx y citymap.world NO son espejos: cada ciudad vive en un
// solo dominio y la URL cruzada redirige 308 a su hogar (middleware).
// Por eso el hreflang NO inventa una alterna en el otro dominio para
// páginas de ciudad/negocio/evento/menú: apuntaría a una redirección
// y Google lo descarta como cluster roto. Esas páginas declaran solo
// su idioma-región real (es-MX en México; es-ES en /es/madrid, es-US
// en /us/new-york…) y x-default a sí mismas, que es su único hogar.
// El cluster entre dominios existe solo en las rutas compartidas que
// sí existen equivalentes en los dos (portada, mapa, eventos,
// revista, about/privacy/terms): es-MX → citymap.mx, es (español
// internacional) → citymap.world y x-default → citymap.world, el
// mismo conjunto recíproco se sirva desde el dominio que se sirva.
// Sin hreflang "en": no hay URLs en inglés (el idioma es un toggle
// en la misma URL), declararlo sería falso. /tours y /negocios son
// de México (en .world redirigen a .mx): su alterna es solo es-MX en
// .mx aunque la canónica que llegue traiga el host .world.
// Páginas privadas o de acceso (cuenta, favoritos, login…): sin
// hreflang, no son páginas para indexar.
const HREFLANG_SHARED_PATHS = new Set(['/', '/mapa', '/eventos', '/revista', '/about', '/privacy', '/terms']);
const HREFLANG_MX_ONLY_PATHS = new Set(['/tours', '/negocios']);
const HREFLANG_PRIVATE_FIRST = new Set(['cuenta', 'favoritos', 'login', 'admin', 'admin_notifs', 'user_notifs', 'wallet', 'scan', 'manage', 'stats', 'mipanel']);

export function hreflangAlternates(canonicalUrl) {
  let url;
  try { url = new URL(String(canonicalUrl || '')); } catch { return []; }
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const parts = path.split('/').filter(Boolean);
  if (parts.length && HREFLANG_PRIVATE_FIRST.has(parts[0].toLowerCase())) return [];
  if (HREFLANG_SHARED_PATHS.has(path)) {
    const suffix = path === '/' ? '/' : path;
    return [
      { hreflang: 'es-MX', href: `https://citymap.mx${suffix}` },
      { hreflang: 'es', href: `https://www.citymap.world${suffix}` },
      { hreflang: 'x-default', href: `https://www.citymap.world${suffix}` },
    ];
  }
  if (HREFLANG_MX_ONLY_PATHS.has(path)) {
    const href = `https://citymap.mx${path}`;
    return [
      { hreflang: 'es-MX', href },
      { hreflang: 'x-default', href },
    ];
  }
  // Página con hogar único: la región sale del prefijo de país
  // (/es/madrid, /us/new-york/…/menu) o de la ciudad en rutas planas
  // (/eventos/madrid, /revista/tepic/…, /evento/paris/…); sin ciudad
  // internacional conocida, México.
  let country = 'mx';
  const first = (parts[0] || '').toLowerCase();
  if (SEO_COUNTRIES.has(first) && parts[1]) {
    country = first;
  } else if (['evento', 'revista', 'experiencias', 'eventos', 'mapa', 'explorar'].includes(first) && parts[1]) {
    country = worldCityCountry(normalizeCitySlug(parts[1])) || 'mx';
  } else if (first && !SYSTEM_FIRST_SEGMENTS.has(first)) {
    country = worldCityCountry(normalizeCitySlug(first)) || 'mx';
  } else if (url.hostname.endsWith('citymap.world')) {
    // Sección del sistema sin ciudad en .world (p. ej. /precios):
    // español internacional, sin región inventada.
    return [
      { hreflang: 'es', href: url.href },
      { hreflang: 'x-default', href: url.href },
    ];
  }
  return [
    { hreflang: `es-${country.toUpperCase()}`, href: url.href },
    { hreflang: 'x-default', href: url.href },
  ];
}

// Las etiquetas <link rel="alternate" hreflang> listas para el <head>
// que sirve og.js a los bots (la SPA las sincroniza en useAppSEO con
// hreflangAlternates). Cadena vacía cuando no aplica.
export function hreflangLinksHtml(canonicalUrl) {
  const escAttr = value => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return hreflangAlternates(canonicalUrl)
    .map(({ hreflang, href }) => `<link rel="alternate" hreflang="${escAttr(hreflang)}" href="${escAttr(href)}"/>`)
    .join('\n');
}
