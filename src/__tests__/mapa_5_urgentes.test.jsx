import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  isGpsNearActiveCity,
  updateMetroZones,
  METRO_ZONES,
  CITY_CENTERS,
} from '../lib/utils.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const mapViewSrc = read('../views/MapView.jsx');
const gmapSrc = read('../components/GMap.jsx');

// 5 urgentes del mapa (1 dic 2026, REPORTE-2.md): E-B (centrado sin
// gate de ciudad), E-A (la maniobra se desmonta al recalcular), R1
// (permiso de orientación fuera de gesto en el flujo #544), R2
// (bandera colgada sin GPS) y R5 (recálculo fallido congela la
// navegación). GPS en Guadalajara y en San Agustín, centros reales.

// GPS en Guadalajara (López Cotilla, junto a Villa Ganz) y en San
// Agustín (Tlajomulco), con los centros de ciudad reales.
const GPS_GDL = { lat: 20.6733, lng: -103.3722 };
const GPS_SAN_AGUSTIN = { lat: 20.5497, lng: -103.4481 };

describe('E-B: centrado inicial en el usuario con gate de ciudad', () => {
  let metroSnapshot;
  let centersSnapshot;
  beforeAll(() => {
    metroSnapshot = { ...METRO_ZONES };
    centersSnapshot = { ...CITY_CENTERS };
    updateMetroZones([
      { slug: 'guadalajara', state: 'Jalisco', metro_zone: 'guadalajara', lat: 20.6597, lng: -103.3496 },
      { slug: 'barcelona', state: 'Cataluña', lat: 41.3874, lng: 2.1686 },
    ]);
  });
  afterAll(() => {
    Object.keys(METRO_ZONES).forEach((k) => delete METRO_ZONES[k]);
    Object.assign(METRO_ZONES, metroSnapshot);
    Object.keys(CITY_CENTERS).forEach((k) => delete CITY_CENTERS[k]);
    Object.assign(CITY_CENTERS, centersSnapshot);
  });

  it('el gate distingue: GPS en Guadalajara NO está cerca de Barcelona, San Agustín SÍ de Guadalajara (#490)', () => {
    expect(isGpsNearActiveCity(GPS_GDL, 'barcelona')).toBe(false);
    expect(isGpsNearActiveCity(GPS_GDL, 'guadalajara')).toBe(true);
    expect(isGpsNearActiveCity(GPS_SAN_AGUSTIN, 'guadalajara')).toBe(true);
  });

  it('el efecto de centrado en el usuario aplica el mismo gate que el de ciudad', () => {
    // El efecto «Centrado inicial en el usuario» centra en el GPS
    // solo si está cerca de la ciudad activa; si está lejos, centra
    // en la ciudad elegida (nunca salta a Guadalajara con Barcelona
    // activa cuando el GPS llega tarde, después del montaje).
    expect(gmapSrc).toContain('if (isGpsNearActiveCity(userLocation, cityKey)) {');
    expect(gmapSrc).toContain('map.current.panTo({ lat: userLocation.lat, lng: userLocation.lng });');
    expect(gmapSrc).toContain('} else if (cityCenter?.lat && cityCenter?.lng) {');
    expect(gmapSrc).toContain('map.current.panTo(cityCenter);');
    // Las dependencias incluyen la ciudad, para que el gate se
    // re-evalúe si cambia la ciudad o llega su centro.
    expect(gmapSrc).toContain('}, [ok, mapReady, userLocation, selected, cityKey, cityCenter]);');
  });
});

describe('E-A: la sección de maniobra no se desmonta al recalcular', () => {
  it('se conserva la última maniobra y la sección la usa como respaldo', () => {
    expect(mapViewSrc).toContain('const lastNavManeuverRef = useRef(null);');
    expect(mapViewSrc).toContain('lastNavManeuverRef.current = { step: navNextStep, split: navNextSplit, metersToTurn: navProgress.metersToTurn };');
    expect(mapViewSrc).toContain('const maneuverStep = navNextStep ?? lastNavManeuverRef.current?.step;');
    expect(mapViewSrc).toContain('const maneuverSplit = navNextSplit ?? lastNavManeuverRef.current?.split;');
    expect(mapViewSrc).toContain('const maneuverMeters = navProgress?.metersToTurn ?? lastNavManeuverRef.current?.metersToTurn;');
    // La sección se monta con la maniobra guardada, no solo con la
    // fresca: al cambiar de modo o desviarse sigue montada con la
    // última instrucción y la tarjeta no cambia de alto. En
    // Transporte no se monta: ahí va la barra de tramos.
    expect(mapViewSrc).toContain('const navManeuverSection = navActive && routeMode !== "TRANSIT" && maneuverStep && maneuverSplit');
    // 6 dic 2026, Jonathan: sin emoji en la barra de maniobra —
    // el icono de maniobra ya no se pinta (la dirección sigue en
    // el texto de la acción); la distancia sí se queda.
    expect(mapViewSrc).not.toContain('routeStepManeuverIcon(maneuverStep.maneuver)');
    expect(mapViewSrc).toContain('formatRouteDistance(maneuverMeters)');
  });

  it('al salir de navegación la maniobra guardada se limpia', () => {
    expect(mapViewSrc).toContain('lastNavManeuverRef.current = null;');
  });
});

