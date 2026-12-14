import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  bearingBetween,
  polylineLength,
  nearestOnPolyline,
  splitStepInstruction,
  updateNavigation,
  routeStartBearing,
  resolveNavHeading,
  NAV_GPS_FRESH_MS,
  NAV_OFF_ROUTE_METERS,
  NAV_ARRIVAL_METERS,
  NAV_STEP_ADVANCE_METERS,
} from '../lib/navigation.js';

const gmapSrc = readFileSync(new URL('../components/GMap.jsx', import.meta.url), 'utf8');
const mapSrc = readFileSync(new URL('../views/MapView.jsx', import.meta.url), 'utf8');
const navSrc = readFileSync(new URL('../lib/navigation.js', import.meta.url), 'utf8');
const compassSrc = readFileSync(new URL('../components/map/MapCompass.jsx', import.meta.url), 'utf8');

// 30 nov 2026 (Jonathan, con 2 capturas de referencia): navegación
// guiada en vivo. Estado 1: barra inferior con distancia/tiempo y
// botón «Iniciar ruta». Estado 2: el mapa acerca y sigue al usuario
// con la flecha azul, el panel de la siguiente maniobra (flecha
// grande, calle y metros) se actualiza solo y abajo quedan
// tiempo/distancia restantes con «Finalizar». El mapa SÍ gira en
// navegación (30 nov 2026, Jonathan: que gire como Google Maps): en
// mapa vectorial gira con el rumbo y hacia donde vas queda arriba;
// con norte arriba (tap en la brújula) o en raster, la flecha gira
// con el rumbo como antes. Todo sale de los pasos de Directions
// (leg.steps) y de cálculos sobre su polilínea: nada de calles,
// instrucciones ni distancias inventadas.

// Ruta de prueba: dos pasos en línea recta hacia el norte, de ~111 m
// cada uno (0.001 grados de latitud ≈ 111 m).
const stepA = {
  text: 'Dirígete al norte por C. Lomita',
  distanceMeters: 111,
  maneuver: 'straight',
  path: [{ lat: 20.6, lng: -103.4 }, { lat: 20.601, lng: -103.4 }],
  startLocation: { lat: 20.6, lng: -103.4 },
  endLocation: { lat: 20.601, lng: -103.4 },
};
const stepB = {
  text: 'Gira a la derecha en C. Cardenal',
  distanceMeters: 111,
  maneuver: 'turn-right',
  path: [{ lat: 20.601, lng: -103.4 }, { lat: 20.602, lng: -103.4 }],
  startLocation: { lat: 20.601, lng: -103.4 },
  endLocation: { lat: 20.602, lng: -103.4 },
};
const STEPS = [stepA, stepB];
const TOTAL_M = 222;
const TOTAL_S = 360;

