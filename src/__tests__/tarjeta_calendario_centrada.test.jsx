// Tarjeta «Evento guardado» centrada (11 dic 2026, captura Android del
// Mochakk): Jonathan eligió la opción A · Centrado claro de la maqueta
// (modal en medio, fondo oscurecido con difuminado, tarjeta blanca,
// botones apilados) con el corazón de la app, no un emoji. Antes la
// tarjeta flotaba anclada abajo (bottom: 84px) y se veía mal.
import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';

// Mismo patrón de mock del store que modo_oscuro_modales: el render en
// servidor de zustand devuelve el estado inicial, no el setState.
const { MOCK_UI } = vi.hoisted(() => ({
  MOCK_UI: { eventReminder: null, dark: false, lang: 'es', dismissed: [] },
}));
vi.mock('../store/useUIStore.js', () => ({
  useUIStore: (sel) => {
    const s = {
      ...MOCK_UI,
      setEventReminder: (v) => { MOCK_UI.dismissed.push(v); MOCK_UI.eventReminder = v; },
    };
    return typeof sel === 'function' ? sel(s) : s;
  },
}));

import EventReminderPrompt from '../components/EventReminderPrompt.jsx';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');

const MOCHAKK = {
  id: 'mochakk',
  title: 'Mochakk',
  date: '2027-02-12',
  time: '20:00',
  venue_name: 'The Lab',
};

function render(event, { dark = false } = {}) {
  MOCK_UI.eventReminder = event;
  MOCK_UI.dark = dark;
  MOCK_UI.lang = 'es';
  return renderToStaticMarkup(<EventReminderPrompt />);
}

afterEach(() => {
  MOCK_UI.eventReminder = null;
  MOCK_UI.dark = false;
  MOCK_UI.lang = 'es';
  MOCK_UI.dismissed = [];
});

describe('tarjeta «Evento guardado» centrada (opción A)', () => {
  it('se pinta centrada en medio con fondo oscurecido, ya no anclada abajo', () => {
    const html = render(MOCHAKK);
    expect(html).toContain('position:fixed');
    expect(html).toContain('inset:0');
    expect(html).toContain('display:flex');
    expect(html).toContain('align-items:center');
    expect(html).toContain('justify-content:center');
    expect(html).toContain('background:rgba(0,0,0,.55)');
    // Sin difuminado de pantalla completa desde la #682 (paneles
    // fluidos en gama baja): el oscurecido se queda, el blur no.
    expect(html).not.toContain('backdrop-filter');
    expect(html).not.toContain('bottom:calc(84px');
    // Tarjeta blanca de la opción A: radio 24, sombra suave, centrado.
    expect(html).toContain('background:#FFFFFF');
    expect(html).toContain('border-radius:24px');
    expect(html).toContain('box-shadow:0 24px 60px rgba(0,0,0,.45)');
    expect(html).toContain('text-align:center');
    expect(html).toContain('role="dialog"');
  });

  it('usa el mismo corazón de la ficha (heart_overlay_f rojo), no un emoji', () => {
    const src = read('../components/EventReminderPrompt.jsx');
    expect(src).toContain('<Icon name="heart_overlay_f" size={26} color="none" />');
    expect(src).not.toContain('❤️');
    const html = render(MOCHAKK);
    // Relleno rojo #FF2D55 del heart_overlay_f de Icon.jsx, dentro del
    // círculo rosado suave de la maqueta.
    expect(html).toContain('fill="#FF2D55"');
    expect(html).toContain('background:rgb(254,226,226)');
    expect(html).toContain('width:54px');
    expect(html).toContain('border-radius:50%');
  });

  it('muestra título, evento con fecha y hora, texto breve y botones apilados', () => {
    const html = render(MOCHAKK);
    expect(html).toContain('Evento guardado');
    expect(html).toContain('Mochakk · vie 12 feb 2027, 8:00 p. m.');
    expect(html).toContain('¿Quieres recordarlo? Añádelo a tu calendario y configura una alerta.');
    expect(html).toContain('Añadir a mi calendario');
    expect(html).toContain('Ahora no');
    expect(html).toContain('aria-label="Cerrar opciones del evento guardado"');
    // Botones a todo el ancho, primario oscuro como la maqueta.
    expect(html).toContain('width:100%');
    expect(html).toContain('background:#0F1A14');
    expect(html).toContain('border-radius:14px');
  });

  it('añadir sigue abriendo el mismo enlace de calendario con fecha y hora reales', () => {
    const html = render(MOCHAKK);
    expect(html).toContain('https://calendar.google.com/calendar/render?');
    expect(html).toContain('20270212T200000');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    const src = read('../components/EventReminderPrompt.jsx');
    expect(src).toContain('getEventCalendarUrl(event)');
  });

  it('fondo, X, «Ahora no» y el enlace cierran con dismiss(null), como antes', () => {
    const src = read('../components/EventReminderPrompt.jsx');
    // Fondo oscurecido, X, enlace de calendario y «Ahora no».
    expect(src.match(/onClick=\{\(\) => dismiss\(null\)\}/g)).toHaveLength(4);
    expect(src).toContain('aria-hidden="true" onClick={() => dismiss(null)}');
  });

  it('sin hora publicada la línea lleva solo la fecha, sin inventar hora', () => {
    const html = render({ ...MOCHAKK, time: null });
    expect(html).toContain('Mochakk · vie 12 feb 2027');
    expect(html).not.toContain('p. m.');
    expect(html).toContain('Añadir a mi calendario');
  });

  it('sin fecha válida no ofrece calendario, pero la tarjeta y el cierre quedan', () => {
    const html = render({ ...MOCHAKK, date: '', time: null });
    expect(html).toContain('Evento guardado');
    expect(html).toContain('Mochakk');
    expect(html).not.toContain('Añadir a mi calendario');
    expect(html).not.toContain('¿Quieres recordarlo?');
    expect(html).toContain('Ahora no');
  });

  it('en modo oscuro sigue el tema sin cambiar el aspecto claro', () => {
    const html = render(MOCHAKK, { dark: true });
    expect(html).toContain('background:#1F1F1F'); // T.white oscuro
    expect(html).toContain('background:rgba(255,45,85,.16)'); // círculo del corazón
    expect(html).toContain('background:#E4E4E7'); // primario T.greenD oscuro
    expect(html).toContain('fill="#FF2D55"');
    const src = read('../components/EventReminderPrompt.jsx');
    expect(src).toContain('background: T.white');
  });

  it('sin evento guardado no se pinta nada', () => {
    expect(render(null)).toBe('');
  });
});
