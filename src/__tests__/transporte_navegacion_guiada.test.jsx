// Navegación guiada por tramos en Transporte (5 dic 2026,
// propuesta 1 elegida por Jonathan): igual que en Auto, pero el
// tramo es una unidad — caminar, camión, transbordo — y la barra
// azul muestra el tramo actual en grande. Los datos son el viaje
// real de Jonathan a Popeyes Louisiana Kitchen Centro Sur: 38 min,
// C41-V1 → MP-C03, 1 transbordo, llegada 9:24 p. m. (caminar 5 min
// 386 m + C41-V1 3 estaciones 12 min + MP-C03 7 estaciones 17 min
// + caminar final).
//
// También cubre los arreglos que van en todas las variantes: sin
// enlace «Abrir en Google Maps» en la tarjeta del pin, la píldora
// «A pie» sin partirse, la foto reducida al viajar, la sombra de
// la imagen del menú fuera y corazón/compartir del mismo tamaño en
// ficha y menú.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  groupTransitSegments,
  transitSegmentDisplay,
} from '../lib/route.js';
import { updateNavigation } from '../lib/navigation.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Pasos crudos como los entrega parseRouteSteps (lat/lng planos).
const walk = (from, to, dist, dur) => ({
  travelMode: 'WALKING',
  transit: null,
  path: [from, to],
  startLocation: from,
  endLocation: to,
  distanceMeters: dist,
  durationSeconds: dur,
  text: 'Camina',
});
const ride = (from, to, dist, dur, transit) => ({
  travelMode: 'TRANSIT',
  transit,
  path: [from, to],
  startLocation: from,
  endLocation: to,
  distanceMeters: dist,
  durationSeconds: dur,
  text: transit.lineShortName,
});

// Viaje a Popeyes Centro Sur (datos de Jonathan).
const POPEYES_STEPS = [
  walk({ lat: 20.675, lng: -103.352 }, { lat: 20.6755, lng: -103.3515 }, 60, 60),
  walk({ lat: 20.6755, lng: -103.3515 }, { lat: 20.676, lng: -103.351 }, 60, 60),
  ride({ lat: 20.676, lng: -103.351 }, { lat: 20.678, lng: -103.348 }, 400, 720, {
    lineShortName: 'C41-V1',
    vehicleType: 'BUS',
    headsign: 'Chulavista',
    numStops: 3,
    departureStop: 'Del Ladrillero',
    arrivalStop: 'Prolongación Gobernador Curiel',
    departureTimeText: '8:51 p. m.',
  }),
  walk({ lat: 20.678, lng: -103.348 }, { lat: 20.6785, lng: -103.3475 }, 80, 60),
  ride({ lat: 20.6785, lng: -103.3475 }, { lat: 20.682, lng: -103.344 }, 700, 1020, {
    lineShortName: 'MP-C03',
    vehicleType: 'BUS',
    headsign: 'Chapalita Inn',
    numStops: 7,
    departureStop: 'Prolongación Gobernador Curiel',
    arrivalStop: 'Anillo Periférico Sur Manuel Gómez Morín 7835',
    departureTimeText: '9:02 p. m.',
  }),
  walk({ lat: 20.682, lng: -103.344 }, { lat: 20.6825, lng: -103.3435 }, 70, 60),
];
const DEST = 'Popeyes Louisiana Kitchen Centro Sur';

