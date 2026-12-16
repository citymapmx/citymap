import { eventUrl } from './eventUrls.js';

// Eventos privados (fase 1, sin álbum): enlace secreto + confirmaciones (RSVP).
// El enlace secreto ES la URL: el slug lleva un sufijo aleatorio y el evento
// nunca sale en listas, buscador ni sitemap (ver isListedEvent).

// UI de eventos privados OCULTA (15 dic 2026, Jonathan: «Oculta lo de
// los eventos privados»): no se ofrece crearlos (sin interruptor en
// Crear evento) ni se lista «Mis eventos privados» en Mi Perfil.
// Reversible: ponerlo en true devuelve ambos controles tal cual.
// NO se toca nada de datos ni de privacidad: los eventos privados ya
// creados siguen abriéndose con su enlace secreto (detalle, chat y
// RSVP intactos) y siguen fuera de listas, buscador, muro, mapa y
// sitemap (isListedEvent y los filtros visibility !== 'private').
export const PRIVATE_EVENTS_UI_ENABLED = false;

export function isPrivateEvent(event) {
  return event?.visibility === 'private';
}

// ¿Es este usuario el anfitrión (creador) del evento privado? Solo el
// anfitrión ve el botón «Eliminar evento».
export function isPrivateEventHost(event, userId) {
  return Boolean(userId && event?.user_id && String(event.user_id) === String(userId));
}

// Nombre del evento de ventana que se dispara al borrar un evento privado
// para todos: «Mis eventos privados» lo escucha y quita la tarjeta sin recargar.
export const PRIVATE_EVENT_DELETED_EVENT = 'citymap:private-event-deleted';

// Borra un evento privado para todos: la fila del evento (la cascada de la
// base borra sus RSVPs, sus mensajes del chat y los likes de esos
// mensajes), su imagen en Storage y, por si la cascada no estuviera, una
// limpieza best-effort de RSVPs y mensajes. `db` es el cliente sb (o un
// doble en tests) y `deleteImage` es cloudDelete. Lanza si no se pudo
// borrar el evento; la limpieza posterior nunca lanza.
export async function deletePrivateEvent({ db, deleteImage, event }) {
  if (!event?.id) throw new Error('Evento sin id');
  await db.del('events', event.id);
  const img = event.img_url || event.img;
  if (img && deleteImage) {
    try { await deleteImage(img); } catch { /* una imagen huérfana no bloquea el borrado */ }
  }
  // Best-effort: la cascada ya borró RSVPs y mensajes; si no, esto los quita.
  try {
    await Promise.all([
      db.delWhere?.('event_rsvps', 'event_id', event.id),
      db.delWhere?.('event_messages', 'event_id', event.id),
    ]);
  } catch { /* no bloquea: el evento ya está borrado */ }
}

export function privateEventUrl(event, origin = '') {
  const base = origin || (typeof window !== 'undefined' ? window.location.origin : 'https://citymap.mx');
  return eventUrl(event, base);
}

// Resume las confirmaciones: si un invitado confirma varias veces, solo
// cuenta la más reciente por nombre. Devuelve el conteo por estado, el total
// de personas (confirmados + acompañantes) y la lista ordenada por fecha.
export function summarizeRsvps(rows) {
  const latest = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || !row.guest_name) continue;
    const key = String(row.guest_name).trim().toLowerCase();
    const prev = latest.get(key);
    if (!prev || String(row.created_at || '') >= String(prev.created_at || '')) latest.set(key, row);
  }
  const list = [...latest.values()].sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
  const counts = { voy: 0, quizas: 0, no: 0 };
  let guests = 0;
  for (const row of list) {
    if (row.status === 'voy' || row.status === 'quizas' || row.status === 'no') counts[row.status] += 1;
    if (row.status === 'voy') guests += 1 + (Number(row.companions) || 0);
  }
  return { list, counts, guests, total: list.length };
}

// ¿Es esta confirmación la del dispositivo o la sesión actual? Los
// invitados no tienen cuenta: su identidad es el nombre que guardaron en
// este dispositivo (localStorage); con sesión, también vale el user_id.
export function isOwnRsvp(row, own) {
  if (!row || !own) return false;
  if (own.userId && row.user_id && String(row.user_id) === String(own.userId)) return true;
  const name = String(own.name || '').trim().toLowerCase();
  if (name && String(row.guest_name || '').trim().toLowerCase() === name) return true;
  return false;
}

// Hora corta de un mensaje del chat ("10:38 p. m."), en 12 horas.
export function formatMessageTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });
}

// Etiqueta del día de un mensaje del chat: "Hoy", "Ayer" o "7 nov 2026".
export function formatChatDay(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((today - day) / 86400000);
  if (diffDays === 0) return 'Hoy';
  if (diffDays === 1) return 'Ayer';
  return date.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
}

const AVATAR_COLORS = ['#1A7A5E', '#7C3AED', '#B45309', '#0E7490', '#BE185D'];

// Partes de la fecha de un evento para el distintivo del héroe estilo Luma:
// "JUE 10 DIC 2026". Se parsea la fecha como calendario local (año-mes-día)
// para que no se mueva de día por la zona horaria.
const MESES_CORTOS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
const DIAS_CORTOS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
export function heroDateParts(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const parts = dateStr.split('-');
  if (parts.length < 3) return null;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return null;
  return { dia: DIAS_CORTOS[d.getDay()], num: String(d.getDate()), mes: MESES_CORTOS[d.getMonth()], year: String(d.getFullYear()) };
}

// Color estable del círculo con la inicial de un invitado (por su nombre).
export function avatarColor(name) {
  const text = String(name || '').trim();
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}
