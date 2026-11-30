// Aurora en los artículos (29 nov 2026, Jonathan: «En el modo oscuro
// también debe tener el fondo de aurora los artículos»).
// Causa raíz: `CosmicBackground` es fixed con zIndex 0 detrás de todo,
// pero el detalle del artículo (`ExperienceViewer`) es un portal fixed
// con zIndex 40 y fondo OPACO `T.bg` (#18181B en oscuro): tapaba la
// aurora por completo — mismo patrón que la #512, pero aquí la capa
// opaca era el propio visor.
// Arreglo: la raíz del visor es transparente en oscuro (la aurora de la
// app se ve detrás, igual que en el resto de la app) y sigue con T.bg
// en claro. El cuerpo del artículo no tiene fondo propio y las tarjetas
// conservan sus fondos translúcidos, así que sigue legible.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('aurora en el detalle del artículo', () => {
  const viewer = read('../components/ExperienceViewer.jsx');
  const app = read('../App.jsx');

  it('la raíz del visor es transparente en oscuro (la aurora se ve detrás) y sigue con T.bg en claro', () => {
    expect(viewer).toContain('background: dark ? "transparent" : T.bg, overflowY: "auto"');
  });

  it('la raíz ya no pinta un fondo opaco que tape la aurora', () => {
    expect(viewer).not.toContain('zIndex: 40, background: T.bg, overflowY: "auto"');
  });

  it('la aurora sigue montada en la app en modo oscuro (es la que se ve detrás del artículo)', () => {
    expect(app).toContain('{dark && <CosmicBackground />}');
  });

  it('el cuerpo del artículo no tiene fondo propio que tape la aurora', () => {
    const body = viewer.indexOf('padding: "24px 20px 100px"');
    expect(body).toBeGreaterThan(-1);
    const block = viewer.slice(body, body + 120);
    expect(block).not.toContain('background');
  });
});
