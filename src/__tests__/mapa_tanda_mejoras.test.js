// TANDA 2 (auditoría dic 2026, mejoras de MAPA): MAPA-N7, N8, N9, N10,
// N11, M1, M2, M3, M3B, M4, M5, M6, M7, M9, M11, M13, M14, M16, NM2,
// NM3, NN3, NN4, NN5.
//
// Convención del repo: pruebas vitest sin Testing Library/jsdom; las
// de comportamiento puro importan la función y las de UI afirman sobre
// el texto fuente.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  splitStepInstruction,
  updateNavigation,
  NAV_STEP_ADVANCE_METERS,
} from '../lib/navigation.js';
import { isKnownGasBrand, isPemexGasBrand } from '../lib/gasBrands.js';
import {
  primeNavVoices,
  speakManeuver,
} from '../lib/navVoice.js';
import {
  parseCachedCoords,
  serializeCachedCoords,
  CG_COORDS_MAX_AGE_MS,
} from '../hooks/useGeolocation.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const mapSrc = read('../views/MapView.jsx');
const gmapSrc = read('../components/GMap.jsx');
const navSrc = read('../lib/navigation.js');
const compassSrc = read('../components/map/MapCompass.jsx');
const gasSrc = read('../lib/gasBrands.js');
const voiceSrc = read('../lib/navVoice.js');
const geoSrc = read('../hooks/useGeolocation.js');

// Ruta de prueba: dos pasos en línea recta hacia el norte, de ~111 m
// cada uno (0.001 grados de latitud ≈ 111 m), como en
// navegacion_guiada.test.jsx.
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
// A 5 m del final del paso A: sin histéresis, avanza al paso B.
const NEAR_END_A = { lat: 20.60095, lng: -103.4 };

describe('MAPA-M13: instrucciones en francés, alemán y portugués se parten', () => {
  it('francés: sur y vers parten la calle', () => {
    expect(splitStepInstruction('Tournez à droite sur la Rue de la Paix'))
      .toEqual({ action: 'Tournez à droite sur', street: 'la Rue de la Paix' });
    expect(splitStepInstruction('Continuez vers la Place du Capitole'))
      .toEqual({ action: 'Continuez vers', street: 'la Place du Capitole' });
  });

  it('alemán: auf e in parten la calle', () => {
    expect(splitStepInstruction('Biegen Sie links ab auf die Hauptstraße'))
      .toEqual({ action: 'Biegen Sie links ab auf', street: 'die Hauptstraße' });
    expect(splitStepInstruction('Fahren Sie weiter in die Bahnhofstraße'))
      .toEqual({ action: 'Fahren Sie weiter in', street: 'die Bahnhofstraße' });
  });

  it('portugués: em y para parten la calle', () => {
    expect(splitStepInstruction('Vire à direita em Rua Augusta'))
      .toEqual({ action: 'Vire à direita em', street: 'Rua Augusta' });
    expect(splitStepInstruction('Siga para a Avenida Paulista'))
      .toEqual({ action: 'Siga para', street: 'a Avenida Paulista' });
  });

  it('español e inglés siguen igual, y «In 100 m, turn left» no se parte', () => {
    expect(splitStepInstruction('Gira a la derecha en C. Lomita'))
      .toEqual({ action: 'Gira a la derecha en', street: 'C. Lomita' });
    expect(splitStepInstruction('Turn right onto Main St'))
      .toEqual({ action: 'Turn right onto', street: 'Main St' });
    expect(splitStepInstruction('In 100 m, turn left'))
      .toEqual({ action: 'In 100 m, turn left', street: '' });
  });
});

describe('MAPA-N7: histéresis en el avance de tramo en Transporte', () => {
  it('sin ancla, a 5 m del final avanza como antes', () => {
    expect(updateNavigation(STEPS, 0, NEAR_END_A, 222, 360).stepIndex).toBe(1);
  });

  it('con ancla lejos (el usuario caminó el tramo), avanza', () => {
    const p = updateNavigation(STEPS, 0, NEAR_END_A, 222, 360,
      { anchor: { lat: 20.6, lng: -103.4 } });
    expect(p.stepIndex).toBe(1);
  });

  it('con ancla cerca (parado, solo deriva del GPS), no avanza', () => {
    const p = updateNavigation(STEPS, 0, NEAR_END_A, 222, 360,
      { anchor: { lat: 20.6009, lng: -103.4 } });
    expect(p.stepIndex).toBe(0);
    // Y lo que queda sigue siendo del tramo actual, no del siguiente.
    expect(p.metersToTurn).toBeLessThanOrEqual(NAV_STEP_ADVANCE_METERS);
  });

  it('MapView pasa el ancla solo en Transporte y la mueve al avanzar', () => {
    expect(mapSrc).toContain('{ anchor: navStepAnchorRef.current }');
    expect(mapSrc).toContain('routeMode === "TRANSIT" ? { anchor: navStepAnchorRef.current } : undefined');
    expect(mapSrc).toContain('if (progress.stepIndex !== navStepIndexRef.current) navStepAnchorRef.current = next;');
    expect(mapSrc).toContain('navStepAnchorRef.current = origin;');
  });
});

