// Turno y corte del panel del negocio (14 dic 2026, Jonathan):
// copiar lo útil de WEED DEM BOYZ — abrir/cerrar turno y el corte
// con ventas y desgloses — SIN repartidores ni liquidación (en
// CityMap no aplica). No hay tabla de turnos ni se inventa backend:
// el turno vive en localStorage por negocio (turno por dispositivo,
// se avisa en la UI) y el corte se deriva de los menu_orders reales
// que ya carga el panel, filtrados por la ventana del turno. Sin
// turno, el corte es del día (día de la ciudad del negocio) y se
// etiqueta como tal. Los cancelados nunca inflan ventas: van aparte.

import {
  formatOrderDateTime, formatOrderMoney, localDateKey, realOrderFolio,
  summarizeOrderCollection, visibleOrderStatus,
} from './menuOrders.js';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export function shiftStorageKey(bizId) {
  return `cg_owner_shift_${bizId || 'sin-negocio'}`;
}

const validIso = (value) => {
  const d = new Date(value || '');
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

// Turno guardado en el dispositivo: { status:'open', startedAt } o
// { status:'closed', startedAt, endedAt } (el último corte). Cualquier
// dato corrupto degrada a «sin turno», nunca rompe el panel.
export function readOwnerShift(storage, bizId) {
  try {
    const raw = storage?.getItem?.(shiftStorageKey(bizId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const startedAt = validIso(parsed?.startedAt);
    if (!startedAt) return null;
    if (parsed.status === 'open') return { status: 'open', startedAt, endedAt: null };
    const endedAt = validIso(parsed?.endedAt);
    if (parsed.status === 'closed' && endedAt && endedAt >= startedAt) {
      return { status: 'closed', startedAt, endedAt };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeOwnerShift(storage, bizId, shift) {
  try {
    if (!storage?.setItem) return false;
    storage.setItem(shiftStorageKey(bizId), JSON.stringify(shift));
    return true;
  } catch {
    return false;
  }
}

export function openOwnerShift(now = new Date()) {
  return { status: 'open', startedAt: now.toISOString(), endedAt: null };
}

export function closeOwnerShift(shift, now = new Date()) {
  if (!shift?.startedAt) return null;
  return { status: 'closed', startedAt: shift.startedAt, endedAt: now.toISOString() };
}

// Pedidos que quedarían sin entregar al cerrar: los activos de
// TODO el panel (nuevo, preparando y listo; aunque hayan entrado
// antes de abrir el turno, siguen pendientes y el dueño debe saberlo).
export function countPendingOrders(orders = []) {
  return (orders || []).filter(
    (o) => !o?.deleted
      && ['nuevo', 'en_preparacion', 'listo'].includes(visibleOrderStatus(o?.status)),
  ).length;
}

const emptyBucket = () => ({ orders: 0, sales: 0 });

// Corte de un periodo: el turno (ventana startedAt–endedAt/ahora) o
// el día de hoy en la zona de la ciudad. Ventas, ticket y desgloses
// por tipo/pago cuentan solo pedidos NO cancelados; los cancelados
// se reportan aparte con su monto, sin inflar ningún total.
export function summarizeShiftOrders(orders = [], {
  shift = null, now = new Date(), timeZone = null,
} = {}) {
  const startedAt = shift?.startedAt ? validIso(shift.startedAt) : null;
  const endedAt = startedAt
    ? (validIso(shift?.endedAt) || now.toISOString())
    : now.toISOString();
  const period = startedAt ? 'turno' : 'dia';
  const todayKey = localDateKey(now, timeZone);
  const inPeriod = (orders || []).filter((o) => {
    if (o?.deleted) return false;
    const created = new Date(o?.created_at || '');
    if (Number.isNaN(created.getTime())) return false;
    if (startedAt) {
      return created.getTime() >= new Date(startedAt).getTime()
        && created.getTime() <= new Date(endedAt).getTime();
    }
    return localDateKey(created, timeZone) === todayKey;
  });

  const byStatus = { nuevo: 0, en_preparacion: 0, listo: 0, entregado: 0, cancelado: 0 };
  const byType = { pickup: emptyBucket(), delivery: emptyBucket(), dinein: emptyBucket() };
  const byPayment = {
    efectivo: emptyBucket(), transferencia: emptyBucket(),
    tarjeta: emptyBucket(), sin_pago: emptyBucket(),
  };
  let sales = 0;
  let cancelledSales = 0;
  inPeriod.forEach((o) => {
    const total = Number(o.total) || 0;
    const status = visibleOrderStatus(o.status);
    if (Object.prototype.hasOwnProperty.call(byStatus, status)) byStatus[status] += 1;
    if (status === 'cancelado') { cancelledSales += total; return; }
    sales += total;
    const type = byType[o.order_type] ? o.order_type : 'pickup';
    byType[type].orders += 1;
    byType[type].sales = round2(byType[type].sales + total);
    const payment = byPayment[o.payment_method] ? o.payment_method : 'sin_pago';
    byPayment[payment].orders += 1;
    byPayment[payment].sales = round2(byPayment[payment].sales + total);
  });

  const validOrders = inPeriod.length - byStatus.cancelado;
  // Rango de folios reales del periodo (incluye cancelados: su folio
  // existió). Solo se reporta si TODOS los pedidos del periodo traen
  // folio guardado; con alguno sin folio (antes del SQL) el rango
  // sería mentira y se omite.
  const folios = inPeriod.map((o) => realOrderFolio(o));
  const folioRange = folios.length > 0 && folios.every((f) => f !== null)
    ? { from: Math.min(...folios), to: Math.max(...folios) }
    : null;
  return {
    period,
    startedAt,
    endedAt,
    totalOrders: inPeriod.length,
    orders: validOrders,
    sales: round2(sales),
    averageTicket: validOrders ? round2(sales / validOrders) : 0,
    cancelledOrders: byStatus.cancelado,
    cancelledSales: round2(cancelledSales),
    pendingOrders: byStatus.nuevo + byStatus.en_preparacion + byStatus.listo,
    folioRange,
    byStatus,
    byType,
    byPayment,
    // Caja: cobrado por forma real de cobro + pendiente por cobrar
    // (cancelados fuera, como en ventas).
    ...summarizeOrderCollection(inPeriod),
  };
}

// Texto del corte listo para copiar/compartir (y base de la imagen
// PNG): etiquetas ya traducidas por la UI, montos con moneda y horas
// en 12 h en la zona del negocio. Sin datos de clientes.
export function buildShiftSummaryText(summary, {
  bizName = '', currency = 'MXN', lang = 'es', timeZone = null, labels = {},
} = {}) {
  const money = (n) => formatOrderMoney(n, currency);
  const when = (iso) => formatOrderDateTime(iso, { lang, timeZone });
  const bucketLine = (label, bucket) => `${label}: ${bucket.orders} · ${money(bucket.sales)}`;
  const lines = [
    `${labels.title || 'Corte'}${bizName ? ` · ${bizName}` : ''}`,
    summary.period === 'turno'
      ? `${labels.shift || 'Turno'}: ${when(summary.startedAt)} – ${when(summary.endedAt)}`
      : `${labels.today || 'Hoy'}: ${when(summary.endedAt)}`,
    '',
    `${labels.orders || 'Pedidos'}: ${summary.orders}`,
    ...(summary.folioRange
      ? [`${labels.folios || 'Folios'}: ${summary.folioRange.from === summary.folioRange.to
        ? `#${summary.folioRange.from}`
        : `#${summary.folioRange.from}–#${summary.folioRange.to}`}`]
      : []),
    `${labels.sales || 'Ventas'}: ${money(summary.sales)}`,
    `${labels.averageTicket || 'Ticket promedio'}: ${money(summary.averageTicket)}`,
    '',
    `${labels.byStatus || 'Por estado'}:`,
    `${labels.nuevo || 'Nuevos'}: ${summary.byStatus.nuevo}`,
    `${labels.en_preparacion || 'Preparando'}: ${summary.byStatus.en_preparacion}`,
    `${labels.listo || 'Listos'}: ${summary.byStatus.listo}`,
    `${labels.entregado || 'Entregados'}: ${summary.byStatus.entregado}`,
    `${labels.cancelado || 'Cancelados'}: ${summary.cancelledOrders} · ${money(summary.cancelledSales)} (${labels.notInSales || 'no cuentan en ventas'})`,
    '',
    `${labels.byType || 'Por tipo'}:`,
    bucketLine(labels.pickup || 'Recoger', summary.byType.pickup),
    bucketLine(labels.delivery || 'Domicilio', summary.byType.delivery),
    bucketLine(labels.dinein || 'Comer en el lugar', summary.byType.dinein),
    '',
    `${labels.byPayment || 'Por pago'}:`,
    bucketLine(labels.efectivo || 'Efectivo', summary.byPayment.efectivo),
    bucketLine(labels.transferencia || 'Transferencia', summary.byPayment.transferencia),
  ];
  if (summary.byPayment.tarjeta.orders > 0) {
    lines.push(bucketLine(labels.tarjeta || 'Tarjeta', summary.byPayment.tarjeta));
  }
  if (summary.byPayment.sin_pago.orders > 0) {
    lines.push(bucketLine(labels.sinPago || 'Sin pago registrado', summary.byPayment.sin_pago));
  }
  // Caja: lo ya cobrado por forma real de cobro y lo que falta por
  // cobrar. Tarjeta solo si hubo registro manual; sin terminal.
  if (summary.collected) {
    lines.push(
      '',
      `${labels.collectedByPayment || 'Cobrado por forma de pago'}:`,
      bucketLine(labels.efectivo || 'Efectivo', summary.collected.efectivo),
      bucketLine(labels.transferencia || 'Transferencia', summary.collected.transferencia),
    );
    if (summary.collected.tarjeta.orders > 0) {
      lines.push(bucketLine(labels.tarjeta || 'Tarjeta', summary.collected.tarjeta));
    }
    if (summary.collected.sin_pago.orders > 0) {
      lines.push(bucketLine(labels.sinPago || 'Sin pago registrado', summary.collected.sin_pago));
    }
    lines.push(
      `${labels.pendingCollection || 'Pendiente por cobrar'}: ${summary.pendingCollectionOrders} · ${money(summary.pendingCollectionSales)}`,
    );
  }
  return lines.join('\n');
}
