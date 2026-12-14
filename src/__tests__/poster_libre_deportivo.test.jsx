import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import EventShareCardTemplate from '../components/EventShareCardTemplate.jsx';
import {
  buildEventShareCardData,
  computeEventShareCardLayout,
  EVENT_SHARE_CARD_FORMATS,
} from '../lib/eventShareCard.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Póster libre deportivo completo (13 dic 2026, Jonathan): si es
// evento deportivo, el Póster libre también lleva la información
// completa como la ficha (fecha, hora, lugar y precio si hay), no
// solo los escudos. Sin hora/precio no se pone nada. Con foto
// elegida manda la foto completa, como en la ficha.
const partido = {
  title: 'Chivas vs América — Clausura 2027',
  event_category: 'Deportes',
  date: '2027-04-10',
  end_date: null,
  time: '20:07',
  price: '1392',
  price_type: 'paid',
  venue_name: 'Estadio Akron',
  slug: 'zapopan-chivas-vs-america-clausura-2027',
  city_slug: 'zapopan',
};

const serie = {
  title: 'Charros de Jalisco vs Naranjeros de Hermosillo — LMP 2026-27',
  event_category: 'Deportes',
  date: '2026-12-18',
  end_date: '2026-12-20',
  time: '19:30',
  description:
    'Serie de la Liga Mexicana del Pacífico. Juegos: viernes 18 de diciembre a las 7:30 p.m., sábado 19 de diciembre a las 6:00 p.m. y domingo 20 de diciembre a las 5:00 p.m.',
  price: '60',
  price_type: 'paid',
  venue_name: 'Estadio Panamericano',
  slug: 'zapopan-charros-vs-naranjeros',
  city_slug: 'zapopan',
};

describe('póster libre deportivo con información completa', () => {
  it('partido sin foto: layout libre 4:5 entre barras con el póster B completo', () => {
    const data = buildEventShareCardData(partido, { cityName: 'Zapopan', style: 'libre' });
    const layout = computeEventShareCardLayout(data, EVENT_SHARE_CARD_FORMATS.story);
    expect(layout.style).toBe('libre');
    expect(layout.sportsShare?.kind).toBe('single');
    expect(layout.photo).toMatchObject({ x: 0, w: 1080, h: 1350 });
    expect(layout.height).toBe(layout.topBar.h + 1350 + layout.bottomBar.h);
    const html = renderToStaticMarkup(
      <EventShareCardTemplate data={data} format={EVENT_SHARE_CARD_FORMATS.story} />,
    );
    expect(html).toContain('data-sports-share-poster="single"');
    expect(html).toContain('Sábado 10 de abril de 2027');
    expect(html).toContain('8:07 p. m.');
    expect(html).toContain('Estadio Akron · Zapopan');
    expect(html).toContain('Boletos desde $1392');
  });

  it('sin hora ni precio no se pone nada de eso', () => {
    const data = buildEventShareCardData(
      { ...partido, time: null, price: '' },
      { cityName: 'Zapopan', style: 'libre' },
    );
    const html = renderToStaticMarkup(
      <EventShareCardTemplate data={data} format={EVENT_SHARE_CARD_FORMATS.story} />,
    );
    expect(html).toContain('Sábado 10 de abril de 2027');
    expect(html).toContain('Estadio Akron · Zapopan');
    expect(html).not.toContain('p. m.');
    expect(html).not.toContain('Precio no publicado');
    expect(html).not.toContain('Boletos desde');
  });

  it('serie sin foto: el póster D con sus juegos entra en el libre', () => {
    const data = buildEventShareCardData(serie, { cityName: 'Zapopan', style: 'libre' });
    const layout = computeEventShareCardLayout(data, EVENT_SHARE_CARD_FORMATS.story);
    expect(layout.sportsShare?.kind).toBe('series');
    const html = renderToStaticMarkup(
      <EventShareCardTemplate data={data} format={EVENT_SHARE_CARD_FORMATS.story} />,
    );
    expect(html).toContain('data-sports-share-poster="series"');
    expect(html).toContain('Juego 1');
    expect(html).toContain('Estadio Panamericano · Zapopan');
    expect(html).toContain('Boletos desde $60');
  });

  it('con foto elegida manda la foto: no entra el póster deportivo', () => {
    const data = buildEventShareCardData(
      { ...partido, img_url: 'https://example.com/poster.webp' },
      { cityName: 'Zapopan', style: 'libre' },
    );
    const layout = computeEventShareCardLayout(
      { ...data, photoAspect: 1 },
      EVENT_SHARE_CARD_FORMATS.story,
    );
    expect(layout.sportsShare).toBeNull();
    expect(layout.photo.h).toBe(1080);
  });

  it('el canvas dibuja el mismo póster completo entre las barras', () => {
    const src = read('../lib/eventShareCard.js');
    const libre = src.slice(src.indexOf("if (geo.style === 'libre') {", src.indexOf('drawEventShareCardCanvas')));
    expect(libre).toContain('else if (geo.sportsShare)');
    expect(libre).toContain('drawSportsSharePoster(ctx, geo.sportsShare, assets,');
    expect(libre).toContain('ctx.translate(p.x, p.y)');
  });
});
