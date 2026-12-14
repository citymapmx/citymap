import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Cristal leve (11 dic 2026, Jonathan eligió «Cristal leve» tras ver
// las previews actual/leve/sólida): el cristal permanente de la
// auditoría de desperdicio (hallazgo 2) pasa a más opaco y con menos
// blur — fondo ~82 % con blur 8 en vez de ~55 % con blur 24 — para
// que re-desenfocar al hacer scroll cueste mucho menos en gama baja,
// viéndose casi igual, solo un poco más sólido. Iconos, textos,
// alturas y comportamiento intactos; el badge de ranking sobre foto
// y los blurs chicos/fijos se quedan como estaban.
describe('cristal leve: barra inferior', () => {
  it('fondo 82 % y blur 8 en claro y oscuro, misma altura y pestañas', () => {
    const nav = read('../components/BottomNav.jsx');
    expect(nav).toContain('background: dark ? "rgba(6,11,20,0.82)" : "rgba(255,255,255,0.82)"');
    expect(nav).toContain('backdropFilter: "blur(8px)"');
    expect(nav).toContain('WebkitBackdropFilter: "blur(8px)"');
    expect(nav).not.toContain('blur(24px)');
    expect(nav).toContain('height: "calc(57px + env(safe-area-inset-bottom, 8px))"');
    for (const id of ['"home"', '"mis-planes"', '"map"', '"eventos"', '"account"']) {
      expect(nav).toContain(`id: ${id}`);
    }
  });
});

describe('cristal leve: cabeceras y bandas permanentes', () => {
  it('Tours sticky, Trips, Events y Map: cristal 82 % con blur 8 en claro y oscuro', () => {
    for (const file of [
      '../components/ToursView.jsx',
      '../components/TripsView.jsx',
      '../views/EventsView.jsx',
      '../views/MapView.jsx',
    ]) {
      const src = read(file);
      expect(src, file).toContain('background: T.glassBg');
      expect(src, file).toMatch(/backdropFilter: ['"]blur\(8px\)['"]/);
      expect(src, file).not.toContain('rgba(6,11,20,0.45)');
      expect(src, file).not.toContain('blur(24px)');
    }
  });

  it('el glassBg claro sube a 82 % y el oscuro lleva el tono del recuadro', () => {
    const constants = read('../lib/constants.js');
    expect(constants).toContain('glassBg:  "rgba(255,255,255,0.82)"');
    expect(constants).toContain('glassBg:  "rgba(6,11,20,0.82)"');
  });

  it('barra superior: mismo cristal que la inferior al bajar y en el inicio', () => {
    const app = read('../App.jsx');
    expect(app).toContain('background: (onCityHero || scrolled) ? glassTopBarBackground(dark) : "transparent"');
    expect(app).toContain('backdropFilter: (onCityHero || scrolled) ? "blur(8px)" : "none"');
    expect(app).not.toContain('blur(16px) saturate(1.3)');
  });

  it('píldora buscador: hero oscuro más sólido con blur 8, claro intacto', () => {
    const hero = read('../components/home/HomeHero.jsx');
    expect(hero).toContain("'linear-gradient(115deg, rgba(56,150,255,0.45), rgba(6,11,20,0.72) 55%, rgba(150,90,255,0.40))'");
    expect(hero).toContain("backdrop-filter: ${dark ? 'blur(8px) saturate(140%)' : 'none'};");
    expect(hero).toContain("-webkit-backdrop-filter: ${dark ? 'blur(8px) saturate(140%)' : 'none'};");
    expect(hero).not.toContain('blur(24px)');
  });

  it('píldora del muro global: 82 % y blur 8 en los dos modos', () => {
    const wall = read('../views/GlobalHomeView.jsx');
    expect(wall).toContain("background: ${dark ? 'rgba(6,11,20,0.82)' : 'rgba(255,255,255,0.82)'};");
    expect(wall).toContain('backdrop-filter: blur(8px);');
    expect(wall).toContain('-webkit-backdrop-filter: blur(8px);');
    expect(wall).not.toContain('blur(24px)');
  });

  it('sin badge de ranking sobre foto (14 dic 2026: medalla fuera)', () => {
    const card = read('../components/cards/BusinessCard.jsx');
    expect(card).not.toContain('Podium Badge');
    expect(card).not.toContain('backdropFilter: "blur(10px)"');
  });
});
