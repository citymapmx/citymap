// Ticket del pedido para imprimir (14 dic 2026, Jonathan): texto
// térmico clásico que el panel pinta en una vista de impresión
// 58/80 mm y manda a la hoja de imprimir del sistema con
// window.print(). No hay impresora Bluetooth/ESC-POS: eso no se
// construye aquí. El marcador interno [citymap ...] nunca se
// imprime: las notas se limpian con parseOrderMetaNote aunque la
// fila llegue sin normalizar.

import {
  formatOrderDateTime, formatOrderMoney, parseOrderMetaNote,
} from './menuOrders.js';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Folio corto honesto: últimos 6 caracteres del id real del pedido.
export function orderFolio(order) {
  const id = String(order?.id || '').replace(/-/g, '');
  return id ? id.slice(-6).toUpperCase() : '';
}

export function buildOrderTicketLines(order, {
  bizName = '', currency = 'MXN', lang = 'es', timeZone = null, labels = {},
} = {}) {
  const money = (n) => formatOrderMoney(n, currency);
  const { notes } = parseOrderMetaNote(order?.notes);
  const items = Array.isArray(order?.items) ? order.items : [];
  const subtotal = round2(items.reduce((sum, i) => sum + (Number(i.line_total) || 0), 0));
  const total = round2(order?.total ?? subtotal);
  const folio = orderFolio(order);
  const lines = [
    { text: bizName || labels.business || 'Negocio', bold: true, center: true, big: true },
    { text: labels.ticket || 'Ticket de pedido', center: true },
    ...(folio ? [{ text: `${labels.folio || 'Folio'}: #${folio}`, center: true }] : []),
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
  if (notes) {
    lines.push({ sep: true });
    lines.push({ text: `${labels.notes || 'Notas'}: ${notes}` });
  }
  return lines;
}

export function buildOrderTicketText(order, options = {}) {
  return buildOrderTicketLines(order, options)
    .map((line) => (line.sep
      ? '--------------------------------'
      : line.right ? `${line.text}  ${line.right}` : line.text))
    .join('\n');
}
