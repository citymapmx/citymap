import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Tarjeta compacta de navegación sin la fila «A 6.3 km en línea recta»
// (1 dic 2026, Jonathan eligió la opción A con captura navegando a
// Tía Martina Tlaquepaque): la tarjeta se acorta una fila; en
// navegación lo que importa es la distancia por ruta, que sigue en
// la propia tarjeta y en la barra inferior. Solo se quita la fila de
// la compacta: el respaldo de Directions y la fila «de ti» de la
// tarjeta de servicio se quedan.
describe('tarjeta compacta sin línea recta (1 dic 2026)', () => {
  const mapSrc = read('../views/MapView.jsx');
  // Tarjeta compacta de navegación: del comentario a la barra inferior
  // (mismo corte que tarjeta_pin_6_cambios.test.jsx).
  const nav = mapSrc.slice(mapSrc.indexOf('Tarjeta compacta de navegación'), mapSrc.indexOf('Barra inferior — Estado 1'));

  it('la compacta ya no trae la fila «A … en línea recta»', () => {
    expect(nav).not.toContain('en línea recta');
    // Tampoco queda el icono pin que solo acompañaba a esa fila.
    expect(nav).not.toContain('A {(() => { const d = getKm');
  });

  it('la compacta sigue con logo, nombre, píldoras + bocina y chevron (el resumen se quitó el 2 dic 2026)', () => {
    expect(nav).toContain('width: 44, height: 44, borderRadius: 12');
    expect(nav).toContain('routeControls(false, (');
    expect(nav).toContain('aria-label="Desplegar tarjeta"');
    expect(nav).toContain('navManeuverSection');
    // El resumen de ruta («8.1 km • 1 h 55 min») ya no está en la
    // tarjeta (2 dic 2026, Jonathan): la distancia por ruta y el
    // tiempo del modo viven solo en la barra inferior. La plantilla
    // combinada ya no existe en el fuente.
    expect(mapSrc).not.toContain('${formatRouteDistance(routeInfo.distanceMeters)} • ${formatRouteDuration(routeInfo.durationSeconds)}');
    expect(mapSrc).toContain('{formatRouteDistance(routeInfo.distanceMeters)}');
    expect(mapSrc).toContain('{formatRouteDuration(routeInfo.durationSeconds)}');
  });

  it('la línea recta sobrevive solo como respaldo cuando Directions falla (E2)', () => {
    // Sin ruta por carretera es la única distancia que hay: la tarjeta
    // muestra «A X en línea recta» en vez de «Calculando ruta…» para
    // siempre. El helper y su uso en routeControls se quedan.
    expect(mapSrc).toContain('const routeErrorText = () => {');
    expect(mapSrc).toContain('routeStatus === "error"');
    expect(mapSrc).toContain('? routeErrorText()');
  });

  it('la tarjeta de servicio sigue con su fila «A … de ti» (no es esta fila)', () => {
    expect(mapSrc).toContain('en línea recta');
    expect(mapSrc).toContain('})()} de ti</span>');
  });

  it('la chevron ⌄ queda sola en su fila, sin el resumen al lado (2 dic 2026: el resumen se quitó)', () => {
    // Antes la chevron iba en línea con el resumen de ruta para no
    // dejar blanco entre el resumen y la sección oscura. Con el
    // resumen fuera (2 dic 2026, Jonathan), la compacta pasa su
    // chevron a routeControls como segundo argumento y routeControls
    // la pinta sola, a la derecha, en su fila; ya no hay botón de
    // ancho completo con su propia fila.
    expect(nav).toContain('routeControls(false, (');
    expect(nav).toContain('nav-chevron-inline');
    expect(nav).toContain('aria-label="Desplegar tarjeta"');
    expect(nav).not.toContain('width: "100%", background: "transparent", border: "none", padding: "2px 0 4px"');
    // El área táctil sigue en 44 px por el ::after propio (glifo
    // ~14 px + 15 px por lado).
    expect(mapSrc).toContain('.nav-chevron-inline::after');
    expect(mapSrc).toContain('inset: -15px;');
    // routeControls acepta el segundo argumento (la chevron); sin él
    // (las tarjetas completas) con ruta no se pinta nada debajo de
    // las píldoras. El parámetro hideSteps ya no existe: la lista de
    // pasos se quitó con «Ver pasos».
    expect(mapSrc).toContain('const routeControls = (onImage, expandChevron = null)');
    expect(mapSrc).not.toContain('hideSteps');
  });
});
