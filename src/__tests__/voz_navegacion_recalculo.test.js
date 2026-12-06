// Voz en navegación: no se corta al recalcular (5 dic 2026, Jonathan:
// en Transporte la voz empezaba «Camina…» y se cortaba a media frase).
//
// Lo que pasaba, verificado en el código: el efecto de voz de transporte
// (`MapView.jsx`, dependencias `[navActive, navVoiceOn, routeMode,
// transitSegmentIndex]`) tenía limpieza `return () => stopNavVoice()`.
// Al recalcular, el índice pasa por null (routeInfo se vacía) y vuelve
// a 0 —o el avance por GPS lo mueve de tramo y el recálculo lo devuelve
// a 0— y cada cambio de dependencia corría la limpieza, cancelaba la
// locución en curso, y el efecto releía el tramo desde el principio;
// si el GPS deriva parado, el recálculo se repite y la voz reinicia una
// y otra vez. El banner ya tenía guarda para el recálculo
// (`lastTransitSegmentRef`), la voz no. El arreglo: los efectos de voz
// ya no tienen limpieza que cancele —solo hablan cuando el tramo/paso
// cambia de verdad, deduplicando por texto (Transporte) o por paso
// (Auto)— y la voz se calla solo al pulsar Finalizar, al silenciar con
// el botón y al salir de navegación o desmontar la vista.
//
// También cubre el arreglo 2 del mismo día: pasos del viaje y cambio de
// alternativa navegando en Transporte (revierte la decisión de la #609).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  speakManeuver,
  stopNavVoice,
  maneuverSpeechText,
  createSpokenTracker,
} from '../lib/navVoice.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Síntesis falsa que cuenta cancelaciones sin vaciar lo leído: lo que
// importa es cuántas veces se canceló y qué textos se leyeron.
function fakeWin() {
  const spoken = [];
  const cancels = [];
  return {
    win: {
      speechSynthesis: {
        speak: (u) => spoken.push(u.text),
        cancel: () => cancels.push(1),
        getVoices: () => [{ lang: 'es-MX', name: 'Español' }],
      },
      SpeechSynthesisUtterance: function (t) { this.text = t; },
    },
    spoken,
    cancels,
  };
}

// Un tick del efecto de voz de transporte, tal como quedó: sin limpieza
// que cancele; solo lee si el rastreador dice que el texto es nuevo.
function transitVoiceTick(tracker, speech, win) {
  const toRead = tracker.next(speech);
  if (toRead) speakManeuver(toRead, win);
}

// Un tick del efecto de voz de Auto, tal como quedó: durante el
// recálculo navNextStep es null y el efecto no hace nada (ni cancela
// ni olvida); la clave es el paso, no el texto leído (que lleva los
// metros y cambia en cada fix sin cambiar de paso).
function autoVoiceTick(tracker, stepIndex, nextStepText, metersToTurn, win) {
  if (nextStepText == null) return;
  const text = maneuverSpeechText({ action: 'Gira a la derecha', street: nextStepText, metersToTurn });
  const toRead = tracker.next(`${stepIndex}:${nextStepText}`, text);
  if (toRead) speakManeuver(toRead, win);
}

describe('createSpokenTracker: solo lee lo nuevo', () => {
  it('vacío o repetido no se lee; null no borra lo último', () => {
    const t = createSpokenTracker();
    expect(t.next('')).toBe(null);
    expect(t.next(null)).toBe(null);
    expect(t.next('Camina hasta Del Ladrillero')).toBe('Camina hasta Del Ladrillero');
    expect(t.next('Camina hasta Del Ladrillero')).toBe(null);
    // Un recálculo (null) en medio no olvida: al volver el mismo
    // texto no se relee.
    expect(t.next(null)).toBe(null);
    expect(t.next('Camina hasta Del Ladrillero')).toBe(null);
    expect(t.next('Sube al C41-V1 dirección Chulavista')).toBe('Sube al C41-V1 dirección Chulavista');
  });

  it('reset olvida: la próxima navegación vuelve a leer', () => {
    const t = createSpokenTracker();
    t.next('Camina hasta Del Ladrillero');
    t.reset();
    expect(t.next('Camina hasta Del Ladrillero')).toBe('Camina hasta Del Ladrillero');
  });

  it('en Auto la clave es el paso: los metros no disparan relectura', () => {
    const t = createSpokenTracker();
    expect(t.next('0:Río Tizapan', 'Gira a la derecha en Río Tizapan, en 96 metros')).toBe('Gira a la derecha en Río Tizapan, en 96 metros');
    // Mismo paso, menos metros: no se relee.
    expect(t.next('0:Río Tizapan', 'Gira a la derecha en Río Tizapan, en 90 metros')).toBe(null);
    // Paso siguiente, mismo texto de calle: sí se lee.
    expect(t.next('1:Río Tizapan', 'Gira a la derecha en Río Tizapan, en 40 metros')).toBe('Gira a la derecha en Río Tizapan, en 40 metros');
  });
});

