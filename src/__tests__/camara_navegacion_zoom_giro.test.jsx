import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  bearingFromAnchor,
  NAV_BEARING_MIN_METERS,
  NAV_BEARING_MIN_SPEED_MPS,
} from '../lib/navigation.js';

const gmapSrc = readFileSync(new URL('../components/GMap.jsx', import.meta.url), 'utf8');
const mapSrc = readFileSync(new URL('../views/MapView.jsx', import.meta.url), 'utf8');

// 2 dic 2026 (Jonathan, probando en Chrome Android): dos cosas de la
// cámara en navegación. (1) Zoom libre: el mapa tenía como un candado
// — cada fix de GPS volvía a poner zoom 18 y el pellizco para alejar
// se revertía solo; además el zoom manual pausaba el seguimiento 15 s.
// Ahora el zoom 18 se pone una sola vez al iniciar y después es del
// usuario, y el zoom no pausa el seguimiento. (2) Giro: en Chrome
// Android el mapa no giraba al doblar en ciudad — el GPS no entrega
// rumbo parado o despacio y el respaldo viejo pedía >5 m entre dos
// fixes seguidos (~1 s), así que a menos de ~18 km/h nunca salía
// rumbo. Ahora el desplazamiento se acumula desde un ancla hasta
// pasar los 5 m. Las funciones puras se prueban de verdad; los
// efectos de React se cubren con aserciones sobre la fuente, que es
// el patrón de esta suite (sin Testing Library ni jsdom).

describe('cámara en navegación: zoom libre (sin candado)', () => {
  it('el zoom 18 se pone una sola vez al iniciar la navegación, no en cada fix', () => {
    // El efecto de arranque de navegación (navActive) acerca a 18.
    expect(gmapSrc).toContain('if (navActive) {\n      navFollowRef.current = true;');
    expect(gmapSrc).toContain('map.current.setZoom(18)');
    // Y solo hay DOS setZoom(18) en todo GMap: el de arranque y el
    // del tap en la brújula (recenterOnUser, acción explícita).
    // El del efecto de la flecha (por fix) ya no existe.
    expect((gmapSrc.match(/setZoom\(18\)/g) || []).length).toBe(2);
    // El guarda «zoom < 18» aparece una sola vez: en el arranque.
    expect((gmapSrc.match(/getZoom\(\) < 18/g) || []).length).toBe(1);
  });

  it('el zoom manual no pausa el seguimiento; solo arrastrar entra en explorar', () => {
    expect(gmapSrc).toContain("map.current.addListener('dragstart'");
    expect(gmapSrc).not.toContain("addListener('zoom_changed'");
    expect(gmapSrc).not.toContain('lastProgrammaticZoomAtRef');
    // El seguimiento sigue centrando en el usuario con el zoom que
    // él eligió: el loop rAF solo mueve el centro, nunca el zoom.
    expect(gmapSrc).toContain('map.current.setCenter(cam)');
    expect(gmapSrc).toContain('if (navFollowRef.current) {');
    // Arrastrar sí pausa el seguimiento 15 s (y la brújula lo reanuda).
    expect(gmapSrc).toContain('pauseNavFollow');
    expect(gmapSrc).toContain('}, 15000);');
  });

  it('la ruta recalculada en navegación tampoco re-encuadra (ya estaba)', () => {
    expect(gmapSrc).toContain('if (result.routes[0].bounds && map.current && !navActive) {');
  });
});

describe('cámara en navegación: rumbo por desplazamiento acumulado (giro en Chrome Android)', () => {
  // Ancla en Tlaquepaque; 0.000018° de latitud ≈ 2 m, 0.000054° ≈ 6 m.
  const anchor = { lat: 20.6, lng: -103.4 };
  const twoMetersNorth = { lat: 20.600018, lng: -103.4 };
  const fourMetersNorth = { lat: 20.600036, lng: -103.4 };
  const sixMetersNorth = { lat: 20.600054, lng: -103.4 };
  const sixMetersEast = { lat: 20.6, lng: -103.399942 };

  it('umbrales documentados', () => {
    expect(NAV_BEARING_MIN_METERS).toBe(5);
    expect(NAV_BEARING_MIN_SPEED_MPS).toBe(0.5);
  });

  it('menos de 5 m desde el ancla no da rumbo', () => {
    expect(bearingFromAnchor(anchor, twoMetersNorth)).toBeNull();
    expect(bearingFromAnchor(anchor, fourMetersNorth)).toBeNull();
    expect(bearingFromAnchor(null, sixMetersNorth)).toBeNull();
    expect(bearingFromAnchor(anchor, null)).toBeNull();
  });

  it('el desplazamiento se ACUMULA desde el ancla: fixes de 2 m que solos no llegan, juntos sí', () => {
    // El respaldo viejo medía entre fixes seguidos: 2 m por fix
    // nunca llegaba a 5 m y a menos de ~18 km/h no salía rumbo.
    // Con ancla, el tercer fix está a 6 m del ancla y ya hay rumbo.
    expect(bearingFromAnchor(anchor, twoMetersNorth)).toBeNull();
    expect(bearingFromAnchor(anchor, fourMetersNorth)).toBeNull();
    expect(bearingFromAnchor(anchor, sixMetersNorth)).toBeCloseTo(0, 0);
    expect(bearingFromAnchor(anchor, sixMetersEast)).toBeCloseTo(90, 0);
  });

  it('parado no se calcula rumbo: el jitter del GPS no gira el mapa solo', () => {
    expect(bearingFromAnchor(anchor, sixMetersNorth, { speed: 0 })).toBeNull();
    expect(bearingFromAnchor(anchor, sixMetersNorth, { speed: 0.4 })).toBeNull();
    expect(bearingFromAnchor(anchor, sixMetersNorth, { speed: 1 })).toBeCloseTo(0, 0);
    // Sin velocidad conocida, manda el desplazamiento.
    expect(bearingFromAnchor(anchor, sixMetersNorth, { speed: null })).toBeCloseTo(0, 0);
  });

  it('con precisión mala no se calcula rumbo', () => {
    expect(bearingFromAnchor(anchor, sixMetersNorth, { accuracy: 100 })).toBeNull();
    expect(bearingFromAnchor(anchor, sixMetersNorth, { accuracy: 10 })).toBeCloseTo(0, 0);
  });

  it('MapView usa el ancla: arranca en el origen, se mueve con cada rumbo, se limpia al parar', () => {
    expect(mapSrc).toContain('bearingFromAnchor');
    expect(mapSrc).toContain('bearingFromAnchor(headingAnchorRef.current, next, { speed, accuracy })');
    expect(mapSrc).toContain('headingAnchorRef.current = origin');
    expect(mapSrc).toContain('headingAnchorRef.current = null');
    // Cada fix con rumbo mueve el ancla a la posición actual.
    expect(mapSrc).toContain('if (heading != null) headingAnchorRef.current = next;');
    // La velocidad del fix se lee para el guarda de parado.
    expect(mapSrc).toContain('pos.coords.speed');
    // El respaldo viejo entre fixes seguidos ya no existe.
    expect(mapSrc).not.toContain('bearingBetween(prev, next)');
  });

  it('el giro del mapa sigue cableado: rumbo unificado → setHeading en vectorial', () => {
    expect(gmapSrc).toContain('m.setHeading(next)');
    expect(gmapSrc).toContain('getRenderingType()');
    expect(gmapSrc).toContain('RenderingType.VECTOR');
    expect(mapSrc).toContain('pos.coords.heading');
    expect(mapSrc).toContain('resolveNavHeading');
  });
});
