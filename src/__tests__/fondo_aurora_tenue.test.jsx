import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import CosmicBackground from '../components/ui/CosmicBackground.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Fondo con aurora solo arriba (29 nov 2026, elección de Jonathan):
// reemplaza las bolitas que subían por una franja de verde y azul en la
// banda superior, que se note bien y se mueva muy despacio. El resto del
// fondo queda limpio. Intensidad subida el mismo día («Que se note bien»):
// con opacidad máx. 0.14 no se veía nada en el teléfono.
describe('fondo con aurora tenue solo arriba', () => {
  const src = read('../components/ui/CosmicBackground.jsx');

  it('ya no hay bolitas que suben', () => {
    expect(src).not.toContain('stardustParticles');
    expect(src).not.toContain('stardustFloat');
    expect(src).not.toContain('stardust');
    expect(src).not.toContain('translateY(20vh)');
    expect(src).not.toContain('translateY(-80vh)');
  });

  it('la aurora está confinada a la banda superior', () => {
    expect(src).toContain('height: "35%"');
    expect(src).toContain('auroraDrift');
    expect(src).toContain('aurora-blob');
    // Se disuelve hacia abajo dentro de la banda.
    expect(src).toContain('maskImage');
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

  it('se mueve muy despacio (animaciones de 30 s o más)', () => {
    const durations = [...src.matchAll(/auroraDrift (\d+)s/g)].map((m) => parseInt(m[1], 10));
    expect(durations.length).toBeGreaterThanOrEqual(3);
    expect(Math.min(...durations)).toBeGreaterThanOrEqual(30);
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
