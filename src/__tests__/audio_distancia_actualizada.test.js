// Audio con la distancia mal (16 dic 2026, Jonathan, captura a pie
// hacia Wendy's: barra azul «Gira a la izquierda / Río Tamazula /
// 42 m» y la voz diciendo otra distancia).
//
// Causa, verificada en el código: el efecto de voz de MapView solo
// corría al cambiar de paso (los metros no estaban en las
// dependencias) y el rastreador deduplicaba por paso. En un paso
// largo la única locución decía la distancia del principio y nunca
// se actualizaba al acercarse: la barra bajaba a 42 m y lo oído era
// la distancia vieja.
//
// Arreglo: la voz anuncia al entrar al paso y re-anuncia con la
// distancia de ese momento al cruzar umbrales (2000/1000/500/200/
// 100/50 m), sin repetir por jitter del GPS ni por recálculo. De
// paso: la acción partida ya trae su preposición («Gira a la
// izquierda en» + «Río Tamazula») y el texto leído duplicaba el
// «en»; y desde 1 km la distancia se dice en kilómetros, como la
// barra, no «en 2700 metros».
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  maneuverSpeechText,
  spokenDistance,
  createManeuverSpeechTracker,
  NAV_SPEECH_THRESHOLDS_METERS,
} from '../lib/navVoice.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Un tick del efecto de voz tal como quedó en MapView: texto con la
// distancia viva y rastreador por paso + umbrales.
function voiceTick(tracker, stepIndex, action, street, meters) {
  const text = maneuverSpeechText({ action, street, metersToTurn: meters });
  return tracker.next(`${stepIndex}:${action} ${street}`, text, meters);
}

describe('distancia hablada: como la barra azul', () => {
  it('metros por debajo de 1 km, con singular', () => {
    expect(spokenDistance(42)).toBe('42 metros');
    expect(spokenDistance(1)).toBe('1 metro');
    expect(spokenDistance(0)).toBe('0 metros');
    expect(spokenDistance(null)).toBe('');
  });

  it('desde 1 km se dice en kilómetros con un decimal', () => {
    expect(spokenDistance(1000)).toBe('1 kilómetro');
    expect(spokenDistance(2700)).toBe('2,7 kilómetros');
    expect(spokenDistance(1499)).toBe('1,5 kilómetros');
  });

  it('no duplica la preposición que ya trae la acción partida', () => {
    expect(maneuverSpeechText({ action: 'Gira a la izquierda en', street: 'Río Tamazula', metersToTurn: 42 }))
      .toBe('Gira a la izquierda en Río Tamazula, en 42 metros');
    expect(maneuverSpeechText({ action: 'Gira a la izquierda hacia', street: 'Río Tamazula', metersToTurn: 42 }))
      .toBe('Gira a la izquierda hacia Río Tamazula, en 42 metros');
    // Sin preposición en la acción, se agrega «en» como antes.
    expect(maneuverSpeechText({ action: 'Gira a la derecha', street: 'Río Tizapan', metersToTurn: 96 }))
      .toBe('Gira a la derecha en Río Tizapan, en 96 metros');
  });
});

describe('voz con distancia viva: re-anuncia al acercarse', () => {
  it('el caso de la captura: paso largo a pie, la voz ya no se queda en la distancia inicial', () => {
    const t = createManeuverSpeechTracker();
    const heard = [];
    // Entra al paso a 180 m y camina hasta los 42 m de la captura.
    for (const m of [180, 150, 120, 101, 99, 80, 60, 51, 49, 42]) {
      const toRead = voiceTick(t, 0, 'Gira a la izquierda en', 'Río Tamazula', m);
      if (toRead) heard.push(toRead);
    }
    expect(heard).toEqual([
      'Gira a la izquierda en Río Tamazula, en 180 metros',
      'Gira a la izquierda en Río Tamazula, en 99 metros',
      'Gira a la izquierda en Río Tamazula, en 49 metros',
    ]);
  });

  it('sin cruzar umbral no repite en cada fix', () => {
    const t = createManeuverSpeechTracker();
    expect(voiceTick(t, 0, 'Gira a la derecha', 'Río Tizapan', 96)).toContain('96 metros');
    expect(voiceTick(t, 0, 'Gira a la derecha', 'Río Tizapan', 90)).toBe(null);
    expect(voiceTick(t, 0, 'Gira a la derecha', 'Río Tizapan', 70)).toBe(null);
  });

  it('jitter del GPS alrededor del umbral no repite el aviso', () => {
    const t = createManeuverSpeechTracker();
    voiceTick(t, 0, 'Gira a la izquierda en', 'Río Tamazula', 120);
    expect(voiceTick(t, 0, 'Gira a la izquierda en', 'Río Tamazula', 99)).toContain('99 metros');
    expect(voiceTick(t, 0, 'Gira a la izquierda en', 'Río Tamazula', 104)).toBe(null);
    expect(voiceTick(t, 0, 'Gira a la izquierda en', 'Río Tamazula', 97)).toBe(null);
  });

  it('entrar al paso pegado a un umbral no duplica el aviso a los pocos metros', () => {
    const t = createManeuverSpeechTracker();
    expect(voiceTick(t, 0, 'Gira a la izquierda en', 'Río Tamazula', 55)).toContain('55 metros');
    // Cruzar los 50 con solo 6 m de diferencia espera…
    expect(voiceTick(t, 0, 'Gira a la izquierda en', 'Río Tamazula', 49)).toBe(null);
    // …y avisa cuando la diferencia ya es real.
    expect(voiceTick(t, 0, 'Gira a la izquierda en', 'Río Tamazula', 39)).toContain('39 metros');
  });

  it('paso nuevo sí se anuncia, y reset olvida', () => {
    const t = createManeuverSpeechTracker();
    voiceTick(t, 0, 'Gira a la izquierda en', 'Río Tamazula', 42);
    expect(voiceTick(t, 1, 'Continúa recto en', 'Río Tamazula', 300)).toContain('300 metros');
    t.reset();
    expect(voiceTick(t, 1, 'Continúa recto en', 'Río Tamazula', 300)).toContain('300 metros');
  });

  it('paso muy largo: umbrales largos y kilómetros', () => {
    const t = createManeuverSpeechTracker();
    const heard = [];
    for (const m of [2700, 2100, 1990, 1200, 990, 600, 490]) {
      const toRead = voiceTick(t, 0, 'Continúa recto en', 'Av. Patria', m);
      if (toRead) heard.push(toRead);
    }
    expect(heard).toEqual([
      'Continúa recto en Av. Patria, en 2,7 kilómetros',
      'Continúa recto en Av. Patria, en 2 kilómetros',
      'Continúa recto en Av. Patria, en 990 metros',
      'Continúa recto en Av. Patria, en 490 metros',
    ]);
    expect(NAV_SPEECH_THRESHOLDS_METERS).toEqual([2000, 1000, 500, 200, 100, 50]);
  });
});

describe('MapView: el efecto de voz se entera de los metros', () => {
  const mapSrc = read('../views/MapView.jsx');

  it('usa el rastreador de maniobras y los metros van en las dependencias', () => {
    expect(mapSrc).toContain('createManeuverSpeechTracker');
    expect(mapSrc).toContain('navProgress?.metersToTurn]);');
    expect(mapSrc).toContain('speakManeuver(toSpeak)');
  });

  it('Transporte sigue con su rastreador por texto, sin cambios', () => {
    expect(mapSrc).toContain('transitSpeechTrackerRef.current = createSpokenTracker()');
    expect(mapSrc).toContain('transitSpeechTrackerRef.current.next(transitDisplay?.speech)');
  });
});
