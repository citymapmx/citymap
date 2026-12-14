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
// Frases cortas (14 dic 2026, Jonathan): la píldora del inicio va en
// una sola línea con el clima («Hora de comer bien · ☀️ 24°»), así que
// TODAS las frases (franja y clima, ES e inglés) miden máximo 24
// caracteres. Si se agrega o cambia una frase, que siga corta: el test
// pildora_una_linea_ruleta_sin_sombra lo verifica.
import { resolveCityLocalParts, weatherPlanKind } from './delDia.js';
export const HERO_SUBTITLE_SLOTS = ['madrugada', 'manana', 'mediodia', 'tarde', 'noche'];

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
      { key: 'home_hero_msg_26', es: 'Algo dulce hoy' },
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
      { key: 'home_hero_msg_66', es: 'Algo nuevo esta noche' },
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
    { key: 'home_hero_msg_71', es: 'Lluvia: bajo techo' },
    { key: 'home_hero_msg_72', es: 'Lluvia y café caliente' },
    { key: 'home_hero_msg_73', es: 'Busca un buen techo' },
    { key: 'home_hero_msg_74', es: 'Buen plan adentro' },
    { key: 'home_hero_msg_75', es: 'Restaurante acogedor' },
  ],
  cold: [
    { key: 'home_hero_msg_76', es: 'Frío: algo caliente' },
    { key: 'home_hero_msg_77', es: 'Busca un lugar cálido' },
    { key: 'home_hero_msg_78', es: 'Café o caldo caliente' },
    { key: 'home_hero_msg_79', es: 'Algo caliente hoy' },
    { key: 'home_hero_msg_80', es: 'Frío: mejor adentro' },
  ],
  heat: [
    { key: 'home_hero_msg_81', es: 'Calor: algo bien frío' },
    { key: 'home_hero_msg_82', es: 'Helado para el calor' },
    { key: 'home_hero_msg_83', es: 'Sombra y algo fresco' },
    { key: 'home_hero_msg_84', es: 'Algo bien frío hoy' },
    { key: 'home_hero_msg_85', es: 'Terraza y bebida fría' },
  ],
};


