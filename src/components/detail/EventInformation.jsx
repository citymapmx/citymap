import React, { useState } from 'react';
import Icon from '../ui/Icon.jsx';
import { getEventPrice, getEventLinks, splitDescription } from '../../lib/eventDetails.js';
import { getEventCalendarUrl } from '../../lib/eventCalendar.js';
import { isPrivateEvent } from '../../lib/privateEvents.js';
import { isSportsEvent } from '../../lib/sportsEvent.js';
import { countdownEvento } from '../../lib/countdownEvento.js';
import { useTranslation } from '../../hooks/useTranslation.js';

function dateLabel(value, options, locale = 'es-MX') {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return '';
  const date = new Date(`${value}T12:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return '';
  return date.toLocaleDateString(locale, { timeZone: 'UTC', ...options });
}
function timeLabel(value, lang = 'es') {
  if (!/^\d{1,2}:\d{2}(?::\d{2})?$/.test(value || '')) return '';
  const [hours, minutes] = value.split(':').map(Number);
  if (hours > 23 || minutes > 59) return '';
  const suffix = lang === 'en' ? (hours >= 12 ? 'PM' : 'AM') : (hours >= 12 ? 'p. m.' : 'a. m.');
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

// Información del evento: fecha, lugar y entradas en una sola tarjeta,
// sin etiquetas ("Cuándo", "Dónde") — el icono ya dice qué es cada dato.
// La descripción ("Acerca del evento") va dentro de la tarjeta, al
// final: opción A (Jonathan, 16 dic 2026) fecha y lugar arriba,
// descripción abajo, con píldora de cuenta atrás bajo el título.
// La barra fija de boletos vive en EventTicketBar (exportada aquí abajo):
// el modal la pinta como hija directa del wrapper del detalle, NO dentro
// de esta tarjeta — dentro de aquí su bloque contenedor terminaba a mitad
// del contenido y la barra se iba al bajar en vez de quedarse pegada
// abajo. La tarjeta de fecha lleva «Añadir a mi calendario» (enlace a
// Google Calendar con fecha, hora, título y recinto reales del evento).
// El recinto se muestra en la fila de lugar, junto a la dirección
// (antes lo mostraba la cabecera bajo la foto). Si la dirección ya
// lo trae («Auditorio Telmex, Industrial los Belenes…»), no se
// repite: la fila solo lleva la dirección.
// hidePriceRow: el precio ya se muestra en la fila superior del modal.
// En la barra fija NO va el precio (nov 2026, Jonathan): solo el botón
// de boletos y el compartir; el precio queda en la fila de precio de
// esta tarjeta (y en la fila superior del modal).
// El corazón para guardar NO va aquí: va arriba, sobre la foto, a lado
// del compartir (PR #219; antes estuvo en esta barra, PR #216).
export function EventTicketBar({ event, T, hideTickets = false, onShare = null }) {
  const { t } = useTranslation();
  const price = getEventPrice(event);
  const links = getEventLinks(event);
  // Opción A (Jonathan, 16 dic 2026): en eventos gratuitos no hay
  // botón de entradas; las acciones útiles (Cómo llegar / Compartir)
  // van en la tarjeta de datos.
  const showLinks = !hideTickets && links.length > 0 && !price?.free;
  // Etiqueta del botón de entradas según la boletera (misma lógica de
  // antes) y botón reutilizable: el primero va lleno y junto al de
  // compartir; los demás, en borde, apilados debajo.
  const ticketLabel = (link) => {
    const ticketSeller = ['tiqets', 'comprar_entradas'].includes(link.platform);
    return link.platform === 'whatsapp' ? t("eventos_consultar_whatsapp", "Consultar por WhatsApp") : ticketSeller && price && !price.free ? t("eventos_comprar_boletos", "Comprar boletos") : t("eventos_consultar_entradas", "Consultar entradas");
  };
  const ticketButton = (link, primary) => (
    <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer" style={{ ...(primary ? { flex: 1 } : {}), display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, padding: '10px 14px', boxSizing: 'border-box', borderRadius: 12, border: primary ? 0 : `1px solid ${T.border}`, background: primary ? (T.dark ? T.greenD : T.text) : 'transparent', color: primary ? T.bg : T.text, textDecoration: 'none', fontSize: 16, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 0.5, textAlign: 'center' }}>{ticketLabel(link)}{links.length > 1 ? ` · ${new URL(link.url).hostname.replace(/^www\./, '')}` : ''}<Icon name="arrow_right" size={18} /></a>
  );
  // Hija directa del wrapper del modal (maxWidth 460): su bloque
  // contenedor es todo el contenido del detalle, así el sticky
  // bottom:0 la mantiene pegada abajo durante todo el scroll y al
  // llegar al final queda en su sitio, sin tapar el último botón.
  if (!showLinks) return null;
  return (
    <div style={{ position: 'sticky', bottom: 0, zIndex: 5, padding: '20px 16px calc(8px + env(safe-area-inset-bottom, 0px))', background: `linear-gradient(180deg, transparent, ${T.bg} 55%)` }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          {ticketButton(links[0], true)}
          {onShare && <button type="button" aria-label={t("eventos_compartir_evento", "Compartir evento")} onClick={onShare} style={{ flexShrink: 0, width: 48, minHeight: 48, borderRadius: 12, border: `1px solid ${T.border}`, background: 'transparent', color: T.text, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}><Icon name="share" size={20} color={T.text} /></button>}
        </div>
        {links.slice(1).map((link) => ticketButton(link, false))}
      </div>
    </div>
  );
}

// Tarjeta unificada (PR #228, Jonathan 11 nov 2026, capturas del
// detalle de Calamaro): la tarjeta de información lleva degradado
// vertical #34383B → #050505 con texto blanco, fijo en los dos modos.
// `unified` = el reproductor de Apple Music va pegado debajo: la
// tarjeta pierde su sombra y su margen inferior para fundirse con él
// en una sola tarjeta (PR #231: las 4 esquinas redondeadas — la
// información `20px 20px 0 0`, el reproductor `0 0 20px 20px`). Sin
// reproductor, la tarjeta lleva el radio completo (20, como antes)
// y su sombra. La descripción («Acerca del evento») va dentro de la
// tarjeta, al final, después de fecha/lugar (opción A, 16 dic 2026).
export default function EventInformation({ event, associatedBiz, T, hideTickets = false, hidePriceRow = false, unified = false, onShare = null }) {
  const { t, lang } = useTranslation();
  const locale = lang === 'en' ? 'en-US' : 'es-MX';
  const price = getEventPrice(event);
  const links = getEventLinks(event);
  const showLinks = !hideTickets && links.length > 0 && !price?.free;
  const start = dateLabel(event.date, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }, locale);
  // El año del fin solo se repite si cambia de año: "vie, 20 de noviembre
  // de 2026 al 21 de noviembre" en vez de repetir "de 2026" y partirse mal.
  const endYear = event.end_date > event.date ? new Date(`${event.end_date}T12:00:00Z`).getUTCFullYear() : null;
  const startYear = event.date ? new Date(`${event.date}T12:00:00Z`).getUTCFullYear() : null;
  const end = event.end_date > event.date ? dateLabel(event.end_date, { day: 'numeric', month: 'long', ...(endYear !== startYear ? { year: 'numeric' } : {}) }, locale) : '';
  const times = [timeLabel(event.time, lang), timeLabel(event.end_time, lang)].filter(Boolean).join(' – ');
  // Evento recurrente semanal (is_recurring, píldora «Cada semana»):
  // en vez del rango date–end_date («19 de noviembre de 2026 al 13 de
  // mayo de 2027») la ficha dice el día que se repite («Todos los
  // jueves»). El día sale de la fecha del evento: es un día de
  // calendario, el mismo en cualquier zona horaria, calculado con el
  // mismo dateLabel UTC de la línea para que nunca discrepe de la
  // fecha que se muestra. Sin fecha válida no hay etiqueta y la línea
  // cae al rango de siempre. En español «Todos los» pide el día en
  // plural: sábado→sábados, domingo→domingos (lunes–viernes ya son
  // invariables); en inglés el día va en singular («Every Saturday»).
  // El placeholder se llama igual en los dos diccionarios (${dia}):
  // la paridad de placeholders de i18n.test.js lo exige.
  const weekday = event.is_recurring ? dateLabel(event.date, { weekday: 'long' }, locale) : '';
  const weekdayShown = lang === 'es' ? ({ 'sábado': 'sábados', 'domingo': 'domingos' }[weekday] || weekday) : weekday;
  const recurringLabel = weekdayShown ? t("eventos_todos_los_dias", "Todos los ${dia}", { dia: weekdayShown }) : '';
  const dateText = recurringLabel || (start ? `${start}${end ? (lang === 'en' ? ` to ${end}` : ` al ${end}`) : ''}` : '');
  const venue = event.venue_name || associatedBiz?.name;
  const address = event.venue_address || associatedBiz?.address;
  const coordinates = event.lat !== null && event.lat !== undefined && event.lat !== '' && event.lng !== null && event.lng !== undefined && event.lng !== '' && Number.isFinite(Number(event.lat)) && Number.isFinite(Number(event.lng));
  const destination = coordinates ? `${event.lat},${event.lng}` : [venue, address].filter(Boolean).join(', ');
  // El recinto va en la fila de lugar, junto a la dirección. Si la
  // dirección ya lo incluye («Auditorio Telmex, Industrial los
  // Belenes…»), no se repite: se compara por palabras completas en
  // orden, no por subcadena, para no esconderlo por una coincidencia
  // parcial («La» dentro de «Guadalajara»).
  const words = (s) => (s || '').toLowerCase().replace(/[^a-z0-9áéíóúñü]+/g, ' ').split(' ').filter(Boolean);
  const venueWords = words(venue);
  const addressWords = words(address);
  const venueInAddress = venueWords.length > 0 && addressWords.some((_, i) => venueWords.every((w, j) => addressWords[i + j] === w));
  const showVenueLine = Boolean(venue && !venueInAddress);
  // Deportivo sin hora/precio (Jonathan, 13 dic 2026): no se pone
  // nada — ni «Hora por confirmar» ni «Precio no publicado» — en
  // ninguna superficie deportiva. Los eventos normales conservan R2.
  const isSports = isSportsEvent(event);
  const showPriceRow = Boolean(!hideTickets && !hidePriceRow && (price ? !(isPrivateEvent(event) && price.free) : !isPrivateEvent(event) && !isSports));
  // «Añadir a mi calendario»: enlace a Google Calendar con fecha, hora,
  // título y recinto reales del evento; null si la fecha no es válida.
  const calendarUrl = getEventCalendarUrl(event);
  // Cuenta atrás honesta (opción A, Jonathan 16 dic 2026): solo días,
  // sin inventar hora. Recurrentes no llevan (su fecha es el arranque
  // de la serie); en curso (date <= hoy <= end_date) dice «Hoy».
  const nowLocal = new Date();
  const todayStr = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, '0')}-${String(nowLocal.getDate()).padStart(2, '0')}`;
  const countdown = event.is_recurring ? null
    : (event.date && event.end_date && event.date <= todayStr && todayStr <= event.end_date)
      ? { kind: 'hoy', days: 0 }
      : countdownEvento(event.date, todayStr);
  const showCountdown = Boolean(countdown && ['hoy', 'manana', 'en_dias'].includes(countdown.kind));
  // Sin círculo con el número en ningún caso (Jonathan, 16 dic 2026):
  // con «0 Hoy» se veía raro (captura de Navidalia) y con «38 /
  // Faltan 38 días» el número se repetía (captura América vs León).
  // Cuando es hoy va punto verde y texto según el caso: un solo día
  // «¡Es hoy!», empieza hoy y sigue «Empieza hoy», y ya en curso
  // (empezó antes y hoy sigue) «En curso · Hoy». «Mañana» y «Faltan
  // N días» van solo con su texto, sin número repetido.
  const isToday = showCountdown && countdown.kind === 'hoy';
  const todayLabel = event.date && event.date < todayStr
    ? t("eventos_cuenta_en_curso_hoy", "En curso · Hoy")
    : event.end_date && event.end_date > todayStr
      ? t("eventos_cuenta_empieza_hoy", "Empieza hoy")
      : t("eventos_cuenta_hoy", "¡Es hoy!");
  const countdownLabel = !showCountdown ? '' : isToday
    ? todayLabel
    : countdown.kind === 'manana'
      ? t("eventos_cuenta_manana", "Mañana")
      : t("eventos_faltan_dias", "Faltan ${dias} días", { dias: countdown.days });
  const { lead, paragraphs } = splitDescription(event.description);
  const hasDescription = Boolean(lead || paragraphs.length > 0);
  const hasInfo = Boolean((start || times) || (venue || address || coordinates) || showPriceRow);
  const [expanded, setExpanded] = useState(false);
  const shownParagraphs = expanded ? paragraphs : paragraphs.slice(0, 2);
  const needsMore = paragraphs.length > 2;
  const rowStyle = { display: 'flex', gap: 12, alignItems: 'flex-start', padding: '12px 0', textAlign: 'left' };
  const iconStyle = { flexShrink: 0, marginTop: 2 };
  return <>
    {(hasInfo || hasDescription) && <div style={{ background: 'linear-gradient(180deg, #34383B 0%, #050505 100%)', borderRadius: unified ? '20px 20px 0 0' : 20, padding: '2px 16px', boxShadow: unified ? 'none' : T.shadow, marginBottom: unified ? 0 : (event.description || showLinks ? 22 : 0) }}>
      {showCountdown && <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, maxWidth: '100%', boxSizing: 'border-box', margin: '14px 0 4px', padding: '8px 14px', borderRadius: 9999, background: 'rgba(255,255,255,0.10)', border: '1px solid rgba(255,255,255,0.18)' }}>
        {isToday && <span aria-hidden="true" style={{ flexShrink: 0, width: 9, height: 9, borderRadius: '50%', background: '#22C55E', boxShadow: '0 0 0 3px rgba(34,197,94,0.25)' }} />}
        <span style={{ minWidth: 0, color: '#FFFFFF', fontSize: 15, fontWeight: 800, lineHeight: 1.3 }}>{countdownLabel}</span>
      </div>}
      {(start || times) && <div style={rowStyle}>
        <Icon name="calendar" size={26} color="#FFFFFF" style={iconStyle} />
        <div style={{ minWidth: 0 }}>
          {dateText && <p style={{ margin: 0, color: '#FFFFFF', fontSize: 15, lineHeight: 1.5, fontWeight: 650, textWrap: 'balance' }}>{dateText}</p>}
          {/* La hora con peso visual (Jonathan, 16 dic 2026, captura
              América vs León: en gris chico «no se nota»): blanco,
              más grande que la fecha y en negrita. «Hora por
              confirmar» se queda apagada: no es una hora real. */}
          {times && <p style={{ margin: dateText ? '3px 0 0' : 0, color: '#FFFFFF', fontSize: 17, lineHeight: 1.4, fontWeight: 850, letterSpacing: 0.2 }}>{times}</p>}
          {/* R2 (UX 26 nov 2026): con fecha pero sin hora, «Hora por
              confirmar» en vez de silencio — no es lo mismo que un
              evento de todo el día. En deportivos no va (13 dic 2026:
              sin hora no se pone nada). */}
          {!times && start && !isSports && <p style={{ margin: dateText ? '3px 0 0' : 0, color: 'rgba(255,255,255,0.75)', fontSize: 14, lineHeight: 1.5 }}>{t("eventos_hora_por_confirmar", "Hora por confirmar")}</p>}
          {calendarUrl && <a href={calendarUrl} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, marginTop: 2, color: '#FFFFFF', fontSize: 13, fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3 }}><Icon name="calendar" size={14} color="#FFFFFF" />{t("eventos_anadir_calendario", "Añadir a mi calendario")}</a>}
        </div>
      </div>}
      {(venue || address || coordinates) && <div style={rowStyle}>
        <Icon name="map-pin" size={26} color="#FFFFFF" style={iconStyle} />
        <div style={{ minWidth: 0 }}>
          {showVenueLine && <p style={{ margin: 0, color: '#FFFFFF', fontWeight: 650, fontSize: 15, lineHeight: 1.5 }}>{venue}</p>}
          {address && <p style={{ margin: showVenueLine ? '3px 0 0' : 0, color: 'rgba(255,255,255,0.75)', fontSize: 14, lineHeight: 1.5 }}>{address}</p>}
          {/* Sin enlace «Cómo llegar ↗» bajo la dirección (Jonathan,
              16 dic 2026): duplicaba el botón de abajo. */}
        </div>
      </div>}
      {showPriceRow && <div style={rowStyle}>
        <Icon name="ticket" size={26} color="#FFFFFF" style={iconStyle} />
        {/* R2 (UX 26 nov 2026): sin precio publicado la fila dice
            «Precio no publicado» — no es «gratis» ni falta de datos.
            En deportivos la fila ni se pinta sin precio (13 dic 2026). */}
        <div><p style={{ margin: 0, color: '#FFFFFF', fontSize: 15, lineHeight: 1.5, fontWeight: 650 }}>{price ? price.text : t("eventos_precio_no_publicado", "Precio no publicado")}</p></div>
      </div>}
      {/* Botones Cómo llegar / Compartir en TODOS los eventos, también
          de pago y sin precio publicado (Jonathan, 16 dic 2026: en el
          de béisbol no salían; solo salían en gratuitos). La barra fija
          de abajo sigue con Comprar boletos / Consultar entradas. */}
      {(destination || onShare) && <div style={{ display: 'flex', gap: 8, padding: '4px 0 14px' }}>
        {destination && <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`} target="_blank" rel="noopener noreferrer" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 48, borderRadius: 12, background: '#FFFFFF', color: '#18181B', textDecoration: 'none', fontSize: 15, fontWeight: 800 }}>{t("como_llegar", "Cómo llegar")}</a>}
        {onShare && <button type="button" onClick={onShare} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48, borderRadius: 12, border: '1px solid rgba(255,255,255,0.35)', background: 'transparent', color: '#FFFFFF', fontSize: 15, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer' }}><Icon name="share" size={16} color="#FFFFFF" />{t("compartir", "Compartir")}</button>}
      </div>}
      {hasDescription && <section style={{ textAlign: 'left', padding: '14px 0 12px', borderTop: '1px solid rgba(255,255,255,0.14)' }}><h2 style={{ margin: '0 0 8px', color: '#FFFFFF', fontSize: 17, fontWeight: 800 }}>{t("eventos_acerca", "Acerca del evento")}</h2>
        {lead && <p style={{ margin: '0 0 10px', color: '#FFFFFF', fontSize: 16, lineHeight: 1.5, fontWeight: 700 }}>{lead}</p>}
        {shownParagraphs.map((p, i) => (
          <p key={i} style={{ margin: i === 0 ? 0 : '10px 0 0', color: 'rgba(255,255,255,0.75)', fontSize: 15, lineHeight: 1.5 }}>{p}</p>
        ))}
        {needsMore && (
          <button onClick={() => setExpanded(v => !v)} style={{ marginTop: 10, padding: 0, background: 'none', border: 'none', color: '#FFFFFF', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline', textUnderlineOffset: 3 }}>
            {expanded ? t("eventos_leer_menos", "Leer menos") : t("eventos_leer_mas", "Leer más")}
          </button>
        )}
      </section>}
    </div>}
  </>;
}

