// Tarjeta para compartir el EVENTO (PR #152): lo mismo que la tarjeta
// de los negocios (PRs #142–#147) pero con los datos del evento y uno de
// los dos estilos a elegir en la hoja (10 dic 2026, Jonathan): Festival
// —«Historia Instagram»— y Póster libre (la tarjeta adaptada a la
// proporción del póster, con el logo y el pie FUERA de la imagen, en 2
// barras negras delgadas arriba y abajo). El estilo explícito viaja en
// `data.style`; por defecto es Festival ('festival'). El chip
// «Automático» se borró el 10 dic 2026 por decisión de Jonathan: un
// valor guardado viejo ('automatico', 'auto') o desconocido resuelve a
// Festival (resolveEventShareCardStyle), sin romper nada.
// Experiencias, Agenda y Póster + datos se borraron el 10 dic 2026 por
// decisión de Jonathan; antes, Editorial, Boleto y Completa (mismo día).
//
// Reutiliza TODA la base de la tarjeta de negocios (lib/shareCard.js):
// los formatos Historia 1080×1920 y Post VERTICAL 1080×1350 (25 nov
// 2026, Jonathan: el cuadrado 1080×1080 se sustituye por el vertical
// porque el póster — casi siempre vertical — se recortaba mucho; el
// Post cuadrado sigue existiendo para negocios y tours, pero los
// eventos ya no lo usan — ver EVENT_SHARE_CARD_FORMATS). El Post se
// quitó el 10 nov 2026 y volvió el 11 nov 2026, SIN descripción para
// ahorrar espacio — ver computeEventShareCardLayout — y desde el 11 nov
// 2026 TAMPOCO lleva la categoría en Post), el logotipo oficial en
// blanco, la exportación a canvas 2D (nada de html-to-image: el PNG
// salía transparente, PR #143), la foto flexible que llena la tarjeta,
// el guarda anti-blanco y los helpers de medición/dibujo. La foto se
// puede reposicionar arrastrándola en la hoja (data.photoOffset,
// { x, y } en [-1, 1], solo en la sesión): la vista previa y el canvas
// usan la misma matemática, así lo que se ve es lo que se descarga.
// NO lleva el círculo de logo del negocio: eso es solo para negocios
// con plan de pago (PR #144); en eventos no hay círculo.
//
// La vista previa (EventShareCardTemplate.jsx) y el PNG comparten UNA
// sola geometría: EVENT_SHARE_CARD_LAYOUT + computeEventShareCardLayout,
// igual que la de negocios. Si el evento no tiene foto (hay 20 así en
// la base), la tarjeta usa el bloque degradado con la inicial, nunca
// una tarjeta en blanco ni un hueco roto.
//
// Precio: mínimo REAL en MXN («Boletos desde $X») o «Entrada gratuita»;
// sin precio publicado NO se menciona nada (PR #153: ni píldora ni
// línea de precio — la tarjeta simplemente no lleva precio). Con
// getEventPrice/getEventPriceAmount (la misma fuente que el detalle).
// Horas en formato 12 h y fechas en español, como el detalle
// (EventInformation.jsx). El enlace que se comparte es la URL del
// detalle: /evento/:ciudad/:slug-corto.
import { createSlug } from './utils.js';
import { getEventPrice, getEventPriceAmount } from './eventDetails.js';
import { sportsPosterForEvent, isSportsEvent } from './sportsEvent.js';
import { buildSportsSharePoster } from './sportsShare.js';
import { eventUrl, eventShortSlug } from './eventUrls.js';
import {
  SHARE_CARD_FORMATS,
  SHARE_CARD_FONT_STACK,
  computeShareCardFooterRow,
  drawShareCardFooterRow,
  loadShareCardFooterBadges,
  measureShareCardText,
  wrapShareCardName,
  loadShareCardPhoto,
  loadShareCardLogoWhite,
  loadShareCardLogoDark,
  drawCoverImage,
  drawContainImage,
  normalizePhotoOffset,
  roundRectPath,
  spacedWidth,
  drawSpacedText,
  assertCanvasNotBlank,
} from './shareCard.js';

// El formato es Historia y Post (el Post volvió el 11 nov 2026, sin
// descripción). La hoja ofrece los dos; el tema (Oscura/Clara) es
// independiente del formato.
//
// Formatos de la tarjeta de EVENTO (25 nov 2026, Jonathan: «Quita la
// opción cuadrada al compartir, súplela con ese tamaño» — la propuesta F,
// vertical 1080×1350, elegida el mismo día): Historia 1080×1920 y Post
// VERTICAL 1080×1350. El cuadrado 1080×1080 ya NO se ofrece al compartir
// eventos: un póster vertical (4:5) en el hueco cuadrado solo mostraba
// ~38% y se cortaba la cara y la fecha. Con 1350 de alto la foto crece
// a ~734 px y se ve ~60% del póster, con el título DEBAJO de la foto
// como siempre (decisión de Jonathan 25 nov 2026). Es SOLO de eventos:
// los negocios TAMBIÉN pasaron a 1080×1350 (25 nov 2026, PR #469) y
// los tours siguen con EXPERIENCE_SHARE_CARD_FORMATS.post (1080×1080). El id sigue
// siendo 'post' para no tocar la geometría (EVENT_SHARE_CARD_LAYOUT.post),
// el sufijo '-post' del archivo ni la hoja: solo cambia el alto.
export { SHARE_CARD_FORMATS } from './shareCard.js';
export const EVENT_SHARE_CARD_FORMATS = {
  story: SHARE_CARD_FORMATS.story,
  post: { id: 'post', label: 'Post IG', width: 1080, height: 1350 },
};
export const EVENT_SHARE_CARD_FORMAT_LIST = [
  EVENT_SHARE_CARD_FORMATS.story,
  EVENT_SHARE_CARD_FORMATS.post,
];

export const EVENT_SHARE_CARD_STYLES = {
  // 10 dic 2026 (Jonathan): Festival se llama «Historia Instagram»
  // (el id interno sigue siendo 'festival').
  festival: { id: 'festival', label: 'Historia Instagram' },
  // 10 dic 2026 (Jonathan): «A sangre» se renombra a «Póster libre»:
  // la tarjeta ya no tiene medidas fijas, se adapta a la proporción
  // del póster. Experiencias, Agenda y Póster + datos se borraron el
  // mismo día por decisión de Jonathan (antes, Editorial, Boleto y
  // Completa).
  libre: { id: 'libre', label: 'Póster libre' },
};
// Orden del selector «Estilo» de la hoja.
export const EVENT_SHARE_CARD_STYLE_LIST = [
  EVENT_SHARE_CARD_STYLES.festival,
  EVENT_SHARE_CARD_STYLES.libre,
];

// Estilo explícito o 'festival' si no es uno válido: ya no hay
// «Automático» (borrado el 10 dic 2026, Jonathan) y el estilo por
// defecto es Festival. Un valor guardado viejo ('automatico', 'auto'),
// un estilo borrado o cualquier otro valor desconocido resuelve a
// Festival, sin romper nada.
export function resolveEventShareCardStyle(value) {
  const id = String(value || '').trim().toLowerCase();
  if (EVENT_SHARE_CARD_STYLES[id]) return id;
  return 'festival';
}

// Estilos con la foto en cover dentro del marco: son los únicos en los
// que se puede arrastrar la foto para reposicionarla. Póster libre
// muestra el póster en contain, sin nada que reposicionar.
export const EVENT_SHARE_CARD_COVER_STYLES = ['festival'];

// Tema de la tarjeta (10 nov 2026, Jonathan): Oscura (la de siempre,
// fondo oscuro) y Clara (fondo blanco, texto oscuro, como la Clara de
// las tarjetas de negocios). El tema viaja en `data.theme` ('oscura'
// por defecto) y lo elige el usuario en la hoja de compartir; el
// estilo por defecto es Festival.
// La plantilla y el canvas leen los mismos colores de la paleta, así la
// vista previa y el PNG coinciden (igual que SHARE_CARD_STYLE_COLORS
// en las tarjetas de negocios).
export const EVENT_SHARE_CARD_THEMES = {
  oscura: { id: 'oscura', label: 'Oscura' },
  clara: { id: 'clara', label: 'Clara' },
};
export const EVENT_SHARE_CARD_THEME_LIST = [
  EVENT_SHARE_CARD_THEMES.oscura,
  EVENT_SHARE_CARD_THEMES.clara,
];
export const EVENT_SHARE_CARD_THEME_COLORS = {
  oscura: {
    bg: ['#1B1B1B', '#0B0B0B'],
    text: '#FFFFFF',
    sub: 'rgba(255,255,255,0.75)',
    info: 'rgba(255,255,255,0.85)',
    muted: '#A3A3A3',
    pillBg: 'rgba(255,255,255,0.12)',
    pillText: '#FFFFFF',
    logoWhite: true,
    photoBg: '#262626',
    initial: 'rgba(255,255,255,0.35)',
    footMuted: '#A3A3A3',
    footBold: '#FFFFFF',
  },
  clara: {
    bg: ['#FFFFFF', '#FAF9F6'],
    text: '#111111',
    sub: '#6B7280',
    info: 'rgba(17,17,17,0.85)',
    muted: '#6B7280',
    pillBg: 'rgba(17,17,17,0.08)',
    pillText: '#111111',
    logoWhite: false,
    photoBg: '#F0EFEA',
    initial: 'rgba(0,0,0,0.30)',
    footMuted: '#6B7280',
    footBold: '#111111',
  },
};
export function resolveEventShareCardTheme(value) {
  const id = String(value || '').trim().toLowerCase();
  return EVENT_SHARE_CARD_THEMES[id] || EVENT_SHARE_CARD_THEMES.oscura;
}

