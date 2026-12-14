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

// Subtítulo del héroe para una fecha/hora. `t` es la función de
// traducción t(clave, respaldo). Fin de semana: viernes, sábado y domingo.
// `opts`: { timezone, utcOffsetSeconds } para la hora local de la ciudad
// y { weather: { code, temp } } para la recomendación según el clima.
// Sin clima o con clima neutro, el subtítulo es el normal de la franja.
export function getHeroSubtitle(t, date = new Date(), { timezone, utcOffsetSeconds, weather } = {}) {
  const parts = resolveCityLocalParts({ timezone, utcOffsetSeconds }, date);
  const isWeekend = parts.weekday === 0 || parts.weekday === 5 || parts.weekday === 6;
  if (weather) {
    const kind = weatherPlanKind(weather.code, weather.temp);
    if (kind === 'rain' || kind === 'cold' || kind === 'heat') {
      const entry = pickByDayOfYear(WEATHER_SUBTITLE_POOLS[kind], parts.dayOfYear);
      if (entry) return t(entry.key, entry.es);
    }
  }
  const slot = heroSubtitleSlot(parts.hour);
  const pool = HERO_SUBTITLE_POOLS[slot][isWeekend ? 'weekend' : 'weekday'];
  const entry = pickByDayOfYear(pool, parts.dayOfYear);
  return t(entry.key, entry.es);
}
