import { useUIStore } from '../store/useUIStore.js';
import { getT } from '../lib/constants.js';
import { getEventCalendarUrl } from '../lib/eventCalendar.js';
import { useTranslation } from '../hooks/useTranslation.js';
import Icon from './ui/Icon.jsx';

// Fecha corta del evento («vie 12 feb 2027» / «Fri, Feb 12, 2027»):
// se arma por partes porque el formato largo de es-MX («vie, 12 de feb
// de 2027») no cabe bien en la línea del título. Día de calendario en
// UTC, como dateLabel de EventInformation, para que nunca se mueva por
// la zona horaria del teléfono.
function eventDateLabel(value, lang) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return '';
  const date = new Date(`${value}T12:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return '';
  const parts = new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'es-MX', {
    timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  }).formatToParts(date);
  const part = type => (parts.find(p => p.type === type)?.value || '').replace(/\.$/, '');
  const [weekday, day, month, year] = [part('weekday'), part('day'), part('month'), part('year')];
  if (!weekday || !day || !month || !year) return '';
  return lang === 'en' ? `${weekday}, ${month} ${day}, ${year}` : `${weekday} ${day} ${month} ${year}`;
}

// Hora «HH:MM» (24 h, la de la base) → «8:00 p. m.» / «8:00 PM», el
// mismo formato de 12 h de la ficha (timeLabel de EventInformation).
function eventTimeLabel(value, lang) {
  if (!/^\d{1,2}:\d{2}(?::\d{2})?$/.test(value || '')) return '';
  const [hours, minutes] = value.split(':').map(Number);
  if (hours > 23 || minutes > 59) return '';
  const suffix = lang === 'en' ? (hours >= 12 ? 'PM' : 'AM') : (hours >= 12 ? 'p. m.' : 'a. m.');
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

// Tarjeta «Evento guardado» al marcar favorito un evento: ofrece
// añadirlo al calendario. Diseño A elegido por Jonathan (11 dic 2026,
// captura del Mochakk): modal centrado en medio de la pantalla con
// fondo oscurecido y ligero difuminado, en vez de la tarjeta flotante
// anclada abajo que se veía mal. El corazón es el mismo de la ficha
// (heart_overlay_f, rojo relleno al guardar), dentro del círculo
// rosado suave de la maqueta. En modo oscuro la tarjeta sigue el tema
// (T.white/T.text/T.sub) sin cambiar el aspecto claro de la opción A.
// Comportamiento intacto: añadir abre el mismo enlace de calendario y
// cierra; «Ahora no», la X y tocar el fondo cierran sin hacer nada más.
export default function EventReminderPrompt() {
  const { t, lang } = useTranslation();
  const event = useUIStore(s => s.eventReminder);
  const dismiss = useUIStore(s => s.setEventReminder);
  const T = getT(useUIStore(s => s.dark));
  if (!event) return null;
  const url = getEventCalendarUrl(event);
  const dateLabel = eventDateLabel(event.date, lang);
  const timeLabel = eventTimeLabel(event.time, lang);
  const whenLabel = dateLabel ? `${dateLabel}${timeLabel ? `, ${timeLabel}` : ''}` : '';
  const eventLine = [event.title, whenLabel].filter(Boolean).join(' · ');
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 100010, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 22, boxSizing: 'border-box' }}>
      <div aria-hidden="true" onClick={() => dismiss(null)} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.55)', backdropFilter: 'blur(3px)', WebkitBackdropFilter: 'blur(3px)' }} />
      <aside role="dialog" aria-modal="true" aria-label={t("eventos_recordar_aria", "Recordar evento guardado")} style={{ position: 'relative', width: '100%', maxWidth: 400, maxHeight: 'calc(100dvh - 44px)', overflowY: 'auto', boxSizing: 'border-box', background: T.white, color: T.text, borderRadius: 24, padding: '26px 22px 18px', boxShadow: '0 24px 60px rgba(0,0,0,.45)', textAlign: 'center' }}>
        <button type="button" aria-label={t("eventos_cerrar_recordatorio", "Cerrar opciones del evento guardado")} onClick={() => dismiss(null)} style={{ position: 'absolute', top: 10, right: 10, width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', border: 0, borderRadius: '50%', background: 'transparent', color: T.sub, padding: 0, cursor: 'pointer', fontSize: 20, lineHeight: 1 }}>×</button>
        <div aria-hidden="true" style={{ width: 54, height: 54, borderRadius: '50%', background: T.dark ? 'rgba(255,45,85,.16)' : 'rgb(254,226,226)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
          <Icon name="heart_overlay_f" size={26} color="none" />
        </div>
        <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800, lineHeight: 1.3 }}>{t("eventos_guardado", "Evento guardado")}</h2>
        {eventLine && <div style={{ fontSize: 14, marginTop: 4, color: T.sub, overflowWrap: 'anywhere' }}>{eventLine}</div>}
        {url && <>
          <p style={{ fontSize: 14, lineHeight: 1.45, margin: '10px 0 18px', color: T.text, opacity: 0.78 }}>{t("eventos_recordar_desc", "¿Quieres recordarlo? Añádelo a tu calendario y configura una alerta.")}</p>
          <a href={url} target="_blank" rel="noopener noreferrer" onClick={() => dismiss(null)} style={{ display: 'block', width: '100%', boxSizing: 'border-box', background: T.dark ? T.greenD : T.text, color: T.bg, padding: 14, borderRadius: 14, textDecoration: 'none', fontSize: 15, fontWeight: 700, textAlign: 'center' }}>{t("eventos_anadir_calendario", "Añadir a mi calendario")}</a>
        </>}
        <button type="button" onClick={() => dismiss(null)} style={{ display: 'block', width: '100%', boxSizing: 'border-box', marginTop: url ? 8 : 18, border: 0, borderRadius: 14, background: 'transparent', color: T.sub, padding: 12, fontSize: 15, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>{t("eventos_ahora_no", "Ahora no")}</button>
      </aside>
    </div>
  );
}