// Opciones combinadas del carrusel de compartir (13 dic 2026,
// Jonathan: «es un poco confuso la selección y es mejor que sea como
// un carrusel donde lo deslices para ver las opciones y abajo la
// descripción de cómo lo puedes usar»). Antes la hoja tenía tres
// selectores sueltos (formato Historia/Post, tema Oscura/Clara y
// estilo Historia Instagram/Póster libre) que se pisaban entre sí.
// Ahora cada tarjeta del carrusel es UNA opción completa (formato +
// tema + estilo ya combinados), con su vista previa real y abajo la
// descripción de cómo se puede usar. La opción visible es la que se
// comparte/exporta, con las mismas dimensiones de siempre. Póster
// libre no lleva tema: sus barras son negras y el tamaño es el del
// póster, así que una sola tarjeta basta (antes el tema no le hacía
// nada visible y el formato salía deshabilitado).
export const EVENT_SHARE_CARD_OPTION_LIST = [
  {
    id: 'historia-oscura',
    label: 'Historia · Oscura',
    sizeLabel: '1080 × 1920',
    formatId: 'story',
    themeId: 'oscura',
    styleId: 'festival',
    description:
      'Pantalla completa para historias de Instagram y Facebook o estados de WhatsApp. Fondo oscuro, la de siempre.',
  },
  {
    id: 'historia-clara',
    label: 'Historia · Clara',
    sizeLabel: '1080 × 1920',
    formatId: 'story',
    themeId: 'clara',
    styleId: 'festival',
    description:
      'Pantalla completa para historias de Instagram y Facebook o estados de WhatsApp, con fondo claro.',
  },
  {
    id: 'post-oscura',
    label: 'Post · Oscura',
    sizeLabel: '1080 × 1350',
    formatId: 'post',
    themeId: 'oscura',
    styleId: 'festival',
    description:
      'Para publicar en el feed de Instagram o Facebook y para compartir por WhatsApp sin que se recorte. Fondo oscuro.',
  },
  {
    id: 'post-clara',
    label: 'Post · Clara',
    sizeLabel: '1080 × 1350',
    formatId: 'post',
    themeId: 'clara',
    styleId: 'festival',
    description:
      'Para publicar en el feed de Instagram o Facebook y para compartir por WhatsApp sin que se recorte, con fondo claro.',
  },
  {
    id: 'poster-libre',
    label: 'Póster libre',
    sizeLabel: 'Tamaño del póster',
    formatId: 'story',
    themeId: 'oscura',
    styleId: 'libre',
    description:
      'El póster completo, sin recortar y sin formato fijo: usa el tamaño del póster. Ideal para WhatsApp o para guardar la imagen tal cual.',
  },
];

// Opción del carrusel por id; un id desconocido cae en la primera
// (Historia · Oscura, la de siempre).
export function resolveEventShareCardOption(value) {
  const id = String(value || '').trim().toLowerCase();
  return (
    EVENT_SHARE_CARD_OPTION_LIST.find((o) => o.id === id) ||
    EVENT_SHARE_CARD_OPTION_LIST[0]
  );
}

// Opciones del carrusel para ESTE evento, sin duplicadas (13 dic
// 2026, Jonathan: «Estas muestran lo mismo borra una y ponle otro
// nombre a la tarjeta», capturas de Post · Clara y Post · Oscura en
// un partido). En un deportivo sin foto con póster B/D
// (partido/serie/Fórmula 1) la tarjeta Post completa ES el póster
// deportivo, que ya trae su propio fondo: el tema no pinta nada y
// Post · Oscura y Post · Clara se veían idénticas. Ahí queda UNA
// sola tarjeta Post, renombrada «Post para Instagram» (el id interno
// sigue siendo 'post-oscura'), sin mencionar fondo oscuro ni claro.
// Historia · Oscura/Clara SÍ se ven distintas en deportivos (el
// fondo y el texto de la tarjeta cambian, el póster va en el hueco
// de la foto) y en eventos normales clara/oscura también se
// distinguen en Historia y en Post, así que fuera de ese caso se
// quedan las 5 opciones de siempre. Si la foto elegida falla al
// cargar (photoFailed), la tarjeta se genera sin foto y entra el
// póster deportivo: la duplicada se quita igual.
export function eventShareCardOptionsForEvent(event, { photoFailed = false } = {}) {
  const hasPhoto = Boolean(event?.img_url || event?.img) && !photoFailed;
  if (hasPhoto) return EVENT_SHARE_CARD_OPTION_LIST;
  const poster = sportsPosterForEvent({ ...event, img_url: null, img: null });
  if (!poster || poster.generic) return EVENT_SHARE_CARD_OPTION_LIST;
  return EVENT_SHARE_CARD_OPTION_LIST.filter((o) => o.id !== 'post-clara').map(
    (o) =>
      o.id === 'post-oscura'
        ? {
            ...o,
            label: 'Post para Instagram',
            description:
              'El póster deportivo completo, para publicar en el feed de Instagram o Facebook y compartir por WhatsApp sin que se recorte.',
          }
        : o,
  );
}

// Opción con la que abre el carrusel: un partido/serie sin foto abre
// en «Post para Instagram» (id 'post-oscura'), donde va el póster
// deportivo B/D completo (13 dic 2026, como antes abría en Post);
// con foto elegida o evento normal abre en Historia · Oscura, como
// siempre.
export function defaultEventShareCardOptionId(event) {
  const poster = sportsPosterForEvent(event);
  return poster && !poster.generic ? 'post-oscura' : 'historia-oscura';
}

// Geometría de la tarjeta de evento, por formato. Reutiliza las medidas
// La geometría de la tarjeta de evento: su propia base (pad, logo,
// foto mínima, radio, categoría, píldoras y pie) y las medidas propias
// del evento: título en mayúsculas y más grande, filas de información
// (fecha/hora y lugar) y píldora de precio.
// La base era un spread de SHARE_CARD_LAYOUT (la de negocios), pero el
// PR #155 cambió las medidas de negocios (logo más grande, foto más
// corta, sin categoría) y ese cambio se colaba en la tarjeta de
// eventos: ahora la base está fijada aquí con los valores de antes, así
// la tarjeta de eventos no cambia ni un píxel por los ajustes de
// negocios.
export const EVENT_SHARE_CARD_LAYOUT = {
  story: {
    pad: 64,
    logoH: 56,
    logoGap: 32,
    photoRadius: 40,
    catSize: 32,
    catGap: 36,
    pillSize: 34,
    pillPadX: 26,
    pillPadY: 12,
    pillGap: 16,
    footSize: 44,
    footGap: 44,
    // La tarjeta de evento lleva más bloques que la de negocios
    // (2 filas de información + píldora), así que el mínimo de la
    // foto es más bajo: con el heredado (1080/480) el peor caso (título
    // a 2 líneas + 2 filas + píldora) desbordaba el pie hasta 95 px.
    // Con 960/300 el peor caso deja la foto en 988/318 y la geometría
    // nunca desborda la tarjeta — el mínimo se bajó de 1000/360 en el
    // PR #153 porque el título ahora puede ir a 3 líneas (ver
    // fitEventShareCardTitle): la tercera línea a tamaño completo come
    // ~85 px en Historia y ~68 px en Post.
    photoMinH: 960,
    titleSize: 76,
    titleSizeFestival: 96,
    titleMinSize: 48,
    titleGap: 18,
    titleLineH: 1.12,
    titleMaxLines: 3,
    subSize: 36,
    subGap: 16,
    subLineH: 1.35,
    subMaxLines: 2,
    infoSize: 34,
    infoGap: 18,
    infoLineH: 1.4,
  },
  // Post VERTICAL 1080×1350 (25 nov 2026, Jonathan): sustituye al
  // cuadrado 1080×1080 (que volvió tras quitarse en el #183, el 11 nov
  // 2026). La descripción NO va en Post (para ahorrar espacio): la
  // tarjeta nunca lleva subtítulo, así que subSize/subGap no se usan
  // aquí; la foto crece y se come ese espacio. La categoría TAMPOCO va
  // en Post (11 nov 2026, Jonathan: para ahorrar espacio): el chip no
  // se produce en este formato y la foto crece también ese hueco
  // (catGap + catSize). Con el alto nuevo la foto crece sola
  // (computeEventShareCardLayout la estira hasta comerse el espacio
  // libre): con título a 2 líneas queda en ~734 px.
  post: {
    pad: 48,
    logoH: 44,
    logoGap: 24,
    photoRadius: 32,
    catSize: 28,
    catGap: 28,
    pillSize: 30,
    pillPadX: 24,
    pillPadY: 11,
    pillGap: 14,
    footSize: 40,
    footGap: 36,
    photoMinH: 300,
    titleSize: 60,
    titleSizeFestival: 76,
    titleMinSize: 40,
    titleGap: 14,
    titleLineH: 1.12,
    titleMaxLines: 3,
    subSize: 32,
    subGap: 14,
    subLineH: 1.35,
    subMaxLines: 2,
    infoSize: 30,
    infoGap: 14,
    infoLineH: 1.4,
  },
};

// ─── Estilo por tipo de evento ───

