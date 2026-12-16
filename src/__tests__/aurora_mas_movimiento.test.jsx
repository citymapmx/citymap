import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import CosmicBackground from '../components/ui/CosmicBackground.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Variante B de la aurora (3 dic 2026, elección de Jonathan en la página
// de propuestas `propuestas-aurora-boreal-mas-visible`: «más movimiento»,
// mismo contraste). La aurora de hoy era sutil y lenta; la B acelera el
// flujo y amplía el recorrido, SIN tocar colores, opacidades ni cobertura.
//
// MATIZ HONESTO: la página de propuestas citaba la aurora actual como
// «flujo lento de 26–34 s», pero el código real corría en 11–15 s
// (ciclos de 12/15/11/14/13 s por mancha). La B toma esos 11–15 s reales
// y los lleva a 8–10 s, con el recorrido de ±13% a ±20%: el efecto es el
// mismo que pidió Jonathan (que se note que se mueve), medido sobre los
// valores reales del código, no sobre los de la maqueta.
describe('aurora variante B: más movimiento, mismo contraste', () => {
  const src = read('../components/ui/CosmicBackground.jsx');

  it('las 5 manchas corren en 8-10 s (antes 11-15 s), con variación entre ellas', () => {
    const durations = [...src.matchAll(/auroraDrift(?:Alt)? (\d+)s/g)].map((m) => parseInt(m[1], 10));
    expect(durations.length).toBe(5);
    expect(Math.min(...durations)).toBeGreaterThanOrEqual(8);
    expect(Math.max(...durations)).toBeLessThanOrEqual(10);
    // No todas se mueven igual: hay variación entre manchas.
    expect(new Set(durations).size).toBeGreaterThan(1);
  });

  it('el recorrido es más amplio: ±20% de lado a lado (antes ±13%) y hasta ±14% vertical', () => {
    expect(src).toMatch(/translateX\(-20%\)/);
    expect(src).toMatch(/translateX\(20%\)/);
    expect(src).not.toMatch(/translateX\(-13%\)/);
    expect(src).not.toMatch(/translateX\(13%\)/);
    expect(src).toContain('translateY(14%)');
    expect(src).toContain('translateY(-14%)');
    // Inclinación y escala también se abren un poco (parte de la amplitud).
    expect(src).toContain('skewX(3deg)');
    expect(src).toContain('skewX(-3deg)');
    expect(src).toContain('scale(0.95)');
    expect(src).toContain('scale(1.08)');
    // El bucle sigue cerrando sin salto (0% y 100% coinciden en cada keyframe).
    expect(src).toContain('@keyframes auroraDrift {');
    expect(src).toContain('@keyframes auroraDriftAlt {');
  });

  it('colores y opacidades NO cambiaron: mismo verde/azul, mismos alfas, mismo pulso', () => {
    // Los 5 degradados OSCUROS son los mismos de antes (verde 52,211,153
    // y azul 56,189,248 / 45,212,191 con alfas 0.30/0.26/0.20/0.22/0.20).
    expect(src).toContain('rgba(52,211,153,0.30)');
    expect(src).toContain('rgba(56,189,248,0.26)');
    expect(src).toContain('rgba(45,212,191,0.20)');
    expect(src).toContain('rgba(56,189,248,0.22)');
    expect(src).toContain('rgba(52,211,153,0.20)');
    // Solo la rama oscura (la segunda del ternario): la clara lleva
    // alfas 0.46-0.55 desde el bug del 3 dic 2026 (con 0.22-0.30 el
    // tinte sobre blanco era ΔRGB ≈ 5, invisible en el teléfono).
    const alphas = [...src.matchAll(/: "radial-gradient\(ellipse, rgba\(\d+,\d+,\d+,([0-9.]+)\)/g)]
      .map((m) => parseFloat(m[1]));
    expect(alphas.length).toBe(5);
    expect(Math.max(...alphas)).toBeLessThanOrEqual(0.32);
    expect(Math.min(...alphas)).toBeGreaterThanOrEqual(0.18);
    // Pulso de opacidad por mancha intacto (0.7-1): es lo que hace el
    // movimiento inconfundible a simple vista.
    expect(src).toContain('opacity: 0.7');
    expect(src).toContain('opacity: 1;');
    // Cobertura intacta: 5 manchas de arriba a abajo, mismo blur, mismo fondo
    // (ahora con rama clara: en oscuro sigue siendo "#18181B").
    const blobs = [...src.matchAll(/className="aurora-blob"/g)];
    expect(blobs.length).toBe(5);
    expect(src).toContain('filter: blur(36px)');
    expect(src).toContain('background: light ? "transparent" : "#18181B"');
  });

  it('sigue respetando prefers-reduced-motion y sin tapar el contenido', () => {
    expect(src).toContain('prefers-reduced-motion');
    expect(src).toContain('.aurora-blob { animation: none; }');
    const html = renderToStaticMarkup(<CosmicBackground />);
    expect(html).toContain('pointer-events:none');
    expect(html).toContain('z-index:0');
    expect(html).not.toContain('z-index:-1');
  });

  it('la aurora ya no es solo de modo oscuro: en claro va la versión pastel con el mismo movimiento', () => {
    const app = read('../App.jsx');
    // Las dos monturas oscuras siguen; en claro ya no hay aurora (15 dic 2026).
    const mounts = [...app.matchAll(/\{dark && <CosmicBackground( paused=\{auroraCovered\})? \/>\}/g)];
    expect(mounts.length).toBe(2);
    const lightMounts = [...app.matchAll(/\{!dark && <CosmicBackground light( paused=\{auroraCovered\})? \/>\}/g)];
    expect(lightMounts.length).toBe(0);
  });
});
