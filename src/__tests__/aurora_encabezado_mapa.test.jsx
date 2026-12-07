// Aurora en el mapa (1 dic 2026, Jonathan con capturas de su iPhone):
// el encabezado de la pestaña Mapa — logo + subtítulo + píldoras de
// categorías — era `T.white` opaco en oscuro (#1F1F1F) y tapaba la
// aurora boreal en toda esa zona; en Revista ya se veía detrás gracias
// a la #524. Mismo patrón de la #524 y la #547: cristal
// `rgba(6,11,20,0.45)` + blur solo en oscuro, sin tocar el modo claro.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('Aurora en el mapa: el encabezado deja ver la aurora en oscuro', () => {
  const src = () => read('../views/MapView.jsx');

  it('las dos bandas del encabezado son cristal en oscuro y T.white en claro', () => {
    const map = src();
    expect(map.match(/background: dark \? "rgba\(6,11,20,0\.45\)" : T\.white/g)?.length).toBe(2);
    expect(map.match(/backdropFilter: dark \? "blur\(24px\) saturate\(180%\)" : undefined/g)?.length).toBe(2);
    expect(map.match(/WebkitBackdropFilter: dark \? "blur\(24px\) saturate\(180%\)" : undefined/g)?.length).toBe(2);
  });

  it('la banda del logo ya no es T.white opaco', () => {
    expect(src()).not.toContain('background: T.white, textAlign: "center"');
  });

  it('la barra de categorías ya no es T.white opaco', () => {
    expect(src()).not.toContain('background: T.white, borderBottom: `1px solid ${T.border}`');
  });

  it('en claro nada cambia: ambas bandas siguen con T.white', () => {
    expect(src()).toContain('dark ? "rgba(6,11,20,0.45)" : T.white');
  });

  it('la raíz de la vista no tiene fondo opaco (la aurora ya pasaba por ahí)', () => {
    expect(src()).toContain('<div style={{ paddingBottom: 84, ...viewStyle }}>');
  });

  it('a pantalla completa no hay encabezado que arreglar: el contenedor fijo sigue siendo el fondo del mapa (T.bg), no se toca', () => {
    expect(src()).toContain('zIndex: 99999, margin: 0, background: T.bg');
  });

  it('el mapa en sí no se toca: su envoltorio interior sigue con T.bg', () => {
    expect(src()).toContain('border: mapFullScreen ? "none" : `1px solid ${T.border}`, background: T.bg');
  });
});

describe('Tarjetas de navegación siempre claras en oscuro (1 dic 2026, Jonathan)', () => {
  const src = () => read('../views/MapView.jsx');

  it('NAVT es la paleta clara (blanca con el azul) y navT la usa solo navegando', () => {
    const map = src();
    expect(map).toContain('const NAVT = { ...T, bg: "#FFFFFF", white: "#FFFFFF", text: "#0F1A14", sub: "#6B7280", border: "#E5E7EB" };');
    expect(map).toContain('const navT = navActive ? NAVT : T;');
  });

  it('las cuatro tarjetas del pin usan navT (blancas en navegación, tema normal fuera de ella)', () => {
    const map = src();
    expect(map.match(/background: navT\.white, borderRadius: 24/g)?.length).toBe(4);
    expect(map).not.toContain('background: T.white, borderRadius: 24');
  });

  it('la tarjeta compacta de navegación (la de la captura) es blanca con texto oscuro', () => {
    const map = src();
    expect(map).toContain('fontFamily: FONT_BIZ, fontWeight: 900, fontSize: 17, color: navT.text, lineHeight: 1.15');
    expect(map).toContain('background: "#F3F4F6", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, flexShrink: 0');
    // 5 dic 2026, Jonathan: sin chevron para desplegar la tarjeta en
    // navegación (la ⌄ chica del borde derecho se quitó).
    expect(map).not.toContain('<span style={{ fontSize: 14, fontWeight: 800, color: navT.sub, lineHeight: 1 }}>⌄</span>');
  });

  it('los controles de ruta usan la paleta clara en navegación (píldoras, bocina)', () => {
    const map = src();
    expect(map).toContain('const cDark = dark && !navActive;');
    expect(map).toContain('(cDark ? "#FFFFFF" : "#1877F2")');
    expect(map).toContain('(cDark ? "#18181B" : "#FFFFFF")');
    expect(map).toContain('background: navVoiceOn ? "#1877F2" : (onImage ? "rgba(255,255,255,0.15)" : navT.white)');
  });

  it('sin resumen ni pasos en la tarjeta (2 dic 2026, Jonathan: «Quita las tres»): ya no hay lista <ol> de pasos ni resumen de ruta con routeInfo', () => {
    const map = src();
    expect(map).not.toContain('<ol');
    expect(map).not.toContain('showRouteSteps');
    expect(map).not.toContain('Ver pasos (');
    expect(map).not.toContain('(cDark ? "rgba(255,255,255,0.06)" : "#F3F4F6")');
  });

  it('las dos barras inferiores son blancas con texto oscuro (vista previa e «Iniciar ruta» también, para que no cambie de color al arrancar)', () => {
    const map = src();
    expect(map.match(/zIndex: 100000, background: NAVT\.white, borderRadius: 16/g)?.length).toBe(2);
    expect(map).toContain('{formatRouteDistance(routeInfo.distanceMeters)}</div>');
    expect(map).toContain('color: NAVT.text, lineHeight: 1.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{formatRouteDuration(routeInfo.durationSeconds)}');
    expect(map).toContain('color: NAVT.text, lineHeight: 1.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{formatRouteDuration(navProgress?.remainingSeconds ?? routeInfo?.durationSeconds)}');
    expect(map).toContain('{t("mapa_llegada", "Llegas")}</div>');
  });

  it('la sección de maniobra es azul Facebook (#1877F2) y los botones Finalizar / Iniciar ruta también', () => {
    const map = src();
    expect(map).toContain('style={{ background: "#1877F2", margin: "0 -14px -6px"');
    expect(map).toContain('> Finalizar');
    expect(map).toContain('> Iniciar ruta');
  });

  it('en claro nada cambia: NAVT es idéntica a los valores claros de T', () => {
    const constants = read('../lib/constants.js');
    expect(constants).toContain('bg:       "#FFFFFF",');
    expect(constants).toContain('text:     "#0F1A14",');
    expect(constants).toContain('sub:      "#6B7280",');
    expect(constants).toContain('border:   "#E5E7EB",');
  });

  it('fuera de navegación la tarjeta del pin sigue el tema (navT = T)', () => {
    expect(src()).toContain('const navT = navActive ? NAVT : T;');
  });
});