// Frases por ciudad (14 dic 2026, Jonathan con capturas de Vallarta y
// Madrid: «Algo dulce hoy» / «Algo caliente hoy» no le gustaron; quiere
// identidad local real, nada intercambiable entre ciudades ni el patrón
// genérico «Algo X hoy»). Cada ciudad principal tiene pool propio por
// franja horaria (3 frases) y por clima (lluvia/frío/calor, 2 frases):
// comida, lugares y ambiente de esa ciudad, sin inventar datos (nada de
// precios, horarios ni eventos). Máximo 24 caracteres ES e inglés, igual
// que el resto, para la píldora en una sola línea con el clima. Las
// ciudades sin pool propio usan GENERIC_CITY_SUBTITLE_POOLS con el
// nombre interpolado ({city}) solo donde el resultado sigue ≤24.
export const CITY_SUBTITLE_POOLS = {
  'guadalajara': {
    madrugada: [{ key: 'home_hero_gdl_madrugada_1', es: "Mariachi hasta tarde" }, { key: 'home_hero_gdl_madrugada_2', es: "Birria de madrugada" }, { key: 'home_hero_gdl_madrugada_3', es: "Cantina tapatía hoy" }],
    manana: [{ key: 'home_hero_gdl_manana_1', es: "Birria para despertar" }, { key: 'home_hero_gdl_manana_2', es: "Café en el centro" }, { key: 'home_hero_gdl_manana_3', es: "Mercado y buen café" }],
    mediodia: [{ key: 'home_hero_gdl_mediodia_1', es: "¿Torta ahogada hoy?" }, { key: 'home_hero_gdl_mediodia_2', es: "Carne en su jugo hoy" }, { key: 'home_hero_gdl_mediodia_3', es: "Birria tapatía hoy" }],
    tarde: [{ key: 'home_hero_gdl_tarde_1', es: "Tejuino bien frío" }, { key: 'home_hero_gdl_tarde_2', es: "Paseo por Chapultepec" }, { key: 'home_hero_gdl_tarde_3', es: "Jericalla de postre" }],
    noche: [{ key: 'home_hero_gdl_noche_1', es: "Mariachi y tequila" }, { key: 'home_hero_gdl_noche_2', es: "Cena tapatía hoy" }, { key: 'home_hero_gdl_noche_3', es: "Cantina y mariachi" }],
    rain: [{ key: 'home_hero_gdl_rain_1', es: "Lluvia y birria caliente" }, { key: 'home_hero_gdl_rain_2', es: "Bajo techo tapatío" }],
    cold: [{ key: 'home_hero_gdl_cold_1', es: "Frío: birria caliente" }, { key: 'home_hero_gdl_cold_2', es: "Café tapatío caliente" }],
    heat: [{ key: 'home_hero_gdl_heat_1', es: "Calor: tejuino frío" }, { key: 'home_hero_gdl_heat_2', es: "Nieve de garrafa hoy" }],
  },
  'zapopan': {
    madrugada: [{ key: 'home_hero_zap_madrugada_1', es: "Noche zapopana hoy" }, { key: 'home_hero_zap_madrugada_2', es: "Tacos hasta tarde" }, { key: 'home_hero_zap_madrugada_3', es: "Basílica de noche" }],
    manana: [{ key: 'home_hero_zap_manana_1', es: "Café junto a la Basílica" }, { key: 'home_hero_zap_manana_2', es: "Desayuno zapopano" }, { key: 'home_hero_zap_manana_3', es: "Andador y café hoy" }],
    mediodia: [{ key: 'home_hero_zap_mediodia_1', es: "Comida zapopana hoy" }, { key: 'home_hero_zap_mediodia_2', es: "Junto a los Arcos hoy" }, { key: 'home_hero_zap_mediodia_3', es: "Mercado de Zapopan" }],
    tarde: [{ key: 'home_hero_zap_tarde_1', es: "Basílica y paseo hoy" }, { key: 'home_hero_zap_tarde_2', es: "Arcos de Zapopan hoy" }, { key: 'home_hero_zap_tarde_3', es: "Café en el Andador" }],
    noche: [{ key: 'home_hero_zap_noche_1', es: "Cena zapopana hoy" }, { key: 'home_hero_zap_noche_2', es: "Luces de la Basílica" }, { key: 'home_hero_zap_noche_3', es: "Tacos zapopanos hoy" }],
    rain: [{ key: 'home_hero_zap_rain_1', es: "Lluvia junto a Arcos" }, { key: 'home_hero_zap_rain_2', es: "Techo zapopano hoy" }],
    cold: [{ key: 'home_hero_zap_cold_1', es: "Frío: café zapopano" }, { key: 'home_hero_zap_cold_2', es: "Caldo en Zapopan hoy" }],
    heat: [{ key: 'home_hero_zap_heat_1', es: "Calor: nieve zapopana" }, { key: 'home_hero_zap_heat_2', es: "Sombra en el Andador" }],
  },
  'tepic': {
    madrugada: [{ key: 'home_hero_tep_madrugada_1', es: "Tacos de madrugada" }, { key: 'home_hero_tep_madrugada_2', es: "Noche tepicense hoy" }, { key: 'home_hero_tep_madrugada_3', es: "Antojo tepicense hoy" }],
    manana: [{ key: 'home_hero_tep_manana_1', es: "Café de Nayarit hoy" }, { key: 'home_hero_tep_manana_2', es: "Desayuno tepicense" }, { key: 'home_hero_tep_manana_3', es: "Cerro y café temprano" }],
    mediodia: [{ key: 'home_hero_tep_mediodia_1', es: "Mariscos tepicenses" }, { key: 'home_hero_tep_mediodia_2', es: "Pescado zarandeado hoy" }, { key: 'home_hero_tep_mediodia_3', es: "Comida nayarita hoy" }],
    tarde: [{ key: 'home_hero_tep_tarde_1', es: "Paseo por la Alameda" }, { key: 'home_hero_tep_tarde_2', es: "Café tepicense hoy" }, { key: 'home_hero_tep_tarde_3', es: "Cerro de la Cruz hoy" }],
    noche: [{ key: 'home_hero_tep_noche_1', es: "Cena tepicense hoy" }, { key: 'home_hero_tep_noche_2', es: "Mariscos de noche hoy" }, { key: 'home_hero_tep_noche_3', es: "Centro de Tepic hoy" }],
    rain: [{ key: 'home_hero_tep_rain_1', es: "Lluvia y café nayarita" }, { key: 'home_hero_tep_rain_2', es: "Bajo techo en Tepic" }],
    cold: [{ key: 'home_hero_tep_cold_1', es: "Frío: café de Nayarit" }, { key: 'home_hero_tep_cold_2', es: "Caldo tepicense hoy" }],
    heat: [{ key: 'home_hero_tep_heat_1', es: "Calor: agua fresca hoy" }, { key: 'home_hero_tep_heat_2', es: "Sombra en la Alameda" }],
  },
  'puerto-vallarta': {
    madrugada: [{ key: 'home_hero_vallarta_madrugada_1', es: "Malecón de madrugada" }, { key: 'home_hero_vallarta_madrugada_2', es: "Noche frente al mar" }, { key: 'home_hero_vallarta_madrugada_3', es: "Tacos junto al mar" }],
    manana: [{ key: 'home_hero_vallarta_manana_1', es: "Café frente al mar" }, { key: 'home_hero_vallarta_manana_2', es: "Malecón al amanecer" }, { key: 'home_hero_vallarta_manana_3', es: "Desayuno junto al mar" }],
    mediodia: [{ key: 'home_hero_vallarta_mediodia_1', es: "Mariscos en Vallarta" }, { key: 'home_hero_vallarta_mediodia_2', es: "Pescado a la vara hoy" }, { key: 'home_hero_vallarta_mediodia_3', es: "Ceviche frente al mar" }],
    tarde: [{ key: 'home_hero_vallarta_tarde_1', es: "Atardecer en Vallarta" }, { key: 'home_hero_vallarta_tarde_2', es: "Paseo por el Malecón" }, { key: 'home_hero_vallarta_tarde_3', es: "Zona Romántica hoy" }],
    noche: [{ key: 'home_hero_vallarta_noche_1', es: "Cena frente al mar" }, { key: 'home_hero_vallarta_noche_2', es: "Malecón de noche hoy" }, { key: 'home_hero_vallarta_noche_3', es: "Mariscos y atardecer" }],
    rain: [{ key: 'home_hero_vallarta_rain_1', es: "Lluvia frente al mar" }, { key: 'home_hero_vallarta_rain_2', es: "Malecón bajo techo" }],
    cold: [{ key: 'home_hero_vallarta_cold_1', es: "Brisa y café caliente" }, { key: 'home_hero_vallarta_cold_2', es: "Café junto al mar hoy" }],
    heat: [{ key: 'home_hero_vallarta_heat_1', es: "Calor: ceviche frío" }, { key: 'home_hero_vallarta_heat_2', es: "Sombra frente al mar" }],
  },
  'ciudad-de-mexico': {
    madrugada: [{ key: 'home_hero_cdmx_madrugada_1', es: "Tacos al pastor hoy" }, { key: 'home_hero_cdmx_madrugada_2', es: "CDMX nunca duerme" }, { key: 'home_hero_cdmx_madrugada_3', es: "Cantina chilanga hoy" }],
    manana: [{ key: 'home_hero_cdmx_manana_1', es: "Tamales y atole hoy" }, { key: 'home_hero_cdmx_manana_2', es: "Café en la Roma hoy" }, { key: 'home_hero_cdmx_manana_3', es: "Chilaquiles chilangos" }],
    mediodia: [{ key: 'home_hero_cdmx_mediodia_1', es: "¿Tacos o torta hoy?" }, { key: 'home_hero_cdmx_mediodia_2', es: "Comida en un mercado" }, { key: 'home_hero_cdmx_mediodia_3', es: "Museo y comida hoy" }],
    tarde: [{ key: 'home_hero_cdmx_tarde_1', es: "Paseo por Coyoacán" }, { key: 'home_hero_cdmx_tarde_2', es: "Café en la Condesa" }, { key: 'home_hero_cdmx_tarde_3', es: "Chapultepec esta tarde" }],
    noche: [{ key: 'home_hero_cdmx_noche_1', es: "Mezcal y tacos hoy" }, { key: 'home_hero_cdmx_noche_2', es: "Cena en la Roma hoy" }, { key: 'home_hero_cdmx_noche_3', es: "Teatro en CDMX hoy" }],
    rain: [{ key: 'home_hero_cdmx_rain_1', es: "Lluvia: museo en CDMX" }, { key: 'home_hero_cdmx_rain_2', es: "Metro y café caliente" }],
    cold: [{ key: 'home_hero_cdmx_cold_1', es: "Frío chilango: atole" }, { key: 'home_hero_cdmx_cold_2', es: "Caldo de gallina hoy" }],
    heat: [{ key: 'home_hero_cdmx_heat_1', es: "Calor: agua de jamaica" }, { key: 'home_hero_cdmx_heat_2', es: "Helado en Coyoacán" }],
  },
  'monterrey': {
    madrugada: [{ key: 'home_hero_mty_madrugada_1', es: "Tacos regios de noche" }, { key: 'home_hero_mty_madrugada_2', es: "Noche regia hoy" }, { key: 'home_hero_mty_madrugada_3', es: "Antojo regio nocturno" }],
    manana: [{ key: 'home_hero_mty_manana_1', es: "Machacado con huevo hoy" }, { key: 'home_hero_mty_manana_2', es: "Café regio temprano" }, { key: 'home_hero_mty_manana_3', es: "Cerro de la Silla hoy" }],
    mediodia: [{ key: 'home_hero_mty_mediodia_1', es: "Carne asada regia hoy" }, { key: 'home_hero_mty_mediodia_2', es: "Cabrito al pastor hoy" }, { key: 'home_hero_mty_mediodia_3', es: "Comida regia hoy" }],
    tarde: [{ key: 'home_hero_mty_tarde_1', es: "Paseo Santa Lucía hoy" }, { key: 'home_hero_mty_tarde_2', es: "Fundidora esta tarde" }, { key: 'home_hero_mty_tarde_3', es: "Café en Barrio Antiguo" }],
    noche: [{ key: 'home_hero_mty_noche_1', es: "Carne asada y amigos" }, { key: 'home_hero_mty_noche_2', es: "Cena regia hoy" }, { key: 'home_hero_mty_noche_3', es: "Barrio Antiguo hoy" }],
    rain: [{ key: 'home_hero_mty_rain_1', es: "Lluvia regia: bajo techo" }, { key: 'home_hero_mty_rain_2', es: "Museo y café regio" }],
    cold: [{ key: 'home_hero_mty_cold_1', es: "Frío regio: caldo hoy" }, { key: 'home_hero_mty_cold_2', es: "Café caliente regio" }],
    heat: [{ key: 'home_hero_mty_heat_1', es: "Calor regio y nieve hoy" }, { key: 'home_hero_mty_heat_2', es: "Sombra en Fundidora" }],
  },
  'madrid': {
    madrugada: [{ key: 'home_hero_mad_madrugada_1', es: "Copas en Malasaña hoy" }, { key: 'home_hero_mad_madrugada_2', es: "Madrid nunca duerme" }, { key: 'home_hero_mad_madrugada_3', es: "Churros de madrugada" }],
    manana: [{ key: 'home_hero_mad_manana_1', es: "Churros con chocolate" }, { key: 'home_hero_mad_manana_2', es: "Café en Malasaña hoy" }, { key: 'home_hero_mad_manana_3', es: "Desayuno madrileño" }],
    mediodia: [{ key: 'home_hero_mad_mediodia_1', es: "Tapas y vermut hoy" }, { key: 'home_hero_mad_mediodia_2', es: "Cocido madrileño hoy" }, { key: 'home_hero_mad_mediodia_3', es: "Mercado de San Miguel" }],
    tarde: [{ key: 'home_hero_mad_tarde_1', es: "Terraza en La Latina" }, { key: 'home_hero_mad_tarde_2', es: "Paseo por el Retiro" }, { key: 'home_hero_mad_tarde_3', es: "Vermut de tarde hoy" }],
    noche: [{ key: 'home_hero_mad_noche_1', es: "Tapas por el barrio" }, { key: 'home_hero_mad_noche_2', es: "Cena madrileña hoy" }, { key: 'home_hero_mad_noche_3', es: "Copas en Chueca hoy" }],
    rain: [{ key: 'home_hero_mad_rain_1', es: "Lluvia: tapas adentro" }, { key: 'home_hero_mad_rain_2', es: "Museo y vermut hoy" }],
    cold: [{ key: 'home_hero_mad_cold_1', es: "Frío: cocido madrileño" }, { key: 'home_hero_mad_cold_2', es: "Chocolate caliente hoy" }],
    heat: [{ key: 'home_hero_mad_heat_1', es: "Calor: terraza y sombra" }, { key: 'home_hero_mad_heat_2', es: "Tinto de verano frío" }],
  },
  'tlaquepaque': {
    madrugada: [{ key: 'home_hero_tlaq_madrugada_1', es: "Noche en El Parián" }, { key: 'home_hero_tlaq_madrugada_2', es: "Mariachi en Tlaquepaque" }, { key: 'home_hero_tlaq_madrugada_3', es: "Antojo tlaquepaquense" }],
    manana: [{ key: 'home_hero_tlaq_manana_1', es: "Café en el andador" }, { key: 'home_hero_tlaq_manana_2', es: "Desayuno en El Parián" }, { key: 'home_hero_tlaq_manana_3', es: "Artesanías y café hoy" }],
    mediodia: [{ key: 'home_hero_tlaq_mediodia_1', es: "Birria en Tlaquepaque" }, { key: 'home_hero_tlaq_mediodia_2', es: "Comida en El Parián" }, { key: 'home_hero_tlaq_mediodia_3', es: "Antojitos tapatíos hoy" }],
    tarde: [{ key: 'home_hero_tlaq_tarde_1', es: "Paseo por Tlaquepaque" }, { key: 'home_hero_tlaq_tarde_2', es: "Galerías y café hoy" }, { key: 'home_hero_tlaq_tarde_3', es: "Andador Independencia" }],
    noche: [{ key: 'home_hero_tlaq_noche_1', es: "Mariachi y cena hoy" }, { key: 'home_hero_tlaq_noche_2', es: "El Parián de noche" }, { key: 'home_hero_tlaq_noche_3', es: "Tequila en Tlaquepaque" }],
    rain: [{ key: 'home_hero_tlaq_rain_1', es: "Lluvia en El Parián" }, { key: 'home_hero_tlaq_rain_2', es: "Galerías bajo techo" }],
    cold: [{ key: 'home_hero_tlaq_cold_1', es: "Frío: café de olla hoy" }, { key: 'home_hero_tlaq_cold_2', es: "Birria caliente hoy" }],
    heat: [{ key: 'home_hero_tlaq_heat_1', es: "Nieve en Tlaquepaque" }, { key: 'home_hero_tlaq_heat_2', es: "Sombra en el andador" }],
  },
  'barcelona': {
    madrugada: [{ key: 'home_hero_bcn_madrugada_1', es: "Copas en el Born hoy" }, { key: 'home_hero_bcn_madrugada_2', es: "Barcelona de noche hoy" }, { key: 'home_hero_bcn_madrugada_3', es: "Vermut hasta tarde" }],
    manana: [{ key: 'home_hero_bcn_manana_1', es: "Café en el Gòtic hoy" }, { key: 'home_hero_bcn_manana_2', es: "Pa amb tomàquet hoy" }, { key: 'home_hero_bcn_manana_3', es: "Desayuno en la Boqueria" }],
    mediodia: [{ key: 'home_hero_bcn_mediodia_1', es: "Tapas en la Barceloneta" }, { key: 'home_hero_bcn_mediodia_2', es: "Paella frente al mar" }, { key: 'home_hero_bcn_mediodia_3', es: "Mercado de la Boqueria" }],
    tarde: [{ key: 'home_hero_bcn_tarde_1', es: "Paseo por el Gòtic" }, { key: 'home_hero_bcn_tarde_2', es: "Sagrada Família hoy" }, { key: 'home_hero_bcn_tarde_3', es: "Vermut en Gràcia hoy" }],
    noche: [{ key: 'home_hero_bcn_noche_1', es: "Tapas en el Born hoy" }, { key: 'home_hero_bcn_noche_2', es: "Cena en Gràcia hoy" }, { key: 'home_hero_bcn_noche_3', es: "Copas en el Raval hoy" }],
    rain: [{ key: 'home_hero_bcn_rain_1', es: "Lluvia: museo en BCN" }, { key: 'home_hero_bcn_rain_2', es: "Tapas bajo techo hoy" }],
    cold: [{ key: 'home_hero_bcn_cold_1', es: "Frío: chocolate caliente" }, { key: 'home_hero_bcn_cold_2', es: "Caldo catalán hoy" }],
    heat: [{ key: 'home_hero_bcn_heat_1', es: "Calor: playa y sombra" }, { key: 'home_hero_bcn_heat_2', es: "Horchata bien fría hoy" }],
  },
};

