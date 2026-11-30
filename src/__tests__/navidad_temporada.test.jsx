import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { isChristmasSeason, CHRISTMAS_SEASON_ENABLED, CHRISTMAS_PREVIEW_KEY } from '../lib/constants.js';
import { TRINEO_NAVIDAD_SRC } from '../lib/lottieAnimaciones.js';
import ChristmasSnow from '../components/ui/ChristmasSnow.jsx';
import ChristmasSleigh from '../components/ui/ChristmasSleigh.jsx';

const appSrc = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
const heroSrc = readFileSync(new URL('../components/home/HomeHero.jsx', import.meta.url), 'utf8');
const snowSrc = readFileSync(new URL('../components/ui/ChristmasSnow.jsx', import.meta.url), 'utf8');
const sleighSrc = readFileSync(new URL('../components/ui/ChristmasSleigh.jsx', import.meta.url), 'utf8');
const constantsSrc = readFileSync(new URL('../lib/constants.js', import.meta.url), 'utf8');

// Navidad 2026 (Jonathan, 29 nov: eligió 2, 3 y 4 de la página de
// propuestas): nieve de temporada en toda la app, trineo de Santa en el
// hero y destellos dorados en el detalle del evento. Todo solo del 1 de
// diciembre al 6 de enero, con una sola bandera (CHRISTMAS_SEASON_ENABLED
// + isChristmasSeason); fuera de temporada la app queda exactamente como
// hoy, sin tocar el mantenimiento, la aurora, el buscador ni la barra.
describe('Navidad: temporada 1 dic – 6 ene', () => {
  it('la bandera existe y la temporada cubre diciembre entero y hasta Reyes', () => {
    expect(CHRISTMAS_SEASON_ENABLED).toBe(true);
    expect(constantsSrc).toContain('export function isChristmasSeason');
    expect(isChristmasSeason(new Date(2026, 11, 1))).toBe(true);
    expect(isChristmasSeason(new Date(2026, 11, 25))).toBe(true);
    expect(isChristmasSeason(new Date(2026, 11, 31))).toBe(true);
    expect(isChristmasSeason(new Date(2027, 0, 6))).toBe(true);
  });

  it('fuera de temporada no hay Navidad: 7 de enero, julio y 30 de noviembre', () => {
    expect(isChristmasSeason(new Date(2027, 0, 7))).toBe(false);
    expect(isChristmasSeason(new Date(2026, 6, 15))).toBe(false);
    expect(isChristmasSeason(new Date(2026, 10, 30))).toBe(false);
  });
});

