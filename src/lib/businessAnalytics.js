// Actividad de un negocio (detalle del panel de admin): periodos y
// agrupación de la gráfica.
//
// Todo en fecha LOCAL (como la gráfica actual): una vista de las 22:47
// en Tepic cuenta en ese día, aunque en UTC sea el día siguiente. Las
// filas sin created_at se ignoran, igual que hoy.
//
// Periodos: últimos 7 días, últimos 30 días, este mes, mes anterior y
// todo el tiempo. En 7 días la gráfica agrupa por día (4 barras por
// día, como hasta ahora); en periodos más largos agrupa por día con
// una sola barra apilada por tipo, y en "todo el tiempo" agrupa por
// mes. Así caben 30 días en el teléfono sin desplazamiento lateral.

export const ANALYTICS_PERIODS = [
  { id: "7", label: "Últimos 7 días", short: "7 días" },
  { id: "30", label: "Últimos 30 días", short: "30 días" },
  { id: "90", label: "Últimos 90 días", short: "90 días" },
  { id: "month", label: "Este mes", short: "Este mes" },
  { id: "prevMonth", label: "Mes anterior", short: "Mes anterior" },
  { id: "all", label: "Todo el tiempo", short: "Todo" },
];

// Periodos del Resumen general del admin: 7/30/90 días y todo el tiempo
// (sin "Este mes" ni "Mes anterior", que son del detalle de actividad).
export const DASHBOARD_ANALYTICS_PERIODS = ["7", "30", "90", "all"];

// Tipos que la gráfica y las tarjetas cuentan. "view_event" (vistas de
// evento) no es actividad del negocio y queda fuera, como hasta ahora.
export const ANALYTICS_COUNTED_TYPES = ["view", "phone", "whatsapp", "menu_order", "maps", "website"];

// Visitas a eventos: el conteo arranca el 10 dic 2026, cuando Jonathan
// pidió contarlas. Las filas view_event anteriores (solo eventos con
// negocio, sin event_id) no se mezclan: quedan fuera por fecha local.
export const EVENT_VIEWS_START_YMD = "2026-12-10";

// Filas view_event desde el inicio del conteo, dentro del periodo.
export function eventViewsInPeriod(rows, period, now = new Date()) {
  return analyticsInPeriod(rows, period, now).filter(
    (a) => a?.event_type === "view_event" && a?.created_at && ymdLocal(new Date(a.created_at)) >= EVENT_VIEWS_START_YMD
  );
}

// Conteo de visitas a eventos en el periodo elegido.
export function countEventViews(rows, period, now = new Date()) {
  return eventViewsInPeriod(rows, period, now).length;
}

// Visitas a eventos en las últimas 24 horas (ventana móvil, no día
// calendario), también desde el inicio del conteo.
export function countEventViewsLast24h(rows, now = new Date()) {
  const since = now.getTime() - 24 * 60 * 60 * 1000;
  return (rows || []).filter((a) => {
    if (a?.event_type !== "view_event" || !a?.created_at) return false;
    const t = new Date(a.created_at).getTime();
    if (!Number.isFinite(t) || t < since || t > now.getTime()) return false;
    return ymdLocal(new Date(a.created_at)) >= EVENT_VIEWS_START_YMD;
  }).length;
}