// 10 dic 2026 (Jonathan): solo quedan Festival y Póster libre, y el
// estilo por defecto siempre es Festival, sea cual sea la categoría
// del evento. La función se conserva (los datos y los tests la llaman)
// pero ya no ramifica por categoría.
export function eventShareCardStyle() {
  return 'festival';
}

// ─── Fechas y horas (igual que el detalle: español, 12 h) ───

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseDateOnly(value) {
  if (!DATE_ONLY_RE.test(value || '')) return null;
  const d = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value ? d : null;
}

function capFirst(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

// «Lun, 2 Nov» (weekday corto + día + mes corto). Se compone por
// partes: el locale es-MX da «lun 2 de nov» (con «de»), así que el
// weekday y el mes se piden por separado y se capitalizan.
export function eventShareCardDateShort(value) {
  const d = parseDateOnly(value);
  if (!d) return '';
  const weekday = capFirst(
    new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', weekday: 'short' }).format(d),
  );
  const month = capFirst(
    new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', month: 'short' }).format(d),
  );
  return `${weekday}, ${d.getUTCDate()} ${month}`;
}

// «10 Dic» (día + mes corto, para el rango de la feria).
export function eventShareCardDayMonth(value) {
  const d = parseDateOnly(value);
  if (!d) return '';
  const month = capFirst(
    new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', month: 'short' }).format(d),
  );
  return `${d.getUTCDate()} ${month}`;
}

// «10 Dic – 4 Ene» si dura varios días; si no, la fecha corta sola.
export function eventShareCardDateRange(event) {
  const start = parseDateOnly(event?.date);
  if (!start) return '';
  const end = parseDateOnly(event?.end_date);
  if (end && end > start) {
    return `${eventShareCardDayMonth(event.date)} – ${eventShareCardDayMonth(event.end_date)}`;
  }
  return eventShareCardDateShort(event.date);
}

// Misma regla que EventInformation.timeLabel: 12 h con «a. m.» /
// «p. m.» en español (AM/PM en inglés). «20:00» → «8:00 p. m.».
export function eventShareCardTimeLabel(value, lang = 'es') {
  if (!/^\d{1,2}:\d{2}(?::\d{2})?$/.test(value || '')) return '';
  const [hours, minutes] = value.split(':').map(Number);
  if (hours > 23 || minutes > 59) return '';
  const suffix =
    lang === 'en' ? (hours >= 12 ? 'PM' : 'AM') : hours >= 12 ? 'p. m.' : 'a. m.';
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

// Subtítulo: descripción limpia, cortada en un límite de palabra (el
// layout la parte a 2 líneas como máximo).
function eventSubtitle(description, maxChars = 110) {
  const text = String(description || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return '';
  if (text.length <= maxChars) return text;
  const cut = text.slice(0, maxChars);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

// ─── Datos que lleva la tarjeta ───

// Un solo decimal («$73.1») se completa a dos («$73.10»): la misma
// regla que los tours (22 nov 2026). El precio de eventos es texto
// guardado en la base, así que solo se toca el caso del decimal único;
// el resto se deja tal cual (la tarjeta muestra lo mismo que el
// detalle, sin añadir separadores ni quitar decimales).
export function formatEventShareCardPriceAmount(amount) {
  return String(amount || '')
    .trim()
    .replace(/(\.\d)(?!\d)/, '$10');
}

export function buildEventShareCardData(event, { cityName = '', style: styleOpt } = {}) {
  // Estilo explícito (el que elige el usuario en la hoja) o, por
  // defecto, Festival (resolveEventShareCardStyle ya cae a Festival
  // con un valor desconocido o sin valor).
  const style = resolveEventShareCardStyle(styleOpt) || eventShareCardStyle(event);
  const price = getEventPrice(event);
  const amount = formatEventShareCardPriceAmount(getEventPriceAmount(event));
  let priceText;
  let priceKind;
  if (price?.free) {
    priceText = 'Entrada gratuita';
    priceKind = 'free';
  } else if (amount) {
    priceText = `Boletos desde ${amount}`;
    priceKind = 'paid';
  } else if (isSportsEvent(event)) {
    // Deportivo sin precio (Jonathan, 13 dic 2026): no se pone nada,
    // ni «Precio no publicado», en ninguna superficie deportiva —
    // póster B/D, Historia con la plantilla centrada o foto elegida. Sin priceText no
    // hay píldora y el resto se reacomoda. priceKind sigue 'none'.
    priceText = '';
    priceKind = 'none';
  } else {
    // R2 (UX 26 nov 2026): sin precio publicado la tarjeta dice
    // «Precio no publicado» en vez de no mencionar nada — «sin precio»
    // no es «gratis». priceKind sigue 'none' (píldora neutra).
    priceText = 'Precio no publicado';
    priceKind = 'none';
  }
  const dateText = eventShareCardDateShort(event?.date) || 'Fecha por confirmar';
  const dateRangeText = eventShareCardDateRange(event) || dateText;
  const timeParts = [
    eventShareCardTimeLabel(event?.time),
    eventShareCardTimeLabel(event?.end_time),
  ].filter(Boolean);
  const timeText = timeParts.join(' – ');
  const venue = (event?.venue_name || '').trim();
  const city = (cityName || '').trim();
  const dateLine = dateText;
  const infoLines = [timeText ? `📅 ${dateLine} · ${timeText}` : `📅 ${dateLine}`];
  // La ciudad SIEMPRE se muestra, junto al recinto cuando lo hay
  // (22 nov 2026, como las tarjetas de tours: «📍 Auditorio Nacional ·
  // Ciudad de México»). Sin recinto, solo la ciudad; sin ciudad, solo
  // el recinto; sin ninguno, no hay línea de lugar.
  const place = [venue, city].filter(Boolean).join(' · ');
  if (place) infoLines.push(`📍 ${place}`);
  return {
    style,
    photoUrl: event?.img_url || event?.img || null,
    // Póster deportivo: viaja siempre en eventos Deportes, pero solo
    // se pinta si no hay foto (una foto elegida manda; si la foto falla
    // al exportar, el póster entra en su lugar en vez de la inicial).
    sports: sportsPosterForEvent({ ...event, img_url: null, img: null }),
    // Póster deportivo 1080×1350 (13 dic 2026): la preview B si es
    // partido único (nombre bajo cada escudo, VS entre los logos,
    // letras chicas), D · Serie completa si es rango/serie. Solo se
    // pinta en Post sin foto (la foto elegida manda; si la foto
    // falla al exportar, entra en su lugar). Fecha pequeña y lugar
    // discretos al pie; hora y precio solo si hay (sin dato no se
    // pone nada).
    sportsShare: buildSportsSharePoster(
      event,
      sportsPosterForEvent({ ...event, img_url: null, img: null }),
      { cityName: city, timeText, priceText },
    ),
    title: (event?.title || '').trim(),
    category: (event?.event_category || event?.category || '').trim(),
    subtitle: eventSubtitle(event?.description),
    dateText,
    dateRangeText,
    timeText,
    venue,
    cityName: city,
    infoLines,
    priceText,
    priceKind,
    shareUrl: eventUrl(event, 'https://citymap.mx'),
    slug: eventShortSlug(event) || '',
  };
}

export function eventShareCardFileName(event, format, style) {
  const slug = eventShortSlug(event) || createSlug(event?.title || 'evento');
  // Póster libre no usa formato: lleva su propio sufijo para no pisar
  // el de Historia al descargar los dos.
  if (resolveEventShareCardStyle(style) === 'libre') {
    return `citymap-evento-${slug}-libre.png`;
  }
  // En Post el archivo lleva el sufijo -post para no pisar el de
  // Historia al descargar los dos.
  const suffix = format?.id === 'post' ? '-post' : '';
  return `citymap-evento-${slug}${suffix}.png`;
}

// ─── Medición de texto ───

// Una línea cortada con … si no cabe en el ancho.
export function truncateShareCardLine(text, maxW, size, weight = 600) {
  const t = String(text || '').trim();
  if (!t) return '';
  if (measureShareCardText(t, size, weight) <= maxW) return t;
  let out = t;
  while (out.length > 1 && measureShareCardText(`${out}…`, size, weight) > maxW) {
    out = out.slice(0, -1).trimEnd();
  }
  return `${out}…`;
}

// El título cabe SIEMPRE completo (PR #153): se reparte en hasta
// titleMaxLines (3) líneas y la fuente se achica desde el tamaño del
// estilo hasta titleMinSize, de 4 en 4 px, hasta que entra entero sin
// «…». Se devuelve el primer tamaño que cabe: un título corto queda a
// tamaño completo y solo los largos se achican. La vista previa
// (EventShareCardTemplate.jsx) y el canvas usan esta misma función vía
// computeEventShareCardLayout, así que lo que se ve es lo que se
// descarga. Caso que lo motivó: «ESLABÓN ARMADO TOUR E...» cortado en
// la tarjeta de Eslabón Armado.
function fitEventShareCardTitle(titleText, maxW, L, baseSize) {
  const minSize = L.titleMinSize || 40;
  for (let size = baseSize; size >= minSize; size -= 4) {
    const lines = wrapShareCardName(titleText, maxW, {
      ...L,
      nameSize: size,
      nameMaxLines: L.titleMaxLines,
    });
    if (lines.length && !lines.some((line) => line.endsWith('…'))) {
      return { lines, size };
    }
  }
  // Título patológico (una sola palabra más ancha que la tarjeta
  // incluso al mínimo): se devuelve al mínimo y wrapShareCardName lo
  // corta con «…». Los títulos reales de la base no llegan ahí.
  const lines = wrapShareCardName(titleText, maxW, {
    ...L,
    nameSize: minSize,
    nameMaxLines: L.titleMaxLines,
  });
  return { lines, size: minSize };
}

// ─── Geometría (vista previa y canvas dibujan lo mismo) ───

// La píldora de Festival lleva el precio (Boletos desde $X /
// Entrada gratuita); sin precio publicado la píldora dice «Precio no
// publicado» (R2). Póster libre no lleva píldora.
function eventPillText(data) {
  if (data?.style === 'festival') {
    return data?.priceText || '';
  }
  return '';
}

// Proporción del póster (ancho / alto) para Póster libre: la real cuando
// se conoce (la plantilla la mide al cargar la foto; el canvas, de la
// imagen ya cargada) y 4:5 por defecto, la proporción típica de póster.
export function resolveEventShareCardPhotoAspect(value) {
  const a = Number(value);
  return Number.isFinite(a) && a > 0 ? a : 4 / 5;
}

// Aire arriba y abajo del logo y del pie dentro de las barras negras
// de Póster libre (10 dic 2026, Jonathan): las barras son delgadas,
// apenas lo necesario para el logo y el pie con un poco de aire.
// Barra superior: logoH + 2×20 = 96; barra inferior: footSize + 2×20 = 84.
export const EVENT_SHARE_CARD_LIBRE_BAR_PAD = 20;

// Geometría completa de la tarjeta de evento. La foto es el único bloque
// flexible: su alto es todo lo que sobra tras reservar logo, textos,
// píldora y pie, con photoMinH como mínimo — por eso nunca queda hueco
// vacío. Las `y` de chip, título e información son el CENTRO vertical
// del texto (el canvas dibuja con textBaseline 'middle'), igual que en
// la tarjeta de negocios.
export function computeEventShareCardLayout(data, format) {
  const f = format || SHARE_CARD_FORMATS.story;
  // Estilo explícito o Festival por defecto (buildEventShareCardData
  // ya lo resuelve); un valor desconocido cae a festival.
  const style = resolveEventShareCardStyle(data?.style) || 'festival';
  // Póster libre no tiene medidas fijas: el formato no aplica y la
  // tarjeta se adapta a la proporción del póster, así que su geometría
  // usa siempre la base de Historia (logo y pie).
  const L =
    style === 'libre'
      ? EVENT_SHARE_CARD_LAYOUT.story
      : EVENT_SHARE_CARD_LAYOUT[f.id] || EVENT_SHARE_CARD_LAYOUT.story;
  const W = f.width;
  // En Póster libre el alto es el del póster a 1080 de ancho (16:9 →
  // 608, 4:5 → 1350); en los demás estilos, el del formato.
  const H =
    style === 'libre'
      ? Math.round(W / resolveEventShareCardPhotoAspect(data?.photoAspect))
      : f.height;
  const maxW = W - L.pad * 2;
  const theme = resolveEventShareCardTheme(data?.theme);
  const palette = EVENT_SHARE_CARD_THEME_COLORS[theme.id];

  const logoW = Math.round(L.logoH * (400 / 120));
  const logo = { x: Math.round((W - logoW) / 2), y: L.pad, w: logoW, h: L.logoH };

  // Póster libre (10 dic 2026, Jonathan; antes «A sangre»): el póster
  // sale COMPLETO, sin nada encima — sin logo, sin pie y sin
  // degradados sobre la imagen — y FUERA de ella van 2 barras negras
  // delgadas: arriba el logotipo de citymap centrado, abajo solo los
  // datos de la app (web + botones, en blanco). La tarjeta total es
  // barra superior + póster en su proporción real + barra inferior
  // (ancho 1080; el alto total varía con el póster). Sin título,
  // fecha, recinto, precio, píldora, chip ni código de barras. En los
  // dos temas las barras son negras con logo y pie en blanco, para que
  // se lean sobre cualquier póster sin taparlo.
  if (style === 'libre') {
    // Deportivo sin foto (13 dic 2026, Jonathan): el Póster libre
    // también lleva la información completa como la ficha —fecha,
    // hora, lugar y precio si hay; sin hora/precio no se pone
    // nada—, no solo los escudos. El área del póster es el B/D
    // completo (SportsSharePoster / drawSportsSharePoster) en su
    // proporción 4:5, entre las mismas 2 barras negras. Con foto
    // elegida manda la foto completa, como en la ficha; el
    // deportivo genérico sin B/D se queda con su plantilla.
    const libreSportsShare = !data?.photoUrl && data?.sportsShare ? data.sportsShare : null;
    const photoAspect = libreSportsShare
      ? 4 / 5
      : resolveEventShareCardPhotoAspect(data?.photoAspect);
    const photoH = Math.round(W / photoAspect);
    const topBarH = L.logoH + EVENT_SHARE_CARD_LIBRE_BAR_PAD * 2;
    const bottomBarH = L.footSize + EVENT_SHARE_CARD_LIBRE_BAR_PAD * 2;
    const totalH = topBarH + photoH + bottomBarH;
    const topBar = { x: 0, y: 0, w: W, h: topBarH };
    // La foto va ENTRE las barras: empieza donde termina la superior
    // y termina donde empieza la inferior, sin nada encima.
    const photo = { x: 0, y: topBarH, w: W, h: photoH, radius: 0 };
    const bottomBar = { x: 0, y: topBarH + photoH, w: W, h: bottomBarH };
    const logoOnBar = {
      x: Math.round((W - logoW) / 2),
      y: topBar.y + EVENT_SHARE_CARD_LIBRE_BAR_PAD,
      w: logoW,
      h: L.logoH,
    };
    const footer = {
      y: bottomBar.y + bottomBarH / 2,
      size: L.footSize,
    };
    // El pie va en blanco sobre la barra negra, en los dos temas.
    const footerRow = computeShareCardFooterRow({
      centerX: W / 2,
      maxW,
      y: footer.y,
      height: L.footSize,
      pill: { bg: 'rgba(255,255,255,0.12)', border: null, text: '#FFFFFF' },
    });
    return {
      format: f,
      L,
      style,
      theme,
      palette,
      width: W,
      height: totalH,
      logo: logoOnBar,
      photo,
      photoOffset: { x: 0, y: 0 },
      firstGap: null,
      chip: null,
      title: null,
      subtitle: null,
      info: [],
      pill: null,
      barcode: null,
      footer,
      footerRow,
      topBar,
      bottomBar,
      sportsShare: libreSportsShare,
      // El logo siempre va en blanco sobre la barra negra, en los dos
      // temas. No hay degradados sobre el póster: nada lo tapa.
      logoWhite: true,
      photoAspect,
      draggable: false,
    };
  }

  // Póster deportivo 1080×1350 (13 dic 2026, Jonathan): en Post
  // (4:5) y sin foto, el evento deportivo no va en el hueco de foto
  // de Festival: la tarjeta COMPLETA es el póster de la preview B
  // (partido único: nombre bajo cada escudo, VS entre los logos,
  // letras chicas) o D (serie completa), con liga arriba, fecha
  // pequeña y lugar discretos al pie, hora y precio desde solo si
  // hay, y logo citymap al pie. En Historia se queda la tarjeta de
  // siempre con la plantilla centrada en el hueco y los datos
  // debajo; con foto elegida manda la foto en todos los formatos.
  if (f.id === 'post' && !data?.photoUrl && data?.sportsShare) {
    const logoH = 38;
    const logoW2 = Math.round(logoH * (400 / 120));
    return {
      format: f,
      L,
      style,
      theme,
      palette,
      width: 1080,
      height: 1350,
      sportsShare: data.sportsShare,
      logo: { x: Math.round((1080 - logoW2) / 2), y: 1350 - 54 - logoH, w: logoW2, h: logoH },
      photo: { x: 0, y: 0, w: 1080, h: 1350, radius: 0 },
      photoOffset: { x: 0, y: 0 },
      firstGap: null,
      chip: null,
      title: null,
      subtitle: null,
      info: [],
      pill: null,
      barcode: null,
      footer: null,
      footerRow: null,
      logoWhite: true,
      draggable: false,
    };
  }

  // En Post NO va la categoría (11 nov 2026, Jonathan: para ahorrar
  // espacio): sin chip, el bloque de categoría no se reserva y la foto
  // crece y se come ese espacio. En Historia se queda como está.
  const category =
    f.id === 'post' ? '' : (data?.category || '').trim().toUpperCase();

  // Desplazamiento de la foto dentro del marco (11 nov 2026, Jonathan:
  // se arrastra en la hoja antes de guardar; solo vive en la sesión,
  // no se guarda en la base). Viaja en `data.photoOffset` ({ x, y } en
  // [-1, 1], 0 = centrada) y el layout lo normaliza: la vista previa y
  // el canvas leen este mismo valor, así lo que se ve es lo que se
  // descarga.
  const photoOffset = normalizePhotoOffset(data?.photoOffset);

  // El título va en mayúsculas y más grande: se pasa a mayúsculas
  // ANTES de medirlo, así la vista previa y el canvas cortan las
  // líneas igual. El título se ajusta (fitEventShareCardTitle):
  // hasta 3 líneas y fuente más chica si hace falta, para que quepa
  // completo y nunca se corte con «…».
  const titleSize = L.titleSizeFestival;
  const titleText = (data?.title || '').toUpperCase();
  const fittedTitle = fitEventShareCardTitle(titleText, maxW, L, titleSize);
  const titleLines = fittedTitle.lines;
  const fittedTitleSize = fittedTitle.size;

  // Festival nunca lleva subtítulo (era solo de Experiencias y
  // Agenda, borrados el 10 dic 2026): sin subtítulo, la foto crece y
  // se come ese espacio.
  const subtitle = null;

  const infoLines = (data?.infoLines || [])
    .map((t) => truncateShareCardLine(t, maxW, L.infoSize, 600))
    .filter(Boolean);

  const pillText = eventPillText(data);
  const pillW = pillText
    ? measureShareCardText(pillText, L.pillSize, 700) + L.pillPadX * 2
    : 0;
  const pillH = L.pillSize + L.pillPadY * 2;

  const catBlock = category ? L.catGap + L.catSize : 0;
  const titleBlockH = titleLines.length * fittedTitleSize * L.titleLineH;
  const titleBlock = titleLines.length ? L.titleGap + titleBlockH : 0;
  const infoBlockH = infoLines.length * L.infoSize * L.infoLineH;
  const infoBlock = infoLines.length ? L.infoGap + infoBlockH : 0;
  const pillBlock = pillText ? L.pillGap + pillH : 0;
  const footBlock = L.footGap + L.footSize;

  const photoH = Math.max(
    L.photoMinH,
    H -
      L.pad * 2 -
      (L.logoH + L.logoGap) -
      catBlock -
      titleBlock -
      infoBlock -
      pillBlock -
      footBlock,
  );

  let y = L.pad + L.logoH + L.logoGap;
  const photo = { x: L.pad, y, w: maxW, h: photoH, radius: L.photoRadius };
  y += photoH;

  // firstGap es el hueco del primer bloque tras la foto: la plantilla
  // lo aplica tal cual, así vista previa y canvas coinciden.
  let firstGap = null;
  const gapAfter = (g) => {
    if (firstGap === null) firstGap = g;
    return g;
  };

  let chip = null;
  if (category) {
    const g = gapAfter(L.catGap);
    y += g;
    chip = { text: category, x: W / 2, y: y + L.catSize / 2, size: L.catSize };
    y += L.catSize;
  }

  let title = null;
  if (titleLines.length) {
    const g = gapAfter(L.titleGap);
    y += g;
    title = {
      lines: titleLines,
      x: W / 2,
      y: y + (fittedTitleSize * L.titleLineH) / 2,
      size: fittedTitleSize,
      lineH: fittedTitleSize * L.titleLineH,
    };
    y += titleBlockH;
  }

  const info = [];
  if (infoLines.length) {
    const g = gapAfter(L.infoGap);
    y += g;
    infoLines.forEach((line, i) => {
      info.push({
        text: line,
        x: W / 2,
        y: y + (L.infoSize * L.infoLineH) / 2 + i * L.infoSize * L.infoLineH,
        size: L.infoSize,
      });
    });
    y += infoBlockH;
  }

  let pill = null;
  if (pillText) {
    const g = gapAfter(L.pillGap);
    y += g;
    pill = { text: pillText, x: Math.round((W - pillW) / 2), y, w: pillW, h: pillH };
    y += pillH;
  }

  const footer = { y: H - L.pad - L.footSize / 2, size: L.footSize };
  // Pie con las 3 opciones en una fila (22 nov 2026): la píldora web
  // con los colores del tema (oscura: glass; clara: gris claro).
  const footerRow = computeShareCardFooterRow({
    centerX: W / 2,
    maxW,
    y: footer.y,
    height: L.footSize,
    pill: { bg: palette.pillBg, border: null, text: palette.pillText },
  });
  return {
    format: f,
    L,
    style,
    theme,
    palette,
    width: W,
    height: H,
    logo,
    photo,
    photoOffset,
    firstGap,
    chip,
    title,
    subtitle,
    info,
    pill,
    barcode: null,
    footer,
    footerRow,
    // La foto va en cover dentro del marco: se puede arrastrar para
    // reposicionarla (la hoja solo lo ofrece en estos estilos).
    draggable: true,
  };
}

// ─── Dibujo en canvas ───


// Patrón A · Rayos desde el centro, sutiles (Jonathan, 13 dic
// 2026): sunburst apenas perceptible detrás del VS, blanco al
// 4,5% desvaneciéndose hacia afuera, igual que el DOM
// (SportsSunburst en SportsEventPoster.jsx). clipTop deja fuera
// la píldora de liga.
function drawSportsSunburst(ctx, cx, cy, radius, clip) {
  ctx.save();
  if (clip) {
    ctx.beginPath();
    ctx.rect(clip.x, clip.y, clip.w, clip.h);
    ctx.clip();
  }
  ctx.translate(cx, cy);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  grad.addColorStop(0, 'rgba(255,255,255,.045)');
  grad.addColorStop(0.68, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  const wedge = (6 * Math.PI) / 180;
  const step = (12 * Math.PI) / 180;
  for (let a = -Math.PI / 2; a < Math.PI * 1.5; a += step) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, a, a + wedge);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Póster deportivo en canvas: la misma composición que
// SportsEventPoster.jsx — la preview B (Jonathan, 13 dic 2026
// 17:56): nombre de cada equipo debajo de su escudo, lado a lado
// (2 líneas si hace falta), VS ámbar entre los logos y letras
// chicas (nombre 5.5% del ancho, liga 3.2% con tracking, en una
// línea: si la liga es larga la letra baja hasta que quepa).
// Bloque de equipos centrado entre la píldora y el borde inferior.
// Sin escudo cargado salen las iniciales, nunca un logo inventado.
function drawSportsPoster(ctx, poster, assets, x, y, w, h) {
  const single = poster.kind === 'single-logo' ? poster.single : null;
  const homeColor = single?.color || poster.home?.color || '#123a6d';
  const awayColor = single ? '#1c1c22' : poster.away?.color || '#7a1020';
  const grad = ctx.createLinearGradient(x, y, x + w, y + h * 0.25);
  grad.addColorStop(0, homeColor);
  grad.addColorStop(0.52, '#0a1220');
  grad.addColorStop(1, awayColor);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);
  // Solo rayos sutiles (opción A): sin franjas diagonales (13 dic 2026).
  const cx = x + w / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const chipText = (poster.league || (poster.generic ? 'Deportes' : '')).toUpperCase();
  let top = y + h * 0.06;
  if (chipText) {
    // Píldora chica en una línea: la letra baja hasta que el texto
    // medido quepa con su padding dentro del 94% del ancho.
    let size = Math.max(18, w * 0.032);
    const setChipFont = () => {
      ctx.font = `900 ${size}px ${SHARE_CARD_FONT_STACK}`;
      ctx.letterSpacing = `${size * 0.14}px`;
    };
    setChipFont();
    while (size > 14 && ctx.measureText(chipText).width + w * 0.084 > w * 0.94) {
      size -= 2;
      setChipFont();
    }
    const chipW = Math.min(w * 0.94, ctx.measureText(chipText).width + w * 0.084);
    const chipH = size * 1.15 + w * 0.026;
    ctx.fillStyle = '#f59e0b';
    roundRectPath(ctx, cx - chipW / 2, top, chipW, chipH, chipH / 2);
    ctx.fill();
    ctx.fillStyle = '#171106';
    ctx.fillText(chipText, cx, top + chipH / 2);
    ctx.letterSpacing = '0px';
    top += chipH;
  }
  if (poster.generic) {
    const size = Math.max(34, w * 0.065);
    ctx.font = `800 ${size}px ${SHARE_CARD_FONT_STACK}`;
    ctx.fillStyle = '#FFFFFF';
    const lines = wrapShareCardName((poster.title || '').toUpperCase(), w * 0.88, {
      nameSize: size,
      nameMaxLines: 4,
    });
    // Título centrado entre la píldora y el borde inferior, con
    // los rayos sutiles detrás.
    const centerY = (top + y + h * 0.94) / 2;
    drawSportsSunburst(ctx, cx, centerY, Math.max(w, h) * 0.75, {
      x,
      y: top,
      w,
      h: y + h - top,
    });
    ctx.font = `800 ${size}px ${SHARE_CARD_FONT_STACK}`;
    ctx.fillStyle = '#FFFFFF';
    lines.forEach((line, i) => {
      ctx.fillText(line, cx, centerY + (i - (lines.length - 1) / 2) * size * 1.14);
    });
    return;
  }
  if (single) {
    // Un solo logo (Fórmula 1): logo grande centrado y nombre del
    // GP debajo, centrados entre la píldora y el borde inferior.
    const areaTop = top;
    const areaBottom = y + h * 0.94;
    const logoW = w * 0.72;
    const logoH = logoW * 0.25;
    const size = Math.max(34, w * 0.065);
    const lines = wrapShareCardName((poster.title || '').toUpperCase(), w * 0.88, {
      nameSize: size,
      nameMaxLines: 3,
    });
    const gap = w * 0.05;
    const blockH = logoH + gap + lines.length * size * 1.14;
    const blockY = areaTop + Math.max(0, (areaBottom - areaTop - blockH) / 2);
    drawSportsSunburst(ctx, cx, blockY + logoH / 2, Math.max(w, h) * 0.75, {
      x,
      y: top,
      w,
      h: y + h - top,
    });
    if (assets?.homeCrest) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.55)';
      ctx.shadowBlur = w * 0.03;
      ctx.shadowOffsetY = w * 0.015;
      drawContainImage(ctx, assets.homeCrest, cx - logoW / 2, blockY, logoW, logoH);
      ctx.restore();
    }
    ctx.font = `800 ${size}px ${SHARE_CARD_FONT_STACK}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = 'rgba(0,0,0,.6)';
    ctx.shadowBlur = 8;
    lines.forEach((line, i) => {
      ctx.fillText(line, cx, blockY + logoH + gap + size * 0.57 + i * size * 1.14);
    });
    ctx.shadowBlur = 0;
    return;
  }
  // Fila de la preview B en el hueco de foto: columnas lado a lado,
  // nombre bajo cada escudo y VS entre los logos.
  const longestName = Math.max(poster.home?.name?.length || 0, poster.away?.name?.length || 0);
  let nameSize = Math.max(26, w * 0.055) * (longestName > 24 ? 4.6 / 5.5 : longestName > 20 ? 5 / 5.5 : 1);
  const vsSize = Math.max(40, w * 0.09);
  ctx.font = `900 italic ${vsSize}px ${SHARE_CARD_FONT_STACK}`;
  const vsW = ctx.measureText('VS').width;
  const padX = w * 0.045;
  const gap = w * 0.02;
  const columnW = (w - padX * 2 - gap * 2 - vsW) / 2;
  let homeNameLines = wrapShareCardName((poster.home?.name || '').toUpperCase(), columnW, {
    nameSize,
    nameMaxLines: 2,
  });
  let awayNameLines = wrapShareCardName((poster.away?.name || '').toUpperCase(), columnW, {
    nameSize,
    nameMaxLines: 2,
  });
  // Sin «…»: si un nombre no cabe en 2 líneas, la letra baja hasta
  // que quepa completo bajo su escudo.
  while (
    nameSize > w * 0.04 &&
    [...homeNameLines, ...awayNameLines].some((line) => line.includes('…'))
  ) {
    nameSize -= 2;
    homeNameLines = wrapShareCardName((poster.home?.name || '').toUpperCase(), columnW, {
      nameSize,
      nameMaxLines: 2,
    });
    awayNameLines = wrapShareCardName((poster.away?.name || '').toUpperCase(), columnW, {
      nameSize,
      nameMaxLines: 2,
    });
  }
  const namesH = Math.max(homeNameLines.length, awayNameLines.length) * nameSize * 1.14;
  const teamGap = w * 0.034;
  const areaTop = top;
  const areaBottom = y + h * 0.94;
  const crestH = Math.max(
    60,
    Math.min(w * 0.32, areaBottom - areaTop - teamGap - namesH),
  );
  const blockH = crestH + teamGap + namesH;
  const crestY = areaTop + Math.max(0, (areaBottom - areaTop - blockH) / 2);
  // Rayos sutiles desde el centro de los escudos/VS, bajo la píldora.
  drawSportsSunburst(ctx, cx, crestY + crestH / 2, Math.max(w, h) * 0.75, {
    x,
    y: top,
    w,
    h: y + h - top,
  });
  const homeCx = x + padX + columnW / 2;
  const awayCx = x + w - padX - columnW / 2;
  const drawCrest = (team, img, centerX) => {
    if (img) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.55)';
      ctx.shadowBlur = w * 0.03;
      ctx.shadowOffsetY = w * 0.015;
      drawContainImage(ctx, img, centerX - columnW / 2, crestY, columnW, crestH);
      ctx.restore();
    } else {
      const r = Math.min(columnW, crestH) * 0.44;
      ctx.beginPath();
      ctx.arc(centerX, crestY + crestH / 2, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,.12)';
      ctx.fill();
      ctx.lineWidth = Math.max(3, w * 0.006);
      ctx.strokeStyle = 'rgba(255,255,255,.75)';
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 ${r * 0.72}px ${SHARE_CARD_FONT_STACK}`;
      ctx.fillText(team?.initials || '?', centerX, crestY + crestH / 2);
    }
  };
  drawCrest(poster.home, assets?.homeCrest, homeCx);
  drawCrest(poster.away, assets?.awayCrest, awayCx);
  // VS entre los logos, subido a la altura de los escudos.
  ctx.font = `900 italic ${vsSize}px ${SHARE_CARD_FONT_STACK}`;
  ctx.fillStyle = '#f59e0b';
  ctx.shadowColor = 'rgba(0,0,0,.55)';
  ctx.shadowBlur = 10;
  ctx.fillText('VS', cx, crestY + blockH / 2 - w * 0.05);
  ctx.shadowBlur = 0;
  // Nombre debajo de cada escudo, en 2 líneas si hace falta.
  const nameTop = crestY + crestH + teamGap;
  ctx.font = `800 ${nameSize}px ${SHARE_CARD_FONT_STACK}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0,0,0,.6)';
  ctx.shadowBlur = 8;
  homeNameLines.forEach((line, i) => {
    ctx.fillText(line, homeCx, nameTop + nameSize * 0.57 + i * nameSize * 1.14);
  });
  awayNameLines.forEach((line, i) => {
    ctx.fillText(line, awayCx, nameTop + nameSize * 0.57 + i * nameSize * 1.14);
  });
  ctx.shadowBlur = 0;
}

// Póster deportivo 1080×1350 en canvas (13 dic 2026): misma
// organización que SportsSharePoster.jsx — la preview B (partido
// único: nombre 59px debajo de cada escudo, VS 113px entre los
// logos subido 70px, liga 42px con tracking en una línea, fecha 46px con
// tracking y lugar 42px atenuado al pie) o D · Serie completa
// (misma composición achicada parejo, juegos con fecha y hora si
// hay, cuenta atrás y pie discreto) — con la identidad de siempre.
// Sin hora/precio no se pone nada (ni «Hora por confirmar» ni
// «Precio no publicado»): esas líneas no se dibujan y el resto se
// reacomoda. El alto de los escudos se calcula con lo que ocupan
// liga, nombres, juegos y el pie anclado abajo, así nada se encima
// ni se corta aunque los nombres vayan en dos líneas.
function drawSportsSharePoster(ctx, share, assets, geo) {
  const W = 1080;
  const H = 1350;
  const series = share.kind === 'series';
  const single = share.kind === 'single-logo' ? share.single : null;
  const homeColor = single?.color || share.home?.color || '#123a6d';
  const awayColor = single ? '#1c1c22' : share.away?.color || '#7a1020';
  const grad = ctx.createLinearGradient(0, 0, W, H * 0.25);
  grad.addColorStop(0, homeColor);
  grad.addColorStop(0.52, '#0a1220');
  grad.addColorStop(1, awayColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Solo rayos sutiles (opción A): sin franjas diagonales (13 dic 2026).
  const cx = W / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const wrappedLines = (text, size, maxW, maxLines) =>
    wrapShareCardName(text, maxW, { nameSize: size, nameMaxLines: maxLines });
  const drawLines = (lines, topY, size, color, weight = 900, centerX = cx, lineH = 1.15) => {
    ctx.font = `${weight} ${size}px ${SHARE_CARD_FONT_STACK}`;
    ctx.fillStyle = color;
    lines.forEach((line, i) => {
      ctx.fillText(line, centerX, topY + size * (lineH / 2) + i * size * lineH);
    });
    return lines.length * size * lineH;
  };

  // Serie larga: todo se achica en proporción (como la vista previa).
  const games = series ? share.games : [];
  const scale = !series
    ? 1
    : games.length <= 3
      ? 1
      : games.length === 4
        ? 0.94
        : games.length === 5
          ? 0.88
          : games.length === 6
            ? 0.82
            : 0.76;
  // Tamaños de la preview B en px de 1080 (cqw × 10.8); la serie
  // usa la misma composición achicada parejo. La píldora de liga va
  // más chica (3.2cqw = 35px; serie 3.0cqw = 33px; 14 dic 2026) y en una línea: si la
  // liga es larga, la letra baja hasta que el texto medido quepa
  // con su padding dentro del 94% del ancho, como en la vista previa.
  const leagueText = String(share.league || 'Deportes').toUpperCase();
  const leaguePadX = series ? Math.round(82 * scale) : 90;
  let leagueSize = series ? Math.round(33 * scale) : 35;
  const setLeagueFont = () => {
    ctx.font = `900 ${leagueSize}px ${SHARE_CARD_FONT_STACK}`;
    ctx.letterSpacing = `${leagueSize * 0.14}px`;
  };
  setLeagueFont();
  while (leagueSize > 20 && ctx.measureText(leagueText).width + leaguePadX > W * 0.94) {
    leagueSize -= 2;
    setLeagueFont();
  }
  ctx.letterSpacing = '0px';
  const longestName = Math.max(share.home?.name?.length || 0, share.away?.name?.length || 0);
  let nameSize = Math.round(
    (series ? 50 * scale : 59) * (longestName > 24 ? 4.6 / 5.5 : longestName > 20 ? 5 / 5.5 : 1),
  );
  const vsSize = series ? Math.round(81 * scale) : 113;
  const teamGap = series ? Math.round(24 * scale) : 37;
  const vsShift = series ? Math.round(43 * scale) : 70;
  ctx.font = `900 italic ${vsSize}px ${SHARE_CARD_FONT_STACK}`;
  const vsW = ctx.measureText('VS').width;
  const padX = 49;
  const gap = 22;
  const columnW = (W - padX * 2 - gap * 2 - vsW) / 2;
  const homeCx = padX + columnW / 2;
  const awayCx = W - padX - columnW / 2;
  let homeNameLines = wrappedLines(String(share.home?.name || '').toUpperCase(), nameSize, columnW, 2);
  let awayNameLines = wrappedLines(String(share.away?.name || '').toUpperCase(), nameSize, columnW, 2);
  // Sin «…»: si un nombre no cabe en 2 líneas, la letra baja hasta
  // que quepa completo bajo su escudo.
  while (
    nameSize > 42 &&
    [...homeNameLines, ...awayNameLines].some((line) => line.includes('…'))
  ) {
    nameSize -= 2;
    homeNameLines = wrappedLines(String(share.home?.name || '').toUpperCase(), nameSize, columnW, 2);
    awayNameLines = wrappedLines(String(share.away?.name || '').toUpperCase(), nameSize, columnW, 2);
  }
  const namesH = Math.max(homeNameLines.length, awayNameLines.length) * nameSize * 1.14;

  // Pie discreto anclado abajo: fecha pequeña con tracking (partido
  // único), hora/precio solo si hay (una línea), lugar atenuado y
  // logo citymap.
  const dateSize = 46;
  const dateLines = series ? [] : wrappedLines(String(share.dateLine).toUpperCase(), dateSize, W * 0.92, 2);
  const metaText = series
    ? share.priceLine
    : [share.timeLine, share.priceLine].filter(Boolean).join(' · ');
  const metaSize = Math.round(42 * scale);
  const metaLines = metaText ? wrappedLines(metaText, metaSize, W * 0.92, 2) : [];
  const placeSize = Math.round(42 * scale);
  const placeLines = wrappedLines(`📍 ${share.placeLine}`, placeSize, W * 0.92, 2);
  const footerGap = Math.round(28 * scale);
  const footerLinesH =
    (dateLines.length ? dateLines.length * dateSize * 1.2 : 0) +
    (metaLines.length ? metaLines.length * metaSize * 1.2 : 0) +
    placeLines.length * placeSize * 1.25;
  const footerGaps =
    (dateLines.length ? footerGap : 0) +
    (metaLines.length ? footerGap : 0) +
    footerGap;
  const footerTop = geo.logo.y - footerLinesH - footerGaps;

  // Bloque de serie (cuenta atrás + juegos), medido antes de dibujar
  // para repartir el alto sin encimar ni cortar el pie.
  const countdownSize = Math.round(48 * scale);
  const rowH = Math.round(76 * scale);
  const rowGap = Math.round(17 * scale);
  const middleH = series
    ? (share.countdown ? 26 * scale + countdownSize * 1.15 : 0) +
      26 * scale +
      games.length * rowH +
      Math.max(0, games.length - 1) * rowGap
    : 0;

  const topPad = series ? Math.round(59 * scale) : 70;
  const leaguePadY = series ? Math.round(12 * scale) : 14;
  const leagueH = leagueSize * 1.15 + leaguePadY * 2;
  // Bloque de equipos centrado entre la píldora y la fecha
  // (Jonathan, 13 dic): el área va del borde inferior de la
  // píldora al inicio del pie —cuya primera línea es la fecha en
  // partido único; en serie, el pie discreto— con el mismo respiro
  // (22px = 2cqw) arriba y abajo, así el centro del bloque es el
  // punto medio exacto entre píldora y fecha.
  const areaInset = Math.round(22 * scale);
  const areaTop = topPad + leagueH + areaInset;
  const areaBottom = footerTop - areaInset;
  const desiredCrest = series ? Math.round(259 * scale) : 486;
  const crestH = Math.max(
    120,
    Math.min(desiredCrest, areaBottom - areaTop - middleH - teamGap - namesH),
  );
  const blockH = crestH + teamGap + namesH;
  const spare = Math.max(0, areaBottom - areaTop - blockH - middleH);

  // Rayos sutiles desde el centro de los escudos/VS (patrón A),
  // detrás de todo el contenido y bajo la píldora.
  drawSportsSunburst(ctx, cx, areaTop + spare / 2 + crestH / 2, Math.max(W, H) * 0.75, {
    x: 0,
    y: topPad + leagueH,
    w: W,
    h: H - topPad - leagueH,
  });

  // Liga / temporada arriba, con el tracking de la preview, en una
  // línea y sin comprimir el texto.
  setLeagueFont();
  const leagueW = Math.min(W * 0.94, ctx.measureText(leagueText).width + leaguePadX);
  ctx.fillStyle = '#f59e0b';
  roundRectPath(ctx, cx - leagueW / 2, topPad, leagueW, leagueH, leagueH / 2);
  ctx.fill();
  ctx.fillStyle = '#171106';
  ctx.fillText(leagueText, cx, topPad + leagueH / 2 + 2);
  ctx.letterSpacing = '0px';

  const crestY = areaTop + spare / 2;
  if (single) {
    // Un solo logo (Fórmula 1) en el 1080×1350: logo grande
    // centrado en el área de equipos y nombre del GP debajo; el pie
    // discreto de abajo (fecha, hora si hay, circuito) no cambia.
    const logoW = W * 0.76;
    const logoH = logoW * 0.25;
    const titleSize = 76;
    const titleLines = wrappedLines(String(share.title || '').toUpperCase(), titleSize, W * 0.88, 3);
    const gap = 65;
    const blockH = logoH + gap + titleLines.length * titleSize * 1.14;
    const blockY = areaTop + Math.max(0, (areaBottom - areaTop - blockH) / 2);
    if (assets?.homeCrest) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.55)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 16;
      drawContainImage(ctx, assets.homeCrest, cx - logoW / 2, blockY, logoW, logoH);
      ctx.restore();
    }
    ctx.shadowColor = 'rgba(0,0,0,.6)';
    ctx.shadowBlur = 8;
    drawLines(titleLines, blockY + logoH + gap, titleSize, '#FFFFFF', 800, cx, 1.14);
    ctx.shadowBlur = 0;
  }
  const drawTeam = (team, img, centerX) => {
    if (img) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.55)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 16;
      drawContainImage(ctx, img, centerX - columnW / 2, crestY, columnW, crestH);
      ctx.restore();
    } else {
      const r = Math.min(columnW, crestH) * 0.44;
      ctx.beginPath();
      ctx.arc(centerX, crestY + crestH / 2, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,.12)';
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(255,255,255,.75)';
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 ${r * 0.72}px ${SHARE_CARD_FONT_STACK}`;
      ctx.fillText(team?.initials || '?', centerX, crestY + crestH / 2);
    }
  };
  if (!single) {
    drawTeam(share.home, assets?.homeCrest, homeCx);
    drawTeam(share.away, assets?.awayCrest, awayCx);
  }
  // VS entre los logos, subido a la altura de los escudos (no en
  // un solo logo: ahí no hay VS).
  if (!single) {
  ctx.font = `900 italic ${vsSize}px ${SHARE_CARD_FONT_STACK}`;
  ctx.fillStyle = '#f59e0b';
  ctx.shadowColor = 'rgba(0,0,0,.55)';
  ctx.shadowBlur = 10;
  ctx.fillText('VS', cx, crestY + blockH / 2 - vsShift);
  ctx.shadowBlur = 0;
  // Nombre debajo de cada escudo, en 2 líneas si hace falta.
  const nameTop = crestY + crestH + teamGap;
  ctx.shadowColor = 'rgba(0,0,0,.6)';
  ctx.shadowBlur = 8;
  drawLines(homeNameLines, nameTop, nameSize, '#FFFFFF', 800, homeCx, 1.14);
  drawLines(awayNameLines, nameTop, nameSize, '#FFFFFF', 800, awayCx, 1.14);
  ctx.shadowBlur = 0;
  }
  let y = crestY + blockH;

  if (series) {
    if (share.countdown) {
      y += 26 * scale;
      drawLines(
        wrappedLines(String(share.countdown).toUpperCase(), countdownSize, W * 0.9, 1),
        y,
        countdownSize,
        '#f59e0b',
      );
      y += countdownSize * 1.15;
    }
    y += 26 * scale;
    for (const game of games) {
      ctx.fillStyle = 'rgba(255,255,255,.10)';
      roundRectPath(ctx, 65, y, W - 130, rowH, 38);
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,255,255,.22)';
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.font = `900 ${Math.round(37 * scale)}px ${SHARE_CARD_FONT_STACK}`;
      ctx.fillStyle = '#f59e0b';
      ctx.fillText(String(game.label).toUpperCase(), 113, y + rowH / 2 + 2);
      ctx.textAlign = 'center';
      ctx.font = `900 ${Math.round(43 * scale)}px ${SHARE_CARD_FONT_STACK}`;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(String(game.dateLine).toUpperCase(), cx, y + rowH / 2 + 2);
      // Sin hora de ese juego no se pone nada; la fecha queda centrada.
      if (game.timeLine) {
        ctx.textAlign = 'right';
        ctx.font = `800 ${Math.round(43 * scale)}px ${SHARE_CARD_FONT_STACK}`;
        ctx.fillText(game.timeLine, W - 113, y + rowH / 2 + 2);
        ctx.textAlign = 'center';
      }
      y += rowH + rowGap;
    }
  }

  // Pie discreto: fecha pequeña con tracking, hora/precio si hay,
  // lugar atenuado y logo.
  let fy = footerTop;
  if (dateLines.length) {
    ctx.letterSpacing = `${dateSize * 0.1}px`;
    fy += drawLines(dateLines, fy, dateSize, 'rgba(255,255,255,.95)', 700, cx, 1.2) + footerGap;
    ctx.letterSpacing = '0px';
  }
  if (metaLines.length) {
    fy += drawLines(metaLines, fy, metaSize, '#FFFFFF', 600, cx, 1.2) + footerGap;
  }
  drawLines(placeLines, fy, placeSize, 'rgba(255,255,255,.78)', 500, cx, 1.25);
  if (assets?.logoWhite) {
    ctx.drawImage(assets.logoWhite, geo.logo.x, geo.logo.y, geo.logo.w, geo.logo.h);
  }
}

