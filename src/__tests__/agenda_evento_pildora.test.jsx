import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const detail = readFileSync(new URL('../views/DetailView.jsx', import.meta.url), 'utf8');
const carousel = readFileSync(new URL('../components/home/EventPeekCarousel.jsx', import.meta.url), 'utf8');

// La sección Agenda de la ficha: del comentario «Eventos del Negocio»
// hasta la siguiente sección («Location & Schedule»).
const agendaStart = detail.indexOf('Eventos del Negocio');
const agendaEnd = detail.indexOf('Location & Schedule', agendaStart);
const agenda = detail.slice(agendaStart, agendaEnd);

describe('Agenda de la ficha: evento más grande, centrado y con píldora (10 dic 2026)', () => {
  it('la tarjeta es un poquito más grande: 160 × 240 (antes 140 × 210)', () => {
    expect(agenda).toContain('width: 160, height: 240');
    expect(agenda).not.toContain('width: 140, height: 210');
  });

  it('con un solo evento la fila se centra, como el carrusel del inicio', () => {
    expect(agenda).toContain('justifyContent: bizEvents.length === 1 ? "center" : undefined');
  });

  it('ya no hay título ni fecha encima del póster', () => {
    expect(agenda).not.toContain('linear-gradient(180deg, transparent, rgba(0,0,0,0.78))');
    expect(agenda).not.toContain('WebkitLineClamp: 2');
    expect(agenda).not.toContain('fmtDate');
    expect(agenda).not.toContain('fmtTime');
  });

  it('la píldora usa el mismo texto que el inicio: formatWheelDayPill', () => {
    expect(detail).toContain("import { formatWheelDayPill, eventCalendarDay } from \"../lib/eventListing.js\"");
    expect(agenda).toContain('formatWheelDayPill(ev, { today: eventDayKey(new Date(), window.CITY_TZ), lang })');
    expect(detail).toContain("import { eventDayKey } from \"../lib/homeEventSelection.js\"");
  });

  it('la píldora tiene el mismo estilo que la del inicio (#111, 8 px, centrada arriba)', () => {
    expect(agenda).toContain("background: \"#111111\"");
    expect(agenda).toContain('fontSize: 8');
    expect(agenda).toContain('top: 6');
    expect(agenda).toContain('left: "50%"');
    expect(agenda).toContain('transform: "translateX(-50%)"');
    // Y el inicio sigue usando ese mismo estilo: si cambia allá, cambia aquí.
    expect(carousel).toContain("background: '#111111'");
  });

  it('el toque sigue abriendo el detalle del evento', () => {
    expect(agenda).toContain('onClick={() => handleEventTap(ev)}');
  });
});
