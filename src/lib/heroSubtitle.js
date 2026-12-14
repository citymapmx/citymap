// Subtítulo del héroe del inicio de ciudad (HomeHero.jsx): una frase por
// franja horaria. La noche (22:00–05:59) NUNCA habla de desayuno, brunch,
// café de la mañana ni de "empezar el día": de madrugada el saludo grande
// es "¡Linda noche!" y el subtítulo debe acompañarlo. Antes, la franja de
// la mañana empezaba a las 0:00 (h < 11) y a la 1:43 a.m. salía "Empieza
// tu día de descanso con un buen brunch" (reporte de Jonathan, 13 nov 2026).
//
// La frase rota por día (día del año % nº de frases): estable dentro del
// día, sin cambiar en cada render ni al hacer scroll. Fin de semana =
// viernes, sábado y domingo, igual que antes. Las claves home_hero_msg_01
// a home_hero_msg_50 ya existían; las 51 a 70 son las frases nuevas de
// este cambio (2 por franja y tipo de día).
//
// Hora local de la ciudad (8 dic 2026, reporte de Jonathan con captura
// de Barcelona): el saludo y el subtítulo se calculan con la hora local
// de la ciudad que se muestra, no con la del teléfono — en Barcelona eran
// las 5:00 y el subtítulo hablaba de cena. La franja, el día de semana y
// el día del año salen de resolveCityLocalParts (zona IANA de base o del
// geocoding, o utc_offset_seconds del forecast; sin nada, el dispositivo).
//
// Clima (mismo día): cuando el clima es notable (lluvia, frío <10°,
// calor ≥30°), el subtítulo es una recomendación acorde al clima, del
// pool WEATHER_SUBTITLE_POOLS — varios mensajes por condición, que rotan
// igual que el pool por franja (día del año % nº de frases), en español
// e inglés. Con clima neutro o sin clima cargado, queda el subtítulo
// normal de la franja horaria.
//
// Frases largas (14 dic 2026, Jonathan): el clima salió de la píldora
// y va a la derecha del buscador, así que la píldora queda solo para la
// frase y esta puede ser más larga y con más identidad («¿Torta ahogada
// con birote salado?» en vez de «Birria tapatía hoy»). Todas las frases
// de ciudad, las genéricas con {city} ya interpolado y las de clima
// miden máximo 34 caracteres en ES e inglés — los 24 de antes más el
// espacio que ocupaba «· ☀️ 24°» — para seguir en una sola línea
// (nowrap con ellipsis de seguridad en HomeHero). Las de clima NO
// nombran la condición («Lluvia:», «Frío:»): el clima ya se lee junto
// al buscador y la frase es el plan, no el parte meteorológico. Si se
// agrega o cambia una frase, que quepa: los tests
// frases_pildora_por_ciudad y pildora_una_linea_ruleta_sin_sombra lo
// verifican.
import { resolveCityLocalParts, weatherPlanKind } from './delDia.js';
export const HERO_SUBTITLE_SLOTS = ['madrugada', 'manana', 'mediodia', 'tarde', 'noche'];
export const HERO_SUBTITLE_MAX_LENGTH = 34;

