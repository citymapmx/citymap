// Destino visible navegando (6 dic 2026, Jonathan, con captura a
// Plaza de Armas): en Transporte, Tramo 1 de 3 · A pie, la barra azul
// decía «Camina hast…» y el nombre no se veía. Causa: el emoji de
// 34 px + la distancia «684 m» a 24 px dejaban ~165 px para la
// columna central a 390 px, y «Camina hasta Plaza de Armas» a 22 px
// negrita necesita ~290 px; las dos líneas llevaban nowrap + ellipsis.
// Decisión suya: SIN emoji, pero CON la distancia (importante).
// Solo quitar el emoji (~46 px) no basta para una línea, así que la
// instrucción se parte en dos líneas y el nombre se ve completo,
// sin ellipsis. Alcance: solo la barra azul del tramo en navegación,
// en los cuatro modos (Auto, Transporte, A pie, Bici).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const mapSrc = readFileSync(new URL('../views/MapView.jsx', import.meta.url), 'utf8');

function sliceBetween(src, start, end) {
  const i = src.indexOf(start);
  const j = end ? src.indexOf(end, i) : src.length;
  return src.slice(i, j);
}

describe('Destino visible navegando: barra azul sin emoji, con distancia', () => {
  it('sin emoji de maniobra en Auto/Bici/A pie ni icono de tramo en Transporte', () => {
    // El glifo de 34 px ya no se pinta en ninguna de las dos barras.
    expect(mapSrc).not.toContain('routeStepManeuverIcon(maneuverStep.maneuver)');
    expect(mapSrc).not.toContain('transitBannerDisplay.icon');
    const auto = sliceBetween(mapSrc, 'const navManeuverInner', 'const navManeuverSection');
    expect(auto).not.toContain('fontSize: 34');
    const transit = sliceBetween(mapSrc, 'const transitManeuverInner', 'const transitManeuverSection');
    expect(transit).not.toContain('fontSize: 34');
    // Tampoco queda el separador que iba entre el emoji y el texto.
    expect(auto).not.toContain('borderLeft: "1px solid rgba(255,255,255,0.25)", paddingLeft: 12, flex: 1');
    expect(transit).not.toContain('borderLeft: "1px solid rgba(255,255,255,0.25)", paddingLeft: 12, flex: 1');
  });

  it('la distancia SE QUEDA a la derecha en las dos barras', () => {
    expect(mapSrc).toContain('formatRouteDistance(maneuverMeters)');
    expect(mapSrc).toContain('formatRouteDistance(transitBannerMeters)');
    const auto = sliceBetween(mapSrc, 'const navManeuverInner', 'const navManeuverSection');
    expect(auto).toContain('fontSize: 24');
    const transit = sliceBetween(mapSrc, 'const transitManeuverInner', 'const transitManeuverSection');
    expect(transit).toContain('formatRouteDistance(transitBannerMeters)');
  });

  it('la instrucción se parte en dos líneas: sin ellipsis en el nombre del destino', () => {
    const auto = sliceBetween(mapSrc, 'const navManeuverInner', 'const navManeuverSection');
    const streetLine = auto.split('maneuverSplit.street}')[0].split('\n').pop();
    expect(streetLine).not.toContain('textOverflow: "ellipsis"');
    expect(streetLine).toContain('overflowWrap: "break-word"');
    const transit = sliceBetween(mapSrc, 'const transitManeuverInner', 'const transitManeuverSection');
    const bigLine = transit.split('transitBannerDisplay.big}')[0].split('\n').pop();
    expect(bigLine).not.toContain('textOverflow: "ellipsis"');
    expect(bigLine).toContain('overflowWrap: "break-word"');
    // La letra grande no se achica: sigue a 22 px peso 800.
    expect(streetLine).toContain('fontSize: 22');
    expect(bigLine).toContain('fontSize: 22');
  });

  it('el chevron de «Pasos del viaje» sigue en la barra de Transporte', () => {
    expect(mapSrc).toContain('setNavTransitStepsOpen');
    expect(mapSrc).toContain('Ver pasos del viaje');
  });

  it('las secciones de maniobra siguen existiendo en los cuatro modos', () => {
    expect(mapSrc).toContain('const navManeuverSection = navActive && routeMode !== "TRANSIT" && maneuverStep && maneuverSplit');
    expect(mapSrc).toContain('const transitManeuverSection = navActive && routeMode === "TRANSIT" && transitBannerDisplay');
  });
});
