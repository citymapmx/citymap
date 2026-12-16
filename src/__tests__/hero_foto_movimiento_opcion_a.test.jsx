import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Foto del héroe que se mueve suave, opción A (16 dic 2026, elección de
// Jonathan en las previews reales; corrigió que era A, no C): paneo/zoom
// lento sobre la foto de la ciudad, sin video ni brillo en tarjetas.
describe('hero de ciudad: foto con movimiento suave opción A', () => {
  const hero = read('../components/home/HomeHero.jsx');
  const css = read('../index.css');
  const cards = read('../components/cards/BusinessCard.jsx');

  it('la foto lleva la capa de movimiento dentro del parallax de scroll', () => {
    expect(hero).toContain('className="hero-photo-drift"');
    expect(hero).toContain('ref={bgDriftRef}');
    // El parallax existente sigue en el contenedor exterior.
    expect(hero).toContain('ref={bgImgRef}');
    expect(hero).toContain('progress * 22');
  });

  it('paneo/zoom lento en alternancia, solo transform, sin video', () => {
    expect(css).toContain('@keyframes hero-photo-drift');
    expect(css).toContain('animation: hero-photo-drift 18s ease-in-out infinite alternate;');
    expect(css).toContain('scale(1.04)');
    expect(css).toContain('scale(1.10)');
    expect(hero).not.toContain('<video');
  });

  it('se pausa fuera de pantalla y con el inicio en fondo', () => {
    expect(hero).toContain("bgDriftRef.current.style.animationPlayState = heroVisible ? '' : 'paused'");
    expect(hero).toContain('animationPlayState: isBackground ? "paused" : undefined');
  });

  it('con reducir movimiento no anima', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.hero-photo-drift \{ -webkit-animation: none; animation: none; \}/);
  });

  it('no es la opción C: las tarjetas no llevan brillo que sigue el dedo', () => {
    expect(cards).not.toContain('card-shine');
    expect(css).not.toContain('.card-shine-glow');
  });
});