describe('navegación guiada: matemática sobre la polilínea', () => {
  it('el rumbo va de 0 (norte) a 360', () => {
    // El rumbo inicial de círculo máximo hacia el este no es 90
    // exacto fuera del ecuador (convergen los meridianos): 89.8.
    expect(bearingBetween({ lat: 20, lng: -103 }, { lat: 21, lng: -103 })).toBeCloseTo(0, 0);
    expect(bearingBetween({ lat: 20, lng: -103 }, { lat: 20, lng: -102 })).toBeCloseTo(90, 0);
    expect(bearingBetween({ lat: 20, lng: -103 }, { lat: 19, lng: -103 })).toBeCloseTo(180, 0);
    expect(bearingBetween(null, { lat: 20, lng: -103 })).toBeNull();
  });

  it('la longitud de la polilínea suma los tramos (haversine)', () => {
    expect(polylineLength(stepA.path)).toBeCloseTo(111, 0);
    expect(polylineLength([])).toBe(0);
    expect(polylineLength([{ lat: 20.6, lng: -103.4 }])).toBe(0);
  });

  it('el punto más cercano da distancia y avance sobre la polilínea', () => {
    const on = nearestOnPolyline({ lat: 20.6005, lng: -103.4 }, stepA.path);
    expect(on.distanceMeters).toBeLessThan(1);
    expect(on.alongMeters).toBeCloseTo(55.5, 0);
    const off = nearestOnPolyline({ lat: 20.6005, lng: -103.399 }, stepA.path);
    expect(off.distanceMeters).toBeGreaterThan(90);
    expect(nearestOnPolyline({ lat: 20.6, lng: -103.4 }, []).distanceMeters).toBe(Infinity);
  });

  it('la instrucción se parte en acción + calle por la última preposición', () => {
    expect(splitStepInstruction('Gira a la derecha en C. Lomita')).toEqual({ action: 'Gira a la derecha en', street: 'C. Lomita' });
    expect(splitStepInstruction('Continúa por Av. Juárez')).toEqual({ action: 'Continúa por', street: 'Av. Juárez' });
    expect(splitStepInstruction('Dirígete al norte por C. Lomita')).toEqual({ action: 'Dirígete al norte por', street: 'C. Lomita' });
    // «Con dirección a» es relleno de Google: se quita de la acción
    // (30 nov 2026, Jonathan: el panel mostraba la frase entera
    // arriba y repetida y truncada abajo).
    expect(splitStepInstruction('Gira a la derecha con dirección a Río Tizapan')).toEqual({ action: 'Gira a la derecha', street: 'Río Tizapan' });
    expect(splitStepInstruction('Gira a la izquierda en dirección a Av. Patria')).toEqual({ action: 'Gira a la izquierda', street: 'Av. Patria' });
    expect(splitStepInstruction('Llega a tu destino')).toEqual({ action: 'Llega a tu destino', street: '' });
    expect(splitStepInstruction('')).toEqual({ action: '', street: '' });
  });

  it('al inicio faltan los metros del paso actual y queda toda la ruta', () => {
    const p = updateNavigation(STEPS, 0, { lat: 20.6, lng: -103.4 }, TOTAL_M, TOTAL_S);
    expect(p.stepIndex).toBe(0);
    expect(p.metersToTurn).toBeCloseTo(111, 0);
    expect(p.remainingMeters).toBeCloseTo(222, 0);
    expect(p.remainingSeconds).toBeCloseTo(360, 0);
    expect(p.offRoute).toBe(false);
    expect(p.arrived).toBe(false);
  });

  it('a mitad del primer paso, los metros a la maniobra bajan y el resto también', () => {
    const p = updateNavigation(STEPS, 0, { lat: 20.6005, lng: -103.4 }, TOTAL_M, TOTAL_S);
    expect(p.stepIndex).toBe(0);
    expect(p.metersToTurn).toBeCloseTo(56, 0);
    expect(p.remainingMeters).toBeCloseTo(167, 0);
    expect(p.remainingSeconds).toBeCloseTo(270, 0);
    expect(p.offRoute).toBe(false);
    expect(p.arrived).toBe(false);
  });

  it('al terminar el paso se avanza al siguiente (menos de 15 m para el final)', () => {
    const p = updateNavigation(STEPS, 0, { lat: 20.60095, lng: -103.4 }, TOTAL_M, TOTAL_S);
    expect(p.stepIndex).toBe(1);
    expect(p.metersToTurn).toBeCloseTo(111, 0);
    expect(p.remainingMeters).toBeCloseTo(111, 0);
  });

  it('a más de 50 m de la polilínea es desvío (hay que recalcular)', () => {
    expect(NAV_OFF_ROUTE_METERS).toBe(50);
    const p = updateNavigation(STEPS, 0, { lat: 20.6005, lng: -103.399 }, TOTAL_M, TOTAL_S);
    expect(p.offRoute).toBe(true);
    const near = updateNavigation(STEPS, 0, { lat: 20.6005, lng: -103.4002 }, TOTAL_M, TOTAL_S);
    expect(near.offRoute).toBe(false);
  });

  it('a menos de 25 m restantes es llegada', () => {
    expect(NAV_ARRIVAL_METERS).toBe(25);
    const p = updateNavigation(STEPS, 1, { lat: 20.6019, lng: -103.4 }, TOTAL_M, TOTAL_S);
    expect(p.arrived).toBe(true);
    expect(p.remainingMeters).toBeLessThan(25);
  });

  it('sin pasos no hay avance ni llegada', () => {
    const p = updateNavigation([], 0, { lat: 20.6, lng: -103.4 }, 0, 0);
    expect(p.arrived).toBe(false);
    expect(p.offRoute).toBe(false);
    expect(p.remainingMeters).toBeNull();
  });

  it('los umbrales están documentados', () => {
    expect(NAV_STEP_ADVANCE_METERS).toBe(15);
    expect(navSrc).toContain('NAV_OFF_ROUTE_METERS = 50');
    expect(navSrc).toContain('NAV_ARRIVAL_METERS = 25');
  });
});

