// Fondo del detalle del artículo (30 nov 2026, Jonathan: «se ve
// transparente el artículo, arregla eso»).
// Causa raíz: la #520 dejó la raíz del visor (`ExperienceViewer`,
// portal fixed zIndex 40) TRANSPARENTE en oscuro para que se viera la
// aurora, pero con la raíz transparente se veía la lista de Revista de
// atrás y todo se encimaba (título con las píldoras, tarjeta de reserva
// con la tarjeta de la lista, título repetido con «Galería»).
// Arreglo: la raíz lleva cristal oscuro en oscuro —
// `rgba(24,24,27,0.92)` + blur 20px: la lista queda totalmente oculta
// (el blur la deshace y el 0.92 la tapa) y la aurora apenas se insinúa
// detrás. En claro sigue con T.bg. La aurora en la LISTA de Revista
// (PR #524) se queda como está; este arreglo es solo del DETALLE.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('fondo del detalle del artículo en oscuro', () => {
  const viewer = read('../components/ExperienceViewer.jsx');
  const app = read('../App.jsx');

  it('la raíz del visor lleva cristal oscuro en oscuro (la lista de atrás queda oculta) y sigue con T.bg en claro', () => {
    expect(viewer).toContain('background: dark ? "rgba(24,24,27,0.92)" : T.bg');
  });

  it('la raíz tiene blur en oscuro para deshacer lo que queda detrás (con prefijo webkit para el WebView de iOS)', () => {
    expect(viewer).toContain('backdropFilter: dark ? "blur(20px) saturate(1.2)" : undefined');
    expect(viewer).toContain('WebkitBackdropFilter: dark ? "blur(20px) saturate(1.2)" : undefined');
  });

  it('la raíz ya NO es transparente en oscuro', () => {
    expect(viewer).not.toContain('background: dark ? "transparent" : T.bg, overflowY: "auto"');
  });

  it('la aurora sigue montada en la app en modo oscuro (es la que se insinúa detrás del cristal)', () => {
    expect(app).toContain('{dark && <CosmicBackground />}');
  });

  it('el héroe del detalle conserva su fondo opaco en oscuro (nunca deja ver la lista)', () => {
    expect(viewer).toContain('background: dark ? "#111" : "#000"');
  });

  it('la galería a pantalla completa sigue con fondo negro opaco', () => {
    expect(viewer).toContain('zIndex: 999999, background: "#000000"');
  });

  it('el cuerpo del artículo no tiene fondo propio que tape el cristal', () => {
    const body = viewer.indexOf('padding: "24px 20px 100px"');
    expect(body).toBeGreaterThan(-1);
    const block = viewer.slice(body, body + 120);
    expect(block).not.toContain('background');
  });
});
