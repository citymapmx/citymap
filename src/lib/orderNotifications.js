// Aviso de pedido nuevo al dueño (20 dic 2026, Jonathan): lógica pura,
// sin React. La usan api/send-notification.js (modo pedido) y CartDrawer
// para disparar el aviso tras guardar el pedido en menu_orders.
//
// Modelo: el aviso nace en el servidor, nunca desde el cliente, igual
// que el de reserva (bookingNotifications.js). El cliente solo
// identifica el pedido (negocio + token de cliente del marcador de
// notes + teléfono) y el servidor lee la fila real de menu_orders con
// service role: el título/cuerpo salen de la base, nunca del cuerpo
// que manda el cliente. Verifica que el pedido sea reciente, esté en
// estado nuevo y que quien dispara sea quien pidió (o el teléfono, si
// fue invitado sin cuenta), y avisa al dueño reclamado —o a los admins
// si el negocio no tiene dueño— con copia en la bandeja y push
// FCM/APNs con la imagen del negocio. Un pedido = un aviso por
// destinatario, con tope por negocio por hora contra spam de pedidos.
// WhatsApp queda como está: el push nace del pedido guardado, no del
// mensaje, y no lo duplica.

import { businessNotificationImage } from './notifications.js';
import { formatOrderMoney, orderFolioDisplay, parseOrderMetaNote } from './menuOrders.js';

// Tipo de la fila en la bandeja de notificaciones para estos avisos.
export const ORDER_NOTIFICATION_TYPE = 'order';
// El pedido debe ser así de reciente (minutos) para poder avisar de
// él: evita reutilizar un pedido viejo para avisar de más.
export const ORDER_NOTIFICATION_FRESH_MINUTES = 30;
// Ventana anti-duplicados del mismo aviso (minutos).
export const ORDER_NOTIFICATION_DEDUP_MINUTES = 30;
// Tope de avisos de pedido por negocio por hora: un spam de pedidos
// no se convierte en spam de push (el panel sigue recibiendo todo).
export const ORDER_NOTIFICATION_HOURLY_CAP = 30;

// Solo dígitos (para comparar teléfonos aunque vengan con formato).
export function normalizeOrderPhoneDigits(phone) {
  return String(phone || '').replace(/\D/g, '');
}

// Aviso de un pedido nuevo: { title, body, deepLink } (+ imageUrl si
// el negocio tiene imagen) o null si falta lo mínimo. Todo sale de la
// base: folio real (o referencia del id), total con moneda del
// marcador y tipo de entrega. Sin teléfono ni nombre del cliente en
// el push: la pantalla bloqueada no debe mostrar datos sensibles.
export function buildOrderMessage({ order, business }) {
  const bizName = String(business?.name || '').trim();
  if (!order?.id || !bizName || !business?.id) return null;
  const { meta } = parseOrderMetaNote(order.notes);
  const folio = orderFolioDisplay(order);
  const currency = meta.moneda === 'USD' ? 'USD' : 'MXN';
  const kind = meta.tipo === 'dinein'
    ? 'Comer en el lugar'
    : order.order_type === 'delivery'
      ? 'Entrega a domicilio'
      : 'Para recoger';
  const parts = [];
  if (folio) parts.push(`Folio ${folio.text}`);
  parts.push(formatOrderMoney(order.total, currency));
  parts.push(kind);
  const imageUrl = businessNotificationImage(business);
  return {
    title: `Nuevo pedido en ${bizName}`,
    body: parts.join(' · '),
    deepLink: '/mipanel',
    ...(imageUrl ? { imageUrl } : {}),
  };
}

// Destinatarios: el dueño reclamado; sin dueño, los admins (acuerdo
// de visibilidad vigente: sin dueño solo lo ve admin). A diferencia
// de reservas, quien pidió NO se excluye: si el dueño pide en su
// propio negocio el aviso sí debe llegarle.
export function orderRecipients({ ownerId, adminIds }) {
  if (ownerId) return [ownerId];
  const ids = new Set();
  for (const id of adminIds || []) {
    if (id) ids.add(id);
  }
  return [...ids];
}

// ¿Este destinatario ya recibió este mismo aviso recientemente?
// Coincide por usuario, tipo, enlace absoluto de la bandeja, cuerpo
// (folio+total+tipo: un pedido, un cuerpo) y ventana.
export function isDuplicateOrderNotification(existingNotifs, userId, deepLinkAbsolute, body, sinceISO) {
  return (existingNotifs || []).some(
    (n) =>
      n?.user_id === userId &&
      n?.type === ORDER_NOTIFICATION_TYPE &&
      n?.deep_link === deepLinkAbsolute &&
      n?.body === body &&
      typeof n?.created_at === 'string' &&
      n.created_at >= sinceISO,
  );
}

// Cuántos pedidos distintos de este negocio ya avisaron en la ventana
// (cuerpos distintos con el mismo título): el tope por hora cuenta
// pedidos, no filas de bandeja (un pedido puede dejar varias filas
// si avisa a varios admins).
export function countRecentOrderNotifications(existingNotifs, title, sinceISO) {
  const bodies = new Set();
  for (const n of existingNotifs || []) {
    if (
      n?.type === ORDER_NOTIFICATION_TYPE &&
      n?.title === title &&
      typeof n?.created_at === 'string' &&
      n.created_at >= sinceISO &&
      n?.body
    ) {
      bodies.add(n.body);
    }
  }
  return bodies.size;
}

// Disparo del aviso desde el cliente, tras guardar el pedido. No
// bloquea ni lanza nunca: el pedido ya se guardó. Funciona también
// sin sesión (invitado): el servidor verifica el pedido por negocio
// + token de cliente + teléfono, y que sea reciente. Con
// keepalive el aviso sale aunque la app se suspenda al abrir
// WhatsApp en iOS. Un fallo queda en consola con el estado HTTP,
// nunca en silencio.
export async function notifyOrder({ bizId, clientToken, clientPhone, token, keepalive = false }) {
  if (!bizId || !clientPhone) return false;
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const r = await fetch('https://citymap.mx/api/send-notification', {
      method: 'POST',
      headers,
      keepalive: Boolean(keepalive),
      body: JSON.stringify({
        pedido: true,
        bizId,
        ...(clientToken ? { clientToken } : {}),
        clientPhone: normalizeOrderPhoneDigits(clientPhone),
      }),
    });
    if (!r.ok) console.warn('[pedido] aviso de pedido no enviado', r.status, bizId);
    return r.ok;
  } catch (err) {
    console.warn('[pedido] aviso de pedido falló', bizId, String(err?.message || err));
    return false;
  }
}