describe('MAPA-M6: gasBrands sin falsos negativos ni positivos residuales', () => {
  it('las marcas que faltaban ahora pasan', () => {
    for (const name of [
      'Servifácil', 'Orsan', 'Neste', 'OKQ8', 'Preem', 'St1', 'Teboil',
      "Casey's", 'Maverik', 'RaceTrac', 'Kwik Trip', 'Murphy USA',
      'Cumberland Farms', 'Raízen', 'Vibra', 'Petromil', 'Prio',
      'Meroil', 'Beroil', 'Andamur', 'Sasol', 'Engen', 'Astron',
    ]) {
      expect(isKnownGasBrand(name)).toBe(true);
    }
  });

  it('las marcas largas de cadena genérica exigen contexto de gas', () => {
    expect(isKnownGasBrand('Costco Gasoline')).toBe(true);
    expect(isKnownGasBrand('Bharat Petroleum')).toBe(true);
    expect(isKnownGasBrand('Eroski Gasolinera')).toBe(true);
    expect(isKnownGasBrand('Costco')).toBe(true);
    expect(isKnownGasBrand('7-Eleven')).toBe(true);
    expect(isKnownGasBrand('Eroski Plaza')).toBe(false);
    expect(isKnownGasBrand('Costco Plaza')).toBe(false);
    expect(isKnownGasBrand('Canadian Tire Center')).toBe(false);
    expect(isKnownGasBrand("Sam's Club Food")).toBe(false);
  });

  it('las palabras genéricas ya no son contexto de gas', () => {
    expect(isKnownGasBrand('Jet Food')).toBe(false);
    expect(isKnownGasBrand('Total Plaza')).toBe(false);
    expect(isKnownGasBrand('Arco Express')).toBe(false);
    expect(isKnownGasBrand('Shell Select')).toBe(true);
    expect(isKnownGasBrand('76 Station')).toBe(true);
  });

  it('el apóstrofe se separa: el posesivo de una marca larga pasa y «Ale\'s» sigue fuera', () => {
    expect(isKnownGasBrand("Lukoil's")).toBe(true);
    expect(isKnownGasBrand("Buc-ee's")).toBe(true);
    expect(isKnownGasBrand("Sam's Club Gas")).toBe(true);
    expect(isKnownGasBrand("Ale's")).toBe(false);
    expect(isKnownGasBrand('Total Parts')).toBe(false);
    expect(isKnownGasBrand('Arco Iris')).toBe(false);
  });

  it('México sigue solo Pemex y la lista mundial intacta', () => {
    expect(isPemexGasBrand('Pemex')).toBe(true);
    expect(isPemexGasBrand('Shell')).toBe(false);
    expect(isKnownGasBrand('Shell')).toBe(true);
    expect(isKnownGasBrand('Repsol')).toBe(true);
    expect(gasSrc).toContain('GAS_BRANDS_NEEDING_CONTEXT');
  });
});

