import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { sportsPosterForEvent } from '../lib/sportsEvent.js';
import {
  buildSportsSharePoster,
  sportsSeriesCountdown,
  sportsSeriesGameTimes,
} from '../lib/sportsShare.js';
import SportsSharePoster from '../components/events/SportsSharePoster.jsx';
import {
  buildEventShareCardData,
  computeEventShareCardLayout,
  EVENT_SHARE_CARD_FORMATS,
} from '../lib/eventShareCard.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

const partido = {
  title: 'Chivas vs América — Clausura 2027',
  event_category: 'Deportes',
  date: '2027-04-10',
  end_date: null,
  time: '20:07',
  price: '',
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
    'Serie de la Liga Mexicana del Pacífico en el Estadio Panamericano. Juegos: viernes 18 de diciembre a las 7:30 p.m., sábado 19 de diciembre a las 6:00 p.m. y domingo 20 de diciembre a las 5:00 p.m. Boletos en Boletomóvil desde $60 MXN.',
  price: '60',
  price_type: 'paid',
  venue_name: 'Estadio Panamericano',
  slug: 'zapopan-charros-vs-naranjeros',
  city_slug: 'zapopan',
};

describe('póster deportivo Instagram 1080×1350', () => {
  it('B · partido único: equipos centrados, fecha pequeña y lugar al pie; sin precio no se pone nada', () => {
    const data = buildEventShareCardData(partido, { cityName: 'Zapopan' });
    expect(data.sportsShare.kind).toBe('single');
    expect(data.sportsShare.league).toBe('Clausura 2027');
    expect(data.sportsShare.dateLine).toBe('Sábado 10 de abril de 2027');
    expect(data.sportsShare.timeLine).toBe('8:07 p. m.');
    expect(data.sportsShare.placeLine).toBe('Estadio Akron · Zapopan');
    expect(data.sportsShare.priceLine).toBe('');
    const html = renderToStaticMarkup(<SportsSharePoster share={data.sportsShare} />);
    expect(html).toContain('data-sports-share-poster="single"');
    expect(html).toContain('Clausura 2027');
    expect(html).toContain('escudos/chivas.webp');
    expect(html).toContain('escudos/america.webp');
    expect(html).toContain('Sábado 10 de abril de 2027');
    expect(html).toContain('8:07 p. m.');
    expect(html).toContain('Estadio Akron · Zapopan');
    expect(html).not.toContain('Precio no publicado');
    expect(html).toContain('/logo-brand.png');
    expect(html).not.toContain('$');
  });

  it('B sin hora publicada no pone hora y con precio dice desde cuánto', () => {
    const sinHora = buildEventShareCardData(
      { ...partido, time: null, price: '1392' },
      { cityName: 'Zapopan' },
    );
    expect(sinHora.sportsShare.timeLine).toBe('');
    expect(sinHora.sportsShare.priceLine).toContain('Boletos desde $1392');
  });

  it('D · serie completa: juegos con su hora real de la descripción y estadio al pie; sin cuenta atrás en compartir', () => {
    const share = buildSportsSharePoster(serie, sportsPosterForEvent(serie), {
      cityName: 'Zapopan',
      timeText: '7:30 p. m.',
      priceText: 'Boletos desde $60 MXN',
      now: new Date(2026, 11, 13),
    });
    expect(share.kind).toBe('series');
    expect(share.games).toEqual([
      { label: 'Juego 1', dateLine: 'Vie 18 Dic', timeLine: '7:30 p. m.' },
      { label: 'Juego 2', dateLine: 'Sáb 19 Dic', timeLine: '6:00 p. m.' },
      { label: 'Juego 3', dateLine: 'Dom 20 Dic', timeLine: '5:00 p. m.' },
    ]);
    // 15 dic 2026, Jonathan: fuera «¡Faltan X días!» de las tarjetas
    // que se comparten (DOM y canvas salen de estos datos).
    expect(share.countdown).toBe('');
    expect(share.placeLine).toBe('Estadio Panamericano · Zapopan');
    const html = renderToStaticMarkup(<SportsSharePoster share={share} />);
    expect(html).toContain('data-sports-share-poster="series"');
    expect(html).toContain('Juego 2');
    expect(html).toContain('6:00 p. m.');
    expect(html).not.toContain('Faltan');
    expect(html).toContain('Estadio Panamericano · Zapopan');
    expect(html).toContain('/logo-brand.png');
    // La tarjeta de compartir completa tampoco lo trae.
    const data = buildEventShareCardData(serie, { cityName: 'Zapopan' });
    expect(data.sportsShare.countdown).toBe('');
    // En la ficha (página normal) la cuenta atrás se queda.
    const detail = buildSportsSharePoster(serie, sportsPosterForEvent(serie), {
      cityName: 'Zapopan',
      timeText: '7:30 p. m.',
      priceText: 'Boletos desde $60 MXN',
      now: new Date(2026, 11, 13),
      withCountdown: true,
    });
    expect(detail.countdown).toBe('¡Faltan 5 días!');
    const detailHtml = renderToStaticMarkup(
      <SportsSharePoster share={detail} variant="detail" />,
    );
    expect(detailHtml).toContain('¡Faltan 5 días!');
    // Aunque los datos la trajeran, la variante de compartir no la pinta.
    const shareHtml = renderToStaticMarkup(<SportsSharePoster share={detail} />);
    expect(shareHtml).not.toContain('Faltan');
    // El canvas ya no dibuja cuenta atrás.
    expect(read('../lib/eventShareCard.js')).not.toContain('share.countdown');
  });

  it('D entiende «todos a las …» y no copia la hora del primer juego a los demás', () => {
    const todos = sportsSeriesGameTimes(
      'Juegos: lunes 21, martes 22 y miércoles 23 de diciembre, todos a las 7:30 p.m.',
    );
    expect(todos.allTime).toBe('7:30 p. m.');
    const sinDescripcion = buildSportsSharePoster(
      { ...serie, description: 'Serie en el Estadio Panamericano.' },
      sportsPosterForEvent(serie),
      { cityName: 'Zapopan', timeText: '7:30 p. m.', priceText: 'Precio no publicado' },
    );
    expect(sinDescripcion.games[0].timeLine).toBe('7:30 p. m.');
    expect(sinDescripcion.games[1].timeLine).toBe('');
    expect(sinDescripcion.games[2].timeLine).toBe('');
    expect(sinDescripcion.priceLine).toBe('');
    expect(sportsSeriesCountdown('2026-12-18', '2026-12-20', new Date(2026, 11, 18))).toBe(
      '¡Hoy empieza la serie!',
    );
    expect(sportsSeriesCountdown('2026-12-18', '2026-12-20', new Date(2026, 11, 19))).toBe(
      'Serie en curso',
    );
    expect(sportsSeriesCountdown('2026-12-18', '2026-12-20', new Date(2026, 11, 21))).toBe('');
  });

  it('en Post sin foto la tarjeta completa es 1080×1350; en Historia y con foto manda lo de siempre', () => {
    const data = buildEventShareCardData(partido, { cityName: 'Zapopan' });
    const post = computeEventShareCardLayout(data, EVENT_SHARE_CARD_FORMATS.post);
    expect(post.width).toBe(1080);
    expect(post.height).toBe(1350);
    expect(post.sportsShare.kind).toBe('single');
    expect(post.draggable).toBe(false);
    const story = computeEventShareCardLayout(data, EVENT_SHARE_CARD_FORMATS.story);
    expect(story.sportsShare).toBeUndefined();
    expect(story.height).toBe(1920);
    // Foto elegida en el picker: manda también en Post.
    const conFoto = buildEventShareCardData(
      { ...partido, img_url: 'https://example.com/elegida.webp' },
      { cityName: 'Zapopan' },
    );
    const postFoto = computeEventShareCardLayout(conFoto, EVENT_SHARE_CARD_FORMATS.post);
    expect(postFoto.sportsShare).toBeUndefined();
    expect(postFoto.photo.w).toBeLessThan(1080);
    // Evento normal intacto: sin póster deportivo.
    const normal = buildEventShareCardData(
      { ...partido, title: 'Concierto', event_category: 'Concierto' },
      { cityName: 'Zapopan' },
    );
    expect(normal.sportsShare).toBeNull();
    expect(
      computeEventShareCardLayout(normal, EVENT_SHARE_CARD_FORMATS.post).sportsShare,
    ).toBeUndefined();
    // Deportivo genérico (sin «vs»): no entra B/D, se queda la plantilla centrada.
    const generico = buildEventShareCardData(
      { ...partido, title: 'Maratón de Guadalajara 2027' },
      { cityName: 'Guadalajara' },
    );
    expect(generico.sportsShare).toBeNull();
    expect(generico.sports.generic).toBe(true);
  });

  it('canvas, plantilla y hoja usan el mismo póster; la hoja abre en Post sin foto', () => {
    expect(read('../lib/eventShareCard.js')).toContain('drawSportsSharePoster');
    expect(read('../components/EventShareCardTemplate.jsx')).toContain('<SportsSharePoster');
    const sheet = read('../components/EventShareCardSheet.jsx');
    // Carrusel (13 dic 2026): el partido sin foto abre en la tarjeta
    // Post · Oscura, donde va el póster B/D.
    expect(sheet).toContain('defaultEventShareCardOptionId(event)');
    expect(read('../lib/eventShareCard.js')).toContain(
      "poster && !poster.generic ? 'post-oscura' : 'historia-oscura'",
    );
  });

  it('escudo de Jaguares de Nayarit v2: logotipo oficial blanco con nombre nuevo', () => {
    const poster = sportsPosterForEvent({
      title: 'Jaguares de Nayarit vs Venados de Mazatlán — LMP 2026-27',
      event_category: 'Deportes',
    });
    expect(poster.home.crestUrl).toBe(
      'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/escudos/jaguares-de-nayarit-v2.webp',
    );
  });
});
