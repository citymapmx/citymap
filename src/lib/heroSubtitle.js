// Subtítulo del héroe del inicio de ciudad (HomeHero.jsx): una frase
// en la píldora, según la HORA LOCAL de la ciudad y con identidad de
// la ciudad cuando hay pool propio.
//
// 14 dic 2026, noche (Jonathan: «Tiene toda la tarde esa frase,
// necesito que esté cambiando y ponga frases acordes a la página; si
// acaso deja 2 por ciudad», y después: frases según la hora, con
// recomendaciones —mañana desayuno/café, mediodía comida, tarde
// antojo, noche cena/bares/eventos— y que la frase NO sea tocable).
// Interpretación: máximo 2 frases por ciudad POR FRANJA horaria
// (madrugada, mañana, mediodía, tarde y noche), no 2 en total: con 2
// en total la misma frase de cena saldría en el desayuno. Así cada
// franja recomienda lo suyo y el pool no se infla: 10 por ciudad con
// pool propio y 10 genéricas acordes a la página (negocios, comida,
// eventos y lugares) para el resto. Antes había 21 por ciudad (3 por
// franja + 2 por clima) y la rotación era por DÍA, por eso la misma
// frase duraba toda la tarde.
//
// Rotación frecuente: las 2 frases de la franja se alternan cada
// HERO_SUBTITLE_ROTATION_MS (6 s) mientras la píldora está visible
// (HomeHero pausa el intervalo fuera de pantalla, en búsqueda y con
// «Reducir movimiento»). El índice sale del reloj (bloque de 6 s) con
// un desfase estable por ciudad+franja, sin aleatorio: al volver al
// inicio en otro momento puede empezar por la otra frase, y en cada
// render dentro del mismo bloque sale la misma. 6 s da tiempo a
// leerla y se nota que cambia sin distraer; es un solo texto que
// cambia, sin re-renders del resto del inicio.
//
// El clima ya NO elige la frase (antes un pool por condición pisaba
// la franja): el clima se lee junto al buscador y la frase es la
// recomendación según la hora, sin nombrar la condición ni el patrón
// «Algo X hoy» que Jonathan rechazó. Todas miden máximo 34
// caracteres en ES e inglés para seguir en una sola línea (nowrap
// con ellipsis de seguridad en HomeHero). Si se agrega o cambia una
// frase, que quepa y que sea de su franja: los tests
// frases_pildora_por_ciudad y pildora_una_linea_ruleta_sin_sombra lo
// verifican.
import { resolveCityLocalParts } from './delDia.js';
export const HERO_SUBTITLE_SLOTS = ['madrugada', 'manana', 'mediodia', 'tarde', 'noche'];
export const HERO_SUBTITLE_MAX_LENGTH = 34;
export const HERO_SUBTITLE_ROTATION_MS = 6000;

// Cada entrada es { key, es }: la clave i18n y el texto en español como
// respaldo para t(key, fallback). Las traducciones en inglés viven en
// src/lib/i18n-en.js con la misma clave.

// Frases genéricas acordes a la página, para ciudades sin pool propio:
// 2 por franja, recomendación según la hora.
export const HERO_SUBTITLE_POOLS = {
  madrugada: [{ key: 'home_hero_gen_madrugada_1', es: "Bares y antojos hasta tarde" }, { key: 'home_hero_gen_madrugada_2', es: "Planes nocturnos cerca de ti" }],
  manana: [{ key: 'home_hero_gen_manana_1', es: "Desayuno y café cerca de ti" }, { key: 'home_hero_gen_manana_2', es: "Negocios para empezar el día" }],
  mediodia: [{ key: 'home_hero_gen_mediodia_1', es: "¿Dónde comemos? Mira opciones" }, { key: 'home_hero_gen_mediodia_2', es: "Restaurantes y menús cerca" }],
  tarde: [{ key: 'home_hero_gen_tarde_1', es: "Antojo, café y paseo en la zona" }, { key: 'home_hero_gen_tarde_2', es: "Eventos y lugares para la tarde" }],
  noche: [{ key: 'home_hero_gen_noche_1', es: "Cena, bares y eventos hoy" }, { key: 'home_hero_gen_noche_2', es: "Planes para salir esta noche" }],
};

