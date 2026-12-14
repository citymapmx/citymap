// Foto del hero más alta (3 dic 2026, Jonathan: «aumenta la altura de
// la foto de las ciudades para que el desvanecido termine más abajo»).
// La #580 puso el desvanecido largo con `mask-image` (opaco hasta el
// 50%, transparente al 100%) sobre la capa de la foto; el final del
// fundido es el pie del hero, así que al hacer el hero más alto el
// fundido termina más abajo en pantalla. Medido en la verificación real
// de la #580: el hero mide ~175 px a 390 px por contenido; con
// `minHeight: 228` crece un 30% y el fundido termina en y≈228.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('foto del hero más alta (desvanecido termina más abajo)', () => {
  const hero = read('../components/home/HomeHero.jsx');

  it('sin foto no se reserva alto (14 dic 2026, compacto) y en búsqueda queda 228; con foto reserva barra + 210', () => {
    const m = hero.match(/ref=\{heroRef\} style=\{\{([\s\S]*?)\}\}>/);
    expect(m, 'el div del hero (ref={heroRef}) debe existir').toBeTruthy();
    expect(m[1]).toContain('HOME_TOP_BAR_HEIGHT + HERO_PHOTO_HEIGHT');
    expect(m[1]).toContain('search ? 228 : undefined');
  });

  it('es un mínimo, no una altura fija: el contenido puede crecer y el safe-area grande ya lo alarga', () => {
    const m = hero.match(/ref=\{heroRef\} style=\{\{([\s\S]*?)\}\}>/);
    expect(m[1]).not.toMatch(/(^|,\s*)height: 228/);
    // 11 dic 2026, barra superior sólida: con barra el padding superior
    // crece el alto de la barra; sin barra es el de siempre.
    expect(hero).toContain('padding: dissolvingPhoto ? `calc(env(safe-area-inset-top, 0px) + ${HOME_TOP_BAR_HEIGHT}px) 0 0` : glassTopBar ? `calc(env(safe-area-inset-top, 0px) + ${HOME_TOP_BAR_HEIGHT + 10}px) 20px 20px` : "calc(env(safe-area-inset-top, 0px) + 10px) 20px 20px"');
  });

  it('la foto solo se disuelve en los últimos 84 px; la máscara larga queda para búsqueda', () => {
    expect(hero).toContain('maskImage: dissolvingPhoto ? `linear-gradient(180deg, #000 0%, #000 calc(100% - ${HERO_PHOTO_DISSOLVE_HEIGHT}px), transparent 100%)` : "linear-gradient(180deg, #000 0%, #000 50%, transparent 100%)"');
    expect(hero).toContain('WebkitMaskImage: dissolvingPhoto ? `linear-gradient(180deg, #000 0%, #000 calc(100% - ${HERO_PHOTO_DISSOLVE_HEIGHT}px), transparent 100%)` : "linear-gradient(180deg, #000 0%, #000 50%, transparent 100%)"');
  });

  it('el marco del parallax es 24% más alto que la foto compacta (sin hueco al moverla)', () => {
    expect(hero).toContain('height: "124%"');
    expect(hero).toContain('objectFit: "cover"');
  });

  it('el buscador bajó 28 px dentro del hero (5 dic 2026: hueco buscador→categorías de 72,6 a 44,6 px); el alto y el desvanecido no se tocan. El 8 dic 2026 el marginTop pasó de 38 a 16 por el hueco clima→buscador (38 px de aire entre «☀️ N°» y la píldora)', () => {
    // 11 dic 2026, barra superior sólida: con barra el margen en
    // búsqueda es 26 (el padding del hero ya creció el alto de la
    // barra, 50 px) y el buscador queda en la misma posición absoluta;
    // sin barra sigue 76. En no-búsqueda sigue 16.
    expect(hero).toContain('marginTop: dissolvingPhoto ? 10 : search ? (glassTopBar ? 26 : 76) : 16');
  });
});
