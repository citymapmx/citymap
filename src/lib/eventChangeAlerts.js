// Alertas de cambio en eventos favoritos + invitación a crear cuenta
// (31 dic 2026, opción A aprobada por Jonathan: «quiero que cumpla lo
// que promete»). Lógica pura, sin React: la usa la tarjeta en la ficha
// y api/send-notification.js (escaneo diario junto a recordatorios).
//
// Cómo se cumple la promesa:
// - Recordatorio: el cron diario existente avisa la mañana del evento
//   a quien lo guardó (recordatoriosEventos.js, PR #213/#214).
// - Cambios de fecha/lugar/precio: el mismo cron compara cada evento
//   futuro con favoritos contra su foto guardada en
//   event_alert_snapshots; si algo cambió, avisa una vez por usuario y
//   actualiza la foto. Cubre cambios hechos por Admin o por SQL.
// - Sin foto previa no se avisa: la primera vez solo se guarda la foto
//   (si no, activar esto mandaría una alerta falsa por cada favorito).

import { eventUrl } from './eventUrls.js';
import { eventNotificationImage } from './notifications.js';
import { formatReminderTime, toTitleCaseIfUpper } from './recordatoriosEventos.js';

export const INVITE_DELAY_MS = 7000;
export const INVITE_DISMISS_KEY = 'cg_event_invite_dismissed_at';
export const INVITE_PENDING_FAVORITE_KEY = 'cg_pending_event_favorite';
export const INVITE_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

// ¿Toca mostrar la tarjeta? Solo sin sesión, con la sesión ya
// resuelta (authChecked, para no parpadear a quien sí tiene cuenta),
// en evento público vigente y si no la cerró hace menos de 7 días.
export function shouldShowEventInvite({ user, authChecked, event, dismissedAt, now = Date.now() } = {}) {
  if (user || !authChecked || !event?.id) return false;
  if (event.is_private || event.visibility === 'private' || event.status === 'private') return false;
  if (event.status && event.status !== 'approved') return false;
  const lastDay = event.end_date || event.date;
  if (lastDay) {
    const today = new Date(now).toISOString().slice(0, 10);
    if (String(lastDay).slice(0, 10) < today) return false;
  }
  const dismissed = Number(dismissedAt || 0);
  if (dismissed && now - dismissed < INVITE_COOLDOWN_MS) return false;
  return true;
}

// Foto de los campos que prometen alerta. Normaliza nulos/vacíos para
// que «sin precio» y «precio vacío» no cuenten como cambio.
const SNAPSHOT_FIELDS = ['date', 'end_date', 'time', 'venue_name', 'venue_address', 'price_type', 'price'];

export function eventSnapshot(event) {
  const snap = { event_id: event?.id || null };
  for (const field of SNAPSHOT_FIELDS) {
    const value = event?.[field];
    snap[field] = value === null || value === undefined ? '' : String(value).trim();
  }
  return snap;
}

const FIELD_GROUPS = [
  { key: 'fecha', label: 'la fecha', fields: ['date', 'end_date', 'time'] },
  { key: 'lugar', label: 'el lugar', fields: ['venue_name', 'venue_address'] },
  { key: 'precio', label: 'el precio', fields: ['price_type', 'price'] },
];

// Grupos que cambiaron entre la foto guardada y el evento actual.
// Sin foto previa devuelve [] (primera vez: solo se guarda la foto).
export function diffEventChanges(snapshot, event) {
  if (!snapshot || !event?.id) return [];
  const current = eventSnapshot(event);
  const changed = [];
  for (const group of FIELD_GROUPS) {
    const differs = group.fields.some((field) => {
      const before = snapshot[field] === null || snapshot[field] === undefined ? '' : String(snapshot[field]).trim();
      return before !== current[field];
    });
    if (differs) changed.push(group.key);
  }
  return changed;
}

function formatDateEs(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return '';
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${Number(m[3])} ${months[Number(m[2]) - 1] || ''} ${m[1]}`.trim();
}

function priceText(event) {
  if (event?.price_type === 'gratis' || event?.price_type === 'free') return 'gratis';
  const price = String(event?.price || '').trim();
  // Price 0 sin tipo gratis explícito: precio no publicado, no «desde $0».
  if (!price || /^(?:[$€£]\s*)?0+(?:[.,]0+)?(?:\s*[A-Z]{3})?$/i.test(price)) return '';
  return `desde ${price.startsWith('$') ? price : `$${price}`}`;
}

// Aviso de cambio: dice qué cambió y el valor NUEVO, sin inventar el
// que falte. Devuelve null si no hay cambio real que anunciar.
export function buildChangeAlert(event, changedKeys) {
  const title = toTitleCaseIfUpper(event?.title);
  if (!title || !changedKeys?.length) return null;
  const labels = FIELD_GROUPS.filter((g) => changedKeys.includes(g.key)).map((g) => g.label);
  const what = labels.length > 1
    ? `${labels.slice(0, -1).join(', ')} y ${labels[labels.length - 1]}`
    : labels[0];
  const details = [];
  if (changedKeys.includes('fecha')) {
    const date = formatDateEs(event.date);
    const time = formatReminderTime(event.time);
    if (date) details.push(`Nueva fecha: ${date}${time ? `, ${time}` : ''}`);
  }
  if (changedKeys.includes('lugar') && event.venue_name) details.push(`Nuevo lugar: ${event.venue_name}`);
  if (changedKeys.includes('precio')) {
    const price = priceText(event);
    if (price) details.push(`Precio: ${price}`);
  }
  const body = `Cambió ${what} de este evento que guardaste.${details.length ? ` ${details.join('. ')}.` : ''}`;
  const imageUrl = eventNotificationImage(event);
  return {
    title: `Actualización: ${title}`,
    body,
    deepLink: eventUrl(event),
    ...(imageUrl ? { imageUrl } : {}),
  };
}
