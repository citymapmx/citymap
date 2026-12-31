import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  sportsPosterForEvent,
} from '../lib/sportsEvent.js';
import { buildSportsSharePoster } from '../lib/sportsShare.js';
import SportsSharePoster from '../components/events/SportsSharePoster.jsx';
import EventInformation from '../components/detail/EventInformation.jsx';
import {
  buildEventShareCardData,
  computeEventShareCardLayout,
  drawEventShareCardCanvas,
  EVENT_SHARE_CARD_FORMATS,
} from '../lib/eventShareCard.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const T = { text: '#111', sub: '#666', bg: '#fff', border: '#ddd', shadow: 'none' };

// Captura 1 de Jonathan (13 dic 16:50): ficha de Jaguares vs Yaquis,
// el encabezado solo traía los escudos. Quiere ahí el póster completo.
const jaguares = {
  title: 'Jaguares de Nayarit vs Yaquis de Obregón — LMP 2026-27',
  event_category: 'Deportes',
  date: '2026-12-20',
  end_date: null,
  time: '18:00',
  price: '119',
  price_type: 'paid',
  venue_name: 'Estadio Coloso del Pacífico',
  slug: 'tepic-jaguares-vs-yaquis',
  city_slug: 'tepic',
};

// Captura 2: compartir de Tigres de Álica vs Los Cabos United con
// «Hora por confirmar» y «Precio no publicado» encimados. Sin hora ni
// precio no se pone nada, en ninguna superficie deportiva.
const tigresSinDatos = {
  title: 'Tigres de Álica vs Los Cabos United — Liga Premier',
  event_category: 'Deportes',
  date: '2027-01-24',
  end_date: null,
  time: null,
  price: '',
  price_type: 'paid',
  venue_name: 'Estadio Nicolás Álvarez Ortega',
  slug: 'tepic-tigres-de-alica-vs-los-cabos-united',
  city_slug: 'tepic',
};

const serie = {
  title: 'Charros de Jalisco vs Naranjeros de Hermosillo — LMP 2026-27',
  event_category: 'Deportes',
  date: '2026-12-18',
  end_date: '2026-12-20',
  time: '19:30',
  description:
    'Serie en el Estadio Panamericano. Juegos: viernes 18 de diciembre a las 7:30 p.m., sábado 19 de diciembre a las 6:00 p.m. y domingo 20 de diciembre a las 5:00 p.m.',
  price: '60',
  price_type: 'paid',
  venue_name: 'Estadio Panamericano',
  slug: 'zapopan-charros-vs-naranjeros',
  city_slug: 'zapopan',
};

describe('póster B/D en el encabezado de la ficha', () => {
  it('B · partido único: la ficha pinta el póster completo, no solo escudos', () => {
    const share = buildSportsSharePoster(jaguares, sportsPosterForEvent(jaguares), {
      cityName: 'Tepic',
      timeText: '6:00 p. m.',
      priceText: 'Boletos desde $119 MXN',
    });
    expect(share.kind).toBe('single');
    const html = renderToStaticMarkup(<SportsSharePoster share={share} variant="detail" />);
    expect(html).toContain('data-sports-share-poster="single"');
    expect(html).toContain('data-sports-poster-variant="detail"');
    expect(html).toContain('LMP 2026-27');
    expect(html).toContain('escudos/jaguares-de-nayarit-v2.webp');
    expect(html).toContain('escudos/yaquis-de-obregon.webp');
    expect(html).toContain('VS');
    expect(html).toContain('Jaguares de Nayarit');
    expect(html).toContain('Yaquis de Obregón');
    expect(html).toContain('Domingo 20 de diciembre de 2026');
    expect(html).toContain('6:00 p. m.');
    expect(html).toContain('Boletos desde $119 MXN');
    expect(html).toContain('Estadio Coloso del Pacífico · Tepic');
    expect(html).toContain('/logo-brand.png');
  });

  it('D · serie: la ficha pinta los juegos con fecha y hora, precio y lugar', () => {
    const share = buildSportsSharePoster(serie, sportsPosterForEvent(serie), {
      cityName: 'Zapopan',
      timeText: '7:30 p. m.',
      priceText: 'Boletos desde $60 MXN',
      now: new Date(2026, 11, 13),
    });
    expect(share.kind).toBe('series');
    const html = renderToStaticMarkup(<SportsSharePoster share={share} variant="detail" />);
    expect(html).toContain('data-sports-share-poster="series"');
    expect(html).toContain('Juego 1');
    expect(html).toContain('Vie 18 Dic');
    expect(html).toContain('7:30 p. m.');
    expect(html).toContain('Juego 3');
    expect(html).toContain('5:00 p. m.');
    expect(html).toContain('Boletos desde $60 MXN');
    expect(html).toContain('Estadio Panamericano · Zapopan');
    expect(html).toContain('/logo-brand.png');
  });

  it('la ficha usa el póster B/D sin foto, la foto elegida manda y el genérico sigue con la plantilla centrada', () => {
    const modal = read('../components/modals/EventDetailModal.jsx');
    expect(modal).toContain('buildSportsSharePoster(ev, sportsPoster');
    expect(modal).toContain('<SportsSharePoster share={sportsShare} variant="detail" />');
    expect(modal).toContain("aspectRatio:");
    expect(modal).toContain("'4 / 5'");
    // La foto va primero en el encabezado; sin póster B/D (genérico
    // sin «vs») cae a la plantilla centrada de siempre.
    expect(modal.indexOf('<EventPoster')).toBeLessThan(modal.indexOf('<SportsSharePoster'));
    expect(modal).toContain('<SportsEventPoster poster={sportsPoster} variant="detail" />');
    expect(sportsPosterForEvent({ ...jaguares, img_url: 'https://example.com/elegida.webp' })).toBeNull();
  });
});

