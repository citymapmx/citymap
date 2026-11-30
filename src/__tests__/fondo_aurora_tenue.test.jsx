import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import CosmicBackground from '../components/ui/CosmicBackground.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Fondo con aurora en TODO el fondo (29 nov 2026, cambio de alcance de
// Jonathan: «La aurora es todo el fondo»): reemplaza las bolitas que subían
// por manchas de verde y azul repartidas de arriba a abajo, que se note
// bien y se mueva con flujo ondulante visible (29 nov, «Sí, que se mueva
// más»: antes era un vaivén de ±4% en 32-44 s y casi no se notaba).
// Solo en modo oscuro.
//
// CAUSA RAÍZ de que no se viera nada (verificada 29 nov en navegador limpio,
// sin caché): la capa tenía zIndex: -1. Con zIndex negativo, el orden de
// pintado de CSS pone la capa DEBAJO del fondo opaco del body (index.css:
// html, body { background-color: var(--bg) }, #16171d en oscuro), así que
// la aurora se pintaba pero quedaba tapada por completo por el fondo de la
// página. No era caché ni intensidad. El arreglo es zIndex: 0: la capa
// queda por encima del fondo de la página y por debajo del contenido (el
// contenedor de la app es position: relative y va después en el árbol).
describe('fondo con aurora en todo el fondo', () => {
  const src = read('../components/ui/CosmicBackground.jsx');

  it('ya no hay bolitas que suben', () => {
    expect(src).not.toContain('stardustParticles');
    expect(src).not.toContain('stardustFloat');
    expect(src).not.toContain('stardust');
    expect(src).not.toContain('translateY(20vh)');
    expect(src).not.toContain('translateY(-80vh)');
  });

  it('la capa ya NO va con zIndex negativo: queda por encima del fondo de la página', () => {
    // Se comprueba el HTML renderizado (no la fuente, que menciona el
    // zIndex viejo en el comentario que documenta la causa raíz): el
    // zIndex -1 es lo que la dejaba tapada por el fondo opaco del body.
    const html = renderToStaticMarkup(<CosmicBackground />);
    expect(html).not.toContain('z-index:-1');
    expect(html).toContain('z-index:0');
    // La capa sigue sin bloquear toques.
    expect(src).toContain('pointerEvents: "none"');
    // El fondo del body sigue existiendo (no se quitó para "arreglarlo"):
    // el arreglo es el zIndex, no quitar el fondo de la página.
    const css = read('../index.css');
    expect(css).toContain('background-color: var(--bg)');
  });

  it('la aurora cubre TODO el fondo, no solo la banda superior', () => {
    expect(src).toContain('auroraDrift');
    expect(src).toContain('aurora-blob');
    // Ya no hay banda del 35% ni máscara que la disuelva hacia abajo.
    expect(src).not.toContain('height: "35%"');
    expect(src).not.toContain('maskImage');
    // 5 manchas repartidas de arriba a abajo (arriba, centro y abajo).
    const blobs = [...src.matchAll(/className="aurora-blob"/g)];
    expect(blobs.length).toBeGreaterThanOrEqual(5);
    const tops = [...src.matchAll(/top: "(-?\d+)%"/g)].map((m) => parseInt(m[1], 10));
    expect(Math.min(...tops)).toBeLessThanOrEqual(0);
    expect(Math.max(...tops)).toBeGreaterThanOrEqual(60);
  });

  it('se nota bien: verde y azul con opacidad claramente visible (0.20–0.30)', () => {
    expect(src).toContain('rgba(52,211,153,');
    expect(src).toContain('rgba(56,189,248,');
    const alphas = [...src.matchAll(/rgba\(\d+,\d+,\d+,([0-9.]+)\)/g)]
      .map((m) => parseFloat(m[1]))
      .filter((a) => a > 0);
    expect(alphas.length).toBeGreaterThan(0);
    // Suficiente para verse en el teléfono, sin pasarse a chillón.
    expect(Math.max(...alphas)).toBeLessThanOrEqual(0.32);
    expect(Math.min(...alphas)).toBeGreaterThanOrEqual(0.18);
  });

  it('se mueve bien: flujo ondulante visible, ciclos de 14-20 s', () => {
    // Dos keyframes con varios pasos por ciclo (no un simple ir y venir
    // de 2 pasos): el bucle cierra sin salto (0% y 100% coinciden).
    expect(src).toContain('@keyframes auroraDrift {');
    expect(src).toContain('@keyframes auroraDriftAlt {');
    expect(src).toContain('25% {');
    expect(src).toContain('50% {');
    expect(src).toContain('75% {');
    // Recorrido amplio de lado a lado (±10-11%) con leve inclinación,
    // no el vaivén tímido de ±4% de antes.
    expect(src).toMatch(/translateX\(-1[01]%\)/);
    expect(src).toMatch(/translateX\(1[01]%\)/);
    expect(src).toContain('skewX(');
    const durations = [...src.matchAll(/auroraDrift(?:Alt)? (\d+)s/g)].map((m) => parseInt(m[1], 10));
    expect(durations.length).toBeGreaterThanOrEqual(5);
    // Claramente más rápido que los 32-44 s de antes, sin ser frenético.
    expect(Math.min(...durations)).toBeGreaterThanOrEqual(14);
    expect(Math.max(...durations)).toBeLessThanOrEqual(20);
    // No todas se mueven igual: hay variación entre manchas.
    expect(new Set(durations).size).toBeGreaterThan(1);
  });

  it('respeta prefers-reduced-motion y no tapa el contenido', () => {
    expect(src).toContain('prefers-reduced-motion');
    expect(src).toContain('animation: none');
    expect(src).toContain('pointerEvents: "none"');
  });

  it('se pinta con la base oscura y App.jsx lo sigue mostrando solo en oscuro', () => {
    const html = renderToStaticMarkup(<CosmicBackground />);
    expect(html).toContain('aurora-blob');
    expect(html).toContain('#060B14');
    const app = read('../App.jsx');
    expect(app).toContain('{dark && <CosmicBackground />}');
    // El contenedor de la app es transparente en oscuro (la aurora se ve
    // a través de él) y position: relative después de la capa de aurora
    // en el árbol, así que el contenido queda por encima de la aurora.
    expect(app).toContain('background: dark ? "transparent"');
  });

  // La #509 solo revisaba CosmicBackground.jsx y dejó pasar la segunda capa
  // de bolitas duplicada en App.jsx (FloatingParticles, zIndex 0, por encima
  // de la aurora en zIndex -1): Jonathan seguía viendo los puntitos por
  // toda la pantalla y la aurora no se notaba. Esta prueba cierra ese hueco.
  it('App.jsx ya no tiene la capa duplicada de bolitas que suben', () => {
    const app = read('../App.jsx');
    expect(app).not.toContain('stardustParticles');
    expect(app).not.toContain('stardustFloat');
    expect(app).not.toContain('FloatingParticles');
    expect(app).not.toContain('.stardust');
    expect(app).not.toContain('stardust');
    // La aurora (CosmicBackground) sigue siendo el único fondo en oscuro.
    expect(app).toContain('{dark && <CosmicBackground />}');
  });
});
