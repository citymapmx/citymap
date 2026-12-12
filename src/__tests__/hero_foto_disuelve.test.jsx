// Foto de ciudad que se disuelve (11 dic 2026, preview aprobada por
// Jonathan): empieza completa debajo de la barra sólida, sin velo que
// la lave, y solo los últimos 110 px se funden con el fondo real.
// Sin foto o en búsqueda, el hero conserva la geometría anterior.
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
  it('medidas de la preview aprobada: foto 280 px, disolución 110 px', () => {
    expect(HERO_PHOTO_HEIGHT).toBe(280);
    expect(HERO_PHOTO_DISSOLVE_HEIGHT).toBe(110);
  });

  it('en claro la foto empieza bajo la barra, sin velo lavado y se disuelve al fondo', () => {
    const html = render({ dark: false });
    expect(html).toContain('top:calc(env(safe-area-inset-top, 0px) + 50px)');
    expect(html).toContain('height:280px');
    expect(html).toContain('mask-image:linear-gradient(180deg, #000 0%, #000 calc(100% - 110px), transparent 100%)');
    expect(html).toContain('-webkit-mask-image:linear-gradient(180deg, #000 0%, #000 calc(100% - 110px), transparent 100%)');
    // El velo parejo anterior ya no lava la foto en este diseño.
    expect(html).not.toContain('rgba(0,0,0,0.48) 0%');
    // Saludo centrado (11 dic 2026, Jonathan) con sombra fuerte y
    // subtítulo blanco con sombra (opción A); buscador debajo.
    expect(html).toContain('text-align:center');
    expect(html).not.toMatch(/padding-right:(20|10)px;text-align:left/);
    expect(html).toContain('text-shadow:0 2px 14px rgba(0,0,0,0.75), 0 1px 3px rgba(0,0,0,0.8)');
    expect(html).toMatch(/background:rgba\(0,0,0,0\.55\).*color:#fff/);
    expect(html).toContain('backdrop-filter:blur(6px)');
    expect(html).toContain('margin:10px 20px 8px');
  });

  it('en oscuro usa la misma disolución por máscara y textos claros legibles', () => {
    const html = render({ dark: true, T: getT(true) });
    expect(html).toContain('mask-image:linear-gradient(180deg, #000 0%, #000 calc(100% - 110px), transparent 100%)');
    expect(html).not.toContain('rgba(0,0,0,0.40) 0%');
    expect(html).toMatch(/background:rgba\(0,0,0,0\.55\).*color:#fff/);
    expect(html).toContain('backdrop-filter:blur(6px)');
  });

  it('el clima queda centrado sobre el fondo disuelto, con su espacio reservado', () => {
    const hero = read('../components/home/HomeHero.jsx');
    const widget = read('../components/home/WeatherWidget.jsx');
    expect(hero).toContain('minHeight: dissolvingPhoto ? 34 : undefined');
    expect(hero).toContain('align="center"');
    expect(hero).toContain('overPhoto={dissolvingPhoto ? false : undefined}');
    expect(widget).toContain('const overPhoto = overPhotoProp ?? (Boolean(hasBg) || Boolean(dark));');
    expect(widget).toContain('textAlign: align');
  });

  it('sin foto no truena ni reserva la foto: geometría anterior', () => {
    const html = render({ dark: false, cityImg: null });
    expect(html).toContain('min-height:228px');
    expect(html).not.toContain('mask-image:linear-gradient(180deg, #000 0%, #000 calc(100% - 110px)');
    expect(html).not.toContain('guadalajara.jpg');
  });

  it('en búsqueda queda como estaba: máscara larga, velo y margen compensado', () => {
    const html = render({ dark: false, search: 'tacos' });
    expect(html).toContain('mask-image:linear-gradient(180deg, #000 0%, #000 50%, transparent 100%)');
    expect(html).toContain('rgba(0,0,0,0.48) 0%');
    expect(html).toContain('margin-top:26px');
  });
});
