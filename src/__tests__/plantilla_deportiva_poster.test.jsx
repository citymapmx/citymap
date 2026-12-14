import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  SPORTS_TEAMS,
  isSportsCategory,
  parseSportsMatch,
  sportsPosterForEvent,
} from '../lib/sportsEvent.js';
import SportsEventPoster from '../components/events/SportsEventPoster.jsx';
import { buildEventShareCardData } from '../lib/eventShareCard.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('plantilla deportiva póster centrado B', () => {
  it('reconoce los 123 equipos con escudo propio verificado (93 agregados el 13 dic: Liga MX, G League, MLS, LMB, NBA, LFA)', () => {
    expect(SPORTS_TEAMS).toHaveLength(123);
    for (const team of SPORTS_TEAMS) {
      expect(team.crestUrl).toBe(
        `https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/escudos/${team.crestFile || team.slug}.webp`,
      );
    }
    const clasico = parseSportsMatch('Chivas vs Atlas — Clausura 2027');
    expect(clasico.home.slug).toBe('chivas');
    expect(clasico.away.slug).toBe('atlas');
    expect(clasico.league).toBe('Clausura 2027');
    const serie = parseSportsMatch('Charros de Jalisco vs Venados de Mazatlán — LMP 2026-27');
    expect(serie.home.verified).toBe(true);
    expect(serie.away.verified).toBe(true);
    expect(parseSportsMatch('Tigres de Álica vs Montañeses FC — Liga Premier').away.slug).toBe('montaneses-fc');
    expect(parseSportsMatch('Astros de Jalisco vs Guaiqueríes de Margarita — BCL Americas').away.slug).toBe('guaiqueries-de-margarita');
  });

  it('equipo sin escudo verificado queda con iniciales, sin logo inventado', () => {
    const match = parseSportsMatch('Equipo Inventado vs Otro Club — Liga Local');
    expect(match.home.crestUrl).toBeNull();
    expect(match.home.initials).toBe('EI');
    const html = renderToStaticMarkup(<SportsEventPoster poster={{ ...match, generic: false }} />);
    expect(html).toContain('EI');
    expect(html).toContain('VS');
    expect(html).not.toContain('<img');
  });

  it('solo entra en Deportes sin foto: la foto elegida en el picker manda', () => {
    const base = { title: 'Chivas vs Atlas — Clausura 2027', event_category: 'Deportes', img_url: null };
    expect(sportsPosterForEvent(base)?.home.slug).toBe('chivas');
    expect(sportsPosterForEvent({ ...base, img_url: 'https://example.com/foto.webp' })).toBeNull();
    expect(sportsPosterForEvent({ ...base, event_category: 'Concierto' })).toBeNull();
    expect(sportsPosterForEvent({ title: 'Maratón de Kioto 2027', event_category: 'Deportes' })?.generic).toBe(true);
    expect(isSportsCategory('Deportes')).toBe(true);
    expect(isSportsCategory('Deporte')).toBe(true);
  });

  it('pinta escudos grandes centrados, liga y nombres en dos líneas sin inventar hora ni precio', () => {
    const poster = sportsPosterForEvent({
      title: 'Chivas vs Atlas — Clausura 2027',
      event_category: 'Deportes',
      time: null,
      price: '',
    });
    const html = renderToStaticMarkup(<SportsEventPoster poster={poster} variant="detail" />);
    expect(html).toContain('escudos/chivas.webp');
    expect(html).toContain('escudos/atlas.webp');
    expect(html).toContain('Clausura 2027');
    expect(html).toContain('28cqw');
    expect(html).not.toContain('Hora');
    expect(html).not.toContain('$');
  });

  it('compartir lleva el póster solo cuando no hay foto', () => {
    const event = {
      title: 'Charros de Jalisco vs Venados de Mazatlán — LMP 2026-27',
      event_category: 'Deportes',
      date: '2026-12-21',
      end_date: '2026-12-23',
      time: '19:30',
      price: '60',
      price_type: 'paid',
      venue_name: 'Estadio Panamericano',
      slug: 'zapopan-charros-vs-venados',
      city_slug: 'zapopan',
    };
    const data = buildEventShareCardData(event, { cityName: 'Zapopan' });
    expect(data.photoUrl).toBeNull();
    expect(data.sports.home.slug).toBe('charros-de-jalisco');
    expect(data.infoLines.join(' ')).toContain('7:30 p. m.');
    expect(data.priceText).toContain('$60');
    const withPhoto = buildEventShareCardData(
      { ...event, img_url: 'https://example.com/elegida.webp' },
      { cityName: 'Zapopan' },
    );
    expect(withPhoto.photoUrl).toContain('elegida.webp');
    // El póster viaja como respaldo si la foto falla, pero la plantilla
    // solo lo pinta sin foto (ver EventShareCardTemplate).
    expect(read('../components/EventShareCardTemplate.jsx')).toContain('data?.sports');
    expect(read('../lib/eventShareCard.js')).toContain('drawSportsPoster');
  });

  it('interruptor Evento deportivo en crear y editar guarda categoría Deportes', () => {
    for (const path of ['../components/modals/CreateEventModal.jsx', '../components/admin/AdminEventsTab.jsx']) {
      const src = read(path);
      expect(src).toContain('Evento deportivo');
      expect(src).toContain('role="switch"');
      expect(src).toContain('isSportsCategory');
      expect(src).toContain('"Deportes"');
    }
    expect(read('../lib/constants.js')).toContain('"Deportes"');
  });

  it('listado, inicio y ficha usan el póster sin romper el fallback normal', () => {
    expect(read('../views/EventsView.jsx')).toContain('<SportsEventPoster poster={sportsPoster} />');
    expect(read('../components/home/EventPeekCarousel.jsx')).toContain('SportsEventPoster');
    expect(read('../components/modals/EventDetailModal.jsx')).toContain('variant="detail"');
    expect(read('../views/EventsView.jsx')).toContain('EventPosterFallback');
  });
});
