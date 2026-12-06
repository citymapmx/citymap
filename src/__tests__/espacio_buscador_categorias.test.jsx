// Hueco entre el buscador del hero y la fila de categorías (5 dic 2026,
// Jonathan, captura en claro, Guadalajara): demasiado aire, se sentía un
// hueco vacío. Medido en el render real a 390 px (oscuro y claro, iguales):
//   - ANTES: 72,6 px del fondo de la píldora al tope de la fila de
//     categorías; 93,6 px hasta el icono/texto de la categoría.
//   - La causa: TODO el hueco era holgura del hero por debajo del
//     buscador. El hero mide 228 px por `minHeight: 228` (la #580 lo
//     hizo más alto para que el desvanecido terminara más abajo) y el
//     buscador terminaba en y≈155,4: 52,6 px de aire + 20 px de
//     padding-bottom del hero. La fila en sí solo aporta 8 px de
//     paddingTop + 10 px de padding del enlace.
//   - El arreglo NO recorta el alto del hero (eso acortaría el
//     desvanecido, cuya máscara 50%→100% es relativa al contenedor):
//     baja el buscador 28 px dentro del mismo hero
//     (`marginTop: 10` → `38` en modo no-búsqueda).
//   - DESPUÉS: 44,6 px del fondo de la píldora al tope de la fila
//     (−39%); el espacio que se mueve queda entre el subtítulo y el
//     buscador, sobre la foto.
// En modo búsqueda el buscador no cambia (sigue 76). La fila de
// categorías sí se tocó después: la variante 3 «Píldora flotante
// oscura» (6 dic 2026) cambió su geometría interna (cápsula #131a24,
// padding 5, gap 2; enlace con padding "0 12px") y quitó el
// subrayado por la píldora blanca de la activa; los iconos (#595),
// el scroll horizontal y el arreglo del hueco (hero 228, buscador
// en marginTop 38) siguen intactos.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('espacio buscador → categorías del inicio', () => {
  const hero = read('../components/home/HomeHero.jsx');

  it('el buscador baja 28 px en modo no-búsqueda (marginTop 10 → 38)', () => {
    expect(hero).toContain('marginTop: search ? 76 : 38');
  });

  it('en modo búsqueda el buscador no cambia (sigue 76)', () => {
    expect(hero).toContain('marginTop: search ? 76 : 38');
  });

  it('el alto del hero no se recorta: minHeight sigue en 228', () => {
    const m = hero.match(/ref=\{heroRef\} style=\{\{([^}]+)\}\}/);
    expect(m, 'el div del hero (ref={heroRef}) debe existir').toBeTruthy();
    expect(m[1]).toContain('minHeight: 228');
    expect(m[1]).toContain('padding: "calc(env(safe-area-inset-top, 0px) + 10px) 20px 20px"');
  });

  it('el desvanecido largo de la foto no se toca (máscara 50%→100%)', () => {
    expect(hero).toContain('maskImage: "linear-gradient(180deg, #000 0%, #000 50%, transparent 100%)"');
    expect(hero).toContain('WebkitMaskImage: "linear-gradient(180deg, #000 0%, #000 50%, transparent 100%)"');
  });

  it('la fila de categorías es la cápsula de la variante 3 (6 dic 2026): padding 5 y enlace con padding lateral', () => {
    // La variante 3 cambió la geometría interna de la fila (cápsula
    // #131a24, padding 5, gap 2; enlace con padding "0 12px"): el
    // arreglo del hueco del 5 dic sigue intacto — el hero sigue en
    // 228 y el buscador sigue en marginTop 38 (tests de arriba).
    expect(hero).toContain('padding: 5, gap: 2');
    expect(hero).toContain('padding: "0 12px"');
    expect(hero).toContain('<Icon name={categoryIcon(c.id)} size={16} />');
  });

  it('el tamaño del buscador no cambia: la píldora sigue en 40 px de alto', () => {
    const searchBar = read('../components/home/DebouncedSearchBar.jsx');
    expect(searchBar).toContain('minHeight: 40');
    expect(searchBar).toContain('borderRadius: 100');
  });
});
