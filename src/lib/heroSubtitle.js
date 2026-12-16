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
// Cambio al entrar (corrección de Jonathan la misma noche: «Yo
// diría que cada vez que entres al inicio», no cada 6 segundos como
// salió la primera versión): SIN temporizador, la frase no cambia
// mientras se mira el inicio. Cada entrada alterna a la otra frase
// de las 2 de la ciudad+franja: HomeHero detecta la entrada (primer
// montaje y cada regreso al inicio keep-alive, que queda montado en
// fondo al salir a otra sección o abrir una ficha) y pide el
// siguiente índice con nextHeroSubtitleIndexOnEntry. La última frase
// mostrada por ciudad+franja se guarda en localStorage, así la
// alternancia sobrevive recargas y reaperturas y nunca se repite la
// misma dos entradas seguidas en la misma ciudad+franja. Si cambia
// la ciudad o la franja, manda el pool nuevo (también alternando
// contra su última frase mostrada).
//
// 16 dic 2026, madrugada (Jonathan, con captura de Zapopan: los
// subtítulos no le convencían; pidió cosas del horario tipo «Hoy el
// clima es perfecto para una pizza», «Buen momento para iniciar con
// un café», «Noche perfecta para tacos», «que realmente sean muchas
// y de acuerdo al lugar: chilaquiles no se comen en el extranjero»):
// el pool de cada ciudad+franja ya no son 2 frases, son decenas. A
// las 2 de identidad de abajo se suma el banco amplio de
// heroSubtitlePhrases.js (plantillas de horario × antojos propios de
// la ciudad o su región), y cada entrada al inicio avanza a la
// siguiente sin repetir dos seguidas. Máximo 40 caracteres para que
// quepan frases como «Buen momento para un café en Chapultepec».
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
import { generatedHeroSubtitles } from './heroSubtitlePhrases.js';
export const HERO_SUBTITLE_SLOTS = ['madrugada', 'manana', 'mediodia', 'tarde', 'noche'];
export const HERO_SUBTITLE_MAX_LENGTH = 40;
// Última frase mostrada por ciudad+franja ({ 'guadalajara:tarde': 1 }),
// para alternar en la siguiente entrada aunque se recargue la app.
export const HERO_SUBTITLE_LAST_STORAGE_KEY = 'cg_hero_subtitle_last_v1';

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

// Desfase estable por ciudad+franja para la PRIMERA frase (sin
// historial guardado): no todas las ciudades empiezan por su frase
// nº 1. Sin aleatorio y sin reloj: la misma llamada siempre da la
// misma frase, así nada cambia solo mientras se mira el inicio.
function seedOffset(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return hash;
}

// Franja de una fecha según la hora local de la ciudad (zona IANA u
// offset del forecast; sin ninguno, la del dispositivo).
export function heroSubtitleSlotAt(date = new Date(), { timezone, utcOffsetSeconds } = {}) {
  return heroSubtitleSlot(resolveCityLocalParts({ timezone, utcOffsetSeconds }, date).hour);
}

// Pool amplio de una ciudad+franja: las 2 frases de identidad (o
// las genéricas) + las generadas del banco por ciudad/región. Se
// cachea por ciudad+franja para que el índice guardado siempre
// apunte a la misma frase entre entradas.
const expandedPoolCache = new Map();
export function heroSubtitlePool(citySlug, slot) {
  const slug = normalizeCitySlug(citySlug);
  const cacheKey = `${slug || 'generica'}:${slot}`;
  if (!expandedPoolCache.has(cacheKey)) {
    // Con banco propio o regional mandan las frases del lugar; las
    // genéricas solo quedan para cuando no hay ciudad activa.
    const base = CITY_SUBTITLE_POOLS[slug]?.[slot]
      || (slug ? [] : HERO_SUBTITLE_POOLS[slot] || HERO_SUBTITLE_POOLS.tarde);
    const generated = generatedHeroSubtitles(slug, slot, HERO_SUBTITLE_MAX_LENGTH)
      .filter((entry) => !base.some((b) => b.es === entry.es));
    expandedPoolCache.set(cacheKey, [...base, ...generated]);
  }
  return expandedPoolCache.get(cacheKey);
}

