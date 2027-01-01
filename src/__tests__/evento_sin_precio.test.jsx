import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { getEventPrice, getEventPriceAmount } from '../lib/eventDetails.js';
import { getEventPrice as getNextPrice } from '../../web-next/src/lib/eventDetails.js';
import EventInformation, { EventTicketBar } from '../components/detail/EventInformation.jsx';
import { buildEventShareCardData, computeEventShareCardLayout, EVENT_SHARE_CARD_FORMATS } from '../lib/eventShareCard.js';
import { parseEventOfferPrice, eventOffer } from '../lib/structuredData.js';

const T = { text: '#111', sub: '#666', bg: '#fff', border: '#ddd', dark: false, greenD: '#E4E4E7' };
const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');

// Regresión (Jonathan, 1 ene 2027): Los Mitre en Puerta Negra, un bar,
// sin precio publicado. No se muestra «Precio no publicado», no se
// infiere gratis por ser en un bar y sin enlace de boletos no hay CTA
// fija; Cómo llegar y Compartir se quedan.
const losMitre = {
  title: 'Los Mitre',
  date: '2027-01-02',
  time: '21:00',
  venue_name: 'Puerta Negra',
  event_category: 'Concierto',
  price: '',
  price_type: 'paid',
  website: null,
};

describe('evento sin precio publicado: no se muestra nada de precio', () => {
  it('Los Mitre (bar, sin precio): sin etiqueta, sin fila y sin CTA fija', () => {
    expect(getEventPrice(losMitre)).toBeNull();
    expect(getEventPriceAmount(losMitre)).toBeNull();
    const html = renderToStaticMarkup(
      <EventInformation event={losMitre} T={T} onShare={() => {}} />,
    );
    expect(html).not.toContain('Precio no publicado');
    expect(html).not.toContain('Entrada gratuita');
    expect(html).not.toContain('>Precio<');
    expect(html).toContain('Cómo llegar');
    expect(html).toContain('Compartir');
    const bar = renderToStaticMarkup(
      <EventTicketBar event={losMitre} T={T} onShare={() => {}} />,
    );
    expect(bar).toBe('');
    expect(bar).not.toContain('Consultar entradas');
    expect(bar).not.toContain('Comprar boletos');
  });

  it('price 0 sin price_type gratis/free no se infiere gratis', () => {
    for (const event of [
      { price: 0 },
      { price: '0' },
      { price: 0, price_type: 'paid' },
      { price: '0.00 EUR', price_type: 'paid', currency: 'EUR' },
      { price: '0 - 300', price_type: 'paid' },
    ]) {
      expect(getEventPrice(event)).toBeNull();
      expect(getNextPrice(event)).toBeNull();
    }
  });

  it('solo gratis explícito muestra «Entrada gratuita» y sin CTA de entradas', () => {
    for (const price_type of ['gratis', 'free']) {
      const event = { ...losMitre, price_type, price: 0, website: 'https://boletos.example.com/los-mitre' };
      expect(getEventPrice(event)).toEqual({ text: 'Entrada gratuita', free: true });
      const html = renderToStaticMarkup(<EventInformation event={event} T={T} onShare={() => {}} />);
      expect(html).toContain('Entrada gratuita');
      expect(renderToStaticMarkup(<EventTicketBar event={event} T={T} />)).toBe('');
    }
  });

  it('de pago muestra desde el precio; CTA solo con enlace de boletos', () => {
    const paid = { ...losMitre, price: 200, price_type: 'paid' };
    expect(getEventPrice(paid)?.text).toBe('Entrada: $200 MXN');
    expect(renderToStaticMarkup(<EventInformation event={paid} T={T} />)).toContain('Entrada: $200 MXN');
    // Precio de pago sin enlace: no se inventa destino para la CTA.
    expect(renderToStaticMarkup(<EventTicketBar event={paid} T={T} />)).toBe('');
    const withLink = {
      ...paid,
      booking_config: { enabled: true, type: 'external', externalLinks: [{ platform: 'comprar_entradas', url: 'https://boletos.example.com/los-mitre' }] },
    };
    expect(renderToStaticMarkup(<EventTicketBar event={withLink} T={T} />)).toContain('Comprar boletos');
    // Sin precio pero con enlace: Consultar entradas (no Comprar).
    const consult = { ...losMitre, website: 'https://boletos.example.com/los-mitre' };
    const consultHtml = renderToStaticMarkup(<EventTicketBar event={consult} T={T} />);
    expect(consultHtml).toContain('Consultar entradas');
    expect(consultHtml).not.toContain('Comprar boletos');
  });

  it('compartir: sin precio no hay píldora ni texto de precio', () => {
    const data = buildEventShareCardData(losMitre, { cityName: 'Guadalajara' });
    expect(data.priceText).toBe('');
    expect(data.priceKind).toBe('none');
    for (const format of [EVENT_SHARE_CARD_FORMATS.story, EVENT_SHARE_CARD_FORMATS.post]) {
      expect(computeEventShareCardLayout(data, format).pill).toBeNull();
    }
    const free = buildEventShareCardData({ ...losMitre, price_type: 'gratis' }, { cityName: 'Guadalajara' });
    expect(free.priceText).toBe('Entrada gratuita');
    expect(free.priceKind).toBe('free');
  });

  it('SEO JSON-LD: offers solo con precio real o gratis explícito', () => {
    expect(parseEventOfferPrice(losMitre)).toBeNull();
    expect(eventOffer(losMitre, '2027-01-01')).toBeNull();
    expect(parseEventOfferPrice({ price: 0 })).toBeNull();
    expect(parseEventOfferPrice({ price: '0', price_type: 'paid' })).toBeNull();
    expect(eventOffer({ ...losMitre, price: 0 }, '2027-01-01')).toBeNull();
    expect(parseEventOfferPrice({ price: '', price_type: 'gratis' })).toEqual({ price: 0, priceCurrency: 'MXN' });
    expect(parseEventOfferPrice({ price: '', price_type: 'free' })).toEqual({ price: 0, priceCurrency: 'MXN' });
    expect(eventOffer({ ...losMitre, price: 200 }, '2027-01-01')?.price).toBe(200);
  });

  it('ninguna superficie de eventos usa la etiqueta; tours la conserva', () => {
    for (const path of [
      '../components/modals/EventDetailModal.jsx',
      '../components/detail/EventInformation.jsx',
      '../views/EventsView.jsx',
      '../lib/eventShareCard.js',
    ]) {
      expect(read(path)).not.toContain('eventos_precio_no_publicado');
      expect(read(path)).not.toContain("priceText = 'Precio no publicado'");
    }
    // Tours/experiencias fuera de alcance: su etiqueta se queda.
    expect(read('../components/ToursView.jsx')).toContain('revista_precio_no_publicado');
  });
});
