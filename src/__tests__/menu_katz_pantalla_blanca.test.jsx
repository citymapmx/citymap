// Menú de Katz's Delicatessen no abría desde la ficha (11 dic 2026,
// reporte de Jonathan con captura: pantalla en blanco con el degradado
// pastel). Era el primer menú de una ciudad extranjera.
//
// Causa raíz, reproducida en Chrome headless contra producción con el
// toque real (ficha en citymap.world → VIEW MENU → «I'm at the
// place»): la URL cambiaba a /new-york/katz-s-delicatessen/menu y el
// título a «Menú de Katz's…», pero la pantalla se quedaba en la ficha
// y MenuView nunca se montaba. Sin errores de consola. El enlace
// directo canónico /us/new-york/katz-s-delicatessen/menu sí abría con
// sus 14 categorías y productos, y en citymap.mx el menú también
// abría: los datos, el logo nulo y los precios con decimales no eran
// el problema.
//
// El botón de la ficha navegaba sin prefijo de país
// (/new-york/<slug>/menu, 3 segmentos). En citymap.world el router
// clasifica por conteo de segmentos: 3 = ficha (isDetailPath) y
// hasta 3 = inicio (isHomePath), así que la ruta del menú caía en
// ambas y el bloque que monta MenuView quedaba apagado. En .mx la
// ficha son 2 segmentos y el menú 3, sin ambigüedad: por eso los
// menús mexicanos siempre abrieron.
//
// Arreglo: isMenuPath (lib/menuRoute.js) excluye el menú de
// isHomePath/isDetailPath en AppRouter, y la ficha navega a la ruta
// canónica con prefijo de país en .world (buildMenuPath). El regreso
// del menú a la ficha (MenuView onBack) también va canónico: sin
// prefijo, /new-york/<slug> en .world se clasificaba como inicio.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMenuPath, buildMenuPath } from '../lib/menuRoute.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const CITIES = [
  { slug: 'new-york', country_code: 'us' },
  { slug: 'tepic', country_code: 'mx' },
];

describe('isMenuPath: el menú se reconoce con y sin prefijo de país', () => {
  it('menú extranjero sin prefijo (la ruta que generaba la ficha en .world)', () => {
    expect(isMenuPath('/new-york/katz-s-delicatessen/menu')).toBe(true);
  });

  it('menú extranjero canónico con prefijo (el enlace directo que sí abría)', () => {
    expect(isMenuPath('/us/new-york/katz-s-delicatessen/menu')).toBe(true);
  });

  it('menú mexicano', () => {
    expect(isMenuPath('/tepic/tia-martina-ciudad-del-valle/menu')).toBe(true);
  });

  it('la ficha no es menú, en ninguna forma', () => {
    expect(isMenuPath('/us/new-york/katz-s-delicatessen')).toBe(false);
    expect(isMenuPath('/new-york/katz-s-delicatessen')).toBe(false);
    expect(isMenuPath('/tepic/tia-martina-ciudad-del-valle')).toBe(false);
  });

  it('un negocio con slug «menu» no es un menú (2 segmentos)', () => {
    expect(isMenuPath('/tepic/menu')).toBe(false);
  });

  it('inicio, categoría y reserva no son menú', () => {
    expect(isMenuPath('/new-york')).toBe(false);
    expect(isMenuPath('/us/new-york')).toBe(false);
    expect(isMenuPath('/new-york/restaurantes')).toBe(false);
    expect(isMenuPath('/new-york/katz-s-delicatessen/reservar')).toBe(false);
    expect(isMenuPath('/')).toBe(false);
    expect(isMenuPath('')).toBe(false);
    expect(isMenuPath(null)).toBe(false);
  });
});

describe('buildMenuPath: ruta canónica del menú en el dominio actual', () => {
  it('en citymap.mx (entorno de pruebas) va sin prefijo, como siempre', () => {
    expect(buildMenuPath('tepic', 'tia-martina-ciudad-del-valle', CITIES)).toBe(
      '/tepic/tia-martina-ciudad-del-valle/menu',
    );
    expect(buildMenuPath('new-york', 'katz-s-delicatessen', CITIES)).toBe(
      '/new-york/katz-s-delicatessen/menu',
    );
  });

  it('la ruta construida siempre se reconoce como menú', () => {
    expect(isMenuPath(buildMenuPath('new-york', 'katz-s-delicatessen', CITIES))).toBe(true);
    expect(isMenuPath(buildMenuPath('tepic', 'tia-martina-ciudad-del-valle', CITIES))).toBe(true);
  });
});

describe('cableado: el router ya no confunde el menú con ficha ni inicio', () => {
  it('AppRouter excluye el menú de isHomePath e isDetailPath', () => {
    const src = read('router/AppRouter.jsx');
    expect(src).toContain("import { isMenuPath } from '../lib/menuRoute.js';");
    expect(src.match(/if \(isMenuPath\(pathname\)\) return false;/g)).toHaveLength(2);
  });

  it('la ficha navega al menú canónico (botón e intención)', () => {
    const src = read('views/DetailView.jsx');
    expect(src).toContain('import { buildMenuPath } from "../lib/menuRoute.js";');
    expect(src).toContain('const menuUrl=buildMenuPath(business.city_slug||activeCity, cleanSlug, cities);');
    expect(src.match(/navigate\(buildMenuPath\(business\.city_slug \|\| activeCity, cleanSlug, cities\)\)/g)).toHaveLength(2);
    // Ya no se construye la ruta del menú a mano sin prefijo de país.
    expect(src).not.toContain('/${cleanSlug}/menu');
  });

  it('el regreso del menú a la ficha va canónico', () => {
    const src = read('views/MenuView.jsx');
    expect(src).toContain("import { buildCityPath } from '../lib/domain.js';");
    expect(src.match(/navigate\(`\$\{buildCityPath\(navCity, cities\)\}\/\$\{navSlug\}`\)/g)).toHaveLength(2);
  });
});
