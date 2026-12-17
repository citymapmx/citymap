import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { parseSportsMatch, sportsPosterForEvent } from '../lib/sportsEvent.js';
import SportsEventPoster from '../components/events/SportsEventPoster.jsx';

// Jonathan, 17 dic 2026: en «Rayadas vs América — Final de ida, Liga MX
// Femenil Apertura 2026» Rayadas salía con una «R» en círculo en vez de
// su escudo oficial. Regla vigente: deportes solo con logotipo oficial
// de ambos equipos, nunca letras sustitutas. Rayadas no estaba en el
// registro; su escudo propio (brochazos albiazules, 4 estrellas) se
// subió a media/cityguide/escudos/rayadas.webp verificado sobre oscuro.
// Auditoría de femeniles en base: solo 2 eventos; el otro, «América
// Femenil vs Pumas Femenil», también caía a letras porque los alias no
// incluían la forma femenil (comparten escudo del club).
describe('escudo Rayadas y femeniles (17 dic 2026)', () => {
  it('Rayadas vs América resuelve escudo oficial en ambos lados', () => {
    const match = parseSportsMatch(
      'Rayadas vs América — Final de ida, Liga MX Femenil Apertura 2026',
    );
    expect(match.home.slug).toBe('rayadas');
    expect(match.home.crestUrl).toContain('/escudos/rayadas.webp');
    expect(match.home.verified).toBe(true);
    expect(match.away.slug).toBe('america');
    expect(match.away.crestUrl).toContain('/escudos/america.webp');
    expect(match.away.verified).toBe(true);
  });

  it('América Femenil vs Pumas Femenil resuelve escudo, sin letras', () => {
    const match = parseSportsMatch(
      'América Femenil vs Pumas Femenil — Liga MX Femenil Apertura 2026',
    );
    expect(match.home.slug).toBe('america');
    expect(match.away.slug).toBe('pumas');
    expect(match.home.verified).toBe(true);
    expect(match.away.verified).toBe(true);
  });

  it('el póster pinta el escudo de Rayadas, no la inicial «R»', () => {
    const poster = sportsPosterForEvent({
      title: 'Rayadas vs América — Final de ida, Liga MX Femenil Apertura 2026',
      event_category: 'Deportes',
    });
    const html = renderToStaticMarkup(<SportsEventPoster poster={poster} />);
    expect(html).toContain('escudos/rayadas.webp');
    expect(html).toContain('escudos/america.webp');
  });
});