describe('Navidad: nieve de temporada', () => {
  it('son copos blancos con vaivén, fijos, sin tapar nada y con reducir movimiento', () => {
    const html = renderToStaticMarkup(<ChristmasSnow dark />);
    expect(html.split('class="snowflake"').length - 1).toBe(42);
    expect(html).toContain('position:fixed');
    expect(html).toContain('pointer-events:none');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('@keyframes snowFall');
    expect(html).toContain('@media (prefers-reduced-motion: reduce)');
    expect(html).toContain('animation: none');
    // Copos blancos en oscuro.
    expect(html).toContain('rgba(255,255,255,0.9)');
  });

  it('en claro los copos son suaves (gris azulado), no blancos', () => {
    const html = renderToStaticMarkup(<ChristmasSnow dark={false} />);
    expect(html).toContain('rgba(100,116,139,0.55)');
    expect(html).not.toContain('rgba(255,255,255,0.9)');
  });

  it('la app monta la nieve solo en temporada, en los dos puntos donde va la aurora', () => {
    expect(appSrc).toContain("import ChristmasSnow from \"./components/ui/ChristmasSnow.jsx\";");
    expect(appSrc.split('{isChristmasSeason() && <ChristmasSnow dark={dark} />}').length - 1).toBe(2);
    expect(appSrc).not.toMatch(/\{dark && <ChristmasSnow/);
  });
});

describe('Navidad: trineo de Santa en el hero', () => {
  it('la animación es la Lottie gratuita «Christmas Sleigh», remota por URL (el binario no viaja por el flujo de PR)', () => {
    expect(TRINEO_NAVIDAD_SRC).toBe('https://assets-v2.lottiefiles.com/a/8247de68-1184-11ee-8d01-db91541cb76a/i5wAh6HzYW.lottie');
  });

  it('el trineo cruza el hero cada 45 s, sin tapar toques y sin animación con reducir movimiento', () => {
    const html = renderToStaticMarkup(<ChristmasSleigh />);
    expect(html).toContain('christmas-sleigh');
    expect(html).toContain('@keyframes sleighFly');
    expect(html).toContain('45s linear infinite');
    expect(html).toContain('pointer-events:none');
    expect(html).toContain('@media (prefers-reduced-motion: reduce)');
    expect(html).toContain('display: none');
  });

  it('el hero monta el trineo solo en temporada', () => {
    expect(heroSrc).toContain("import ChristmasSleigh from '../ui/ChristmasSleigh.jsx';");
    expect(heroSrc).toContain('{isChristmasSeason() && <ChristmasSleigh />}');
    expect(heroSrc.split('<ChristmasSleigh />').length - 1).toBe(1);
    expect(sleighSrc).toContain('TRINEO_NAVIDAD_SRC');
  });
});

// Vista previa de Navidad con ?navidad=1 (29 nov 2026, Jonathan: «Sí,
// préndelo ya para verlo»): abrir ?navidad=1 guarda la bandera en
// localStorage y la Navidad se prende aunque no sea diciembre; ?navidad=0
// la quita. La temporada normal (1 dic–6 ene) no cambia. El override vale
// para los tres efectos porque todos preguntan a isChristmasSeason()
// (nieve en las dos ramas de App.jsx, trineo en el hero, destellos
// dorados en el detalle del evento).
describe('Navidad: vista previa con ?navidad=1', () => {
  function fakeWindow(search, store) {
    return {
      location: { search },
      localStorage: {
        getItem: (k) => (k in store ? store[k] : null),
        setItem: (k, v) => { store[k] = String(v); },
        removeItem: (k) => { delete store[k]; },
      },
    };
  }

  let prevWindow;
  beforeEach(() => { prevWindow = globalThis.window; });
  afterEach(() => {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  });

  it('?navidad=1 prende la Navidad en noviembre y guarda la bandera', () => {
    const store = {};
    globalThis.window = fakeWindow('?navidad=1', store);
    expect(isChristmasSeason(new Date(2026, 10, 29))).toBe(true);
    expect(store[CHRISTMAS_PREVIEW_KEY]).toBe('1');
  });

  it('la bandera guardada prende sin parámetro', () => {
    const store = { [CHRISTMAS_PREVIEW_KEY]: '1' };
    globalThis.window = fakeWindow('', store);
    expect(isChristmasSeason(new Date(2026, 10, 29))).toBe(true);
  });

  it('?navidad=0 quita la bandera y noviembre vuelve a estar apagado', () => {
    const store = { [CHRISTMAS_PREVIEW_KEY]: '1' };
    globalThis.window = fakeWindow('?navidad=0', store);
    expect(isChristmasSeason(new Date(2026, 10, 29))).toBe(false);
    expect(store[CHRISTMAS_PREVIEW_KEY]).toBeUndefined();
  });

  it('sin bandera ni parámetro, noviembre sigue apagado', () => {
    globalThis.window = fakeWindow('', {});
    expect(isChristmasSeason(new Date(2026, 10, 29))).toBe(false);
  });

  it('la temporada normal no cambia con el override presente', () => {
    globalThis.window = fakeWindow('', {});
    expect(isChristmasSeason(new Date(2026, 11, 1))).toBe(true);
    expect(isChristmasSeason(new Date(2027, 0, 7))).toBe(false);
  });

  it('los tres efectos preguntan a isChristmasSeason() (el override los prende a todos)', () => {
    expect(appSrc.split('{isChristmasSeason() && <ChristmasSnow dark={dark} />}').length - 1).toBe(2);
    expect(heroSrc).toContain('{isChristmasSeason() && <ChristmasSleigh />}');
    const modalSrc = readFileSync(new URL('../components/modals/EventDetailModal.jsx', import.meta.url), 'utf8');
    expect(modalSrc).toContain('variant={isChristmasSeason() ? "gold" : "white"}');
  });
});
