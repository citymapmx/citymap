import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  sportsPosterForEvent,
} from '../lib/sportsEvent.js';
import { buildSportsSharePoster } from '../lib/sportsShare.js';
import SportsEventPoster from '../components/events/SportsEventPoster.jsx';
import SportsSharePoster from '../components/events/SportsSharePoster.jsx';
import {
  buildEventShareCardData,
  computeEventShareCardLayout,
  drawEventShareCardCanvas,
  EVENT_SHARE_CARD_FORMATS,
} from '../lib/eventShareCard.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

// Preview B (Jonathan, 13 dic 2026 17:56): las letras chicas de la
// preview — nombre 5.5cqw debajo de cada escudo (2 líneas si hace
// falta), VS 10.5cqw entre los logos, fecha 4.3cqw con tracking y
// lugar 3.9cqw discreto al pie. Sin hora/precio no se pone nada.
const partido = {
  title: 'Jaguares de Nayarit vs Charros de Jalisco — LMP 2026-27',
  event_category: 'Deportes',
  date: '2026-12-20',
  end_date: null,
  time: '18:00',
  price: '119',
  price_type: 'paid',
  venue_name: 'Estadio Coloso del Pacífico',
  slug: 'tepic-jaguares-vs-charros',
  city_slug: 'tepic',
};

// Captura de Jonathan (13 dic): en la ficha de esta serie el póster
// se cortaba y no se veía el estadio al pie.
const serieJaguaresCharros = {
  title: 'Jaguares de Nayarit vs Charros de Jalisco — LMP 2026-27',
  event_category: 'Deportes',
  date: '2026-12-18',
  end_date: '2026-12-20',
  time: '19:30',
  description:
    'Serie en el Estadio Coloso del Pacífico. Juegos: viernes 18 de diciembre a las 7:30 p.m., sábado 19 de diciembre a las 6:00 p.m. y domingo 20 de diciembre a las 5:00 p.m.',
  price: '119',
  price_type: 'paid',
  venue_name: 'Estadio Coloso del Pacífico',
  slug: 'tepic-jaguares-vs-charros-serie',
  city_slug: 'tepic',
};