describe('groupTransitSegments: los pasos crudos se agrupan en tramos', () => {
  it('el viaje a Popeyes son 5 tramos: caminar, camión, transbordo, camión, caminar', () => {
    const segs = groupTransitSegments(POPEYES_STEPS);
    expect(segs.map((s) => s.kind)).toEqual(['walk', 'transit', 'transfer', 'transit', 'walk']);
    // Los dos pasos a pie iniciales se juntan en un solo tramo.
    expect(segs[0].distanceMeters).toBe(120);
    expect(segs[0].durationSeconds).toBe(120);
    expect(segs[0].path).toHaveLength(3);
    expect(segs[0].startLocation).toEqual({ lat: 20.675, lng: -103.352 });
    expect(segs[0].endLocation).toEqual({ lat: 20.676, lng: -103.351 });
    // El transbordo es el tramo a pie entre los dos camiones.
    expect(segs[2].kind).toBe('transfer');
    expect(segs[2].distanceMeters).toBe(80);
    // Cada camión es un tramo propio con sus datos.
    expect(segs[1].transit.lineShortName).toBe('C41-V1');
    expect(segs[3].transit.lineShortName).toBe('MP-C03');
    expect(segs[3].durationSeconds).toBe(1020);
  });

  it('sin pasos no hay tramos; solo a pie es un tramo; un camión sin datos es a pie', () => {
    expect(groupTransitSegments(null)).toEqual([]);
    expect(groupTransitSegments(undefined)).toEqual([]);
    expect(groupTransitSegments([])).toEqual([]);
    const onlyWalk = groupTransitSegments([
      walk({ lat: 1, lng: 1 }, { lat: 1, lng: 2 }, 10, 10),
      walk({ lat: 1, lng: 2 }, { lat: 1, lng: 3 }, 20, 20),
    ]);
    expect(onlyWalk).toHaveLength(1);
    expect(onlyWalk[0].kind).toBe('walk');
    expect(onlyWalk[0].distanceMeters).toBe(30);
    // Un paso TRANSIT sin objeto transit no se puede pintar como
    // camión: cae al tramo a pie para que el avance no se rompa.
    const noData = groupTransitSegments([
      { travelMode: 'TRANSIT', transit: null, path: [{ lat: 1, lng: 1 }], startLocation: { lat: 1, lng: 1 }, endLocation: { lat: 1, lng: 1 }, distanceMeters: 5, durationSeconds: 5, text: '' },
    ]);
    expect(noData).toHaveLength(1);
    expect(noData[0].kind).toBe('walk');
  });
});

describe('transitSegmentDisplay: lo que pinta la barra azul por tramo', () => {
  const segs = groupTransitSegments(POPEYES_STEPS);

  it('tramo 1: caminar hasta la parada', () => {
    const d = transitSegmentDisplay(segs, 0, DEST);
    expect(d.kind).toBe('walk');
    expect(d.icon).toBe('🚶');
    expect(d.small).toBe('Tramo 1 de 5 · A pie');
    expect(d.big).toBe('Camina hasta Del Ladrillero');
    expect(d.right).toBeNull();
    expect(d.speech).toBe('Camina hasta Del Ladrillero');
  });

  it('tramo 2: subir al C41-V1', () => {
    const d = transitSegmentDisplay(segs, 1, DEST);
    expect(d.kind).toBe('transit');
    expect(d.icon).toBe('🚌');
    expect(d.small).toBe('Tramo 2 de 5 · C41-V1 → Prolongación Gobernador Curiel');
    expect(d.big).toBe('Sube en Del Ladrillero');
    expect(d.right).toBe('3 estaciones');
    expect(d.speech).toBe('Sube al C41-V1 dirección Chulavista');
  });

  it('tramo 3: el transbordo es caminar hasta la siguiente parada', () => {
    const d = transitSegmentDisplay(segs, 2, DEST);
    expect(d.kind).toBe('transfer');
    expect(d.icon).toBe('🔀');
    expect(d.small).toBe('Tramo 3 de 5 · Transbordo');
    expect(d.big).toBe('Camina hasta Prolongación Gobernador Curiel');
    expect(d.speech).toBe('Camina hasta Prolongación Gobernador Curiel');
  });

  it('tramo 4: subir al MP-C03', () => {
    const d = transitSegmentDisplay(segs, 3, DEST);
    expect(d.small).toBe('Tramo 4 de 5 · MP-C03 → Anillo Periférico Sur Manuel Gómez Morín 7835');
    expect(d.big).toBe('Sube en Prolongación Gobernador Curiel');
    expect(d.right).toBe('7 estaciones');
    expect(d.speech).toBe('Sube al MP-C03 dirección Chapalita Inn');
  });

  it('tramo 5: caminar final hasta el destino, con el pin', () => {
    const d = transitSegmentDisplay(segs, 4, DEST);
    expect(d.kind).toBe('walk');
    expect(d.icon).toBe('📍');
    expect(d.small).toBe('Tramo 5 de 5 · A pie');
    expect(d.big).toBe('Camina hasta Popeyes Louisiana Kitchen Centro Sur');
  });

  it('fuera de rango no hay tramo', () => {
    expect(transitSegmentDisplay(segs, -1, DEST)).toBeNull();
    expect(transitSegmentDisplay(segs, 5, DEST)).toBeNull();
    expect(transitSegmentDisplay([], 0, DEST)).toBeNull();
  });
});