describe('voz en Transporte: el recálculo no corta ni relee', () => {
  const SEG0 = 'Camina hasta Del Ladrillero';
  const SEG1 = 'Sube al C41-V1 dirección Chulavista';

  it('índice 0 → null → 0: ningún cancel en el recálculo y el texto se lee una sola vez', () => {
    const f = fakeWin();
    const tracker = createSpokenTracker();
    transitVoiceTick(tracker, SEG0, f.win);
    // speakManeuver cancela una vez antes de leer (corta la locución
    // anterior, si la hay): esa es la base; el recálculo no debe
    // sumar ninguna.
    const baseCancels = f.cancels.length;
    transitVoiceTick(tracker, null, f.win); // recálculo: routeInfo null
    transitVoiceTick(tracker, SEG0, f.win); // vuelve el mismo tramo
    transitVoiceTick(tracker, null, f.win); // otro recálculo (GPS deriva)
    transitVoiceTick(tracker, SEG0, f.win);
    expect(f.spoken).toEqual([SEG0]);
    expect(f.cancels.length).toBe(baseCancels);
  });

  it('al cambiar de tramo sí se lee el nuevo (y solo se cancela al cambiar)', () => {
    const f = fakeWin();
    const tracker = createSpokenTracker();
    transitVoiceTick(tracker, SEG0, f.win);
    const baseCancels = f.cancels.length;
    transitVoiceTick(tracker, SEG1, f.win);
    expect(f.spoken).toEqual([SEG0, SEG1]);
    // Un solo cancel más: el de speakManeuver al leer el tramo nuevo,
    // no de ninguna limpieza del efecto.
    expect(f.cancels.length).toBe(baseCancels + 1);
    // Y el mismo tramo repetido después no se relee.
    transitVoiceTick(tracker, SEG1, f.win);
    expect(f.spoken).toEqual([SEG0, SEG1]);
    expect(f.cancels.length).toBe(baseCancels + 1);
  });
});

describe('voz en Auto: el mismo agujero, la misma cura', () => {
  it('paso null en el recálculo no cancela ni relee; el paso nuevo sí se lee', () => {
    const f = fakeWin();
    const tracker = createSpokenTracker();
    autoVoiceTick(tracker, 0, 'Río Tizapan', 96, f.win);
    const baseCancels = f.cancels.length; // el cancel de speakManeuver al leer
    autoVoiceTick(tracker, 0, null, null, f.win); // recálculo
    autoVoiceTick(tracker, 0, 'Río Tizapan', 90, f.win); // mismo paso, menos metros
    expect(f.spoken).toHaveLength(1);
    expect(f.spoken[0]).toBe('Gira a la derecha en Río Tizapan, en 96 metros');
    expect(f.cancels.length).toBe(baseCancels);
    autoVoiceTick(tracker, 1, 'C. Lomita', 40, f.win); // avanza de paso
    expect(f.spoken).toHaveLength(2);
    expect(f.spoken[1]).toBe('Gira a la derecha en C. Lomita, en 40 metros');
    expect(f.cancels.length).toBe(baseCancels + 1);
  });
});