// Cada entrada es { key, es }: la clave i18n y el texto en español como
// respaldo para t(key, fallback). Las traducciones en inglés viven en
// src/lib/i18n-en.js con la misma clave.
export const HERO_SUBTITLE_POOLS = {
  madrugada: {
    weekend: [
      { key: 'home_hero_msg_41', es: '¿Todavía sin sueño?' },
      { key: 'home_hero_msg_42', es: 'Vida nocturna hoy' },
      { key: 'home_hero_msg_43', es: 'Alarga la noche' },
      { key: 'home_hero_msg_44', es: 'Música y fiesta hoy' },
      { key: 'home_hero_msg_45', es: 'Noche inolvidable' },
      { key: 'home_hero_msg_51', es: 'La noche sigue' },
      { key: 'home_hero_msg_52', es: '¿Sin sueño? Hay plan' },
    ],
    weekday: [
      { key: 'home_hero_msg_46', es: 'Lugares nocturnos' },
      { key: 'home_hero_msg_47', es: '¿Antojo de medianoche?' },
      { key: 'home_hero_msg_48', es: 'La ciudad no duerme' },
      { key: 'home_hero_msg_49', es: 'Abierto hasta tarde' },
      { key: 'home_hero_msg_50', es: 'Cierra bien la noche' },
      { key: 'home_hero_msg_53', es: 'Plan para cerrar el día' },
      { key: 'home_hero_msg_54', es: 'Bares hasta tarde' },
    ],
  },
  manana: {
    weekend: [
      { key: 'home_hero_msg_01', es: 'Desayuno especial hoy' },
      { key: 'home_hero_msg_02', es: 'Brunch para empezar' },
      { key: 'home_hero_msg_03', es: 'Mañana de café' },
      { key: 'home_hero_msg_04', es: '¿Salimos a explorar?' },
      { key: 'home_hero_msg_05', es: 'Eventos del fin' },
      { key: 'home_hero_msg_55', es: 'Vive el fin de semana' },
      { key: 'home_hero_msg_56', es: '¿A dónde salimos hoy?' },
    ],
    weekday: [
      { key: 'home_hero_msg_06', es: 'Café para empezar' },
      { key: 'home_hero_msg_07', es: 'Desayuno con energía' },
      { key: 'home_hero_msg_08', es: '¿Qué desayunamos hoy?' },
      { key: 'home_hero_msg_09', es: 'Planea tu día' },
      { key: 'home_hero_msg_10', es: 'Lugares cerca de ti' },
      { key: 'home_hero_msg_57', es: 'Buen día, buen plan' },
      { key: 'home_hero_msg_58', es: 'Tu nuevo favorito' },
    ],
  },
  mediodia: {
    weekend: [
      { key: 'home_hero_msg_11', es: 'Antojo de fin de semana' },
      { key: 'home_hero_msg_12', es: '¿Dónde comemos hoy?' },
      { key: 'home_hero_msg_13', es: 'Plan para la tarde' },
      { key: 'home_hero_msg_14', es: 'Museos y parques' },
      { key: 'home_hero_msg_15', es: 'Mucho por hacer hoy' },
      { key: 'home_hero_msg_59', es: 'Plan en familia hoy' },
      { key: 'home_hero_msg_60', es: 'Mediodía con de todo' },
    ],
    weekday: [
      { key: 'home_hero_msg_16', es: 'Hora de comer bien' },
      { key: 'home_hero_msg_17', es: 'Pausa para comer' },
      { key: 'home_hero_msg_18', es: 'Tu comida merece más' },
      { key: 'home_hero_msg_19', es: 'Al salir de trabajar' },
      { key: 'home_hero_msg_20', es: 'Explora la zona' },
      { key: 'home_hero_msg_61', es: 'Comida en buen lugar' },
      { key: 'home_hero_msg_62', es: 'Sal de la rutina' },
    ],
  },
  tarde: {
    weekend: [
      { key: 'home_hero_msg_21', es: 'Tarde de postre' },
      { key: 'home_hero_msg_22', es: 'Tarde para explorar' },
      { key: 'home_hero_msg_23', es: 'Música en vivo hoy' },
      { key: 'home_hero_msg_24', es: '¿Paseo o café?' },
      { key: 'home_hero_msg_25', es: 'Experiencias locales' },
      { key: 'home_hero_msg_63', es: 'Tarde libre, sal' },
      { key: 'home_hero_msg_64', es: 'Café y paseo hoy' },
    ],
    weekday: [
      { key: 'home_hero_msg_26', es: "Postre y café para la tarde" },
      { key: 'home_hero_msg_27', es: 'Pausa con café' },
      { key: 'home_hero_msg_28', es: 'Un gustito hoy' },
      { key: 'home_hero_msg_29', es: 'Descubre algo nuevo' },
      { key: 'home_hero_msg_30', es: '¿Plan al salir?' },
      { key: 'home_hero_msg_65', es: '¿Un café esta tarde?' },
    ],
  },
  noche: {
    weekend: [
      { key: 'home_hero_msg_31', es: 'Cena o tragos hoy' },
      { key: 'home_hero_msg_32', es: 'Cena y a relajarse' },
      { key: 'home_hero_msg_33', es: 'Teatro o comedia hoy' },
      { key: 'home_hero_msg_34', es: 'Prueba algo distinto' },
      { key: 'home_hero_msg_35', es: 'Buen ambiente hoy' },
      { key: 'home_hero_msg_67', es: 'Empieza la noche' },
      { key: 'home_hero_msg_68', es: 'Cena y buen ambiente' },
    ],
    weekday: [
      { key: 'home_hero_msg_36', es: '¿Antojo de cenar?' },
      { key: 'home_hero_msg_37', es: 'Cena espectacular hoy' },
      { key: 'home_hero_msg_38', es: 'Planes para esta noche' },
      { key: 'home_hero_msg_39', es: 'Sal a explorar hoy' },
      { key: 'home_hero_msg_40', es: 'Bar o terraza hoy' },
      { key: 'home_hero_msg_69', es: 'La ciudad te espera' },
      { key: 'home_hero_msg_70', es: 'Cena tranquila hoy' },
      // En el pool de noche desde el 8 dic 2026 (reporte de Jonathan):
      // en tarde salía desde las 14:00 y a las 17:49 ya hablaba de que
      // "caiga la noche", muy temprano. Solo aparece desde las 19:00.
      { key: 'home_hero_msg_66', es: "Un rincón nuevo esta noche" },
    ],
  },
};

// Franja horaria del subtítulo según la hora (0–23). La mañana empieza
// a las 6:00, como el saludo "¡Buen {día}!": de 0:00 a 5:59 y de 22:00
// a 23:59 es madrugada/noche. La noche arranca a las 19:00 (8 dic 2026,
// reporte de Jonathan: a las 17:49 el subtítulo ya hablaba de la noche).
export function heroSubtitleSlot(hour) {
  const h = ((hour % 24) + 24) % 24;
  if (h < 6 || h >= 22) return 'madrugada';
  if (h < 11) return 'manana';
  if (h < 14) return 'mediodia';
  if (h < 19) return 'tarde';
  return 'noche';
}

