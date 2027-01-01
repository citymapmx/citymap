import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import EventInformation from '../components/detail/EventInformation.jsx';

const infoSrc = fs.readFileSync(new URL('../components/detail/EventInformation.jsx', import.meta.url), 'utf8');
const modalSrc = fs.readFileSync(new URL('../components/modals/EventDetailModal.jsx', import.meta.url), 'utf8');
const musicSection = modalSrc.slice(modalSrc.indexOf('MÚSICA DEL ARTISTA'), modalSrc.indexOf('ASOCIADO CON'));
const T = { text: '#18181B', sub: '#71717A', bg: '#F4F4F5', white: '#FFFFFF', border: '#E4E4E7', shadow: 'none', dark: false };
const darkT = { text: '#FAFAFA', sub: '#A1A1AA', bg: '#18181B', white: '#27272A', border: '#3F3F46', shadow: 'none', dark: true };
const event = { date: '2027-01-11', end_date: '2027-01-12', time: '21:00', venue_name: 'Teatro Diana', venue_address: 'Av. 16 de Septiembre 710, Guadalajara', description: 'Concierto de Andrés Calamaro.', price_type: 'paid', price: 500 };
const render = (ev = event, theme = T, props = {}) => renderToStaticMarkup(<EventInformation event={ev} T={theme} onShare={() => {}} {...props} />);

// Opción A «lista con líneas» (Jonathan, 31 dic 2026): sin tarjeta
// negra; filas con etiqueta sobre el fondo, líneas suaves, Compartir
// rojo-rosa tipo Apple Music y Cómo llegar negro en claro.
describe('ficha de evento lista con líneas', () => {
  it('sin tarjeta negra: fondo de página, líneas y etiquetas', () => {
    const html = render();
    expect(infoSrc).not.toContain('#34383B');
    expect(html).not.toContain('linear-gradient(180deg, #34383B');
    expect(html).toContain('border-top:1px solid #E4E4E7');
    expect(html).toContain('border-bottom:1px solid #E4E4E7');
    expect(html).toContain('Fecha y hora');
    expect(html).toContain('Lugar');
    expect(html).toContain('Precio');
    expect(html).toContain('11 de enero de 2027 al 12 de enero');
    expect(html).toContain('9:00 p. m.');
    expect(html).toContain('Teatro Diana');
    expect(html).toContain('Entrada: $500 MXN');
    expect(html.indexOf('Acerca del evento')).toBeGreaterThan(html.indexOf('Teatro Diana'));
  });
  it('Compartir rojo Apple Music con blanco; Cómo llegar negro en claro', () => {
    const html = render();
    expect(html).toContain('background:linear-gradient(135deg, #FA2D48 0%, #FC3C44 100%);color:#FFFFFF');
    expect(html).toContain('background:#111111;color:#FFFFFF');
  });
  it('oscuro usa tokens del tema, sin blanco fijo en datos', () => {
    const html = render(event, darkT);
    expect(html).toContain('border-bottom:1px solid #3F3F46');
    expect(html).toContain('color:#FAFAFA');
    expect(html).toContain('color:#A1A1AA');
    expect(html).toContain('#FA2D48');
  });
  it('datos faltantes sin filas vacías; gratis explícito y sin precio nada', () => {
    const onlyDesc = render({ description: 'Solo la descripción.' });
    expect(onlyDesc).toContain('Acerca del evento');
    expect(onlyDesc).not.toContain('Fecha y hora');
    expect(onlyDesc).not.toContain('>Lugar<');
    expect(render({ ...event, price_type: 'free', price: 0 })).toContain('Entrada gratuita');
    expect(render({ ...event, price_type: undefined, price: undefined })).not.toContain('Precio no publicado');
    expect(render({ ...event, price_type: undefined, price: undefined })).not.toContain('Entrada gratuita');
  });
  it('reproductor es tarjeta propia redondeada, sin unified', () => {
    expect(modalSrc).not.toContain('unified={Boolean(musicQuery)}');
    expect(musicSection).toContain('background: APPLE_MUSIC_RED');
    expect(musicSection).toContain('borderRadius: 20');
    expect(musicSection).not.toContain("borderRadius: '0 0 20px 20px'");
  });
});