// Pool genérico con el nombre de la ciudad interpolado, para las
// ciudades sin pool propio. `en` va en la entrada solo para medir el
// largo ya interpolado en ambos idiomas antes de elegir (la traducción
// vive en i18n-en.js con la misma clave, como todas).
export const GENERIC_CITY_SUBTITLE_POOLS = {
  madrugada: [{ key: 'home_hero_gen_madrugada_1', es: "Noche en {city}", en: "Night in {city}" }, { key: 'home_hero_gen_madrugada_2', es: "Luces de {city}", en: "{city} lights tonight" }, { key: 'home_hero_gen_madrugada_3', es: "Salir en {city}", en: "Going out in {city}" }],
  manana: [{ key: 'home_hero_gen_manana_1', es: "Café en {city}", en: "Coffee in {city}" }, { key: 'home_hero_gen_manana_2', es: "Mañana en {city}", en: "Morning in {city}" }, { key: 'home_hero_gen_manana_3', es: "Desayuno en {city}", en: "Breakfast in {city}" }],
  mediodia: [{ key: 'home_hero_gen_mediodia_1', es: "Sabores de {city}", en: "Flavors of {city}" }, { key: 'home_hero_gen_mediodia_2', es: "Comer en {city}", en: "Lunch in {city}" }, { key: 'home_hero_gen_mediodia_3', es: "Mercados de {city}", en: "{city} markets" }],
  tarde: [{ key: 'home_hero_gen_tarde_1', es: "Paseo por {city}", en: "Stroll {city}" }, { key: 'home_hero_gen_tarde_2', es: "Rincones de {city}", en: "Corners of {city}" }, { key: 'home_hero_gen_tarde_3', es: "Tarde en {city}", en: "Afternoon in {city}" }],
  noche: [{ key: 'home_hero_gen_noche_1', es: "Cena en {city}", en: "Dinner in {city}" }, { key: 'home_hero_gen_noche_2', es: "Salir de noche en {city}", en: "Night out in {city}" }, { key: 'home_hero_gen_noche_3', es: "Barrios de {city}", en: "{city} neighborhoods" }],
  rain: [{ key: 'home_hero_gen_rain_1', es: "Lluvia en {city}", en: "Rain in {city}" }, { key: 'home_hero_gen_rain_2', es: "Bajo techo en {city}", en: "Indoors in {city}" }],
  cold: [{ key: 'home_hero_gen_cold_1', es: "Frío en {city}", en: "Cold in {city}" }, { key: 'home_hero_gen_cold_2', es: "Café caliente en {city}", en: "Hot coffee in {city}" }],
  heat: [{ key: 'home_hero_gen_heat_1', es: "Calor en {city}", en: "Heat in {city}" }, { key: 'home_hero_gen_heat_2', es: "Sombra en {city}", en: "Shade in {city}" }],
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
// en la píldora (≤24 en ES y en inglés). Con un nombre muy largo puede
// no quedar ninguna: entonces manda el pool genérico de siempre.
function genericEntriesFor(pool, cityName) {
  if (!pool || !cityName) return [];
  return pool.filter((entry) =>
    entry.es.replace('{city}', cityName).length <= 24 &&
    (entry.en || entry.es).replace('{city}', cityName).length <= 24);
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
