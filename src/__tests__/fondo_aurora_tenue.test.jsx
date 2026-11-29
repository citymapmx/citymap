import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import CosmicBackground from '../components/ui/CosmicBackground.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Fondo con aurora tenue solo arriba (29 nov 2026, elección de Jonathan):
// reemplaza las bolitas que subían por una franja suave de verde y azul
// en la banda superior, casi transparente y muy despacio. El resto del
// fondo queda limpio.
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

  it('es tenue: verde y azul con opacidad baja (máx 0.15)', () => {
    expect(src).toContain('rgba(52,211,153,');
    expect(src).toContain('rgba(56,189,248,');
    const alphas = [...src.matchAll(/rgba\(\d+,\d+,\d+,([0-9.]+)\)/g)]
      .map((m) => parseFloat(m[1]))
      .filter((a) => a > 0);
    expect(alphas.length).toBeGreaterThan(0);
    expect(Math.max(...alphas)).toBeLessThanOrEqual(0.15);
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
});
