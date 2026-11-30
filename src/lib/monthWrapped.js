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
// Todo en fecha LOCAL (como businessAnalytics.js): una reseña de las
// 22:47 en Tepic cuenta en ese día, aunque en UTC sea el día siguiente.
import { ymdLocal } from "./businessAnalytics.js";

// Rango del mes en curso: { start, end, label, monthKey }.
// start = 'YYYY-MM-01' del mes; end = 'YYYY-MM-01' del mes siguiente
// (límite exclusivo, para comparar con created_at ISO y con fechas
// 'YYYY-MM-DD'). label = «noviembre de 2026».
export function currentMonthRange(now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return {
    start: ymdLocal(start),
    end: ymdLocal(end),
    label: start.toLocaleDateString("es-MX", { month: "long", year: "numeric" }),
    monthKey: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}`,
  };
}

// ¿La fecha 'YYYY-MM-DD' (o ISO) cae dentro del rango del mes?
export function inMonthRange(dateValue, range) {
  if (!dateValue || !range?.start || !range?.end) return false;
  const ymd = String(dateValue).slice(0, 10);
  return ymd >= range.start && ymd < range.end;
}

// ¿El evento cae en el mes? Su fecha, o su rango si dura varios días y
// cubre parte del mes (end_date sin date no cuenta: sin fecha no se
// puede ubicar en el mes).
export function eventInMonth(ev, range) {
  if (!ev?.date || !range) return false;
  if (inMonthRange(ev.date, range)) return true;
  if (!ev.end_date) return false;
  const start = String(ev.date).slice(0, 10);
  const end = String(ev.end_date).slice(0, 10);
  return start < range.end && end >= range.start;
}

const VISITED_RESERVATION_STATUSES = new Set(["confirmed", "completed"]);

// Negocios distintos visitados este mes: reservaciones con fecha ya
// pasada y estado confirmado/completado + negocios reseñados en el mes.
// `todayYMD` es hoy en fecha local ('YYYY-MM-DD'); una reservación de
// hoy sí cuenta (ya es el día de la visita).
export function visitedBizIds({ reservations, reviews, range, todayYMD }) {
  const out = new Set();
  const today = todayYMD || ymdLocal(new Date());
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
  const todayYMD = ymdLocal(now);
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
