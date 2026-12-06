import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  ROUTE_MODES,
  getRouteMode,
  parseRouteSteps,
  parseTransitStepDetails,
  parseTransitLeg,
  transitLineChip,
  transitVehicleIcon,
  formatTransfers,
} from '../lib/route.js';

const gmapSrc = readFileSync(new URL('../components/GMap.jsx', import.meta.url), 'utf8');
const mapSrc = readFileSync(new URL('../views/MapView.jsx', import.meta.url), 'utf8');
const routeSrc = readFileSync(new URL('../lib/route.js', import.meta.url), 'utf8');

// 5 dic 2026 (Jonathan: eligió la propuesta 2, «paso a paso», del
// Space de transporte público): el modo Transporte en el panel «Cómo
// llegar» — mismo DirectionsService en modo TRANSIT (sin Routes API,
// que da 403, y sin línea punteada de respaldo), con el itinerario
// paso a paso, los distintivos de línea, el pasaje, los transbordos
// y la hora de llegada, más «Otras opciones» y las líneas de tren en
// el mapa (TransitLayer, parte de la carga del mapa, sin costo extra).
//
// Los valores de la preview (38 min, $9.50, TL-2 → TL-3) eran datos
// de ejemplo: en vivo todo sale de la respuesta de Google al pedir
// la ruta — nunca se inventan frecuencias («sale cada N min» no lo
// devuelve Directions) ni pasajes (sin leg.fare no se pinta la caja
// del pasaje) ni colores de línea (sin line.color, fondo neutro).

const TL2_STEP = {
  instructions: 'Tren ligero hacia <b>Tetlán</b>',
  distance: { value: 1200 },
  duration: { value: 120 },
  travel_mode: 'TRANSIT',
  transit_details: {
    line: {
      name: 'Línea 2',
      short_name: 'TL-2',
      color: '#16a34a',
      text_color: '#ffffff',
      vehicle: { type: 'SUBWAY', name: 'Tren ligero' },
    },
    headsign: 'Tetlán',
    departure_stop: { name: 'Juárez' },
    arrival_stop: { name: 'Plaza Universidad' },
    departure_time: { text: '6:52 p. m.', value: 1796224320 },
    arrival_time: { text: '6:54 p. m.', value: 1796224440 },
    num_stops: 1,
  },
};

const WALK_STEP = {
  instructions: 'Camina hacia <b>Av. Juárez</b>',
  distance: { value: 350 },
  duration: { value: 240 },
  travel_mode: 'WALKING',
};

const TL3_STEP = {
  instructions: 'Tren ligero hacia <b>Arcos de Zapopan</b>',
  distance: { value: 9000 },
  duration: { value: 1320 },
  travel_mode: 'TRANSIT',
  transit_details: {
    line: {
      name: 'Línea 3',
      short_name: 'TL-3',
      color: '#dc2626',
      text_color: '#ffffff',
      vehicle: { type: 'SUBWAY', name: 'Tren ligero' },
    },
    headsign: 'Arcos de Zapopan',
    departure_stop: { name: 'Guadalajara Centro' },
    arrival_stop: { name: 'Plaza Patria' },
    departure_time: { text: '6:57 p. m.', value: 1796224620 },
    arrival_time: { text: '7:19 p. m.', value: 1796225940 },
    num_stops: 9,
  },
};