// Alias histórico del pool genérico (antes llevaba {city} interpolado;
// ahora la frase genérica es de la página y el nombre de la ciudad ya
// va en el saludo, así nunca se pasa de una línea con nombres largos).
export const GENERIC_CITY_SUBTITLE_POOLS = HERO_SUBTITLE_POOLS;

// Franja horaria del subtítulo según la hora (0–23). La mañana empieza
// a las 6:00, como el saludo "¡Buen {día}!": de 0:00 a 5:59 y de 22:00
// a 23:59 es madrugada (nunca desayuno ni brunch). La noche arranca a
// las 19:00 (8 dic 2026, reporte de Jonathan: a las 17:49 el subtítulo
// ya hablaba de la noche).
export function heroSubtitleSlot(hour) {
  const h = ((hour % 24) + 24) % 24;
  if (h < 6 || h >= 22) return 'madrugada';
  if (h < 11) return 'manana';
  if (h < 14) return 'mediodia';
  if (h < 19) return 'tarde';
  return 'noche';
}

// Pools propios por ciudad: máximo 2 frases por franja, con identidad
// local real (comida, lugares y ambiente de esa ciudad, sin inventar
// datos: nada de precios, horarios ni eventos) y recomendación según
// la hora. Las ciudades sin pool propio usan HERO_SUBTITLE_POOLS.
export const CITY_SUBTITLE_POOLS = {
  'guadalajara': {
    madrugada: [{ key: 'home_hero_gdl_madrugada_2', es: "Birria calientita de madrugada" }, { key: 'home_hero_gdl_madrugada_1', es: "Mariachi sonando en el centro" }],
    manana: [{ key: 'home_hero_gdl_manana_1', es: "Birria y café para despertar" }, { key: 'home_hero_gdl_manana_2', es: "Lonche bañado en Santa Tere" }],
    mediodia: [{ key: 'home_hero_gdl_mediodia_1', es: "¿Torta ahogada con birote salado?" }, { key: 'home_hero_gdl_mediodia_2', es: "Carne en su jugo, bien tapatía" }],
    tarde: [{ key: 'home_hero_gdl_tarde_1', es: "Tejuino bien frío en Chapultepec" }, { key: 'home_hero_gdl_tarde_3', es: "Jericalla doradita de postre" }],
    noche: [{ key: 'home_hero_gdl_noche_1', es: "Mariachi, tequila y buena cena" }, { key: 'home_hero_gdl_noche_2', es: "Cena tapatía y paseo nocturno" }],
  },
  'zapopan': {
    madrugada: [{ key: 'home_hero_zap_madrugada_2', es: "Tacos al pastor hasta muy tarde" }, { key: 'home_hero_zap_madrugada_3', es: "Luces de los Arcos en la noche" }],
    manana: [{ key: 'home_hero_zap_manana_1', es: "Café con vista a la Basílica" }, { key: 'home_hero_zap_manana_2', es: "Desayuno zapopano en el mercado" }],
    mediodia: [{ key: 'home_hero_zap_mediodia_1', es: "Birria de Tesistán para comer" }, { key: 'home_hero_zap_mediodia_3', es: "Mercado del Mar: mariscos frescos" }],
    tarde: [{ key: 'home_hero_zap_tarde_1', es: "Paseo tranquilo por la Basílica" }, { key: 'home_hero_zap_tarde_2', es: "Artesanías y café en el Andador" }],
    noche: [{ key: 'home_hero_zap_noche_1', es: "Cena zapopana en pleno centro" }, { key: 'home_hero_zap_noche_3', es: "Tacos zapopanos para cerrar el día" }],
  },
  'tepic': {
    madrugada: [{ key: 'home_hero_tep_madrugada_1', es: "Tacos de asada de madrugada" }, { key: 'home_hero_tep_madrugada_3', es: "Antojo nocturno en el centro" }],
    manana: [{ key: 'home_hero_tep_manana_1', es: "Café de Nayarit recién hecho" }, { key: 'home_hero_tep_manana_2', es: "Desayuno tepicense junto al cerro" }],
    mediodia: [{ key: 'home_hero_tep_mediodia_1', es: "Mariscos frescos estilo Nayarit" }, { key: 'home_hero_tep_mediodia_2', es: "Pescado zarandeado con tortillas" }],
    tarde: [{ key: 'home_hero_tep_tarde_1', es: "Sombra y paseo en la Alameda" }, { key: 'home_hero_tep_tarde_2', es: "Café nayarita y pan de plátano" }],
    noche: [{ key: 'home_hero_tep_noche_1', es: "Cena frente a la Plaza Principal" }, { key: 'home_hero_tep_noche_2', es: "Mariscos y música en el centro" }],
  },
  'puerto-vallarta': {
    madrugada: [{ key: 'home_hero_vallarta_madrugada_1', es: "Malecón tranquilo frente al mar" }, { key: 'home_hero_vallarta_madrugada_3', es: "Tacos al pastor junto a la playa" }],
    manana: [{ key: 'home_hero_vallarta_manana_1', es: "Café frente a la Bahía de Banderas" }, { key: 'home_hero_vallarta_manana_2', es: "Caminata por el Malecón temprano" }],
    mediodia: [{ key: 'home_hero_vallarta_mediodia_1', es: "Mariscos frescos frente al Malecón" }, { key: 'home_hero_vallarta_mediodia_2', es: "Pescado embarazado a la vara" }],
    tarde: [{ key: 'home_hero_vallarta_tarde_1', es: "Atardecer dorado sobre la bahía" }, { key: 'home_hero_vallarta_tarde_3', es: "Café y galerías en Zona Romántica" }],
    noche: [{ key: 'home_hero_vallarta_noche_1', es: "Cena con vista al muelle iluminado" }, { key: 'home_hero_vallarta_noche_2', es: "Malecón con música y brisa marina" }],
  },
  'ciudad-de-mexico': {
    madrugada: [{ key: 'home_hero_cdmx_madrugada_1', es: "Tacos al pastor de madrugada" }, { key: 'home_hero_cdmx_madrugada_2', es: "Garibaldi con mariachi y mezcal" }],
    manana: [{ key: 'home_hero_cdmx_manana_1', es: "Tamales y atole en la esquina" }, { key: 'home_hero_cdmx_manana_3', es: "Chilaquiles verdes en Coyoacán" }],
    mediodia: [{ key: 'home_hero_cdmx_mediodia_1', es: "¿Tacos, torta o comida corrida?" }, { key: 'home_hero_cdmx_mediodia_2', es: "Mercado de San Juan para comer" }],
    tarde: [{ key: 'home_hero_cdmx_tarde_1', es: "Paseo entre librerías de Coyoacán" }, { key: 'home_hero_cdmx_tarde_2', es: "Café bajo los árboles de Condesa" }],
    noche: [{ key: 'home_hero_cdmx_noche_1', es: "Mezcal, tacos y buena compañía" }, { key: 'home_hero_cdmx_noche_3', es: "Bellas Artes y cena en el Centro" }],
  },
  'monterrey': {
    madrugada: [{ key: 'home_hero_mty_madrugada_1', es: "Tacos de trompo de madrugada" }, { key: 'home_hero_mty_madrugada_2', es: "Noche regia en Barrio Antiguo" }],
    manana: [{ key: 'home_hero_mty_manana_1', es: "Machacado con huevo y tortillas" }, { key: 'home_hero_mty_manana_2', es: "Café regio con vista a la Silla" }],
    mediodia: [{ key: 'home_hero_mty_mediodia_1', es: "Carne asada regia con guacamole" }, { key: 'home_hero_mty_mediodia_2', es: "Cabrito al pastor estilo Monterrey" }],
    tarde: [{ key: 'home_hero_mty_tarde_1', es: "Paseo Santa Lucía al atardecer" }, { key: 'home_hero_mty_tarde_3', es: "Café y casonas en Barrio Antiguo" }],
    noche: [{ key: 'home_hero_mty_noche_1', es: "Carne asada con amigos y música" }, { key: 'home_hero_mty_noche_3', es: "Barrio Antiguo con buena música" }],
  },
  'madrid': {
    madrugada: [{ key: 'home_hero_mad_madrugada_1', es: "Malasaña despierta hasta tarde" }, { key: 'home_hero_mad_madrugada_3', es: "Churros con chocolate de madrugada" }],
    manana: [{ key: 'home_hero_mad_manana_1', es: "Churros con chocolate en el barrio" }, { key: 'home_hero_mad_manana_2', es: "Tostada y café en Malasaña" }],
    mediodia: [{ key: 'home_hero_mad_mediodia_1', es: "Tapas, caña y vermut de grifo" }, { key: 'home_hero_mad_mediodia_2', es: "Cocido madrileño de cuchara" }],
    tarde: [{ key: 'home_hero_mad_tarde_1', es: "Terraza soleada en La Latina" }, { key: 'home_hero_mad_tarde_3', es: "Vermut y aceitunas en Lavapiés" }],
    noche: [{ key: 'home_hero_mad_noche_1', es: "Tapas de barrio y sobremesa" }, { key: 'home_hero_mad_noche_3', es: "Chueca de noche, copas y amigos" }],
  },
  'tlaquepaque': {
    madrugada: [{ key: 'home_hero_tlaq_madrugada_1', es: "Mariachi sonando en El Parián" }, { key: 'home_hero_tlaq_madrugada_3', es: "Antojo nocturno en el andador" }],
    manana: [{ key: 'home_hero_tlaq_manana_1', es: "Café en el andador Independencia" }, { key: 'home_hero_tlaq_manana_2', es: "Desayuno tranquilo en El Parián" }],
    mediodia: [{ key: 'home_hero_tlaq_mediodia_1', es: "Birria tapatía en Tlaquepaque" }, { key: 'home_hero_tlaq_mediodia_2', es: "Comida y mariachi en El Parián" }],
    tarde: [{ key: 'home_hero_tlaq_tarde_1', es: "Paseo entre galerías y barro" }, { key: 'home_hero_tlaq_tarde_2', es: "Vidrio soplado y café de tarde" }],
    noche: [{ key: 'home_hero_tlaq_noche_1', es: "Mariachi y cazuela de tequila" }, { key: 'home_hero_tlaq_noche_2', es: "El Parián iluminado de noche" }],
  },
  'barcelona': {
    madrugada: [{ key: 'home_hero_bcn_madrugada_1', es: "El Born despierto hasta tarde" }, { key: 'home_hero_bcn_madrugada_3', es: "Vermut hasta tarde en Gràcia" }],
    manana: [{ key: 'home_hero_bcn_manana_1', es: "Café en una plaza del Gòtic" }, { key: 'home_hero_bcn_manana_2', es: "Pa amb tomàquet recién hecho" }],
    mediodia: [{ key: 'home_hero_bcn_mediodia_1', es: "Tapas marineras en la Barceloneta" }, { key: 'home_hero_bcn_mediodia_2', es: "Paella con vista al Mediterráneo" }],
    tarde: [{ key: 'home_hero_bcn_tarde_1', es: "Paseo entre callejones del Gòtic" }, { key: 'home_hero_bcn_tarde_3', es: "Vermut en una plaza de Gràcia" }],
    noche: [{ key: 'home_hero_bcn_noche_1', es: "Tapas, cava y paseo por el Born" }, { key: 'home_hero_bcn_noche_3', es: "Copas en el Raval con amigos" }],
  },
};