describe('póster preview B · nombre bajo cada escudo, VS entre logos (partido único)', () => {
  it('compartir 1080×1350: letras de la preview, nombre bajo cada escudo y VS entre logos', () => {
    const data = buildEventShareCardData(partido, { cityName: 'Tepic' });
    const html = renderToStaticMarkup(<SportsSharePoster share={data.sportsShare} />);
    expect(html).toContain('data-sports-layout="preview-b"');
    expect(html).toContain('data-sports-teams=""');
    expect(html).toContain('data-sports-footer="discreto"');
    // Tamaños exactos de la preview B: escudo 45cqw de alto, nombre
    // 5.5cqw peso 800 bajo su escudo, VS 10.5cqw entre los logos
    // (local, VS, visitante en ese orden) y liga 3.9cqw en una
    // línea (achicada el 13 dic para que no se parta en la ficha).
    expect(html).toContain('45cqw');
    expect(html).toContain('font-size:5.5cqw');
    expect(html).toContain('font-size:10.5cqw');
    expect(html).toContain('font-size:3.9cqw');
    expect(html).toContain('white-space:nowrap');
    expect(html).toContain('letter-spacing:0.14em');
    expect(html).toContain('transform:translateY(-6.5cqw)');
    const teams = html.slice(html.indexOf('data-sports-teams'));
    const iHomeCrest = teams.indexOf('jaguares-de-nayarit-v2.webp');
    const iHome = teams.indexOf('Jaguares de Nayarit');
    const iVs = teams.indexOf('>VS<');
    const iAwayCrest = teams.indexOf('charros-de-jalisco.webp');
    const iAway = teams.indexOf('Charros de Jalisco');
    // Cada nombre va debajo de SU escudo y el VS entre los logos.
    expect(iHomeCrest).toBeGreaterThan(-1);
    expect(iHomeCrest).toBeLessThan(iHome);
    expect(iHome).toBeLessThan(iVs);
    expect(iVs).toBeLessThan(iAwayCrest);
    expect(iAwayCrest).toBeLessThan(iAway);
    // Fecha pequeña con tracking (4.3cqw) y lugar discreto (3.9cqw)
    // debajo de los equipos; hora y precio en una línea chica al pie.
    expect(html).toContain('font-size:4.3cqw');
    expect(html).toContain('letter-spacing:0.1em');
    expect(html).toContain('font-size:3.9cqw');
    expect(html.indexOf('Domingo 20 de diciembre de 2026')).toBeGreaterThan(html.indexOf('data-sports-teams') + iAway);
    expect(html).toContain('6:00 p. m. · Boletos desde $119');
    expect(html.indexOf('Estadio Coloso del Pacífico · Tepic')).toBeGreaterThan(
      html.indexOf('Domingo 20 de diciembre de 2026'),
    );
    expect(html).toContain('/logo-brand.png');
    // Escudos al tamaño real de despliegue (13 dic 18:06): variante
    // transformada contain 200/400 con srcset y sizes de ficha/
    // compartir, no el original de 238–800 px.
    expect(html).toContain('/render/image/public/media/cityguide/escudos/jaguares-de-nayarit-v2.webp');
    expect(html).toContain('width=200');
    expect(html).toContain('resize=contain');
    expect(html).toContain('200w');
    expect(html).toContain('400w');
    expect(html).toContain('sizes="(max-width: 640px) 38vw, 175px"');
    expect(html).not.toContain('/object/public/media/cityguide/escudos/');
  });

  it('ficha: misma preview B con los mismos tamaños que compartir', () => {
    const share = buildSportsSharePoster(partido, sportsPosterForEvent(partido), {
      cityName: 'Tepic',
      timeText: '6:00 p. m.',
      priceText: 'Boletos desde $119 MXN',
    });
    const html = renderToStaticMarkup(<SportsSharePoster share={share} variant="detail" />);
    expect(html).toContain('data-sports-layout="preview-b"');
    // La ficha es 4:5 como la preview: mismos tamaños exactos.
    expect(html).toContain('45cqw');
    expect(html).toContain('font-size:5.5cqw');
    expect(html).toContain('font-size:10.5cqw');
    expect(html).toContain('font-size:4.3cqw');
    expect(html).toContain('Domingo 20 de diciembre de 2026');
    expect(html).toContain('Estadio Coloso del Pacífico · Tepic');
  });

  it('sin hora ni precio no se pone nada de eso; fecha y lugar discretos sí van', () => {
    const data = buildEventShareCardData(
      { ...partido, time: null, price: '' },
      { cityName: 'Tepic' },
    );
    const html = renderToStaticMarkup(<SportsSharePoster share={data.sportsShare} />);
    expect(html).not.toContain('Hora por confirmar');
    expect(html).not.toContain('Precio no publicado');
    expect(html).not.toContain('Boletos desde');
    expect(html).toContain('Domingo 20 de diciembre de 2026');
    expect(html).toContain('Estadio Coloso del Pacífico · Tepic');
  });

  it('listado y carrusel coherentes: nombre bajo cada escudo, VS entre logos, letras chicas', () => {
    const html = renderToStaticMarkup(
      <SportsEventPoster poster={sportsPosterForEvent(partido)} />,
    );
    expect(html).toContain('data-sports-layout="preview-b"');
    expect(html).toContain('data-sports-teams=""');
    expect(html).toContain('36cqw');
    // Las letras chicas de la preview también en listado/carrusel.
    expect(html).toContain('font-size:5.5cqw');
    expect(html).toContain('font-size:10.5cqw');
    const teams = html.slice(html.indexOf('data-sports-teams'));
    const iHome = teams.indexOf('Jaguares de Nayarit');
    const iVs = teams.indexOf('>VS<');
    const iAway = teams.indexOf('Charros de Jalisco');
    expect(iHome).toBeLessThan(iVs);
    expect(iVs).toBeLessThan(iAway);
    // En tarjeta el escudo se pide chico (sizes de listado).
    expect(html).toContain('sizes="(max-width: 640px) 18vw, 110px"');
    expect(html).toContain('/render/image/public/media/cityguide/escudos/');
    // Las dos superficies usan este mismo componente.
    expect(read('../views/EventsView.jsx')).toContain('<SportsEventPoster poster={sportsPoster} />');
    expect(read('../components/home/EventPeekCarousel.jsx')).toContain('SportsEventPoster');
  });

  it('hueco de foto de compartir: escudo compacto, letras de la preview', () => {
    const html = renderToStaticMarkup(
      <SportsEventPoster poster={sportsPosterForEvent(partido)} variant="share" />,
    );
    expect(html).toContain('32cqw');
    expect(html).toContain('font-size:5.5cqw');
    expect(html).toContain('font-size:9cqw');
    expect(read('../components/EventShareCardTemplate.jsx')).toContain(
      '<SportsEventPoster poster={data.sports} variant="share" />',
    );
  });
});

