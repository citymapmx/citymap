// Letras del hero con sombra fuerte (11 dic 2026, Jonathan con captura
// de Tepic en claro: las letras no se notaban sobre la foto; eligió la
// opción A «Sombra fuerte» del panel): saludo blanco con sombra oscura
// fuerte, subtítulo blanco seminegrita con sombra, en claro y oscuro.
// El clima sigue legible con el color del tema sobre la zona disuelta.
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
const SUB_PILDORA = 'backdrop-filter:blur(6px)';

describe('hero: letras con sombra fuerte (opción A)', () => {
  it('en claro: saludo y subtítulo blancos con sombra fuerte, sin subtítulo oscuro', () => {
    const html = render({ dark: false });
    expect(html).toContain(SALUDO_SOMBRA);
    expect(html).toContain(SUB_PILDORA);
    // Subtítulo blanco seminegrita (antes #333333 y se perdía).
    expect(html).toMatch(/background:rgba\(0,0,0,0\.55\).*color:#fff/);
    expect(html).not.toContain('color:#333333');
    // Foto, disolución y buscador intactos.
    expect(html).toContain('mask-image:linear-gradient(180deg, #000 0%, #000 calc(100% - 84px), transparent 100%)');
    expect(html).toContain('height:210px');
    expect(html).toContain('margin:10px 20px 8px');
    expect(html).toContain('text-align:center');
  });

  it('en oscuro: misma sombra fuerte y subtítulo blanco', () => {
    const html = render({ dark: true, T: getT(true) });
    expect(html).toContain(SALUDO_SOMBRA);
    expect(html).toContain(SUB_PILDORA);
    expect(html).toMatch(/background:rgba\(0,0,0,0\.55\).*color:#fff/);
    expect(html).not.toContain('color:rgba(255,255,255,0.9)');
  });

  it('el clima va junto al buscador: color del tema, blanco sobre foto', () => {
    const hero = read('../components/home/HomeHero.jsx');
    const widget = read('../components/home/WeatherWidget.jsx');
    expect(hero).toContain('onCityClock={onCityClock} besideSearch overPhoto={!dissolvingPhoto && hasBg}');
    expect(hero).not.toContain('minHeight: dissolvingPhoto ? 34 : undefined');
    // Sobre el fondo de la página manda el tema; sobre la foto sin
    // disolver, blanco con sombra como el saludo.
    expect(widget).toContain('color: onPhoto || dark ? "#fff" : T.text');
    expect(widget).toContain('textShadow: onPhoto ? "0 1px 10px rgba(0,0,0,0.45)" : "none"');
  });

  it('sin foto no truena ni lleva la sombra fuerte: hero como estaba', () => {
    const html = render({ dark: false, cityImg: null });
    expect(html).not.toContain('min-height:228px');
    expect(html).not.toContain(SALUDO_SOMBRA);
    expect(html).toContain(SUB_PILDORA);
    expect(html).not.toContain('color:#6B7280');
  });

  it('en búsqueda el bloque de textos no se pinta (como antes)', () => {
    const html = render({ dark: false, search: 'tacos' });
    expect(html).toContain('margin-top:26px');
    expect(html).not.toContain(SALUDO_SOMBRA);
  });
});
