import React from 'react';
import OptimizedImage from '../ui/OptimizedImage.jsx';
import { SRCSET_CARD } from '../../lib/utils.js';
import { EVENT_IMG_W } from '../../lib/eventPreload.js';
import EventPosterFallback from './EventPosterFallback.jsx';
import { useTranslation } from '../../hooks/useTranslation.js';

// Carrusel B de «Próximos eventos» (2 dic 2026, Jonathan, opción B de
// la página de propuestas `propuestas-proximos-eventos-sin-movimiento`):
// la rueda 3D con giro automático se quita. El carrusel es una fila
// horizontal que se desliza con el dedo, con un pedazo de la siguiente
// tarjeta asomándose (peek). LIGERO para gama baja: solo desplazamiento
// nativo con scroll-snap, sin librerías, sin 3D, sin animaciones por
// JavaScript y sin giro automático. Nada de transforms 3D ni de bucles
// de animación en esta sección.
//
// Tarjetas CHICAS (3 dic 2026, Jonathan, captura de su Android): la
// tarjeta medía min(78%, 300px) y solo se veía una y un pedazo de la
// segunda. Ahora es min(28%, 300px): en un teléfono de 390 px la
// tarjeta mide ~109 px y se ven 3 completas + un adelanto de ~26 px de
// la siguiente; en escritorio el tope de 300 px queda igual que antes.
// Sin velo `scroll-fade-x` en la fila: su degradado de 48 px a la
// derecha se comería el adelanto de 26 px; el adelanto mismo es la
// señal de que hay más. Y `scroll-padding: 0 20px`: sin él, el snap
// obligatorio dejaba el scroll en 20 px al cargar y la primera tarjeta
// quedaba recortada 20 px a la izquierda (heredado de la rueda, #569);
// con el padding de scroll el primer punto de snap es 0 y la tarjeta
// queda al ras desde que carga.
//
// Cada tarjeta lleva foto (póster 3/4), título, fecha y lugar: la fecha
// va en la píldora sobre la foto (datePill del llamador, «Hoy» /
// «Mañana» / día + número) y en el cuerpo, la fecha corta o el rango
// (pillLabel) + el recinto o la ciudad. Al tocar una tarjeta se abre el
// evento (onSelect), como hacía la rueda.
export const MAX_EVENTS = 10;

// Placeholder de una tarjeta mientras su póster carga (nunca una tarjeta
// negra vacía): fondo claro u oscuro según el tema + el shimmer del repo
// (.skel-shimmer) + el título del evento. Va DEBAJO del <img> (que lo
// tapa al cargar, con su fundido de opacidad).
function CardPlaceholder({ title, dark }) {
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: dark ? '#232326' : '#e8ecf0', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, overflow: 'hidden' }}>
      <div className="skel-shimmer" />
      <span style={{ position: 'relative', color: dark ? '#fff' : '#333', fontSize: 12, fontWeight: 800, lineHeight: 1.35, textAlign: 'center', overflowWrap: 'anywhere' }}>{title}</span>
    </div>
  );
}

