import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import CosmicBackground from '../components/ui/CosmicBackground.jsx';
import { isAuroraCovered } from '../lib/auroraCovered.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Aurora que pausa tapada (11 dic 2026, hallazgo 1 de la auditoría de
// desperdicio, elección de Jonathan «A · Aurora que pausa tapada»): las
// 5 manchas se quedan quietas cuando una vista opaca las cubre por
// completo o la app está en segundo plano, y reanudan al volver a
// verse. Visible, la aurora es EXACTAMENTE la de siempre (colores,
// movimiento y blur(36px) intactos).
describe('aurora que pausa tapada', () => {
  it('tapada: mapa completo, ficha, menú y detalle de evento pausan', () => {
    expect(isAuroraCovered({ pathname: '/tepic', mapFullScreen: true })).toBe(true);
    expect(isAuroraCovered({ pathname: '/tepic/akami-sushi' })).toBe(true);
    expect(isAuroraCovered({ pathname: '/tepic/akami-sushi/reservar' })).toBe(true);
    expect(isAuroraCovered({ pathname: '/tepic/akami-sushi/menu' })).toBe(true);
    expect(isAuroraCovered({ pathname: '/us/new-york/katz-s-delicatessen/menu', isWorld: true })).toBe(true);
    expect(isAuroraCovered({ pathname: '/evento/tepic/posada-puerta-negra' })).toBe(true);
    expect(isAuroraCovered({ pathname: '/tepic', hasSelectedEvent: true })).toBe(true);
  });

  it('visible aunque sea en parte: sigue animando como siempre', () => {
    expect(isAuroraCovered({ pathname: '/' })).toBe(false);
    expect(isAuroraCovered({ pathname: '/tepic' })).toBe(false);
    expect(isAuroraCovered({ pathname: '/tepic/restaurantes' })).toBe(false);
    expect(isAuroraCovered({ pathname: '/revista/tepic' })).toBe(false);
    expect(isAuroraCovered({ pathname: '/eventos/tepic' })).toBe(false);
    expect(isAuroraCovered({ pathname: '/mapa/tepic' })).toBe(false);
    expect(isAuroraCovered({})).toBe(false);
  });

  it('con paused las 5 manchas quedan en animation-play-state:paused', () => {
    const html = renderToStaticMarkup(<CosmicBackground paused />);
    expect([...html.matchAll(/animation-play-state:paused/g)].length).toBe(5);
    const lightHtml = renderToStaticMarkup(<CosmicBackground light paused />);
    expect([...lightHtml.matchAll(/animation-play-state:paused/g)].length).toBe(5);
  });

  it('visible: animación intacta, corriendo, mismo blur y mismos colores', () => {
    const html = renderToStaticMarkup(<CosmicBackground />);
    expect([...html.matchAll(/animation-play-state:running/g)].length).toBe(5);
    expect(html).not.toContain('animation-play-state:paused');
    expect(html).toContain('blur(36px)');
    expect(html).toContain('rgba(52,211,153,0.30)');
    const src = read('../components/ui/CosmicBackground.jsx');
    expect([...src.matchAll(/auroraDrift(?:Alt)? \d+s ease-in-out infinite/g)].length).toBe(5);
  });

  it('en segundo plano pausa sola y reanuda al volver (visibilitychange)', () => {
    const src = read('../components/ui/CosmicBackground.jsx');
    expect(src).toContain('visibilitychange');
    expect(src).toContain('document.hidden');
    expect(src).toContain('paused || hidden');
  });

  it('App pasa paused solo a la montura principal; onboarding sigue visible', () => {
    const app = read('../App.jsx');
    expect(app).toContain('{dark && <CosmicBackground paused={auroraCovered} />}');
    expect(app).toContain('{!dark && <CosmicBackground light paused={auroraCovered} />}');
    expect(app).toContain('isAuroraCovered({ pathname: location.pathname, isWorld: IS_WORLD, mapFullScreen, hasSelectedEvent: Boolean(selectedEvent) })');
  });
});
