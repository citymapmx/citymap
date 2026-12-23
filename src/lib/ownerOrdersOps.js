// Operación diaria + registro semanal e historial del panel del
// negocio (14 dic 2026, Jonathan, tanda A+B): funciones puras sobre
// los menu_orders reales ya cargados, sin backend nuevo.
//
// A. Operación: abrir en «Nuevo», día limpio (hoy + pendientes de
//    días anteriores arrastrados y marcados, nada se borra), cola de
//    activos del más viejo al más nuevo (KDS) y cronómetro por
//    pedido activo con color por rangos.
// B. Semana (lunes a domingo, hora de la ciudad): totales por día,
//    mejor día, top productos, horas pico, desgloses, cancelados
//    aparte y comparación contra la semana anterior. Historial
//    buscable por folio/cliente/teléfono con filtro de fecha.
//
// Ventas y conteos de pedidos excluyen cancelados en todo (igual que
// el corte): los cancelados se reportan aparte, nunca inflan.

import {
  formatOrderMoney, localDateKey, normalizeCustomerPhone, orderReference,
  realOrderFolio, summarizeOrderCollection, visibleOrderStatus,
} from './menuOrders.js';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Flujo de cocina (20 dic 2026): activo es Nuevo, Preparando o
// Listo; entregado/cancelado ya cerraron.
export const ACTIVE_ORDER_STATUSES = ['nuevo', 'en_preparacion', 'listo'];
export const isActiveOrder = (order) => !!order && !order.deleted
  && ACTIVE_ORDER_STATUSES.includes(visibleOrderStatus(order.status));

const createdMs = (order) => new Date(order?.created_at || '').getTime();

// ── Fechas por clave local (YYYY-MM-DD) ──────────────────────────
// La aritmética de días se hace sobre la clave ya convertida a la
// zona de la ciudad, en UTC al mediodía: sin saltos por horario de
// verano ni por la zona del teléfono.
export function dateKeyToUtcNoon(dateKey) {
  const [y, m, d] = String(dateKey || '').split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(Date.UTC(y, m - 1, d, 12));
}