export function ymdLocal(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function monthLabel(d) {
  return d.toLocaleDateString("es-MX", { month: "long", year: "numeric" });
}

function addDays(d, n) {
  const c = new Date(d);
  c.setDate(c.getDate() + n);
  return c;
}

// Rango del periodo: { startYMD, endYMD, label, chartLabel }.
// startYMD null = sin inicio (todo el tiempo). label es la frase para
// las tarjetas ("noviembre de 2026"); chartLabel, para el título de la
// gráfica ("en noviembre de 2026").
export function analyticsPeriodRange(period, now = new Date()) {
  const today = ymdLocal(now);
  if (period === "30") {
    return { startYMD: ymdLocal(addDays(now, -29)), endYMD: today, label: "Últimos 30 días", chartLabel: "últimos 30 días" };
  }
  if (period === "90") {
    // -90 (no -89 como 7/30): el inicio coincide con el corte de la
    // carga del admin (ADMIN_ANALYTICS_DAYS = 90, medianoche local),
    // así el pill "90 días" muestra lo mismo que mostraba el resumen
    // antes (3.999 vistas) y la carga cubre el periodo exacto.
    return { startYMD: ymdLocal(addDays(now, -90)), endYMD: today, label: "Últimos 90 días", chartLabel: "últimos 90 días" };
  }
  if (period === "month") {
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    return { startYMD: ymdLocal(first), endYMD: today, label: monthLabel(now), chartLabel: `en ${monthLabel(now)}` };
  }
  if (period === "prevMonth") {
    const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const last = new Date(now.getFullYear(), now.getMonth(), 0);
    return { startYMD: ymdLocal(first), endYMD: ymdLocal(last), label: monthLabel(first), chartLabel: `en ${monthLabel(first)}` };
  }
  if (period === "all") {
    return { startYMD: null, endYMD: today, label: "Todo el tiempo", chartLabel: "por mes" };
  }
  return { startYMD: ymdLocal(addDays(now, -6)), endYMD: today, label: "Últimos 7 días", chartLabel: "últimos 7 días" };
}

function inRangeYMD(ymd, range) {
  if (!ymd) return false;
  if (range.startYMD && ymd < range.startYMD) return false;
  if (ymd > range.endYMD) return false;
  return true;
}

// Filas de analytics dentro del periodo (fecha local).
export function analyticsInPeriod(rows, period, now = new Date()) {
  const range = analyticsPeriodRange(period, now);
  return (rows || []).filter((a) => {
    if (!a?.created_at) return false;
    return inRangeYMD(ymdLocal(new Date(a.created_at)), range);
  });
}

// Conteo por tipo dentro de unas filas (los no contados van a 0).
export function countAnalyticsByType(rows) {
  const out = {};
  for (const t of ANALYTICS_COUNTED_TYPES) out[t] = 0;
  for (const a of rows || []) {
    if (a?.event_type in out) out[a.event_type] += 1;
  }
  return out;
}

// Actividad de negocios (lista del admin, rediseño premium 10 dic 2026):
// por negocio, en una sola pasada: total del periodo con el mismo
// criterio que hoy (los 6 tipos contados; `view_event` queda fuera),
// desglose por tipo y total de las últimas 24 horas (ventana móvil,
// mismo criterio). Las filas sin created_at cuentan en el periodo «todo
// el tiempo» como hasta ahora, pero nunca en las últimas 24 h.
export function activityByBiz(rows, cutoffISO = null, now = new Date()) {
  const out = {};
  const since24h = now.getTime() - 24 * 60 * 60 * 1000;
  const nowMs = now.getTime();
  for (const a of rows || []) {
    if (!a?.biz_id) continue;
    if (!ANALYTICS_COUNTED_TYPES.includes(a?.event_type)) continue;
    if (cutoffISO && !(a.created_at && a.created_at >= cutoffISO)) continue;
    const b = (out[a.biz_id] ||= {
      total: 0,
      breakdown: { view: 0, phone: 0, whatsapp: 0, menu_order: 0, maps: 0, website: 0 },
      last24h: 0,
    });
    b.total += 1;
    b.breakdown[a.event_type] += 1;
    if (a.created_at) {
      const t = new Date(a.created_at).getTime();
      if (Number.isFinite(t) && t >= since24h && t <= nowMs) b.last24h += 1;
    }
  }
  return out;
}

function emptyBucket(key, label) {
  return { key, label, vistas: 0, llamadas: 0, whatsapp: 0, pedidos: 0, total: 0 };
}

function fillBucket(bucket, row) {
  if (row.event_type === "view") bucket.vistas += 1;
  else if (row.event_type === "phone") bucket.llamadas += 1;
  else if (row.event_type === "whatsapp") bucket.whatsapp += 1;
  else if (row.event_type === "menu_order") bucket.pedidos += 1;
  bucket.total = bucket.vistas + bucket.llamadas + bucket.whatsapp + bucket.pedidos;
  return bucket;
}

// Cubetas de la gráfica para el periodo: por día (7, 30, este mes,
// mes anterior) o por mes (todo el tiempo). La etiqueta es "mié 18"
// en 7 días, solo el número de día en periodos largos, y "oct 2026"
// por mes.
export function analyticsBuckets(rows, period, now = new Date()) {
  const range = analyticsPeriodRange(period, now);
  const inPeriod = analyticsInPeriod(rows, period, now);
  if (period === "all") {
    const months = new Map();
    // De corrido desde el primer mes con datos hasta el mes actual,
    // para que los meses sin nada se vean como hueco.
    let first = null;
    for (const a of inPeriod) {
      const d = new Date(a.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (!first || key < first) first = key;
    }
    if (!first) return [];
    const [fy, fm] = first.split("-").map(Number);
    const cursor = new Date(fy, fm - 1, 1);
    const last = new Date(now.getFullYear(), now.getMonth(), 1);
    while (cursor <= last) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`;
      months.set(key, emptyBucket(key, cursor.toLocaleDateString("es-MX", { month: "short", year: "numeric" })));
      cursor.setMonth(cursor.getMonth() + 1);
      if (months.size > 24) break;
    }
    for (const a of inPeriod) {
      const d = new Date(a.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (months.has(key)) fillBucket(months.get(key), a);
    }
    return [...months.values()];
  }
  const days = new Map();
  const start = new Date(`${range.startYMD}T12:00:00`);
  const end = new Date(`${range.endYMD}T12:00:00`);
  const longLabels = period !== "7";
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const key = ymdLocal(d);
    const label = longLabels
      ? String(d.getDate())
      : d.toLocaleDateString("es-MX", { weekday: "short", day: "numeric" });
    days.set(key, emptyBucket(key, label));
  }
  for (const a of inPeriod) {
    const key = ymdLocal(new Date(a.created_at));
    if (days.has(key)) fillBucket(days.get(key), a);
  }
  return [...days.values()];
}
