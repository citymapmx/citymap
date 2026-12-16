import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  updateNavigation,
  splitStepInstruction,
  NAV_BAD_FIX_ACCURACY_METERS,
  NAV_OFF_ROUTE_FIXES,
  NAV_ARRIVAL_STRAIGHT_METERS,
  nextOffRouteStreak,
} from '../lib/navigation.js';
import { stripRouteHtml } from '../lib/route.js';
import { isKnownGasBrand } from '../lib/gasBrands.js';
import { latLngToWorldPoint } from '../lib/mapCentering.js';

const gmapSrc = readFileSync(new URL('../components/GMap.jsx', import.meta.url), 'utf8');
const mapSrc = readFileSync(new URL('../views/MapView.jsx', import.meta.url), 'utf8');
const compassSrc = readFileSync(new URL('../components/map/MapCompass.jsx', import.meta.url), 'utf8');
const navSrc = readFileSync(new URL('../lib/navigation.js', import.meta.url), 'utf8');
const routeSrc = readFileSync(new URL('../lib/route.js', import.meta.url), 'utf8');
const gasSrc = readFileSync(new URL('../lib/gasBrands.js', import.meta.url), 'utf8');
const centeringSrc = readFileSync(new URL('../lib/mapCentering.js', import.meta.url), 'utf8');

// 30 nov 2026 (Jonathan eligió «Los 18 hallazgos»): análisis de la
// sección del mapa, 4 errores (E1–E4) y 14 mejoras (E5–E18).
// Las funciones puras se prueban de verdad; los efectos de React
// (E1, E2, E3, E5, E8, E12) se cubren con aserciones sobre la fuente
// (dependencias, refs, guardas), que es el patrón de esta suite
// (sin Testing Library ni jsdom).

describe('análisis del mapa: E1 la ruta no se re-pide ni resetea el paso al cambiar userCoords', () => {
  it('el efecto de ruta no depende de userLocation (solo del booleano hasUserLocation)', () => {
    expect(gmapSrc).toContain('}, [ok, mapReady, showRoute, selected, hasUserLocation, routeMode, navActive, navOrigin, navRecalcSeq]);');
    expect(gmapSrc).not.toContain('[ok, mapReady, showRoute, selected, userLocation, routeMode, navActive, navOrigin, navRecalcSeq]');
    // El origen fuera de navegación se lee de un ref, no de la prop.
    expect(gmapSrc).toContain('userLocationRef');
    expect(gmapSrc).toContain('userLocationRef.current = userLocation;');
  });

  it('el avance solo se resetea cuando cambia la firma real de la ruta, no su identidad', () => {
    expect(mapSrc).toContain('routeSignatureRef');
    // MAPA-M16 (tanda 2): la firma incluye la duración — mismo
    // distancia/pasos pero distinto tiempo también es ruta nueva.
    expect(mapSrc).toContain('`${routeInfo.mode}|${routeInfo.distanceMeters}|${routeInfo.durationSeconds ?? ""}|${(routeInfo.steps || []).map((s) => s.text).join("|")}`');
    expect(mapSrc).toContain('if (sig === routeSignatureRef.current) return;');
    expect(mapSrc).toContain('routeSignatureRef.current = sig;');
  });
});

describe('análisis del mapa: E2 Directions falla → estado de error, no «Calculando ruta…» para siempre', () => {
  it('GMap informa el estado de la ruta y reintenta en silencio 2 veces', () => {
    expect(gmapSrc).toContain('onRouteStatus');
    expect(gmapSrc).toContain("onRouteStatusRef.current?.('loading')");
    expect(gmapSrc).toContain("onRouteStatusRef.current?.('ok')");
    expect(gmapSrc).toContain("onRouteStatusRef.current?.('error')");
    expect(gmapSrc).toContain("onRouteStatusRef.current?.('idle')");
    expect(gmapSrc).toContain('const requestRoute = (attempt) => {');
    expect(gmapSrc).toContain('requestRoute(0)');
    expect(gmapSrc).toContain('if (attempt < 2) {');
    expect(gmapSrc).toContain('setTimeout(() => requestRoute(attempt + 1), attempt === 0 ? 1500 : 3000)');
    // El temporizador de reintento se limpia al desmontar / cambiar de ruta.
    expect(gmapSrc).toContain('routeRetryTimerRef');
    // Sin botón «Reintentar» visible: tocar una píldora de modo re-pide la ruta.
    expect(mapSrc).not.toContain('Reintentar ruta');
    expect(mapSrc).not.toContain('reintentar');
  });

  it('la tarjeta muestra la distancia en línea recta cuando la ruta por carretera falló', () => {
    expect(mapSrc).toContain('onRouteStatus={setRouteStatus}');
    expect(mapSrc).toContain('routeStatus === "error"');
    expect(mapSrc).toContain('routeErrorText');
    expect(mapSrc).toContain('en línea recta');
    expect(mapSrc).toContain('getKm(userCoords.lat, userCoords.lng, parseFloat(mapPin.lat), parseFloat(mapPin.lng))');
  });
});

