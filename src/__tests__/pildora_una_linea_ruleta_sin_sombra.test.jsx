// Frases del inicio quitadas todas (16 dic 2026, Jonathan:
// «Mejor quita las frases» / «Todas»): ya no hay píldora ni
// subtítulo en el héroe, ni frases guardadas en ES/inglés. El
// saludo («¡Linda noche! Zapopan») y el clima junto al buscador
// se quedan.
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import HomeHero from '../components/home/HomeHero.jsx';
import { getHeroGreeting } from '../lib/heroGreeting.js';
import { TRANSLATIONS } from '../lib/i18n.js';
import { EN_TRANSLATIONS } from '../lib/i18n-en.js';
import { getT } from '../lib/constants.js';

vi.mock('../lib/supabase.js', () => ({ sb: { get: vi.fn() } }));

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const hero = read('../components/home/HomeHero.jsx');
const tEs = (key, fallback) => TRANSLATIONS.es[key] || fallback || key;

describe('sin frases en el inicio', () => {
  it('el héroe no pinta píldora ni subtítulo', () => {
    expect(hero).not.toContain('contextMessage');
    expect(hero).not.toContain('getHeroSubtitle');
    expect(hero).not.toContain('hero-subtitle-phrase');
    expect(hero).not.toContain('heroSubtitle');
    expect(hero).toContain('getHeroGreeting');
  });

  it('no quedan frases guardadas en español ni en inglés', () => {
    for (const key of Object.keys(TRANSLATIONS.es)) expect(key).not.toMatch(/^home_hero_/);
    for (const key of Object.keys(EN_TRANSLATIONS)) expect(key).not.toMatch(/^home_hero_/);
    const lib = read('../lib/heroSubtitle.js');
    expect(lib).not.toContain('Luces de los Arcos');
    expect(lib).not.toContain('SUBTITLE_POOLS');
  });

  it('se pinta solo el saludo con la ciudad, en claro y oscuro, con y sin foto', () => {
    const cities = [{ slug: 'zapopan', name: 'Zapopan', state: 'Jalisco' }];
    for (const dark of [false, true]) {
      for (const cityImg of ['https://example.com/zapopan.jpg', null]) {
        const html = renderToStaticMarkup(
          <MemoryRouter initialEntries={['/zapopan']}>
            <HomeHero dark={dark} T={getT(dark)} t={(k, f) => f || k} search="" setSearch={() => {}}
              cats={[]} activeCat="explorar" dbReady activeCity="zapopan" city="Zapopan, Jalisco"
              cities={cities} cityImg={cityImg} onSurprise={() => {}} />
          </MemoryRouter>,
        );
        expect(html).toContain('Zapopan');
        expect(html).not.toContain('hero-subtitle-phrase');
        expect(html).not.toContain('Luces de los Arcos');
        expect(html).not.toContain('background:rgba(0,0,0,0.55)');
      }
    }
  });

  it('el saludo sigue según la hora local de la ciudad', () => {
    const instant = new Date('2026-12-16T05:30:00Z');
    expect(getHeroGreeting(tEs, instant, { timezone: 'Europe/Madrid' })).toBe('¡Buen miércoles!');
    expect(getHeroGreeting(tEs, instant, { timezone: 'America/Mexico_City' })).toBe('¡Linda noche!');
  });
});