describe('transporte público: modo TRANSIT (propuesta 2)', () => {
  it('el modo Transporte está en ROUTE_MODES con su etiqueta y su emoji', () => {
    expect(ROUTE_MODES.map((m) => m.id)).toContain('TRANSIT');
    expect(getRouteMode('TRANSIT').label).toBe('Transporte');
    expect(getRouteMode('TRANSIT').emoji).toBe('🚌');
  });

  it('el detalle del tramo en transporte sale de transit_details (línea, paradas, horas, paradas)', () => {
    expect(parseTransitStepDetails(TL2_STEP)).toEqual({
      lineName: 'Línea 2',
      lineShortName: 'TL-2',
      lineColor: '#16a34a',
      lineTextColor: '#ffffff',
      vehicleType: 'SUBWAY',
      vehicleName: 'Tren ligero',
      headsign: 'Tetlán',
      departureStop: 'Juárez',
      arrivalStop: 'Plaza Universidad',
      departureTimeText: '6:52 p. m.',
      arrivalTimeText: '6:54 p. m.',
      numStops: 1,
    });
    // Sin transit_details no hay tramo.
    expect(parseTransitStepDetails(WALK_STEP)).toBeNull();
    expect(parseTransitStepDetails(null)).toBeNull();
    expect(parseTransitStepDetails({})).toBeNull();
  });

  it('el detalle del tramo en transporte sale de `transit` (API JS) — `transit_details` es la forma REST', () => {
    // Verificado en vivo 5 dic 2026 con una ruta real Juárez →
    // Zapopan: el paso de DirectionsService trae `transit`, no
    // `transit_details`. La forma REST se acepta también.
    const jsStep = { ...TL2_STEP, transit: TL2_STEP.transit_details };
    delete jsStep.transit_details;
    expect(parseTransitStepDetails(jsStep)).toEqual({
      lineName: 'Línea 2',
      lineShortName: 'TL-2',
      lineColor: '#16a34a',
      lineTextColor: '#ffffff',
      vehicleType: 'SUBWAY',
      vehicleName: 'Tren ligero',
      headsign: 'Tetlán',
      departureStop: 'Juárez',
      arrivalStop: 'Plaza Universidad',
      departureTimeText: '6:52 p. m.',
      arrivalTimeText: '6:54 p. m.',
      numStops: 1,
    });
    expect(parseTransitStepDetails(TL2_STEP)).toEqual(parseTransitStepDetails(jsStep));
  });

  it('los pasos con withTransit llevan modo, duración y detalle; sin la bandera la forma no cambia', () => {
    const leg = { steps: [WALK_STEP, TL2_STEP, WALK_STEP, TL3_STEP] };
    const steps = parseRouteSteps(leg, true);
    expect(steps).toHaveLength(4);
    expect(steps[0].travelMode).toBe('WALKING');
    expect(steps[0].transit).toBeNull();
    expect(steps[0].durationSeconds).toBe(240);
    expect(steps[1].travelMode).toBe('TRANSIT');
    expect(steps[1].transit.lineShortName).toBe('TL-2');
    expect(steps[1].transit.headsign).toBe('Tetlán');
    expect(steps[3].transit.lineShortName).toBe('TL-3');
    expect(steps[3].transit.numStops).toBe(9);
    // Sin la bandera, la forma es exactamente la de siempre (la
    // navegación guiada y sus pruebas no se tocan).
    const plain = parseRouteSteps(leg);
    expect(plain[1]).toEqual({
      text: 'Tren ligero hacia Tetlán',
      distanceMeters: 1200,
      maneuver: null,
      path: [],
      startLocation: null,
      endLocation: null,
    });
    expect('transit' in plain[1]).toBe(false);
  });

  it('el resumen del recorrido trae pasaje, transbordos y llegada; sin fare no hay precio inventado', () => {
    const leg = {
      steps: [WALK_STEP, TL2_STEP, WALK_STEP, TL3_STEP],
      fare: { currency: 'MXN', value: 9.5, text: '$9.50' },
      departure_time: { text: '6:48 p. m.' },
      arrival_time: { text: '7:26 p. m.' },
    };
    const t = parseTransitLeg(leg);
    expect(t.fareText).toBe('$9.50');
    expect(t.fareValue).toBe(9.5);
    expect(t.fareCurrency).toBe('MXN');
    expect(t.transfers).toBe(1);
    expect(t.transferStations).toEqual(['Plaza Universidad']);
    expect(t.departureTimeText).toBe('6:48 p. m.');
    expect(t.arrivalTimeText).toBe('7:26 p. m.');
    // Un solo tramo: sin transbordos. Sin fare: fareText vacío.
    const direct = parseTransitLeg({ steps: [TL2_STEP] });
    expect(direct.transfers).toBe(0);
    expect(direct.transferStations).toEqual([]);
    expect(direct.fareText).toBe('');
    expect(direct.fareValue).toBeNull();
    expect(parseTransitLeg(null).transfers).toBe(0);
    // Con la forma JS (`transit`), la estación de transbordo sale igual.
    const jsLeg = { steps: [WALK_STEP, { ...TL2_STEP, transit: TL2_STEP.transit_details }, WALK_STEP, { ...TL3_STEP, transit: TL3_STEP.transit_details }] };
    delete jsLeg.steps[1].transit_details;
    delete jsLeg.steps[3].transit_details;
    expect(parseTransitLeg(jsLeg).transferStations).toEqual(['Plaza Universidad']);
  });

  it('el distintivo de línea usa el nombre corto y el color oficial; sin color, neutro', () => {
    expect(transitLineChip(parseTransitStepDetails(TL2_STEP))).toEqual({
      label: 'TL-2',
      bg: '#16a34a',
      fg: '#ffffff',
    });
    expect(transitLineChip(parseTransitStepDetails(TL3_STEP))).toEqual({
      label: 'TL-3',
      bg: '#dc2626',
      fg: '#ffffff',
    });
    // Sin nombre corto cae al nombre largo; sin color, neutro.
    expect(transitLineChip({ lineShortName: '', lineName: 'C120', lineColor: '', lineTextColor: '' })).toEqual({
      label: 'C120',
      bg: '#475569',
      fg: '#FFFFFF',
    });
    expect(transitLineChip(null)).toBeNull();
    expect(transitLineChip({})).toBeNull();
  });

  it('icono de vehículo por tipo y texto de transbordos', () => {
    expect(transitVehicleIcon('SUBWAY')).toBe('🚈');
    expect(transitVehicleIcon('TRAM')).toBe('🚊');
    expect(transitVehicleIcon('BUS')).toBe('🚌');
    expect(transitVehicleIcon('FERRY')).toBe('⛴');
    expect(transitVehicleIcon('LOCO')).toBe('🚍');
    expect(formatTransfers(0)).toBe('Sin transbordos');
    expect(formatTransfers(1)).toBe('1 transbordo');
    expect(formatTransfers(2)).toBe('2 transbordos');
    expect(formatTransfers(null)).toBe('Sin transbordos');
  });

  it('GMap pide TRANSIT con el mismo DirectionsService y trae alternativas', () => {
    // El modo de viaje es el del panel; las alternativas solo se
    // piden en transporte (Google devuelve hasta 3 rutas).
    expect(gmapSrc).toContain('maps.TravelMode[routeMode]');
    expect(gmapSrc).toContain("provideRouteAlternatives: routeMode === 'TRANSIT'");
    // La respuesta alimenta el resumen y la línea de tiempo.
    expect(gmapSrc).toContain('parseRouteSteps(leg, isTransit)');
    expect(gmapSrc).toContain('parseTransitLeg(leg)');
    expect(gmapSrc).toContain('transit: isTransit ? parseTransitLeg(leg) : null');
    expect(gmapSrc).toContain('alternatives: isTransit ?');
    expect(gmapSrc).toContain('selectedAlt: 0');
    // Cambiar de alternativa mueve el índice del renderer, sin
    // volver a pedir la ruta.
    expect(gmapSrc).toContain('setRouteIndex(routeAltIndex || 0)');
    // Nada de Routes API ni de línea punteada de respaldo.
    expect(gmapSrc).not.toContain('Route.computeRoutes');
    expect(gmapSrc).not.toContain('computeRouteOnMap');
    expect(routeSrc).not.toContain('Route.computeRoutes');
  });

  it('GMap muestra las líneas de tren con TransitLayer solo en modo Transporte', () => {
    // TransitLayer es parte de la carga del mapa: sin costo extra
    // ni API nueva. Con guarda (solo si la clase existe) y solo
    // con el modo Transporte a pantalla completa; con los otros
    // modos se apaga (setMap(null)).
    expect(gmapSrc).toContain('new maps.TransitLayer()');
    expect(gmapSrc).toContain("typeof maps.TransitLayer !== 'function'");
    expect(gmapSrc).toContain("routeMode === 'TRANSIT' && showRoute ? map.current : null");
    expect(gmapSrc).toContain('transitLayerRef');
  });

  it('la tarjeta pinta el itinerario y las alternativas solo en Transporte', () => {
    expect(mapSrc).toContain('transitItinerary');
    expect(mapSrc).toContain('Otras opciones');
    expect(mapSrc).toContain('selectRouteAlternative');
    expect(mapSrc).toContain('routeInfo.alternatives');
    // El resumen de la barra inferior: llegada, pasaje y transbordos.
    expect(mapSrc).toContain('Llegas {routeInfo.transit.arrivalTimeText');
    expect(mapSrc).toContain('Pasaje');
    expect(mapSrc).toContain('formatTransfers(routeInfo.transit.transfers)');
    // La línea de tiempo usa el distintivo de línea y el icono del
    // vehículo; sin «Ver pasos» del desplegable viejo.
    expect(mapSrc).toContain('transitLineChip(step.transit)');
    expect(mapSrc).toContain('transitVehicleIcon(step.transit.vehicleType)');
    expect(mapSrc).not.toContain('Ver pasos (${routeInfo.steps.length})');
    // Navegación guiada en transporte (5 dic 2026, propuesta 1):
    // el botón «Iniciar ruta» SÍ sale en la barra de resumen y el
    // arranque ya no lo ignora — el modo guiado es por tramos. El
    // guarda se verifica sobre el cuerpo de startNavigation (la
    // misma línea existe en el efecto de voz de Auto, donde sí
    // corresponde).
    const startAt = mapSrc.indexOf('const startNavigation =');
    const startBlock = mapSrc.slice(startAt, mapSrc.indexOf('const startRouteFromCard', startAt));
    expect(startBlock).not.toContain('if (routeMode === "TRANSIT") return;');
    expect(mapSrc).toContain('transitManeuverSection');
    expect(mapSrc).toContain('routeMode === "TRANSIT" && routeInfo.transit');
  });
});