describe('serie D con la composición de la preview B achicada y pie discreto, sin recorte en ficha', () => {
  it('ficha de la serie Jaguares vs Charros: juegos, estadio y logo completos', () => {
    const share = buildSportsSharePoster(
      serieJaguaresCharros,
      sportsPosterForEvent(serieJaguaresCharros),
      {
        cityName: 'Tepic',
        timeText: '7:30 p. m.',
        priceText: 'Boletos desde $119 MXN',
        now: new Date(2026, 11, 13),
      },
    );
    expect(share.kind).toBe('series');
    const html = renderToStaticMarkup(<SportsSharePoster share={share} variant="detail" />);
    expect(html).toContain('data-sports-layout="preview-b"');
    // Misma composición de la preview achicada parejo en ficha para
    // que el pie no se corte (escudos 23cqw, nombres 4.4cqw bajo
    // cada escudo, VS 7cqw entre los logos).
    expect(html).toContain('23.00cqw');
    expect(html).toContain('font-size:4.4cqw');
    expect(html).toContain('font-size:7.00cqw');
    const teams = html.slice(html.indexOf('data-sports-teams'));
    const iHome = teams.indexOf('Jaguares de Nayarit');
    const iVs = teams.indexOf('>VS<');
    const iAway = teams.indexOf('Charros de Jalisco');
    expect(iHome).toBeLessThan(iVs);
    expect(iVs).toBeLessThan(iAway);
    // Conserva sus juegos con fecha y hora.
    expect(html).toContain('Juego 1');
    expect(html).toContain('Vie 18 Dic');
    expect(html).toContain('7:30 p. m.');
    expect(html).toContain('Juego 3');
    expect(html).toContain('5:00 p. m.');
    // Pie discreto: precio y estadio pequeños, logo, todo presente.
    expect(html).toContain('font-size:3.90cqw');
    expect(html).toContain('Boletos desde $119 MXN');
    expect(html).toContain('Estadio Coloso del Pacífico · Tepic');
    expect(html).toContain('/logo-brand.png');
    expect(html.indexOf('Estadio Coloso del Pacífico · Tepic')).toBeGreaterThan(
      html.indexOf('Juego 3'),
    );
    // La ficha da a la serie un poco más de alto (4:5.15 con 3
    // juegos) para que aparezca completa sin recorte.
    const modal = read('../components/modals/EventDetailModal.jsx');
    expect(modal).toContain("sportsShare.kind === 'series' ? '4 / 5.15' : '4 / 5'");
  });

  it('compartir serie: juegos conservados, preview B achicada y pie discreto', () => {
    const data = buildEventShareCardData(serieJaguaresCharros, { cityName: 'Tepic' });
    expect(data.sportsShare.kind).toBe('series');
    const html = renderToStaticMarkup(<SportsSharePoster share={data.sportsShare} />);
    expect(html).toContain('24.00cqw');
    expect(html).toContain('font-size:4.6cqw');
    expect(html).toContain('font-size:7.50cqw');
    expect(html).toContain('Juego 2');
    expect(html).toContain('Estadio Coloso del Pacífico · Tepic');
    expect(html).toContain('/logo-brand.png');
  });

  it('serie sin hora/precio: juegos sin hora y sin textos ausentes', () => {
    const share = buildSportsSharePoster(
      { ...serieJaguaresCharros, time: null, price: '', description: 'Serie en Tepic.' },
      sportsPosterForEvent(serieJaguaresCharros),
      { cityName: 'Tepic', timeText: '', priceText: '' },
    );
    const html = renderToStaticMarkup(<SportsSharePoster share={share} variant="detail" />);
    expect(html).not.toContain('Hora por confirmar');
    expect(html).not.toContain('Precio no publicado');
    expect(html).not.toContain('Boletos desde');
    expect(html).toContain('Juego 2');
    expect(html).toContain('Estadio Coloso del Pacífico · Tepic');
  });
});