export function addDaysToDateKey(dateKey, days) {
  const base = dateKeyToUtcNoon(dateKey);
  if (!base) return '';
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export function daysBetweenDateKeys(fromKey, toKey) {
  const from = dateKeyToUtcNoon(fromKey);
  const to = dateKeyToUtcNoon(toKey);
  if (!from || !to) return null;
  return Math.round((to.getTime() - from.getTime()) / 86400000);
}

export const orderDateKey = (order, timeZone = null) => (
  order?.created_at ? localDateKey(new Date(order.created_at), timeZone) : ''
);

// ── Día limpio ───────────────────────────────────────────────────
// Vista del día: pedidos de hoy (día de la ciudad) en cualquier
// estado + activos (nuevo/preparando/listo) de días
// anteriores arrastrados. Entregados/cancelados de ayer NO salen
// aquí: viven en el historial. Nada se borra.
export function dayViewOrders(orders = [], { now = new Date(), timeZone = null } = {}) {
  const todayKey = localDateKey(now, timeZone);
  return (orders || []).filter((o) => {
    if (o?.deleted || !o?.created_at) return false;
    const key = orderDateKey(o, timeZone);
    if (!key) return false;
    // key > hoy: reloj del servidor adelantado cerca de medianoche;
    // el pedido es de «hoy» operativamente y no debe desaparecer.
    return key >= todayKey || (key < todayKey && isActiveOrder(o));
  });
}

// Marca de arrastre: 0 = de hoy, 1 = de ayer, >1 = hace n días
// (la UI muestra «de ayer» o la fecha). null si no es arrastre.
export function carriedDaysAgo(order, { now = new Date(), timeZone = null } = {}) {
  if (!isActiveOrder(order)) return null;
  const todayKey = localDateKey(now, timeZone);
  const key = orderDateKey(order, timeZone);
  if (!key || key >= todayKey) return null;
  return daysBetweenDateKeys(key, todayKey);
}

// Cola de activos del más viejo al más nuevo (cocina atiende el que
// lleva más esperando); entregados/cancelados del día, del más
// nuevo al más viejo como historial. Con filtro de estado activo la
// lista es la cola de ese estado; «todos» pone activos primero.
export function selectDayOrders(orders = [], {
  filter = 'activos', now = new Date(), timeZone = null,
} = {}) {
  const day = dayViewOrders(orders, { now, timeZone });
  const byOldest = (a, b) => createdMs(a) - createdMs(b);
  const byNewest = (a, b) => createdMs(b) - createdMs(a);
  if (filter === 'todos') {
    const active = day.filter(isActiveOrder).sort(byOldest);
    const done = day.filter((o) => !isActiveOrder(o)).sort(byNewest);
    return [...active, ...done];
  }
  // «Activos» agrupa la cocina completa (nuevo + preparando +
  // listo) en cola del más viejo al más nuevo: es la vista de
  // trabajo, sin esconder un paso tras otro filtro.
  if (filter === 'activos') {
    return day.filter(isActiveOrder).sort(byOldest);
  }
  const rows = day.filter((o) => visibleOrderStatus(o.status) === filter);
  return rows.sort(ACTIVE_ORDER_STATUSES.includes(filter) ? byOldest : byNewest);
}

// Conteos de las píldoras del día (hoy + arrastrados): el badge de
// nuevos sigue contando solo nuevos, incluidos los de ayer sin
// atender. Los entregados/cancelados de días anteriores no cuentan
// aquí porque ya no están en la vista del día.
export function countDayOrdersByStatus(orders = [], { now = new Date(), timeZone = null } = {}) {
  const counts = {
    nuevo: 0, en_preparacion: 0, listo: 0, entregado: 0, cancelado: 0, total: 0,
  };
  dayViewOrders(orders, { now, timeZone }).forEach((o) => {
    counts.total += 1;
    const status = visibleOrderStatus(o.status);
    if (Object.prototype.hasOwnProperty.call(counts, status)) counts[status] += 1;
  });
  return counts;
}

// ── Cronómetro por pedido activo ─────────────────────────────────
// Rangos: 0–10 min normal, 10–20 ámbar, +20 rojo. Un «Nuevo» con
// +5 min sin atenderse se marca para el aviso visual de la tarjeta
// (sin sonido nuevo).
export function orderElapsedMinutes(order, now = new Date()) {
  const created = createdMs(order);
  if (Number.isNaN(created)) return null;
  return Math.max(0, Math.floor((now.getTime() - created) / 60000));
}

export function orderTimerBucket(minutes) {
  if (minutes === null || minutes === undefined) return 'normal';
  if (minutes >= 20) return 'rojo';
  if (minutes >= 10) return 'ambar';
  return 'normal';
}

export function orderTimerInfo(order, now = new Date()) {
  if (!isActiveOrder(order)) return null;
  const minutes = orderElapsedMinutes(order, now);
  if (minutes === null) return null;
  return {
    minutes,
    bucket: orderTimerBucket(minutes),
    unattended: visibleOrderStatus(order.status) === 'nuevo' && minutes >= 5,
  };
}

// Alerta única de la tarjeta (21 dic 2026, Jonathan, opción A
// limpio): antes la tarjeta repetía el tiempo cuatro veces (fecha,
// «hace 27 h 51 min», «De ayer» y «Sin atender hace 1671 min») con
// borde rojo completo. Ahora una sola línea humana según edad,
// estado y pago: «De ayer · sin atender · por cobrar». La fecha y
// hora exactas viven en el detalle expandido. Severidad: alta solo
// con arrastre de otro día o espera roja (+20 min); el resto es
// ámbar suave. Sin nada que avisar (fresco y pagado) no hay línea.
export function orderCardAlert(order, { now = new Date(), timeZone = null } = {}) {
  const visible = visibleOrderStatus(order?.status);
  const timer = orderTimerInfo(order, now);
  const carried = carriedDaysAgo(order, { now, timeZone });
  const parts = [];
  if (carried !== null) {
    parts.push({ kind: 'carried', days: carried });
    if (visible === 'nuevo') parts.push({ kind: 'unattended' });
  } else if (timer?.unattended) {
    parts.push({ kind: 'unattended' });
  } else if (timer && timer.bucket !== 'normal') {
    parts.push({ kind: 'waiting', minutes: timer.minutes });
  }
  if (!order?.paid && visible !== 'cancelado') parts.push({ kind: 'unpaid' });
  const severity = carried !== null || timer?.bucket === 'rojo'
    ? 'alta'
    : parts.length ? 'media' : 'ninguna';
  return { parts, severity };
}

// Encabezado compacto de hoy en UNA línea (15 dic 2026, Jonathan,
// captura de Barbarella): «Hoy $530 MXN · 1 pedido». Con 0 o 1
// pedido no va ticket promedio (con 1 es el mismo número que las
// ventas y se veía repetido, partido en dos líneas); con 2 o más sí:
// «Hoy $1,465 MXN · 2 pedidos · ticket $732.50». La moneda se dice
// una sola vez, junto a las ventas; el ticket va sin código para
// que quepa en el teléfono. Miles con coma, como el resto de
// precios de la página.
export function formatHeaderMoney(amount, currency = 'MXN', { withCurrency = true } = {}) {
  const n = Number(amount) || 0;
  const text = n.toLocaleString('en-US', {
    minimumFractionDigits: n % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `$${text}${withCurrency ? ` ${currency === 'USD' ? 'USD' : 'MXN'}` : ''}`;
}

export function buildTodayHeaderText(summary, { currency = 'MXN', labels = {} } = {}) {
  const orders = Math.max(0, Math.trunc(Number(summary?.orders) || 0));
  const today = labels.today || 'Hoy';
  const sales = formatHeaderMoney(summary?.sales, currency);
  if (orders === 1) return `${today} ${sales} · 1 ${labels.order || 'pedido'}`;
  if (orders >= 2) {
    const ticket = formatHeaderMoney(summary?.averageTicket, currency, { withCurrency: false });
    return `${today} ${sales} · ${orders} ${labels.orders || 'pedidos'}`
      + ` · ${labels.ticket || 'ticket'} ${ticket}`;
  }
  return `${today} ${sales} · 0 ${labels.orders || 'pedidos'}`;
}

// Turno abierto de un día anterior (hora de la ciudad): la UI avisa
// para cerrarlo antes de seguir operando con un corte viejo.
export function isShiftFromPreviousDay(shift, { now = new Date(), timeZone = null } = {}) {
  if (shift?.status !== 'open' || !shift.startedAt) return false;
  const startedKey = localDateKey(new Date(shift.startedAt), timeZone);
  return !!startedKey && startedKey < localDateKey(now, timeZone);
}

// ── Semana (lunes a domingo) ─────────────────────────────────────
export function weekStartDateKey(now = new Date(), { timeZone = null, weekOffset = 0 } = {}) {
  const todayKey = localDateKey(now, timeZone);
  const noon = dateKeyToUtcNoon(todayKey);
  if (!noon) return '';
  // getUTCDay: 0 domingo … 6 sábado; lunes = inicio de semana.
  const sinceMonday = (noon.getUTCDay() + 6) % 7;
  return addDaysToDateKey(todayKey, -sinceMonday + weekOffset * 7);
}

const emptyBucket = () => ({ orders: 0, sales: 0 });

// Hora local (0–23) de un instante en la zona de la ciudad.
export function localHour(date, timeZone = null) {
  try {
    const hour = new Intl.DateTimeFormat('en-GB', {
      timeZone: timeZone || undefined, hour: 'numeric', hourCycle: 'h23',
    }).format(date);
    const n = Number(hour);
    return Number.isInteger(n) && n >= 0 && n <= 23 ? n : null;
  } catch {
    return date.getHours();
  }
}

function summarizeWeekRange(orders, { startKey, timeZone }) {
  const dayKeys = Array.from({ length: 7 }, (_, i) => addDaysToDateKey(startKey, i));
  const daySet = new Set(dayKeys);
  const days = dayKeys.map((dateKey) => ({
    dateKey, orders: 0, sales: 0, averageTicket: 0,
    cancelledOrders: 0, cancelledSales: 0,
  }));
  const dayByKey = new Map(days.map((d) => [d.dateKey, d]));
  const byStatus = {
    nuevo: 0, en_preparacion: 0, listo: 0, entregado: 0, cancelado: 0,
  };
  const byType = { pickup: emptyBucket(), delivery: emptyBucket(), dinein: emptyBucket() };
  const byPayment = {
    efectivo: emptyBucket(), transferencia: emptyBucket(),
    tarjeta: emptyBucket(), sin_pago: emptyBucket(),
  };
  const products = new Map();
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, orders: 0, sales: 0 }));
  let sales = 0;
  let validOrders = 0;
  let cancelledOrders = 0;
  let cancelledSales = 0;
  const validRows = [];

  (orders || []).forEach((o) => {
    if (o?.deleted || !o?.created_at) return;
    const key = orderDateKey(o, timeZone);
    if (!daySet.has(key)) return;
    const total = Number(o.total) || 0;
    const day = dayByKey.get(key);
    const status = visibleOrderStatus(o.status);
    if (Object.prototype.hasOwnProperty.call(byStatus, status)) byStatus[status] += 1;
    if (status === 'cancelado') {
      cancelledOrders += 1;
      cancelledSales = round2(cancelledSales + total);
      day.cancelledOrders += 1;
      day.cancelledSales = round2(day.cancelledSales + total);
      return;
    }
    validOrders += 1;
    validRows.push(o);
    sales = round2(sales + total);
    day.orders += 1;
    day.sales = round2(day.sales + total);
    const type = byType[o.order_type] ? o.order_type : 'pickup';
    byType[type].orders += 1;
    byType[type].sales = round2(byType[type].sales + total);
    const payment = byPayment[o.payment_method] ? o.payment_method : 'sin_pago';
    byPayment[payment].orders += 1;
    byPayment[payment].sales = round2(byPayment[payment].sales + total);
    const hour = localHour(new Date(o.created_at), timeZone);
    if (hour !== null) {
      hours[hour].orders += 1;
      hours[hour].sales = round2(hours[hour].sales + total);
    }
    (Array.isArray(o.items) ? o.items : []).forEach((item) => {
      const name = String(item?.name || '').trim();
      if (!name) return;
      const quantity = Math.max(0, Number(item.quantity) || 0);
      const lineTotal = Number(item.line_total) || 0;
      const current = products.get(name) || { name, quantity: 0, sales: 0 };
      current.quantity += quantity;
      current.sales = round2(current.sales + lineTotal);
      products.set(name, current);
    });
  });

  days.forEach((d) => {
    d.averageTicket = d.orders ? round2(d.sales / d.orders) : 0;
  });
  const bestDay = days.reduce(
    (best, d) => (d.sales > 0 && (!best || d.sales > best.sales) ? d : best),
    null,
  );
  const topProducts = [...products.values()]
    .sort((a, b) => b.quantity - a.quantity || b.sales - a.sales)
    .slice(0, 5);
  const peakHours = hours
    .filter((h) => h.orders > 0)
    .sort((a, b) => b.orders - a.orders || b.sales - a.sales || a.hour - b.hour)
    .slice(0, 5);

  return {
    startKey,
    endKey: dayKeys[6],
    days,
    orders: validOrders,
    sales,
    averageTicket: validOrders ? round2(sales / validOrders) : 0,
    cancelledOrders,
    cancelledSales,
    byStatus,
    byType,
    byPayment,
    // Caja: cobrado por forma real de cobro + pendiente por cobrar.
    ...summarizeOrderCollection(validRows),
    topProducts,
    peakHours,
    bestDay,
  };
}

