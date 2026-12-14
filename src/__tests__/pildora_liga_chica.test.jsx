import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  fitSportsLeaguePillFontSize,
  sportsPosterForEvent,
} from '../lib/sportsEvent.js';
import { buildSportsSharePoster } from '../lib/sportsShare.js';
import SportsEventPoster from '../components/events/SportsEventPoster.jsx';
import SportsSharePoster from '../components/events/SportsSharePoster.jsx';
import {
  buildEventShareCardData,
  drawEventShareCardCanvas,
  EVENT_SHARE_CARD_FORMATS,
} from '../lib/eventShareCard.js';

// Jonathan, 13 dic 2026 18:12 (capturas Atlas vs León): «Haz más
// chica la píldora de clausura para que no se haga de 2 líneas»
// (y el 14 dic otra vez: más chica en tarjeta, ficha, compartir
// y serie: 3.2cqw / serie 3.0cqw; canvas 35px / serie 33px) +
// «la posición de los logos quede centrada entre la píldora y la
// fecha». En la ficha la píldora va angosta (64%, para no pisar
// atrás/corazón/compartir) y a 4.4cqw «CLAUSURA 2027» se partía;
// en compartir (94%) sí cabía en una línea.
const atlasLeon = {
  title: 'Atlas vs León — Clausura 2027',
  event_category: 'Deportes',
  date: '2027-01-16',
  end_date: null,
  time: null,
  price: '',
  venue_name: 'Estadio Jalisco',
  slug: 'guadalajara-atlas-vs-leon-clausura-2027',
  city_slug: 'guadalajara',
};

