export const IS_WORLD = typeof window !== "undefined" && window.location.hostname.endsWith("citymap.world");

export const COUNTRY_NAMES = {
  mx: "México", us: "Estados Unidos", es: "España",
  ca: "Canadá", ar: "Argentina", co: "Colombia",
  fr: "Francia", gb: "Inglaterra", jp: "Japón",
};

export const COUNTRY_FLAGS = {
  mx: "🇲🇽", us: "🇺🇸", es: "🇪🇸",
  ca: "🇨🇦", ar: "🇦🇷", co: "🇨🇴",
  fr: "🇫🇷", gb: "🇬🇧", jp: "🇯🇵",
};

export function getCountryCode(citySlug, cities = []) {
  const city = cities.find((c) => c.slug === citySlug);
  return city?.country_code || "mx";
}

// ¿Esta ciudad pertenece al dominio actual? En citymap.world solo las
// ciudades fuera de México; en citymap.mx solo México. Las ciudades que
// no están en la lista (o sin country_code) se tratan como mexicanas,
// igual que en el resto del código.
export function isWorldCity(citySlug, cities = []) {
  return (getCountryCode(citySlug, cities) || "mx").toLowerCase() !== "mx";
}

// Moneda en la que se muestran los precios de tours y experiencias de una
// ciudad: USD fuera de México, MXN en México (regla 19 Nov 2026: todo lo
// extranjero a México va en dólares). Las ciudades sin country_code se
// tratan como mexicanas, igual que en el resto del código.
export function currencyForCity(citySlug, cities = []) {
  return isWorldCity(citySlug, cities) ? 'USD' : 'MXN';
}

// Moneda por código de país (para el servidor o cuando solo se tiene el
// código, sin la lista de ciudades): 'mx' → MXN, cualquier otro → USD.
export function currencyForCountryCode(countryCode) {
  return String(countryCode || 'mx').toLowerCase() === 'mx' ? 'MXN' : 'USD';
}

export function hostIncludesCity(citySlug, cities = []) {
  return IS_WORLD ? isWorldCity(citySlug, cities) : !isWorldCity(citySlug, cities);
}

// city_slug puede ser una lista separada por comas (eventos multi-ciudad):
// el contenido pertenece al dominio si ALGUNA de sus ciudades es de aquí.
export function hostIncludesCityList(citySlugValue, cities = []) {
  const slugs = String(citySlugValue || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (slugs.length === 0) return !IS_WORLD;
  return slugs.some((slug) => hostIncludesCity(slug, cities));
}

export function buildCityPath(citySlug, cities = []) {
  if (!citySlug) return "/";
  if (!IS_WORLD) return "/" + citySlug;
  return "/" + getCountryCode(citySlug, cities) + "/" + citySlug;
}

// URL absoluta de la página de una ciudad EN SU dominio (no en el
// actual): México → https://citymap.mx/<slug>; internacional →
// https://www.citymap.world/<cc>/<slug>. Para el salto de dominio del
// selector de ciudad: elegir París en .mx lleva a .world/fr/paris y
// elegir Tepic en .world lleva a citymap.mx/tepic.
export function buildCityUrl(citySlug, cities = []) {
  const slug = String(citySlug || "").toLowerCase();
  if (!slug) return "https://citymap.mx/";
  if (!isWorldCity(slug, cities)) return `https://citymap.mx/${slug}`;
  return `https://www.citymap.world/${getCountryCode(slug, cities)}/${slug}`;
}

// Parámetro de versión del salto entre dominios (11 dic 2026): la
// copia guardada del otro origen (caché HTTP de la WebView / precaché
// del SW) puede servir el HTML viejo tras un despliegue. El salto
// lleva ?cg_v=<id del despliegue>: con despliegue nuevo la URL cambia
// y la navegación pide el HTML fresco; App.jsx quita el parámetro al
// aterrizar. Vive aquí (no en seoRoutes) porque el selector de
// ciudades salta por citySelectionTarget, que está en este módulo:
// la #697 solo cubrió el salto por ruta (crossDomainCityUrl) y Madrid
// siguió viejo porque Jonathan entra por el selector (globo →
// CountryPickerDropdown), cuyo salto no llevaba cg_v.
export const CROSS_DOMAIN_VERSION_PARAM = 'cg_v';

export function withCrossDomainVersion(url, buildId) {
  if (!buildId) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}${CROSS_DOMAIN_VERSION_PARAM}=${encodeURIComponent(buildId)}`;
}

// Adónde lleva elegir una ciudad en el selector: si es del dominio
// actual, navegación interna (la app ya la hace con handleCitySelect);
// si es del otro dominio, salto completo a su URL canónica en ese
// dominio, con la versión del despliegue (ver arriba). La sesión se
// pierde al cambiar de dominio (igual que con los 308 del
// middleware); no se intenta sincronizar aquí.
export function citySelectionTarget(citySlug, cities = [], buildId = import.meta.env?.VITE_BUILD_ID) {
  if (!citySlug) return { crossDomain: false, url: null };
  if (hostIncludesCity(citySlug, cities)) return { crossDomain: false, url: null };
  return { crossDomain: true, url: withCrossDomainVersion(buildCityUrl(citySlug, cities), buildId) };
}

export function buildBizUrl(citySlug, bizSlug, cities = []) {
  const domain = IS_WORLD ? "citymap.world" : "citymap.mx";
  return "https://" + domain + buildCityPath(citySlug, cities) + "/" + bizSlug;
}

export function parseSegments(rawSegments) {
  // El prefijo de país (/us/los-angeles, /es/barcelona) nunca es una
  // ciudad: se quita en los dos dominios, no solo en .world. Sin esto,
  // en .mx /us/los-angeles resolvía la ciudad fantasma «us» (20 nov 2026).
  const known = Object.keys(COUNTRY_NAMES);
  let segments = rawSegments;
  while (segments.length > 0 && known.includes(segments[0])) {
    segments = segments.slice(1);
  }
  return { countryCode: rawSegments.length > 0 && known.includes(rawSegments[0]) ? rawSegments[0] : 'mx', segments };
}