describe('navegación guiada: los dos estados en la app', () => {
  it('Estado 1: barra inferior con distancia/tiempo e «Iniciar ruta»', () => {
    expect(mapSrc).toContain('Iniciar ruta');
    expect(mapSrc).toContain('Por la ruta');
    expect(mapSrc).toContain('startNavigation');
    // Solo con ruta activa a pantalla completa y sin navegar.
    expect(mapSrc).toContain('mapFullScreen && mapPin && routeInfo && !navActive');
    // El botón usa la flecha de navegación, no un emoji.
    expect(mapSrc).toContain('name="nav"');
  });

  it('Estado 2: watchPosition propio con alta precisión, local a MapView', () => {
    // Tanda C: el watch va por la capa única (plugin nativo o web).
    expect(mapSrc).toContain('const stopWatch = watchGeolocation(');
    // Alta precisión al arrancar; tras un timeout baja solo a baja
    // precisión antes de avisar (E8, 30 nov 2026, análisis de la sección).
    expect(mapSrc).toContain('enableHighAccuracy: !navLowAccuracy');
    expect(mapSrc).toContain('return stopWatch;');
    // La posición en vivo NO se escribe en userCoords global (ese
    // watch alimenta media app y cada fix re-renderizaría todo).
    expect(mapSrc).toContain('navPosition');
    expect(mapSrc).not.toContain('setUserCoords(next)');
  });

  it('Estado 2: el avance usa los pasos reales y detecta desvío y llegada', () => {
    // `steps` es el alias de navRouteStepsRef.current: los tramos
    // agrupados en Transporte, los pasos crudos en los demás modos.
    expect(mapSrc).toContain('updateNavigation(steps');
    expect(mapSrc).toContain('progress.offRoute');
    expect(mapSrc).toContain('Recalculando ruta');
    expect(mapSrc).toContain('setNavRecalcSeq');
    expect(mapSrc).toContain('progress.arrived');
    expect(mapSrc).toContain('Llegaste a tu destino');
    // El rumbo sale del GPS o del desplazamiento acumulado desde un
    // ancla (2 dic 2026, giro en Chrome Android: entre fixes seguidos
    // no llegaba a 5 m yendo despacio). El GPS manda cuando lo trae.
    expect(mapSrc).toContain('pos.coords.heading');
    expect(mapSrc).toContain('bearingFromAnchor(headingAnchorRef.current, next, { speed, accuracy })');
  });

  it('Estado 2: maniobra con calle y metros, fusionada dentro de la tarjeta', () => {
    expect(mapSrc).toContain('splitStepInstruction(navNextStep.text)');
    expect(mapSrc).toContain('maneuverSplit.street');
    expect(mapSrc).toContain('formatRouteDistance(maneuverMeters)');
    // 6 dic 2026, Jonathan: sin emoji en la barra de maniobra —
    // el icono de maniobra ya no se pinta (la dirección sigue en
    // el texto de la acción); la distancia sí se queda.
    expect(mapSrc).not.toContain('routeStepManeuverIcon(maneuverStep.maneuver)');
    // Fondo azul Facebook como la referencia.
    expect(mapSrc).toContain('background: "#1877F2"');
    // 1 dic 2026: ya no es un panel suelto anclado debajo de la
    // tarjeta, sino una sección dentro de ella (mismo ancho, un solo
    // borde redondeado para todo el conjunto). E-A: usa la última
    // maniobra guardada para no desmontarse al recalcular. En
    // Transporte no se monta: ahí va la barra de tramos.
    expect(mapSrc).toContain('const navManeuverSection = navActive && routeMode !== "TRANSIT" && maneuverStep && maneuverSplit');
    expect(mapSrc).toContain('{navManeuverSection}');
    expect(mapSrc).not.toContain('top: pinCardBottom + 8');
    expect(mapSrc).not.toContain('pinCardBottom');
  });

  it('Estado 2: barra inferior con tiempo/distancia restantes y «Finalizar»', () => {
    expect(mapSrc).toContain('Finalizar');
    expect(mapSrc).toContain('navProgress?.remainingSeconds');
    expect(mapSrc).toContain('navProgress?.remainingMeters');
    expect(mapSrc).toContain('stopNavigation');
    // Finalizar siempre disponible, también sin primer fix de GPS.
    expect(mapSrc).toContain('mapFullScreen && navActive && (');
  });

  it('Estado 2: la tarjeta va compacta, sin chevron para desplegar (5 dic 2026)', () => {
    expect(mapSrc).toContain('navCompact');
    expect(mapSrc).toContain('const navCompact = navActive;');
    expect(mapSrc).not.toContain('setNavCardExpanded(true)');
    expect(mapSrc).not.toContain('setNavCardExpanded(false)');
    expect(mapSrc).not.toContain('routeControls(false, (');
    // Sin pin o sin pantalla completa no hay navegación que seguir.
    expect(mapSrc).toContain('if (navActive && (!mapPin || !mapFullScreen))');
  });

  it('GMap: con el mapa girado la flecha apunta arriba; con norte arriba gira con el rumbo (el mapa gira en navegación)', () => {
    expect(gmapSrc).toContain('navActive');
    expect(gmapSrc).toContain('navPosition');
    expect(gmapSrc).toContain('navHeading');
    // Mapa vectorial: gira con el rumbo y la flecha apunta arriba
    // (sin rotación CSS); con norte arriba o en raster, la flecha
    // gira con el rumbo como antes.
    expect(gmapSrc).toContain('rotate(${mapRotated ? 0 : heading}deg)');
    expect(gmapSrc).toContain("circle.style.background = '#4285F4'");
    // Acercar a zoom 18 y centrar con la flecha al 60% del alto para
    // ver más ruta por delante (30 nov 2026). 1 dic 2026 (Jonathan:
    // sin jaloneos): el seguimiento ya no es panTo por fix (cada
    // panTo reinterrumpía la animación anterior y rebotaba), sino un
    // loop rAF que desliza la flecha y la cámara con setCenter.
    expect(gmapSrc).toContain('setZoom(18)');
    expect(gmapSrc).toContain('requestAnimationFrame(tick)');
    expect(gmapSrc).toContain('map.current.setCenter(cam)');
    // En navegación el punto azul se quita (no pintar los dos).
    expect(gmapSrc).toContain('userPin.current = null');
    // El giro es por código (setHeading) y solo en mapa vectorial.
    expect(gmapSrc).toContain('m.setHeading(next)');
    expect(gmapSrc).toContain('getRenderingType()');
    expect(gmapSrc).toContain('RenderingType.VECTOR');
  });

  it('GMap: en navegación el origen es el de la navegación y el recálculo no re-pide por cada fix', () => {
    expect(gmapSrc).toContain('navOrigin');
    expect(gmapSrc).toContain('navRecalcSeq');
    // En navegación NO se encuadra la ruta: la cámara la lleva el
    // seguimiento del usuario.
    expect(gmapSrc).toContain('!navActive');
    expect(gmapSrc).toContain('fitBounds(result.routes[0].bounds');
  });

  it('GMap: los botones del mapa suben por encima de la barra inferior', () => {
    expect(gmapSrc).toContain('bottomBarVisible');
    // Sube 70 px por transform (30→100) sin animar bottom (14 dic 2026).
    expect(gmapSrc).toContain('transform: bottomBarVisible ? "translateY(-70px)" : "translateY(0)"');
  });

  it('sin voz y con la limitación del segundo plano documentadas', () => {
    expect(mapSrc).toContain('Sin voz');
    expect(mapSrc).toContain('segundo plano');
    // El mapa SÍ gira en navegación (30 nov 2026, Jonathan).
    expect(navSrc).toContain('El mapa SÍ gira');
  });
});

