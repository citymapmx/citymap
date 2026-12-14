import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { assertCanvasNotBlank } from '../lib/shareCard.js';

// ── Compartir un evento deportivo en iOS sacaba pantallas de carga
// y salía del evento (14 dic 2026, Jonathan) ──
// Causas encontradas:
// 1. Blur de pantalla completa SOLO en iOS: el 11 dic se quitó
//    backdropFilter de las hojas Compartir pero quedó
//    WebkitBackdropFilter, que es el que usa Safari/WKWebView.
//    Blur sobre modal + mapa/inicio keep-alive + 3 plantillas de
//    1080 px del carrusel = presión de memoria/GPU en iPhone.
// 2. La hoja del evento era React.lazy sin boundary local: un
//    chunk fallido tras un despliegue (promesa rechazada guardada
//    para siempre) tiraba al boundary GLOBAL, que reintentaba con
//    pantallas de carga y recargaba la app, perdiendo el evento.
//    La hoja de negocios en DetailView ya tenía boundary local.
// 3. assertCanvasNotBlank leía el lienzo entero (1080×1920,
//    ~8 MB) justo al compartir.

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('compartir deportivo en iOS no saca del evento', () => {
  it('ninguna hoja Compartir lleva blur de pantalla completa (ni -webkit-)', () => {
    for (const rel of [
      '../components/EventShareCardSheet.jsx',
      '../components/ShareCardSheet.jsx',
      '../components/ExperienceShareCardSheet.jsx',
    ]) {
      const src = read(rel);
      expect(src).not.toContain('WebkitBackdropFilter:');
      expect(src).not.toContain('backdropFilter:');
    }
  });

  it('la hoja del evento es lazyWithTimeout, con preload y boundary local', () => {
    const modal = read('../components/modals/EventDetailModal.jsx');
    expect(modal).toContain(
      "const EventShareCardSheet = lazyWithTimeout(() => import('../EventShareCardSheet.jsx'));",
    );
    expect(modal).not.toContain('lazy(() => import');
    expect(modal).toContain('EventShareCardSheet.preload()');
    const sheetAt = modal.indexOf('<EventShareCardSheet');
    const boundaryAt = modal.lastIndexOf('<ErrorBoundary autoRetry={false}>', sheetAt);
    expect(boundaryAt).toBeGreaterThan(-1);
    expect(boundaryAt).toBeLessThan(sheetAt);
  });

  it('assertCanvasNotBlank muestrea una franja, no el lienzo entero', () => {
    const calls = [];
    const canvas = {
      width: 1080,
      height: 1920,
      getContext: () => ({
        getImageData: (x, y, w, h) => {
          calls.push([x, y, w, h]);
          const data = new Uint8ClampedArray(w * h * 4);
          data[3] = 255;
          return { data };
        },
      }),
    };
    expect(() => assertCanvasNotBlank(canvas)).not.toThrow();
    expect(calls).toHaveLength(1);
    expect(calls[0][3]).toBeLessThanOrEqual(64);
    expect(calls[0][1]).toBeGreaterThan(0);
  });

  it('assertCanvasNotBlank sigue rechazando un lienzo en blanco', () => {
    const canvas = {
      width: 1080,
      height: 1350,
      getContext: () => ({
        getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      }),
    };
    expect(() => assertCanvasNotBlank(canvas)).toThrow('blank-canvas');
  });
});
