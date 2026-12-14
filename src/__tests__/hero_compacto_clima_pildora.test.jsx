// Extras del 14 dic 2026 (Jonathan):
// 1. El clima va a la DERECHA del buscador, fuera de la píldora del
//    subtítulo (entró a la píldora ese día y salió el mismo día para
//    que la frase sea más larga), entre el buscador y la mini ruleta,
//    con su hueco de 52 px reservado. La píldora conserva su aspecto:
//    negra translúcida al 55%, blur ligero, texto blanco, una línea.
// 2. La imagen del héroe inicia DEBAJO de la barra superior y el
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
      // Saludo, píldora y buscador siguen ahí, centrados.
      expect(html).toContain('text-align:center');
      expect(html).toMatch(/background:rgba\(0,0,0,0\.55\).*color:#fff/);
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

describe('clima a la derecha del buscador, fuera de la píldora', () => {
  it('el widget se monta una sola vez, entre el buscador y la ruleta', () => {
    expect(hero.match(/<WeatherWidget/g)).toHaveLength(1);
    expect(hero).toContain('onCityClock={onCityClock} besideSearch overPhoto={!dissolvingPhoto && hasBg} />');
    const pillStart = hero.indexOf('background: "rgba(0,0,0,0.55)"');
    const pillEnd = hero.indexOf('</p>', pillStart);
    const widgetAt = hero.indexOf('<WeatherWidget');
    expect(pillStart).toBeGreaterThan(-1);
    // Fuera de la píldora: no está entre su fondo y su cierre.
    expect(widgetAt).toBeGreaterThan(pillEnd);
    // A la derecha del buscador y a la izquierda de la mini ruleta.
    expect(hero.indexOf('DebouncedSearchBar initialValue')).toBeLessThan(widgetAt);
    expect(widgetAt).toBeLessThan(hero.indexOf('<MiniRouletteWheel />'));
    // Hueco reservado desde el primer pintado y solo sin búsqueda.
    expect(hero).toContain("width: 52, flexShrink: 0");
    expect(hero).toContain('{!search && (');
    // Ya no hay línea de clima aparte ni su espacio reservado.
    expect(hero).not.toContain('minHeight: dissolvingPhoto ? 34 : undefined');
  });

  it('la píldora conserva su aspecto y la letra escala para una línea', () => {
    for (const dark of [false, true]) {
      const html = render({ dark, T: getT(dark) });
      expect(html).toContain('background:rgba(0,0,0,0.55)');
      expect(html).toContain('backdrop-filter:blur(6px)');
      expect(html).toContain('border-radius:999px');
      expect(html).toContain('font-size:clamp(13px, 3.6vw, 14.5px)');
      expect(html).toMatch(/background:rgba\(0,0,0,0\.55\).*color:#fff/);
    }
    expect(hero).toContain('maxWidth: "100%"');
    expect(hero).toContain('boxSizing: "border-box"');
  });

  it('junto al buscador: emoji y grados sin separador, sin partirse', () => {
    expect(widget).toContain('if (besideSearch) {');
    expect(widget).toContain('whiteSpace: "nowrap"');
    expect(widget).toContain('height: 40');
    // Sin el separador «·» de cuando iba en la píldora.
    expect(widget).not.toContain('· {condition.icon}');
    expect(widget).toContain('data-testid="weather-widget"');
    expect(widget).toContain('aria-label={`${temp}, ${condition.label}`}');
    // Color del tema sobre el fondo; blanco con sombra sobre foto.
    expect(widget).toContain('color: onPhoto || dark ? "#fff" : T.text');
    // Sin clima (sin coords o sin internet) no pinta nada: el hueco
    // reservado junto al buscador queda vacío.
    expect(widget).toContain('if (!coords || !weather) return null;');
    expect(widget).toContain('if (temp === null) return null;');
  });
});