describe('MAPA-NN4: cg_coords con marca de tiempo y frescura', () => {
  const NOW = 1794000000000;
  it('fresca (menos de 10 min) vale', () => {
    expect(parseCachedCoords(JSON.stringify({ lat: 20.6, lng: -103.4, ts: NOW - 60 * 1000 }), NOW))
      .toEqual({ lat: 20.6, lng: -103.4 });
    expect(CG_COORDS_MAX_AGE_MS).toBe(10 * 60 * 1000);
  });

  it('vieja (más de 10 min) se ignora', () => {
    expect(parseCachedCoords(JSON.stringify({ lat: 20.6, lng: -103.4, ts: NOW - 11 * 60 * 1000 }), NOW)).toBeNull();
    expect(parseCachedCoords(JSON.stringify({ lat: 20.6, lng: -103.4, ts: NOW - 24 * 3600 * 1000 }), NOW)).toBeNull();
  });

  it('sin marca de tiempo (formato viejo) se ignora: no se sabe su edad', () => {
    expect(parseCachedCoords(JSON.stringify({ lat: 20.6, lng: -103.4 }), NOW)).toBeNull();
    expect(parseCachedCoords('basura', NOW)).toBeNull();
    expect(parseCachedCoords(null, NOW)).toBeNull();
  });

  it('serializar guarda la marca y el arranque la lee con frescura', () => {
    expect(parseCachedCoords(serializeCachedCoords({ lat: 20.6, lng: -103.4 }, NOW), NOW))
      .toEqual({ lat: 20.6, lng: -103.4 });
    // Tanda C: al arrancar se pinta la última conocida sin TTL
    // (parseLastKnownCoords); la frescura de 10 min de
    // parseCachedCoords sigue mandando para origen de ruta.
    expect(geoSrc).toContain('parseLastKnownCoords(localStorage.getItem("cg_coords"))');
    expect(geoSrc).toContain('serializeCachedCoords(next)');
    expect(geoSrc).toContain('serializeCachedCoords(coords)');
    expect(geoSrc).not.toContain('JSON.stringify(next)');
    expect(geoSrc).not.toContain('JSON.stringify(coords)');
  });
});

describe('MAPA-NN5: la voz española se calienta al iniciar la navegación', () => {
  it('primeNavVoices escucha voiceschanged y el speak usa la voz guardada aunque getVoices falle después', () => {
    const voices = [];
    const listeners = {};
    let lastUtterance = null;
    const speech = {
      getVoices: () => voices,
      addEventListener: (type, fn) => { listeners[type] = fn; },
      cancel: () => {},
      speak: (u) => { lastUtterance = u; },
    };
    const win = {
      speechSynthesis: speech,
      SpeechSynthesisUtterance: function (t) { this.text = t; },
    };
    // Al iniciar no hay voces todavía: el prime no bloquea nada.
    primeNavVoices(win);
    expect(typeof listeners.voiceschanged).toBe('function');
    // Llegan las voces y dispara voiceschanged: la española queda guardada.
    const spanish = { lang: 'es-MX', name: 'Español (México)' };
    voices.push({ lang: 'en-US', name: 'English' }, spanish);
    listeners.voiceschanged();
    // Después la lista ya no se puede leer (caso iOS al primer speak):
    // el speak siguiente usa la voz guardada, no falla.
    speech.getVoices = () => { throw new Error('sin lista'); };
    expect(speakManeuver('Gira a la derecha', win)).toBe(true);
    expect(lastUtterance).not.toBeNull();
    expect(lastUtterance.voice).toBe(spanish);
    expect(lastUtterance.lang).toBe('es-MX');
  });

  it('MapView calienta las voces al arrancar la navegación', () => {
    expect(mapSrc).toContain('primeNavVoices');
    expect(mapSrc).toContain('primeNavVoices();');
    expect(voiceSrc).toContain('voiceschanged');
    expect(voiceSrc).toContain('cachedSpanishVoice');
  });
});

describe('MAPA-M16: la firma de ruta incluye la duración', () => {
  it('un re-pedido con misma distancia/pasos pero distinto tiempo cambia la firma', () => {
    expect(mapSrc).toContain('`${routeInfo.mode}|${routeInfo.distanceMeters}|${routeInfo.durationSeconds ?? ""}|${(routeInfo.steps || []).map((s) => s.text).join("|")}`');
  });
});

describe('MAPA-N11: al disparar el recálculo no se resetea el paso', () => {
  it('el reseteo al disparar desapareció; solo quedan arranque y ruta nueva', () => {
    expect(mapSrc).toContain('MAPA-N11');
    expect(mapSrc.match(/navStepIndexRef\.current = 0;/g).length).toBe(2);
    expect(mapSrc).not.toContain('navStepIndexRef.current = 0;\n          setNavStepIndex(0);\n          setNavOrigin(next);');
  });
});

describe('MAPA-M11: cambiar de modo antes del primer fix usa la última posición conocida', () => {
  it('sin fix, el origen es userCoords o el origen actual', () => {
    expect(mapSrc).toContain('const origin = navPositionRef.current || (userCoordsFresh ? userCoords : null) || navOrigin;');
    expect(mapSrc).not.toContain('if (navActive && navPositionRef.current) setNavOrigin(navPositionRef.current);');
  });
});

