import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const gmapSrc = readFileSync(new URL('../components/GMap.jsx', import.meta.url), 'utf8');
const mapViewSrc = readFileSync(new URL('../views/MapView.jsx', import.meta.url), 'utf8');
const compassSrc = readFileSync(new URL('../components/map/MapCompass.jsx', import.meta.url), 'utf8');

// 30 nov 2026 (Jonathan, con captura en navegación a Tía Martina
// Tlaquepaque): 3 hallazgos en la misma pantalla — (1) el botón «Mi
// ubicación» alejaba el mapa en navegación; (2) el mapa no se veía
// girar; (3) el panel de maniobra flotaba a mitad de pantalla con un
// hueco entre la tarjeta y él.

describe('navegación: botón Mi ubicación en navegación', () => {
  it('el botón Mi ubicación NO se muestra en navegación', () => {
    // En navegación la brújula ya recentra (zoom 18 y reanuda el
    // seguimiento); este botón volaba a zoom 15 fijo con
    // flyToLocation y además pausaba el seguimiento al interpretarse
    // su zoom como manual. Fuera de navegación sigue igual.
    expect(gmapSrc).toContain('{!navActive && (');
    expect(gmapSrc).toContain('Mi Ubicación — SOLO fuera de navegación');
    // El vuelo a zoom 15 sigue existiendo para fuera de navegación.
    expect(gmapSrc).toContain('flyToLocation(map.current, coords.lat, coords.lng, 15)');
  });
});

describe('navegación: el giro no se apaga al recentrar', () => {
  it('recenterOnUser alterna girado/norte-arriba en CADA tap (2 dic 2026)', () => {
    // Antes solo alternaba si el mapa ya estaba centrado: un segundo
    // tap durante el giro o el deslizamiento de la cámara no hacía
    // nada y el mapa se quedaba en norte arriba para el resto de la
    // navegación (Jonathan, 2 dic 2026, caminando a Pastelería
    // Esperanza). Ahora cada tap alterna, como Google Maps: un tap
    // norte arriba, otro tap vuelve a seguir el rumbo.
    expect(gmapSrc).toContain('setNavNorthUp((v) => !v)');
    expect(gmapSrc).not.toContain('alreadyCentered');
    expect(gmapSrc).not.toContain('if (alreadyCentered)');
    // Y sigue recentrando a zoom 18 y reanudando el seguimiento.
    expect(gmapSrc).toContain('navFollowRef.current = true');
    expect(gmapSrc).toContain('map.current.setZoom(18)');
  });

  it('la brújula muestra en qué modo está: norte arriba va destacada', () => {
    // Sin indicador no se sabía si el mapa estaba girado o al norte.
    expect(compassSrc).toContain('northUp = false');
    expect(compassSrc).toContain('const northUpActive = navMode && northUp');
    expect(compassSrc).toContain("northUpActive ? t('mapa_brujula_volver_giro'");
    expect(gmapSrc).toContain('northUp={navNorthUp}');
  });
});

describe('navegación: panel de maniobra pegado a la tarjeta', () => {
  it('la medición elige la tarjeta actual cuando hay dos en el DOM', () => {
    // Al cambiar entre tarjeta completa y compacta, AnimatePresence
    // deja las DOS en el DOM durante la salida (0.4 s) con el mismo
    // data-pin-card: medir la primera cogía la completa (más alta) y
    // el panel quedaba flotando a mitad de pantalla. La compacta va
    // después en el DOM: con tarjeta compacta se mide la última.
    expect(mapViewSrc).toContain('wrap.querySelectorAll(`[data-pin-card="${CSS.escape(mapPin.id)}"]`)');
    expect(mapViewSrc).toContain('const card = navCompact ? cards[cards.length - 1] : cards[0]');
  });

  it('se re-mide al terminar la animación de salida', () => {
    expect(mapViewSrc).toContain('const t = setTimeout(measure, 500)');
    expect(mapViewSrc).toContain('return () => clearTimeout(t)');
  });

  it('la maniobra ya no es un panel suelto anclado debajo: va fusionada dentro de la tarjeta', () => {
    // 1 dic 2026, Jonathan: el panel oscuro suelto debajo de la
    // tarjeta se veía como dos elementos separados. Ahora la sección
    // de maniobra es el último hijo de la tarjeta (mismo ancho, un
    // solo borde redondeado) y el anclaje a pinCardBottom ya no existe.
    expect(mapViewSrc).not.toContain('top: pinCardBottom + 8');
    expect(mapViewSrc).not.toContain('pinCardBottom');
    // E-A (1 dic 2026): la sección usa la última maniobra guardada
    // como respaldo, para no desmontarse al recalcular. En Transporte
    // no se monta: ahí va la barra de tramos.
    expect(mapViewSrc).toContain('const navManeuverSection = navActive && routeMode !== "TRANSIT" && maneuverStep && maneuverSplit');
    expect(mapViewSrc).toContain('{navManeuverSection}');
  });
});