const serie = {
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

function pillStyle(html) {
  const start = html.indexOf('data-sports-league-pill');
  expect(start).toBeGreaterThan(-1);
  return html.slice(start, html.indexOf('>', start));
}

function teamsAreaStyle(html) {
  const start = html.indexOf('data-sports-teams-area');
  expect(start).toBeGreaterThan(-1);
  return html.slice(start, html.indexOf('>', start));
}

describe('píldora de liga más chica, siempre en una línea', () => {
  it('el ajuste de letra: Clausura cabe a 3.2cqw en el 64% de la ficha y una liga larga baja', () => {
    expect(fitSportsLeaguePillFontSize('Clausura 2027', '3.2cqw', '1.3cqw 4.2cqw', '64%')).toBe(3.2);
    expect(fitSportsLeaguePillFontSize('Clausura 2027', '3.2cqw', '1.3cqw 4.2cqw', '94%')).toBe(3.2);
    const larga = fitSportsLeaguePillFontSize(
      'Liga Mexicana del Pacífico 2026-27',
      '3.2cqw',
      '1.3cqw 4.2cqw',
      '64%',
    );
    expect(larga).toBeLessThan(3.2);
    expect(larga).toBeGreaterThan(1.5);
  });

  it('ficha Atlas vs León: píldora chica en una línea, sin pisar botones, logos centrados entre píldora y fecha', () => {
    const share = buildSportsSharePoster(atlasLeon, sportsPosterForEvent(atlasLeon), {
      cityName: 'Guadalajara',
    });
    const html = renderToStaticMarkup(<SportsSharePoster share={share} variant="detail" />);
    const pill = pillStyle(html);
    expect(pill).toContain('font-size:3.2cqw');
    expect(pill).toContain('padding:1.3cqw 4.2cqw');
    expect(pill).toContain('white-space:nowrap');
    // Angosta en ficha para no meterse debajo de los botones.
    expect(pill).toContain('max-width:64%');
    expect(html).toContain('Clausura 2027');
    // Bloque de equipos centrado entre la píldora y la fecha: área
    // flex:1 entre ambas con respiro simétrico.
    const area = teamsAreaStyle(html);
    expect(area).toContain('flex:1 1 auto');
    expect(area).toContain('justify-content:center');
    expect(area).toContain('padding:2cqw 0');
    expect(html.indexOf('data-sports-league-pill')).toBeLessThan(
      html.indexOf('data-sports-teams-area'),
    );
    expect(html.indexOf('data-sports-teams-area')).toBeLessThan(html.indexOf('>Atlas<'));
    expect(html.indexOf('>Atlas<')).toBeLessThan(html.indexOf('16 de enero de 2027'));
    // Nombre bajo cada logo, VS entre logos, sin hora/precio.
    expect(html).toContain('font-size:5.5cqw');
    expect(html).toContain('>VS<');
    expect(html).not.toContain('Hora por confirmar');
    expect(html).not.toContain('Precio no publicado');
    expect(html).toContain('Estadio Jalisco · Guadalajara');
  });

  it('compartir (vista previa): misma píldora chica en una línea y mismo centrado', () => {
    const data = buildEventShareCardData(atlasLeon, { cityName: 'Guadalajara' });
    const html = renderToStaticMarkup(<SportsSharePoster share={data.sportsShare} />);
    const pill = pillStyle(html);
    expect(pill).toContain('font-size:3.2cqw');
    expect(pill).toContain('white-space:nowrap');
    expect(pill).toContain('max-width:94%');
    const area = teamsAreaStyle(html);
    expect(area).toContain('flex:1 1 auto');
    expect(area).toContain('justify-content:center');
    expect(area).toContain('padding:2cqw 0');
    expect(html.indexOf('>León<')).toBeLessThan(html.indexOf('16 de enero de 2027'));
  });

  it('listado/carrusel y hueco de foto de compartir: píldora en una línea y equipos centrados bajo ella', () => {
    const poster = sportsPosterForEvent(atlasLeon);
    const card = renderToStaticMarkup(<SportsEventPoster poster={poster} />);
    expect(pillStyle(card)).toContain('font-size:3.2cqw');
    expect(pillStyle(card)).toContain('white-space:nowrap');
    expect(teamsAreaStyle(card)).toContain('flex:1 1 auto');
    expect(teamsAreaStyle(card)).toContain('justify-content:center');
    expect(teamsAreaStyle(card)).toContain('padding:2cqw 0');
    // La píldora baja de la fila de fecha/corazón de la tarjeta.
    expect(card).toContain('padding:22cqw 4.5cqw 7cqw');
    expect(card.indexOf('data-sports-league-pill')).toBeLessThan(
      card.indexOf('data-sports-teams-area'),
    );

    const hueco = renderToStaticMarkup(<SportsEventPoster poster={poster} variant="share" />);
    expect(pillStyle(hueco)).toContain('white-space:nowrap');
    expect(teamsAreaStyle(hueco)).toContain('justify-content:center');

    // Ficha genérica (sin póster B/D): píldora angosta como en la
    // ficha completa, para no pisar los botones.
    const generica = renderToStaticMarkup(<SportsEventPoster poster={poster} variant="detail" />);
    expect(pillStyle(generica)).toContain('max-width:64%');
    expect(pillStyle(generica)).toContain('white-space:nowrap');
  });

  it('liga larga: la letra baja sola y sigue en una línea en ficha y compartir', () => {
    const larga = { ...atlasLeon, title: 'Atlas vs León — Liga Mexicana del Pacífico 2026-27' };
    const share = buildSportsSharePoster(larga, sportsPosterForEvent(larga), {
      cityName: 'Guadalajara',
    });
    const ficha = renderToStaticMarkup(<SportsSharePoster share={share} variant="detail" />);
    const pill = pillStyle(ficha);
    expect(pill).toContain('white-space:nowrap');
    const size = Number((pill.match(/font-size:([\d.]+)cqw/) || [])[1]);
    expect(size).toBeLessThan(3.2);
    expect(ficha).toContain('Liga Mexicana del Pacífico 2026-27');
  });

  it('serie D: píldora chica en una línea y bloque con juegos centrado entre píldora y pie', () => {
    const share = buildSportsSharePoster(serie, sportsPosterForEvent(serie), {
      cityName: 'Tepic',
      timeText: '7:30 p. m.',
      priceText: 'Boletos desde $119 MXN',
      now: new Date(2026, 11, 13),
    });
    for (const variant of ['detail', 'share']) {
      const html = renderToStaticMarkup(<SportsSharePoster share={share} variant={variant} />);
      const pill = pillStyle(html);
      // Serie más chica (3.0cqw base; en ficha el ajuste por ancho
      // puede bajarla un poco más, nunca subirla).
      expect(Number((pill.match(/font-size:([\d.]+)cqw/) || [])[1])).toBeLessThanOrEqual(3);
      expect(pill).toContain('white-space:nowrap');
      expect(pill).toContain(variant === 'detail' ? 'max-width:64%' : 'max-width:94%');
      const area = teamsAreaStyle(html);
      expect(area).toContain('flex:1 1 auto');
      expect(area).toContain('justify-content:center');
      expect(area).toContain('padding:2.00cqw 0');
      // Juegos y pie completos, sin recorte.
      expect(html).toContain('Juego 1');
      expect(html).toContain('Juego 3');
      expect(html).toContain('Estadio Coloso del Pacífico · Tepic');
      expect(html).toContain('/logo-brand.png');
    }
  });
});

describe('canvas PNG: píldora chica en una línea y logos centrados entre píldora y fecha', () => {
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
      const data = buildEventShareCardData(event, { cityName: 'Guadalajara' });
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
          argc: c.args.length,
          size: Number((c.font.match(/(\d+(?:\.\d+)?)px/) || [])[1] || 0),
        }));
      return { out, texts, calls };
    } finally {
      if (prevDocument === undefined) delete globalThis.document;
      else globalThis.document = prevDocument;
    }
  }

  it('partido único: liga a 35px en una línea sin comprimir y bloque centrado entre píldora y fecha', () => {
    const { out, texts, calls } = drawPoster(atlasLeon);
    expect(out.width).toBe(1080);
    expect(out.height).toBe(1350);
    const liga = texts.find((t) => t.text === 'CLAUSURA 2027');
    expect(liga).toBeDefined();
    expect(liga.size).toBe(35);
    // Sin maxWidth en fillText: el texto no se comprime ni se parte.
    expect(liga.argc).toBe(3);
    const fecha = texts.find((t) => t.text.includes('16 DE ENERO'));
    const nombre = texts.find((t) => t.text === 'ATLAS');
    const vs = texts.find((t) => t.text === 'VS');
    expect(fecha).toBeDefined();
    expect(nombre).toBeDefined();
    expect(vs.x).toBe(540);
    // Centro del bloque (escudo + nombre) = punto medio entre el
    // borde inferior de la píldora y el inicio de la fecha.
    const crestDraw = calls.filter((c) => c.kind === 'drawImage')[0];
    // El escudo cuadrado va centrado (contain) en su caja de 486px.
    const crestBoxTop = crestDraw.args[2] - (486 - crestDraw.args[4]) / 2;
    const blockBottom = nombre.y + nombre.size * (1.14 / 2);
    const blockCenter = (crestBoxTop + blockBottom) / 2;
    const pillBottom = liga.y - 2 + (35 * 1.15 + 28) / 2;
    const fechaTop = fecha.y - fecha.size * 0.6;
    expect(Math.abs(blockCenter - (pillBottom + fechaTop) / 2)).toBeLessThan(2);
    // Rayos sutiles en canvas: 30 cuñas desde el centro del VS.
    expect(calls.filter((c) => c.kind === 'arc').length).toBe(30);
    // Sin hora/precio no se pone nada de eso.
    const joined = texts.map((t) => t.text).join(' ');
    expect(joined).not.toContain('Hora por confirmar');
    expect(joined).not.toContain('Precio no publicado');
  });

  it('liga larga en canvas: la letra baja y el texto va completo en una línea', () => {
    const larga = { ...atlasLeon, title: 'Atlas vs León — Liga Mexicana del Pacífico Temporada Regular 2026-27' };
    const { texts } = drawPoster(larga);
    const liga = texts.find((t) => t.text === 'LIGA MEXICANA DEL PACÍFICO TEMPORADA REGULAR 2026-27');
    expect(liga).toBeDefined();
    expect(liga.size).toBeLessThan(35);
    expect(liga.argc).toBe(3);
  });

  it('serie D en canvas: píldora a 33px en una línea, juegos y pie completos', () => {
    const { texts } = drawPoster(serie);
    const liga = texts.find((t) => t.text === 'LMP 2026-27');
    expect(liga).toBeDefined();
    expect(liga.size).toBe(33);
    expect(liga.argc).toBe(3);
    const joined = texts.map((t) => t.text).join(' ');
    expect(joined).toContain('JUEGO 1');
    expect(joined).toContain('JUEGO 3');
    expect(joined).toContain('Estadio Coloso del Pacífico');
    for (const t of texts) expect(t.y).toBeLessThan(1350);
  });
});

