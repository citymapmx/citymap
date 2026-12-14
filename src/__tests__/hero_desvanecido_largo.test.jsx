// Desvanecido largo del hero (3 dic 2026, variante C elegida por
// Jonathan: «que la foto se desvanezca y se fusione con el fondo»).
// La foto de la ciudad se pierde poco a poco desde la mitad del hero
// hacia abajo, sin borde duro. Se hace con `mask-image` sobre TODA la
// capa de la foto (imagen + velo): la máscara lleva la capa a
// transparente al 100% y lo que se ve abajo es el fondo REAL de cada
// modo (claro: blanco del body `--bg: #fff`; oscuro: base `#060B14` de
// `CosmicBackground` + aurora), así que el fundido termina exacto en
// los dos modos sin hardcodear un color.
// OJO (verificado en código, 3 dic 2026): los valores de la página de
// propuestas (`#eef1f5` / `#0a111e`) NO existen en el código — un
// degradado pintado a esos colores dejaría un salto visible en el
// borde. Por eso el test prohíbe esos literales en HomeHero.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

function maskStops(src, prop) {
  // 11 dic 2026: la máscara larga es el fallback de búsqueda; la
  // disolución corta (84 px desde el 14 dic 2026) va primero.
  const re = new RegExp(`${prop}: dissolvingPhoto \\? [^:]+ : "linear-gradient\\(180deg,([^"]+)\\)"`);
  const m = src.match(re);
  expect(m, `HomeHero debe tener ${prop} con el desvanecido largo`).toBeTruthy();
  return [...m[1].matchAll(/(#000|transparent|rgba\([^)]+\))\s+(\d+)%/g)].map(([, color, pos]) => ({
    color,
    pos: Number(pos),
  }));
}

describe('desvanecido de la foto del hero (84 px; largo solo en búsqueda)', () => {
  const hero = read('../components/home/HomeHero.jsx');

  it('la capa de la foto lleva mask-image con el fundido largo (opaca hasta el 50%, transparente al 100%)', () => {
    const stops = maskStops(hero, 'maskImage');
    expect(stops.map((s) => s.pos)).toEqual([0, 50, 100]);
    expect(stops[0].color).toBe('#000');
    expect(stops[1].color).toBe('#000');
    expect(stops[2].color).toBe('transparent');
  });

  it('también lleva -webkit-mask-image (iOS Safari no aplica mask-image sin prefijo)', () => {
    const stops = maskStops(hero, 'WebkitMaskImage');
    expect(stops.map((s) => s.pos)).toEqual([0, 50, 100]);
    expect(stops[2].color).toBe('transparent');
  });

  it('la máscara no está condicionada al modo: funde en claro Y en oscuro', () => {
    // La máscara vive en el contenedor compartido de la foto (el
    // `aria-hidden` con `inset: 0`), no detrás de un `{dark &&`.
    expect(hero).not.toMatch(/\{dark && \([\s\S]{0,400}?maskImage/);
    expect(hero).not.toMatch(/\{!dark && \([\s\S]{0,400}?maskImage/);
  });

  it('el fundido viejo de 80 px solo en oscuro (a #18181B) ya no existe', () => {
    // Lo sustituye la máscara en ambos modos; el #18181B ya no era el
    // fondo real desde la #575 (contenedores transparentes, detrás
    // #060B14 + aurora en oscuro) y dejaba un salto en el borde.
    expect(hero).not.toContain('rgba(24,24,27');
    expect(hero).not.toContain('height: 80');
  });

  it('los colores de la página de propuestas NO están hardcodeados (no existen en el código)', () => {
    // Se mira el código sin comentarios: el comentario del cambio
    // menciona esos valores solo para explicar por qué NO se usan.
    const code = hero.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    expect(code.toLowerCase()).not.toContain('#eef1f5');
    expect(code.toLowerCase()).not.toContain('#0a111e');
  });

  it('el velo anterior solo queda fuera del diseño nuevo (búsqueda o sin barra sólida)', () => {
    expect(hero).toContain('{!dissolvingPhoto && (');
    expect(hero).toContain('rgba(0,0,0,0.48) 0%, rgba(0,0,0,0.40) 45%, rgba(0,0,0,0.48) 100%');
    expect(hero).toContain('rgba(0,0,0,0.40) 0%, rgba(0,0,0,0.32) 45%, rgba(0,0,0,0.42) 100%');
  });

  it('la foto sigue con cover y el marco 24% más alto del parallax (foto compacta de 210 px)', () => {
    expect(hero).toContain('objectFit: "cover"');
    expect(hero).toContain('height: "124%"');
  });
});
