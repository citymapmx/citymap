// Tarjeta para compartir el EVENTO (PR #152): lo mismo que la tarjeta
// de los negocios (PRs #142–#147) pero con los datos del evento.
// Desde el 10 dic 2026 (Jonathan, versión imagen completa): la tarjeta
// ya no lleva los 5 estilos por tipo (festival/editorial/boleto/
// experiencias/agenda) ni título, fecha, recinto o precio encima —
// solo el logotipo arriba, el póster COMPLETO sin recorte y el pie con
// la web + los botones de apps; el hueco que deja el póster se rellena
// con el mismo póster difuminado. buildEventShareCardData sigue
// calculando el estilo y el precio, pero el layout ya no los usa.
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
// salía transparente, PR #143), la foto completa con su capa
// difuminada detrás, el guarda anti-blanco y los helpers de
// medición/dibujo. Sin foto la tarjeta usa el bloque degradado con la
// inicial, nunca una tarjeta en blanco ni un hueco roto.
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
import { eventUrl, eventShortSlug } from './eventUrls.js';
import {
  SHARE_CARD_FORMATS,
  SHARE_CARD_FONT_STACK,
  computeShareCardFooterRow,
  drawShareCardFooterRow,
  loadShareCardFooterBadges,
  measureShareCardText,
  loadShareCardPhoto,
  loadShareCardLogoWhite,
  loadShareCardLogoDark,
  drawCoverImage,
  drawContainImage,
  roundRectPath,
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
  festival: { id: 'festival', label: 'Festival' },
  editorial: { id: 'editorial', label: 'Editorial' },
  boleto: { id: 'boleto', label: 'Boleto' },
  experiencias: { id: 'experiencias', label: 'Experiencias' },
  agenda: { id: 'agenda', label: 'Agenda' },
};

// Tema de la tarjeta (10 nov 2026, Jonathan): Oscura (la de siempre,
// fondo oscuro) y Clara (fondo blanco, texto oscuro, como la Clara de
// las tarjetas de negocios). El tema viaja en `data.theme` ('oscura'
// por defecto) y lo elige el usuario en la hoja de compartir; el estilo
// por categoría (festival/editorial/boleto/…) sigue siendo automático.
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
    barcodeBg: '#FFFFFF',
    barcodeBar: '#111111',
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
    barcodeBg: '#111111',
    barcodeBar: '#FFFFFF',
    footMuted: '#6B7280',
    footBold: '#111111',
  },
};
export function resolveEventShareCardTheme(value) {
  const id = String(value || '').trim().toLowerCase();
  return EVENT_SHARE_CARD_THEMES[id] || EVENT_SHARE_CARD_THEMES.oscura;
}

// Geometría de la tarjeta de evento, por formato. Reutiliza las medidas
// La geometría de la tarjeta de evento: su propia base (pad, logo,
// foto mínima, radio, categoría, píldoras y pie) y las medidas propias
// del evento: título (más grande y en mayúsculas en festival),
// subtítulo, filas de información (fecha/hora y lugar) y la tira del
// código de barras.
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
    // Versión imagen completa (10 dic 2026): la foto es el único
    // bloque entre el logo y el pie, así que su alto real (1616 en
    // Historia, 1110 en Post) queda muy por encima de este mínimo; el
    // mínimo solo protege el caso sin foto. Las medidas de texto
    // (titleSize, subSize, infoSize, pillSize, barcodeH…) ya no se
    // usan, pero se conservan para no tocar la forma del layout.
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
    barcodeH: 120,
    barcodeGap: 30,
    barcodePadX: 28,
    barcodePadY: 18,
  },
  // Post VERTICAL 1080×1350 (25 nov 2026, Jonathan): sustituye al
  // cuadrado 1080×1080 (que volvió tras quitarse en el #183, el 11 nov
  // 2026). La descripción NO va en Post (para ahorrar espacio):
  // computeEventShareCardLayout no produce subtítulo en este formato,
  // así que subSize/subGap no se usan aquí; la foto crece y se come ese
  // espacio. La categoría TAMPOCO va en Post (11 nov 2026, Jonathan:
  // para ahorrar espacio): el chip no se produce en este formato y la
  // foto crece también ese hueco (catGap + catSize). Con el alto nuevo
  // la foto crece sola (computeEventShareCardLayout la estira hasta
  // comerse el espacio libre): con título a 2 líneas queda en ~734 px.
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
    barcodeH: 96,
    barcodeGap: 24,
    barcodePadX: 24,
    barcodePadY: 16,
  },
};

// ─── Estilo por tipo de evento ───