describe('patrón A · rayos sutiles desde el centro detrás del VS', () => {
  it('DOM: sunburst tenue con desvanecido en ficha, compartir, listado y serie D', () => {
    const share = buildSportsSharePoster(atlasLeon, sportsPosterForEvent(atlasLeon), {
      cityName: 'Guadalajara',
    });
    const surfaces = [
      renderToStaticMarkup(<SportsSharePoster share={share} variant="detail" />),
      renderToStaticMarkup(<SportsSharePoster share={share} />),
      renderToStaticMarkup(<SportsEventPoster poster={sportsPosterForEvent(atlasLeon)} />),
      renderToStaticMarkup(
        <SportsEventPoster poster={sportsPosterForEvent(atlasLeon)} variant="share" />,
      ),
    ];
    const serieShare = buildSportsSharePoster(serie, sportsPosterForEvent(serie), {
      cityName: 'Tepic',
      now: new Date(2026, 11, 13),
    });
    surfaces.push(
      renderToStaticMarkup(<SportsSharePoster share={serieShare} variant="detail" />),
      renderToStaticMarkup(<SportsSharePoster share={serieShare} />),
    );
    for (const html of surfaces) {
      expect(html).toContain('data-sports-sunburst=""');
      expect(html).toContain('repeating-conic-gradient');
      // Apenas perceptible: blanco al 4,5% y desvanecido radial.
      expect(html).toContain('rgba(255,255,255,.045)');
      expect(html).toContain('mask-image:radial-gradient');
      // Detrás del contenido: va antes de la píldora y los equipos.
      expect(html.indexOf('data-sports-sunburst')).toBeLessThan(
        html.indexOf('data-sports-league-pill'),
      );
      // Solo los rayos sutiles (opción A): las franjas diagonales se
      // quitaron el 13 dic 2026 (Jonathan: el fondo tenía 2 patrones).
      expect(html).not.toContain('repeating-linear-gradient(115deg');
    }
    // El centro de los rayos apunta a los escudos/VS de cada superficie.
    expect(surfaces[0]).toContain('at 50% 40%');
    expect(surfaces[2]).toContain('at 50% 54%');
    expect(surfaces[4]).toContain('at 50% 32%');
  });
});
