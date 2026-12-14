// Foto de fondo (héroe) de cada ciudad, con URL fija por slug.
//
// Foto instantánea de cities.bg_image (10 dic 2026, 40 ciudades activas):
// el fondo por ciudad es estable — Jonathan lo sube a mano y casi no
// cambia — así que App puede precargar el héroe en cuanto resuelve la
// ciudad de la URL, sin esperar a la oleada de `cities` (rapidez H9,
// 10 dic 2026: en frío el héroe se pedía a los 12,3 s porque su URL solo
// salía de la respuesta de cities). Si el fondo cambia en base, el valor
// de `cities` manda: preloadCityHeroImage reemplaza el enlace al resolver
// la oleada, así que lo peor que pasa con un mapa viejo es una descarga
// desperdiciada. Si se cambia la foto de fondo de una ciudad, regenerar
// este mapa desde cities (slug, bg_image). Ciudades sin foto
// (compostela, magdalena) no están en el mapa. Tepic salió del mapa
// el 14 dic 2026: Jonathan borró su foto en Admin y el snapshot la
// resucitaba en el inicio (ver resolveCityHeroImage).

const MEDIA_BG_BASE = 'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/';

// Solo el nombre del archivo: todas las fotos viven en el mismo bucket y
// se llaman <slug>-bg.webp, salvo 8 que llevan -v2.
export const CITY_HERO_BG_FILE = Object.freeze({
  'bahia-de-banderas': 'bahia-de-banderas-bg.webp',
  barcelona: 'barcelona-bg.webp',
  bogota: 'bogota-bg.webp',
  'buenos-aires': 'buenos-aires-bg.webp',
  cancun: 'cancun-bg.webp',
  'ciudad-de-mexico': 'ciudad-de-mexico-bg-v2.webp',
  colima: 'colima-bg.webp',
  guadalajara: 'guadalajara-bg-v2.webp',
  kioto: 'kioto-bg.webp',
  londres: 'londres-bg.webp',
  'los-angeles': 'los-angeles-bg.webp',
  'los-cabos': 'los-cabos-bg.webp',
  madrid: 'madrid-bg-v2.webp',
  manzanillo: 'manzanillo-bg.webp',
  mazatlan: 'mazatlan-bg.webp',
  medellin: 'medellin-bg.webp',
  merida: 'merida-bg.webp',
  monterrey: 'monterrey-bg.webp',
  'new-york': 'new-york-bg-v2.webp',
  'nuevo-vallarta': 'nuevo-vallarta-bg.webp',
  paris: 'paris-bg-v2.webp',
  'playa-del-carmen': 'playa-del-carmen-bg.webp',
  puebla: 'puebla-bg.webp',
  'puerto-vallarta': 'puerto-vallarta-bg-v2.webp',
  queretaro: 'queretaro-bg.webp',
  'riviera-nayarit': 'riviera-nayarit-bg.webp',
  'san-antonio': 'san-antonio-bg.webp',
  'san-diego': 'san-diego-bg.webp',
  'san-miguel-de-allende': 'san-miguel-de-allende-bg.webp',
  'san-pedro-garza-garcia': 'san-pedro-garza-garcia-bg.webp',
  sayulita: 'sayulita-bg.webp',
  tijuana: 'tijuana-bg.webp',
  tlaquepaque: 'tlaquepaque-bg.webp',
  tokio: 'tokio-bg.webp',
  vancouver: 'vancouver-bg.webp',
  xalisco: 'xalisco-bg.webp',
  zapopan: 'zapopan-bg-v2.webp',
});

// URL del héroe de una ciudad sin consultar la base. null si la ciudad no
// tiene foto de fondo o el slug no está en el mapa (entonces la precarga
// espera al valor de `cities`, como antes).
export function getCityHeroBgImage(slug) {
  if (!slug || typeof slug !== 'string') return null;
  const file = CITY_HERO_BG_FILE[slug];
  return file ? `${MEDIA_BG_BASE}${file}` : null;
}

// Foto del héroe que manda en el inicio (14 dic 2026, Jonathan borró
// la foto de Tepic en Admin y seguía saliendo): si la fila de la
// ciudad YA se conoce (cities cargó, de red o de caché), manda su
// bg_image tal cual — incluido null: foto borrada es sin foto, y el
// snapshot NO la resucita. El snapshot solo cubre el arranque en
// frío, cuando aún no hay fila que consultar. Antes App hacía
// `bg_image || snapshot`, así que borrar la foto (bg_image = null)
// caía siempre al snapshot y la foto volvía para siempre, sin TTL
// que lo arreglara.
export function resolveCityHeroImage(cities, slug) {
  const row = Array.isArray(cities) ? cities.find((c) => c?.slug === slug) : null;
  if (row) return row.bg_image || null;
  return getCityHeroBgImage(slug);
}