describe('sin hora/precio no se pone nada en superficies deportivas', () => {
  it('compartir (datos y vista previa): ni hora ni precio, el resto sí va', () => {
    const data = buildEventShareCardData(tigresSinDatos, { cityName: 'Tepic' });
    expect(data.priceText).toBe('');
    expect(data.sportsShare.timeLine).toBe('');
    expect(data.sportsShare.priceLine).toBe('');
    const html = renderToStaticMarkup(<SportsSharePoster share={data.sportsShare} />);
    expect(html).not.toContain('Hora por confirmar');
    expect(html).not.toContain('Precio no publicado');
    expect(html).toContain('Domingo 24 de enero de 2027');
    expect(html).toContain('Estadio Nicolás Álvarez Ortega · Tepic');
    // Historia (plantilla centrada + datos debajo): sin píldora de precio.
    const story = computeEventShareCardLayout(data, EVENT_SHARE_CARD_FORMATS.story);
    expect(story.pill).toBeNull();
    expect(data.infoLines.join(' ')).not.toContain('Hora');
  });

  it('ficha (tarjeta de datos): sin hora ni precio no aparece texto alguno de eso', () => {
    const html = renderToStaticMarkup(<EventInformation event={tigresSinDatos} T={T} />);
    expect(html).not.toContain('Hora por confirmar');
    expect(html).not.toContain('Precio no publicado');
    expect(html).toContain('Estadio Nicolás Álvarez Ortega');
    const modal = read('../components/modals/EventDetailModal.jsx');
    expect(modal).toContain('isSports ? null : t("eventos_precio_no_publicado"');
  });

  it('listado y carrusel: el deportivo omite hora/precio ausentes', () => {
    const listado = read('../views/EventsView.jsx');
    expect(listado).toContain('isSportsEvent(ev)');
    expect(listado).toContain("const priceLabel = price ? price.text : (isSports ? ''");
    expect(listado).toContain("const timeLabel = timeText || (isSports ? ''");
    expect(listado).toContain('if (!priceLabel && !timeLabel) return null;');
    // El carrusel de inicio no pinta hora ni precio: solo el póster C.
    const carrusel = read('../components/home/EventPeekCarousel.jsx');
    expect(carrusel).not.toContain('Hora por confirmar');
    expect(carrusel).not.toContain('Precio no publicado');
  });

  it('serie sin horas en la descripción: cada juego va sin hora, sin texto', () => {
    const share = buildSportsSharePoster(
      { ...serie, time: null, price: '', description: 'Serie en el Estadio Panamericano.' },
      sportsPosterForEvent(serie),
      { cityName: 'Zapopan', timeText: '', priceText: '' },
    );
    expect(share.games.map((g) => g.timeLine)).toEqual(['', '', '']);
    expect(share.priceLine).toBe('');
    const html = renderToStaticMarkup(<SportsSharePoster share={share} variant="detail" />);
    expect(html).not.toContain('Hora por confirmar');
    expect(html).not.toContain('Precio no publicado');
    expect(html).toContain('Juego 2');
  });

  it('deportivo genérico sin «vs»: plantilla centrada y tampoco hora/precio ausentes', () => {
    const generico = { ...tigresSinDatos, title: 'Maratón de Tepic 2027', time: null, price: '' };
    const data = buildEventShareCardData(generico, { cityName: 'Tepic' });
    expect(data.sports.generic).toBe(true);
    expect(data.sportsShare).toBeNull();
    expect(data.priceText).toBe('');
    const html = renderToStaticMarkup(<EventInformation event={generico} T={T} />);
    expect(html).not.toContain('Hora por confirmar');
    expect(html).not.toContain('Precio no publicado');
  });

  it('con foto elegida tampoco se inventa precio en el compartir deportivo', () => {
    const data = buildEventShareCardData(
      { ...tigresSinDatos, img_url: 'https://example.com/elegida.webp' },
      { cityName: 'Tepic' },
    );
    expect(data.photoUrl).toContain('elegida.webp');
    expect(data.priceText).toBe('');
    const post = computeEventShareCardLayout(data, EVENT_SHARE_CARD_FORMATS.post);
    expect(post.sportsShare).toBeUndefined();
    expect(post.pill).toBeNull();
  });
});

