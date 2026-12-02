// «Tu mes en CityMap» (P2, 29 nov 2026, elegido por Jonathan): tarjeta-
// resumen del mes en curso, estilo Wrapped, en Mi Perfil. SOLO datos
// reales del usuario; si un dato no existe o no se puede verificar, su
// bloque no se muestra — nunca se inventa una cifra.
//
// Fuentes reales (cada una con su fecha, para poder decir «este mes»):
// - Lugares visitados: negocios distintos de (a) reservaciones del mes
//   con fecha ya pasada y estado confirmado/completado, y (b) negocios
//   reseñados en el mes. Las reservaciones futuras NO cuentan como
//   visitadas; las pendientes, canceladas, eliminadas o no-asistidas
//   tampoco. Las reseñas de experiencias (tours) cuentan como reseña
//   escrita, pero no como lugar visitado (no son un negocio).
// - Eventos guardados: eventos guardados por el usuario cuya fecha cae
//   en el mes (incluye los de varios días que cubren el mes). NO hay
//   dato de asistencia (no existe check-in: propuesta diferida), así que
//   no se muestra ningún número de «asistidos».
// - Reseñas escritas: reseñas del usuario creadas en el mes (negocios
//   y experiencias).
// - Categorías favoritas: las 3 más repetidas entre sus favoritos
//   actuales (subcategory, o category si no hay). No tienen fecha, así
//   que se presentan como favoritas en general, sin decir «este mes».
// - analytics NO sirve para esto: sus filas no llevan user_id (son
//   actividad del negocio, anónima), así que no se puede atribuir una
//   visita al usuario.
//
// Todo en fecha LOCAL de la ciudad (America/Mexico_City), NUNCA en UTC ni
// en la fecha del dispositivo: una reseña de las 22:47 en Tepic cuenta en
// ese día, aunque en UTC sea el día siguiente (y una del 1º a las 02:00
// local NO cae en el mes anterior, como pasaba cortando el ISO a UTC).
// E-B, auditoría de secciones, 1 dic 2026: la atribución de mes de las
// reseñas era por fecha UTC y las ~6 h del cambio de mes caían en el mes
// equivocado. La zona es fija (la ciudad es México) aunque el teléfono
// esté en otro huso horario.
export const MX_TIME_ZONE = "America/Mexico_City";

const MONTH_NAMES_ES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

// Partes (año, mes, día, hora, minuto, segundo) de un instante en la zona.
function partsInTimeZone(instant, timeZone) {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = {};
  for (const p of dtf.formatToParts(instant)) {
    if (p.type !== "literal") parts[p.type] = Number(p.value);
  }
  return parts;
}

// Desfase de la zona en un instante, en ms (local − UTC). Para
// Mexico_City es −6 h; el signo se maneja solo.
function tzOffsetMs(instant, timeZone) {
  const p = partsInTimeZone(instant, timeZone);
  const asUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUTC - Math.floor(instant.getTime() / 1000) * 1000;
}

// Instante UTC de la medianoche local de una fecha civil en la zona.
function localMidnightUTC(year, monthIndex, day, timeZone) {
  const wallAsUTC = Date.UTC(year, monthIndex, day);
  return new Date(wallAsUTC - tzOffsetMs(new Date(wallAsUTC), timeZone));
}

// Fecha local `YYYY-MM-DD` de un valor. Las fechas civiles (`YYYY-MM-DD`,
// como `date`/`end_date` de eventos) ya son locales y se devuelven tal
// cual; los ISO con hora (`created_at`) se convierten a la zona.
export function localYMD(dateValue) {
  if (!dateValue) return "";
  const s = String(dateValue);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s.slice(0, 10);
  const p = partsInTimeZone(d, MX_TIME_ZONE);
  const mm = String(p.month).padStart(2, "0");
  const dd = String(p.day).padStart(2, "0");
  return `${p.year}-${mm}-${dd}`;
}

// Rango del mes en curso: { start, end, startISO, endISO, label, monthKey }.
// start = 'YYYY-MM-01' del mes; end = 'YYYY-MM-01' del mes siguiente
// (límite exclusivo, para comparar con created_at ISO y con fechas
// 'YYYY-MM-DD'). startISO/endISO = los mismos límites como instantes UTC
// (la medianoche local del 1º en Mexico_City), para las consultas a la
// base: con UTC la ventana empezaba a las 18:00 del día anterior en hora
// local y metía reseñas del mes pasado. label = «noviembre de 2026».
export function currentMonthRange(now = new Date()) {
  const p = partsInTimeZone(now, MX_TIME_ZONE);
  const y = p.year;
  const m = p.month; // 1..12
  const mm = String(m).padStart(2, "0");
  const start = `${y}-${mm}-01`;
  const next = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 };
  const end = `${next.y}-${String(next.m).padStart(2, "0")}-01`;
  return {
    start,
    end,
    startISO: localMidnightUTC(y, m - 1, 1, MX_TIME_ZONE).toISOString(),
    endISO: localMidnightUTC(next.y, next.m - 1, 1, MX_TIME_ZONE).toISOString(),
    label: `${MONTH_NAMES_ES[m - 1]} de ${y}`,
    monthKey: `${y}-${mm}`,
  };
}

