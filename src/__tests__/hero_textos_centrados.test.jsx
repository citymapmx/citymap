// Textos del hero centrados (11 dic 2026, Jonathan con captura de
// Guadalajara de noche sobre la foto que se disuelve: «Quiero que
// esos textos estén centrados»): el saludo va al centro en claro y
// oscuro, sin tocar foto ni disolución. Sin frases desde el 16 dic
// 2026; el clima va en píldora centrada bajo el título, un poco arriba.
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import HomeHero from '../components/home/HomeHero.jsx';
import { getT } from '../lib/constants.js';

vi.mock('../lib/supabase.js', () => ({ sb: { get: vi.fn() } }));

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const cities = [{ slug: 'guadalajara', name: 'Guadalajara', state: 'Jalisco' }];
const baseProps = {
  activeCity: 'guadalajara',
  city: 'Guadalajara, Jalisco',
  cities,
  T: getT(false),
  t: (key, fallback) => fallback || key,
  search: '',
  setSearch: () => {},
  cats: [],
  activeCat: 'explorar',
  dbReady: true,
  cityImg: 'https://example.com/guadalajara.jpg',
};

function render(props = {}) {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={['/guadalajara']}>
      <HomeHero {...baseProps} {...props} />
    </MemoryRouter>,
  );
}

describe('hero: saludo centrado y clima en píldora bajo el título', () => {
  it('con foto en claro: bloque de textos centrado, sin rastro de izquierda', () => {
    const html = render({ dark: false });
    expect(html).toContain('text-align:center');
    expect(html).not.toMatch(/padding-right:(20|10)px;text-align:left/);
    // Foto y disolución intactas.
    expect(html).toContain('mask-image:linear-gradient(180deg, #000 0%, #000 calc(100% - 84px), transparent 100%)');
    expect(html).toContain('height:210px');
  });

  it('con foto en oscuro: también centrado, textos claros legibles', () => {
    const html = render({ dark: true, T: getT(true) });
    expect(html).toContain('text-align:center');
    expect(html).not.toMatch(/padding-right:(20|10)px;text-align:left/);
    // Hueco reservado de la píldora del clima, pegada al título.
    expect(html).toContain('height:36px;margin-top:6px');
  });

  it('el clima va en píldora centrada bajo el título, antes del buscador', () => {
    const hero = read('../components/home/HomeHero.jsx');
    expect(hero).toContain('onCityClock={onCityClock} pill />');
    expect(hero.indexOf('<WeatherWidget')).toBeLessThan(hero.indexOf('DebouncedSearchBar initialValue'));
    expect(hero).not.toContain('"left"');
    expect(hero).not.toContain('minHeight: dissolvingPhoto ? 34 : undefined');
  });

  it('sin foto no truena y los textos siguen centrados', () => {
    const html = render({ dark: false, cityImg: null });
    expect(html).not.toContain('min-height:228px');
    expect(html).toContain('text-align:center');
    expect(html).not.toMatch(/padding-right:(20|10)px;text-align:left/);
  });

  it('en búsqueda el bloque de textos no se pinta (como antes)', () => {
    const html = render({ dark: false, search: 'tacos' });
    expect(html).toContain('margin-top:26px');
    expect(html).not.toMatch(/padding-right:(20|10)px;text-align:left/);
  });
});