describe('con hora/precio sí aparecen y los normales quedan intactos', () => {
  it('compartir y ficha con datos: hora y precio desde visibles', () => {
    const data = buildEventShareCardData(jaguares, { cityName: 'Tepic' });
    expect(data.sportsShare.timeLine).toBe('6:00 p. m.');
    expect(data.sportsShare.priceLine).toContain('Boletos desde $119');
    const html = renderToStaticMarkup(<EventInformation event={jaguares} T={T} />);
    expect(html).toContain('6:00 p. m.');
    expect(html).toContain('$119');
  });

  it('evento normal sin hora/precio conserva «Precio no publicado» sin «Hora por confirmar»', () => {
    const normal = { ...tigresSinDatos, title: 'Concierto en el estadio', event_category: 'Concierto' };
    const data = buildEventShareCardData(normal, { cityName: 'Tepic' });
    expect(data.priceText).toBe('Precio no publicado');
    const html = renderToStaticMarkup(<EventInformation event={normal} T={T} />);
    expect(html).not.toContain('Hora por confirmar');
    expect(html).toContain('Precio no publicado');
  });
});

describe('canvas del póster B/D: sin textos ausentes y sin encimar', () => {
  function drawPoster(event) {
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
            return (...args) => calls.push([prop, ...args]);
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
      const out = drawEventShareCardCanvas(data, EVENT_SHARE_CARD_FORMATS.post, {
        photo: null,
        homeCrest: { naturalWidth: 400, naturalHeight: 400 },
        awayCrest: { naturalWidth: 400, naturalHeight: 400 },
        logoWhite: { naturalWidth: 400, naturalHeight: 120 },
        logoDark: null,
        appStore: null,
        googlePlay: null,
      });
      expect(out.width).toBe(1080);
      expect(out.height).toBe(1350);
      return calls.filter(([k]) => k === 'fillText').map((c) => ({ text: String(c[1]), x: c[2], y: c[3] }));
    } finally {
      if (prevDocument === undefined) delete globalThis.document;
      else globalThis.document = prevDocument;
    }
  }

  it('sin hora/precio el PNG no lleva esos textos', () => {
    const texts = drawPoster(tigresSinDatos);
    const joined = texts.map((t) => t.text).join(' ');
    expect(joined).not.toContain('Hora por confirmar');
    expect(joined).not.toContain('Precio no publicado');
    expect(joined).toContain('LIGA PREMIER');
    expect(joined).toContain('Estadio Nicolás Álvarez Ortega · Tepic');
    for (const t of texts) {
      expect(t.y).toBeGreaterThan(0);
      expect(t.y).toBeLessThan(1350);
    }
  });

  it('con hora y precio van en una línea discreta al pie, sin encimarse con el lugar', () => {
    const texts = drawPoster({ ...tigresSinDatos, time: '19:00', price: '150' });
    const meta = texts.find((t) => t.text.includes('7:00 p. m.') && t.text.includes('Boletos desde $150'));
    const fecha = texts.find((t) => t.text.includes('24 DE ENERO'));
    const lugar = texts.find((t) => t.text.includes('Estadio Nicolás'));
    expect(meta).toBeDefined();
    expect(fecha).toBeDefined();
    expect(lugar).toBeDefined();
    // Pie discreto en orden: fecha pequeña, hora/precio, lugar.
    expect(meta.y - fecha.y).toBeGreaterThan(40);
    expect(lugar.y - meta.y).toBeGreaterThan(40);
    expect(lugar.y).toBeLessThan(1240);
  });
});