// ¿La fecha 'YYYY-MM-DD' (o ISO) cae dentro del rango del mes? La
// comparación es por fecha LOCAL (America/Mexico_City), no por la fecha
// UTC del ISO.
export function inMonthRange(dateValue, range) {
  if (!dateValue || !range?.start || !range?.end) return false;
  const ymd = localYMD(dateValue);
  return Boolean(ymd) && ymd >= range.start && ymd < range.end;
}

// ¿El evento cae en el mes? Su fecha, o su rango si dura varios días y
// cubre parte del mes (end_date sin date no cuenta: sin fecha no se
// puede ubicar en el mes).
export function eventInMonth(ev, range) {
  if (!ev?.date || !range) return false;
  if (inMonthRange(ev.date, range)) return true;
  if (!ev.end_date) return false;
  const start = localYMD(ev.date);
  const end = localYMD(ev.end_date);
  return start < range.end && end >= range.start;
}

const VISITED_RESERVATION_STATUSES = new Set(["confirmed", "completed"]);

// Negocios distintos visitados este mes: reservaciones con fecha ya
// pasada y estado confirmado/completado + negocios reseñados en el mes.
// `todayYMD` es hoy en fecha local ('YYYY-MM-DD'); una reservación de
// hoy sí cuenta (ya es el día de la visita).
export function visitedBizIds({ reservations, reviews, range, todayYMD }) {
  const out = new Set();
  const today = todayYMD || localYMD(new Date());
  for (const r of reservations || []) {
    if (!r?.biz_id || !r?.date) continue;
    if (!VISITED_RESERVATION_STATUSES.has(r.status)) continue;
    if (!inMonthRange(r.date, range)) continue;
    if (String(r.date).slice(0, 10) > today) continue;
    out.add(r.biz_id);
  }
  for (const r of reviews || []) {
    if (!r?.biz_id || !r?.created_at) continue;
    if (!inMonthRange(r.created_at, range)) continue;
    out.add(r.biz_id);
  }
  return [...out];
}

// Top 3 categorías entre los favoritos actuales: subcategoría primero,
// categoría después. Empates en orden alfabético (determinista).
export function topFavoriteCategories(favIds, businesses, limit = 3) {
  const counts = new Map();
  const byId = new Map((businesses || []).map((b) => [b?.id, b]));
  for (const id of favIds || []) {
    const b = byId.get(id);
    if (!b) continue;
    const cat = (b.subcategory || b.category || b.type || "").trim();
    if (!cat) continue;
    counts.set(cat, (counts.get(cat) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"))
    .slice(0, limit)
    .map(([name, count]) => ({ name, count }));
}

// El resumen del mes. Cada fuente puede venir como null (no se pudo
// verificar: la consulta falló) — ese bloque queda marcado como no
// disponible y el componente lo esconde. Un arreglo vacío es un dato
// real: cero, y su bloque también se esconde (sin datos no se muestra).
// hasData: hay al menos un bloque con algo que mostrar.
export function buildMonthSummary({ reservations, reviews, savedEvents, favorites, businesses, now = new Date() }) {
  const range = currentMonthRange(now);
  const todayYMD = localYMD(now);
  const visited = visitedBizIds({ reservations: reservations || [], reviews: reviews || [], range, todayYMD });
  const savedInMonth = (savedEvents || []).filter((ev) => eventInMonth(ev, range));
  const reviewsInMonth = (reviews || []).filter((r) => r?.created_at && inMonthRange(r.created_at, range));
  const topCategories = topFavoriteCategories(favorites, businesses);
  const visitedCount = visited.length;
  const savedEventsCount = savedInMonth.length;
  const reviewsCount = reviewsInMonth.length;
  return {
    monthLabel: range.label,
    monthKey: range.monthKey,
    visitedCount,
    savedEventsCount,
    reviewsCount,
    topCategories,
    reservationsAvailable: reservations !== null && reservations !== undefined,
    reviewsAvailable: reviews !== null && reviews !== undefined,
    hasData: visitedCount > 0 || savedEventsCount > 0 || reviewsCount > 0 || topCategories.length > 0,
  };
}

// Texto para compartir: solo los bloques con datos reales, con el mes.
// null si no hay nada que compartir (el botón no se muestra).
export function buildMonthShareText(summary) {
  if (!summary?.hasData) return null;
  const parts = [];
  if (summary.visitedCount > 0) parts.push(`${summary.visitedCount} ${summary.visitedCount === 1 ? "lugar visitado" : "lugares visitados"}`);
  if (summary.savedEventsCount > 0) parts.push(`${summary.savedEventsCount} ${summary.savedEventsCount === 1 ? "evento guardado" : "eventos guardados"}`);
  if (summary.reviewsCount > 0) parts.push(`${summary.reviewsCount} ${summary.reviewsCount === 1 ? "reseña escrita" : "reseñas escritas"}`);
  if (parts.length === 0 && summary.topCategories.length === 0) return null;
  let text = `Mi mes en CityMap — ${summary.monthLabel}: ${parts.join(" · ")}`;
  if (summary.topCategories.length > 0) {
    text += `. Mis categorías favoritas: ${summary.topCategories.map((c) => c.name).join(", ")}`;
  }
  return `${text}.`;
}
