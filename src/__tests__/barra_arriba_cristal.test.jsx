import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { glassTopBarBackground } from '../lib/homeTopBar.js';
import { getT } from '../lib/constants.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Barra de arriba con el mismo efecto que la de abajo (13 dic 2026,
// Jonathan: «Quiero que la barra de arriba tenga el mismo efecto que
// la de abajo»). La inferior (BottomNav) es cristal translúcido:
// fondo al 82% + blur(8px), borde y sombra, en claro y oscuro. La
// superior era sólida en el inicio (11 dic) y sólida en claro al
// bajar; los encabezados de Eventos/Mapa eran sólidos en claro y
// Revista/Tours llevaban saturate extra. Todo eso pasa al cristal
// exacto de abajo, sin tocar geometría del hero ni prefijo de país.
describe('barra de arriba de cristal como la de abajo', () => {
  it('la barra inferior lleva el 0.94 de la preview B y la superior el cristal 0.82 que deja ver la aurora', () => {
    const nav = read('../components/BottomNav.jsx');
    expect(nav).toContain('background: dark ? "rgba(24,24,27,0.94)" : "rgba(255,255,255,0.94)"');
    expect(glassTopBarBackground(true)).toBe('rgba(24,24,27,0.82)');
    expect(glassTopBarBackground(false)).toBe('rgba(255,255,255,0.82)');
    // T.glassBg (encabezados de sección) es el mismo fondo.
    expect(getT(true).glassBg).toBe(glassTopBarBackground(true));
    expect(getT(false).glassBg).toBe(glassTopBarBackground(false));
  });

  it('la barra global: cristal en el inicio y al bajar, transparente arriba fuera del inicio', () => {
    const app = read('../App.jsx');
    expect(app).toContain('background: (onCityHero || scrolled) ? glassTopBarBackground(dark) : "transparent"');
    expect(app).toContain('backdropFilter: (onCityHero || scrolled) ? "blur(8px)" : "none"');
    expect(app).toContain('WebkitBackdropFilter: (onCityHero || scrolled) ? "blur(8px)" : "none"');
    // Borde y sombra espejo de la barra inferior.
    expect(app).toContain('borderBottom: (scrolled || onCityHero) ? (dark ? "1px solid rgba(255,255,255,0.14)" : "1px solid rgba(0,0,0,0.08)") : "1px solid transparent"');
    expect(app).toContain('boxShadow: (scrolled || onCityHero) ? "0 4px 20px rgba(0,0,0,0.15)" : "none"');
    // Ya no queda el sólido del 11 dic ni el sólido en claro al bajar.
    expect(app).not.toContain('#141416');
    expect(app).not.toContain('solidHomeTopBarBackground');
    // Logo e iconos en contraste se conservan (legibilidad al 82%).
    expect(app).toContain('<Icon name="menu" size={24} color={dark ? "#ffffff" : T.text} />');
    expect(app).toContain('<Icon name="globe" size={20} color={dark ? "#ffffff" : T.text} />');
    expect(app).toContain('filter: dark ? "brightness(0) invert(1) drop-shadow(0 2px 8px rgba(56, 189, 248, 0.3))" : "brightness(0)"');
  });

  it('encabezados de Eventos, Mapa, Revista y Tours: mismo cristal en claro y oscuro', () => {
    for (const file of [
      '../views/EventsView.jsx',
      '../views/MapView.jsx',
      '../components/TripsView.jsx',
      '../components/ToursView.jsx',
    ]) {
      const src = read(file);
      expect(src, file).toContain('background: T.glassBg');
      expect(src, file).toMatch(/backdropFilter: ['"]blur\(8px\)['"]/);
      expect(src, file).not.toContain('blur(8px) saturate(140%)');
    }
    // Eventos y Mapa ya no son sólidos en claro.
    expect(read('../views/EventsView.jsx')).not.toContain('background: dark ? "rgba(6,11,20,0.82)" : T.bg');
    expect(read('../views/MapView.jsx')).not.toContain('background: dark ? "rgba(6,11,20,0.82)" : T.white');
  });

  it('el hero conserva su geometría: la foto sigue debajo de la barra', () => {
    const hero = read('../components/home/HomeHero.jsx');
    expect(hero).toContain('const glassTopBar = hasHomeTopBar({ pathname: location.pathname, activeCity, hasCityPhoto: hasBg });');
    expect(hero).toContain('top: dissolvingPhoto ? `calc(env(safe-area-inset-top, 0px) + ${HOME_TOP_BAR_HEIGHT}px)` : 0');
    expect(hero).toContain('{!glassTopBar && (');
  });
});
