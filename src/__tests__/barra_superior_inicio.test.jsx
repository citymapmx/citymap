import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  hasHomeTopBar,
  glassTopBarBackground,
  HOME_TOP_BAR_HEIGHT,
} from '../lib/homeTopBar.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Barra superior en el inicio: nació sólida el 11 dic 2026 (blanca en
// claro, #141416 en oscuro) porque hamburguesa y mundo no se veían
// sobre fotos claras. El 13 dic 2026 Jonathan pidió «Quiero que la
// barra de arriba tenga el mismo efecto que la de abajo»: ahora es el
// cristal de la barra inferior (82% + blur 8px) en claro y oscuro,
// desde el primer momento y igual al bajar, sin salto.
describe('barra superior de cristal en el inicio', () => {
  it('la condición es inicio de ciudad con foto (o su categoría), nada más', () => {
    const base = { activeCity: 'madrid', hasCityPhoto: true };
    expect(hasHomeTopBar({ ...base, pathname: '/madrid' })).toBe(true);
    expect(hasHomeTopBar({ ...base, pathname: '/madrid/c/restaurantes' })).toBe(true);
    // Ruta canónica de citymap.world: el prefijo de país no debe
    // dejar el inicio extranjero sin barra de cristal.
    expect(hasHomeTopBar({ ...base, pathname: '/es/madrid' })).toBe(true);
    expect(hasHomeTopBar({ ...base, pathname: '/es/madrid/c/restaurantes' })).toBe(true);
    expect(hasHomeTopBar({ pathname: '/mx/guadalajara', activeCity: 'guadalajara', hasCityPhoto: true })).toBe(true);
    expect(hasHomeTopBar({ ...base, pathname: '/es/madrid/mapa' })).toBe(false);
    expect(hasHomeTopBar({ ...base, pathname: '/es/barcelona' })).toBe(false);
    // Sin foto no hay botones flotando sobre foto: como hoy.
    expect(hasHomeTopBar({ pathname: '/madrid', activeCity: 'madrid', hasCityPhoto: false })).toBe(false);
    // Otras vistas con su propio encabezado no se tocan.
    expect(hasHomeTopBar({ ...base, pathname: '/madrid/mapa' })).toBe(false);
    expect(hasHomeTopBar({ ...base, pathname: '/revista' })).toBe(false);
    expect(hasHomeTopBar({ ...base, pathname: '/' })).toBe(false);
    expect(hasHomeTopBar({ pathname: '/madrid', activeCity: null, hasCityPhoto: true })).toBe(false);
  });

  it('fondo de cristal igual que la barra inferior en claro y oscuro', () => {
    expect(glassTopBarBackground(false)).toBe('rgba(255,255,255,0.82)');
    expect(glassTopBarBackground(true)).toBe('rgba(24,24,27,0.82)');
    expect(HOME_TOP_BAR_HEIGHT).toBe(50);
  });

  it('la barra global es de cristal en el inicio desde arriba, igual al bajar', () => {
    const app = read('../App.jsx');
    expect(app).toContain('background: (onCityHero || scrolled) ? glassTopBarBackground(dark) : "transparent"');
    expect(app).toContain('backdropFilter: (onCityHero || scrolled) ? "blur(8px)" : "none"');
    expect(app).toContain('WebkitBackdropFilter: (onCityHero || scrolled) ? "blur(8px)" : "none"');
    expect(app).toContain('borderBottom: (scrolled || onCityHero) ? (dark ? "1px solid rgba(255,255,255,0.14)" : "1px solid rgba(0,0,0,0.08)") : "1px solid transparent"');
    expect(app).toContain('boxShadow: (scrolled || onCityHero) ? "0 4px 20px rgba(0,0,0,0.15)" : "none"');
    expect(app).not.toContain('#141416');
    // Misma altura de siempre: no hay salto al bajar.
    expect(app).toContain('height: "calc(50px + env(safe-area-inset-top, 0px))"');
    // La condición sale del helper compartido, no de una copia local.
    expect(app).toContain('const onCityHero = hasHomeTopBar({ pathname: location.pathname, activeCity, hasCityPhoto: Boolean(cityImg) });');
  });

  it('iconos en contraste con la barra: oscuros en claro, blancos en oscuro', () => {
    const app = read('../App.jsx');
    // Ya no se fuerzan blancos sobre la foto en modo claro.
    expect(app).not.toContain('(!scrolled && onCityHero)');
    expect(app).toContain('<Icon name="menu" size={24} color={dark ? "#ffffff" : T.text} />');
    expect(app).toContain('<Icon name="globe" size={20} color={dark ? "#ffffff" : T.text} />');
  });

  it('el logo vive en la barra desde el inicio y los botones hacen lo mismo de siempre', () => {
    const app = read('../App.jsx');
    expect(app).toContain('opacity: (scrolled || onCityHero) ? 1 : 0');
    expect(app).toContain('pointerEvents: (scrolled || onCityHero) ? "auto" : "none"');
    expect(app).toContain('transform: (scrolled || onCityHero) ? "translateY(0)" : "translateY(-10px)"');
    // Hamburguesa abre el menú lateral y el mundo el selector, sin cambios.
    expect(app).toContain('onClick={() => setShowSidebar(true)}');
    expect(app).toContain('setShowCountryPicker(prev => !prev)');
  });

  it('el hero no duplica el logo y baja su contenido el alto de la barra', () => {
    const hero = read('../components/home/HomeHero.jsx');
    expect(hero).toContain('const glassTopBar = hasHomeTopBar({ pathname: location.pathname, activeCity, hasCityPhoto: hasBg });');
    expect(hero).toContain('{!glassTopBar && (');
    expect(hero).toContain('padding: dissolvingPhoto ? `calc(env(safe-area-inset-top, 0px) + ${HOME_TOP_BAR_HEIGHT}px) 0 0` : glassTopBar ? `calc(env(safe-area-inset-top, 0px) + ${HOME_TOP_BAR_HEIGHT + 10}px) 20px 20px`');
    // En búsqueda el margen compensa el alto de la barra: el buscador
    // queda en la misma posición absoluta que antes.
    expect(hero).toContain('marginTop: dissolvingPhoto ? 10 : search ? (glassTopBar ? 26 : 76) : 16');
  });
});
