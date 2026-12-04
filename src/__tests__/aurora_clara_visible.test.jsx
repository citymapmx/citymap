import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import CosmicBackground from '../components/ui/CosmicBackground.jsx';

// Regresión del bug del 3 dic 2026 (Jonathan: «El modo claro no tiene
// aurora»): las manchas claras existían y se movían en el DOM, pero su
// tinte MEDIDO en píxeles sobre blanco era ΔRGB ≈ 5 — invisible en el
// teléfono. La verificación de la #575 solo miró estilos del DOM, nunca
// píxeles, y su propia captura claro-top.png ya salía en blanco puro.
// La causa NO era una capa tapándola (la prueba con manchas opacas y
// fuertes se veía perfecta en los huecos y elementsFromPoint mostró
// toda la cadena transparente): era que los alfas 0.22-0.30 son
// demasiado tenues sobre blanco.
//
// Este test fija el criterio en píxeles compuestos: cada mancha clara,
// compuesta sobre blanco (255,255,255) en su centro (donde el
// radial-gradient tiene su alfa máximo), tiene que alejarse del blanco
// al menos 40 niveles en algún canal. Con los alfas viejos el máximo
// era 26 (menta) y 10-22 en el resto; con los nuevos es 58-74.
describe('aurora clara visible: tinte medido sobre blanco (bug 3 dic 2026)', () => {
  it('cada mancha clara se aleja del blanco ≥ 40 niveles en algún canal, en su centro', () => {
    const lightHtml = renderToStaticMarkup(<CosmicBackground light />);
    const grads = [...lightHtml.matchAll(/rgba\((\d+),(\d+),(\d+),([0-9.]+)\) 0%/g)]
      .map((m) => ({ r: +m[1], g: +m[2], b: +m[3], a: parseFloat(m[4]) }));
    expect(grads.length).toBe(5);
    for (const { r, g, b, a } of grads) {
      // Compuesto sobre blanco: out = a*color + (1-a)*255.
      const deltas = [r, g, b].map((c) => Math.round(a * (255 - c)));
      expect(Math.max(...deltas)).toBeGreaterThanOrEqual(40);
    }
  });

  it('con el pulso en su mínimo (0.7) el tinte sigue siendo visible (≥ 25 niveles)', () => {
    const lightHtml = renderToStaticMarkup(<CosmicBackground light />);
    const grads = [...lightHtml.matchAll(/rgba\((\d+),(\d+),(\d+),([0-9.]+)\) 0%/g)]
      .map((m) => ({ r: +m[1], g: +m[2], b: +m[3], a: parseFloat(m[4]) }));
    expect(grads.length).toBe(5);
    for (const { r, g, b, a } of grads) {
      const eff = a * 0.7; // el keyframe baja la opacidad a 0.7
      const deltas = [r, g, b].map((c) => Math.round(eff * (255 - c)));
      expect(Math.max(...deltas)).toBeGreaterThanOrEqual(25);
    }
  });

  it('la rama oscura no cambió (sus alfas siguen en 0.20-0.30)', () => {
    const darkHtml = renderToStaticMarkup(<CosmicBackground />);
    const grads = [...darkHtml.matchAll(/rgba\((\d+),(\d+),(\d+),([0-9.]+)\) 0%/g)]
      .map((m) => parseFloat(m[4]));
    expect(grads.length).toBe(5);
    expect(Math.max(...grads)).toBeLessThanOrEqual(0.30);
    expect(Math.min(...grads)).toBeGreaterThanOrEqual(0.20);
    expect(darkHtml).toContain('rgba(52,211,153,0.30)');
  });
});
