import React from 'react';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import SportsEventPoster from '../components/events/SportsEventPoster.jsx';
import SportsSharePoster from '../components/events/SportsSharePoster.jsx';
import {
  formula1GrandPrixName,
  isFormula1Event,
  sportsPosterForEvent,
  FORMULA_1_LOGO,
} from '../lib/sportsEvent.js';
import { buildSportsSharePoster } from '../lib/sportsShare.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Variante de un solo logo para la Fórmula 1 (13 dic 2026): logo
// oficial F1 grande centrado, nombre del GP, circuito y fecha/hora
// si hay, sin inventar. Asset formula-1 en escudos/ al tamaño exacto
// de despliegue, verificado sobre fondo oscuro y HEAD 200. Listo
// para que el chat de eventos inserte los 24 GP de 2027 como
// «Gran Premio de … 2027 — Fórmula 1» en Deportes, sin foto.

const GP_MEXICO = {
  title: 'Gran Premio de México 2027 — Fórmula 1',
  event_category: 'Deportes',
  date: '2027-10-31',
  time: '14:00',
  venue_name: 'Autódromo Hermanos Rodríguez',
  city_slug: 'ciudad-de-mexico',
};

describe('Fórmula 1: detección del Gran Premio', () => {
  it('reconoce el título acordado y variantes, y saca el nombre del GP', () => {
    expect(formula1GrandPrixName('Gran Premio de México 2027 — Fórmula 1')).toBe(
      'Gran Premio de México 2027',
    );
    expect(formula1GrandPrixName('Gran Premio de España 2027 — Formula 1')).toBe(
      'Gran Premio de España 2027',
    );
    expect(formula1GrandPrixName('Miami Grand Prix 2027 — Formula 1')).toBe(
      'Miami Grand Prix 2027',
    );
    expect(isFormula1Event(GP_MEXICO)).toBe(true);
  });

  it('no confunde un partido ni otro evento con un GP', () => {
    expect(formula1GrandPrixName('Chivas vs América — Liga MX')).toBeNull();
    expect(formula1GrandPrixName('Maratón de Guadalajara 2027')).toBeNull();
    expect(formula1GrandPrixName('Gran Premio de la Canción')).toBeNull();
    expect(isFormula1Event({ ...GP_MEXICO, event_category: 'Concierto' })).toBe(false);
  });

  it('el asset es formula-1 en escudos/', () => {
    expect(FORMULA_1_LOGO.crestUrl).toBe(
      'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/escudos/formula-1.webp',
    );
    expect(FORMULA_1_LOGO.verified).toBe(true);
  });
});

describe('Fórmula 1: póster de un solo logo', () => {
  it('sin foto entra la variante single-logo, no el genérico', () => {
    const poster = sportsPosterForEvent(GP_MEXICO);
    expect(poster.generic).toBe(false);
    expect(poster.kind).toBe('single-logo');
    expect(poster.single.slug).toBe('formula-1');
    expect(poster.league).toBe('Fórmula 1');
    expect(poster.title).toBe('Gran Premio de México 2027');
    expect(poster.home).toBeNull();
    expect(poster.away).toBeNull();
  });

  it('con foto elegida manda la foto, como siempre', () => {
    expect(
      sportsPosterForEvent({ ...GP_MEXICO, img_url: 'https://example.com/foto.jpg' }),
    ).toBeNull();
  });

  it('el póster pinta el logo grande y el nombre del GP, sin VS', () => {
    const html = renderToStaticMarkup(
      <SportsEventPoster poster={sportsPosterForEvent(GP_MEXICO)} />,
    );
    expect(html).toContain('data-sports-single-logo');
    expect(html).toContain('formula-1');
    expect(html).toContain('Gran Premio de México 2027');
    expect(html).toContain('Fórmula 1');
    expect(html).not.toContain('data-sports-vs');
  });

  it('partido y genérico siguen como antes', () => {
    const partido = sportsPosterForEvent({
      title: 'Chivas vs América — Liga MX',
      event_category: 'Deportes',
    });
    expect(partido.home.slug).toBe('chivas');
    expect(partido.kind).toBeUndefined();
    const generico = sportsPosterForEvent({
      title: 'Maratón de Guadalajara 2027',
      event_category: 'Deportes',
    });
    expect(generico.generic).toBe(true);
  });
});

describe('Fórmula 1: compartir/ficha 1080×1350', () => {
  it('lleva GP, circuito, fecha y hora reales', () => {
    const share = buildSportsSharePoster(GP_MEXICO, sportsPosterForEvent(GP_MEXICO), {
      cityName: 'Ciudad de México',
      timeText: '2:00 p. m.',
      priceText: '',
    });
    expect(share.kind).toBe('single-logo');
    expect(share.title).toBe('Gran Premio de México 2027');
    expect(share.placeLine).toContain('Autódromo Hermanos Rodríguez');
    expect(share.dateLine).toContain('31 de octubre de 2027');
    expect(share.timeLine).toBe('2:00 p. m.');
    expect(share.priceLine).toBe('');
  });

  it('sin hora no se inventa; fin de semana en rango se lee como rango', () => {
    const share = buildSportsSharePoster(
      { ...GP_MEXICO, date: '2027-10-29', end_date: '2027-10-31', time: null },
      sportsPosterForEvent(GP_MEXICO),
      { cityName: 'Ciudad de México', timeText: '', priceText: 'Precio no publicado' },
    );
    expect(share.timeLine).toBe('');
    expect(share.priceLine).toBe('');
    expect(share.dateLine).toContain('29');
    expect(share.dateLine).toContain('31');
  });

  it('la vista previa de compartir pinta logo, GP y circuito, sin VS', () => {
    const share = buildSportsSharePoster(GP_MEXICO, sportsPosterForEvent(GP_MEXICO), {
      cityName: 'Ciudad de México',
      timeText: '2:00 p. m.',
    });
    const html = renderToStaticMarkup(<SportsSharePoster share={share} />);
    expect(html).toContain('data-sports-single-logo');
    expect(html).toContain('formula-1');
    expect(html).toContain('Gran Premio de México 2027');
    expect(html).toContain('Autódromo Hermanos Rodríguez');
    expect(html).not.toContain('data-sports-vs');
  });

  it('el fondo lleva solo los rayos sutiles, sin franjas diagonales, en todas las superficies', () => {
    // Corrección de Jonathan (13 dic 2026, captura serie LMB): el
    // fondo tenía 2 patrones; quedan solo los rayos (opción A).
    for (const rel of [
      '../components/events/SportsEventPoster.jsx',
      '../components/events/SportsSharePoster.jsx',
      '../lib/eventShareCard.js',
    ]) {
      const src = read(rel);
      expect(src, rel).not.toContain('repeating-linear-gradient(115deg');
      expect(src, rel).not.toContain("strokeStyle = 'rgba(255,255,255,.05)'");
    }
    expect(read('../components/events/SportsEventPoster.jsx')).toContain('SportsSunburst');
    expect(read('../components/events/SportsSharePoster.jsx')).toContain('SportsSunburst');
    expect(read('../lib/eventShareCard.js')).toContain('drawSportsSunburst');
  });

  it('el canvas dibuja la misma variante y carga el logo único', () => {
    const lib = read('../lib/eventShareCard.js');
    expect(lib).toContain("poster.kind === 'single-logo'");
    expect(lib).toContain("share.kind === 'single-logo'");
    expect(lib).toContain('data?.sports?.single?.crestUrl');
  });
});