// Pools del subtítulo según el clima: varios mensajes por condición para
// que se vea que cambia (petición de Jonathan, 8 dic 2026). Rotan con el
// mismo mecanismo que el pool por franja (día del año local % nº de
// frases). Claves home_hero_msg_71 a 85; textos en español aquí y en
// inglés en src/lib/i18n-en.js con la misma clave. Sin ciudades
// hardcodeadas: la recomendación vale para cualquier ciudad.
export const WEATHER_SUBTITLE_POOLS = {
  rain: [
    { key: 'home_hero_msg_71', es: "Plan bajo techo con café caliente" },
    { key: 'home_hero_msg_72', es: "Museo, café y comida rica adentro" },
    { key: 'home_hero_msg_73', es: "Restaurante acogedor y café" },
    { key: 'home_hero_msg_74', es: "Cine, museo o café sin mojarse" },
    { key: 'home_hero_msg_75', es: "Comida casera en un lugar cálido" },
  ],
  cold: [
    { key: 'home_hero_msg_76', es: "Café caliente con pan dulce" },
    { key: 'home_hero_msg_77', es: "Caldo humeante y tortillas" },
    { key: 'home_hero_msg_78', es: "Comida reconfortante adentro" },
    { key: 'home_hero_msg_79', es: "Chocolate caliente en compañía" },
    { key: 'home_hero_msg_80', es: "Sopa casera en un rincón cálido" },
  ],
  heat: [
    { key: 'home_hero_msg_81', es: "Helado artesanal y sombra fresca" },
    { key: 'home_hero_msg_82', es: "Agua fresca bien helada y paseo" },
    { key: 'home_hero_msg_83', es: "Terraza con sombra y bebida fría" },
    { key: 'home_hero_msg_84', es: "Ceviche frío o ensalada fresca" },
    { key: 'home_hero_msg_85', es: "Sombra, brisa y algo bien frío" },
  ],
};