describe('MapView: los efectos de voz ya no cancelan al recalcular', () => {
  const mapSrc = read('../views/MapView.jsx');

  it('ningún efecto de voz tiene limpieza que cancele', () => {
    expect(mapSrc).not.toContain('return () => stopNavVoice()');
    expect(mapSrc).toContain('createSpokenTracker');
    expect(mapSrc).toContain('transitSpeechTrackerRef.current.next(transitDisplay?.speech)');
    expect(mapSrc).toContain('autoSpeechTrackerRef.current.next(');
  });

  it('la voz sigue callándose al salir, silenciar y desmontar', () => {
    // Finalizar / salir de navegación: stopNavigation la calla.
    const stopAt = mapSrc.indexOf('const stopNavigation =');
    const stopBlock = mapSrc.slice(stopAt, mapSrc.indexOf('const stopNavigationRef', stopAt));
    expect(stopBlock).toContain('stopNavVoice()');
    // Silenciar con el botón: toggleNavVoice la calla.
    const toggleAt = mapSrc.indexOf('const toggleNavVoice =');
    const toggleBlock = mapSrc.slice(toggleAt, mapSrc.indexOf('};', toggleAt));
    expect(toggleBlock).toContain('stopNavVoice()');
    // Desmontar la vista: efecto propio que la calla.
    expect(mapSrc).toContain('useEffect(() => () => stopNavVoice(), [])');
    // Y los efectos de voz resetean lo leído al salir o silenciar.
    expect(mapSrc).toContain('transitSpeechTrackerRef.current.reset()');
    expect(mapSrc).toContain('autoSpeechTrackerRef.current.reset()');
  });

  it('el efecto de transporte se entera si el recálculo cambia el texto del tramo', () => {
    const effAt = mapSrc.indexOf('Voz en transporte (propuesta 1)');
    const effBlock = mapSrc.slice(effAt, mapSrc.indexOf('Tick de la llegada', effAt));
    expect(effBlock).toContain('transitDisplay?.speech');
  });
});

describe('MapView: pasos del viaje y cambio de alternativa navegando', () => {
  const mapSrc = read('../views/MapView.jsx');

  it('la barra azul trae chevron para ver los pasos sin salir de navegación', () => {
    expect(mapSrc).toContain('Ver pasos del viaje');
    expect(mapSrc).toContain('Cerrar pasos del viaje');
    expect(mapSrc).toContain('navTransitStepsOpen');
    expect(mapSrc).toContain('Pasos del viaje');
    expect(mapSrc).toContain('navTransitStepsPanel');
    expect(mapSrc).toContain('navTransitStepsPanelInset');
  });

  it('el panel navegando muestra los mismos pasos y «Otras opciones» que la vista previa', () => {
    expect(mapSrc).toContain('transitStepsContent(selectRouteAlternativeNav)');
    expect(mapSrc).toContain('transitStepsContent(selectRouteAlternative)');
  });

  it('elegir navegando recalcula desde la posición actual y cierra el panel', () => {
    const fnAt = mapSrc.indexOf('const selectRouteAlternativeNav =');
    const fnBlock = mapSrc.slice(fnAt, mapSrc.indexOf('};', fnAt));
    expect(fnBlock).toContain('setNavOrigin(navPositionRef.current)');
    expect(fnBlock).toContain('setNavRecalcSeq((s) => s + 1)');
    expect(fnBlock).toContain('setNavTransitStepsOpen(false)');
  });

  it('la alternativa elegida se conserva al llegar la ruta nueva navegando', () => {
    expect(mapSrc).toContain('navAltKeepRef');
    expect(mapSrc).toContain('withRouteAlternative');
    const hAt = mapSrc.indexOf('const handleRouteInfo =');
    const hBlock = mapSrc.slice(hAt, mapSrc.indexOf('}, []);', hAt));
    expect(hBlock).toContain('navAltKeepRef.current');
    expect(hBlock).toContain('withRouteAlternative(info, keep)');
    // Fuera de navegación sigue reseteando a la 0, como antes.
    expect(hBlock).toContain('setRouteAltIndex(0)');
  });

  it('la vista previa sigue escondiendo su itinerario navegando; el panel es otro', () => {
    expect(mapSrc).toContain('routeMode === "TRANSIT" && routeInfo?.steps?.length && !navActive');
  });

  it('el contenido de pasos no revienta con routeInfo en null (regresión del crash al abrir el mapa)', () => {
    // El panel navegando se construía en cada render, también antes
    // de que llegara la ruta: `routeInfo.steps` y
    // `routeInfo.alternatives` de null tumbaban MapView entero.
    expect(mapSrc).toContain('(routeInfo?.steps || [])');
    expect(mapSrc).toContain('routeInfo?.alternatives?.length');
    // Y el interior del panel es perezoso: solo se construye al pintarse.
    expect(mapSrc).toContain('navTransitStepsPanelInner()');
  });
});