// Clave de alternancia por ciudad+franja. Las ciudades sin pool
// propio comparten frases genéricas, pero cada una alterna por su
// cuenta: cambiar de ciudad no repite por culpa de la anterior.
export function heroSubtitlePoolKey(citySlug, slot) {
  return `${normalizeCitySlug(citySlug) || 'generica'}:${slot}`;
}

function defaultStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

// Respaldo en memoria de la sesión: si localStorage no está o falla
// (modo privado, cuota), la alternancia sigue entre entradas de la
// misma sesión; solo se pierde al recargar, sin romper nada.
const memoryLastIndex = {};

function readLastIndexMap(storage) {
  try {
    const parsed = JSON.parse(storage?.getItem(HERO_SUBTITLE_LAST_STORAGE_KEY) || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

// Siguiente frase al ENTRAR al inicio: la siguiente del pool amplio de la
// ciudad+franja, contra la última mostrada guardada. Se llama una
// vez por entrada (HomeHero), nunca con temporizador. `storage` se
// puede inyectar en tests; sin él manda localStorage + el respaldo
// en memoria. Nunca lanza: sin guardado posible, alterna en memoria.
export function nextHeroSubtitleIndexOnEntry({ citySlug, slot, storage } = {}) {
  const pool = heroSubtitlePool(citySlug, slot);
  if (pool.length <= 1) return 0;
  const poolKey = heroSubtitlePoolKey(citySlug, slot);
  const useMemory = storage === undefined;
  const store = useMemory ? defaultStorage() : storage;
  const saved = store ? readLastIndexMap(store) : {};
  // En sesión manda la memoria (es lo último mostrado aunque el
  // guardado haya fallado); al recargar, lo guardado.
  const last = useMemory && Number.isInteger(memoryLastIndex[poolKey])
    ? memoryLastIndex[poolKey]
    : saved[poolKey];
  const index = Number.isInteger(last)
    ? (((last + 1) % pool.length) + pool.length) % pool.length
    : seedOffset(poolKey) % pool.length;
  if (useMemory) memoryLastIndex[poolKey] = index;
  if (store) {
    try {
      store.setItem(HERO_SUBTITLE_LAST_STORAGE_KEY, JSON.stringify({ ...saved, [poolKey]: index }));
    } catch {
      // Sin cuota o en modo privado queda el respaldo en memoria.
    }
  }
  return index;
}

// Subtítulo del héroe para una fecha/hora. `t` es la función de
// traducción t(clave, respaldo). `opts`: { timezone, utcOffsetSeconds }
// para la hora local de la ciudad, { citySlug } para las frases con
// identidad de la ciudad, { slot } para fijar la franja ya resuelta
// (HomeHero la suscribe por firma) y { phraseIndex } con el índice
// elegido al entrar (nextHeroSubtitleIndexOnEntry). Sin phraseIndex
// sale la frase semilla de la ciudad+franja, estable: el paso del
// tiempo por sí solo nunca cambia la frase. `weather` y `cityName`
// se aceptan por compatibilidad con la llamada de HomeHero, pero ya
// no eligen la frase: el clima va junto al buscador y el nombre ya
// va en el saludo.
export function getHeroSubtitle(t, date = new Date(), { timezone, utcOffsetSeconds, citySlug, slot, phraseIndex } = {}) {
  const resolvedSlot = HERO_SUBTITLE_SLOTS.includes(slot) ? slot : heroSubtitleSlotAt(date, { timezone, utcOffsetSeconds });
  const pool = heroSubtitlePool(citySlug, resolvedSlot);
  const index = Number.isFinite(phraseIndex)
    ? ((Math.trunc(phraseIndex) % pool.length) + pool.length) % pool.length
    : seedOffset(heroSubtitlePoolKey(citySlug, resolvedSlot)) % pool.length;
  const entry = pool[index];
  // Las frases generadas traen su inglés en la propia entrada (no
  // viven en los diccionarios i18n): si el idioma activo es inglés
  // —el saludo «¡Buen» sale «Good»— manda entry.en.
  if (entry.en) return t('home_saludo_buen', '¡Buen') === 'Good' ? entry.en : entry.es;
  return t(entry.key, entry.es);
}
