import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Aurora en las tarjetas de negocios, variante B (4 dic 2026, elección de
// Jonathan en la página de propuestas `propuestas-aurora-tarjetas-negocios`):
// aurora más visible en todo el fondo de la tarjeta, fija (sin animar),
// solo en modo oscuro; el modo claro queda exactamente igual.
describe('tarjetas de negocios: aurora variante B en oscuro, fija', () => {
  const src = read('../components/cards/BusinessCard.jsx');
  const cosmic = read('../components/ui/CosmicBackground.jsx');

  it('la variante B existe con los 5 degradados exactos de la maqueta, mismos tonos y alfas que la aurora oscura del fondo', () => {
    expect(src).toContain('CARD_AURORA_B');
    // Los 5 rgba son los de la aurora oscura de CosmicBackground.jsx.
    const blobs = [
      'rgba(52, 211, 153, 0.3)',
      'rgba(56, 189, 248, 0.26)',
      'rgba(45, 212, 191, 0.2)',
      'rgba(52, 211, 153, 0.22)',
      'rgba(56, 189, 248, 0.2)',
    ];
    for (const b of blobs) {
      expect(src).toContain(b);
    }
    // La misma paleta de la aurora oscura del fondo: los mismos 3 tonos y
    // el mismo juego de alfas {0.30, 0.26, 0.20, 0.22, 0.20}. La maqueta B
    // reparte los alfas entre las manchas según su propio diseño (su 4ª
    // mancha verde lleva 0.22, en el fondo es la azul), así que aquí se
    // fija el juego completo, no el emparejamiento por mancha.
    for (const b of [
      'rgba(52,211,153,0.30)',
      'rgba(56,189,248,0.26)',
      'rgba(45,212,191,0.20)',
      'rgba(56,189,248,0.22)',
      'rgba(52,211,153,0.20)',
    ]) {
      expect(cosmic).toContain(b);
    }
    const def = src.split('const CARD_AURORA_B =')[1].split(';')[0];
    expect((def.match(/radial-gradient\(/g) || []).length).toBe(5);
  });

  it('solo en oscuro y solo en la variante compacta: un solo uso, con guarda dark', () => {
    expect(src).toContain('backgroundImage: dark ? CARD_AURORA_B : undefined');
    // Definición + un solo uso: destacado, featured y la tarjeta de lugar
    // personalizado no llevan aurora.
    expect((src.match(/CARD_AURORA_B/g) || []).length).toBe(2);
    const compact = src.split('variant === "compact"')[1].split('variant === "destacado"')[0];
    expect(compact).toContain('CARD_AURORA_B');
    const resto = src.split('variant === "destacado"')[1];
    expect(resto).not.toContain('CARD_AURORA_B');
  });

  it('fija, sin animación: ni keyframes ni referencia al movimiento de la aurora del fondo', () => {
    expect(src).not.toContain('auroraDrift');
    expect(src).not.toContain('@keyframes');
    const def = src.split('const CARD_AURORA_B =')[1].split(';')[0];
    expect(def).not.toContain('animation');
  });

  it('en claro no cambia nada: la raíz compacta sigue con fondo T.white y sin imagen', () => {
    const compact = src.split('variant === "compact"')[1].split('variant === "destacado"')[0];
    expect(compact).toContain('background: T.white,');
    expect(compact).toContain('backgroundImage: dark ? CARD_AURORA_B : undefined');
  });

  it('legibilidad: el texto principal mantiene contraste AA y el secundario no baja de 3:1 sobre la mezcla más fuerte', () => {
    // Cota conservadora: cada mancha a su alfa MÁXIMO (centro del
    // degradado) mezclada sobre el fondo oscuro de la tarjeta #1F1F1F.
    // En la tarjeta real el texto no está en el centro de ninguna mancha
    // (están en las esquinas y se desvanecen al 70%), así que el contraste
    // medido en píxeles es mayor que esta cota.
    const blend = (r, g, b, a) => {
      const base = 0x1f;
      return [a * r + (1 - a) * base, a * g + (1 - a) * base, a * b + (1 - a) * base];
    };
    const lum = ([r, g, b]) => {
      const f = (c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const contrast = (l1, l2) => (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const def = src.split('const CARD_AURORA_B =')[1].split(';')[0];
    const rgba = [...def.matchAll(/rgba\((\d+), (\d+), (\d+), ([0-9.]+)\)/g)]
      .map((m) => [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10), parseFloat(m[4])]);
    expect(rgba.length).toBe(5);
    // Texto principal en oscuro #F4F4F5 y secundario #A1A1AA (constants.js).
    const textLum = lum([0xf4, 0xf4, 0xf5]);
    const subLum = lum([0xa1, 0xa1, 0xaa]);
    for (const [r, g, b, a] of rgba) {
      const bgLum = lum(blend(r, g, b, a));
      expect(contrast(textLum, bgLum)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(subLum, bgLum)).toBeGreaterThanOrEqual(3.0);
    }
  });
});
