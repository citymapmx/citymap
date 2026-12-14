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
// en marginTop 16) siguen intactos (38 hasta el 8 dic 2026, cuando se
// recortó a 16 por el hueco clima→buscador; ver el test nuevo).
// La variante 12 «Google Maps · Chips con Más» (6 dic 2026) REEMPLAZÓ
// a la 3: fila transparente sin cápsula (padding 6px 12px, gap 8;
// chip con padding "0 14px"), activa negra #111; el arreglo del
// hueco sigue intacto.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('espacio buscador → categorías del inicio', () => {
  const hero = read('../components/home/HomeHero.jsx');

  it('el buscador baja en modo no-búsqueda (marginTop 10 → 38 el 5 dic; 16 el 8 dic, ver abajo)', () => {
    // 11 dic 2026, barra superior sólida: con barra el margen en
    // búsqueda es 26 (el padding del hero ya creció el alto de la
    // barra, 50 px) y el buscador queda en la misma posición absoluta;
    // sin barra sigue 76. En no-búsqueda sigue 16.
    expect(hero).toContain('marginTop: dissolvingPhoto ? 10 : search ? (glassTopBar ? 26 : 76) : 16');
  });

  it('en modo búsqueda el buscador no cambia (sigue 76)', () => {
    // 11 dic 2026, barra superior sólida: con barra el margen en
    // búsqueda es 26 (el padding del hero ya creció el alto de la
    // barra, 50 px) y el buscador queda en la misma posición absoluta;
    // sin barra sigue 76. En no-búsqueda sigue 16.
    expect(hero).toContain('marginTop: dissolvingPhoto ? 10 : search ? (glassTopBar ? 26 : 76) : 16');
  });

  it('hueco clima→buscador (8 dic 2026, reporte de Jonathan, captura de Vancouver): 38 px era demasiado aire entre la línea «☀️ N°» y la píldora; con marginTop 16 queda en 16 px medidos a 390 px, y el hueco buscador→categorías queda en 39 px (el contenido ya supera el minHeight 228, que no se toca)', () => {
    // 11 dic 2026, barra superior sólida: con barra el margen en
    // búsqueda es 26 (el padding del hero ya creció el alto de la
    // barra, 50 px) y el buscador queda en la misma posición absoluta;
    // sin barra sigue 76. En no-búsqueda sigue 16.
    expect(hero).toContain('marginTop: dissolvingPhoto ? 10 : search ? (glassTopBar ? 26 : 76) : 16');
    expect(hero).toContain('search ? 228 : undefined');
  });

  it('el alto del hero sin foto ya no se reserva (14 dic 2026, compacto); en búsqueda sigue 228', () => {
    const m = hero.match(/ref=\{heroRef\} style=\{\{([\s\S]*?)\}\}>/);
    expect(m, 'el div del hero (ref={heroRef}) debe existir').toBeTruthy();
    expect(m[1]).toContain('search ? 228 : undefined');
    // 11 dic 2026, barra superior sólida: con barra el padding superior
    // crece el alto de la barra; sin barra es el de siempre.
    expect(hero).toContain('padding: dissolvingPhoto ? `calc(env(safe-area-inset-top, 0px) + ${HOME_TOP_BAR_HEIGHT}px) 0 0` : glassTopBar ? `calc(env(safe-area-inset-top, 0px) + ${HOME_TOP_BAR_HEIGHT + 10}px) 20px 20px` : "calc(env(safe-area-inset-top, 0px) + 10px) 20px 20px"');
  });

  it('la foto se disuelve solo abajo (84 px); la máscara larga queda en búsqueda', () => {
    expect(hero).toContain('calc(100% - ${HERO_PHOTO_DISSOLVE_HEIGHT}px)');
    expect(hero).toContain('"linear-gradient(180deg, #000 0%, #000 50%, transparent 100%)"');
  });

  it('la fila de categorías es la de chips de la variante 12 (6 dic 2026): sin cápsula, padding 6px 12px y chip con padding lateral', () => {
    // La variante 12 reemplazó a la 3: fila transparente sin cápsula
    // (padding "6px 12px", gap 8; chip con padding "0 14px"): el
    // arreglo del hueco del 5 dic sigue intacto — el hero sigue en
    // 228 y el buscador sigue en marginTop 16 (38 hasta el 8 dic 2026,
    // cuando se recortó por el hueco clima→buscador; tests de arriba).
    expect(hero).toContain('padding: "6px 12px"');
    expect(hero).toContain('padding: "0 14px"');
    expect(hero).toContain('<Icon name={categoryIcon(c.id)} size={16} />');
  });

  it('el tamaño del buscador no cambia: la píldora sigue en 40 px de alto', () => {
    const searchBar = read('../components/home/DebouncedSearchBar.jsx');
    expect(searchBar).toContain('minHeight: 40');
    expect(searchBar).toContain('borderRadius: 100');
  });
});