export function drawEventShareCardCanvas(data, format, assets, layout) {
  const geo = layout || computeEventShareCardLayout(data, format);
  const { L, palette } = geo;
  const canvas = document.createElement('canvas');
  canvas.width = geo.width;
  canvas.height = geo.height;
  const ctx = canvas.getContext('2d');

  // Fondo degradado (oscuro en Oscura, casi blanco en Clara).
  // Póster libre no lleva fondo del tema: el fondo es negro (las
  // barras) y el póster va completo entre ellas.
  if (geo.style !== 'libre') {
    const bg = ctx.createLinearGradient(0, 0, 0, geo.height);
    bg.addColorStop(0, palette.bg[0]);
    bg.addColorStop(1, palette.bg[1]);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, geo.width, geo.height);
  }

  // Póster libre: el póster completo entre 2 barras negras delgadas
  // (arriba el logo, abajo el pie), sin nada sobre la imagen. El
  // fondo de la tarjeta es negro: las barras y lo que haya detrás del
  // póster.
  if (geo.style === 'libre') {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, geo.width, geo.height);
    const p = geo.photo;
    if (assets?.photo) {
      drawContainImage(ctx, assets.photo, p.x, p.y, p.w, p.h);
    } else if (geo.sportsShare) {
      // Deportivo sin foto: el póster B/D completo (fecha, hora,
      // lugar y precio si hay, como la ficha) entre las barras. Se
      // dibuja en su lienzo 1080×1350 trasladado al área del póster;
      // su logo al pie va en la misma posición que en Post.
      ctx.save();
      ctx.translate(p.x, p.y);
      const sportsLogoH = 38;
      const sportsLogoW = Math.round(sportsLogoH * (400 / 120));
      drawSportsSharePoster(ctx, geo.sportsShare, assets, {
        logo: { x: Math.round((1080 - sportsLogoW) / 2), y: 1350 - 54 - sportsLogoH, w: sportsLogoW, h: sportsLogoH },
      });
      ctx.restore();
    } else if (data?.sports) {
      drawSportsPoster(ctx, data.sports, assets, p.x, p.y, p.w, p.h);
    } else {
      ctx.fillStyle = palette.photoBg;
      ctx.fillRect(p.x, p.y, p.w, p.h);
      const initial = (data?.title || 'C').trim().charAt(0).toUpperCase() || 'C';
      ctx.fillStyle = palette.initial;
      ctx.font = `800 ${Math.round(Math.min(p.w, p.h) * 0.45)}px ${SHARE_CARD_FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(initial, p.x + p.w / 2, p.y + p.h / 2);
    }
    // Logotipo en blanco en la barra superior, en los dos temas.
    if (assets?.logoWhite) {
      ctx.drawImage(assets.logoWhite, geo.logo.x, geo.logo.y, geo.logo.w, geo.logo.h);
    }
    // Pie en blanco en la barra inferior, en los dos temas.
    drawShareCardFooterRow(ctx, geo.footerRow, assets);
    return canvas;
  }

  // Póster deportivo 1080×1350: la tarjeta completa es el póster
  // B/D (misma organización que SportsSharePoster.jsx).
  if (geo.sportsShare) {
    drawSportsSharePoster(ctx, geo.sportsShare, assets, geo);
    return canvas;
  }

  // Logotipo oficial: en blanco sobre fondo oscuro, recolorado a
  // oscuro (#111111, loadShareCardLogoDark) sobre fondo claro. Póster
  // libre lo lleva siempre en blanco (lo dibuja su propia rama).
  const logoImg = (geo.logoWhite ?? palette.logoWhite)
    ? assets?.logoWhite
    : assets?.logoDark;
  if (logoImg) {
    ctx.drawImage(logoImg, geo.logo.x, geo.logo.y, geo.logo.w, geo.logo.h);
  }

  // Foto (o bloque con la inicial si no hay foto). La foto va en cover
  // dentro del marco, con el desplazamiento que el usuario ajustó
  // arrastrando en la hoja (geo.photoOffset): la vista previa aplica
  // el mismo con object-position, así el PNG refleja exactamente lo
  // que se ve.
  const p = geo.photo;
  ctx.save();
  roundRectPath(ctx, p.x, p.y, p.w, p.h, p.radius);
  ctx.clip();
  if (assets?.photo) {
    drawCoverImage(ctx, assets.photo, p.x, p.y, p.w, p.h, geo.photoOffset);
  } else if (data?.sports) {
    drawSportsPoster(ctx, data.sports, assets, p.x, p.y, p.w, p.h);
  } else {
    ctx.fillStyle = palette.photoBg;
    ctx.fillRect(p.x, p.y, p.w, p.h);
    const initial = (data?.title || 'C').trim().charAt(0).toUpperCase() || 'C';
    ctx.fillStyle = palette.initial;
    ctx.font = `800 ${Math.round(L.photoMinH * 0.45)}px ${SHARE_CARD_FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initial, p.x + p.w / 2, p.y + p.h / 2);
  }
  ctx.restore();

  // Chip de categoría en versales espaciadas.
  if (geo.chip) {
    const c = geo.chip;
    ctx.font = `700 ${c.size}px ${SHARE_CARD_FONT_STACK}`;
    ctx.fillStyle = palette.muted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const w = spacedWidth(ctx, c.text, 6);
    drawSpacedText(ctx, c.text, c.x - w / 2, c.y, 6);
  }

  // Título, hasta 2 líneas.
  if (geo.title) {
    const n = geo.title;
    ctx.font = `800 ${n.size}px ${SHARE_CARD_FONT_STACK}`;
    ctx.fillStyle = palette.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    n.lines.forEach((line, i) => {
      const w = spacedWidth(ctx, line, -1);
      drawSpacedText(ctx, line, n.x - w / 2, n.y + i * n.lineH, -1);
    });
  }

  // Filas de información (fecha/hora y lugar).
  for (const row of geo.info) {
    ctx.font = `600 ${row.size}px ${SHARE_CARD_FONT_STACK}`;
    ctx.fillStyle = palette.info;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(row.text).width;
    ctx.fillText(row.text, row.x - w / 2, row.y);
  }

  // Píldora (precio).
  if (geo.pill) {
    const pill = geo.pill;
    ctx.fillStyle = palette.pillBg;
    roundRectPath(ctx, pill.x, pill.y, pill.w, pill.h, pill.h / 2);
    ctx.fill();
    ctx.font = `700 ${L.pillSize}px ${SHARE_CARD_FONT_STACK}`;
    ctx.fillStyle = palette.pillText;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const textW = ctx.measureText(pill.text).width;
    ctx.fillText(pill.text, pill.x + (pill.w - textW) / 2, pill.y + pill.h / 2);
  }

  // Pie con las 3 opciones en una fila (22 nov 2026): enlace web +
  // badges de App Store y Google Play (misma geometría que la vista
  // previa, geo.footerRow). Sin badges, la píldora con el nombre.
  drawShareCardFooterRow(ctx, geo.footerRow, assets);

  return canvas;
}

