import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import CosmicBackground from '../components/ui/CosmicBackground.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Fondo con aurora en TODO el fondo (29 nov 2026, cambio de alcance de
// Jonathan: «La aurora es todo el fondo»): reemplaza las bolitas que subían
// por manchas de verde y azul repartidas de arriba a abajo, que se note
// bien y se mueva con flujo ondulante visible (29 nov, «Sí, que se mueva
// más»: antes era un vaivén de ±4% en 32-44 s y casi no se notaba).
// 29 nov 20:09 Jonathan: «se queda fijo los colores» — el paquete nuevo
// SÍ estaba en vivo, pero trasladar un degradado suave apenas se percibe:
// se agregó pulso de opacidad por mancha para que el movimiento sea
// inconfundible a simple vista. La barra superior solo aparece al bajar
// (29 nov, «la barra solo debe aparecer si bajo la página»): el cristal
// siempre de la #514 se veía arriba como una banda gris manchada sobre el
// hero; arriba del todo la barra es transparente y el hero se ve limpio,
// y al bajar sale con cristal en oscuro (y sólido en claro). El logo de
// la barra en oscuro va invertido a blanco (/citymap.mx.png es negro).
// Solo en modo oscuro.
//
// CAUSA RAÍZ de que no se viera nada (verificada 29 nov en navegador limpio,
// sin caché): la capa tenía zIndex: -1. Con zIndex negativo, el orden de
// pintado de CSS pone la capa DEBAJO del fondo opaco del body (index.css:
// html, body { background-color: var(--bg) }, #16171d en oscuro), así que
// la aurora se pintaba pero quedaba tapada por completo por el fondo de la
// página. No era caché ni intensidad. El arreglo es zIndex: 0: la capa
// queda por encima del fondo de la página y por debajo del contenido (el
// contenedor de la app es position: relative y va después en el árbol).
describe('fondo con aurora en todo el fondo', () => {
  const src = read('../components/ui/CosmicBackground.jsx');

  it('ya no hay bolitas que suben', () => {
    expect(src).not.toContain('stardustParticles');
    expect(src).not.toContain('stardustFloat');
    expect(src).not.toContain('stardust');
    expect(src).not.toContain('translateY(20vh)');
    expect(src).not.toContain('translateY(-80vh)');
  });

  it('la capa ya NO va con zIndex negativo: queda por encima del fondo de la página', () => {
    // Se comprueba el HTML renderizado (no la fuente, que menciona el
    // zIndex viejo en el comentario que documenta la causa raíz): el
    // zIndex -1 es lo que la dejaba tapada por el fondo opaco del body.
    const html = renderToStaticMarkup(<CosmicBackground />);
    expect(html).not.toContain('z-index:-1');
    expect(html).toContain('z-index:0');
    // La capa sigue sin bloquear toques.
    expect(src).toContain('pointerEvents: "none"');
    // El fondo del body sigue existiendo (no se quitó para "arreglarlo"):
    // el arreglo es el zIndex, no quitar el fondo de la página.
    const css = read('../index.css');
    expect(css).toContain('background-color: var(--bg)');
  });

  it('la aurora cubre TODO el fondo, no solo la banda superior', () => {
    expect(src).toContain('auroraDrift');
    expect(src).toContain('aurora-blob');
    // Ya no hay banda del 35% ni máscara que la disuelva hacia abajo.
    expect(src).not.toContain('height: "35%"');
    expect(src).not.toContain('maskImage');
    // 5 manchas repartidas de arriba a abajo (arriba, centro y abajo).
    const blobs = [...src.matchAll(/className="aurora-blob"/g)];
    expect(blobs.length).toBeGreaterThanOrEqual(5);
    const tops = [...src.matchAll(/top: "(-?\d+)%"/g)].map((m) => parseInt(m[1], 10));
    expect(Math.min(...tops)).toBeLessThanOrEqual(0);
    expect(Math.max(...tops)).toBeGreaterThanOrEqual(60);
  });

  it('se nota bien: verde y azul con opacidad claramente visible (0.20–0.30) EN LA RAMA OSCURA', () => {
    expect(src).toContain('rgba(52,211,153,');
    expect(src).toContain('rgba(56,189,248,');
    // Solo la rama oscura (la segunda del ternario `light ? ... : ...`):
    // la clara lleva alfas 0.46-0.55 desde el bug del 3 dic 2026
    // (con 0.22-0.30 el tinte sobre blanco era ΔRGB ≈ 5, invisible),
    // así que el tope 0.32 solo aplica a la oscura.
    const darkAlphas = [...src.matchAll(/: "radial-gradient\(ellipse, rgba\(\d+,\d+,\d+,([0-9.]+)\)/g)]
      .map((m) => parseFloat(m[1]));
    expect(darkAlphas.length).toBe(5);
    // Suficiente para verse en el teléfono, sin pasarse a chillón.
    expect(Math.max(...darkAlphas)).toBeLessThanOrEqual(0.32);
    expect(Math.min(...darkAlphas)).toBeGreaterThanOrEqual(0.18);
  });

  it('se mueve bien: flujo ondulante visible con pulso de opacidad, ciclos de 8-10 s (variante B, 3 dic 2026)', () => {
    // Dos keyframes con varios pasos por ciclo (no un simple ir y venir
    // de 2 pasos): el bucle cierra sin salto (0% y 100% coinciden).
    expect(src).toContain('@keyframes auroraDrift {');
    expect(src).toContain('@keyframes auroraDriftAlt {');
    expect(src).toContain('25% {');
    expect(src).toContain('50% {');
    expect(src).toContain('75% {');
    // Recorrido amplio de lado a lado (±20%, variante B 3 dic 2026:
    // antes ±13%) con leve inclinación, no el vaivén tímido de ±4%.
    expect(src).toMatch(/translateX\(-20%\)/);
    expect(src).toMatch(/translateX\(20%\)/);
    expect(src).toContain('skewX(');
    // Pulso de opacidad por mancha: trasladar un degradado suave y
    // borroso apenas se percibe; el brillo que sube y baja (0.7-1) sí
    // se nota a simple vista (29 nov 20:09: «se queda fijo los colores»).
    expect(src).toContain('opacity: 0.7');
    expect(src).toContain('opacity: 1;');
    const durations = [...src.matchAll(/auroraDrift(?:Alt)? (\d+)s/g)].map((m) => parseInt(m[1], 10));
    expect(durations.length).toBeGreaterThanOrEqual(5);
    // Variante B (3 dic 2026, elección de Jonathan: «más movimiento»):
    // claramente más rápido que los 11-15 s de antes, sin ser frenético.
    expect(Math.min(...durations)).toBeGreaterThanOrEqual(8);
    expect(Math.max(...durations)).toBeLessThanOrEqual(10);
    // No todas se mueven igual: hay variación entre manchas.
    expect(new Set(durations).size).toBeGreaterThan(1);
  });

  it('la barra superior solo aparece al bajar fuera del inicio; en el inicio es sólida desde arriba', () => {
    const app = read('../App.jsx');
    // 29 nov 2026, Jonathan: «la barra solo debe aparecer si bajo la
    // página» — el cristal siempre de la #514 se veía arriba como una
    // banda gris manchada sobre el hero. Fuera del inicio sigue así:
    // arriba transparente, sin blur y sin borde, y al bajar cristal en
    // oscuro y sólido en claro. 11 dic 2026, Jonathan eligió «La a y b
    // para claro y oscuro»: en el inicio de ciudad con foto
    // (onCityHero) la barra es sólida desde el primer momento — blanca
    // en claro, #141416 en oscuro — porque los botones blancos sobre
    // fotos claras no se veían, igual arriba y al bajar, sin blur.
    expect(app).toContain('background: onCityHero ? solidHomeTopBarBackground(dark, T.bg) : scrolled ? (dark ? "rgba(6,11,20,0.82)" : T.bg) : "transparent"');
    expect(app).toContain('backdropFilter: (!onCityHero && dark && scrolled) ? "blur(8px) saturate(1.2)" : "none"');
    expect(app).toContain('WebkitBackdropFilter: (!onCityHero && dark && scrolled) ? "blur(8px) saturate(1.2)" : "none"');
    expect(app).toContain('borderBottom: (scrolled || onCityHero) ? (dark ? "1px solid rgba(255,255,255,0.10)" : "1px solid rgba(0,0,0,0.05)") : "1px solid transparent"');
    // Ya no hay cristal siempre en oscuro (esa era la banda manchada).
    expect(app).not.toContain('background: dark ? "rgba(6,11,20,0.45)"');
    // Transición suave al aparecer (sin salto brusco).
    expect(app).toContain('transition: "all 0.3s ease"');
    // Fuera del inicio, en claro sigue como antes: sólido al bajar,
    // transparente arriba.
    expect(app).toContain('scrolled ? (dark ? "rgba(6,11,20,0.82)" : T.bg) : "transparent"');
  });

  it('el logo de la barra se ve al bajar en los dos modos (en oscuro invertido a blanco)', () => {
    const app = read('../App.jsx');
    // El logo del centro aparece al bajar (opacity/translateY con
    // scrolled) y en el inicio se ve desde arriba dentro de la barra
    // sólida (11 dic 2026), sin duplicar el del hero.
    expect(app).toContain('opacity: (scrolled || onCityHero) ? 1 : 0');
    // /citymap.mx.png es NEGRO: en oscuro sin invertirlo quedaba invisible
    // sobre el cristal oscuro (captura de Jonathan 29 nov: barra en oscuro
    // sin logo). Mismo patrón que el logo del hero.
    expect(app).toContain('brightness(0) invert(1)');
    // En claro sigue negro sobre la barra blanca.
    expect(app).toContain('"brightness(0)"');
  });

  it('el buscador también es cristal estilo iOS: la foto de la ciudad se ve a través, en claro y en oscuro', () => {
    // El fondo visible del buscador es .hero-search-magic-inner (el input
    // es transparente): el blur(24px) ya estaba, pero con el fondo sólido
    // (#2D2D31 / #F8FAFC) no se notaba nada y tapaba la foto del hero.
    // 29 nov 2026, Jonathan: el buscador también con efecto vidrio.
    // 2 dic 2026, Jonathan: el del hero es NEGRO con cristal, como el
    // buscador del selector de ciudad; el del inicio global
    // (GlobalHomeView) NO se toca y sigue como estaba. El dado de al lado
    // no se toca. 3 dic 2026, Jonathan eligió la variante D de
    // `propuestas-buscador-glass`: el hero pasa a vidrio con tinte
    // celeste/aurora por modo; el muro sigue como estaba.
    // 4 dic 2026, Jonathan eligió C+A de
    // `propuestas-buscador-modo-claro` para el modo CLARO del hero:
    // píldora blanca sólida #FFFFFF (sin degradado ni desenfoque),
    // borde 1.5px #C7D6F5, textos oscuros; el modo OSCURO queda con
    // la D (degradado con tinte + blur). El muro sigue como estaba.
    const checkGlass = (file, { blackOnly }) => {
      const src = read(file);
      // La regla tiene interpolaciones ${...} con llaves, así que no se
      // puede recortar con [^}]+: se toma una ventana tras el selector
      // (2000: el comentario de la regla del hero es largo y el borde
      // va al final).
      const at = src.indexOf('.hero-search-magic-inner {');
      expect(at, `${file} debe tener .hero-search-magic-inner`).toBeGreaterThanOrEqual(0);
      const block = src.slice(at, at + 2000);
      if (blackOnly) {
        // Hero: variante D en oscuro (degradado con tinte celeste →
        // violeta) y C+A en claro (blanco sólido #FFFFFF, sin
        // degradado ni desenfoque), no el cristal negro anterior.
        expect(block).toContain('rgba(56,150,255,0.45)');
        expect(block).toContain("'#FFFFFF'");
        expect(block).not.toContain('rgba(125,199,255,0.48)');
        expect(block).not.toContain('rgba(45,45,49,0.55)');
        expect(block).not.toContain('rgba(255,255,255,0.55)');
        expect(block).toContain("1px solid rgba(147,197,253,0.38)");
        expect(block).toContain("1.5px solid #C7D6F5");
        expect(src).toContain("color: ${dark ? '#FFFFFF' : '#111827'} !important;");
      } else {
        // Translúcido (no sólido): la foto se ve a través.
        expect(block).toContain('rgba(45,45,49,0.82)');
        expect(block).toContain('rgba(255,255,255,0.82)');
        expect(src).toContain("color: ${dark ? '#F4F4F5' : '#111'} !important;");
      }
      expect(block).not.toContain('#2D2D31');
      expect(block).not.toContain('#F8FAFC');
      // Blur de cristal (con prefijo para iOS Safari): en el hero
      // solo vive en oscuro (en claro la píldora es blanca sólida,
      // C+A); en el muro, en los dos modos.
      if (blackOnly) {
        expect(block).toContain("backdrop-filter: ${dark ? 'blur(8px) saturate(140%)' : 'none'}");
        expect(block).toContain("-webkit-backdrop-filter: ${dark ? 'blur(8px) saturate(140%)' : 'none'}");
      } else {
        expect(block).toContain('backdrop-filter: blur(8px)');
        expect(block).toContain('-webkit-backdrop-filter: blur(8px)');
      }
      // El input sigue transparente (el cristal es la capa de atrás).
      expect(src).toContain("background: transparent !important;");
    };
    checkGlass('../components/home/HomeHero.jsx', { blackOnly: true });
    checkGlass('../views/GlobalHomeView.jsx', { blackOnly: false });
  });

  it('el hero en oscuro es translúcido (no gris sólido): la aurora se ve detrás del logo y del saludo', () => {
    const hero = read('../components/home/HomeHero.jsx');
    // Overlay del hero en oscuro: negro puro ligero 0.40/0.32/0.42
    // (2 dic 2026, Jonathan: degradado negro ligero, el azul marino
    // daba tinte gris) — la aurora se ve a través cuando la foto no
    // carga, y el texto blanco sigue legible (por encima del 0.20 que
    // perdía el saludo en fotos claras).
    expect(hero).toContain('rgba(0,0,0,0.40)');
    expect(hero).toContain('rgba(0,0,0,0.32)');
    expect(hero).toContain('rgba(0,0,0,0.42)');
    expect(hero).not.toContain('rgba(6,11,20');
    // En modo claro el degradado es negro ligero (legibilidad sobre fotos).
    expect(hero).toContain('rgba(0,0,0,0.48)');
    expect(hero).toContain('rgba(0,0,0,0.40)');
    // 11 dic 2026: ese velo ya no lava la foto del inicio; solo queda
    // en búsqueda o fuera de la condición de barra sólida.
    expect(hero).toContain('{!dissolvingPhoto && (');
  });

  it('respeta prefers-reduced-motion y no tapa el contenido', () => {
    expect(src).toContain('prefers-reduced-motion');
    expect(src).toContain('animation: none');
    expect(src).toContain('pointerEvents: "none"');
  });

  it('se pinta con la base oscura y App.jsx lo sigue montando en oscuro', () => {
    const html = renderToStaticMarkup(<CosmicBackground />);
    expect(html).toContain('aurora-blob');
    expect(html).toContain('#060B14');
    const app = read('../App.jsx');
    expect(app).toContain('{dark && <CosmicBackground />}');
    // El contenedor de la app es transparente en ambos modos (la aurora
    // se ve a través de él) y position: relative después de la capa de
    // aurora en el árbol, así que el contenido queda por encima de la
    // aurora. En claro es igual que en oscuro desde la aurora clara
    // (3 dic 2026): antes era `dark ? "transparent" : T.bg`, y T.bg en
    // claro (#FFFFFF) es igual al --bg del body (#fff).
    expect(app).toContain('background: "transparent"');
  });

  // La #509 solo revisaba CosmicBackground.jsx y dejó pasar la segunda capa
  // de bolitas duplicada en App.jsx (FloatingParticles, zIndex 0, por encima
  // de la aurora en zIndex -1): Jonathan seguía viendo los puntitos por
  // toda la pantalla y la aurora no se notaba. Esta prueba cierra ese hueco.
  it('App.jsx ya no tiene la capa duplicada de bolitas que suben', () => {
    const app = read('../App.jsx');
    expect(app).not.toContain('stardustParticles');
    expect(app).not.toContain('stardustFloat');
    expect(app).not.toContain('FloatingParticles');
    expect(app).not.toContain('.stardust');
    expect(app).not.toContain('stardust');
    // La aurora (CosmicBackground) sigue siendo el único fondo en oscuro.
    expect(app).toContain('{dark && <CosmicBackground />}');
  });
});
