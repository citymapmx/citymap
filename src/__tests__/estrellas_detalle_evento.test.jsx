import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import TwinklingStars from '../components/ui/TwinklingStars.jsx';

const modalSrc = readFileSync(new URL('../components/modals/EventDetailModal.jsx', import.meta.url), 'utf8');
const starsSrc = readFileSync(new URL('../components/ui/TwinklingStars.jsx', import.meta.url), 'utf8');
const tourSrc = readFileSync(new URL('../components/ExperienceViewer.jsx', import.meta.url), 'utf8');
const listSrc = readFileSync(new URL('../views/EventsView.jsx', import.meta.url), 'utf8');

// 29 nov 2026 (Jonathan, eligió «Estrellas en el detalle del evento»
// de la página de opciones de fondos): estrellas titilantes solo en la
// ficha del evento, solo en modo oscuro. La lista de eventos y el resto
// de la app quedan con las bolitas que suben (CosmicBackground); el
// detalle del tour no se toca. Siempre blancas: la variante dorada de
// Navidad se retiró el 1 dic 2026 (Jonathan: «quita el trineo y los
// destellos dorados»).
describe('detalle de evento: estrellas titilantes', () => {
  it('las estrellas son puntitos blancos que titilan (pulso de opacidad), sin subir', () => {
    const html = renderToStaticMarkup(<TwinklingStars />);
    expect(html).toContain('twinkle-star');
    // 42 estrellas (los spans; el nombre también sale 2 veces en el <style>).
    expect(html.split('class="twinkle-star"').length - 1).toBe(42);
    expect(html).toContain('@keyframes twinkleStar');
    // Titilan: la animación es un pulso de opacidad, no un desplazamiento.
    expect(starsSrc).not.toContain('translateY');
    expect(starsSrc).toContain('opacity: 0.12');
    expect(starsSrc).toContain('opacity: 0.9');
  });

  it('la capa es sticky dentro del contenedor con scroll, no tapa nada y respeta reducir movimiento', () => {
    const html = renderToStaticMarkup(<TwinklingStars />);
    // Dic 2026 (bug de la capa suelta al final en Safari): NUNCA más
    // `fixed` — el ancestro con transform de App.jsx lo convierte en
    // containing block y la capa se repartía por toda la página.
    expect(html).not.toContain('position:fixed');
    expect(starsSrc).not.toContain('position: "fixed"');
    // `sticky` dentro del modal (que es el contenedor con scroll):
    // pegada arriba del área visible, alto de viewport, y margen
    // negativo igual al alto para no ocupar espacio en el flujo.
    expect(html).toContain('position:sticky');
    expect(html).toContain('top:0');
    expect(html).toContain('height:100vh');
    expect(html).toContain('margin-bottom:-100vh');
    expect(html).toContain('pointer-events:none');
    expect(html).toContain('aria-hidden="true"');
    // Sin animación si el sistema pide reducir movimiento.
    expect(html).toContain('@media (prefers-reduced-motion: reduce)');
    expect(html).toContain('animation: none');
  });

  it('el modal es el contenedor con scroll donde la capa sticky se pega', () => {
    // El modal hace scroll él mismo (overflowY auto) y la capa de
    // estrellas es su primer hijo, así `top: 0` la pega al área visible
    // en cualquier posición del scroll.
    expect(modalSrc).toContain('overflowY: "auto"');
    expect(modalSrc.indexOf('<TwinklingStars />')).toBeLessThan(modalSrc.indexOf('maxWidth: 460'));
  });

  it('el modal del evento pinta las estrellas solo en modo oscuro', () => {
    expect(modalSrc).toContain("import TwinklingStars from '../ui/TwinklingStars.jsx';");
    expect(modalSrc).toContain('{dark && <TwinklingStars />}');
    // Una sola aparición y con el gate de oscuro: en modo claro las
    // estrellas blancas no se verían sobre el fondo claro.
    expect(modalSrc.split('<TwinklingStars />').length - 1).toBe(1);
  });

  it('siempre blancas, sin variante dorada (retirada el 1 dic 2026)', () => {
    const html = renderToStaticMarkup(<TwinklingStars />);
    expect(html).not.toContain('#FFD166');
    expect(html).not.toContain('#F87171');
    expect(html).not.toContain('twinkle-star-gold');
    expect(html).not.toContain('twinkle-star-red');
    expect(starsSrc).not.toContain('gold');
    expect(starsSrc).not.toContain('GOLD_DOT');
  });

  it('el contenido del modal queda por encima de las estrellas', () => {
    // La capa de estrellas es el primer hijo del modal (zIndex 0) y el
    // contenedor del contenido va con position relative y zIndex 1.
    expect(modalSrc.indexOf('<TwinklingStars />')).toBeLessThan(modalSrc.indexOf('maxWidth: 460'));
    expect(modalSrc).toContain('position: "relative", zIndex: 1, width: "100%", maxWidth: 460');
  });

  it('el detalle del tour y la lista de eventos no llevan estrellas', () => {
    expect(tourSrc).not.toContain('TwinklingStars');
    expect(listSrc).not.toContain('TwinklingStars');
  });
});