// Frases por ciudad (14 dic 2026, Jonathan con capturas de Vallarta y
// Madrid: «Algo dulce hoy» / «Algo caliente hoy» no le gustaron; quiere
// identidad local real, nada intercambiable entre ciudades ni el patrón
// genérico «Algo X hoy»). Cada ciudad principal tiene pool propio por
// franja horaria (3 frases) y por clima (lluvia/frío/calor, 2 frases):
// comida, lugares y ambiente de esa ciudad, sin inventar datos (nada de
// precios, horarios ni eventos). Al salir el clima de la píldora (14 dic
// 2026, va junto al buscador) las frases se alargaron a máximo 34
// caracteres ES e inglés y se reescribieron con más detalle local; las
// de clima proponen el plan sin nombrar la condición. Las ciudades sin
// pool propio usan GENERIC_CITY_SUBTITLE_POOLS con el nombre interpolado
// ({city}) solo donde el resultado sigue ≤34.
export const CITY_SUBTITLE_POOLS = {
  'guadalajara': {
    madrugada: [{ key: 'home_hero_gdl_madrugada_1', es: "Mariachi sonando en el centro" }, { key: 'home_hero_gdl_madrugada_2', es: "Birria calientita de madrugada" }, { key: 'home_hero_gdl_madrugada_3', es: "Cantina tapatía con buen ambiente" }],
    manana: [{ key: 'home_hero_gdl_manana_1', es: "Birria y café para despertar" }, { key: 'home_hero_gdl_manana_2', es: "Lonche bañado en Santa Tere" }, { key: 'home_hero_gdl_manana_3', es: "Mercado San Juan de Dios y café" }],
    mediodia: [{ key: 'home_hero_gdl_mediodia_1', es: "¿Torta ahogada con birote salado?" }, { key: 'home_hero_gdl_mediodia_2', es: "Carne en su jugo, bien tapatía" }, { key: 'home_hero_gdl_mediodia_3', es: "Pozole tapatío en el centro" }],
    tarde: [{ key: 'home_hero_gdl_tarde_1', es: "Tejuino bien frío en Chapultepec" }, { key: 'home_hero_gdl_tarde_2', es: "Paseo entre cafés de la Americana" }, { key: 'home_hero_gdl_tarde_3', es: "Jericalla doradita de postre" }],
    noche: [{ key: 'home_hero_gdl_noche_1', es: "Mariachi, tequila y buena cena" }, { key: 'home_hero_gdl_noche_2', es: "Cena tapatía y paseo nocturno" }, { key: 'home_hero_gdl_noche_3', es: "Cantinas del centro con mariachi" }],
    rain: [{ key: 'home_hero_gdl_rain_1', es: "Birria caliente bajo techo tapatío" }, { key: 'home_hero_gdl_rain_2', es: "Café y museo en pleno centro" }],
    cold: [{ key: 'home_hero_gdl_cold_1', es: "Café de olla con pan dulce tapatío" }, { key: 'home_hero_gdl_cold_2', es: "Birria humeante y tortillas" }],
    heat: [{ key: 'home_hero_gdl_heat_1', es: "Tejuino helado y sombra de árboles" }, { key: 'home_hero_gdl_heat_2', es: "Nieve de garrafa en el centro" }],
  },
  'zapopan': {
    madrugada: [{ key: 'home_hero_zap_madrugada_1', es: "Noche zapopana junto a la Basílica" }, { key: 'home_hero_zap_madrugada_2', es: "Tacos al pastor hasta muy tarde" }, { key: 'home_hero_zap_madrugada_3', es: "Luces de los Arcos en la noche" }],
    manana: [{ key: 'home_hero_zap_manana_1', es: "Café con vista a la Basílica" }, { key: 'home_hero_zap_manana_2', es: "Desayuno zapopano en el mercado" }, { key: 'home_hero_zap_manana_3', es: "Andador 20 de Noviembre y café" }],
    mediodia: [{ key: 'home_hero_zap_mediodia_1', es: "Birria de Tesistán para comer" }, { key: 'home_hero_zap_mediodia_2', es: "Comida casera junto a los Arcos" }, { key: 'home_hero_zap_mediodia_3', es: "Mercado del Mar: mariscos frescos" }],
    tarde: [{ key: 'home_hero_zap_tarde_1', es: "Paseo tranquilo por la Basílica" }, { key: 'home_hero_zap_tarde_2', es: "Artesanías y café en el Andador" }, { key: 'home_hero_zap_tarde_3', es: "Parque Metropolitano al atardecer" }],
    noche: [{ key: 'home_hero_zap_noche_1', es: "Cena zapopana en pleno centro" }, { key: 'home_hero_zap_noche_2', es: "Basílica iluminada y buena cena" }, { key: 'home_hero_zap_noche_3', es: "Tacos zapopanos para cerrar el día" }],
    rain: [{ key: 'home_hero_zap_rain_1', es: "Café bajo techo junto a los Arcos" }, { key: 'home_hero_zap_rain_2', es: "Museo de Arte de Zapopan y café" }],
    cold: [{ key: 'home_hero_zap_cold_1', es: "Café zapopano bien calientito" }, { key: 'home_hero_zap_cold_2', es: "Caldo casero en pleno Zapopan" }],
    heat: [{ key: 'home_hero_zap_heat_1', es: "Nieve artesanal en el Andador" }, { key: 'home_hero_zap_heat_2', es: "Sombra fresca en Los Colomos" }],
  },
  'tepic': {
    madrugada: [{ key: 'home_hero_tep_madrugada_1', es: "Tacos de asada de madrugada" }, { key: 'home_hero_tep_madrugada_2', es: "Noche tepicense con buena música" }, { key: 'home_hero_tep_madrugada_3', es: "Antojo nocturno en el centro" }],
    manana: [{ key: 'home_hero_tep_manana_1', es: "Café de Nayarit recién hecho" }, { key: 'home_hero_tep_manana_2', es: "Desayuno tepicense junto al cerro" }, { key: 'home_hero_tep_manana_3', es: "Cerro de la Cruz al amanecer" }],
    mediodia: [{ key: 'home_hero_tep_mediodia_1', es: "Mariscos frescos estilo Nayarit" }, { key: 'home_hero_tep_mediodia_2', es: "Pescado zarandeado con tortillas" }, { key: 'home_hero_tep_mediodia_3', es: "Tostadas de ceviche tepicense" }],
    tarde: [{ key: 'home_hero_tep_tarde_1', es: "Sombra y paseo en la Alameda" }, { key: 'home_hero_tep_tarde_2', es: "Café nayarita y pan de plátano" }, { key: 'home_hero_tep_tarde_3', es: "Mirador del Cerro de la Cruz" }],
    noche: [{ key: 'home_hero_tep_noche_1', es: "Cena frente a la Plaza Principal" }, { key: 'home_hero_tep_noche_2', es: "Mariscos y música en el centro" }, { key: 'home_hero_tep_noche_3', es: "Centro histórico de Tepic de noche" }],
    rain: [{ key: 'home_hero_tep_rain_1', es: "Café nayarita y museo bajo techo" }, { key: 'home_hero_tep_rain_2', es: "Mariscos calientes en el mercado" }],
    cold: [{ key: 'home_hero_tep_cold_1', es: "Café de olla estilo Nayarit" }, { key: 'home_hero_tep_cold_2', es: "Caldo de camarón bien caliente" }],
    heat: [{ key: 'home_hero_tep_heat_1', es: "Agua fresca y sombra en la Alameda" }, { key: 'home_hero_tep_heat_2', es: "Ceviche bien frío y tostadas" }],
  },
  'puerto-vallarta': {
    madrugada: [{ key: 'home_hero_vallarta_madrugada_1', es: "Malecón tranquilo frente al mar" }, { key: 'home_hero_vallarta_madrugada_2', es: "Brisa nocturna en Zona Romántica" }, { key: 'home_hero_vallarta_madrugada_3', es: "Tacos al pastor junto a la playa" }],
    manana: [{ key: 'home_hero_vallarta_manana_1', es: "Café frente a la Bahía de Banderas" }, { key: 'home_hero_vallarta_manana_2', es: "Caminata por el Malecón temprano" }, { key: 'home_hero_vallarta_manana_3', es: "Desayuno junto al río Cuale" }],
    mediodia: [{ key: 'home_hero_vallarta_mediodia_1', es: "Mariscos frescos frente al Malecón" }, { key: 'home_hero_vallarta_mediodia_2', es: "Pescado embarazado a la vara" }, { key: 'home_hero_vallarta_mediodia_3', es: "Ceviche de pescado frente al mar" }],
    tarde: [{ key: 'home_hero_vallarta_tarde_1', es: "Atardecer dorado sobre la bahía" }, { key: 'home_hero_vallarta_tarde_2', es: "Esculturas y paseo por el Malecón" }, { key: 'home_hero_vallarta_tarde_3', es: "Café y galerías en Zona Romántica" }],
    noche: [{ key: 'home_hero_vallarta_noche_1', es: "Cena con vista al muelle iluminado" }, { key: 'home_hero_vallarta_noche_2', es: "Malecón con música y brisa marina" }, { key: 'home_hero_vallarta_noche_3', es: "Cena de mariscos junto a la playa" }],
    rain: [{ key: 'home_hero_vallarta_rain_1', es: "Mariscos bajo techo frente al mar" }, { key: 'home_hero_vallarta_rain_2', es: "Museo y café cerca del Malecón" }],
    cold: [{ key: 'home_hero_vallarta_cold_1', es: "Café caliente con brisa del mar" }, { key: 'home_hero_vallarta_cold_2', es: "Caldo de mariscos junto al mar" }],
    heat: [{ key: 'home_hero_vallarta_heat_1', es: "Ceviche frío y sombra de palapa" }, { key: 'home_hero_vallarta_heat_2', es: "Agua de coco frente a la playa" }],
  },
  'ciudad-de-mexico': {
    madrugada: [{ key: 'home_hero_cdmx_madrugada_1', es: "Tacos al pastor de madrugada" }, { key: 'home_hero_cdmx_madrugada_2', es: "Garibaldi con mariachi y mezcal" }, { key: 'home_hero_cdmx_madrugada_3', es: "Cantina chilanga con buen ambiente" }],
    manana: [{ key: 'home_hero_cdmx_manana_1', es: "Tamales y atole en la esquina" }, { key: 'home_hero_cdmx_manana_2', es: "Café y pan dulce en la Roma" }, { key: 'home_hero_cdmx_manana_3', es: "Chilaquiles verdes en Coyoacán" }],
    mediodia: [{ key: 'home_hero_cdmx_mediodia_1', es: "¿Tacos, torta o comida corrida?" }, { key: 'home_hero_cdmx_mediodia_2', es: "Mercado de San Juan para comer" }, { key: 'home_hero_cdmx_mediodia_3', es: "Museo de Antropología y comida" }],
    tarde: [{ key: 'home_hero_cdmx_tarde_1', es: "Paseo entre librerías de Coyoacán" }, { key: 'home_hero_cdmx_tarde_2', es: "Café bajo los árboles de Condesa" }, { key: 'home_hero_cdmx_tarde_3', es: "Lago y museos en Chapultepec" }],
    noche: [{ key: 'home_hero_cdmx_noche_1', es: "Mezcal, tacos y buena compañía" }, { key: 'home_hero_cdmx_noche_2', es: "Cena en la Roma y paseo nocturno" }, { key: 'home_hero_cdmx_noche_3', es: "Bellas Artes y cena en el Centro" }],
    rain: [{ key: 'home_hero_cdmx_rain_1', es: "Museo y café en pleno Centro" }, { key: 'home_hero_cdmx_rain_2', es: "Caldo caliente en un mercado" }],
    cold: [{ key: 'home_hero_cdmx_cold_1', es: "Atole caliente y tamal oaxaqueño" }, { key: 'home_hero_cdmx_cold_2', es: "Caldo de gallina en el centro" }],
    heat: [{ key: 'home_hero_cdmx_heat_1', es: "Agua de jamaica en la Alameda" }, { key: 'home_hero_cdmx_heat_2', es: "Helado artesanal en Coyoacán" }],
  },
  'monterrey': {
    madrugada: [{ key: 'home_hero_mty_madrugada_1', es: "Tacos de trompo de madrugada" }, { key: 'home_hero_mty_madrugada_2', es: "Noche regia en Barrio Antiguo" }, { key: 'home_hero_mty_madrugada_3', es: "Antojo regio con salsa y limón" }],
    manana: [{ key: 'home_hero_mty_manana_1', es: "Machacado con huevo y tortillas" }, { key: 'home_hero_mty_manana_2', es: "Café regio con vista a la Silla" }, { key: 'home_hero_mty_manana_3', es: "Cerro de la Silla al amanecer" }],
    mediodia: [{ key: 'home_hero_mty_mediodia_1', es: "Carne asada regia con guacamole" }, { key: 'home_hero_mty_mediodia_2', es: "Cabrito al pastor estilo Monterrey" }, { key: 'home_hero_mty_mediodia_3', es: "Comida regia en el Mercado Juárez" }],
    tarde: [{ key: 'home_hero_mty_tarde_1', es: "Paseo Santa Lucía al atardecer" }, { key: 'home_hero_mty_tarde_2', es: "Fundidora: museos, lago y paseo" }, { key: 'home_hero_mty_tarde_3', es: "Café y casonas en Barrio Antiguo" }],
    noche: [{ key: 'home_hero_mty_noche_1', es: "Carne asada con amigos y música" }, { key: 'home_hero_mty_noche_2', es: "Cena regia junto a la Macroplaza" }, { key: 'home_hero_mty_noche_3', es: "Barrio Antiguo con buena música" }],
    rain: [{ key: 'home_hero_mty_rain_1', es: "MARCO y café en el centro regio" }, { key: 'home_hero_mty_rain_2', es: "Cabrito caliente bajo techo" }],
    cold: [{ key: 'home_hero_mty_cold_1', es: "Caldo regio bien calientito" }, { key: 'home_hero_mty_cold_2', es: "Café caliente frente a la Silla" }],
    heat: [{ key: 'home_hero_mty_heat_1', es: "Nieve de garrafa en la Macroplaza" }, { key: 'home_hero_mty_heat_2', es: "Sombra junto al lago de Fundidora" }],
  },
  'madrid': {
    madrugada: [{ key: 'home_hero_mad_madrugada_1', es: "Malasaña despierta hasta tarde" }, { key: 'home_hero_mad_madrugada_2', es: "De barrio en barrio por Madrid" }, { key: 'home_hero_mad_madrugada_3', es: "Churros con chocolate de madrugada" }],
    manana: [{ key: 'home_hero_mad_manana_1', es: "Churros con chocolate en el barrio" }, { key: 'home_hero_mad_manana_2', es: "Tostada y café en Malasaña" }, { key: 'home_hero_mad_manana_3', es: "Desayuno madrileño sin prisa" }],
    mediodia: [{ key: 'home_hero_mad_mediodia_1', es: "Tapas, caña y vermut de grifo" }, { key: 'home_hero_mad_mediodia_2', es: "Cocido madrileño de cuchara" }, { key: 'home_hero_mad_mediodia_3', es: "Mercado de San Miguel para picar" }],
    tarde: [{ key: 'home_hero_mad_tarde_1', es: "Terraza soleada en La Latina" }, { key: 'home_hero_mad_tarde_2', es: "Paseo entre árboles del Retiro" }, { key: 'home_hero_mad_tarde_3', es: "Vermut y aceitunas en Lavapiés" }],
    noche: [{ key: 'home_hero_mad_noche_1', es: "Tapas de barrio y sobremesa" }, { key: 'home_hero_mad_noche_2', es: "Cena y paseo por la Gran Vía" }, { key: 'home_hero_mad_noche_3', es: "Chueca de noche, copas y amigos" }],
    rain: [{ key: 'home_hero_mad_rain_1', es: "Tapas bajo techo en el barrio" }, { key: 'home_hero_mad_rain_2', es: "Prado, café y vermut después" }],
    cold: [{ key: 'home_hero_mad_cold_1', es: "Cocido madrileño bien caliente" }, { key: 'home_hero_mad_cold_2', es: "Chocolate caliente con churros" }],
    heat: [{ key: 'home_hero_mad_heat_1', es: "Terraza con sombra en La Latina" }, { key: 'home_hero_mad_heat_2', es: "Tinto de verano bien fresquito" }],
  },
  'tlaquepaque': {
    madrugada: [{ key: 'home_hero_tlaq_madrugada_1', es: "Mariachi sonando en El Parián" }, { key: 'home_hero_tlaq_madrugada_2', es: "Noche tlaquepaquense con música" }, { key: 'home_hero_tlaq_madrugada_3', es: "Antojo nocturno en el andador" }],
    manana: [{ key: 'home_hero_tlaq_manana_1', es: "Café en el andador Independencia" }, { key: 'home_hero_tlaq_manana_2', es: "Desayuno tranquilo en El Parián" }, { key: 'home_hero_tlaq_manana_3', es: "Artesanías y café en galerías" }],
    mediodia: [{ key: 'home_hero_tlaq_mediodia_1', es: "Birria tapatía en Tlaquepaque" }, { key: 'home_hero_tlaq_mediodia_2', es: "Comida y mariachi en El Parián" }, { key: 'home_hero_tlaq_mediodia_3', es: "Antojitos en el Jardín Hidalgo" }],
    tarde: [{ key: 'home_hero_tlaq_tarde_1', es: "Paseo entre galerías y barro" }, { key: 'home_hero_tlaq_tarde_2', es: "Vidrio soplado y café de tarde" }, { key: 'home_hero_tlaq_tarde_3', es: "Andador Independencia al atardecer" }],
    noche: [{ key: 'home_hero_tlaq_noche_1', es: "Mariachi y cazuela de tequila" }, { key: 'home_hero_tlaq_noche_2', es: "El Parián iluminado de noche" }, { key: 'home_hero_tlaq_noche_3', es: "Tequila y música en San Pedro" }],
    rain: [{ key: 'home_hero_tlaq_rain_1', es: "Galerías de barro bajo techo" }, { key: 'home_hero_tlaq_rain_2', es: "Birria caliente junto a El Parián" }],
    cold: [{ key: 'home_hero_tlaq_cold_1', es: "Café de olla y pan dulce local" }, { key: 'home_hero_tlaq_cold_2', es: "Birria humeante en el centro" }],
    heat: [{ key: 'home_hero_tlaq_heat_1', es: "Nieve de garrafa en el Jardín" }, { key: 'home_hero_tlaq_heat_2', es: "Sombra fresca en el andador" }],
  },
  'barcelona': {
    madrugada: [{ key: 'home_hero_bcn_madrugada_1', es: "El Born despierto hasta tarde" }, { key: 'home_hero_bcn_madrugada_2', es: "Barcelona nocturna junto al mar" }, { key: 'home_hero_bcn_madrugada_3', es: "Vermut hasta tarde en Gràcia" }],
    manana: [{ key: 'home_hero_bcn_manana_1', es: "Café en una plaza del Gòtic" }, { key: 'home_hero_bcn_manana_2', es: "Pa amb tomàquet recién hecho" }, { key: 'home_hero_bcn_manana_3', es: "Puestos y café en la Boqueria" }],
    mediodia: [{ key: 'home_hero_bcn_mediodia_1', es: "Tapas marineras en la Barceloneta" }, { key: 'home_hero_bcn_mediodia_2', es: "Paella con vista al Mediterráneo" }, { key: 'home_hero_bcn_mediodia_3', es: "Mercado de la Boqueria para picar" }],
    tarde: [{ key: 'home_hero_bcn_tarde_1', es: "Paseo entre callejones del Gòtic" }, { key: 'home_hero_bcn_tarde_2', es: "Sagrada Família al atardecer" }, { key: 'home_hero_bcn_tarde_3', es: "Vermut en una plaza de Gràcia" }],
    noche: [{ key: 'home_hero_bcn_noche_1', es: "Tapas, cava y paseo por el Born" }, { key: 'home_hero_bcn_noche_2', es: "Cena y sobremesa en Gràcia" }, { key: 'home_hero_bcn_noche_3', es: "Copas en el Raval con amigos" }],
    rain: [{ key: 'home_hero_bcn_rain_1', es: "Museo Picasso y café en el Born" }, { key: 'home_hero_bcn_rain_2', es: "Tapas bajo techo en el Gòtic" }],
    cold: [{ key: 'home_hero_bcn_cold_1', es: "Chocolate caliente en el Gòtic" }, { key: 'home_hero_bcn_cold_2', es: "Escudella catalana bien caliente" }],
    heat: [{ key: 'home_hero_bcn_heat_1', es: "Sombra de chiringuito en la playa" }, { key: 'home_hero_bcn_heat_2', es: "Horchata helada junto al mar" }],
  },
};

