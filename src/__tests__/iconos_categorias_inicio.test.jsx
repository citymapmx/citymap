import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Iconos de línea en las categorías del inicio, variante A (4 dic 2026,
// elección de Jonathan en `propuestas-iconos-categorias-inicio`): icono de
// 16 px a la izquierda del texto, mismo color que la palabra, mismo estilo
// que los de la barra inferior. Las 15 categorías reales en su orden
// (Explorar + las 14 activas de la base).
describe('categorías del inicio: iconos de línea variante A', () => {
  const icon = read('../components/ui/Icon.jsx');
  const hero = read('../components/home/HomeHero.jsx');

  it('Icon.jsx trae los 8 iconos nuevos de la maqueta A con sus rutas exactas', () => {
    const nuevos = {
      donut: 'M8.2 6.6l1.2 1',
      cocktail: 'M4.5 4h15l-7.5 8.5L4.5 4Z',
      wrench: 'M14.7 6.3a1 1 0 0 0 0 1.4',
      dumbbell: 'M6.8 12h10.4',
      cross: 'M10.5 3h3a.5.5',
      clapper: 'M20.2 6 3 11l-.9-2.4',
      umbrella: 'M22 12a10.06 10.06',
      bowl: 'M4.5 12a7.5 7.5',
    };
    for (const [name, d] of Object.entries(nuevos)) {
      expect(icon).toContain(`${name}:`);
      expect(icon).toContain(d);
    }
  });

  it('los 7 iconos que ya existían siguen en Icon.jsx, sin redibujar', () => {
    for (const name of ['compass:', 'utensils:', 'coffee:', 'bed:', '"shopping-bag":', 'pin:', 'trophy:']) {
      expect(icon).toContain(name);
    }
  });

  it('HomeHero mapea las 15 categorías (Explorar + 14 de la base) a su icono de línea', () => {
    expect(hero).toContain('CATEGORY_ICONS');
    const mapa = {
      "explorar: 'compass'": 1,
      "restaurantes: 'utensils'": 1,
      "cafeterias: 'coffee'": 1,
      "snacks: 'donut'": 1,
      "hospedaje: 'bed'": 1,
      "'antros y bares': 'cocktail'": 1,
      "servicios: 'wrench'": 1,
      "fitness: 'dumbbell'": 1,
      "salud: 'cross'": 1,
      "compras: 'shopping-bag'": 1,
      "ocio: 'clapper'": 1,
      "lugares: 'pin'": 1,
      "'unidad deportiva': 'trophy'": 1,
      "playa: 'umbrella'": 1,
      "foodies: 'bowl'": 1,
    };
    for (const entry of Object.keys(mapa)) {
      expect(hero).toContain(entry);
    }
  });

  it('la fila pinta el icono de 16 px a la izquierda del texto, mismo color que la palabra', () => {
    expect(hero).toContain("import Icon from '../ui/Icon.jsx'");
    expect(hero).toContain('<Icon name={categoryIcon(c.id)} size={16} />');
    // Sin color propio: hereda el color del enlace (activo/inactivo, claro/oscuro).
    expect(hero).not.toMatch(/<Icon name=\{categoryIcon\(c\.id\)\} size=\{16\} color=/);
    // El hueco entre icono y texto es el de la maqueta A (16 + 6).
    expect(hero).toContain('gap: 6');
  });

  it('la activa es píldora blanca dentro de la cápsula oscura (variante 3, 6 dic 2026) y la fila sigue desplazándose horizontal', () => {
    // El subrayado de 2 px se fue con la variante 3: la activa es una
    // píldora blanca #fff con texto en #131a24; las inactivas, blancas
    // al 60% sobre la cápsula #131a24.
    expect(hero).not.toContain('borderBottom');
    expect(hero).toContain('background: "#131a24"');
    expect(hero).toContain('background: isActive ? "#FFFFFF" : "transparent"');
    expect(hero).toContain('color: isActive ? "#131a24" : "#FFFFFF"');
    expect(hero).toContain('opacity: isActive ? 1 : 0.6');
    expect(hero).toContain('overflowX: "auto"');
    expect(hero).toContain('aria-current={isActive ? "page" : undefined}');
  });
});
