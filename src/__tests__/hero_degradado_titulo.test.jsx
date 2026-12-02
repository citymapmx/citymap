// Degradado del hero de ciudad (29 nov 2026, reporte de Jonathan con
// capturas de Tlaquepaque): el título se perdía con algunas fotos. Causa:
// el degradado sobre la foto se aclaraba justo en la banda del título —
// bajaba a rgba(0,0,0,0.20) al 45% — y sobre cielo/follaje claro el saludo
// blanco se diluía. Arreglo: degradado fuerte y parejo, sin aclararse en
// la zona del título (0.60 / 0.55 / 0.65, como el mockup aprobado).
// 2 dic 2026, Jonathan: el degradado debe ser negro ligero, ahorita es
// gris (el velo 0.55–0.65 sobre foto clara se veía gris; el azul marino
// en oscuro daba tinte gris-azulado). Nuevo: negro puro ligero y parejo
// (claro 0.48/0.40/0.48, oscuro 0.40/0.32/0.42) — sin bajar del 0.30 al
// 45%, que es lo que perdía el saludo en fotos claras.
// web-next no lleva este degradado (su HomeHero no tiene foto de ciudad),
// así que no hay espejo que aplicar.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

function gradientStops(src, marker) {
  // Hay dos degradados verticales: el CLARO (negro puro, 0.48 en el
  // 0%) y el OSCURO (negro puro translúcido, 0.32 en el 45%, para que
  // la aurora se vea detrás del hero). Se elige por marcador, no el
  // primero.
  const matches = [...src.matchAll(/"linear-gradient\(180deg,([^"]+)\)"/g)];
  const m = matches.find((x) => x[1].includes(marker));
  expect(m, `HomeHero debe tener el degradado vertical (${marker})`).toBeTruthy();
  return [...m[1].matchAll(/rgba\(\d+,\d+,\d+,([\d.]+)\)\s+(\d+)%/g)].map(([, alpha, pos]) => ({
    alpha: Number(alpha),
    pos: Number(pos),
  }));
}

describe('degradado del hero sobre la foto de ciudad', () => {
  const hero = read('../components/home/HomeHero.jsx');
  // En modo claro el degradado es negro ligero y parejo (2 dic 2026).
  const stops = gradientStops(hero, 'rgba(0,0,0,0.48)');

  it('no se aclara en la banda del título (0%–60%): alfa mínimo >= 0.4', () => {
    const inTitleBand = stops.filter((s) => s.pos <= 60);
    expect(inTitleBand.length).toBeGreaterThan(0);
    for (const s of inTitleBand) {
      expect(s.alpha).toBeGreaterThanOrEqual(0.4);
    }
  });

  it('el stop del 45% (el del bug, antes 0.20) es >= 0.4', () => {
    const mid = stops.find((s) => s.pos === 45);
    expect(mid).toBeDefined();
    expect(mid.alpha).toBeGreaterThanOrEqual(0.4);
  });

  it('sigue siendo un degradado vertical de 3 stops sobre la foto', () => {
    expect(stops).toHaveLength(3);
    expect(stops.map((s) => s.pos)).toEqual([0, 45, 100]);
  });

  it('en oscuro el degradado es negro puro translúcido (cristal): la aurora se ve detrás del hero', () => {
    const darkStops = gradientStops(hero, 'rgba(0,0,0,0.32)');
    expect(darkStops).toHaveLength(3);
    expect(darkStops.map((s) => s.pos)).toEqual([0, 45, 100]);
    // Translúcido para que la aurora se note (alfa < 0.5), pero con
    // suficiente oscurecido para que el saludo blanco se lea (alfa del
    // 45% por encima del 0.20 que lo perdía en fotos claras).
    for (const s of darkStops) {
      expect(s.alpha).toBeLessThan(0.5);
    }
    expect(darkStops.find((s) => s.pos === 45).alpha).toBeGreaterThanOrEqual(0.3);
    // Ya no hay azul marino (6,11,20): era lo que daba el tinte gris.
    expect(hero).not.toContain('rgba(6,11,20');
  });

  it('en oscuro hay degradado inferior que funde la foto con el fondo de la página (T.bg #18181B)', () => {
    // 29 nov 2026, Jonathan: en oscuro la foto terminaba de golpe con
    // un borde duro contra el fondo; en claro se funde a blanco. El
    // degradado inferior va de transparente a #18181B sólido en el
    // borde inferior, solo en oscuro y solo con foto.
    const fade = gradientStops(hero, 'rgba(24,24,27,0)');
    expect(fade).toHaveLength(3);
    expect(fade.map((s) => s.pos)).toEqual([0, 55, 100]);
    expect(fade[0].alpha).toBe(0);
    expect(fade[2].alpha).toBe(1);
    // Solo en oscuro: el degradado inferior va detrás de un `{dark &&`.
    expect(hero).toMatch(/\{dark && \(\s*<div[^>]*linear-gradient\(180deg, rgba\(24,24,27,0\)/);
  });
});
