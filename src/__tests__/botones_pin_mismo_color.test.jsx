import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Los dos botones de la tarjeta del pin, del mismo color en cada
// modo (2 dic 2026, Jonathan, con capturas de la tarjeta de
// «Radisson Hotel Tapatio» en Tlaquepaque): en oscuro los dos
// blancos, en claro los dos negros, para que tengan el mismo peso
// visual. Antes «Ver detalles» era blanco y «Iniciar ruta» oscuro
// (en oscuro), y al revés en claro. Vale para las tres tarjetas
// del pin (negocio, evento y servicio). La barra inferior de vista
// previa y «Finalizar» NO entran en la regla y no se tocan.
describe('botones de la tarjeta del pin del mismo color por modo (2 dic 2026)', () => {
  const mapSrc = read('../views/MapView.jsx');
  const constantsSrc = read('../lib/constants.js');

  it('el tema invierte texto y fondo entre modos (eso es lo que da blanco en oscuro y negro en claro)', () => {
    // getT en constants.js: oscuro texto casi blanco sobre fondo
    // casi negro; claro texto casi negro sobre fondo blanco.
    expect(constantsSrc).toContain('text:     "#FAFAFA"');
    expect(constantsSrc).toContain('bg:       "#18181B"');
    expect(constantsSrc).toContain('text:     "#18181B"');
    expect(constantsSrc).toContain('bg:       "#F4F4F5"');
    // navT es T fuera de navegación (NAVT, la paleta clara, solo
    // cuando se navega): el botón invertido es blanco en oscuro y
    // negro en claro también navegando.
    expect(mapSrc).toContain('const navT = navActive ? NAVT : T;');
  });

  it('tarjeta de negocio: «Ver detalles» e «Iniciar ruta» usan el mismo fondo invertido', () => {
    // «Ver detalles» ya era background: navT.text, color: navT.bg.
    // «Iniciar ruta» era el outlined (fondo navT.bg con borde):
    // ahora es el mismo invertido, con el mismo peso (800) y el
    // icono del mismo color que el texto (navT.bg).
    expect(mapSrc).toContain('style={{ flex: 1, background: navT.text, border: "none", borderRadius: 10, padding: "8px 0", fontSize: 12, fontWeight: 800, color: navT.bg, cursor: "pointer", fontFamily: "inherit", position: "relative", display: "flex", alignItems: "center", justifyContent: "center", gap: 5 }}><Icon name="nav" size={13} color={navT.bg} /> Iniciar ruta</button>');
    expect(mapSrc).not.toContain('background: navT.bg, border: `1.5px solid ${navT.border}`');
  });

  it('tarjeta de evento: las dos píldoras usan el mismo fondo invertido (fuera el amarillo y el blanco fijo)', () => {
    // «Ver detalles» era una píldora amarilla #FCD34D y
    // «Iniciar ruta» un blanco fijo #fff: dos pesos distintos en
    // los dos modos. Ahora las dos son navT.text sobre navT.bg.
    expect(mapSrc).not.toContain('#FCD34D');
    expect(mapSrc).not.toContain('background: "#fff", color: "#000"');
    expect(mapSrc).toContain('style={{ display: "inline-block", background: navT.text, color: navT.bg, padding: "3px 12px", borderRadius: 8, fontSize: 10, fontWeight: 800, lineHeight: 1.2 }}>{t("ver_detalles", "Ver detalles")}</div>');
    expect(mapSrc).toContain('style={{ display: "inline-block", background: navT.text, color: navT.bg, padding: "3px 12px", borderRadius: 8, fontSize: 10, fontWeight: 800, lineHeight: 1.2, border: "none", cursor: "pointer", fontFamily: "inherit", position: "relative" }}>Iniciar ruta</button>');
  });

  it('tarjeta de servicio: su único botón ya era el invertido y sigue igual', () => {
    // La de servicio no tiene «Ver detalles» (no hay ficha): solo
    // «Iniciar ruta», que ya usaba background: navT.text con
    // color: navT.bg. En total, los 5 botones de las tres tarjetas
    // usan el fondo invertido, más la cuenta atrás del evento que
    // salió de la imagen al pie (póster libre, 13 dic 2026): 6.
    expect((mapSrc.match(/background: navT\.text/g) || []).length).toBe(6);
    expect((mapSrc.match(/<Icon name="nav" size=\{13\} color=\{navT\.bg\} \/> Iniciar ruta<\/button>/g) || []).length).toBe(2);
  });

  it('la barra inferior de vista previa y «Finalizar» son azul Facebook (mismo estilo, otro color)', () => {
    // El «Iniciar ruta» de la barra inferior NO comparte el estilo
    // de la tarjeta: es #1877F2 fijo con texto blanco (2 dic 2026,
    // Jonathan: azul Facebook en lugar del marino #18181B) — la
    // regla de los botones del mismo color es solo para las tarjetas.
    expect(mapSrc).toContain('style={{ background: "#1877F2", color: "#FFFFFF", border: "none", borderRadius: 12, padding: "10px 14px", fontSize: 13, fontWeight: 800, cursor: "pointer", fontFamily: "inherit", position: "relative", display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>');
    expect(mapSrc).toContain('onClick={stopNavigation}');
  });
});