describe('análisis del mapa: E3 un fix GPS malo no dispara el recálculo', () => {
  it('nextOffRouteStreak: solo cuentan los fixes seguidos fuera de ruta con buena precisión', () => {
    expect(NAV_BAD_FIX_ACCURACY_METERS).toBe(65);
    expect(NAV_OFF_ROUTE_FIXES).toBe(2);
    // Fix fuera de ruta con buena precisión: suma.
    expect(nextOffRouteStreak(0, true, 20)).toBe(1);
    expect(nextOffRouteStreak(1, true, 20)).toBe(2);
    expect(nextOffRouteStreak(1, true, 65)).toBe(2);
    // Fix fuera de ruta con mala precisión: no cuenta y resetea.
    expect(nextOffRouteStreak(1, true, 66)).toBe(0);
    expect(nextOffRouteStreak(1, true, 150)).toBe(0);
    // Sin accuracy (el fix no la trae): se confía en él, no se descarta.
    expect(nextOffRouteStreak(1, true, null)).toBe(2);
    expect(nextOffRouteStreak(1, true, undefined)).toBe(2);
    // Fix dentro de ruta: resetea la racha.
    expect(nextOffRouteStreak(1, false, 20)).toBe(0);
    expect(nextOffRouteStreak(0, false, 20)).toBe(0);
  });

  it('el watch usa la racha y la precisión del fix antes de recalcular', () => {
    expect(mapSrc).toContain('offRouteStreakRef');
    expect(mapSrc).toContain('nextOffRouteStreak(offRouteStreakRef.current, progress.offRoute, accuracy, progress.offRouteMeters)');
    expect(mapSrc).toContain('if (offRouteStreakRef.current < NAV_OFF_ROUTE_FIXES) return;');
    expect(mapSrc).toContain('const accuracy = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null;');
  });
});

