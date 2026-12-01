import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  ROUTE_MODES,
  getRouteMode,
  formatRouteDistance,
  formatRouteDuration,
  stripRouteHtml,
  parseRouteSteps,
  routeStepManeuverIcon,
} from '../lib/route.js';
import { GAS_BRANDS, isKnownGasBrand } from '../lib/gasBrands.js';

const gmapSrc = readFileSync(new URL('../components/GMap.jsx', import.meta.url), 'utf8');
const mapSrc = readFileSync(new URL('../views/MapView.jsx', import.meta.url), 'utf8');
const preloadSrc = readFileSync(new URL('../lib/googleMapsPreload.js', import.meta.url), 'utf8');
const routeSrc = readFileSync(new URL('../lib/route.js', import.meta.url), 'utf8');

// 29 nov 2026 (Jonathan: «De momento aplica el 1 y 4 en los servicios
// solo gas y cajeros»): M1 rutas en vivo en el mapa (a pie/en auto/en
// bici) y M4 filtros de servicios solo gas y cajeros, sin farmacia.
//
// CORRECCIÓN 30 nov 2026 (Jonathan tenía razón: antes de la #519 la
// ruta SÍ seguía las calles): la #519 afirmó que DirectionsService /
// DirectionsRenderer se habían eliminado de la API weekly (v3.66) y
// los cambió por la clase Route (Routes API, NO habilitada → 403) con
// una línea recta punteada «aproximada». Esa afirmación era falsa:
// verificado en vivo, el archivo weekly SÍ exporta ambas clases (el
// constructor solo avisa deprecación por consola). La ruta vuelve a
// dibujarse por las calles con DirectionsService/DirectionsRenderer
// como ÚNICO camino, y la línea punteada se quitó por completo
// (Jonathan 30 nov: «Eso de la línea punteada quítalo, no es
// necesario»): si Directions no existe o la ruta falla, no se dibuja
// ninguna línea, solo se acerca al pin.
//
// 30 nov 2026 (Jonathan, con captura: el panel de modos quedaba
// tapado detrás de la tarjeta del pin): el panel flotante se quitó
// por completo y los controles viven DENTRO de la tarjeta del pin
// (`routeControls` en `MapView.jsx`): solo píldoras Auto / A pie /
// Bici + distancia y tiempo en texto corto, con ruta activa. El panel
// quedaba tapado porque la tarjeta pinta con zIndex 100000 por encima
// del contenedor del mapa (zIndex 99999) y el panel, aunque tenía
// zIndex 100001, no salía de su propio contexto de apilamiento.
// Vale para las tres tarjetas (negocio, servicio y evento).
describe('mapa: rutas en vivo (M1)', () => {
  it('hay tres modos: a pie, en auto y en bici', () => {
    expect(ROUTE_MODES.map((m) => m.id)).toEqual(['DRIVING', 'WALKING', 'BICYCLING']);
    expect(getRouteMode('WALKING').label).toBe('A pie');
    expect(getRouteMode('DRIVING').label).toBe('Auto');
    expect(getRouteMode('BICYCLING').label).toBe('Bici');
    expect(getRouteMode('LOCO').id).toBe('DRIVING');
  });

  it('el resumen se formatea en español (m/km, min/h)', () => {
    expect(formatRouteDistance(850)).toBe('850 m');
    expect(formatRouteDistance(8100)).toBe('8.1 km');
    expect(formatRouteDistance(NaN)).toBe('');
    expect(formatRouteDuration(300)).toBe('5 min');
    expect(formatRouteDuration(3600)).toBe('1 h');
    expect(formatRouteDuration(5400)).toBe('1 h 30 min');
    expect(formatRouteDuration(NaN)).toBe('');
  });

  it('la ruta por las calles usa DirectionsService/DirectionsRenderer (con guarda)', () => {
    // El guarda, como antes de la #519: solo si las clases existen.
    expect(gmapSrc).toContain("typeof maps.DirectionsService !== 'function'");
    expect(gmapSrc).toContain("typeof maps.DirectionsRenderer !== 'function'");
    expect(gmapSrc).toContain('new maps.DirectionsService()');
    expect(gmapSrc).toContain('new maps.DirectionsRenderer({');
    expect(gmapSrc).toContain('directionsService.route(');
    expect(gmapSrc).toContain('directionsRenderer.setDirections(result)');
    // Polilínea azul Google #4285F4 (30 nov 2026, Jonathan: «la línea
    // de la ruta va en azul como la de Google»), peso 5, y cámara con
    // hueco arriba para la tarjeta del pin (compactada: 320).
    expect(gmapSrc).toContain('strokeColor: "#4285F4"');
    expect(gmapSrc).not.toContain('strokeColor: "#6366F1"');
    expect(gmapSrc).toContain('strokeWeight: 5');
    expect(gmapSrc).toContain('top: 320');
    // El modo de viaje es el del panel (auto/pie/bici), no fijo a auto.
    expect(gmapSrc).toContain('maps.TravelMode[routeMode]');
    // La distancia y el tiempo del panel salen de la ruta real (legs).
    expect(gmapSrc).toContain('leg.distance.value');
    expect(gmapSrc).toContain('leg.duration.value');
    // Nada de la clase Route ni de computeRouteOnMap en el mapa ni en route.js.
    expect(gmapSrc).not.toContain('computeRouteOnMap');
    expect(gmapSrc).not.toContain('clearRoutePolylines');
    expect(gmapSrc).not.toContain('Route.computeRoutes');
    expect(routeSrc).not.toContain('computeRouteOnMap');
    expect(routeSrc).not.toContain('Route.computeRoutes');
    expect(routeSrc).not.toContain('importLibrary');
  });

  it('la lista de pasos sale de leg.steps (texto plano, sin HTML)', () => {
    // Las instrucciones de Google vienen con HTML: se quitan las
    // etiquetas y se dejan en texto plano, sin inyectar HTML en el DOM.
    expect(stripRouteHtml('Turn <b>right</b> onto <b>Av. Niños Héroes</b>')).toBe('Turn right onto Av. Niños Héroes');
    expect(stripRouteHtml('Head <b>south</b> on <b>C. Cardenal</b>')).toBe('Head south on C. Cardenal');
    expect(stripRouteHtml('Gira &amp; sigue')).toBe('Gira & sigue');
    expect(stripRouteHtml('')).toBe('');
    expect(stripRouteHtml(null)).toBe('');
    // Los pasos se mapean con texto, distancia y maniobra; sin texto
    // no hay paso.
    const steps = parseRouteSteps({
      steps: [
        { instructions: 'Turn <b>right</b> onto <b>Av. Juárez</b>', distance: { value: 850 }, maneuver: 'turn-right' },
        { instructions: 'Continue <b>straight</b>', distance: { value: 1200 }, maneuver: 'straight' },
        { instructions: '', distance: { value: 10 }, maneuver: 'turn-left' },
        { instructions: '<b>At the roundabout</b>', distance: {}, maneuver: 'roundabout-right' },
      ],
    });
    expect(steps).toEqual([
      { text: 'Turn right onto Av. Juárez', distanceMeters: 850, maneuver: 'turn-right' },
      { text: 'Continue straight', distanceMeters: 1200, maneuver: 'straight' },
      { text: 'At the roundabout', distanceMeters: null, maneuver: 'roundabout-right' },
    ]);
    expect(parseRouteSteps(null)).toEqual([]);
    expect(parseRouteSteps({})).toEqual([]);
    // Icono de maniobra por paso (glifo de flecha).
    expect(routeStepManeuverIcon('turn-left')).toBe('↰');
    expect(routeStepManeuverIcon('turn-right')).toBe('↱');
    expect(routeStepManeuverIcon('straight')).toBe('↑');
    expect(routeStepManeuverIcon('roundabout-right')).toBe('↻');
    expect(routeStepManeuverIcon('loco')).toBe('→');
    // GMap pasa los pasos por el mismo canal que el resumen.
    expect(gmapSrc).toContain('parseRouteSteps(leg)');
    expect(gmapSrc).toContain('steps: parseRouteSteps(leg)');
  });

  it('la tarjeta muestra la lista de pasos desplegable (sin ruta no hay lista)', () => {
    // Desplegable «Ver pasos (N)» / «Ocultar pasos», cerrada por
    // defecto, con desplazamiento propio si es larga.
    expect(mapSrc).toContain('Ver pasos (${routeInfo.steps.length})');
    expect(mapSrc).toContain('Ocultar pasos');
    expect(mapSrc).toContain('routeInfo?.steps?.length > 0');
    expect(mapSrc).toContain('routeStepManeuverIcon(s.maneuver)');
    expect(mapSrc).toContain('maxHeight: 180');
    expect(mapSrc).toContain('overflowY: "auto"');
    // Cada paso con su texto y su distancia.
    expect(mapSrc).toContain('{s.text}');
    expect(mapSrc).toContain('formatRouteDistance(s.distanceMeters)');
    // La lista se cierra sola al cambiar de pin o de modo.
    expect(mapSrc).toContain('setShowRouteSteps(false)');
    expect(mapSrc).toContain('[mapPin?.id, routeMode]');
    // Sin inyectar HTML: el texto del paso va como hijo React.
    expect(mapSrc).not.toContain('dangerouslySetInnerHTML');
  });

  it('la tarjeta del pin es compacta y no tapa el botón de salir ni el inicio de la ruta', () => {
    // Anclada debajo del botón de salir de pantalla completa (44 px
    // desde safeAreaTop(16)): empieza 12 px más abajo, no en 15%/20%.
    expect((mapSrc.match(/top: safeAreaTop\(72\)/g) || []).length).toBe(3);
    expect(mapSrc).not.toContain('top: "15%"');
    expect(mapSrc).not.toContain('top: "20%"');
    // Menos alto vertical: banner de negocio 160 → 110, foto de
    // evento 373 → 260, títulos y rellenos más justos.
    expect(mapSrc).toContain('height: 110');
    expect(mapSrc).not.toContain('height: 160');
    expect(mapSrc).toContain('height: 260');
    expect(mapSrc).not.toContain('height: 373');
    expect(mapSrc).toContain('padding: "10px 14px 12px"');
    expect(mapSrc).toContain('padding: "12px 14px 10px"');
  });

  it('no hay línea punteada aproximada en ningún lado', () => {
    // Ni el código de la recta ni la etiqueta «Ruta aproximada».
    expect(routeSrc).not.toContain('approximate');
    expect(routeSrc).not.toContain('repeat: "20px"');
    expect(routeSrc).not.toContain('Polyline');
    expect(gmapSrc).not.toContain('repeat: "20px"');
    expect(gmapSrc).not.toContain('Ruta aproximada');
    expect(mapSrc).not.toContain('Ruta aproximada');
    expect(mapSrc).not.toContain('approximate');
    // Si Directions no existe o la ruta falla, el efecto solo acerca
    // al pin (sin dibujar nada) y quita el renderer anterior.
    expect(gmapSrc).toContain('directionsRenderer.setMap(null)');
    expect(gmapSrc).toContain('ninguna línea, solo acercar al pin');
    expect(mapSrc).toContain('Calculando ruta');
  });

  it('el mapa ya no precarga la librería routes', () => {
    expect(preloadSrc).toContain('libraries=places,marker');
    expect(preloadSrc).not.toContain('libraries=places,marker,routes');
  });

  it('la tarjeta del pin tiene botón Ruta y las píldoras de modo dentro (sin panel flotante)', () => {
    expect(mapSrc).toContain('onClick={openRoute}');
    expect(mapSrc).toContain('ROUTE_MODES.map');
    expect(mapSrc).toContain('routeMode={routeMode}');
    expect(mapSrc).toContain('onRouteInfo={setRouteInfo}');
    // El cambio de modo o de pantalla completa vuelve a dibujar la ruta.
    expect(gmapSrc).toContain('prev.showRoute === next.showRoute');
    expect(gmapSrc).toContain('prev.routeMode === next.routeMode');
    // No hay panel flotante de ruta: ni su título, ni su X, ni su
    // posición fija arriba (era lo que quedaba tapado detrás de la
    // tarjeta). La X de la tarjeta solo cierra el pin (y con él la
    // ruta); la de «Activar GPS» sigue dentro de la tarjeta.
    expect(mapSrc).not.toContain('Cerrar ruta');
    expect(mapSrc).not.toContain('Ruta a {mapPin.name');
    expect(mapSrc).not.toContain('safeAreaTop(12)');
    // Las píldoras viven DENTRO de la tarjeta: el helper se usa en
    // las tres tarjetas (negocio, servicio y evento).
    expect((mapSrc.match(/\{routeControls\(/g) || []).length).toBe(3);
    expect(mapSrc).toContain('{routeControls(true)}');
    // Al tocar una píldora cambia el travelMode (sin abrir el detalle
    // del evento, cuyo contenedor tiene onClick propio).
    expect(mapSrc).toContain('e.stopPropagation(); setRouteMode(m.id)');
    // El resumen corto (distancia • tiempo) vive en la tarjeta, y
    // sin GPS la tarjeta pide activar la ubicación.
    expect(mapSrc).toContain('formatRouteDistance(routeInfo.distanceMeters)');
    expect(mapSrc).toContain('formatRouteDuration(routeInfo.durationSeconds)');
    expect(mapSrc).toContain('Calculando ruta');
    expect(mapSrc).toContain('Activa tu ubicación para ver la ruta');
  });
});

describe('mapa: servicios gas y cajeros (M4)', () => {
  it('solo hay servicios de Gas y Cajero (Jonathan: sin farmacia)', () => {
    expect(gmapSrc).toContain('gas_station');
    expect(gmapSrc).toContain('"atm"');
    expect(mapSrc).toContain('Gasolinera');
    expect(mapSrc).toContain('Cajero automático');
    expect(mapSrc).not.toContain('farmacia');
    expect(mapSrc).not.toContain('Farmacia');
    expect(mapSrc).not.toContain('pharmacy');
    expect(gmapSrc).not.toContain('pharmacy');
    expect(gmapSrc).not.toContain('💊');
  });

  it('no hay píldoras de servicios: se quitaron por completo para reducir espacio', () => {
    expect(mapSrc).not.toContain('utilityFilter');
    expect(mapSrc).not.toContain('setUtilityFilter');
    expect(mapSrc).not.toContain('gas_station", label: "Gas"');
    expect(gmapSrc).not.toContain('utilityFilter');
  });

  it('los servicios se buscan con la Places API (New), no con PlacesService (eliminado en v3.66)', () => {
    expect(gmapSrc).toContain('https://places.googleapis.com/v1/places:searchNearby');
    expect(gmapSrc).toContain('includedTypes: [type]');
    expect(gmapSrc).toContain("X-Goog-Api-Key");
    expect(gmapSrc).not.toContain('PlacesService');
    expect(gmapSrc).not.toContain('nearbySearch');
  });

  it('siempre prendidos: solo las 5 más cercanas de cada tipo, ordenadas por distancia', () => {
    expect(gmapSrc).toContain('UTILITY_TYPES');
    expect(gmapSrc).toContain('UTILITY_TYPES.forEach((type)');
    // Gas pide 20 porque el filtro de marcas descarta las sin marca
    // y hay que poder completar las 5; la API cobra por consulta,
    // no por resultado. Cajeros siguen pidiendo 5.
    expect(gmapSrc).toContain("maxResultCount: type === 'gas_station' ? 20 : 5");
    expect(gmapSrc).toContain("rankPreference: 'DISTANCE'");
    expect(gmapSrc).toContain('haversineMeters');
    expect(gmapSrc).toContain('.slice(0, 5)');
    expect(gmapSrc).not.toContain('maxResultCount: 10');
  });

  it('sin GPS no se consultan servicios; la consulta no se repite en cada paneo', () => {
    expect(gmapSrc).toContain('hasUserLocation');
    expect(gmapSrc).toContain('if (!hasUserLocation) return;');
    // Las dependencias son el mapa listo, la ciudad y si hay GPS —
    // ni el centro del mapa ni la ubicación continua están, así que
    // un paneo (o cada actualización del GPS) no vuelve a consultar.
    expect(gmapSrc).toContain('[ok, mapReady, cityKey, hasUserLocation]');
  });

  it('el pin de servicio abre su tarjeta', () => {
    expect(gmapSrc).toContain('_isUtility: true');
    expect(gmapSrc).toContain('_utilityType: type');
    expect(mapSrc).toContain('mapPin._isUtility');
    expect(mapSrc).toContain('Cajero automático');
    expect(mapSrc).toContain('Gasolinera');
  });

  it('la tarjeta del servicio muestra su distancia y Cómo llegar', () => {
    expect(mapSrc).toContain('de ti');
    expect(mapSrc).toContain('getKm(userCoords.lat, userCoords.lng, parseFloat(mapPin.lat), parseFloat(mapPin.lng))');
  });
});

describe('mapa: gasolineras solo de marca conocida (30 nov 2026)', () => {
  it('Refa Aceite queda fuera: es una refaccionaria, no una gasolinera', () => {
    expect(isKnownGasBrand('Refa Aceite')).toBe(false);
    expect(isKnownGasBrand('Refaccionaria Zapata')).toBe(false);
    expect(isKnownGasBrand('Aceites y Lubricantes Sam')).toBe(false);
  });

  it('las marcas conocidas pasan, de México y del mundo', () => {
    expect(isKnownGasBrand('Pemex')).toBe(true);
    expect(isKnownGasBrand('Gasolinera Pemex')).toBe(true);
    expect(isKnownGasBrand('Shell')).toBe(true);
    expect(isKnownGasBrand('TotalEnergies Las Conchitas')).toBe(true);
    expect(isKnownGasBrand('Repsol')).toBe(true);
    expect(isKnownGasBrand('Oxxo Gas')).toBe(true);
    expect(isKnownGasBrand('BP')).toBe(true);
    expect(isKnownGasBrand('Cepsa')).toBe(true);
    expect(isKnownGasBrand('YPF')).toBe(true);
    expect(isKnownGasBrand('Copec')).toBe(true);
    expect(isKnownGasBrand('7-Eleven')).toBe(true);
    expect(isKnownGasBrand("Sam's Club")).toBe(true);
  });

  it('una independiente sin marca queda fuera', () => {
    expect(isKnownGasBrand('Gasolinera Vásquez')).toBe(false);
    expect(isKnownGasBrand('Gasolinera El Cien')).toBe(false);
    expect(isKnownGasBrand('Gasolinera')).toBe(false);
    expect(isKnownGasBrand('La Gasolinera')).toBe(false);
    expect(isKnownGasBrand('')).toBe(false);
    expect(isKnownGasBrand(null)).toBe(false);
  });

  it('la comparación ignora mayúsculas y acentos', () => {
    expect(isKnownGasBrand('PEMEX')).toBe(true);
    expect(isKnownGasBrand('TOTALENERGIES')).toBe(true);
    expect(isKnownGasBrand('Súper Servicio')).toBe(true);
    expect(isKnownGasBrand('La Gas')).toBe(true);
  });

  it('la lista es mundial y amplia, no solo de México', () => {
    expect(GAS_BRANDS.length).toBeGreaterThan(50);
    for (const brand of ['Shell', 'Pemex', 'Repsol', 'Cepsa', 'YPF', 'Copec', 'Ipiranga', 'Petro-Canada', 'Eneos', 'Aramco']) {
      expect(GAS_BRANDS).toContain(brand);
    }
  });

  it('el filtro se aplica solo a gasolineras, antes de ordenar y recortar a 5', () => {
    expect(gmapSrc).toContain('isKnownGasBrand');
    expect(gmapSrc).toContain("type !== 'gas_station' || isKnownGasBrand(place.displayName?.text)");
    // El filtro vive antes de ordenar por haversine y del recorte.
    const filterAt = gmapSrc.indexOf("type !== 'gas_station' || isKnownGasBrand");
    const sortAt = gmapSrc.indexOf('.sort((a, b) => haversineMeters');
    const sliceAt = gmapSrc.indexOf('.slice(0, 5)');
    expect(filterAt).toBeGreaterThan(-1);
    expect(sortAt).toBeGreaterThan(filterAt);
    expect(sliceAt).toBeGreaterThan(sortAt);
    // Y la lista de marcas vive en su propio módulo, fácil de ampliar.
    expect(gmapSrc).toContain("from \"../lib/gasBrands.js\"");
  });

  it('los cajeros no se filtran por marca: pasan tal cual vengan', () => {
    // El filtro solo se aplica cuando el tipo es gas_station; para
    // 'atm' la condición `type !== 'gas_station'` ya deja pasar.
    expect(gmapSrc).toContain("type !== 'gas_station' || isKnownGasBrand");
    expect(gmapSrc).not.toContain("type === 'atm' && isKnownGasBrand");
  });
});