describe('R1: el permiso de orientación se pide dentro del gesto', () => {
  it('se pide en el tap de «Iniciar ruta» de la primera tarjeta y una sola vez por sesión', () => {
    // El tap marca la bandera y la navegación arranca después, en un
    // efecto fuera de gesto: el permiso tiene que pedirse en el tap.
    const fnStart = mapViewSrc.indexOf('const startRouteFromCard = () => {');
    const fn = mapViewSrc.slice(fnStart, mapViewSrc.indexOf('};', fnStart));
    expect(fn).toContain('askCompassPermissionOnce();');
    // startNavigation también lo pide por el mismo helper (barra de
    // vista previa), pero el helper solo lo pide la primera vez.
    expect(mapViewSrc).toContain('const compassPermissionAskedRef = useRef(false);');
    expect(mapViewSrc).toContain('if (compassPermissionAskedRef.current) return;');
    // Una sola llamada real a requestCompassPermission en todo
    // MapView: dentro del helper, no una por arranque.
    expect((mapViewSrc.match(/requestCompassPermission\(\)/g) || []).length).toBe(1);
    expect(mapViewSrc).toContain('askCompassPermissionOnce();');
  });
});

describe('R2: la bandera no queda colgada sin GPS', () => {
  it('sin GPS el tap pide ubicación, avisa y amplía, pero NO deja la bandera puesta', () => {
    const fnStart = mapViewSrc.indexOf('const startRouteFromCard = () => {');
    const fn = mapViewSrc.slice(fnStart, mapViewSrc.indexOf('};', fnStart));
    // Tanda C: también con ubicación guardada pero no fresca.
    expect(fn).toContain('if (!userCoords || !userCoordsFresh) {');
    expect(fn).toContain('requestLocation();');
    expect(fn).toContain('toast$("Activa tu ubicación para iniciar la ruta");');
    expect(fn).toContain('setMapFullScreen(true);');
    // El `return` del bloque sin GPS está antes de marcar la bandera:
    // al conceder el permiso después, la navegación no arranca sola;
    // se arranca con otro tap en «Iniciar ruta» (barra de previa).
    const noGps = fn.slice(fn.indexOf('if (!userCoords || !userCoordsFresh) {'));
    expect(noGps.indexOf('return;')).toBeLessThan(noGps.indexOf('startNavWhenReadyRef.current = mapPin.id')); 
  });

  it('red de seguridad: con la bandera puesta y la ruta en idle sin GPS, la bandera se limpia', () => {
    expect(mapViewSrc).toContain('if (routeStatus === "idle" && !userCoords) { startNavWhenReadyRef.current = null; return; }');
    expect(mapViewSrc).toContain('}, [routeInfo, routeStatus, mapPin, mapFullScreen, userCoords]);');
  });
});

describe('R5: recálculo fallido en navegación no congela el panel', () => {
  it('en navegación no se vacía routeInfo ni se quita la línea al pedir la ruta nueva', () => {
    // Fuera de navegación sí se vacía (la tarjeta muestra
    // «Calculando ruta…»); en navegación la ruta vieja se conserva
    // hasta que llegue la nueva, para que el panel no se desmonte.
    expect(gmapSrc).toContain('if (!navActive) {\n      clearOldRoute();\n      onRouteInfoRef.current?.(null);\n    }');
  });

  it('tras los 2 reintentos, en navegación se conserva la ruta vieja: sin null, sin flyToLocation', () => {
    // Decisión documentada en la PR: mantener la ruta vieja visible
    // y el progreso por proximidad. El watch sigue calculando
    // progreso y llegada con los pasos viejos, y si el usuario sigue
    // fuera de ruta dispara otro navRecalcSeq (con sus 2 reintentos
    // silenciosos). Sin flyToLocation: su setZoom pausaba el
    // seguimiento 15 s.
    expect(gmapSrc).toContain('if (navActive) {\n              onRouteStatusRef.current?.(failStatus);\n              return;\n            }');
    // Los 2 reintentos silenciosos (E2) siguen intactos.
    expect(gmapSrc).toContain('if (attempt < 2) {');
    // La línea vieja solo se quita cuando la nueva ya está.
    expect(gmapSrc).toContain('if (activeDirectionsRef.current && activeDirectionsRef.current !== directionsRenderer) {');
    // La petición en curso se limpia al re-ejecutar el efecto.
    expect(gmapSrc).toContain('if (pendingRenderer && pendingRenderer !== activeDirectionsRef.current) {');
  });

  it('fuera de navegación el fallo sigue como antes: acerca al pin y vacía la ruta', () => {
    expect(gmapSrc).toContain('if (map.current) flyToLocation(map.current, dest.lat, dest.lng, selectionZoom(map.current.getZoom()), pinCenterOffsetRef.current);');
  });
});
