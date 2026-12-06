import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Barra de categorías del inicio, variante 3 «Píldora flotante oscura»
// (6 dic 2026, elección de Jonathan en `propuestas-barra-de-categorias`):
// una sola cápsula oscura #131a24, radio 999, padding 5 y sombra
// 0 6px 18px rgba(10,22,40,.25), flotando con 12 px de aire a cada lado;
// la activa es una píldora blanca #fff con texto e icono en #131a24;
// las inactivas van en blanco al 60%. Tokens exactos de la maqueta.
describe('barra de categorías: píldora flotante oscura (variante 3)', () => {
  const hero = read('../components/home/HomeHero.jsx');

  it('la cápsula lleva los tokens exactos de la maqueta', () => {
    expect(hero).toContain('background: "#131a24"');
    expect(hero).toContain('borderRadius: 999');
    expect(hero).toContain('boxShadow: "0 6px 18px rgba(10,22,40,0.25)"');
    // Padding 5 en la cápsula y gap 2 entre categorías (maqueta).
    expect(hero).toContain('padding: 5, gap: 2');
    // Aire de 12 px a cada lado y 2 px arriba/abajo (barwrap3).
    expect(hero).toContain('padding: "2px 12px"');
  });

  it('la activa es píldora blanca y las inactivas blancas al 60%', () => {
    expect(hero).toContain('background: isActive ? "#FFFFFF" : "transparent"');
    expect(hero).toContain('color: isActive ? "#131a24" : "#FFFFFF"');
    expect(hero).toContain('opacity: isActive ? 1 : 0.6');
    expect(hero).toContain('fontWeight: isActive ? 800 : 600');
    // Sin subrayado: la activa ya no se marca con borde inferior.
    expect(hero).not.toContain('borderBottom');
  });

  it('cada categoría es una píldora de 38 px con icono de 16 px + texto', () => {
    expect(hero).toContain('minHeight: 38');
    expect(hero).toContain('padding: "0 12px"');
    expect(hero).toContain('<Icon name={categoryIcon(c.id)} size={16} />');
    expect(hero).toContain('gap: 6');
    // Sin color propio en el icono: hereda el de la categoría.
    expect(hero).not.toMatch(/<Icon name=\{categoryIcon\(c\.id\)\} size=\{16\} color=/);
  });

  it('la fila se desplaza horizontal dentro de la cápsula y centra la activa al tocarla', () => {
    expect(hero).toContain('overflowX: "auto"');
    expect(hero).toContain("scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', inline: 'center', block: 'nearest' })");
  });

  it('sin velo scroll-fade-x: su máscara fundiría el borde de la cápsula', () => {
    expect(hero).not.toContain('home-category-track scroll-fade-x');
    expect(hero).toContain('className="home-category-track"');
  });

  it('el esqueleto de carga son píldoras claras dentro de la cápsula oscura', () => {
    expect(hero).toContain('<Sk key={i} w={76} h={38} r={999} dark');
  });
});