// Pool genérico con el nombre de la ciudad interpolado, para las
// ciudades sin pool propio. `en` va en la entrada solo para medir el
// largo ya interpolado en ambos idiomas antes de elegir (la traducción
// vive en i18n-en.js con la misma clave, como todas).
export const GENERIC_CITY_SUBTITLE_POOLS = {
  madrugada: [{ key: 'home_hero_gen_madrugada_1', es: "La noche se vive en {city}", en: "The night lives in {city}" }, { key: 'home_hero_gen_madrugada_2', es: "Luces y buen ambiente en {city}", en: "{city} lights and good vibes" }, { key: 'home_hero_gen_madrugada_3', es: "Salir de noche en {city}", en: "Going out at night in {city}" }],
  manana: [{ key: 'home_hero_gen_manana_1', es: "Café y calles bonitas de {city}", en: "Coffee and pretty {city} streets" }, { key: 'home_hero_gen_manana_2', es: "Mañana tranquila en {city}", en: "A quiet morning in {city}" }, { key: 'home_hero_gen_manana_3', es: "Desayuno con calma en {city}", en: "Slow breakfast in {city}" }],
  mediodia: [{ key: 'home_hero_gen_mediodia_1', es: "Sabores que saben a {city}", en: "Flavors that taste of {city}" }, { key: 'home_hero_gen_mediodia_2', es: "Comer rico en el centro de {city}", en: "Good lunch in downtown {city}" }, { key: 'home_hero_gen_mediodia_3', es: "Mercados y antojos de {city}", en: "{city} markets and cravings" }],
  tarde: [{ key: 'home_hero_gen_tarde_1', es: "Paseo sin prisa por {city}", en: "A slow stroll through {city}" }, { key: 'home_hero_gen_tarde_2', es: "Rincones con encanto de {city}", en: "Charming corners of {city}" }, { key: 'home_hero_gen_tarde_3', es: "Tarde de café en {city}", en: "Coffee afternoon in {city}" }],
  noche: [{ key: 'home_hero_gen_noche_1', es: "Cena y paseo nocturno en {city}", en: "Dinner, night stroll in {city}" }, { key: 'home_hero_gen_noche_2', es: "Salir de noche por {city}", en: "A night out around {city}" }, { key: 'home_hero_gen_noche_3', es: "Barrios con vida de {city}", en: "Lively neighborhoods of {city}" }],
  rain: [{ key: 'home_hero_gen_rain_1', es: "Planes bajo techo en {city}", en: "Indoor plans in {city}" }, { key: 'home_hero_gen_rain_2', es: "Café y museo en {city}", en: "Coffee and a museum in {city}" }],
  cold: [{ key: 'home_hero_gen_cold_1', es: "Café caliente en {city}", en: "Hot coffee in {city}" }, { key: 'home_hero_gen_cold_2', es: "Comida calientita en {city}", en: "Warm comfort food in {city}" }],
  heat: [{ key: 'home_hero_gen_heat_1', es: "Sombra y algo fresco en {city}", en: "Shade and something cool in {city}" }, { key: 'home_hero_gen_heat_2', es: "Helado y paseo en {city}", en: "Ice cream stroll in {city}" }],
};