describe('navegación guiada: brújula, un solo botón y panel sin duplicar (30 nov 2026)', () => {
  it('el panel de maniobra no repite la acción en la línea grande', () => {
    // Sin calle, la acción va sola en grande: el fallback
    // (street || action) la repetía truncada con puntos suspensivos.
    expect(mapSrc).not.toContain('navNextSplit.street || navNextSplit.action');
    expect(mapSrc).toContain('maneuverSplit.street ?');
  });

  it('en navegación queda un solo botón arriba a la derecha: el de reducir', () => {
    // Las 4 chevrons (3 ⌃ para compactar + 1 ⌄ para desplegar) ya no
    // existen: en navegación la tarjeta no se despliega (5 dic 2026,
    // Jonathan). Queda solo el botón de reducir en la esquina.
    expect(mapSrc).not.toContain('top: 12, right: 12');
    expect(mapSrc).toContain('name={mapFullScreen ? "minimize-2" : "maximize-2"}');
    expect(mapSrc).not.toContain('Compactar tarjeta');
    expect(mapSrc).not.toContain('Desplegar tarjeta');
    expect(mapSrc).not.toContain('navCardExpanded');
    expect(mapSrc).not.toContain('setNavCardExpanded');
  });

  it('la brújula sube con la barra inferior y en navegación recentra al usuario', () => {
    // Causa raíz (captura de Jonathan): la brújula quedaba fija en
    // bottom 82 y el botón de ubicación (bottom 100 con barra) la
    // tapaba entera: no se veía ni se podía pulsar.
    expect(gmapSrc).toContain('bottom={bottomBarVisible ? 152 : 82}');
    expect(gmapSrc).toContain('navMode={navActive}');
    expect(gmapSrc).toContain('onRecenter={recenterOnUser}');
    // Recentrar: en navegación el tap reanuda el seguimiento y pone
    // zoom 18 (el loop rAF desliza la cámara; sin panTo, que pelearía
    // con el setCenter por frame). La rama no-navegación era muerta
    // (MAPA-M9, tanda 2): MapCompass solo llama a onRecenter en
    // navMode, así que el panTo de fuera de navegación se borró.
    expect(gmapSrc).toContain('recenterOnUser');
    expect(gmapSrc).toContain('map.current.setZoom(18);');
    expect(gmapSrc).not.toContain('map.current.panTo({ lat: pos.lat, lng: pos.lng })');
    // En navegación la brújula recentra en vez de alternar la
    // brújula del teléfono, y vuelve al mapa girado al rumbo; el
    // norte arriba es solo por pulsación larga (6 dic 2026, Jonathan:
    // el mapa no giraba). La aguja marca el norte en pantalla
    // (-rumbo del mapa).
    expect(compassSrc).toContain('navMode');
    expect(compassSrc).toContain('onRecenter');
    expect(compassSrc).toContain('Centrar en mi ubicación');
    expect(compassSrc).toContain('rotate(${-mapHeading}deg)');
    // Fuera de navegación sigue alternando la brújula como siempre:
    // el click va por handleCompassClick (traga el click tras una
    // pulsación larga) y fuera de navegación llama a toggle.
    expect(compassSrc).toContain('onClick={handleCompassClick}');
    expect(compassSrc).toContain('else toggle()');
  });
});

