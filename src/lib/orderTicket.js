// Ticket del pedido para imprimir (14 dic 2026, Jonathan): texto
// térmico clásico que el panel pinta en una vista de impresión
// 58/80 mm y manda a la hoja de imprimir del sistema con
// window.print(). No hay impresora Bluetooth/ESC-POS: eso no se
// construye aquí. El marcador interno [citymap ...] nunca se
// imprime: las notas se limpian con parseOrderMetaNote aunque la
// fila llegue sin normalizar.

import {
  formatOrderDateTime, formatOrderMoney, orderReference,
  parseOrderMetaNote, realOrderFolio,
} from './menuOrders.js';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Folio REAL guardado en la fila (consecutivo por negocio, asignado
// por el trigger de la base): '12' para imprimir «Folio: #12». Sin
// folio guardado (SQL sin correr) devuelve '' y el ticket muestra la
// referencia del id etiquetada como referencia, nunca como folio:
// antes los últimos 6 del id se imprimían como «Folio: #50F290» y
// Jonathan pidió folio real guardado en cada pedido.
export function orderFolio(order) {
  const folio = realOrderFolio(order);
  return folio ? String(folio) : '';
}

export function orderFolioRef(order) {
  return orderReference(order);
}

export function buildOrderTicketLines(order, {
  bizName = '', currency = 'MXN', lang = 'es', timeZone = null, labels = {},
} = {}) {
  const money = (n) => formatOrderMoney(n, currency);
  const { meta, notes } = parseOrderMetaNote(order?.notes);
  // Pagado desde el campo normalizado o, si la fila llega cruda,
  // desde el marcador (que igual nunca se imprime).
  const paid = order?.paid ?? (meta.pagado === '1');
  const paidMethod = order?.paid_method
    || (['efectivo', 'transferencia', 'tarjeta'].includes(meta.cobro) ? meta.cobro : null);
  const cashReceived = order?.cash_received
    ?? (meta.recibido !== undefined && Number.isFinite(Number(meta.recibido))
      ? Number(meta.recibido) : null);
  const items = Array.isArray(order?.items) ? order.items : [];
  const subtotal = round2(items.reduce((sum, i) => sum + (Number(i.line_total) || 0), 0));
  const total = round2(order?.total ?? subtotal);
  const folio = orderFolio(order);
  const folioRef = folio ? '' : orderFolioRef(order);
  const lines = [
    { text: bizName || labels.business || 'Negocio', bold: true, center: true, big: true },
    { text: labels.ticket || 'Ticket de pedido', center: true },
    ...(folio
      ? [{ text: `${labels.folio || 'Folio'}: #${folio}`, center: true, bold: true }]
      : folioRef
        ? [{
          text: `${labels.folio || 'Folio'}: ${labels.folioPending || 'sin asignar'}`
            + ` (${labels.folioRef || 'ref.'} #${folioRef})`,
          center: true,
        }]
        : []),
    { text: formatOrderDateTime(order?.created_at, { lang, timeZone }), center: true },
    { sep: true },
  ];
  if (order?.customer_name) {
    lines.push({ text: `${labels.customer || 'Cliente'}: ${order.customer_name}` });
  }
  if (order?.customer_phone) {
    lines.push({ text: `${labels.phone || 'Teléfono'}: ${order.customer_phone}` });
  }
  lines.push({ text: `${labels.type || 'Tipo'}: ${labels.orderType || order?.order_type || ''}` });
  if (order?.order_type === 'delivery' && order?.address) {
    lines.push({ text: `${labels.address || 'Dirección'}: ${order.address}` });
  }
  if (labels.status) lines.push({ text: `${labels.statusLabel || 'Estado'}: ${labels.status}` });
  lines.push({ sep: true });
  items.forEach((item) => {
    lines.push({
      text: `${item.quantity}× ${item.name}`,
      right: money(item.line_total),
    });
    (item.options || []).forEach((opt) => {
      const optText = `${opt.name ? `${opt.name}: ` : ''}${(opt.labels || []).join(', ')}`;
      if (optText.trim()) lines.push({ text: `  ${optText}` });
    });
    if (item.notes) lines.push({ text: `  ${labels.note || 'Nota'}: ${item.notes}` });
  });
  lines.push({ sep: true });
  lines.push({ text: labels.subtotal || 'Subtotal', right: money(subtotal) });
  lines.push({ text: labels.total || 'Total', right: money(total), bold: true, big: true });
  if (labels.payment) {
    lines.push({ text: `${labels.paymentLabel || 'Pago'}: ${labels.payment}` });
  }
  // Caja: si ya se cobró, el ticket lo dice («Pagado · Efectivo») y
  // en efectivo cuánto entregó el cliente y su cambio. El marcador
  // interno [citymap ... pagado=1 ...] nunca se imprime: esto sale
  // de los campos ya normalizados / etiquetas de la UI.
  if (paid) {
    const method = labels.paidMethod || labels.payment || '';
    lines.push({
      text: method
        ? `${labels.paid || 'Pagado'} · ${method}`
        : (labels.paid || 'Pagado'),
      bold: true,
    });
    const received = Number(cashReceived);
    if ((paidMethod === 'efectivo' || !paidMethod)
      && cashReceived !== null && cashReceived !== undefined
      && Number.isFinite(received)) {
      lines.push({ text: labels.received || 'Recibido', right: money(received) });
      lines.push({
        text: labels.change || 'Cambio',
        right: money(Math.max(0, round2(received - total))),
      });
    }
  }
  if (notes) {
    lines.push({ sep: true });
    lines.push({ text: `${labels.notes || 'Notas'}: ${notes}` });
  }
  return lines;
}

// Impresión SOLO del ticket (14 dic 2026, Jonathan, Android): la
// primera versión (#765) solo ocultaba el interior del panel
// (.cg-owner-panel-main), pero el panel vive junto a #root en el
// body: Mi Perfil, el pie CITYMAP y la navegación inferior seguían
// imprimiéndose (3 páginas) y el ticket salía al final, pequeño y
// pálido. Arreglo (#767): el ticket se monta con portal como hijo
// directo de document.body y, solo mientras se imprime, el body
// lleva la clase cg-printing-ticket; en @media print todo hijo del
// body que no sea el ticket se oculta con display:none (sin alto
// residual, sin páginas extra) y el ticket va en negro sólido sobre
// blanco, con print-color-adjust exact para que Android/iOS no lo
// aclaren.
//
// Ajuste a cualquier impresora (14 dic 2026, Jonathan, iPhone: la
// vista previa salía en Carta con el ticket chico centrado y un área
// blanca enorme, y preguntó si se ajustaría a cualquier impresora):
// el ancho ya NO es fijo de 72mm. El ticket ocupa el 100% del ancho
// útil que el sistema reporta para el papel elegido y la tipografía
// escala con ese ancho (clamp con cqw, el ancho real del ticket ya
// impreso, con respaldo vw): en térmica de 58mm sale al ancho útil sin recorte
// (letra ~11px), en 80mm como ticket térmico clásico (~14px) y en
// Carta/A4 se estira a todo el ancho con letra grande (~28px), sin
// quedar diminuto centrado. @page sugiere rollo de 80mm a los
// navegadores que lo respetan (Chrome/Android); iOS/AirPrint puede
// ignorarlo y forzar Carta: ahí el ticket llena el ancho de la hoja
// y el blanco que queda abajo es el resto de la hoja, que ninguna
// página web puede recortar — para que salga como rollo hay que
// elegir el papel 80mm/rollo en el diálogo de impresión si la
// impresora lo ofrece. El relleno lateral de 2mm dentro del ancho
// evita que una térmica recorte el texto en su borde no imprimible.
export const TICKET_PRINT_BODY_CLASS = 'cg-printing-ticket';

export const ORDER_TICKET_PRINT_CSS = `
  .cg-ticket-print { display: none; }
  @media print {
    @page { size: 80mm auto; margin: 4mm; }
    html:has(> body.${TICKET_PRINT_BODY_CLASS}) {
      height: auto !important; min-height: 0 !important;
      background: #fff !important; overflow: visible !important;
    }
    body.${TICKET_PRINT_BODY_CLASS} {
      margin: 0 !important; padding: 0 !important;
      height: auto !important; min-height: 0 !important;
      background: #fff !important; overflow: visible !important;
    }
    body.${TICKET_PRINT_BODY_CLASS} > *:not(.cg-ticket-print) {
      display: none !important;
    }
    body.${TICKET_PRINT_BODY_CLASS} .cg-ticket-print {
      display: block !important; position: static !important;
      width: 100%; max-width: 100%; margin: 0; padding: 0 2mm;
      box-sizing: border-box; color: #000 !important;
      background: #fff !important; opacity: 1 !important;
      visibility: visible !important; transform: none !important;
      filter: none !important;
      font-family: ui-monospace, Menlo, Consolas, monospace;
      font-size: clamp(11px, 4.6vw, 28px);
      font-weight: 600; line-height: 1.45;
      container-type: inline-size;
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
    body.${TICKET_PRINT_BODY_CLASS} .cg-ticket-print .cg-ticket-inner {
      /* cqw = ancho real ya impreso del ticket: la letra escala con
         el papel elegido aunque el navegador mida vw con la pantalla
         del teléfono. Donde cqw no existe, queda el clamp con vw. */
      font-size: clamp(11px, 4.6cqw, 28px);
    }
    body.${TICKET_PRINT_BODY_CLASS} .cg-ticket-print .cg-ticket-line-big {
      font-size: 1.3em;
    }
    body.${TICKET_PRINT_BODY_CLASS} .cg-ticket-print .cg-ticket-sep {
      border-top: 0.12em dashed #000; margin: 0.45em 0;
    }
    body.${TICKET_PRINT_BODY_CLASS} .cg-ticket-print * {
      color: #000 !important; background: transparent !important;
      opacity: 1 !important; visibility: visible !important;
      text-shadow: none !important;
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
  }
`;

export function buildOrderTicketText(order, options = {}) {
  return buildOrderTicketLines(order, options)
    .map((line) => (line.sep
      ? '--------------------------------'
      : line.right ? `${line.text}  ${line.right}` : line.text))
    .join('\n');
}