// Día del año (1–366), hora local. Estable dentro del día.
export function dayOfYear(date) {
  const start = new Date(date.getFullYear(), 0, 0);
  return Math.floor((date - start) / 86400000);
}

// Elige una frase de la lista según el día: misma fecha = misma frase.
export function pickStableForDay(list, date) {
  if (!list || !list.length) return null;
  return list[dayOfYear(date) % list.length];
}

// Igual que pickStableForDay, pero con el día del año ya calculado en la
// zona horaria de la ciudad (la rotación del clima y de la franja usan el
// día local de la ciudad, no el del dispositivo).
export function pickByDayOfYear(list, dayOfYearValue) {
  if (!list || !list.length) return null;
  const d = Number(dayOfYearValue);
  if (!Number.isFinite(d)) return list[0];
  return list[((d % list.length) + list.length) % list.length];
}

// Saludo grande del héroe («¡Buen martes!», «¡Excelente martes!»,
// «¡Linda noche!»): misma lógica que tenía HomeHero, pero con la hora y
// el día locales de la ciudad. `t` es la función de traducción
// t(clave, respaldo).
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

// Semilla estable por ciudad+franja: cada ciudad rota desfasada de las
// demás (no todas caen en la frase nº 1 el mismo día) y cada franja
// también, sin aleatorio: misma ciudad, franja y día = misma frase en
// cada render y en cada visita del día.
function seedOffset(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return hash;
}

