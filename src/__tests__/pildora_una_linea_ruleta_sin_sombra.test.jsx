// Píldora del inicio en una sola línea + ruleta sin sombra
// (14 dic 2026, Jonathan): la píldora va en una sola línea; el clima
// salió de ella a la derecha del buscador y las frases se alargaron
// («¿Torta ahogada con birote salado?»). La mini ruleta junto al
// buscador pierde su sombra.
// - Todas las frases (franja y clima, ES e inglés) miden máximo 34
//   caracteres y las de ciudad pasan de los 24 de antes, para caber
//   en una línea sin el «· ☀️ 24°» dentro.
// - La píldora es nowrap con ellipsis de seguridad: nunca se parte
//   en dos líneas ni se sale de pantalla.
// - La mini ruleta ya no lleva sombra (ni filter alguno); el botón
//   «Sorpréndeme» y la ruleta del modal quedan intactos.
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import HomeHero from '../components/home/HomeHero.jsx';
import MiniRouletteWheel from '../components/home/MiniRouletteWheel.jsx';
import { CITY_SUBTITLE_POOLS, HERO_SUBTITLE_POOLS, WEATHER_SUBTITLE_POOLS } from '../lib/heroSubtitle.js';
import { TRANSLATIONS } from '../lib/i18n.js';
import { EN_TRANSLATIONS } from '../lib/i18n-en.js';
import { getT } from '../lib/constants.js';

vi.mock('../lib/supabase.js', () => ({ sb: { get: vi.fn() } }));

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const hero = read('../components/home/HomeHero.jsx');
const wheel = read('../components/home/MiniRouletteWheel.jsx');

const todas = [
  ...Object.values(HERO_SUBTITLE_POOLS).flatMap((p) => [...p.weekend, ...p.weekday]),
  ...Object.values(WEATHER_SUBTITLE_POOLS).flat(),
  // Frases por ciudad (14 dic 2026): mismo límite de una línea.
  ...Object.values(CITY_SUBTITLE_POOLS).flatMap((p) => Object.values(p).flat()),
];

describe('frases largas: caben en una línea sin el clima dentro', () => {
  it('las 85 genéricas y las de ciudad miden máximo 34 caracteres en ES e inglés', () => {
    expect(todas.length).toBeGreaterThan(85);
    for (const { key, es } of todas) {
      expect(es.length, `${key} ES: ${es}`).toBeLessThanOrEqual(34);
      expect(TRANSLATIONS.es[key], key).toBe(es);
      const en = EN_TRANSLATIONS[key];
      expect(en, key).toBeTruthy();
      expect(en.length, `${key} EN: ${en}`).toBeLessThanOrEqual(34);
    }
  });

  it('las frases de ciudad aprovechan el espacio: todas pasan de 24', () => {
    const deCiudad = Object.values(CITY_SUBTITLE_POOLS).flatMap((p) => Object.values(p).flat());
    expect(deCiudad.length).toBe(9 * 21);
    for (const { key, es } of deCiudad) {
      expect(es.length, `${key} ES: ${es}`).toBeGreaterThan(24);
    }
  });

  it('el ejemplo de Jonathan es la frase del mediodía entre semana', () => {
    const mediodia = HERO_SUBTITLE_POOLS.mediodia.weekday.map((e) => e.es);
    expect(mediodia).toContain('Hora de comer bien');
  });
});

describe('píldora en una sola línea', () => {
  it('nowrap con ellipsis de seguridad, sin salirse de pantalla', () => {
    expect(hero).toContain('whiteSpace: "nowrap"');
    expect(hero).toContain('overflow: "hidden"');
    expect(hero).toContain('textOverflow: "ellipsis"');
    expect(hero).toContain('maxWidth: "100%"');
    // El clima va fuera de la píldora, a la derecha del buscador.
    expect(hero).toContain('onCityClock={onCityClock} besideSearch');
    expect(hero.indexOf('DebouncedSearchBar initialValue')).toBeLessThan(hero.indexOf('<WeatherWidget'));
    expect(hero.indexOf('<WeatherWidget')).toBeLessThan(hero.indexOf('<MiniRouletteWheel />'));
  });

  it('se pinta en una línea en claro y oscuro, con y sin foto', () => {
    const cities = [{ slug: 'guadalajara', name: 'Guadalajara', state: 'Jalisco' }];
    for (const dark of [false, true]) {
      for (const cityImg of ['https://example.com/guadalajara.jpg', null]) {
        const html = renderToStaticMarkup(
          <MemoryRouter initialEntries={['/guadalajara']}>
            <HomeHero
              dark={dark}
              T={getT(dark)}
              t={(key, fallback) => fallback || key}
              search=""
              setSearch={() => {}}
              cats={[]}
              activeCat="explorar"
              dbReady
              activeCity="guadalajara"
              city="Guadalajara, Jalisco"
              cities={cities}
              cityImg={cityImg}
              onSurprise={() => {}}
            />
          </MemoryRouter>,
        );
        expect(html).toContain('white-space:nowrap');
        expect(html).toContain('text-overflow:ellipsis');
        expect(html).toContain('background:rgba(0,0,0,0.55)');
      }
    }
  });
});

describe('mini ruleta del buscador sin sombra', () => {
  it('sin sombra ni filter en la rueda; el botón queda igual', () => {
    expect(wheel).not.toContain('drop-shadow');
    expect(wheel).not.toContain('filter');
    expect(wheel).not.toContain('boxShadow');
    const html = renderToStaticMarkup(<MiniRouletteWheel />);
    expect(html).not.toContain('drop-shadow');
    expect(html).toContain('mini-roulette-wheel');
    // Botón «Sorpréndeme» intacto: 40×40 junto al buscador.
    expect(hero).toContain('width: 40, height: 40');
    expect(hero).toContain('<MiniRouletteWheel />');
  });
});