describe('revisión de toda la sección del mapa: doble chevron, botón Iniciar ruta y rumbo único (30 nov 2026)', () => {
  it('la X de la tarjeta de servicio va a la izquierda: arriba a la derecha queda un solo botón', () => {
    // Causa raíz (captura de Jonathan antes de navegar, Gasolinera
    // Pemex a pantalla completa): la X de la tarjeta de servicio
    // estaba a la derecha de su cabecera (space-between) y caía en
    // la misma esquina que el botón de reducir el mapa — dos
    // círculos de vidrio de 28 casi encima, el doble botón de la
    // captura. Las de negocio y evento ya la tenían a la izquierda;
    // la de servicio se pone igual. Ya no queda ningún space-between
    // en las cabeceras: la compacta de navegación ahora es logo +
    // nombre (gap 10, sin space-between) desde el 30 nov 2026.
    expect(mapSrc).not.toContain('justifyContent: "space-between", gap: 8');
    // Siguen siendo 5 los botones de vidrio (reducir + 3 X + la X de
    // la compacta de navegación, MAPA-M1, tanda 2).
    expect((mapSrc.match(/\.\.\.glassCircleBtn/g) || []).length).toBe(5);
  });

  it('la cabecera de la compacta ya no es tocable ni hay chevron de desplegar', () => {
    // La cabecera tocable salió en la revisión del 30 nov 2026 y la
    // chevron ⌄ en la del 5 dic 2026 (Jonathan: en navegación la
    // tarjeta no se despliega): no hay ningún control para
    // desplegarla. El role="button" que hay ahora en el archivo es el
    // de la tarjeta COMPLETA de evento (MAPA-NM2, tanda 2: accesible
    // por teclado), no el de la compacta: aquí se afirma sobre el
    // bloque compacto, no sobre todo el archivo.
    const compact = mapSrc.slice(mapSrc.indexOf('{navCompact && mapPin'), mapSrc.indexOf('Barra inferior — Estado 1'));
    expect(compact).not.toContain('role="button"');
    expect(mapSrc).not.toContain('aria-label="Desplegar tarjeta"');
    expect(mapSrc).not.toContain('setNavCardExpanded(true)');
  });

  it('el botón «Iniciar ruta» no sale a pantalla completa (ahí ya estás dentro) y vuelve en incrustado', () => {
    // A pantalla completa el botón no hace nada en ningún caso: la
    // ruta se pide sola al ampliar y las píldoras y la barra de
    // «Iniciar ruta» ya la cubren. Antes
    // era el botón «Ruta» y se ocultaba solo con la ruta dibujada
    // (routeDrawn); desde el 1 dic 2026 es «Iniciar ruta» y arranca
    // la navegación en un toque desde la primera tarjeta (revisión
    // del 30 nov 2026). Vale para las tres tarjetas (negocio,
    // servicio y evento).
    expect(mapSrc).toContain('const hideRouteButton = mapFullScreen');
    expect((mapSrc.match(/\{!hideRouteButton &&/g) || []).length).toBe(3);
    expect(mapSrc).not.toContain('const routeDrawn');
    // El botón sigue existiendo para cuando no hay ruta activa.
    expect(mapSrc).toContain('onClick={startRouteFromCard}');
    expect(mapSrc).toContain('>Iniciar ruta</button>');
  });

  it('brújula y flecha: una sola fuente de verdad para el rumbo', () => {
    // Causas raíz (captura de Jonathan en navegación): el cono
    // seguía la orientación del teléfono (useCompass) y la flecha el
    // rumbo del GPS — con el teléfono girado en la mano marcaban
    // lados distintos — y la aguja del botón apuntaba al noreste en
    // reposo (su rombo tiene el eje largo a 45°), 45° más que la
    // flecha azul y que el cono, que apuntan al norte en 0°. Con el
    // mapa girado (30 nov 2026) la flecha apunta arriba, la aguja
    // marca el norte en pantalla (-rumbo del mapa) y el cono
    // descuenta el rumbo del mapa; con norte arriba (o raster) la
    // flecha gira con el rumbo como antes.
    // En navegación la orientación del teléfono no toca el cono.
    expect(compassSrc).toContain('if (navModeRef.current) return');
    // El cono lo mueve el rumbo del GPS, el mismo que la flecha.
    expect(compassSrc).toContain('overlay.current?.updateHeading(heading ?? null)');
    // GMap le pasa a la brújula el mismo rumbo que a la flecha.
    expect(gmapSrc).toContain('heading={navHeading}');
    // Con el mapa girado la flecha apunta arriba; con norte arriba
    // (o raster) gira con el rumbo.
    expect(gmapSrc).toContain('rotate(${mapRotated ? 0 : heading}deg)');
    // La aguja marca el norte en pantalla (-rumbo del mapa) y apunta
    // al norte en reposo: giro -45° del rombo.
    expect(compassSrc).toContain('rotate(-45 12 12)');
    expect(compassSrc).toContain('rotate(${-mapHeading}deg)');
    // Sin rumbo válido el cono se esconde (y la aguja queda en norte,
    // porque el mapa no gira).
    expect(compassSrc).toContain("overlay.current?.updateHeading(null)");
  });
});

describe('rumbo unificado: quieto la flecha apuntaba al norte (30 nov 2026)', () => {
  // Causa raíz (captura de Jonathan en navegación al ATM BanCoppel,
  // quieto): el GPS no entrega rumbo sin moverse (coords.heading es
  // null y no hay desplazamiento para sacar el rumbo), así que el
  // rumbo único de la #535 se quedaba en 0° (norte) mientras la ruta
  // salía hacia el sur por C. Río Tlapa. La #535 además había quitado
  // la orientación del teléfono del cono, así que quieto no había de
  // dónde sacar hacia dónde estaba volteando. Ahora el rumbo es uno
  // solo para la flecha, el cono y la aguja, con la cadena completa:
  // GPS fresco > orientación del teléfono > rumbo de la ruta > último
  // rumbo > norte.

  it('el rumbo del primer tramo sale de la polilínea, no del norte', () => {
    // Ruta hacia el sur desde el origen: el primer punto a más de 5 m
    // está al sur, así que el rumbo es ~180°, no 0°.
    const southSteps = [{
      text: 'Dirígete al sur por C. Río Tlapa',
      path: [{ lat: 20.6, lng: -103.4 }, { lat: 20.599, lng: -103.4 }, { lat: 20.598, lng: -103.4 }],
    }];
    expect(routeStartBearing(southSteps, { lat: 20.6, lng: -103.4 })).toBeCloseTo(180, 0);
    // Ruta hacia el este: ~90°.
    const eastSteps = [{
      text: 'Dirígete al este por Río Tamazula',
      path: [{ lat: 20.6, lng: -103.4 }, { lat: 20.6, lng: -103.399 }, { lat: 20.6, lng: -103.398 }],
    }];
    expect(routeStartBearing(eastSteps, { lat: 20.6, lng: -103.4 })).toBeCloseTo(90, 0);
    // Sin polilínea o sin posición no hay rumbo de ruta.
    expect(routeStartBearing([{ text: 'x' }], { lat: 20.6, lng: -103.4 })).toBeNull();
    expect(routeStartBearing(STEPS, null)).toBeNull();
    expect(routeStartBearing([], { lat: 20.6, lng: -103.4 })).toBeNull();
  });

  it('la prioridad es GPS fresco, orientación, ruta, último rumbo y norte', () => {
    const now = 1_000_000;
    const base = {
      gpsHeading: 90, gpsHeadingAtMs: now - 1000, deviceHeading: 180,
      routeBearing: 270, lastHeading: 45, now,
    };
    // GPS fresco (hace 1 s) manda sobre todo lo demás.
    expect(resolveNavHeading(base)).toBe(90);
    // GPS viejo (hace más de 5 s): cae a la orientación del teléfono.
    expect(NAV_GPS_FRESH_MS).toBe(5000);
    expect(resolveNavHeading({ ...base, gpsHeadingAtMs: now - 6000 })).toBe(180);
    // Sin orientación: el rumbo de la ruta.
    expect(resolveNavHeading({ ...base, gpsHeadingAtMs: now - 6000, deviceHeading: null })).toBe(270);
    // Sin ruta: el último rumbo conocido.
    expect(resolveNavHeading({ ...base, gpsHeadingAtMs: now - 6000, deviceHeading: null, routeBearing: null })).toBe(45);
    // Sin nada: norte (0°), como antes, pero solo como último recurso.
    expect(resolveNavHeading({ gpsHeading: null, gpsHeadingAtMs: 0, deviceHeading: null, routeBearing: null, lastHeading: null, now })).toBe(0);
    // GPS con valor pero sin hora no vale como fresco.
    expect(resolveNavHeading({ ...base, gpsHeadingAtMs: null })).toBe(180);
  });

  it('MapView: el GPS registra su rumbo con hora y la orientación solo entra quieto', () => {
    // El watchPosition guarda el último rumbo de GPS y cuándo llegó.
    expect(mapSrc).toContain('gpsHeadingRef.current = heading');
    expect(mapSrc).toContain('gpsHeadingAtRef.current = Date.now()');
    // La orientación del teléfono vive en un listener propio solo en
    // navegación (en la brújula su botón es recentrar, así que su
    // listener nunca se enciende en navegación).
    expect(mapSrc).toContain('watchCompass(');
    expect(mapSrc).toContain('if (!navActive) return;');
    // Solo aplica si el GPS lleva más de 5 s sin rumbo, con zona
    // muerta de 3° para no re-renderizar por cada grado.
    expect(mapSrc).toContain('Date.now() - gpsHeadingAtRef.current < NAV_GPS_FRESH_MS');
    expect(mapSrc).toContain('headingDelta(prev, heading)');
    // El rumbo resuelto alimenta el mismo estado que la flecha, el
    // cono y la aguja.
    expect(mapSrc).toContain('resolveNavHeading({');
    expect(mapSrc).toContain('gpsHeading: gpsHeadingRef.current');
    expect(mapSrc).toContain('deviceHeading: heading');
    expect(mapSrc).toContain('routeBearing: routeBearingRef.current');
  });

  it('MapView: al iniciar, el rumbo inicial es el primer tramo de la ruta y se pide el permiso de orientación', () => {
    // Sin rumbo de GPS todavía, la flecha apunta por donde va la ruta
    // en vez de al norte; el GPS o la orientación la corrigen al llegar.
    // El rumbo sale de navRouteStepsRef: tramos en Transporte, pasos
    // en los demás modos.
    expect(mapSrc).toContain('routeBearingRef.current = routeStartBearing(navRouteStepsRef.current, origin)');
    expect(mapSrc).toContain('routeBearing: routeBearingRef.current');
    // iOS exige el permiso dentro del gesto (tap en «Iniciar ruta»).
    expect(mapSrc).toContain('requestCompassPermission()');
    // Tras un recálculo, quieto, la flecha vuelve al primer tramo de
    // la ruta nueva.
    expect(mapSrc).toContain('routeStartBearing(navRouteStepsRef.current, pos)');
  });

  it('la brújula, el cono y la flecha siguen el mismo rumbo unificado', () => {
    // MapCompass mueve cono y aguja con el rumbo que le pasa MapView;
    // GMap mueve la flecha y gira el mapa con el mismo. Con el mapa
    // girado al rumbo, la flecha apunta arriba (0°) y la aguja marca
    // el norte en pantalla (-rumbo del mapa); el cono ya descuenta el
    // rumbo del mapa (heading - map.getHeading()). La aguja conserva
    // su giro base de -45° de la #535.
    expect(compassSrc).toContain('overlay.current?.updateHeading(heading ?? null)');
    expect(compassSrc).toContain('rotate(${-mapHeading}deg)');
    expect(compassSrc).toContain('rotate(-45 12 12)');
    expect(gmapSrc).toContain('heading={navHeading}');
    expect(gmapSrc).toContain('rotate(${mapRotated ? 0 : heading}deg)');
  });
});