export function pickRotated(list, dayOfYearValue, seedText) {
  if (!list || !list.length) return null;
  const d = Number(dayOfYearValue);
  const base = Number.isFinite(d) ? d : 0;
  return list[(((base + seedOffset(seedText || '')) % list.length) + list.length) % list.length];
}

// Frases genéricas que, ya con el nombre interpolado, siguen cabiendo
// en la píldora (≤34 en ES y en inglés, HERO_SUBTITLE_MAX_LENGTH). Con
// un nombre muy largo puede no quedar ninguna: entonces manda el pool
// genérico de siempre.
function genericEntriesFor(pool, cityName) {
  if (!pool || !cityName) return [];
  return pool.filter((entry) =>
    entry.es.replace('{city}', cityName).length <= HERO_SUBTITLE_MAX_LENGTH &&
    (entry.en || entry.es).replace('{city}', cityName).length <= HERO_SUBTITLE_MAX_LENGTH);
}

function renderEntry(t, entry, cityName) {
  const text = t(entry.key, entry.es);
  return cityName ? text.replace('{city}', cityName) : text;
}

// Subtítulo del héroe para una fecha/hora. `t` es la función de
// traducción t(clave, respaldo). Fin de semana: viernes, sábado y domingo.
// `opts`: { timezone, utcOffsetSeconds } para la hora local de la ciudad,
// { weather: { code, temp } } para la recomendación según el clima y
// { citySlug, cityName } para las frases con identidad de la ciudad
// (14 dic 2026): pool propio de la ciudad por franja y por clima; sin
// pool propio, el genérico con el nombre interpolado donde quepa; sin
// ciudad, los pools genéricos de siempre. Sin clima o con clima neutro,
// el subtítulo es el normal de la franja. Rotación por día local de la
// ciudad con desfase por ciudad+franja (y +1 en fin de semana), estable
// dentro del día: cambia al cambiar de franja, de clima o de día, nunca
// al re-renderizar.
export function getHeroSubtitle(t, date = new Date(), { timezone, utcOffsetSeconds, weather, citySlug, cityName } = {}) {
  const parts = resolveCityLocalParts({ timezone, utcOffsetSeconds }, date);
  const isWeekend = parts.weekday === 0 || parts.weekday === 5 || parts.weekday === 6;
  const slug = normalizeCitySlug(citySlug);
  const cityPool = CITY_SUBTITLE_POOLS[slug] || null;
  const name = String(cityName || '').split(',')[0].trim();
  const seedDay = parts.dayOfYear + (isWeekend ? 1 : 0);
  if (weather) {
    const kind = weatherPlanKind(weather.code, weather.temp);
    if (kind === 'rain' || kind === 'cold' || kind === 'heat') {
      if (cityPool?.[kind]?.length) {
        return renderEntry(t, pickRotated(cityPool[kind], seedDay, `${slug}:${kind}`), name);
      }
      const generic = genericEntriesFor(GENERIC_CITY_SUBTITLE_POOLS[kind], name);
      if (generic.length) {
        return renderEntry(t, pickRotated(generic, seedDay, `${slug || name}:${kind}`), name);
      }
      const entry = pickByDayOfYear(WEATHER_SUBTITLE_POOLS[kind], parts.dayOfYear);
      if (entry) return t(entry.key, entry.es);
    }
  }
  const slot = heroSubtitleSlot(parts.hour);
  if (cityPool?.[slot]?.length) {
    return renderEntry(t, pickRotated(cityPool[slot], seedDay, `${slug}:${slot}`), name);
  }
  const generic = genericEntriesFor(GENERIC_CITY_SUBTITLE_POOLS[slot], name);
  if (generic.length) {
    return renderEntry(t, pickRotated(generic, seedDay, `${slug || name}:${slot}`), name);
  }
  const pool = HERO_SUBTITLE_POOLS[slot][isWeekend ? 'weekend' : 'weekday'];
  const entry = pickByDayOfYear(pool, parts.dayOfYear);
  return t(entry.key, entry.es);
}
