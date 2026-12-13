// Tonos de navegación (2 dic 2026, Jonathan eligió en la página
// `tonos-para-la-navegacion`): el azul marino #0F172A se reemplaza
// por el Azul Facebook exacto #1877F2 en los acentos de la
// navegación — la franja de la maniobra, la píldora del modo
// seleccionado, la bocina, el botón «Finalizar» y el «Iniciar ruta»
// de la barra inferior de vista previa. No se toca: la línea azul
// de la ruta ni la flecha (#4285F4), los botones «Ver detalles» e
// «Iniciar ruta» de la tarjeta del pin (blancos en oscuro y negros
// en claro por la #550), ni nada fuera de la navegación.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('Tonos de navegación: azul Facebook #1877F2 en lugar del marino', () => {
  const map = () => read('../views/MapView.jsx');
  const gmap = () => read('../components/GMap.jsx');

  it('la sección de maniobra es azul Facebook', () => {
    expect(map()).toContain('background: "#1877F2", margin: "0 -14px -6px"');
    expect(map()).not.toContain('background: "#0F172A", margin: "0 -14px -6px"');
  });

  it('la píldora del modo seleccionado es azul Facebook (vista previa y navegación)', () => {
    // En oscuro fuera de navegación sigue blanca (cDark); en claro
    // y navegando era marino, ahora es #1877F2 en ambos casos.
    expect(map()).toContain('(cDark ? "#FFFFFF" : "#1877F2")');
    expect(map()).not.toContain('(cDark ? "#FFFFFF" : "#0F172A")');
    expect(map()).toContain('color: isSel ? (onImage ? "#18181B" : (cDark ? "#18181B" : "#FFFFFF"))');
  });

  it('la bocina es azul Facebook cuando la voz está activa', () => {
    expect(map()).toContain('background: navVoiceOn ? "#1877F2"');
    expect(map()).not.toContain('background: navVoiceOn ? "#0F172A"');
  });

  it('los dos botones de las barras inferiores son azul Facebook', () => {
    // «Iniciar ruta» (vista previa) y «Finalizar» (navegación):
    // mismo estilo que antes, solo cambia el color.
    const hits = map().match(/style=\{\{ background: "#1877F2", color: "#FFFFFF", border: "none", borderRadius: 12, padding: "10px 14px"/g) || [];
    expect(hits.length).toBe(2);
    expect(map()).not.toContain('style={{ background: "#0F172A", color: "#FFFFFF", border: "none", borderRadius: 12, padding: "10px 14px"');
  });

  it('la línea de la ruta es azul claro #29B6F6 y la flecha sigue #4285F4', () => {
    // 13 dic 2026 (Jonathan: «usa un color azul más claro para las
    // rutas»): la ruta cambió, la flecha de navegación no.
    expect(gmap()).toContain('polylineOptions: routePolylineOptions(routeMode, walkingDots)');
    expect(gmap()).not.toContain('strokeColor: "#4285F4"');
    expect(gmap()).toContain("circle.style.background = '#4285F4'");
    expect(map()).not.toContain('#4285F4');
  });

  it('los botones de la tarjeta del pin no se tocan (regla de la #550)', () => {
    // Los 5 botones de las tres tarjetas siguen con el fondo
    // invertido (blancos en oscuro, negros en claro).
    expect((map().match(/background: navT\.text/g) || []).length).toBe(6); // + cuenta atrás al pie (póster libre, 13 dic 2026)
    expect(map()).not.toContain('background: "#1877F2", color: navT.bg');
  });

  it('fuera de la navegación nada cambia: píldoras del encabezado e iconos de vidrio siguen marino', () => {
    // Las píldoras de categorías del encabezado del mapa y el color
    // de icono de los botones de vidrio (X, ampliar) no son acentos
    // de navegación y se quedan con el marino de texto.
    expect(map()).toContain('background: isSel ? (dark ? "#FFFFFF" : "#0F172A") : "transparent"');
    expect(map()).toContain('const glassCircleIcon = dark ? "#F4F4F5" : "#0F172A"');
  });

  it('las tarjetas de navegación siguen blancas (regla de la #549)', () => {
    expect(map()).toContain('const NAVT = { ...T, bg: "#FFFFFF", white: "#FFFFFF"');
    expect(map()).toContain('const navT = navActive ? NAVT : T;');
  });
});
