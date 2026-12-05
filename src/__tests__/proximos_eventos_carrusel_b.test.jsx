import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import EventPeekCarousel, { MAX_EVENTS } from '../components/home/EventPeekCarousel.jsx';
import { EVENT_IMG_W } from '../lib/eventPreload.js';

function makeEvent(i) {
  return {
    key: `e-${i}`,
    kind: 'eventos',
    title: `Evento ${i + 1}`,
    subtitle: `2026-11-${10 + i} · Recinto ${i + 1} · Guadalajara`,
    img: `https://example.supabase.co/poster-${i + 1}.jpg`,
    date: `2026-11-${10 + i}`,
    citySlug: 'guadalajara',
    raw: { id: i + 1, venue_name: `Recinto ${i + 1}` },
  };
}

const events = Array.from({ length: 12 }, (_, i) => makeEvent(i));

function renderCarousel(props = {}) {
  return renderToStaticMarkup(
    <EventPeekCarousel
      events={events}
      onSelect={() => {}}
      T={{ text: '#111', sub: '#666', border: '#ddd', card: '#fff' }}
      {...props}
    />,
  );
}

describe('próximos eventos: carrusel B (sin movimiento, con peek)', () => {
  it('renders one card per event, capped at the next 10', () => {
    const html = renderCarousel();
    expect(MAX_EVENTS).toBe(10);
    expect(html.match(/<article/g)).toHaveLength(10);
    // La tarjeta es solo el póster (3 dic 2026, Jonathan): el título no
    // se ve, vive solo en el alt de la imagen y en el aria-label de la
    // tarjeta.
    expect(html).toContain('alt="Evento 1"');
    expect(html).toContain('aria-label="Evento 1"');
    expect(html).toContain('alt="Evento 10"');
    expect(html).not.toContain('<h3');
    // The 11th and 12th events stay out of the carousel.
    expect(html).not.toContain('Evento 11');
    expect(html).not.toContain('Evento 12');
  });

  it('the row scrolls with the finger: native scroll-snap, no auto-rotate, no 3D', () => {
    const html = renderCarousel();
    expect(html).toContain('scroll-snap-type:x mandatory');
    expect(html).toContain('overflow-x:auto');
    expect(html).toContain('scroll-snap-align:start');
    // Sin tambor, sin puntos, sin pie con el nombre del evento de enfrente.
    expect(html).not.toContain('event-wheel-drum');
    expect(html).not.toContain('event-wheel-dot');
    expect(html).not.toContain('event-wheel-front-name');
    expect(html).not.toContain('event-wheel-face');
    expect(html).not.toContain('event-wheel-shade');
    // Nada de 3D en el render: ni rotaciones ni perspectiva.
    expect(html).not.toContain('rotateY');
    expect(html).not.toContain('perspective');
    // Y nada de eso en el fuente: sin bucle requestAnimationFrame, sin
    // intervalo de auto-avance, sin resortes. El IntersectionObserver
    // SÍ se permite desde INICIO-R9 (4 dic 2026): no mueve el
    // carrusel ni lo auto-avanza, solo pausa el brillo de las tarjetas
    // (card-shine-paused) mientras la fila no se ve; al volver a verse,
    // el barrido sigue igual. Sin scrollTo/scrollBy: nada lo desplaza.
    const src = readFileSync(new URL('../components/home/EventPeekCarousel.jsx', import.meta.url), 'utf8');
    expect(src).not.toContain('requestAnimationFrame');
    expect(src).not.toContain('setInterval');
    expect(src).toContain('IntersectionObserver');
    expect(src).toContain('card-shine-paused');
    expect(src).not.toContain('scrollTo');
    expect(src).not.toContain('scrollBy');
    expect(src).not.toContain('rotateY');
    expect(src).not.toContain('perspective');
    expect(src).not.toContain('spring');
    expect(src).not.toContain('autoRotate');
    expect(src).not.toContain('AUTO_');
  });

  it('the next card peeks: at least 3 full cards fit on a 390 px phone', () => {
    const html = renderCarousel();
    // Tarjetas chicas (3 dic 2026, Jonathan: «se ven al menos 3
    // tarjetas»): min(28%, 300px). En un teléfono de 390 px la tarjeta
    // mide ~109 px: 3 completas (3×109 + 2×12 de hueco = 351 px) y se
    // asoma la siguiente (~26 px + el hueco de 12 px). En escritorio el
    // tope de 300 px queda igual que antes.
    expect(html).toMatch(/min\(28%, ?300px\)/);
    expect(html).toContain('gap:12px');
    expect(html).not.toContain('0 0 170px');
    // Sin velo scroll-fade-x en la fila: su degradado de 48 px a la
    // derecha se comería el adelanto de 26 px; el adelanto mismo es la
    // señal de que hay más para deslizar.
    expect(html).not.toContain('scroll-fade-x');
    // scroll-padding para que el primer punto de snap sea 0: sin él el
    // snap obligatorio dejaba el scroll en 20 px al cargar y la primera
    // tarjeta quedaba recortada (heredado de la rueda, #569).
    expect(html).toContain('scroll-padding:0 20px');
  });

  it('each card is only the poster: no visible title or meta below it', () => {
    // La tarjeta es solo el póster con las 4 esquinas redondeadas
    // (3 dic 2026, Jonathan): sin cuerpo blanco abajo, sin título
    // visible en 2 líneas ni meta fecha · recinto. El título vive solo
    // en el alt y en el aria-label; la fecha, solo en la píldora.
    const html = renderCarousel({ events: events.slice(0, 3), datePill: () => 'Hoy' });
    expect(html.match(/<article/g)).toHaveLength(3);
    expect(html).toContain('poster-1.jpg');
    expect(html).not.toContain('<h3');
    expect(html).not.toContain('font-size:11px');
    expect(html).not.toContain('font-size:12px');
    expect(html).not.toContain('Recinto 1');
    expect(html).not.toContain('Recinto 2');
    expect(html).not.toContain('Recinto 3');
    // Sin fecha visible en el cuerpo: ni la corta del evento ni el rango.
    expect(html).not.toMatch(/10 de nov/i);
    // El título sigue en el alt y en el aria-label de cada tarjeta.
    expect(html).toContain('alt="Evento 1"');
    expect(html).toContain('aria-label="Evento 1"');
    expect(html).toContain('alt="Evento 3"');
    // La píldora de fecha sí sigue sobre el póster.
    expect(html.match(/>Hoy</g)).toHaveLength(3);
    expect(html).toContain('background:#111111');
    // La tarjeta tiene las 4 esquinas redondeadas (radio 16, sin cuerpo
    // que las rompa abajo).
    expect(html).toContain('border-radius:16px');
  });

  it('shows the heading without a subheading, same size as the other section titles', () => {
    const html = renderCarousel();
    expect(html).toContain('Próximos eventos');
    // Sin subtítulo (PR #196): ni el de ciudad ni el global aparecen.
    expect(html).not.toContain('Los eventos que vienen en tu ciudad');
    expect(html).not.toContain('Los eventos que vienen en todas las ciudades');
    // Título de sección unificado: 22 px como «Para cerrar el día» y
    // «Los 5 imperdibles», en mayúsculas y centrado.
    expect(html).toContain('font-size:22px');
    expect(html).toContain('text-transform:uppercase');
    expect(html).toContain('text-align:center');
  });

  it('does not render the «Ver todos los eventos» link above the carousel', () => {
    // 27 nov 2026, Jonathan: el enlace se quita de encima del carrusel;
    // la lista completa sigue en la pestaña Eventos. Aunque se pase la
    // prop vieja, no se pinta nada.
    const html = renderCarousel({ seeAllHref: '/eventos' });
    expect(html).toContain('Próximos eventos');
    expect(html).not.toContain('Ver todos los eventos');
    expect(html).not.toContain('/eventos');
  });

  it('shows the compact date pill on every card (Hoy / Mañana / weekday+day), never «ES HOY»', () => {
    // Sin datePill no hay píldora.
    expect(renderCarousel()).not.toContain('background:#111111');
    const labels = { 'e-1': 'Hoy', 'e-2': 'Mañana', 'e-3': 'Martes 27' };
    const html = renderCarousel({ datePill: (item) => labels[item.key] || 'Viernes 30' });
    expect(html.match(/>Hoy</g)).toHaveLength(1);
    expect(html.match(/>Mañana</g)).toHaveLength(1);
    expect(html.match(/>Martes 27</g)).toHaveLength(1);
    expect(html.match(/>Viernes 30</g)).toHaveLength(7);
    // Una píldora por tarjeta, en la parte superior y centrada.
    expect(html.match(/background:#111111/g)).toHaveLength(10);
    expect(html).not.toContain('Es hoy');
    expect(html).not.toContain('🎉');
    // Compacta (8 px, 3px 8px, radio 8, top 6), igual que en la rueda.
    expect(html).toContain('font-size:8px');
    expect(html).toContain('padding:3px 8px');
    expect(html).toContain('border-radius:8px');
    expect(html).toContain('top:6px');
    // Sin mayúsculas: las etiquetas ya vienen con mayúscula inicial.
    const pills = [...html.matchAll(/<span aria-hidden="true" style="([^"]*)">(Hoy|Mañana|Martes 27|Viernes 30)<\/span>/g)];
    expect(pills).toHaveLength(10);
    expect(pills.every((m) => !m[1].includes('text-transform'))).toBe(true);
  });

  it('shows the black fallback with the title for events without a poster', () => {
    const noImg = [{ ...makeEvent(0), img: null }, ...events.slice(1)];
    const html = renderCarousel({ events: noImg });
    // Excepción (3 dic 2026, Jonathan): sin póster, el título sí se ve
    // en el fallback (si no, no se sabría qué evento es).
    expect(html).toContain('>Evento 1</div>');
    expect(html).toContain('aria-label="Evento 1"');
    expect(html.match(/<article/g)).toHaveLength(10);
  });

  it('never shows a bare black card while a poster loads: shimmer, no visible title', () => {
    const html = renderCarousel();
    // Un placeholder por tarjeta con póster (10): solo el shimmer del
    // repo debajo del <img> que lo tapa al cargar. El título ya no se ve
    // en el placeholder: aparece solo 2 veces por tarjeta, en el alt de
    // la imagen y en el aria-label del artículo.
    expect(html.match(/skel-shimmer/g)).toHaveLength(10);
    expect(html.match(/Evento 5/g)).toHaveLength(2);
    expect(html.match(/Evento 6/g)).toHaveLength(2);
    expect(html.match(/Evento 7/g)).toHaveLength(2);
  });

  it('the first card image is eager at 400 px, the rest lazy', () => {
    expect(EVENT_IMG_W).toBe(400);
    const sb = (n) => `https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/poster-${n}.jpg`;
    const sbEvents = Array.from({ length: 10 }, (_, i) => ({ ...makeEvent(i), img: sb(i + 1) }));
    const html = renderCarousel({ events: sbEvents });
    const imgs = [...html.matchAll(/<img[^>]*>/g)].map((m) => m[0]);
    expect(imgs).toHaveLength(10);
    // La primera tarjeta es el LCP de la página de ciudad: eager + alta
    // prioridad. La tarjeta ahora mide ~109 px en teléfono (~330 px de
    // dispositivo a 3x), así que 400 px sobra (SRCSET_CARD); el 800w
    // sigue en el srcset para la tarjeta de 300 px de escritorio.
    expect(imgs[0]).toContain('loading="eager"');
    expect(imgs[0]).toContain('fetchPriority="high"');
    expect(imgs[0]).toContain('width=400');
    expect(imgs[0]).toContain('400w');
    expect(imgs[0]).toContain('800w');
    // Las demás, lazy.
    expect(imgs.slice(1).every((t) => t.includes('loading="lazy"'))).toBe(true);
    expect(imgs.every((t) => t.includes('width=400') || t.includes('width=800'))).toBe(true);
  });

  it('tapping a card opens the event (onSelect wired on the card)', () => {
    const src = readFileSync(new URL('../components/home/EventPeekCarousel.jsx', import.meta.url), 'utf8');
    expect(src).toContain('onClick={() => onSelect?.(item)}');
    // Y los dos montajes pasan su abridor: el global openItem y el de
    // ciudad handleEventTap.
    expect(readFileSync(new URL('../views/GlobalHomeView.jsx', import.meta.url), 'utf8')).toContain('onSelect={(item) => openItem(item)}');
    expect(readFileSync(new URL('../components/home/HomeEvents.jsx', import.meta.url), 'utf8')).toContain('onSelect={handleEventTap}');
  });

  it('with 1 event the card is centered, not stuck to the left', () => {
    // El estilo de la fila (no todo el HTML: los placeholders de las
    // tarjetas también llevan justify-content:center y ensuciarían la
    // aserción).
    const rowStyle = (html) => {
      const m = html.match(/event-peek-row[^>]*style="([^"]*)"/);
      return m ? m[1] : '';
    };
    const html = renderCarousel({ events: events.slice(0, 1) });
    // Captura de Jonathan (21 Nov 2026): con un solo evento la tarjeta
    // quedaba pegada a la izquierda con todo el hueco vacío a la derecha.
    expect(rowStyle(html)).toContain('justify-content:center');
    expect(html).toContain('scroll-snap-align:center');
    // Con 2 eventos la fila sigue alineada a la izquierda: centrar con
    // overflow cortaría el contenido por la izquierda y no se alcanzaría.
    const two = renderCarousel({ events: events.slice(0, 2) });
    expect(rowStyle(two)).not.toContain('justify-content');
    expect(two).toContain('scroll-snap-align:start');
    // Con 3 tampoco se centra.
    const three = renderCarousel({ events: events.slice(0, 3) });
    expect(rowStyle(three)).not.toContain('justify-content');
    expect(three).toContain('scroll-snap-align:start');
  });

  it('renders nothing without events', () => {
    expect(renderCarousel({ events: [] })).toBe('');
  });
});
