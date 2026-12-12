import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  hasSolidHomeTopBar,
  solidHomeTopBarBackground,
  HOME_TOP_BAR_HEIGHT,
} from '../lib/homeTopBar.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Barra superior sólida en el inicio (11 dic 2026): Jonathan reportó con
// capturas de Tlaquepaque y Madrid que la hamburguesa y el mundo no se
// veían sobre fotos claras (iconos blancos flotando sobre el hero).
// Pidió opciones con barra arriba como la que aparece al bajar, vio
// previews con foto real y eligió «La a y b para claro y oscuro»:
// A · barra blanca sólida en modo claro, B · barra oscura sólida
// (#141416) en modo oscuro, desde el primer momento y igual al bajar,
// sin salto. Solo el inicio de ciudad con foto (donde los botones
// flotaban sobre la foto); otras vistas quedan como estaban.
describe('barra superior sólida en el inicio', () => {
  it('la condición es inicio de ciudad con foto (o su categoría), nada más', () => {
    const base = { activeCity: 'madrid', hasCityPhoto: true };
    expect(hasSolidHomeTopBar({ ...base, pathname: '/madrid' })).toBe(true);
    expect(hasSolidHomeTopBar({ ...base, pathname: '/madrid/c/restaurantes' })).toBe(true);
    // Ruta canónica de citymap.world: el prefijo de país no debe
    // dejar el inicio extranjero sin barra sólida.
    expect(hasSolidHomeTopBar({ ...base, pathname: '/es/madrid' })).toBe(true);
    expect(hasSolidHomeTopBar({ ...base, pathname: '/es/madrid/c/restaurantes' })).toBe(true);
    expect(hasSolidHomeTopBar({ pathname: '/mx/guadalajara', activeCity: 'guadalajara', hasCityPhoto: true })).toBe(true);
    expect(hasSolidHomeTopBar({ ...base, pathname: '/es/madrid/mapa' })).toBe(false);
    expect(hasSolidHomeTopBar({ ...base, pathname: '/es/barcelona' })).toBe(false);
    // Sin foto no hay botones flotando sobre foto: como hoy.
    expect(hasSolidHomeTopBar({ pathname: '/madrid', activeCity: 'madrid', hasCityPhoto: false })).toBe(false);
    // Otras vistas con su propio encabezado no se tocan.
    expect(hasSolidHomeTopBar({ ...base, pathname: '/madrid/mapa' })).toBe(false);
    expect(hasSolidHomeTopBar({ ...base, pathname: '/revista' })).toBe(false);
    expect(hasSolidHomeTopBar({ ...base, pathname: '/' })).toBe(false);
    expect(hasSolidHomeTopBar({ pathname: '/madrid', activeCity: null, hasCityPhoto: true })).toBe(false);
  });

  it('colores de las previews: blanca en claro, #141416 en oscuro', () => {
    expect(solidHomeTopBarBackground(false, '#FFFFFF')).toBe('#FFFFFF');
    expect(solidHomeTopBarBackground(true, '#FFFFFF')).toBe('#141416');
    expect(HOME_TOP_BAR_HEIGHT).toBe(50);
  });

  it('la barra global es sólida en el inicio desde arriba, igual al bajar y sin blur', () => {
    const app = read('../App.jsx');
    expect(app).toContain('background: onCityHero ? solidHomeTopBarBackground(dark, T.bg) : scrolled ? (dark ? "rgba(6,11,20,0.82)" : T.bg) : "transparent"');
    expect(app).toContain('backdropFilter: (!onCityHero && dark && scrolled) ? "blur(8px) saturate(1.2)" : "none"');
    expect(app).toContain('borderBottom: (scrolled || onCityHero) ? (dark ? "1px solid rgba(255,255,255,0.10)" : "1px solid rgba(0,0,0,0.05)") : "1px solid transparent"');
    // Misma altura de siempre: no hay salto al bajar.
    expect(app).toContain('height: "calc(50px + env(safe-area-inset-top, 0px))"');
    // La condición sale del helper compartido, no de una copia local.
    expect(app).toContain('const onCityHero = hasSolidHomeTopBar({ pathname: location.pathname, activeCity, hasCityPhoto: Boolean(cityImg) });');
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
    expect(hero).toContain('const solidTopBar = hasSolidHomeTopBar({ pathname: location.pathname, activeCity, hasCityPhoto: hasBg });');
    expect(hero).toContain('{!solidTopBar && (');
    expect(hero).toContain('padding: dissolvingPhoto ? `calc(env(safe-area-inset-top, 0px) + ${HOME_TOP_BAR_HEIGHT}px) 0 0` : solidTopBar ? `calc(env(safe-area-inset-top, 0px) + ${HOME_TOP_BAR_HEIGHT + 10}px) 20px 20px`');
    // En búsqueda el margen compensa el alto de la barra: el buscador
    // queda en la misma posición absoluta que antes.
    expect(hero).toContain('marginTop: dissolvingPhoto ? 10 : search ? (solidTopBar ? 26 : 76) : 16');
  });
});