export async function renderEventShareCardCanvas(data, format) {
  const [photo, homeCrest, awayCrest, logoWhite, logoDark, badges] = await Promise.all([
    loadShareCardPhoto(data?.photoUrl),
    // Escudo del PNG al tamaño que se pinta (caja ~407×486 en el
    // 1080×1350): bucket 600, no el 1200 de una foto completa.
    loadShareCardPhoto(data?.sports?.home?.crestUrl || data?.sports?.single?.crestUrl, 600),
    loadShareCardPhoto(data?.sports?.away?.crestUrl, 600),
    loadShareCardLogoWhite(),
    loadShareCardLogoDark(),
    // Pie (22 nov 2026): los badges de App Store y Google Play.
    loadShareCardFooterBadges(),
  ]);
  // Póster libre necesita la proporción real del póster para adaptar
  // el tamaño de la tarjeta: se mide de la imagen ya cargada.
  const photoAspect =
    photo && photo.naturalWidth && photo.naturalHeight
      ? photo.naturalWidth / photo.naturalHeight
      : undefined;
  // Si la foto no cargó y hay póster deportivo, la geometría es la
  // del póster 1080×1350 (la foto elegida manda solo si carga).
  const layout = computeEventShareCardLayout(
    { ...data, photoAspect, photoUrl: photo ? data?.photoUrl : null },
    format,
  );
  return drawEventShareCardCanvas(data, format, { photo, homeCrest, awayCrest, logoWhite, logoDark, appStore: badges?.appStore || null, googlePlay: badges?.googlePlay || null }, layout);
}

// Genera el PNG de la tarjeta del evento dibujando en canvas (nada de
// DOM ni de html-to-image): lo que se descarga es lo mismo que la vista
// previa, y el guarda anti-blanco impide descargar un PNG vacío.
export async function exportEventShareCardPng(data, format) {
  const canvas = await renderEventShareCardCanvas(data, format);
  assertCanvasNotBlank(canvas);
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('empty-blob'))),
      'image/png',
    );
  });
  return blob;
}
