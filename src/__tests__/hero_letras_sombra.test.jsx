// Letras del hero con sombra fuerte (11 dic 2026, Jonathan con captura
// de Tepic en claro: las letras no se notaban sobre la foto; eligió la
// opción A «Sombra fuerte» del panel): saludo blanco con sombra oscura
// fuerte en claro y oscuro. Sin frases desde el 16 dic 2026; el clima
// va en píldora compacta bajo el título, un poco arriba.
// Foto, disolución, buscador y categorías intactos; sin foto no aplica.
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import HomeHero from '../components/home/HomeHero.jsx';
import { getT } from '../lib/constants.js';

vi.mock('../lib/supabase.js', () => ({ sb: { get: vi.fn() } }));

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const cities = [{ slug: 'tepic', name: 'Tepic', state: 'Nayarit' }];
const baseProps = {
  activeCity: 'tepic',
  city: 'Tepic, Nayarit',
  cities,
  T: getT(false),
  t: (key, fallback) => fallback || key,
  search: '',
  setSearch: () => {},
  cats: [],
  activeCat: 'explorar',
  dbReady: true,
  cityImg: 'https://example.com/tepic.jpg',
};

function render(props = {}) {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={['/tepic']}>
      <HomeHero {...baseProps} {...props} />
    </MemoryRouter>,
  );
}

const SALUDO_SOMBRA = 'text-shadow:0 2px 14px rgba(0,0,0,0.75), 0 1px 3px rgba(0,0,0,0.8)';
const CLIMA_HUECO = 'height:36px;margin-top:6px';

describe('hero: letras con sombra fuerte (opción A)', () => {
  it('en claro: saludo blanco con sombra fuerte y hueco del clima bajo el título', () => {
    const html = render({ dark: false });
    expect(html).toContain(SALUDO_SOMBRA);
    expect(html).toContain(CLIMA_HUECO);
    expect(html).not.toContain('background:rgba(0,0,0,0.55)');
    // Foto, disolución y buscador intactos.
    expect(html).toContain('mask-image:linear-gradient(180deg, #000 0%, #000 calc(100% - 84px), transparent 100%)');
    expect(html).toContain('height:210px');
    expect(html).toContain('margin:10px 20px 8px');
    expect(html).toContain('text-align:center');
  });

  it('en oscuro: misma sombra fuerte y hueco del clima', () => {
    const html = render({ dark: true, T: getT(true) });
    expect(html).toContain(SALUDO_SOMBRA);
    expect(html).toContain(CLIMA_HUECO);
  });

  it('el clima va en píldora bajo el título: oscura también en claro', () => {
    const hero = read('../components/home/HomeHero.jsx');
    const widget = read('../components/home/WeatherWidget.jsx');
    expect(hero).toContain('onCityClock={onCityClock} pill />');
    expect(hero.indexOf('<WeatherWidget')).toBeLessThan(hero.indexOf('DebouncedSearchBar initialValue'));
    expect(widget).toContain('if (pill) {');
    expect(widget).toContain('borderRadius: 999');
    expect(widget).toContain('height: 30');
    // Oscura siempre, también en modo claro (16 dic 2026).
    expect(widget).toContain('background: "rgba(24,24,27,0.72)"');
    expect(widget).toContain('color: "#FAFAFA"');
  });

  it('sin foto no truena ni lleva la sombra fuerte: hero como estaba', () => {
    const html = render({ dark: false, cityImg: null });
    expect(html).not.toContain('min-height:228px');
    expect(html).not.toContain(SALUDO_SOMBRA);
    expect(html).toContain(CLIMA_HUECO);
    expect(html).not.toContain('color:#6B7280');
  });

  it('en búsqueda el bloque de textos no se pinta (como antes)', () => {
    const html = render({ dark: false, search: 'tacos' });
    expect(html).toContain('margin-top:26px');
    expect(html).not.toContain(SALUDO_SOMBRA);
  });
});
