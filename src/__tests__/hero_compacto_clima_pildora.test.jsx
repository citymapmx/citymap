// Extras del 14 dic 2026 (Jonathan, misma PR que la fusión de
// Actividad):
// 1. El clima va DENTRO de la píldora del subtítulo, junto a la
//    frase, sin duplicarlo fuera (antes: línea aparte debajo, con
//    34 px reservados). La píldora conserva su aspecto: negra
//    translúcida al 55%, blur ligero, texto blanco; la letra escala
//    con el ancho para que frase + clima quepan en una línea en
//    pantallas chicas siempre que se pueda.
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

describe('clima dentro de la píldora del subtítulo', () => {
  it('el widget se monta una sola vez, dentro de la píldora y en línea', () => {
    expect(hero.match(/<WeatherWidget/g)).toHaveLength(1);
    expect(hero).toContain('onCityClock={onCityClock} inline />');
    const pillStart = hero.indexOf('background: "rgba(0,0,0,0.55)"');
    const widgetAt = hero.indexOf('<WeatherWidget');
    const pillEnd = hero.indexOf('</p>', pillStart);
    expect(pillStart).toBeGreaterThan(-1);
    expect(widgetAt).toBeGreaterThan(pillStart);
    expect(widgetAt).toBeLessThan(pillEnd);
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

  it('en línea: separador, emoji y grados juntos, blanco, sin partirse', () => {
    expect(widget).toContain('if (inline) {');
    expect(widget).toContain('whiteSpace: "nowrap"');
    expect(widget).toContain('color: "#fff"');
    expect(widget).toContain('· {condition.icon}');
    expect(widget).toContain('data-testid="weather-widget"');
    expect(widget).toContain('aria-label={`${temp}, ${condition.label}`}');
    // Sin clima (sin coords o sin internet) no pinta nada: la
    // píldora queda solo con la frase, sin separador colgando.
    expect(widget).toContain('if (!coords || !weather) return null;');
    expect(widget).toContain('if (temp === null) return null;');
  });
});
