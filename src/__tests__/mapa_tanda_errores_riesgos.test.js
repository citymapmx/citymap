// Tanda 1 de hallazgos MAPA (auditoría general dic 2026, errores y
// riesgos): MAPA-E1, MAPA-N6 (cableado; la unidad vive en
// app_congelada_reanudacion.test.js), MAPA-R4, MAPA-R8, MAPA-R10,
// MAPA-M8 y MAPA-R12. MAPA-R14 queda FUERA: su parte de código ya
// estaba en main (METRO_LINKS_FALLBACK) y el resto es solo datos —
// aquí se deja la prueba de regresión que lo demuestra.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { isEventPinVisible } from '../lib/eventListing.js';
import { routeFitPadding } from '../lib/mapCentering.js';
import { isGpsNearActiveCity, isNear, updateMetroZones, METRO_ZONES, CITY_CENTERS } from '../lib/utils.js';
import { shouldReloadOnResume } from '../lib/loadRecovery.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const TODAY = new Date('2026-12-06T00:00:00');
const ev = (over = {}) => ({ id: 'e1', lat: 20.67, lng: -103.35, date: '2026-12-06', ...over });

describe('MAPA-E1: eventos en curso de varios días pintan pin', () => {
  // 13 dic 2026 (Jonathan): el pin sale SOLO el día del evento, ya no
  // hoy y hasta 4 días antes. La cobertura completa (mañana, ayer,
  // recurrente, zona horaria) vive en mapa_eventos_dia_y_negro.
  it('el evento de hoy pinta; el de mañana y el de dentro de 4 días ya no', () => {
    expect(isEventPinVisible(ev(), TODAY)).toBe(true);
    expect(isEventPinVisible(ev({ date: '2026-12-07' }), TODAY)).toBe(false);
    expect(isEventPinVisible(ev({ date: '2026-12-10' }), TODAY)).toBe(false);
  });

  it('el evento que empieza en 5+ días no pinta', () => {
    expect(isEventPinVisible(ev({ date: '2026-12-11' }), TODAY)).toBe(false);
  });

  it('el evento empezado hace días y todavía en curso SÍ pinta (FIL, LUZIA, Navidalia)', () => {
    expect(isEventPinVisible(ev({ date: '2026-11-28', end_date: '2026-12-06' }), TODAY)).toBe(true);
    expect(isEventPinVisible(ev({ date: '2026-11-28', end_date: '2026-12-20' }), TODAY)).toBe(true);
  });

  it('el evento empezado y ya terminado no pinta, con o sin end_date', () => {
    expect(isEventPinVisible(ev({ date: '2026-11-28', end_date: '2026-12-05' }), TODAY)).toBe(false);
    expect(isEventPinVisible(ev({ date: '2026-12-05' }), TODAY)).toBe(false);
  });

  it('sin lat/lng/fecha no pinta', () => {
    expect(isEventPinVisible(ev({ lat: null }), TODAY)).toBe(false);
    expect(isEventPinVisible(ev({ date: null }), TODAY)).toBe(false);
  });

  it('el bucle de pines de GMap usa el helper (no el filtro viejo por date)', () => {
    const src = read('../components/GMap.jsx');
    expect(src).toContain('if (!isEventPinVisible(ev, eventTodayStr(ev))) return;');
    expect(src).not.toContain('if (diffDays < 0 || diffDays > 4) return;');
  });
});

describe('MAPA-N6: cableado — App.jsx pasa navActive a la recarga al reanudar', () => {
  it('la llamada a shouldReloadOnResume lee navActive fresco del store', () => {
    // 13 dic 2026 (opción A): navActive se lee fresco una vez y se
    // pasa a la recarga de ficha rota y al refresco silencioso.
    const src = read('../App.jsx');
    expect(src).toContain('const navActive = useUIStore.getState().navActive;');
    expect(src).toContain('shouldReloadOnResume({ hiddenMs,');
    expect(src).toContain('shouldRefreshOnResume({ hiddenMs, navActive })');
  });

  it('con navActive no recarga ni en ficha rota tras 1 h (la unidad completa está en app_congelada_reanudacion)', () => {
    expect(shouldReloadOnResume({ hiddenMs: 60 * 60 * 1000, pathname: '/guadalajara/dennys-la-capilla', hasSelected: false, hasSelectedEvent: false, navActive: true })).toBe(false);
  });
});

describe('MAPA-R4: ruta OK con pasos vacíos limpia la bandera', () => {
  it('MapView limpia startNavWhenReady cuando routeStatus es ok y steps está vacío', () => {
    const src = read('../views/MapView.jsx');
    expect(src).toContain('routeStatus === "ok" && routeInfo && (routeInfo.steps?.length ?? 0) === 0');
  });
});

describe('MAPA-R8: barra de vista previa con ellipsis en SE (320 px)', () => {
  it('todos los valores a 20 px de la barra de vista previa recortan con ellipsis', () => {
    const src = read('../views/MapView.jsx');
    const start = src.indexOf('{mapFullScreen && mapPin && routeInfo && !navActive && (');
    const end = src.indexOf('Barra inferior — Estado 2', start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const bar = src.slice(start, end);
    const values20 = [...bar.matchAll(/fontSize: 20[^}]*}/g)].map((m) => m[0]);
    expect(values20.length).toBeGreaterThanOrEqual(4);
    for (const v of values20) {
      expect(v).toContain('textOverflow: "ellipsis"');
      expect(v).toContain('overflow: "hidden"');
    }
  });
});