describe('MAPA-M4: la medición se re-ejecuta cuando cambia la altura de la tarjeta', () => {
  it('navNextStep, navVoiceOn y transitSegmentIndex están en las dependencias', () => {
    expect(mapSrc).toContain('}, [mapPin, mapFullScreen, navActive, routeInfo, navNextStep, navVoiceOn, transitSegmentIndex]);');
    // navProgress a secas NO: cambia en cada fix y volvería la
    // medición por fix que quitó E11.
    expect(mapSrc).not.toContain('routeInfo, navProgress, navNextStep');
  });
});

describe('MAPA-N9: en Transporte sin servicio se dice así, no la línea recta', () => {
  it('GMap reporta no-transit solo con ZERO_RESULTS en TRANSIT tras los reintentos', () => {
    expect(gmapSrc).toContain('const noTransitService = routeMode === "TRANSIT" && status === "ZERO_RESULTS";');
    expect(gmapSrc).toContain('const failStatus = noTransitService ? "no-transit" : "error";');
    expect(gmapSrc).toContain("onRouteStatusRef.current?.(failStatus);");
  });

  it('la tarjeta muestra «Sin servicio de transporte a esta hora» y limpia la bandera de arranque', () => {
    expect(mapSrc).toContain('if (routeStatus === "no-transit") {');
    expect(mapSrc).toContain('return "Sin servicio de transporte a esta hora";');
    expect(mapSrc).toContain('routeStatus === "error" || routeStatus === "no-transit"');
    expect(mapSrc).toContain('} else if (routeStatus === "error" || routeStatus === "no-transit") {');
  });
});

describe('MAPA-N8: un pin nuevo en plena navegación no se muestra', () => {
  it('la sincronización retiene los pines nuevos y al salir solo vuelven los que siguen', () => {
    expect(gmapSrc).toContain('hiddenNavPinsRef.current.push(...heldBack)');
    expect(gmapSrc).toContain('const stillThere = hiddenNavPinsRef.current.filter((p) => pins.current.includes(p));');
    expect(gmapSrc).toContain('markers: navActiveRef.current ? pins.current.filter((p) => p === selectedPinRef.current) : pins.current,');
  });
});

describe('MAPA-NN3: el pulso de evento del día usa fecha local', () => {
  it('la fecha del pulso es local, igual que el filtro de pines', () => {
    expect(gmapSrc).toContain('const nowStr = getLocalIsoDate(); // YYYY-MM-DD');
    expect(gmapSrc).toContain('import { bizEmoji, getThumbUrl, getLocalIsoDate, isGpsNearActiveCity }');
  });
});

describe('MAPA-NM3: m.div.onclick = null no quitaba nada', () => {
  it('la línea muerta con comentario engañoso desapareció', () => {
    expect(gmapSrc).not.toContain('m.div.onclick = null;');
  });
});

describe('MAPA-M9: rama muerta en recenterOnUser', () => {
  it('no queda panTo fuera de navegación y la pulsación larga puede recentrar sin tocar el modo', () => {
    expect(gmapSrc).toContain('MAPA-M9');
    const fn = gmapSrc.slice(gmapSrc.indexOf('const recenterOnUser'), gmapSrc.indexOf('const toggleNorthUp'));
    expect(fn).not.toContain('map.current.panTo');
    expect(fn).not.toContain('} else {');
    expect(fn).toContain('keepNorthUp');
  });
});

describe('MAPA-M14: en mapa raster el norte-arriba no miente', () => {
  it('GMap pasa si el mapa puede girar y la brújula no marca N ni arma la pulsación larga en raster', () => {
    expect(gmapSrc).toContain('canRotate={mapReady && map.current ? isVectorMap(map.current) : true}');
    expect(compassSrc).toContain('const northUpActive = navMode && northUp && canRotate;');
    expect(compassSrc).toContain('!canRotateRef.current');
    expect(compassSrc).toContain("t('mapa_brujula_centrar', 'Centrar en mi ubicación')");
  });
});

describe('MAPA-N10: el tap lento en la brújula no cambia de modo sin querer', () => {
  it('el movimiento cancela la pulsación larga y al disparar también recentra', () => {
    expect(compassSrc).toContain('NAV_COMPASS_LONG_PRESS_MOVE_PX');
    expect(compassSrc).toContain('onPointerMove={handlePointerMove}');
    expect(compassSrc).toContain('onRecenter?.({ keepNorthUp: true })');
    expect(compassSrc).toContain('pressStartRef');
  });
});