// Saludo grande del héroe («¡Buen martes!», «¡Excelente martes!»,
// «¡Linda noche!»): con la hora y el día locales de la ciudad. `t` es
// la función de traducción t(clave, respaldo).
export function getHeroGreeting(t, date = new Date(), { timezone, utcOffsetSeconds } = {}) {
  const parts = resolveCityLocalParts({ timezone, utcOffsetSeconds }, date);
  const days = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const dayKeys = ['home_dia_domingo', 'home_dia_lunes', 'home_dia_martes', 'home_dia_miercoles', 'home_dia_jueves', 'home_dia_viernes', 'home_dia_sabado'];
  const day = t(dayKeys[parts.weekday], days[parts.weekday]);
  if (parts.hour >= 5 && parts.hour < 12) return `${t('home_saludo_buen', '¡Buen')} ${day}!`;
  if (parts.hour >= 12 && parts.hour < 19) return `${t('home_saludo_excelente', '¡Excelente')} ${day}!`;
  return t('home_saludo_linda_noche', '¡Linda noche!');
}

// Alias de slug que pueden llegar como ciudad activa y su pool propio.
const CITY_POOL_ALIASES = {
  cdmx: 'ciudad-de-mexico',
  'mexico-city': 'ciudad-de-mexico',
  vallarta: 'puerto-vallarta',
  gdl: 'guadalajara',
};