describe('MAPA-R10: fitBounds con la altura real de la tarjeta', () => {
  it('el padding usa el doble del offset medido (borde inferior de la tarjeta)', () => {
    expect(routeFitPadding(200)).toEqual({ top: 400, bottom: 106, left: 40, right: 40 });
    expect(routeFitPadding(215)).toEqual({ top: 430, bottom: 106, left: 40, right: 40 });
  });

  it('sin medición todavía cae al 248 de antes', () => {
    expect(routeFitPadding(0).top).toBe(248);
    expect(routeFitPadding().top).toBe(248);
  });

  it('el bottom suma barra + safe-area (106), no el 60 fijo', () => {
    expect(routeFitPadding(200).bottom).toBe(106);
  });

  it('GMap encuadra con el padding medido y re-encuadra al crecer la tarjeta', () => {
    const src = read('../components/GMap.jsx');
    expect(src).toContain('map.current.fitBounds(result.routes[0].bounds, routeFitPadding(pinCenterOffsetRef.current));');
    expect(src).toContain('map.current.fitBounds(bounds, routeFitPadding(pinCenterOffset));');
    expect(src).toContain('lastRouteBoundsRef.current = result.routes[0].bounds;');
    expect(src).not.toContain('top: 248,');
    expect(src).not.toContain('bottom: 60,');
  });
});

describe('MAPA-M8: bottomBarVisible cubre la barra de navegación sin pin', () => {
  it('navActive solo ya sube la brújula, sin exigir mapPin', () => {
    const src = read('../views/MapView.jsx');
    expect(src).toContain('bottomBarVisible={mapFullScreen && ((!!mapPin && !!routeInfo) || navActive)}');
  });
});

describe('MAPA-R12: gate cerrado sin centro conocido', () => {
  it('sin centro de la ciudad activa el gate devuelve false', () => {
    const snapshot = { ...CITY_CENTERS };
    try {
      updateMetroZones([
        { slug: 'bogota', state: 'Cundinamarca', lat: null, lng: null },
        { slug: 'guadalajara', state: 'Jalisco', lat: 20.6597, lng: -103.3496 },
      ]);
      expect(CITY_CENTERS.bogota).toBeUndefined();
      expect(isGpsNearActiveCity({ lat: 20.6733, lng: -103.3722 }, 'bogota')).toBe(false);
      expect(isGpsNearActiveCity({ lat: 20.6733, lng: -103.3722 }, 'guadalajara')).toBe(true);
    } finally {
      Object.keys(CITY_CENTERS).forEach((k) => delete CITY_CENTERS[k]);
      Object.assign(CITY_CENTERS, snapshot);
    }
  });

  it('sin GPS o sin ciudad activa sigue siendo true (no hay nada que medir)', () => {
    expect(isGpsNearActiveCity(null, 'bogota')).toBe(true);
    expect(isGpsNearActiveCity({ lat: 20.67, lng: -103.35 }, null)).toBe(true);
  });

  it('el negocio de otra ciudad cerca del GPS ya no se cuela por la rama de distancia', () => {
    const snapshot = { ...CITY_CENTERS };
    const metroSnapshot = { ...METRO_ZONES };
    try {
      updateMetroZones([
        { slug: 'barcelona', state: 'Cataluña', lat: null, lng: null },
        { slug: 'guadalajara', state: 'Jalisco', lat: 20.6597, lng: -103.3496 },
      ]);
      // GPS en Guadalajara, Barcelona activa, negocio de Guadalajara a 1 km del GPS.
      const villaGanz = { city_slug: 'guadalajara', lat: 20.6733, lng: -103.3722 };
      expect(isNear(villaGanz, { lat: 20.6733, lng: -103.3722 }, 'barcelona')).toBe(false);
      // Pero un negocio de la propia ciudad activa sigue entrando por pertenencia.
      expect(isNear({ city_slug: 'barcelona', lat: 41.38, lng: 2.17 }, { lat: 20.6733, lng: -103.3722 }, 'barcelona')).toBe(true);
    } finally {
      Object.keys(CITY_CENTERS).forEach((k) => delete CITY_CENTERS[k]);
      Object.assign(CITY_CENTERS, snapshot);
      Object.keys(METRO_ZONES).forEach((k) => delete METRO_ZONES[k]);
      Object.assign(METRO_ZONES, metroSnapshot);
    }
  });
});

describe('MAPA-R14: ya cubierto en main por el fallback (regresión)', () => {
  it('San Pedro Garza García y Bahía de Banderas entran por su zona sin state con ";"', () => {
    const metroSnapshot = { ...METRO_ZONES };
    const centersSnapshot = { ...CITY_CENTERS };
    try {
      updateMetroZones([
        { slug: 'monterrey', state: 'Nuevo León', lat: 25.6866, lng: -100.3161 },
        { slug: 'san-pedro-garza-garcia', state: 'Nuevo León', lat: 25.6578, lng: -100.4117 },
        { slug: 'puerto-vallarta', state: 'Jalisco', lat: 20.6534, lng: -105.2253 },
        { slug: 'bahia-de-banderas', state: 'Nayarit', lat: 20.8033, lng: -105.3287 },
      ]);
      expect(isNear({ city_slug: 'san-pedro-garza-garcia', lat: 25.6578, lng: -100.4117 }, null, 'monterrey')).toBe(true);
      expect(isNear({ city_slug: 'bahia-de-banderas', lat: 20.8033, lng: -105.3287 }, null, 'puerto-vallarta')).toBe(true);
      expect(isNear({ city_slug: 'bahia-de-banderas', lat: 20.8033, lng: -105.3287 }, null, 'monterrey')).toBe(false);
    } finally {
      Object.keys(METRO_ZONES).forEach((k) => delete METRO_ZONES[k]);
      Object.assign(METRO_ZONES, metroSnapshot);
      Object.keys(CITY_CENTERS).forEach((k) => delete CITY_CENTERS[k]);
      Object.assign(CITY_CENTERS, centersSnapshot);
    }
  });
});