describe('MAPA-M1 y M2: la tarjeta compacta tiene X y el evento sin póster muestra emoji', () => {
  it('la X de la compacta cierra el pin (y la navegación se para sola sin pin)', () => {
    expect(mapSrc).toContain('MAPA-M1');
    expect(mapSrc).toContain('{ ...glassCircleBtn, flexShrink: 0 }');
    // A la izquierda, primera de la cabecera: a la derecha el botón de
    // reducir el mapa (mismo rincón, zIndex mayor) la tapaba en
    // navegación y no se podía tocar (verificación en vivo, 7 dic 2026).
    const compact = mapSrc.slice(mapSrc.indexOf('{navCompact && mapPin && ('), mapSrc.indexOf('En navegación la tarjeta es compacta'));
    expect(compact.indexOf('aria-label={t("cerrar", "Cerrar")}')).toBeLessThan(compact.indexOf('Logotipo junto al nombre'));
  });

  it('el evento sin póster muestra la cajita con 🎉, no el hueco vacío', () => {
    expect(mapSrc).toContain('MAPA-M2');
    expect(mapSrc).not.toContain('if (mapPin._isEvent) return null;');
    expect(mapSrc).toContain('? "🎉"');
  });
});

describe('MAPA-M3 y M3B: área táctil de 44 px en los controles de la tarjeta', () => {
  it('píldoras, bocina, Activar GPS y chevron llevan glass-touch con posición relativa', () => {
    expect(mapSrc).toContain('key={m.id} className="press glass-touch"');
    expect(mapSrc).toContain('padding: "5px 8px", whiteSpace: "nowrap", flexShrink: 0, position: "relative"');
    expect(mapSrc).toContain('toggleNavVoice(); }} aria-label=');
    const speakerLine = mapSrc.split('\n').find((l) => l.includes('toggleNavVoice(); }} aria-label='));
    expect(speakerLine).toContain('press glass-touch');
    expect(speakerLine).toContain('position: "relative"');
    const gpsLine = mapSrc.split('\n').find((l) => l.includes('>Activar GPS</button>'));
    expect(gpsLine).toContain('press glass-touch');
    const chevronLine = mapSrc.split('\n').find((l) => l.includes('setNavTransitStepsOpen((v) => !v); }}'));
    expect(chevronLine).toContain('press glass-touch');
    // La fila deja hueco vertical para que el ::after quepa en el área desplazable.
    expect(mapSrc).toContain('padding: "8px 0", margin: "-8px 0"');
  });

  it('Ver detalles, Iniciar ruta y Finalizar llevan glass-touch', () => {
    expect(mapSrc).toContain('{t("ver_detalles", "Ver detalles")}</button>');
    const detailsLine = mapSrc.split('\n').find((l) => l.includes('{t("ver_detalles", "Ver detalles")}</button>'));
    expect(detailsLine).toContain('press glass-touch');
    expect(mapSrc.match(/className="press glass-touch" onClick=\{\(\) => startNavigation\(\)\}/g).length).toBe(2);
    expect(mapSrc).toContain('className="press glass-touch" onClick={stopNavigation}');
  });
});

describe('MAPA-M5: las X de las tarjetas tienen nombre accesible', () => {
  it('las 3 X de tarjeta más la compacta y la del aviso GPS anuncian «Cerrar»', () => {
    expect(mapSrc.match(/aria-label=\{t\("cerrar", "Cerrar"\)\}/g).length).toBe(5);
    // La chevron de Pasos del viaje ya tenía aria-expanded.
    expect(mapSrc).toContain('aria-expanded={navTransitStepsOpen}');
  });
});

describe('MAPA-NM2: la tarjeta de evento es accesible por teclado', () => {
  it('role button, tabIndex y Enter/Espacio abren el evento', () => {
    const card = mapSrc.slice(mapSrc.indexOf('mapPin._isEvent && !navCompact'), mapSrc.indexOf('Map Pin Card — Negocio'));
    expect(card).toContain('role="button"');
    expect(card).toContain('tabIndex={0}');
    expect(card).toContain('onKeyDown');
    expect(card).toContain('e.key === "Enter" || e.key === " "');
  });
});

describe('MAPA-M7: los servicios no se piden de otra ciudad que la activa', () => {
  it('a más de 100 km del centro de la ciudad activa no hay servicios', () => {
    expect(gmapSrc).toContain('SERVICES_FAR_FROM_CITY_METERS');
    expect(gmapSrc).toContain('> SERVICES_FAR_FROM_CITY_METERS');
    expect(gmapSrc).toContain('}, [ok, mapReady, cityKey, hasUserLocation, userLocation, servicesSeq, isMexico, cityCenter]);');
  });
});
