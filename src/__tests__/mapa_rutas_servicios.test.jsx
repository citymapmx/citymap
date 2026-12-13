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
  it('hay cuatro modos: a pie, en auto, en bici y en transporte (5 dic 2026, propuesta 2)', () => {
    expect(ROUTE_MODES.map((m) => m.id)).toEqual(['DRIVING', 'TRANSIT', 'WALKING', 'BICYCLING']);
    expect(getRouteMode('WALKING').label).toBe('A pie');
    expect(getRouteMode('DRIVING').label).toBe('Auto');
    expect(getRouteMode('BICYCLING').label).toBe('Bici');
    expect(getRouteMode('TRANSIT').label).toBe('Transporte');
    expect(getRouteMode('TRANSIT').emoji).toBe('🚌');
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
    // Polilínea azul claro #29B6F6 (13 dic 2026, Jonathan: «usa un
    // color azul más claro para las rutas»; antes azul Google
    // #4285F4 del 30 nov), peso 6, y cámara con hueco arriba para
    // la tarjeta del pin (MAPA-R10, tanda 1: el hueco ya no es el
    // 248 fijo, es el borde inferior real medido — routeFitPadding —
    // con 248 solo como fallback sin medición). A pie la línea se
    // apaga y mandan las bolitas animadas (ruta_a_pie_bolitas).
    expect(gmapSrc).toContain('polylineOptions: routePolylineOptions(routeMode, walkingDots)');
    expect(routeSrc).toContain('export const ROUTE_LINE_COLOR = "#29B6F6"');
    expect(gmapSrc).not.toContain('strokeColor: "#4285F4"');
    expect(gmapSrc).not.toContain('strokeColor: "#6366F1"');
    expect(routeSrc).toContain('strokeWeight: 6');
    expect(gmapSrc).toContain('routeFitPadding(pinCenterOffsetRef.current)');
    expect(gmapSrc).not.toContain('top: 248');
    expect(gmapSrc).not.toContain('top: 320');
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
    // Los pasos se mapean con texto, distancia, maniobra y geometría
    // (polilínea del paso + extremos, para la navegación guiada del
    // 30 nov 2026); sin texto no hay paso. Sin geometría en la
    // entrada, el path queda vacío y los extremos en null.
    const steps = parseRouteSteps({
      steps: [
        { instructions: 'Turn <b>right</b> onto <b>Av. Juárez</b>', distance: { value: 850 }, maneuver: 'turn-right', path: [{ lat: 20.6, lng: -103.4 }, { lat: 20.61, lng: -103.41 }], start_location: { lat: 20.6, lng: -103.4 }, end_location: { lat: 20.61, lng: -103.41 } },
        { instructions: 'Continue <b>straight</b>', distance: { value: 1200 }, maneuver: 'straight' },
        { instructions: '', distance: { value: 10 }, maneuver: 'turn-left' },
        { instructions: '<b>At the roundabout</b>', distance: {}, maneuver: 'roundabout-right' },
      ],
    });
    expect(steps).toEqual([
      { text: 'Turn right onto Av. Juárez', distanceMeters: 850, maneuver: 'turn-right', path: [{ lat: 20.6, lng: -103.4 }, { lat: 20.61, lng: -103.41 }], startLocation: { lat: 20.6, lng: -103.4 }, endLocation: { lat: 20.61, lng: -103.41 } },
      { text: 'Continue straight', distanceMeters: 1200, maneuver: 'straight', path: [], startLocation: null, endLocation: null },
      { text: 'At the roundabout', distanceMeters: null, maneuver: 'roundabout-right', path: [], startLocation: null, endLocation: null },
    ]);
    // Las coordenadas de Google son objetos LatLng con métodos
    // lat()/lng(), no propiedades: también se leen así.
    const latLngSteps = parseRouteSteps({
      steps: [{ instructions: 'Head north', distance: { value: 100 }, maneuver: 'straight', path: [{ lat: () => 20.6, lng: () => -103.4 }], start_location: { lat: () => 20.6, lng: () => -103.4 }, end_location: { lat: () => 20.61, lng: () => -103.41 } }],
    });
    expect(latLngSteps[0].path).toEqual([{ lat: 20.6, lng: -103.4 }]);
    expect(latLngSteps[0].startLocation).toEqual({ lat: 20.6, lng: -103.4 });
    expect(latLngSteps[0].endLocation).toEqual({ lat: 20.61, lng: -103.41 });
    expect(parseRouteSteps(null)).toEqual([]);
    expect(parseRouteSteps({})).toEqual([]);
    // Icono de maniobra por paso (glifo de flecha).
    expect(routeStepManeuverIcon('turn-left')).toBe('↰');
    expect(routeStepManeuverIcon('turn-right')).toBe('↱');
    expect(routeStepManeuverIcon('straight')).toBe('↑');
    expect(routeStepManeuverIcon('roundabout-right')).toBe('↻');
    expect(routeStepManeuverIcon('loco')).toBe('→');
    // GMap pasa los pasos por el mismo canal que el resumen; en
    // transporte con el detalle de cada tramo (5 dic 2026).
    expect(gmapSrc).toContain('parseRouteSteps(leg, isTransit)');
    expect(gmapSrc).toContain('steps: parseRouteSteps(leg, isTransit)');
  });

  it('la tarjeta ya NO muestra la lista de pasos desplegable (2 dic 2026, Jonathan: fuera «Ver pasos») — los pasos siguen en routeInfo y en la maniobra', () => {
    // «Ver pasos (N)» / «Ocultar pasos» fuera de la tarjeta: era la
    // única forma de ver los pasos antes de arrancar, pero una vez
    // navegando el panel de maniobra dice cada giro. La lista, su
    // botón, su estado y el parámetro hideSteps ya no existen.
    expect(mapSrc).not.toContain('Ver pasos (${routeInfo.steps.length})');
    expect(mapSrc).not.toContain('Ocultar pasos');
    expect(mapSrc).not.toContain('showRouteSteps');
    expect(mapSrc).not.toContain('hideSteps');
    expect(mapSrc).not.toContain('maxHeight: 180');
    expect(mapSrc).not.toContain('routeStepManeuverIcon(s.maneuver)');
    // Los pasos siguen llegando en routeInfo (de leg.steps) y la
    // maniobra de navegación los sigue usando: el parseo no se
    // toca. 6 dic 2026, Jonathan: el icono ya no se pinta en la
    // barra de maniobra (sin emoji; la dirección sigue en el texto).
    expect(mapSrc).toContain('routeInfo?.steps?.length');
    expect(mapSrc).not.toContain('routeStepManeuverIcon(maneuverStep.maneuver)');
    // Sin inyectar HTML: el texto del paso va como hijo React.
    expect(mapSrc).not.toContain('dangerouslySetInnerHTML');
  });

  it('la tarjeta del pin va centrada en incrustado y pegada arriba a pantalla completa (30 nov 2026, Jonathan: la de arriba completa no le gustó en vivo)', () => {
    // En el mapa incrustado la tarjeta es flotante y redondeada,
    // CENTRADA en la sección del mapa (top/left 50% + x/y -50%, ancho
    // fijo 280 evento / 320 negocio y servicio); a pantalla completa
    // va pegada hasta arriba (top en el safe area, sin franja de mapa
    // por encima) a todo lo ancho. Son 4: las tres tarjetas + la
    // compacta de navegación (30 nov 2026), con el mismo posicionado.
    expect((mapSrc.match(/top: mapFullScreen \? safeAreaTop\(0\) : "50%"/g) || []).length).toBe(4);
    expect((mapSrc.match(/left: mapFullScreen \? 0 : "50%"/g) || []).length).toBe(4);
    expect((mapSrc.match(/x: mapFullScreen \? 0 : "-50%"/g) || []).length).toBe(4);
    expect((mapSrc.match(/y: mapFullScreen \? 0 : "-50%"/g) || []).length).toBe(4);
    expect(mapSrc).toContain('width: mapFullScreen ? undefined : 280');
    expect((mapSrc.match(/width: mapFullScreen \? undefined : 320/g) || []).length).toBe(3);
    expect(mapSrc).not.toContain('top: "15%"');
    expect(mapSrc).not.toContain('top: "20%"');
    expect(mapSrc).not.toContain('top: mapFullScreen ? safeAreaTop(72) : 0');
    // Esquinas redondeadas en las cuatro, en incrustado y a pantalla
    // completa (30 nov 2026, Jonathan): la tarjeta no llega hasta
    // arriba del todo (safe area), así que las de arriba también van
    // redondeadas; antes eran cuadradas arriba a pantalla completa.
    expect((mapSrc.match(/borderRadius: 24/g) || []).length).toBe(4);
    expect(mapSrc).not.toContain('borderRadius: mapFullScreen ? "0 0 24px 24px" : 24');
    // La salida de framer-motion conserva el centrado en incrustado
    // (x/y -50%) y no lo necesita a pantalla completa.
    expect(mapSrc).toContain('x: "-50%", y: "-50%"');
    // Las tarjetas viven dentro del envoltorio del mapa (su ref ancla
    // la medición del alto de la tarjeta).
    expect(mapSrc).toContain('ref={mapWrapRef}');
    // Póster libre (13 dic 2026, Jonathan, opción A): la imagen de
    // evento y negocio va completa en proporción natural con tope
    // de alto, sin las cajas fijas de antes (260 evento, 110
    // negocio). El emoji sin foto conserva su caja de 110.
    expect(mapSrc).toContain('maxHeight: "min(46vh, 380px)", objectFit: "contain"');
    expect(mapSrc).toContain('maxHeight: "min(34vh, 240px)", objectFit: "contain"');
    expect(mapSrc).not.toContain('height: navActive ? 64 : 110');
    expect(mapSrc).not.toContain('height: 160');
    expect(mapSrc).not.toContain('height: navActive ? 64 : 260');
    expect(mapSrc).not.toContain('height: 373');
    expect(mapSrc).toContain('padding: "10px 14px 12px"');
    // Servicio y compacta con el inferior en 6 (30 nov 2026,
    // tarjeta del pin: quitar el espacio muerto blanco).
    expect(mapSrc).toContain('padding: "12px 14px 6px"');
  });

  it('no hay línea punteada aproximada en ningún lado', () => {
    // Ni el código de la recta ni la etiqueta «Ruta aproximada».
    // Las bolitas a pie del 13 dic 2026 no son esto: siguen las
    // calles de la ruta real de Directions (ruta_a_pie_bolitas).
    expect(routeSrc).not.toContain('approximate');
    expect(routeSrc).not.toContain('repeat: "20px"');
    expect(routeSrc).not.toContain('new maps.Polyline');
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

  it('la tarjeta del pin tiene botón Iniciar ruta y las píldoras de modo dentro (sin panel flotante)', () => {
    expect(mapSrc).toContain('onClick={startRouteFromCard}');
    expect(mapSrc).toContain('ROUTE_MODES.map');
    expect(mapSrc).toContain('routeMode={routeMode}');
    expect(mapSrc).toContain('routeAltIndex={routeAltIndex}');
    // onRouteInfo es un callback estable (useCallback, N-R2): la ruta
    // nueva resetea la alternativa elegida en transporte.
    expect(mapSrc).toContain('onRouteInfo={handleRouteInfo}');
    expect(mapSrc).toContain('setRouteAltIndex(0);');
    expect(mapSrc).toContain('setRouteInfo(info);');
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
    // las tres tarjetas (negocio, servicio y evento) + la compacta de
    // navegación (30 nov 2026).
    expect((mapSrc.match(/\{routeControls\(/g) || []).length).toBe(4);
    // La tarjeta de evento usa routeControls(false) DEBAJO de la foto
    // (30 nov 2026, análisis de la sección, E4): dentro del overlay
    // la lista de pasos tapaba el póster. Las de negocio y servicio
    // usan routeControls() y la compacta routeControls(false, chevron).
    expect(mapSrc).toContain('{routeControls(false)}');
    expect(mapSrc).not.toContain('{routeControls(true)}');
    // Al tocar una píldora cambia el travelMode (sin abrir el detalle
    // del evento, cuyo contenedor tiene onClick propio); en navegación
    // el cambio recalcula desde la posición actual (E6).
    expect(mapSrc).toContain('e.stopPropagation(); changeRouteMode(m.id)');
    expect(mapSrc).toContain('changeRouteMode');
    // La distancia y el tiempo por ruta viven en la barra inferior
    // (2 dic 2026: el resumen de la tarjeta se quitó); sin GPS la
    // tarjeta pide activar la ubicación.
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
    // Se piden solo los tipos pendientes de la zona (R11, 3 dic 2026):
    // en la misma zona, un tipo que ya cargó no se vuelve a pedir.
    expect(gmapSrc).toContain('[...servicesPendingRef.current].forEach((type) => loadType(type));');
    // Gas y cajeros piden 20 porque sus filtros descartan muchos
    // y hay que poder completar las 5; la API cobra por consulta,
    // no por resultado. Cajeros antes pedían 5 (5 dic 2026: con el
    // filtro de bancos, 5 crudos ya no alcanzan para completar 5).
    expect(gmapSrc).toContain("maxResultCount: 20");
    expect(gmapSrc).toContain("rankPreference: 'DISTANCE'");
    expect(gmapSrc).toContain('haversineMeters');
    expect(gmapSrc).toContain('.slice(0, 5)');
    expect(gmapSrc).not.toContain('maxResultCount: 10');
  });

  it('sin GPS no se consultan servicios; la consulta no se repite en cada paneo', () => {
    expect(gmapSrc).toContain('hasUserLocation');
    expect(gmapSrc).toContain('if (!hasUserLocation) {');
    // Las dependencias son el mapa listo, la ciudad, si hay GPS y la
    // ubicación (30 nov 2026, análisis de la sección, E13): ni el
    // centro del mapa está, así que un paneo no vuelve a consultar.
    // Y `userLocation` SÍ está porque al moverse de zona (más de 1 km
    // del centro con el que se consultó, guarda servicesCenterRef)
    // los servicios viejos ya no son los cercanos y se re-consulta;
    // tocar «Mi ubicación» sin moverse no re-consulta. `servicesSeq`
    // es el bump del reintento (R11, 3 dic 2026): el temporizador
    // despierta el efecto solo si el centro no cambió.
    // `isMexico` está en las deps (5 dic 2026): `cities` carga
    // después del mapa y una ciudad extranjera empieza como
    // mexicana; al corregir el país, el efecto vuelve a pedir los
    // servicios con el filtro correcto.
    expect(gmapSrc).toContain('[ok, mapReady, cityKey, hasUserLocation, userLocation, servicesSeq, isMexico, cityCenter]');
    expect(gmapSrc).toContain('servicesCenterRef');
    expect(gmapSrc).toContain('< 1000');
  });

  it('el pin de servicio abre su tarjeta', () => {
    expect(gmapSrc).toContain('_isUtility: true');
    expect(gmapSrc).toContain('_utilityType: type');
    expect(mapSrc).toContain('mapPin._isUtility');
    expect(mapSrc).toContain('Cajero automático');
    expect(mapSrc).toContain('Gasolinera');
  });

  it('la tarjeta del servicio muestra su distancia (sin Cómo llegar)', () => {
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

  it('el filtro se aplica a gasolineras y a cajeros, antes de ordenar y recortar a 5', () => {
    expect(gmapSrc).toContain('isKnownGasBrand');
    expect(gmapSrc).toContain('isPemexGasBrand');
    expect(gmapSrc).toContain('isBankAtm');
    expect(gmapSrc).toContain("if (type === 'gas_station') return isMexico ? isPemexGasBrand(place.displayName?.text) : isKnownGasBrand(place.displayName?.text);");
    expect(gmapSrc).toContain("if (type === 'atm') return isBankAtm(place.displayName?.text, place.businessStatus);");
    // El filtro vive antes de ordenar por haversine y del recorte.
    const filterAt = gmapSrc.indexOf("if (type === 'gas_station') return isMexico");
    const sortAt = gmapSrc.indexOf('.sort((a, b) => haversineMeters');
    const sliceAt = gmapSrc.indexOf('.slice(0, 5)');
    expect(filterAt).toBeGreaterThan(-1);
    expect(sortAt).toBeGreaterThan(filterAt);
    expect(sliceAt).toBeGreaterThan(sortAt);
    // Y la lista de marcas vive en su propio módulo, fácil de ampliar.
    expect(gmapSrc).toContain("from \"../lib/gasBrands.js\"");
  });

  it('los cajeros SÍ se filtran por banco (5 dic 2026, Jonathan: solo bancos como tal)', () => {
    // Antes pasaban tal cual; ahora solo pasan los de banco
    // (`isBankAtm` en `src/lib/atmBanks.js`) y se pide el estado
    // operativo a Places para no marcar cajeros cerrados.
    expect(gmapSrc).toContain("if (type === 'atm') return isBankAtm(place.displayName?.text, place.businessStatus);");
    expect(gmapSrc).toContain('places.businessStatus');
    expect(gmapSrc).not.toContain("type !== 'gas_station' || isKnownGasBrand");
  });
});

// Tarjeta del pin (30 nov 2026, Jonathan: la de arriba completa no le
// gustó en vivo): en incrustado vuelve a ser flotante y redondeada,
// centrada en la sección, con velo; a pantalla completa va pegada
// hasta arriba a todo lo ancho, sin velo, y el pin queda centrado en
// el espacio libre de abajo. Y sin «Cómo llegar»: no quiere que salgan
// de la app.
describe('mapa: tarjeta del pin centrada en incrustado, arriba completa a pantalla completa (30 nov 2026)', () => {
  it('el velo detrás de la tarjeta solo existe en el mapa incrustado', () => {
    // En incrustado la tarjeta vuelve a como estaba: el mapa se
    // oscurece al abrir un pin y tocar fuera cierra la tarjeta. A
    // pantalla completa no hay velo (la tarjeta va pegada arriba y el
    // pin queda visible en el espacio libre de abajo).
    expect(mapSrc).toContain('key="backdrop"');
    expect(mapSrc).toContain('Backdrop for selected map pin');
    expect(mapSrc).toContain('mapPin && !mapFullScreen');
    expect(mapSrc).toContain('background: dark ? "rgba(0,0,0,0.5)" : "rgba(0,0,0,0.2)"');
    expect(mapSrc).toContain('onClick={() => setMapPin(null)}');
    // Las tarjetas viven dentro del envoltorio del mapa (su ref), no
    // como hermanas sueltas de la página: el envoltorio abre antes de
    // la primera tarjeta y cierra después de la última.
    const wrapAt = mapSrc.indexOf('ref={mapWrapRef}');
    const firstCardAt = mapSrc.indexOf('data-pin-card={mapPin.id}');
    const nearbyAt = mapSrc.indexOf('<div style={{ padding: "0 20px 0" }}>');
    expect(wrapAt).toBeGreaterThan(-1);
    expect(firstCardAt).toBeGreaterThan(wrapAt);
    expect(nearbyAt).toBeGreaterThan(mapSrc.lastIndexOf('data-pin-card={mapPin.id}'));
  });

  it('el pin se centra en el espacio libre debajo de la tarjeta', () => {
    // MapView mide la tarjeta contra el envoltorio y pasa el
    // desplazamiento a GMap (las tres tarjetas + la compacta de
    // navegación llevan el atributo, 30 nov 2026).
    expect((mapSrc.match(/data-pin-card=\{mapPin\.id\}/g) || []).length).toBe(4);
    expect(mapSrc).toContain('pinCenterOffset');
    expect(mapSrc).toContain('querySelector');
    expect(mapSrc).toContain('getBoundingClientRect');
    expect(mapSrc).toContain('pinCenterOffset={pinCenterOffset}');
    // GMap desplaza el centro con la proyección de mundo (256 px en
    // zoom 0, como latLngToWorldPoint): con el mapa girado (navegación)
    // el «abajo» de la pantalla ya no es el sur y el vector se rota
    // con el rumbo del mapa (pinOffsetForHeading); con rumbo 0 es la
    // y sola hacia el sur, como antes. Con el zoom destino, no el actual.
    expect(gmapSrc).toContain('pinCenterOffset = 0');
    expect(gmapSrc).toContain('fromLatLngToPoint');
    expect(gmapSrc).toContain('fromPointToLatLng');
    expect(gmapSrc).toContain('pinOffsetForHeading(yOffsetPx, headingDeg)');
    expect(gmapSrc).toContain('point.x += dx / scale');
    expect(gmapSrc).toContain('point.y += dy / scale');
    expect(gmapSrc).toContain('Math.pow(2, targetZoom)');
    expect(gmapSrc).toContain('prev.pinCenterOffset === next.pinCenterOffset');
    // Con ruta activa la cámara sigue encuadrando la ruta como hoy
    // (fitBounds con hueco arriba); el centrado es solo sin ruta. El
    // hueco es el borde inferior real de la tarjeta (MAPA-R10, tanda
    // 1: routeFitPadding, 248 solo como fallback sin medición).
    expect(gmapSrc).toContain('routeFitPadding(pinCenterOffsetRef.current)');
    expect(gmapSrc).not.toContain('top: 248');
    expect(gmapSrc).not.toContain('top: 320');
    // Y el efecto de ruta no re-pide Directions cuando la tarjeta
    // crece: el desplazamiento va por ref, no por dependencia.
    expect(gmapSrc).toContain('pinCenterOffsetRef');
    expect(gmapSrc).not.toContain('[ok, mapReady, showRoute, selected, userLocation, routeMode, pinCenterOffset]');
  });

  it('nada sobre el mapa en movimiento lleva backdrop-filter (5 dic 2026, parpadeo al mover el mapa)', () => {
    // El parpadeo al mover el mapa NO viene de los pines: al panear
    // no se recrea ningún marcador (medido en preview local: 0-4
    // mutaciones DOM durante el arrastre, pines y grupos estables,
    // y el GPS con jitter no los mueve). Lo único que cambia durante
    // el paneo son los mosaicos de Google (fade de 200 ms al llegar).
    // Lo que sí se puede quitar sin cambiar nada visual es el blur
    // sobre el lienzo en movimiento: el círculo del grupo ya es
    // rgba(15,23,42,0.85) y el botón «Mi ubicación» rgba(255,255,
    // 255,0.9), así que el desenfoque no se nota y solo obliga al
    // compositor a remuestrear el fondo en cada frame en la GPU del
    // teléfono. El blur de la barra inferior y de las cabeceras NO se
    // toca: no están sobre el lienzo del mapa.
    expect(gmapSrc).not.toContain('backdropFilter = "blur(4px)"');
    expect(gmapSrc).not.toContain('backdropFilter: "blur(12px)"');
    expect(gmapSrc).toContain('backgroundColor = "rgba(15, 23, 42, 0.85)"');
    expect(gmapSrc).toContain('background: "rgba(255, 255, 255, 0.9)"');
  });

  it('los 2 botones (reducir y X) son el mismo círculo de vidrio de 28 (30 nov 2026)', () => {    // El botón de ampliar/reducir el mapa y la X de la tarjeta son del
    // mismo tamaño (28, como la X) y el mismo círculo translúcido,
    // estilo iOS, como el botón «Mi ubicación» del mapa: un solo
    // estilo compartido (glassCircleBtn) para los cinco botones
    // (reducir + X de evento, negocio y servicio). Sin backdrop-filter
    // desde el 5 dic 2026 (parpadeo al mover el mapa): el fondo ya es
    // 0.9 opaco y el blur no se nota, pero obligaba al compositor a
    // remuestrear el mapa en cada frame del paneo en la GPU del
    // teléfono. Las 4 chevrons de navegación salieron el 30 nov 2026:
    // se solapaban con el botón de reducir arriba a la derecha; el
    // control pasó a una chevron centrada en el borde inferior de la
    // tarjeta.
    expect(mapSrc).toContain('glassCircleBtn');
    expect(mapSrc).toContain('width: 28, height: 28, borderRadius: "50%"');
    expect(mapSrc).not.toContain('backdropFilter: "blur(12px)"');
    expect(mapSrc).toContain('background: dark ? "rgba(35,35,38,0.9)" : "rgba(255,255,255,0.9)"');
    // Son 5 los botones de vidrio: reducir + 3 X de las completas +
    // la X de la compacta navegando (tanda 2, M1).
    expect((mapSrc.match(/\.\.\.glassCircleBtn/g) || []).length).toBe(5);
    // Nada del viejo 44 del botón de ampliar (círculo de 44) ni del
    // blur(6px) de las X sólidas oscuras. El 44×44 que queda es el
    // logotipo de la tarjeta compacta de navegación (borderRadius 12,
    // no círculo), no un botón.
    expect(mapSrc).not.toContain('width: 44, height: 44, borderRadius: "50%"');
    expect(mapSrc).not.toContain('blur(6px)');
    // El botón de reducir queda visible por encima de la tarjeta a
    // pantalla completa (la tarjeta va pegada hasta arriba).
    expect(mapSrc).toContain('zIndex: 100001');
    // Solo cambia el icono (⤢ para reducir, ✕ para cerrar).
    expect(mapSrc).toContain('name={mapFullScreen ? "minimize-2" : "maximize-2"}');
    expect(mapSrc).toContain('name="x"');
  });

  it('la tarjeta del pin ya no trae «Cómo llegar» (no salir de la app)', () => {
    // Ni el botón ni el enlace a Google Maps en la tarjeta del pin
    // (negocio, servicio y evento). La ficha de detalle (DetailView)
    // lo conserva: eso no es esta sección.
    expect(mapSrc).not.toContain('como_llegar');
    expect(mapSrc).not.toContain('google.com/maps/dir');
    // Quedan Ver detalles e Iniciar ruta (en vivo, dentro de la app).
    expect(mapSrc).toContain('Ver detalles');
    expect(mapSrc).toContain('onClick={startRouteFromCard}');
  });
});
