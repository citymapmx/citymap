// Caja simple del panel del negocio (15 dic 2026, Jonathan):
// cobrar un pedido, cambio en efectivo y montos rápidos. Sin
// terminal de tarjeta ni cobro en línea: «tarjeta» solo se registra
// a mano cuando el cobro ya se hizo fuera de CityMap. Funciones
// puras; la persistencia del pagado vive en menuOrders.js
// (updateOrderPayment, marcador en notes).

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Cambio al instante: con cuánto paga vs total. Pago exacto =
// cambio 0 y válido; menos que el total = no alcanza (la UI lo
// avisa y no deja confirmar); sin monto = todavía no hay dato.
export function cashChange(total, received) {
  const safeTotal = round2(total);
  if (received === null || received === undefined || received === '') {
    return { valid: false, change: null, missing: null, received: null };
  }
  const safeReceived = round2(received);
  if (!Number.isFinite(safeReceived) || safeReceived < 0) {
    return { valid: false, change: null, missing: null, received: null };
  }
  if (safeReceived < safeTotal) {
    return {
      valid: false,
      change: null,
      missing: round2(safeTotal - safeReceived),
      received: safeReceived,
    };
  }
  return {
    valid: true,
    change: round2(safeReceived - safeTotal),
    missing: 0,
    received: safeReceived,
  };
}

// Montos rápidos según el total: los billetes que alcanzan a cubrir
// (el exacto lo pone la UI aparte). En USD los billetes de uso
// común son otros: $1,000 no existe en la caja de un negocio.
export function quickCashAmounts(total, currency = 'MXN') {
  const safeTotal = round2(total);
  const bills = currency === 'USD' ? [20, 50, 100] : [100, 200, 500, 1000];
  return bills.filter((bill) => bill > safeTotal);
}

// Lo que el dueño teclea («500», «500.50», «$1,000»): número o null
// si no se entiende, nunca NaN a la UI.
export function parseCashInput(value) {
  const text = String(value ?? '').replace(/[$,\s]/g, '');
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 ? round2(n) : null;
}
