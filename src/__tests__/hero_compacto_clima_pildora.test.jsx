// Hero compacto (14 dic 2026) y clima en píldora bajo el título
// (16 dic 2026, Jonathan: «Regresa el clima abajo del título pero
// dentro de una píldora» y «Un poco arriba»): pegada al saludo, con
// su alto reservado para que el buscador no se mueva al llegar.
// 1. La imagen del héroe inicia DEBAJO de la barra superior y el
//    héroe es más compacto: foto de 210 px (eran 280) que se
//    disuelve en los últimos 84 px. Sin foto (Tepic) no se reserva
//    ese alto: no queda hueco grande. Claro y oscuro igual.
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import HomeHero, {
  HERO_PHOTO_HEIGHT,
  HERO_PHOTO_DISSOLVE_HEIGHT,
} from '../components/home/HomeHero.jsx';
import { HOME_TOP_BAR_HEIGHT } from '../lib/homeTopBar.js';
import { getT } from '../lib/constants.js';

vi.mock('../lib/supabase.js', () => ({ sb: { get: vi.fn() } }));

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const hero = read('../components/home/HomeHero.jsx');
const widget = read('../components/home/WeatherWidget.jsx');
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

describe('hero compacto: la foto inicia debajo de la barra superior', () => {
  it('foto de 210 px con disolución de 84 px, arrancando tras la barra', () => {
    expect(HERO_PHOTO_HEIGHT).toBe(210);
    expect(HERO_PHOTO_DISSOLVE_HEIGHT).toBe(84);
    expect(HERO_PHOTO_HEIGHT).toBeLessThan(280);
    for (const dark of [false, true]) {
      const html = render({ dark, T: getT(dark) });
      // La foto empieza debajo de la barra de cristal, nunca detrás.
      expect(html).toContain(`top:calc(env(safe-area-inset-top, 0px) + ${HOME_TOP_BAR_HEIGHT}px)`);
      expect(html).toContain('height:210px');
      expect(html).toContain(`min-height:calc(env(safe-area-inset-top, 0px) + ${HOME_TOP_BAR_HEIGHT + HERO_PHOTO_HEIGHT}px)`);
      // Se disuelve solo al final, hacia el fondo real.
      expect(html).toContain('mask-image:linear-gradient(180deg, #000 0%, #000 calc(100% - 84px), transparent 100%)');
      // Textos centrados, saludo blanco con sombra, buscador debajo.
      expect(html).toContain('text-align:center');
      expect(html).toContain('text-shadow:0 2px 14px rgba(0,0,0,0.75), 0 1px 3px rgba(0,0,0,0.8)');
      expect(html).toContain('margin:10px 20px 8px');
    }
  });

  it('sin foto (Tepic) no se reserva el alto de la foto ni queda hueco', () => {
    for (const dark of [false, true]) {
      const html = render({ dark, T: getT(dark), cityImg: null });
      expect(html).not.toContain('height:210px');
      expect(html).not.toContain('min-height:228px');
      expect(html).not.toContain('guadalajara.jpg');
      // Saludo, hueco del clima y buscador siguen ahí, centrados.
      expect(html).toContain('text-align:center');
      expect(html).toContain('height:36px;margin-top:6px');
    }
    expect(hero).toContain('search ? 228 : undefined');
  });

  it('en búsqueda la geometría anterior se conserva', () => {
    const html = render({ dark: false, search: 'tacos' });
    expect(html).toContain('min-height:228px');
    expect(html).toContain('mask-image:linear-gradient(180deg, #000 0%, #000 50%, transparent 100%)');
    expect(html).toContain('margin-top:26px');
  });
});

describe('clima en píldora bajo el título, un poco arriba', () => {
  it('el widget se monta una sola vez, bajo el saludo y antes del buscador', () => {
    expect(hero.match(/<WeatherWidget/g)).toHaveLength(1);
    expect(hero).toContain('onCityClock={onCityClock} pill />');
    const widgetAt = hero.indexOf('<WeatherWidget');
    expect(hero.indexOf('<h1')).toBeLessThan(widgetAt);
    expect(widgetAt).toBeLessThan(hero.indexOf('DebouncedSearchBar initialValue'));
    // Hueco reservado pegado al título (un poco arriba) y centrado.
    expect(hero).toContain('height: 36, marginTop: 6');
    expect(hero).toContain('justifyContent: "center"');
    // Ya no va junto al buscador ni queda su hueco de 52 px.
    expect(hero).not.toContain('besideSearch');
    expect(hero).not.toContain('width: 52, flexShrink: 0');
  });

  it('el hueco se reserva en claro y oscuro y no hay píldora de frase', () => {
    for (const dark of [false, true]) {
      const html = render({ dark, T: getT(dark) });
      expect(html).toContain('height:36px;margin-top:6px');
      expect(html).not.toContain('background:rgba(0,0,0,0.55)');
    }
  });

  it('en píldora: emoji y grados sin separador, sin partirse, oscura también en claro', () => {
    expect(widget).toContain('if (pill) {');
    expect(widget).toContain('whiteSpace: "nowrap"');
    expect(widget).toContain('height: 30');
    expect(widget).toContain('borderRadius: 999');
    expect(widget).toContain('backdropFilter: "blur(6px)"');
    expect(widget).not.toContain('· {condition.icon}');
    expect(widget).toContain('data-testid="weather-widget"');
    expect(widget).toContain('aria-label={`${temp}, ${condition.label}`}');
    // Oscura siempre (16 dic 2026, Jonathan: «La píldora del clima en
    // modo claro también la quiero oscura»): grafito translúcido y
    // texto claro sin depender de `dark`; ya no hay píldora blanca.
    expect(widget).toContain('background: "rgba(24,24,27,0.72)"');
    expect(widget).toContain('border: "1px solid rgba(255,255,255,0.16)"');
    expect(widget).toContain('color: "#FAFAFA"');
    expect(widget).not.toContain('rgba(255,255,255,0.82)');
    expect(widget).not.toContain('dark ? "#FAFAFA" : "#18181B"');
    // Sin clima (sin coords o sin internet) no pinta nada: el hueco
    // reservado bajo el título queda vacío.
    expect(widget).toContain('if (!coords || !weather) return null;');
    expect(widget).toContain('if (temp === null) return null;');
  });
});