describe('canvas PNG 1080×1350 con la misma preview B', () => {
  function drawPoster(event, format = EVENT_SHARE_CARD_FORMATS.post) {
    const calls = [];
    let font = '';
    const gradient = { addColorStop: () => {} };
    const ctx = new Proxy(
      {},
      {
        get(_t, prop) {
          if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient;
          if (prop === 'measureText') {
            return (text) => {
              const size = Number((font.match(/(\d+(?:\.\d+)?)px/) || [])[1] || 16);
              return { width: String(text).length * size * 0.55 };
            };
          }
          if (prop === 'font') return font;
          if (typeof prop === 'string') {
            return (...args) => calls.push({ kind: prop, args, font });
          }
          return undefined;
        },
        set(_t, prop, value) {
          if (prop === 'font') font = value;
          return true;
        },
      },
    );
    const canvas = { width: 0, height: 0, getContext: () => ctx };
    const prevDocument = globalThis.document;
    globalThis.document = { createElement: () => canvas };
    try {
      const data = buildEventShareCardData(event, { cityName: 'Tepic' });
      const out = drawEventShareCardCanvas(data, format, {
        photo: null,
        homeCrest: { naturalWidth: 400, naturalHeight: 400 },
        awayCrest: { naturalWidth: 400, naturalHeight: 400 },
        logoWhite: { naturalWidth: 400, naturalHeight: 120 },
        logoDark: null,
        appStore: null,
        googlePlay: null,
      });
      const texts = calls
        .filter((c) => c.kind === 'fillText')
        .map((c) => ({
          text: String(c.args[0]),
          x: c.args[1],
          y: c.args[2],
          size: Number((c.font.match(/(\d+(?:\.\d+)?)px/) || [])[1] || 0),
        }));
      return { out, texts, calls };
    } finally {
      if (prevDocument === undefined) delete globalThis.document;
      else globalThis.document = prevDocument;
    }
  }

  it('partido único: nombre chico bajo cada escudo, VS entre logos y pie pequeño', () => {
    const { out, texts } = drawPoster(partido);
    expect(out.width).toBe(1080);
    expect(out.height).toBe(1350);
    const home = texts.find((t) => t.text.includes('JAGUARES'));
    const vs = texts.find((t) => t.text === 'VS');
    const away = texts.find((t) => t.text.includes('CHARROS'));
    const fecha = texts.find((t) => t.text.includes('20 DE DICIEMBRE'));
    const lugar = texts.find((t) => t.text.includes('Estadio Coloso'));
    expect(home).toBeDefined();
    expect(vs).toBeDefined();
    expect(away).toBeDefined();
    expect(fecha).toBeDefined();
    expect(lugar).toBeDefined();
    // Cada nombre en su columna (local a la izquierda, visitante a
    // la derecha), el VS entre los logos al centro y arriba de los
    // nombres; fecha y lugar centrados al pie.
    expect(home.x).toBeLessThan(540);
    expect(away.x).toBeGreaterThan(540);
    expect(vs.x).toBe(540);
    expect(fecha.x).toBe(540);
    expect(lugar.x).toBe(540);
    expect(vs.y).toBeLessThan(home.y);
    expect(home.y).toBe(away.y);
    // Letras chicas de la preview en px de 1080: nombre 59, VS 113,
    // fecha 46 y lugar 42.
    expect(home.size).toBe(59);
    expect(away.size).toBe(59);
    expect(vs.size).toBe(113);
    expect(fecha.size).toBe(46);
    expect(lugar.size).toBe(42);
    expect(fecha.y).toBeGreaterThan(away.y);
    expect(lugar.y).toBeGreaterThan(fecha.y);
    expect(lugar.y).toBeLessThan(1240);
    for (const t of texts) {
      expect(t.y).toBeGreaterThan(0);
      expect(t.y).toBeLessThan(1350);
    }
  });

  it('serie Jaguares vs Charros: juegos y estadio completos en el PNG', () => {
    const { texts, calls } = drawPoster(serieJaguaresCharros);
    const joined = texts.map((t) => t.text).join(' ');
    expect(joined).toContain('JUEGO 1');
    expect(joined).toContain('JUEGO 3');
    const home = texts.find((t) => t.text.includes('JAGUARES'));
    const away = texts.find((t) => t.text.includes('CHARROS'));
    const lugar = texts.find((t) => t.text.includes('Estadio Coloso'));
    // Nombre bajo cada escudo también en serie, VS entre logos.
    expect(home.x).toBeLessThan(540);
    expect(away.x).toBeGreaterThan(540);
    expect(home.size).toBe(50);
    expect(lugar.size).toBe(42);
    expect(lugar.y).toBeLessThan(1240);
    // El logo va debajo del estadio y dentro del 1080×1350.
    const logo = calls.filter((c) => c.kind === 'drawImage').at(-1);
    expect(logo).toBeDefined();
    expect(logo.args[2]).toBeGreaterThan(lugar.y);
    expect(logo.args[2] + logo.args[4]).toBeLessThanOrEqual(1350);
    for (const t of texts) expect(t.y).toBeLessThan(1350);
  });

  it('nombre largo: se parte en 2 líneas bajo su escudo, sin salirse de su columna', () => {
    const largo = {
      ...partido,
      title: 'Charros de Jalisco vs Naranjeros de Hermosillo — LMP 2026-27',
    };
    const { texts } = drawPoster(largo);
    // La letra baja de 59 a 54px para que el nombre largo quepa
    // completo en 2 líneas, sin «…».
    const awayLines = texts.filter(
      (t) => t.size === 54 && t.x > 540,
    );
    expect(texts.some((t) => t.text.includes('…'))).toBe(false);
    // «NARANJEROS» / «DE HERMOSILLO»: 2 líneas en la columna derecha.
    expect(awayLines.length).toBe(2);
    expect(awayLines.map((t) => t.text).join(' ')).toContain('NARANJEROS');
    expect(awayLines.map((t) => t.text).join(' ')).toContain('HERMOSILLO');
    expect(awayLines[1].y).toBeGreaterThan(awayLines[0].y);
    expect(awayLines[1].y).toBeLessThan(1100);
    // En DOM el nombre va balanceado en su columna (2 líneas).
    const data = buildEventShareCardData(largo, { cityName: 'Zapopan' });
    const html = renderToStaticMarkup(<SportsSharePoster share={data.sportsShare} />);
    expect(html).toContain('text-wrap:balance');
    expect(html).toContain('font-size:5cqw');
    expect(html).toContain('Naranjeros de Hermosillo');
  });

  it('sin hora/precio el PNG no lleva esos textos', () => {
    const { texts } = drawPoster({ ...partido, time: null, price: '' });
    const joined = texts.map((t) => t.text).join(' ');
    expect(joined).not.toContain('Hora por confirmar');
    expect(joined).not.toContain('Precio no publicado');
    expect(joined).toContain('Estadio Coloso del Pacífico · Tepic');
  });
});

describe('foto elegida y eventos normales intactos', () => {
  it('con foto en el picker no entra el póster B/D', () => {
    const conFoto = { ...partido, img_url: 'https://example.com/elegida.webp' };
    expect(sportsPosterForEvent(conFoto)).toBeNull();
    const data = buildEventShareCardData(conFoto, { cityName: 'Tepic' });
    expect(data.photoUrl).toContain('elegida.webp');
    expect(
      computeEventShareCardLayout(data, EVENT_SHARE_CARD_FORMATS.post).sportsShare,
    ).toBeUndefined();
  });

  it('evento normal sin póster deportivo', () => {
    const normal = { ...partido, title: 'Concierto', event_category: 'Concierto' };
    const data = buildEventShareCardData(normal, { cityName: 'Tepic' });
    expect(data.sportsShare).toBeNull();
    expect(data.sports).toBeNull();
  });
});
