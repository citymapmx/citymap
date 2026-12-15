// Impresión automática de pedidos nuevos (15 dic 2026, Jonathan):
// interruptor por negocio guardado en el dispositivo, apagado por
// defecto para no sorprender. Alcance definido: solo mientras el
// panel Pedidos está abierto (cualquier pestaña); en Mi Negocio
// sigue el aviso con sonido/badge, pero no se imprime desde ahí
// porque esa pantalla no monta el ticket.
//
// La impresión en sí es la de siempre (portal a body + clase
// cg-printing-ticket + window.print(), ver orderTicket.js): el
// navegador/sistema puede pedir confirmación en su diálogo y en
// iOS/AirPrint puede abrir la vista previa. No hay impresora
// Bluetooth/ESC-POS directa. Si el dueño cancela el diálogo, el
// pedido queda marcado como impreso y no se reintenta solo: puede
// imprimirlo a mano desde su tarjeta cuando quiera.

export function autoPrintStorageKey(bizId) {
  return `cg_owner_auto_print_${bizId || 'sin-negocio'}`;
}

// Tope de ids impresos guardados: sobra para no reimprimir el día
// a día sin que localStorage crezca sin fin.
export const AUTO_PRINT_PRINTED_LIMIT = 200;

const cleanPrintedIds = (value) => (Array.isArray(value) ? value : [])
  .filter((id) => typeof id === 'string' && id)
  .slice(-AUTO_PRINT_PRINTED_LIMIT);

// Estado guardado: { enabled, printedIds }. Cualquier dato corrupto
// degrada a apagado, nunca rompe el panel ni imprime solo.
export function readAutoPrintState(storage, bizId) {
  try {
    const raw = storage?.getItem?.(autoPrintStorageKey(bizId));
    if (!raw) return { enabled: false, printedIds: [] };
    const parsed = JSON.parse(raw);
    return {
      enabled: parsed?.enabled === true,
      printedIds: cleanPrintedIds(parsed?.printedIds),
    };
  } catch {
    return { enabled: false, printedIds: [] };
  }
}

export function writeAutoPrintState(storage, bizId, state) {
  try {
    if (!storage?.setItem) return false;
    storage.setItem(autoPrintStorageKey(bizId), JSON.stringify({
      enabled: state?.enabled === true,
      printedIds: cleanPrintedIds(state?.printedIds),
    }));
    return true;
  } catch {
    return false;
  }
}

// Qué pedidos recién detectados se imprimen solos: solo con el
// interruptor prendido, solo los que entraron nuevos estando el
// panel abierto (eso lo garantiza findNewOrders: la primera lectura
// nunca trae «nuevos», así que al abrir el panel o al prender el
// interruptor no se imprime el historial) y nunca uno ya impreso
// o ya en la cola de impresión.
export function ordersToAutoPrint(freshOrders, {
  enabled = false, printedIds = [], queuedIds = [],
} = {}) {
  if (!enabled) return [];
  const printed = new Set(cleanPrintedIds(printedIds));
  const queued = new Set(queuedIds || []);
  const seen = new Set();
  return (Array.isArray(freshOrders) ? freshOrders : []).filter((order) => {
    if (!order?.id || order.deleted || order.status !== 'nuevo') return false;
    if (printed.has(order.id) || queued.has(order.id) || seen.has(order.id)) return false;
    seen.add(order.id);
    return true;
  });
}

// Marca un pedido como impreso (al lanzar su impresión, se cancele
// o no el diálogo del sistema: no se reintenta solo). Devuelve la
// lista nueva, recortada al tope.
export function markOrderPrinted(printedIds, orderId) {
  const list = cleanPrintedIds(printedIds).filter((id) => id !== orderId);
  if (orderId) list.push(orderId);
  return list.slice(-AUTO_PRINT_PRINTED_LIMIT);
}