describe('análisis del mapa: E4 los controles de ruta van debajo de la foto en la tarjeta de evento (antes: «Ver pasos» tapaba el póster; la lista se quitó el 2 dic 2026)', () => {
  it('los controles de ruta van DEBAJO de la foto en la tarjeta de evento, no en su overlay', () => {
    expect(mapSrc).not.toContain('{routeControls(true)}');
    // Siguen siendo 4 usos de routeControls: evento, negocio, servicio y compacta.
    expect((mapSrc.match(/\{routeControls\(/g) || []).length).toBe(4);
    expect(mapSrc).toContain('{routeControls(false)}');
    expect(mapSrc).toContain('Controles de ruta DEBAJO de la foto');
  });
});

describe('análisis del mapa: E5 en navegación se puede alejar y mover el mapa (modo explorar)', () => {
  it('arrastrar pausa el seguimiento; el zoom manual NO lo pausa ni se revierte (2 dic 2026, zoom libre)', () => {
    expect(gmapSrc).toContain('navFollowRef');
    expect(gmapSrc).toContain('pauseNavFollow');
    expect(gmapSrc).toContain("map.current.addListener('dragstart'");
    expect(gmapSrc).toContain('}, 15000);');
    // El zoom es libre en navegación: no hay listener de zoom_changed
    // que pause el seguimiento, y el zoom 18 solo se pone una vez al
    // iniciar (el seguimiento solo mueve el centro, nunca el zoom).
    expect(gmapSrc).not.toContain("addListener('zoom_changed'");
    expect(gmapSrc).not.toContain('lastProgrammaticZoomAtRef');
    expect((gmapSrc.match(/getZoom\(\) < 18/g) || []).length).toBe(1);
    // La cámara solo sigue si se está siguiendo; la flecha se mueve siempre.
    expect(gmapSrc).toContain('if (navFollowRef.current) {');
    // Al iniciar la navegación el seguimiento arranca encendido.
    expect(gmapSrc).toContain('if (navActive) {\n      navFollowRef.current = true;');
  });

  it('recenterOnUser (la brújula en navegación) reanuda el seguimiento', () => {
    expect(gmapSrc).toContain('navFollowRef.current = true;');
    expect(gmapSrc).toContain('if (navResumeTimerRef.current) clearTimeout(navResumeTimerRef.current);');
  });
});

describe('análisis del mapa: E6 cambiar de modo en navegación recalcula desde la posición actual', () => {
  it('changeRouteMode actualiza navOrigin a la posición actual si se está navegando', () => {
    expect(mapSrc).toContain('const changeRouteMode = (mode) => {');
    // MAPA-M11 (tanda 2): antes del primer fix no hay navPositionRef;
    // el origen es la última posición conocida (userCoords) o el actual.
    expect(mapSrc).toContain('const origin = navPositionRef.current || (userCoordsFresh ? userCoords : null) || navOrigin;');
    expect(mapSrc).toContain('changeRouteMode(m.id)');
    expect(mapSrc).not.toContain('e.stopPropagation(); setRouteMode(m.id)');
  });
});

describe('análisis del mapa: E7 pines de evento obsoletos', () => {
  it('events está en las dependencias del efecto de pines y en el comparador del memo', () => {
    // 13 dic 2026: + containerSized (despierta la creación si el
    // contenedor nació sin tamaño; mapa en negro). 14 dic 2026: el
    // vuelo al pin salió a un efecto propio, así que showRoute y
    // pinCenterOffset ya no re-corren el diff de pines.
    expect(gmapSrc).toContain('}, [ok, businesses, events, selected, containerSized]);');
    expect(gmapSrc).toContain('prev.events === next.events &&');
  });

  it('los eventos del mapa se memoizan en MapView (el filter no corre en cada render)', () => {
    expect(mapSrc).toContain('const mapEvents = useMemo(');
    // MAPA-N-N2 (tanda 3): el filtro ya no es igualdad exacta de
    // city_slug — pasa por la misma pertenencia que los negocios
    // (ciudad activa + zona metropolitana + 'all').
    expect(mapSrc).toContain("() => (events || []).filter(e => e.city_slug === 'all' || belongsToActiveCity(e, activeCity)),");
    expect(mapSrc).toContain('events={mapEvents}');
  });
});

describe('análisis del mapa: E8 error GPS distinguido, una sola vez, con fallback a baja precisión', () => {
  it('el watch distingue denegación, timeout y pérdida, y baja a baja precisión antes de avisar', () => {
    expect(mapSrc).toContain('navLowAccuracy');
    expect(mapSrc).toContain('setNavLowAccuracy(true)');
    expect(mapSrc).toContain('enableHighAccuracy: !navLowAccuracy');
    expect(mapSrc).toContain('timeout: navLowAccuracy ? 30000 : 15000');
    expect(mapSrc).toContain('}, [navActive, navLowAccuracy, isBackground]);');
    expect(mapSrc).toContain('gpsErrorToastedRef');
    expect(mapSrc).toContain('if (code === 1) {');
    expect(mapSrc).toContain('if (code === 3) {');
    expect(mapSrc).toContain('toast$("Sin permiso de ubicación")');
    // Denegación: se sale de navegación; timeout con baja precisión: un solo aviso.
    expect(mapSrc).toContain('gpsErrorToastedRef.current.has(1)');
    expect(mapSrc).toContain('gpsErrorToastedRef.current.has(3)');
  });
});

describe('análisis del mapa: E9 marcas cortas de gas solo con contexto de gas', () => {
  it('«Arco Iris», «Total Parts» y «Ale\'s» ya no pasan por el filtro', () => {
    expect(isKnownGasBrand('Arco Iris')).toBe(false);
    expect(isKnownGasBrand('Total Parts')).toBe(false);
    expect(isKnownGasBrand("Ale's")).toBe(false);
    expect(isKnownGasBrand('Jet Mart')).toBe(true);
    expect(isKnownGasBrand('Jet')).toBe(true);
  });

  it('las marcas cortas con contexto de gas sí pasan', () => {
    expect(isKnownGasBrand('Gasolinera Pemex')).toBe(true);
    expect(isKnownGasBrand('Shell')).toBe(true);
    expect(isKnownGasBrand('Shell Select')).toBe(true);
    expect(isKnownGasBrand('76 Station')).toBe(true);
    expect(isKnownGasBrand('La Gas')).toBe(true);
    expect(isKnownGasBrand('Esso')).toBe(true);
  });

  it('la regla vive en gasBrands.js con la lista de contexto', () => {
    expect(gasSrc).toContain('GAS_CONTEXT_WORDS');
    expect(gasSrc).toContain('const isShort = brandWords.join("").length <= 5;');
    expect(gasSrc).toContain('GAS_CONTEXT_WORDS.has(w)');
  });
});

describe('análisis del mapa: E10 objetivos táctiles de 44 px', () => {
  it('los botones de vidrio y las chevrons amplían su área con ::after (sin cambiar de tamaño visible)', () => {
    expect(mapSrc).toContain('.glass-touch::after');
    expect(mapSrc).toContain('inset: -8px;');
    expect(mapSrc).toContain('position: "relative",');
    // Los botones de vidrio (reducir + X de evento, negocio y servicio
    // + X de la compacta, MAPA-M1) y los controles pequeños de la
    // tarjeta (píldoras, bocina, Activar GPS, chevron, Ver detalles,
    // Iniciar ruta, Finalizar — MAPA-M3/M3B, tanda 2) conservan su
    // ::after de 8 px (44 px efectivos de E10). Las 4 chevrons de
    // navegación (3 compactar + 1 desplegar) ya no existen: en
    // navegación la tarjeta no se despliega (5 dic 2026, Jonathan).
    expect((mapSrc.match(/className="press glass-touch/g) || []).length).toBe(16);
    // La ✕ del aviso de GPS también.
    expect(mapSrc).toContain('className="glass-touch"');
    expect(mapSrc).not.toContain('nav-chevron');
    expect(mapSrc).not.toContain('Desplegar tarjeta');
    expect(mapSrc).not.toContain('Compactar tarjeta');
    expect(mapSrc).not.toContain('padding: "2px 0 4px"');
    expect(mapSrc).not.toContain('padding: "8px 0 10px"');
    expect(mapSrc).not.toContain('padding: "2px 0 6px"');
    expect(mapSrc).not.toContain('padding: "2px 0 0"');
  });
});

describe('análisis del mapa: E11 el efecto de medición solo corre cuando cambia la tarjeta', () => {
  it('getBoundingClientRect ya no corre en cada render', () => {
    // Sin showRouteSteps en las dependencias (2 dic 2026: «Ver
    // pasos» fuera, el estado ya no existe) ni navCardExpanded
    // (5 dic 2026: la tarjeta ya no se despliega en navegación).
    // MAPA-M4 (tanda 2): la altura también cambia con la maniobra,
    // la bocina y el tramo en Transporte.
    expect(mapSrc).toContain('}, [mapPin, mapFullScreen, navActive, routeInfo, navNextStep, navVoiceOn, transitSegmentIndex]);');
    expect(mapSrc).not.toContain('showRouteSteps');
  });
});

describe('análisis del mapa: E12 el efecto de pines ya no se re-ejecuta con cada userCoords', () => {
  it('el centrado inicial vive en su propio efecto y el de pines no depende de userLocation', () => {
    // E-B (1 dic 2026): el efecto lleva además el gate de ciudad
    // (cityKey + cityCenter) para no saltar al GPS lejos de la ciudad
    // activa; sigue siendo un efecto propio, una sola vez.
    expect(gmapSrc).toContain('}, [ok, mapReady, userLocation, selected, cityKey, cityCenter]);');
    expect(gmapSrc).toContain('map.current._hasCentered = true;');
    expect(gmapSrc).not.toContain('[ok, businesses, selected, userLocation, showRoute, pinCenterOffset]');
  });
});

describe('análisis del mapa: E13 servicios gas/cajero con reintento, centro actualizado y fallo no silencioso', () => {
  it('se re-consulta al moverse más de 1 km de zona, con reintento silencioso y chequeo de respuesta', () => {
    expect(gmapSrc).toContain('servicesCenterRef');
    expect(gmapSrc).toContain('haversineMeters(lastCenter.lat, lastCenter.lng, center.lat, center.lng) < 1000');
    expect(gmapSrc).toContain('servicesRetryTimersRef');
    // R11 (3 dic 2026): el reintento vive fuera del cleanup del
    // efecto — solo despierta el efecto si el centro no cambió.
    expect(gmapSrc).toContain('if (servicesCenterRef.current === retryCenter) setServicesSeq((s) => s + 1);');
    expect(gmapSrc).toContain('}, 1500);');
    expect(gmapSrc).toContain('if (!r.ok) throw new Error(`Places ${r.status}`)');
    // 5 dic 2026: `isMexico` se suma a las deps para re-pedir los
    // servicios si el país corrige al cargar `cities`.
    expect(gmapSrc).toContain('}, [ok, mapReady, cityKey, hasUserLocation, userLocation, servicesSeq, isMexico, cityCenter]);');
  });
});

describe('análisis del mapa: E14 la llegada se dispara aunque la calle termine lejos, y el panel no se vacía', () => {
  it('llegada también por proximidad en línea recta (< 50 m del destino)', () => {
    expect(NAV_ARRIVAL_STRAIGHT_METERS).toBe(50);
    // Ruta de 2 pasos: el usuario está al inicio del paso 2 (quedan
    // 31 m de ruta, más de 25) pero a 31 m en línea recta del destino:
    // sin la regla nueva no habría llegado; con ella, sí.
    const steps = [
      { text: 'Paso 1', distanceMeters: 104, maneuver: 'straight', path: [{ lat: 20.6, lng: -103.4 }, { lat: 20.6, lng: -103.399 }], startLocation: { lat: 20.6, lng: -103.4 }, endLocation: { lat: 20.6, lng: -103.399 } },
      { text: 'Paso 2', distanceMeters: 31, maneuver: 'straight', path: [{ lat: 20.6, lng: -103.399 }, { lat: 20.6, lng: -103.3987 }], startLocation: { lat: 20.6, lng: -103.399 }, endLocation: { lat: 20.6, lng: -103.3987 } },
    ];
    const atStep2Start = updateNavigation(steps, 0, { lat: 20.6, lng: -103.399 }, 135, 600);
    expect(atStep2Start.remainingMeters).toBeGreaterThanOrEqual(25);
    expect(atStep2Start.arrived).toBe(true);
    // Lejos del destino (al inicio de la ruta): no hay llegada.
    const atStart = updateNavigation(steps, 0, { lat: 20.6, lng: -103.4 }, 135, 600);
    expect(atStart.arrived).toBe(false);
    expect(atStart.remainingMeters).toBeGreaterThan(100);
  });

  it('al recalcular, el panel conserva el último progreso (no se vacía con setNavProgress(null))', () => {
    // Solo quedan 2 llamadas reales a setNavProgress(null) en MapView:
    // parar y arrancar la navegación. El recálculo y el reseteo de
    // ruta ya no lo vacían (los otros 2 matches son comentarios).
    expect((mapSrc.match(/setNavProgress\(null\);/g) || []).length).toBe(2);
    expect(navSrc).toContain('NAV_ARRIVAL_STRAIGHT_METERS');
  });
});

describe('análisis del mapa: E15 accesibilidad — aria-live en el panel y aria-pressed honesto en la brújula', () => {
  it('el panel de la siguiente maniobra anuncia sus cambios', () => {
    expect(mapSrc).toContain('aria-live="polite"');
  });

  it('en navegación la brújula no dice estar pulsada (su botón es recentrar, no alternar)', () => {
    expect(compassSrc).toContain('aria-pressed={navMode ? undefined : enabled}');
    expect(compassSrc).not.toContain('aria-pressed={enabled}');
  });
});

describe('análisis del mapa: E16 instrucciones en inglés y entidades HTML decodificadas', () => {
  it('splitStepInstruction parte por preposiciones en inglés', () => {
    expect(splitStepInstruction('Turn right onto Main St')).toEqual({ action: 'Turn right onto', street: 'Main St' });
    expect(splitStepInstruction('Turn left on Av. Juárez')).toEqual({ action: 'Turn left on', street: 'Av. Juárez' });
    expect(splitStepInstruction('Head north toward Plaza Mayor')).toEqual({ action: 'Head north toward', street: 'Plaza Mayor' });
    expect(splitStepInstruction('Take exit 12 to Av. Vallarta')).toEqual({ action: 'Take exit 12 to', street: 'Av. Vallarta' });
    expect(splitStepInstruction('Continue straight')).toEqual({ action: 'Continue straight', street: '' });
    // Y en español sigue igual.
    expect(splitStepInstruction('Gira a la derecha en C. Lomita')).toEqual({ action: 'Gira a la derecha en', street: 'C. Lomita' });
    expect(splitStepInstruction('Gira a la derecha con dirección a Río Tizapan')).toEqual({ action: 'Gira a la derecha', street: 'Río Tizapan' });
  });

  it('stripRouteHtml decodifica entidades numéricas y nombradas latinas', () => {
    expect(stripRouteHtml('Calle &#241; de los &Aacute;rboles')).toBe('Calle ñ de los Árboles');
    expect(stripRouteHtml('Av. Ni&ntilde;os H&eacute;roes')).toBe('Av. Niños Héroes');
    expect(stripRouteHtml('Turn right &#8212; Main St')).toBe('Turn right — Main St');
    expect(stripRouteHtml('A &#x2014; B')).toBe('A — B');
    expect(stripRouteHtml('Caf&eacute; &amp; T&eacute;')).toBe('Café & Té');
    expect(stripRouteHtml('x &foo; y')).toBe('x &foo; y');
    expect(routeSrc).toContain('NAMED_HTML_ENTITIES');
    expect(routeSrc).toContain('decodeNumericEntity');
  });
});

describe('análisis del mapa: E17 código muerto — se conserva documentado, no se borra', () => {
  it('hasCloseNeighbor y screenPixelDistance se quedan: las cubre map_centering.test.js y son la base del futuro «acercar por pin vecino»', () => {
    // El reporte ofrecía borrarlas O documentar que quedan para el
    // futuro acercamiento por pin vecino. Borrarlas rompía 6 tests
    // de map_centering.test.js que las cubren a propósito, así que se
    // quedan con la nota en el módulo (la alternativa del reporte).
    expect(centeringSrc).toContain('hasCloseNeighbor');
    expect(centeringSrc).toContain('screenPixelDistance');
    expect(centeringSrc).toContain('futuro «acercar por pin vecino»');
    expect(centeringSrc).toContain('latLngToWorldPoint');
    expect(latLngToWorldPoint(20.6, -103.4)).toEqual({
      x: expect.any(Number),
      y: expect.any(Number),
    });
  });
});

describe('análisis del mapa: E18 vuelo de flyToLocation cancelable y rating con 1 decimal', () => {
  it('un vuelo nuevo cancela el anterior y al desmontar se cancela', () => {
    // 14 dic 2026 (parpadeo al pin): el vuelo ya no usa
    // temporizadores de setZoom; es un rAF cancelable.
    expect(gmapSrc).toContain('let flyRafId = null;');
    expect(gmapSrc).not.toContain('let flyTimerIds = [];');
    expect(gmapSrc).toContain('export function cancelFlyToLocation() {');
    // clearFlyAnimation se llama al empezar un vuelo nuevo (cancela
    // el anterior) y dentro de cancelFlyToLocation.
    expect((gmapSrc.match(/clearFlyAnimation\(\);/g) || []).length).toBe(2);
    // cancelFlyToLocation se llama al desmontar y al arrastrar.
    expect((gmapSrc.match(/cancelFlyToLocation\(\);/g) || []).length).toBe(2);
  });

  it('el rating de la tarjeta de negocio lleva un decimal, como la lista cercana', () => {
    // 15 dic 2026 (P1-5): ya no el rating interno crudo; el mismo
    // displayRating + shouldShowRating de tarjeta/ficha (oculta el
    // «5.0 (1)»), con un decimal.
    expect(mapSrc).toContain('displayRating(mapPin, googleRatings)');
    expect(mapSrc).toContain('shouldShowRating(disp)');
    expect(mapSrc).toContain('disp.rating.toFixed(1)');
    expect(mapSrc).not.toContain('mapPin.review_count > 0');
  });
});
