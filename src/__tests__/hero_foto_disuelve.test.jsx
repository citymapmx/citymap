// Foto de ciudad que se disuelve (11 dic 2026, preview aprobada por
// Jonathan): empieza completa debajo de la barra superior, sin velo
// que la lave, y solo el tramo final se funde con el fondo real.
// Compacta desde el 14 dic 2026 (210 px, disolución 84 px). Sin
// frases desde el 16 dic 2026; el clima va en píldora bajo el título.
// Sin foto no se reserva el alto de la foto.
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import HomeHero, {
  HERO_PHOTO_HEIGHT,
  HERO_PHOTO_DISSOLVE_HEIGHT,
} from '../components/home/HomeHero.jsx';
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

describe('hero con foto que se disuelve abajo', () => {
  it('medidas compactas (14 dic 2026): foto 210 px, disolución 84 px', () => {
    expect(HERO_PHOTO_HEIGHT).toBe(210);
    expect(HERO_PHOTO_DISSOLVE_HEIGHT).toBe(84);
  });

  it('en claro la foto empieza bajo la barra, sin velo lavado y se disuelve al fondo', () => {
    const html = render({ dark: false });
    expect(html).toContain('top:calc(env(safe-area-inset-top, 0px) + 50px)');
    expect(html).toContain('height:210px');
    expect(html).toContain('mask-image:linear-gradient(180deg, #000 0%, #000 calc(100% - 84px), transparent 100%)');
    expect(html).toContain('-webkit-mask-image:linear-gradient(180deg, #000 0%, #000 calc(100% - 84px), transparent 100%)');
    // El velo parejo anterior ya no lava la foto en este diseño.
    expect(html).not.toContain('rgba(0,0,0,0.48) 0%');
    // Saludo centrado (11 dic 2026, Jonathan) con sombra fuerte;
    // hueco de la píldora del clima bajo el título y buscador debajo.
    expect(html).toContain('text-align:center');
    expect(html).not.toMatch(/padding-right:(20|10)px;text-align:left/);
    expect(html).toContain('text-shadow:0 2px 14px rgba(0,0,0,0.75), 0 1px 3px rgba(0,0,0,0.8)');
    expect(html).toContain('height:36px;margin-top:6px');
    expect(html).not.toContain('background:rgba(0,0,0,0.55)');
    expect(html).toContain('margin:10px 20px 8px');
  });

  it('en oscuro usa la misma disolución por máscara y textos claros legibles', () => {
    const html = render({ dark: true, T: getT(true) });
    expect(html).toContain('mask-image:linear-gradient(180deg, #000 0%, #000 calc(100% - 84px), transparent 100%)');
    expect(html).not.toContain('rgba(0,0,0,0.40) 0%');
    expect(html).toContain('height:36px;margin-top:6px');
  });

  it('el clima va en píldora bajo el título, antes del buscador', () => {
    const hero = read('../components/home/HomeHero.jsx');
    const widget = read('../components/home/WeatherWidget.jsx');
    expect(hero).toContain('onCityClock={onCityClock} pill />');
    expect(hero.indexOf('<WeatherWidget')).toBeLessThan(hero.indexOf('DebouncedSearchBar initialValue'));
    expect(hero).not.toContain('minHeight: dissolvingPhoto ? 34 : undefined');
    expect(widget).toContain('whiteSpace: "nowrap"');
    expect(widget).toContain('data-testid="weather-widget"');
  });

  it('sin foto no truena ni reserva alto de foto: sin hueco grande', () => {
    const html = render({ dark: false, cityImg: null });
    expect(html).not.toContain('min-height:228px');
    expect(html).not.toContain('height:210px');
    expect(html).not.toContain('mask-image:linear-gradient(180deg, #000 0%, #000 calc(100% - 84px)');
    expect(html).not.toContain('guadalajara.jpg');
  });

  it('en búsqueda queda como estaba: máscara larga, velo y margen compensado', () => {
    const html = render({ dark: false, search: 'tacos' });
    expect(html).toContain('mask-image:linear-gradient(180deg, #000 0%, #000 50%, transparent 100%)');
    expect(html).toContain('rgba(0,0,0,0.48) 0%');
    expect(html).toContain('margin-top:26px');
  });
});