describe('updateNavigation sobre tramos: el avance es por proximidad GPS', () => {
  // Tres tramos en línea recta hacia el norte (0.001° lat ≈ 111 m).
  const segs = [
    { kind: 'walk', path: [{ lat: 20.64, lng: -103.31 }, { lat: 20.641, lng: -103.31 }], startLocation: { lat: 20.64, lng: -103.31 }, endLocation: { lat: 20.641, lng: -103.31 }, distanceMeters: 111, durationSeconds: 120, transit: null, text: '' },
    { kind: 'transit', path: [{ lat: 20.641, lng: -103.31 }, { lat: 20.65, lng: -103.31 }], startLocation: { lat: 20.641, lng: -103.31 }, endLocation: { lat: 20.65, lng: -103.31 }, distanceMeters: 999, durationSeconds: 720, transit: { shortName: 'C41-V1' }, text: 'C41-V1' },
    { kind: 'walk', path: [{ lat: 20.65, lng: -103.31 }, { lat: 20.6505, lng: -103.31 }], startLocation: { lat: 20.65, lng: -103.31 }, endLocation: { lat: 20.6505, lng: -103.31 }, distanceMeters: 55, durationSeconds: 60, transit: null, text: '' },
  ];
  const totalDist = 111 + 999 + 55;
  const totalDur = 900;

  it('en el origen: tramo 0, sin desvío, ~900 s restantes', () => {
    const nav = updateNavigation(segs, 0, { lat: 20.64, lng: -103.31 }, totalDist, totalDur);
    expect(nav.stepIndex).toBe(0);
    expect(nav.arrived).toBe(false);
    expect(nav.offRoute).toBe(false);
    expect(nav.metersToTurn).toBeGreaterThan(100);
    expect(nav.metersToTurn).toBeLessThan(120);
    expect(nav.remainingSeconds).toBeGreaterThan(850);
    expect(nav.remainingSeconds).toBeLessThanOrEqual(900);
  });

  it('a 11 m del final del tramo a pie ya va en el camión (tramo 1)', () => {
    const nav = updateNavigation(segs, 0, { lat: 20.6409, lng: -103.31 }, totalDist, totalDur);
    expect(nav.stepIndex).toBe(1);
    expect(nav.offRoute).toBe(false);
    expect(nav.metersToTurn).toBeGreaterThan(900);
  });

  it('a 11 m del final del camión ya va en el tramo final (tramo 2)', () => {
    const nav = updateNavigation(segs, 1, { lat: 20.6499, lng: -103.31 }, totalDist, totalDur);
    expect(nav.stepIndex).toBe(2);
    expect(nav.metersToTurn).toBeGreaterThan(45);
    expect(nav.metersToTurn).toBeLessThan(65);
  });

  it('en el destino: llegó', () => {
    const nav = updateNavigation(segs, 2, { lat: 20.6505, lng: -103.31 }, totalDist, totalDur);
    expect(nav.arrived).toBe(true);
  });

  it('200 m fuera de la ruta: desvío, no avanza de tramo', () => {
    const nav = updateNavigation(segs, 0, { lat: 20.64, lng: -103.312 }, totalDist, totalDur);
    expect(nav.offRoute).toBe(true);
    expect(nav.stepIndex).toBe(0);
  });
});