// Semana pedida (weekOffset 0 = esta, -1 = anterior…) con su
// comparación contra la semana previa: diferencia y % de ventas y
// pedidos (% null cuando la semana anterior fue cero: no se inventa
// un porcentaje sobre nada).
export function summarizeWeekOrders(orders = [], {
  now = new Date(), timeZone = null, weekOffset = 0,
} = {}) {
  const startKey = weekStartDateKey(now, { timeZone, weekOffset });
  const week = summarizeWeekRange(orders, { startKey, timeZone });
  const prev = summarizeWeekRange(orders, {
    startKey: addDaysToDateKey(startKey, -7), timeZone,
  });
  const pct = (current, previous) => (previous > 0
    ? Math.round(((current - previous) / previous) * 1000) / 10
    : null);
  return {
    ...week,
    weekOffset,
    previous: { orders: prev.orders, sales: prev.sales },
    comparison: {
      salesDiff: round2(week.sales - prev.sales),
      salesPct: pct(week.sales, prev.sales),
      ordersDiff: week.orders - prev.orders,
      ordersPct: pct(week.orders, prev.orders),
    },
  };
}

// Texto de la semana listo para copiar/compartir (y base del PNG),
// mismo patrón que el corte diario. Etiquetas ya traducidas por la
// UI; dayLabel(dateKey) da el nombre del día en el idioma activo.
export function buildWeekSummaryText(week, {
  bizName = '', currency = 'MXN', labels = {}, dayLabel = (k) => k,
  hourLabel = (h) => `${h}:00`,
} = {}) {
  const money = (n) => formatOrderMoney(n, currency);
  const signedMoney = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${money(Math.abs(n))}`;
  const signedPct = (p) => (p === null || p === undefined
    ? '' : ` (${p > 0 ? '+' : ''}${p}%)`);
  const lines = [
    `${labels.title || 'Semana'}${bizName ? ` · ${bizName}` : ''}`,
    `${dayLabel(week.startKey)} – ${dayLabel(week.endKey)}`,
    '',
    `${labels.orders || 'Pedidos'}: ${week.orders}`,
    `${labels.sales || 'Ventas'}: ${money(week.sales)}`,
    `${labels.averageTicket || 'Ticket promedio'}: ${money(week.averageTicket)}`,
    `${labels.vsPrevious || 'Contra la semana anterior'}: ${signedMoney(week.comparison.salesDiff)}${signedPct(week.comparison.salesPct)} · ${week.comparison.ordersDiff > 0 ? '+' : ''}${week.comparison.ordersDiff} ${labels.ordersLower || 'pedidos'}${signedPct(week.comparison.ordersPct)}`,
    '',
    `${labels.byDay || 'Por día'}:`,
    ...week.days.map((d) => `${dayLabel(d.dateKey)}: ${d.orders} · ${money(d.sales)}`),
  ];
  if (week.bestDay) {
    lines.push(`${labels.bestDay || 'Mejor día'}: ${dayLabel(week.bestDay.dateKey)} · ${money(week.bestDay.sales)}`);
  }
  if (week.topProducts.length) {
    lines.push('', `${labels.topProducts || 'Más vendidos'}:`);
    week.topProducts.forEach((p) => {
      lines.push(`${p.quantity}× ${p.name} · ${money(p.sales)}`);
    });
  }
  if (week.peakHours.length) {
    lines.push('', `${labels.peakHours || 'Horas pico'}:`);
    week.peakHours.forEach((h) => {
      lines.push(`${hourLabel(h.hour)}: ${h.orders} ${labels.ordersLower || 'pedidos'}`);
    });
  }
  lines.push(
    '',
    `${labels.byType || 'Por tipo'}:`,
    `${labels.pickup || 'Recoger'}: ${week.byType.pickup.orders} · ${money(week.byType.pickup.sales)}`,
    `${labels.delivery || 'Domicilio'}: ${week.byType.delivery.orders} · ${money(week.byType.delivery.sales)}`,
    `${labels.dinein || 'Comer en el lugar'}: ${week.byType.dinein.orders} · ${money(week.byType.dinein.sales)}`,
    '',
    `${labels.byPayment || 'Por pago'}:`,
    `${labels.efectivo || 'Efectivo'}: ${week.byPayment.efectivo.orders} · ${money(week.byPayment.efectivo.sales)}`,
    `${labels.transferencia || 'Transferencia'}: ${week.byPayment.transferencia.orders} · ${money(week.byPayment.transferencia.sales)}`,
  );
  if (week.byPayment.tarjeta.orders > 0) {
    lines.push(`${labels.tarjeta || 'Tarjeta'}: ${week.byPayment.tarjeta.orders} · ${money(week.byPayment.tarjeta.sales)}`);
  }
  if (week.byPayment.sin_pago.orders > 0) {
    lines.push(`${labels.sinPago || 'Sin pago registrado'}: ${week.byPayment.sin_pago.orders} · ${money(week.byPayment.sin_pago.sales)}`);
  }
  // Caja: cobrado por forma real de cobro + pendiente por cobrar.
  if (week.collected) {
    lines.push(
      '',
      `${labels.collectedByPayment || 'Cobrado por forma de pago'}:`,
      `${labels.efectivo || 'Efectivo'}: ${week.collected.efectivo.orders} · ${money(week.collected.efectivo.sales)}`,
      `${labels.transferencia || 'Transferencia'}: ${week.collected.transferencia.orders} · ${money(week.collected.transferencia.sales)}`,
    );
    if (week.collected.tarjeta.orders > 0) {
      lines.push(`${labels.tarjeta || 'Tarjeta'}: ${week.collected.tarjeta.orders} · ${money(week.collected.tarjeta.sales)}`);
    }
    if (week.collected.sin_pago.orders > 0) {
      lines.push(`${labels.sinPago || 'Sin pago registrado'}: ${week.collected.sin_pago.orders} · ${money(week.collected.sin_pago.sales)}`);
    }
    lines.push(
      `${labels.pendingCollection || 'Pendiente por cobrar'}: ${week.pendingCollectionOrders} · ${money(week.pendingCollectionSales)}`,
    );
  }
  lines.push(
    '',
    `${labels.cancelado || 'Cancelados'}: ${week.cancelledOrders} · ${money(week.cancelledSales)} (${labels.notInSales || 'no cuentan en ventas'})`,
  );
  return lines.join('\n');
}

// ── Historial buscable ───────────────────────────────────────────
const normalizeText = (value) => String(value || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Busca por folio («12» o «#12»), referencia del id, nombre del
// cliente (sin acentos) o teléfono (dígitos). Rango: hoy, esta
// semana (lunes a domingo) o todo lo cargado. Del más nuevo al más
// viejo, como historial. Incluye entregados/cancelados de días
// anteriores: es donde viven tras el día limpio.
export function searchOrderHistory(orders = [], {
  query = '', range = 'todo', now = new Date(), timeZone = null,
} = {}) {
  const todayKey = localDateKey(now, timeZone);
  const weekStart = weekStartDateKey(now, { timeZone });
  const weekEnd = addDaysToDateKey(weekStart, 6);
  const q = normalizeText(query);
  const qDigits = normalizeCustomerPhone(query);
  const qFolio = q.replace(/^#/, '');
  // Folio exacto manda: buscar «12» es el folio #12, no cualquier
  // teléfono que contenga 12.
  const folioExact = /^\d+$/.test(qFolio)
    && (orders || []).some((o) => !o?.deleted && realOrderFolio(o) === Number(qFolio));
  return (orders || [])
    .filter((o) => {
      if (o?.deleted || !o?.created_at) return false;
      const key = orderDateKey(o, timeZone);
      if (range === 'hoy' && key !== todayKey) return false;
      if (range === 'semana' && (key < weekStart || key > weekEnd)) return false;
      if (!q) return true;
      const folio = realOrderFolio(o);
      if (folioExact) return folio === Number(qFolio);
      if (folio && qFolio === String(folio)) return true;
      if (qFolio && orderReference(o).toLowerCase() === qFolio) return true;
      if (normalizeText(o.customer_name).includes(q)) return true;
      if (qDigits && normalizeCustomerPhone(o.customer_phone).includes(qDigits)) return true;
      return false;
    })
    .sort((a, b) => createdMs(b) - createdMs(a));
}