// Slug normalizado para buscar el pool de la ciudad: minúsculas, sin
// acentos y con espacios/guiones bajos como guiones («Puerto Vallarta»
// y «puerto-vallarta» caen en el mismo pool).
export function normalizeCitySlug(slug) {
  const clean = String(slug || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[\s_]+/g, '-');
  return CITY_POOL_ALIASES[clean] || clean;
}

// Desfase estable por ciudad+franja: no todas las ciudades empiezan
// por su frase nº 1 en el mismo bloque de 6 s.
function seedOffset(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return hash;
}

// Índice de rotación: bloque de HERO_SUBTITLE_ROTATION_MS del reloj.
// Con 2 frases, cada bloque alterna a la otra; dentro del bloque, la
// frase es estable en cada render.
export function heroSubtitleRotationIndex(date, seedText) {
  const time = date instanceof Date ? date.getTime() : Number(date);
  const block = Number.isFinite(time) ? Math.floor(time / HERO_SUBTITLE_ROTATION_MS) : 0;
  return block + seedOffset(seedText || '');
}

export function pickRotated(list, date, seedText) {
  if (!list || !list.length) return null;
  const index = heroSubtitleRotationIndex(date, seedText);
  return list[((index % list.length) + list.length) % list.length];
}

// Subtítulo del héroe para una fecha/hora. `t` es la función de
// traducción t(clave, respaldo). `opts`: { timezone, utcOffsetSeconds }
// para la hora local de la ciudad y { citySlug } para las frases con
// identidad de la ciudad. La franja sale de la hora local de la
// ciudad y la frase alterna cada 6 s entre las 2 de esa franja (ver
// arriba). `weather` y `cityName` se aceptan por compatibilidad con
// la llamada de HomeHero, pero ya no eligen la frase: el clima va
// junto al buscador y el nombre ya va en el saludo.
export function getHeroSubtitle(t, date = new Date(), { timezone, utcOffsetSeconds, citySlug } = {}) {
  const parts = resolveCityLocalParts({ timezone, utcOffsetSeconds }, date);
  const slot = heroSubtitleSlot(parts.hour);
  const slug = normalizeCitySlug(citySlug);
  const pool = CITY_SUBTITLE_POOLS[slug]?.[slot] || HERO_SUBTITLE_POOLS[slot];
  const entry = pickRotated(pool, date, `${slug || 'generica'}:${slot}`);
  return t(entry.key, entry.es);
}