describe('MapView: el modo guiado existe en Transporte', () => {
  const mapSrc = read('../views/MapView.jsx');

  it('el arranque ya no ignora Transporte y cambiar de modo no para la navegación', () => {
    // El guarda se verifica sobre el cuerpo de startNavigation: la
    // misma línea existe en el efecto de voz de Auto, donde sí
    // corresponde (ahí la voz de giros no debe sonar en Transporte).
    const startAt = mapSrc.indexOf('const startNavigation =');
    const startBlock = mapSrc.slice(startAt, mapSrc.indexOf('const startRouteFromCard', startAt));
    expect(startBlock).not.toContain('if (routeMode === "TRANSIT") return;');
    expect(mapSrc).not.toContain('if (routeMode === "TRANSIT") setRouteMode("DRIVING")');
    expect(mapSrc).not.toContain('if (navActive && mode === "TRANSIT") stopNavigation()');
  });

  it('la barra azul de tramos vive en las cuatro tarjetas', () => {
    expect(mapSrc).toContain('groupTransitSegments');
    expect(mapSrc).toContain('transitSegmentDisplay');
    expect(mapSrc).toContain('transitManeuverSectionInset');
    expect(mapSrc).toContain('transitManeuverSection}');
    expect(mapSrc).toContain('lastTransitSegmentRef');
  });

  it('el botón «Iniciar ruta» está en la barra de resumen de Transporte', () => {
    expect(mapSrc).toContain('«Iniciar ruta» en transporte (5 dic 2026, propuesta 1)');
  });

  it('en modo guiado SÍ se puede cambiar de alternativa (revierte la #609, 5 dic 2026, Jonathan)', () => {
    // La vista previa sigue escondiendo su itinerario navegando, pero
    // la barra azul abre el panel de pasos + «Otras opciones».
    expect(mapSrc).toContain('routeMode === "TRANSIT" && routeInfo?.steps?.length && !navActive');
    expect(mapSrc).not.toContain('NO se puede cambiar de alternativa');
    expect(mapSrc).toContain('Ver pasos del viaje');
    expect(mapSrc).toContain('selectRouteAlternativeNav');
  });

  it('la chevron de la barra azul mide lo mismo abierta y cerrada (5 dic 2026, Jonathan)', () => {
    // En iOS los glifos ⌃ y ⌄ se ven de distinto tamaño con el mismo
    // fontSize: un solo glifo ⌃, girado 180° al cerrar, del tamaño
    // grande en los 2 estados.
    expect(mapSrc).toContain('transform: navTransitStepsOpen ? "none" : "rotate(180deg)"');
    expect(mapSrc).not.toContain('{navTransitStepsOpen ? "⌃" : "⌄"}');
  });

  it('la píldora «A pie» no se parte: nowrap + sin encoger', () => {
    expect(mapSrc).toContain('whiteSpace: "nowrap", flexShrink: 0');
  });

  it('al viajar, la tarjeta va compacta sin foto (foto que rellena fuera de navegación, 14 dic 2026)', () => {
    // navCompact = navActive esconde las tarjetas con foto al viajar;
    // la foto completa con tope de alto es solo sin navegar.
    expect(mapSrc).toContain('const navCompact = navActive;');
    expect(mapSrc).toContain('maxHeight: "min(46vh, 380px)", objectFit: "cover"');
    expect(mapSrc).not.toContain('height: navActive ? 64 : 110');
    expect(mapSrc).not.toContain('height: navActive ? 64 : 260');
  });

  it('sin enlace «Abrir en Google Maps» en la tarjeta del pin', () => {
    expect(mapSrc).not.toContain('Abrir en Google Maps');
    expect(mapSrc).not.toContain('googleMapsDirectionsUrl');
  });
});

describe('menú sin sombra en la imagen y botones del mismo tamaño', () => {
  it('BusinessStore: fuera el degradado sobre la portada', () => {
    const store = read('../components/store/BusinessStore.jsx');
    expect(store).not.toContain('Gradient Overlay');
    expect(store).not.toContain("linear-gradient(to top, rgba(0,0,0,0.5)");
    // Los drop-shadow de los iconos siguen: son de los iconos, no
    // de la imagen.
    expect(store).toContain('drop-shadow(0px 2px 4px rgba(0,0,0,0.6))');
  });

  it('menú: volver, corazón y compartir a icono 26 y padding 12', () => {
    const store = read('../components/store/BusinessStore.jsx');
    expect(store).toContain('name={inline ? "chevron" : "x"} size={26}');
    expect(store).toContain('name={isFav ? "heart_overlay_f" : "heart_overlay"} size={26}');
    expect(store).toContain('name="share" size={26}');
    // Corazón y compartir con padding 12 (el volver ya lo tenía).
    expect(store).toContain("style={{ padding: 12, background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}");
    expect(store).toContain("style={{ padding: 12, background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#FFF' }}");
    // El envoltorio animado del corazón es flex: sin eso, el svg en
    // línea deja ~4 px de descendente y el botón mide 50×54 en vez
    // de 50×50 como compartir.
    expect(store).toContain("style={{ display: 'flex' }}");
  });

  it('ficha: volver, corazón y compartir a icono 26 y padding 12', () => {
    const detail = read('../views/DetailView.jsx');
    expect(detail).toContain('name="chevron" size={26}');
    expect(detail).toMatch(/<SaveHeartButton[\s\S]{0,300}?size=\{26\}/);
    expect(detail).toContain('name="share" size={26}');
    expect(detail).toContain("buttonStyle={{ width: 'auto', height: 'auto', padding: 12, filter: 'none' }}");
  });
});
