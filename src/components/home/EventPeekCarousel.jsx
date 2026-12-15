import React from 'react';
import OptimizedImage from '../ui/OptimizedImage.jsx';
import { SRCSET_CARD } from '../../lib/utils.js';
import { EVENT_IMG_W } from '../../lib/eventPreload.js';
import EventPosterFallback from './EventPosterFallback.jsx';
import SportsEventPoster from '../events/SportsEventPoster.jsx';
import { sportsPosterForEvent } from '../../lib/sportsEvent.js';
import { useTranslation } from '../../hooks/useTranslation.js';
import { ShimmerBand } from '../ui/Skeleton.jsx';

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
// Cada tarjeta es SOLO el póster (3 dic 2026, Jonathan, captura de su
// iPhone en /tepic): una tarjeta con las 4 esquinas redondeadas, SIN la
// información de abajo (antes: póster arriba + cuerpo blanco con el
// título en 2 líneas y la meta fecha · recinto). La fecha queda solo en
// la píldora sobre el póster (datePill del llamador, «Hoy» / «Mañana» /
// día + número). El título del evento es solo texto alternativo de la
// imagen (alt) y etiqueta accesible de la tarjeta (aria-label), no
// visible — salvo el evento SIN póster, que conserva el título visible
// en su fallback (si no, no se sabría qué evento es). Al tocar una
// tarjeta se abre el evento (onSelect), como hacía la rueda.
export const MAX_EVENTS = 10;

// Placeholder de una tarjeta mientras su póster carga (nunca una tarjeta
// negra vacía): fondo claro u oscuro según el tema + el shimmer del repo
// (.skel-shimmer). Sin título visible: la tarjeta es solo el póster y el
// título vive solo en el alt/aria-label. Va DEBAJO del <img> (que lo
// tapa al cargar, con su fundido de opacidad).
function CardPlaceholder({ dark }) {
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: dark ? '#27272A' : '#e8ecf0', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <ShimmerBand />
    </div>
  );
}

export default function EventPeekCarousel({ events, onSelect, heading, datePill, T = {} }) {
  const { t } = useTranslation();
  // Título por defecto en t(): el llamador puede pasar su propio heading
  // (la página de ciudad pasa el suyo); si no, se traduce aquí. Sin
  // subtítulo (PR #196): el encabezado es solo el título de sección, con
  // el mismo tamaño y estilo que los demás títulos de la página.
  const headingText = heading ?? t('home_proximos_eventos', 'Próximos eventos');
  const items = (events || []).slice(0, MAX_EVENTS);
  const n = items.length;
  // INICIO-R9 (4 dic 2026): el brillo de las tarjetas (cardShineSweep
  // 7.5 s en bucle) animaba aunque el carrusel estuviera fuera de vista
  // al bajar en el inicio. IntersectionObserver pausa la animación
  // mientras no se ve y la reanuda al volver: el look NO cambia — cuando
  // se ve, el barrido es exactamente el mismo. Sin el observer
  // (navegador viejo) el brillo sigue como antes. La pausa vive en
  // App.jsx (`.card-shine-paused .card-shine::after`).
  const sectionRef = React.useRef(null);
  React.useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    // 13 dic 2026 (auditoría de animaciones): pausa POR TARJETA, no
    // por sección — las tarjetas fuera de vista horizontal también
    // barrían. IO detecta el recorte del carrusel.
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        entry.target.classList.toggle('card-shine-paused', !entry.isIntersecting);
      }
    }, { threshold: 0 });
    el.querySelectorAll('.card-shine').forEach((card) => io.observe(card));
    return () => io.disconnect();
  }, [n]);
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

  // Con UN solo evento la tarjeta quedaba pegada a la izquierda con todo
  // el hueco vacío a la derecha (captura de Jonathan, 21 Nov 2026): se
  // centra la fila y el snap pasa a 'center'. Solo con n === 1: con 2 o
  // más el centrado rompería el scroll (el contenido que rebasa se corta
  // por la izquierda y no se alcanza).
  const single = n === 1;

  return (
    <section ref={sectionRef} aria-label={headingText} style={{ marginBottom: 16 }}>
      {header}
      <div className="event-peek-row" style={{ display: 'flex', gap: 12, overflowX: 'auto', scrollSnapType: 'x mandatory', scrollPadding: '0 20px', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none', margin: '0 -20px', padding: '0 20px 16px', justifyContent: single ? 'center' : undefined }}>
        {items.map((item, i) => {
          // Póster deportivo calculado UNA vez por tarjeta (antes se
          // parseaba el título dos veces en cada render).
          const sportsPoster = item.img ? null : sportsPosterForEvent(item.raw || item);
          return (
            <article key={item.key} onClick={() => onSelect?.(item)} aria-label={item.title} className={!T.dark ? "card-shine" : undefined} style={{ flex: '0 0 min(28%, 300px)', scrollSnapAlign: single ? 'center' : 'start', borderRadius: 16, overflow: 'hidden', border: `1px solid ${T.border}`, background: T.card, cursor: 'pointer', boxShadow: '0 1px 6px rgba(0,0,0,0.07)' }}>
              <div style={{ position: 'relative', aspectRatio: '3 / 4', background: '#111' }}>
                {item.img ? (<><CardPlaceholder dark={T.dark} /><OptimizedImage src={item.img} alt={item.title || ''} widthRequest={EVENT_IMG_W} priority={i === 0} srcSetWidths={SRCSET_CARD} sizes="(max-width: 640px) 28vw, 300px" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', position: 'relative' }} /></>)  : sportsPoster ? <SportsEventPoster poster={sportsPoster} /> : <EventPosterFallback title={item.title} radius={0} />}
                {datePillTag(item)}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