// La categoría en la base viene con mayúsculas, espacios de más y
// tildes («Concierto », «Conferencia », «Exposición»): se normaliza
// antes de comparar para que el estilo no dependa de cómo se escribió.
function normalizeCategory(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function eventShareCardStyle(event) {
  const cat = normalizeCategory(event?.event_category || event?.category);
  if (cat.startsWith('concierto')) return 'festival';
  if (cat.includes('feria')) return 'boleto';
  if (cat.includes('festival')) return 'festival';
  if (
    cat.includes('cata') ||
    cat.includes('clase de cocina') ||
    cat.includes('cocina') ||
    cat.includes('gastronom') ||
    cat.startsWith('experiencia') ||
    cat.includes('taller de cocina')
  ) {
    return 'experiencias';
  }
  if (
    cat.includes('mercado') ||
    cat.startsWith('conferencia') ||
    cat.startsWith('congreso') ||
    cat.includes('convencion') ||
    cat.includes('taller')
  ) {
    return 'agenda';
  }
  return 'editorial';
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

export function buildEventShareCardData(event, { cityName = '' } = {}) {
  const style = eventShareCardStyle(event);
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
  // La feria lleva el rango de fechas; los demás, fecha + hora.
  const dateLine = style === 'boleto' ? dateRangeText : dateText;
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

export function eventShareCardFileName(event, format) {
  const slug = eventShortSlug(event) || createSlug(event?.title || 'evento');
  // En Post el archivo lleva el sufijo -post para no pisar el de
  // Historia al descargar los dos.
  const suffix = format?.id === 'post' ? '-post' : '';
  return `citymap-evento-${slug}${suffix}.png`;
}

// ─── Código de barras decorativo (estilo boleto) ───

// Barras deterministas a partir del slug: el mismo evento siempre
// dibuja el mismo código en la vista previa y en el PNG. No es un
// código real (no se escanea): es la tira decorativa de la imagen de
// Jonathan. Las x/w salen ya escaladas al ancho interior de la tira.
function barcodeSeed(slug) {
  let h = 2166136261 >>> 0;
  for (const ch of String(slug || 'evento')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0 || 1;
}

export function eventBarcodeBars(slug, innerW, count = 30) {
  let seed = barcodeSeed(slug);
  const next = () => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return seed / 4294967296;
  };
  const raw = [];
  let total = 0;
  for (let i = 0; i < count; i++) {
    const w = 2 + Math.floor(next() * 4);
    const gap = 2 + Math.floor(next() * 3);
    raw.push({ w, gap });
    total += w + gap;
  }
  total -= raw[raw.length - 1].gap;
  const scale = innerW / Math.max(total, 1);
  const bars = [];
  let x = 0;
  for (const b of raw) {
    const w = Math.max(2, b.w * scale);
    bars.push({ x, w: Math.min(w, Math.max(2, innerW - x)) });
    x += w + Math.max(2, b.gap * scale);
    if (x >= innerW) break;
  }
  return bars;
}

// ─── Medición de texto ───

// Parte un texto en líneas (máximo maxLines, con … si sobra), con la
// misma medición que usa el canvas.
export function wrapShareCardLines(text, maxW, size, weight, maxLines) {
  const words = String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let i = 0;
  while (i < words.length && lines.length < maxLines) {
    const isLast = lines.length === maxLines - 1;
    let line = words[i];
    i += 1;
    while (i < words.length) {
      const test = `${line} ${words[i]}`;
      if (measureShareCardText(test, size, weight) > maxW) break;
      line = test;
      i += 1;
    }
    if (
      measureShareCardText(line, size, weight) > maxW ||
      (isLast && i < words.length)
    ) {
      let t = line;
      while (t.length > 1 && measureShareCardText(`${t}…`, size, weight) > maxW) {
        t = t.slice(0, -1).trimEnd();
      }
      line = `${t}…`;
    }
    lines.push(line);
  }
  return lines;
}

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

// ─── Geometría (vista previa y canvas dibujan lo mismo) ───

// Versión imagen completa (10 dic 2026, Jonathan): la foto ocupa TODO
// el espacio entre el logo y el pie — sin chip, título, subtítulo,
// filas de información, píldora ni código de barras. El estilo por
// tipo (festival/editorial/boleto/…) ya no afecta al diseño:
// buildEventShareCardData lo sigue calculando (y los tests de datos
// siguen afirmándolo), pero el layout no lo usa. La foto es el único
// bloque flexible: su alto es todo lo que sobra tras reservar logo y
// pie, con photoMinH como mínimo — por eso nunca queda hueco vacío.
export function computeEventShareCardLayout(data, format) {
  const f = format || SHARE_CARD_FORMATS.story;
  const L = EVENT_SHARE_CARD_LAYOUT[f.id] || EVENT_SHARE_CARD_LAYOUT.story;
  const W = f.width;
  const H = f.height;
  const maxW = W - L.pad * 2;
  const style = data?.style || 'editorial';
  const theme = resolveEventShareCardTheme(data?.theme);
  const palette = EVENT_SHARE_CARD_THEME_COLORS[theme.id];

  const logoW = Math.round(L.logoH * (400 / 120));
  const logo = { x: Math.round((W - logoW) / 2), y: L.pad, w: logoW, h: L.logoH };

  const footBlock = L.footGap + L.footSize;
  const photoH = Math.max(
    L.photoMinH,
    H - L.pad * 2 - (L.logoH + L.logoGap) - footBlock,
  );
  const photo = { x: L.pad, y: L.pad + L.logoH + L.logoGap, w: maxW, h: photoH, radius: L.photoRadius };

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
    // firstGap es el hueco del primer bloque tras la foto: aquí el
    // único bloque tras la foto es el pie, así que es footGap. La
    // plantilla lo aplica tal cual, así vista previa y canvas coinciden.
    firstGap: L.footGap,
    chip: null,
    title: null,
    subtitle: null,
    info: [],
    pill: null,
    barcode: null,
    footer,
    footerRow,
  };
}

// ─── Dibujo en canvas ───

export function drawEventShareCardCanvas(data, format, assets, layout) {
  const geo = layout || computeEventShareCardLayout(data, format);
  const { L, palette } = geo;
  const canvas = document.createElement('canvas');
  canvas.width = geo.width;
  canvas.height = geo.height;
  const ctx = canvas.getContext('2d');

  // Fondo degradado (oscuro en Oscura, casi blanco en Clara).
  const bg = ctx.createLinearGradient(0, 0, 0, geo.height);
  bg.addColorStop(0, palette.bg[0]);
  bg.addColorStop(1, palette.bg[1]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, geo.width, geo.height);

  // Logotipo oficial: en blanco sobre fondo oscuro, recolorado a
  // oscuro (#111111, loadShareCardLogoDark) sobre fondo claro.
  const logoImg = palette.logoWhite ? assets?.logoWhite : assets?.logoDark;
  if (logoImg) {
    ctx.drawImage(logoImg, geo.logo.x, geo.logo.y, geo.logo.w, geo.logo.h);
  }

  // Foto (o bloque con la inicial si no hay foto). Versión imagen
  // completa (10 dic 2026, Jonathan): dos capas dentro del mismo
  // marco redondeado — abajo el mismo póster en cover, ampliado y
  // difuminado para rellenar el hueco que deja el póster completo, y
  // encima el póster nítido contenido (contain), centrado, sin
  // recorte. Mismos valores que el ejemplo aprobado: blur 26 px,
  // saturate 1.3 y brightness .62 en Oscura; saturate 1.15 y
  // brightness 1.55 en Clara; velo rgba(8,8,10,.18) / rgba(255,255,255,.22).
  // ctx.filter no existe en navegadores viejos: la asignación se
  // ignora y el cover sin blur sigue rellenando (degradación aceptable).
  const p = geo.photo;
  ctx.save();
  roundRectPath(ctx, p.x, p.y, p.w, p.h, p.radius);
  ctx.clip();
  if (assets?.photo) {
    ctx.save();
    ctx.filter = palette.logoWhite
      ? 'blur(26px) saturate(1.3) brightness(0.62)'
      : 'blur(26px) saturate(1.15) brightness(1.55)';
    // El cover ampliado 1.25× centrado: la ampliación evita que el
    // blur deje bordes transparentes en el marco.
    drawCoverImage(ctx, assets.photo, p.x - p.w * 0.125, p.y - p.h * 0.125, p.w * 1.25, p.h * 1.25);
    ctx.restore();
    ctx.fillStyle = palette.logoWhite ? 'rgba(8,8,10,0.18)' : 'rgba(255,255,255,0.22)';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    drawContainImage(ctx, assets.photo, p.x, p.y, p.w, p.h);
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
  ctx.restore();

  // Sin chip, título, subtítulo, información, píldora ni código de
  // barras: la tarjeta es solo logo, foto completa y pie.

  // Pie con las 3 opciones en una fila (22 nov 2026): enlace web +
  // badges de App Store y Google Play (misma geometría que la vista
  // previa, geo.footerRow). Sin badges, la píldora con el nombre.
  drawShareCardFooterRow(ctx, geo.footerRow, assets);

  return canvas;
}

export async function renderEventShareCardCanvas(data, format) {
  const [photo, logoWhite, logoDark, badges] = await Promise.all([
    loadShareCardPhoto(data?.photoUrl),
    loadShareCardLogoWhite(),
    loadShareCardLogoDark(),
    // Pie (22 nov 2026): los badges de App Store y Google Play.
    loadShareCardFooterBadges(),
  ]);
  const layout = computeEventShareCardLayout(data, format);
  return drawEventShareCardCanvas(data, format, { photo, logoWhite, logoDark, appStore: badges?.appStore || null, googlePlay: badges?.googlePlay || null }, layout);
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
