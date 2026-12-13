import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  buildSportsSharePoster,
  sportsPosterForEvent,
} from '../lib/sportsEvent.js';
import SportsEventPoster from '../components/events/SportsEventPoster.jsx';
import SportsSharePoster from '../components/events/SportsSharePoster.jsx';
import {
  buildEventShareCardData,
  computeEventShareCardLayout,
  drawEventShareCardCanvas,
  EVENT_SHARE_CARD_FORMATS,
} from '../lib/eventShareCard.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

// Opción B · Dos líneas centradas (Jonathan, 13 dic 2026): equipos
// grandes y centrados como protagonistas, fecha pequeña y lugar
// debajo, discretos al pie. Sin hora/precio no se pone nada.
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

describe('póster B · Dos líneas centradas (partido único)', () => {
  it('compartir 1080×1350: equipos protagonistas centrados y fecha/lugar discretos al pie', () => {
    const data = buildEventShareCardData(partido, { cityName: 'Tepic' });
    const html = renderToStaticMarkup(<SportsSharePoster share={data.sportsShare} />);
    expect(html).toContain('data-sports-layout="centrado-b"');
    expect(html).toContain('data-sports-team-lines=""');
    expect(html).toContain('data-sports-footer="discreto"');
    // Escudos grandes (30cqw) y nombres grandes en dos líneas (7.6cqw),
    // local, VS, visitante, en ese orden.
    expect(html).toContain('30cqw');
    expect(html).toContain('font-size:7.6cqw');
    const lines = html.slice(html.indexOf('data-sports-team-lines'));
    const iHome = lines.indexOf('Jaguares de Nayarit');
    const iVs = lines.indexOf('>VS<');
    const iAway = lines.indexOf('Charros de Jalisco');
    expect(iHome).toBeGreaterThan(-1);
    expect(iHome).toBeLessThan(iVs);
    expect(iVs).toBeLessThan(iAway);
    // Fecha pequeña (4.7cqw) y lugar discreto (4.2cqw) debajo de los
    // equipos; hora y precio en una línea pequeña al pie.
    expect(html).toContain('font-size:4.7cqw');
    expect(html).toContain('font-size:4.2cqw');
    expect(html.indexOf('Domingo 20 de diciembre de 2026')).toBeGreaterThan(html.indexOf('data-sports-team-lines') + iAway);
    expect(html).toContain('6:00 p. m. · Boletos desde $119');
    expect(html.indexOf('Estadio Coloso del Pacífico · Tepic')).toBeGreaterThan(
      html.indexOf('Domingo 20 de diciembre de 2026'),
    );
    expect(html).toContain('/logo-brand.png');
  });

  it('ficha: misma B centrada, con la fecha pequeña al pie', () => {
    const share = buildSportsSharePoster(partido, sportsPosterForEvent(partido), {
      cityName: 'Tepic',
      timeText: '6:00 p. m.',
      priceText: 'Boletos desde $119 MXN',
    });
    const html = renderToStaticMarkup(<SportsSharePoster share={share} variant="detail" />);
    expect(html).toContain('data-sports-layout="centrado-b"');
    expect(html).toContain('27cqw');
    expect(html).toContain('font-size:7cqw');
    expect(html).toContain('font-size:4.4cqw');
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

  it('listado y carrusel coherentes: dos líneas centradas con VS entre ellas', () => {
    const html = renderToStaticMarkup(
      <SportsEventPoster poster={sportsPosterForEvent(partido)} />,
    );
    expect(html).toContain('data-sports-layout="centrado-b"');
    expect(html).toContain('data-sports-team-lines=""');
    expect(html).toContain('34cqw');
    expect(html).toContain('font-size:7cqw');
    const lines = html.slice(html.indexOf('data-sports-team-lines'));
    const iHome = lines.indexOf('Jaguares de Nayarit');
    const iVs = lines.indexOf('>VS<');
    const iAway = lines.indexOf('Charros de Jalisco');
    expect(iHome).toBeLessThan(iVs);
    expect(iVs).toBeLessThan(iAway);
    // Las dos superficies usan este mismo componente.
    expect(read('../views/EventsView.jsx')).toContain('<SportsEventPoster poster={sportsPoster} />');
    expect(read('../components/home/EventPeekCarousel.jsx')).toContain('SportsEventPoster');
  });

  it('hueco de foto de compartir: variante compacta para que las dos líneas quepan', () => {
    const html = renderToStaticMarkup(
      <SportsEventPoster poster={sportsPosterForEvent(partido)} variant="share" />,
    );
    expect(html).toContain('26cqw');
    expect(html).toContain('font-size:6cqw');
    expect(read('../components/EventShareCardTemplate.jsx')).toContain(
      '<SportsEventPoster poster={data.sports} variant="share" />',
    );
  });
});

describe('serie D con equipos centrados y pie discreto, sin recorte en ficha', () => {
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
    expect(html).toContain('data-sports-layout="centrado-b"');
    // Equipos centrados en dos líneas, compactos en ficha para que
    // el pie no se corte (escudos 16.5cqw, nombres 5cqw).
    expect(html).toContain('16.50cqw');
    expect(html).toContain('font-size:5.00cqw');
    const lines = html.slice(html.indexOf('data-sports-team-lines'));
    const iHome = lines.indexOf('Jaguares de Nayarit');
    const iVs = lines.indexOf('>VS<');
    const iAway = lines.indexOf('Charros de Jalisco');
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

  it('compartir serie: juegos conservados, equipos centrados y pie discreto', () => {
    const data = buildEventShareCardData(serieJaguaresCharros, { cityName: 'Tepic' });
    expect(data.sportsShare.kind).toBe('series');
    const html = renderToStaticMarkup(<SportsSharePoster share={data.sportsShare} />);
    expect(html).toContain('19.00cqw');
    expect(html).toContain('font-size:5.60cqw');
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

describe('canvas PNG 1080×1350 con la misma B', () => {
  function drawPoster(event, format = EVENT_SHARE_CARD_FORMATS.post) {
    const calls = [];
    let font = '';
    const gradient = { addColorStop: () => {} };
    const ctx = new Proxy(
      {},
      {
        get(_t, prop) {
          if (prop === 'createLinearGradient') return () => gradient;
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

  it('partido único: nombres grandes centrados, VS entre ellos y pie pequeño', () => {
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
    // Centrados en el ancho y en orden local, VS, visitante.
    for (const t of [home, vs, away, fecha, lugar]) expect(t.x).toBe(540);
    expect(home.y).toBeLessThan(vs.y);
    expect(vs.y).toBeLessThan(away.y);
    // Equipos protagonistas (82px) y fecha/lugar discretos al pie.
    expect(home.size).toBe(82);
    expect(away.size).toBe(82);
    expect(fecha.size).toBe(51);
    expect(lugar.size).toBe(45);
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
    expect(home.x).toBe(540);
    expect(away.x).toBe(540);
    expect(home.size).toBe(60);
    expect(lugar.size).toBe(45);
    expect(lugar.y).toBeLessThan(1240);
    // El logo va debajo del estadio y dentro del 1080×1350.
    const logo = calls.filter((c) => c.kind === 'drawImage').at(-1);
    expect(logo).toBeDefined();
    expect(logo.args[2]).toBeGreaterThan(lugar.y);
    expect(logo.args[2] + logo.args[4]).toBeLessThanOrEqual(1350);
    for (const t of texts) expect(t.y).toBeLessThan(1350);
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