function shortDateLabel(value, lang) {
  if (!value) return '';
  const d = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  const label = d.toLocaleDateString(lang === 'en' ? 'en-US' : 'es-MX', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(/\.$/, '');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export default function EventPeekCarousel({ events, onSelect, cityName, pillLabel, heading, datePill, lang = 'es', T = {} }) {
  const { t } = useTranslation();
  // Título por defecto en t(): el llamador puede pasar su propio heading
  // (la página de ciudad pasa el suyo); si no, se traduce aquí. Sin
  // subtítulo (PR #196): el encabezado es solo el título de sección, con
  // el mismo tamaño y estilo que los demás títulos de la página.
  const headingText = heading ?? t('home_proximos_eventos', 'Próximos eventos');
  const items = (events || []).slice(0, MAX_EVENTS);
  const n = items.length;
  if (n === 0) return null;

  // Encabezado: solo el título de sección, mismo tamaño (22 px) y estilo
  // que los demás títulos de la página: mayúsculas y centrado.
  // Sin enlace «Ver todos los eventos» (27 nov 2026, Jonathan): se quita
  // de encima del carrusel; la lista completa sigue en la pestaña Eventos.
  const header = (
    <header style={{ margin: '0 20px 16px', textAlign: 'center' }}>
      <h2 style={{ margin: 0, fontFamily: 'var(--heading)', fontSize: 22, fontWeight: 900, letterSpacing: '-0.5px', textTransform: 'uppercase', color: T.text }}>{headingText}</h2>
    </header>
  );

  // Píldora de fecha en la parte superior de TODAS las tarjetas,
  // centrada (27 nov 2026, Jonathan): «Hoy», «Mañana» o día de la semana
  // + número («Martes 27»). El texto lo calcula el llamador con
  // formatWheelDayPill (src/lib/eventListing.js) en la zona horaria de
  // la ciudad del evento; sin esa prop no se pinta nada. Compacta (8 px,
  // padding 3px 8px, radio 8, top 6) y SIN mayúsculas: las etiquetas ya
  // vienen con mayúscula inicial. El fondo sigue siendo #111111 con
  // sombra, como la píldora de cuenta atrás del popup de evento en el
  // mapa (src/views/MapView.jsx).
  const datePillTag = (item) => {
    const label = datePill?.(item);
    if (!label) return null;
    return <span aria-hidden="true" style={{ position: 'absolute', top: 6, left: '50%', transform: 'translateX(-50%)', zIndex: 5, background: '#111111', color: '#fff', padding: '3px 8px', borderRadius: 8, fontSize: 8, fontWeight: 800, lineHeight: 1.2, letterSpacing: 0.5, boxShadow: '0 2px 8px rgba(0, 0, 0, 0.5)', whiteSpace: 'nowrap', pointerEvents: 'none' }}>{label}</span>;
  };

  // Fecha + lugar de la tarjeta: la fecha corta o el rango que pasa el
  // llamador (pillLabel; en la ciudad es «4 DIC» o «28 NOV — 6 DIC»)
  // y el recinto del evento o, si no lo trae, la ciudad.
  const metaFor = (item) => {
    const raw = item.raw || item;
    const dateText = pillLabel ? pillLabel(item) : shortDateLabel(raw.date || item.date, lang);
    const place = raw.venue_name || cityName?.(item.citySlug) || '';
    return [dateText, place].filter(Boolean).join(' · ');
  };

  // Con UN solo evento la tarjeta quedaba pegada a la izquierda con todo
  // el hueco vacío a la derecha (captura de Jonathan, 21 Nov 2026): se
  // centra la fila y el snap pasa a 'center'. Solo con n === 1: con 2 o
  // más el centrado rompería el scroll (el contenido que rebasa se corta
  // por la izquierda y no se alcanza).
  const single = n === 1;

  return (
    <section aria-label={headingText} style={{ marginBottom: 16 }}>
      {header}
      <div className="event-peek-row" style={{ display: 'flex', gap: 12, overflowX: 'auto', scrollSnapType: 'x mandatory', scrollPadding: '0 20px', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none', margin: '0 -20px', padding: '0 20px 16px', justifyContent: single ? 'center' : undefined }}>
        {items.map((item, i) => {
          const meta = metaFor(item);
          return (
            <article key={item.key} onClick={() => onSelect?.(item)} style={{ flex: '0 0 min(28%, 300px)', scrollSnapAlign: single ? 'center' : 'start', borderRadius: 16, overflow: 'hidden', border: `1px solid ${T.border}`, background: T.card, cursor: 'pointer', boxShadow: '0 1px 6px rgba(0,0,0,0.07)' }}>
              <div style={{ position: 'relative', aspectRatio: '3 / 4', background: '#111' }}>
                {item.img ? (<><CardPlaceholder title={item.title} dark={T.dark} /><OptimizedImage src={item.img} alt={item.title || ''} widthRequest={EVENT_IMG_W} priority={i === 0} srcSetWidths={SRCSET_CARD} sizes="(max-width: 640px) 28vw, 300px" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', position: 'relative' }} /></>) : <EventPosterFallback title={item.title} radius={0} />}
                {datePillTag(item)}
              </div>
              <div style={{ padding: '8px 10px 12px', background: T.card }}>
                <h3 style={{ fontSize: 12, fontWeight: 800, color: T.text, lineHeight: 1.3, margin: '0 0 6px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{item.title}</h3>
                {meta ? <p style={{ fontSize: 11, lineHeight: 1.3, color: T.sub, margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{meta}</p> : null}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
