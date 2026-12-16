// Voz en navegación (30 nov 2026, Jonathan): lee la maniobra en voz
// alta con la Web Speech API (misma idea que «Escuchar el artículo»,
// que está en cola). Solo con la app abierta: en segundo plano el GPS
// se duerme y la síntesis también se pausa sola, así que no hay nada
// que hacer para eso. Desde el 15 dic 2026 el mismo motor lee las
// frases útiles de Herramientas en su idioma (`speakText` con
// es-MX/en-US/fr-FR/ja-JP): voz del dispositivo, sin archivos de
// audio ni costos.
//
// En Android la Web Speech API NO existe: el WebView del sistema (el
// que usa la app de Capacitor) no implementa `window.speechSynthesis`,
// así que en Android no sonaba nada y ni siquiera salía el botón de
// voz (5 dic 2026, reporte de Jonathan: en iPhone sí se escucha, en
// Android no). En Android nativo se usa el motor de texto a voz del
// sistema vía el plugin `@capacitor-community/text-to-speech`
// (Capacitor 8): `speak({ text, lang: 'es-MX' })` con QUEUE_FLUSH en
// el lado nativo, así la locución anterior se corta al llegar la
// nueva, igual que el `cancel()` de la web. En iOS y en web sigue la
// Web Speech API como siempre, sin tocar ese camino.
//
// El plugin se importa de forma dinámica para no meterlo en el bundle
// web, y solo se usa cuando Capacitor dice que está registrado
// (`isPluginAvailable('TextToSpeech')`): en un binario viejo sin el
// plugin el botón sigue escondido, como hoy. Que el código esté no
// basta para que suene: hace falta `npx cap sync` + compilar el
// binario nuevo (42) en la Mac.
//
// Todo pasa por `win` (por defecto la ventana real) para poder
// probarlo con una síntesis falsa: en vitest no hay jsdom ni
// `window`, así que nunca se toca el global en tiempo de importación.
// El tercer parámetro `env` es solo para las pruebas: `{ nativeAndroid,
// tts }` simula la app nativa de Android con un plugin falso.

import { Capacitor } from '@capacitor/core';

// Español de México: la voz que el dispositivo tenga en español.
export const NAV_VOICE_LANG = "es-MX";

function speechOf(win) {
  const w = win ?? (typeof window !== "undefined" ? window : null);
  return w?.speechSynthesis ?? null;
}

// ¿La app nativa de Android con el plugin de texto a voz registrado?
// En un binario viejo (sin el plugin) es false y la voz queda como
// hoy: escondida. En pruebas `env.nativeAndroid` lo simula.
function nativeTtsAvailable(env) {
  if (env && typeof env.nativeAndroid === "boolean") return env.nativeAndroid;
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === "android" &&
      Capacitor.isPluginAvailable("TextToSpeech")
    );
  } catch {
    return false;
  }
}

// Cargador del plugin nativo: importación dinámica (no entra en el
// bundle web). En pruebas `env.tts` lo sustituye por un plugin falso.
async function loadNativeTts(env) {
  if (env?.tts) return { TextToSpeech: env.tts };
  return import("@capacitor-community/text-to-speech");
}

// Lee con el motor nativo de Android en el idioma pedido. Nunca
// lanza: si el plugin no está (binario viejo) o el teléfono no tiene
// motor TTS, silencio, como hoy; las frases útiles se enteran por
// `onError` para avisar con honestidad. La locución anterior se corta
// antes (el nativo además usa QUEUE_FLUSH, así que nunca se enciman
// dos locuciones). `onEnd` avisa cuando termina de sonar.
async function speakNative(text, lang, env, { onEnd, onError } = {}) {
  try {
    const { TextToSpeech } = await loadNativeTts(env);
    try {
      await TextToSpeech.stop();
    } catch {
      // Sin locución previa no hay nada que parar.
    }
    // Sin voz elegida a mano: el `lang` hace que el sistema use su voz
    // en ese idioma; si esa variante no está instalada, Android cae a
    // la voz del idioma que tenga. Nunca se inventa una voz.
    await TextToSpeech.speak({ text, lang });
    onEnd?.();
  } catch (err) {
    // Sin plugin, sin motor o sin voz de ese idioma.
    onError?.(err);
  }
}

// Para el motor nativo de Android. Nunca lanza.
async function stopNative(env) {
  try {
    const { TextToSpeech } = await loadNativeTts(env);
    await TextToSpeech.stop();
  } catch {
    // Sin plugin no hay nada que parar.
  }
}

export function speechSupported(win, env) {
  if (nativeTtsAvailable(env)) return true;
  const speech = speechOf(win);
  return !!speech && typeof speech.speak === "function" && typeof speech.cancel === "function";
}

// Voz española guardada (MAPA-NN5, tanda 2): en iOS/Android la
// lista de voces carga DESPUÉS del primer speak — `getVoices()` en
// el momento del speak devuelve vacío y la primera indicación sale
// con la voz del sistema en otro idioma. `primeNavVoices` se llama
// al iniciar la navegación (gesto del usuario) y escucha
// `voiceschanged` una vez; los speak siguientes usan la voz
// guardada sin esperar a la lista.
let cachedSpanishVoice = null;
let voicesPrimed = false;

function pickSpanishVoice(speech) {
  try {
    const voices = typeof speech.getVoices === "function" ? speech.getVoices() : [];
    cachedSpanishVoice = (voices || []).find((v) => String(v?.lang || "").toLowerCase().startsWith("es")) || null;
  } catch {
    // Sin lista de voces no se bloquea la lectura.
  }
  return cachedSpanishVoice;
}

export function primeNavVoices(win) {
  const speech = speechOf(win);
  if (!speech) return;
  pickSpanishVoice(speech);
  if (voicesPrimed) return;
  voicesPrimed = true;
  try {
    if (typeof speech.addEventListener === "function") {
      speech.addEventListener("voiceschanged", () => pickSpanishVoice(speech), { once: true });
    } else if (typeof speech.onvoiceschanged !== "undefined" || "onvoiceschanged" in speech) {
      speech.onvoiceschanged = () => pickSpanishVoice(speech);
    }
  } catch {
    // Sin escucha no se bloquea la lectura.
  }
}

// Calienta la lista de voces para las frases útiles (15 dic 2026,
// Jonathan: botón de audio en cada frase): en iOS/Android la lista
// carga tarde, así que se pide al abrir la herramienta y el primer
// toque ya puede elegir la voz del idioma. Sin síntesis web (Android
// nativo usa el plugin) no hay nada que calentar.
let speechVoicesPrimed = false;

export function primeSpeechVoices(win) {
  const speech = speechOf(win);
  if (!speech) return;
  try {
    if (typeof speech.getVoices === "function") speech.getVoices();
  } catch {
    // Sin lista de voces no se bloquea la lectura.
  }
  if (speechVoicesPrimed) return;
  speechVoicesPrimed = true;
  try {
    if (typeof speech.addEventListener === "function") {
      speech.addEventListener("voiceschanged", () => {
        try { speech.getVoices?.(); } catch { /* nada que calentar */ }
      }, { once: true });
    }
  } catch {
    // Sin escucha no se bloquea la lectura.
  }
}

// ¿Sabemos que el dispositivo NO tiene voz de ese idioma? Solo en web
// y solo cuando la lista de voces ya cargó y ninguna coincide: con la
// lista aún vacía no se sabe nada y no se avisa en falso. En Android
// nativo no se puede saber sin preguntar al plugin, así que es false
// (si falla al sonar, `onError` avisa).
export function voiceMissingForLang(langTag, win, env) {
  if (nativeTtsAvailable(env)) return false;
  const speech = speechOf(win);
  if (!speech || typeof speech.getVoices !== "function") return false;
  try {
    const voices = speech.getVoices() || [];
    if (!voices.length) return false;
    const prefix = String(langTag || "").toLowerCase().split("-")[0];
    return !voices.some((v) => String(v?.lang || "").toLowerCase().startsWith(prefix));
  } catch {
    return false;
  }
}

// Distancia hablada como la de la barra azul: metros por debajo de
// 1 km y kilómetros con un decimal desde ahí (16 dic 2026, Jonathan:
// «en el audio me dice la distancia mal» — la barra decía 42 m y la
// voz la distancia de cuando empezó el paso, porque solo hablaba al
// cambiar de paso y nunca actualizaba al acercarse).
export function spokenDistance(metersToTurn) {
  if (!Number.isFinite(metersToTurn)) return "";
  const meters = Math.max(0, Math.round(metersToTurn));
  if (meters < 1000) return `${meters} ${meters === 1 ? "metro" : "metros"}`;
  const km = Math.round(meters / 100) / 10;
  const label = km.toFixed(1).replace(".", ",").replace(/,0$/, "");
  return `${label} ${km === 1 ? "kilómetro" : "kilómetros"}`;
}

// Texto que se lee para una maniobra: la instrucción real del paso
// (acción + calle, ya partidas) y la distancia que falta para girar.
// Nunca se inventa nada: si no hay calle o no hay distancia, esa
// parte se omite. Sin acción no hay nada que leer. La acción partida
// por `splitStepInstruction` ya puede traer su preposición al final
// («Gira a la izquierda en» + «Río Tamazula»): se respeta esa y no se
// agrega otro «en», que la voz leía «en en Río Tamazula».
export function maneuverSpeechText({ action = "", street = "", metersToTurn = null } = {}) {
  const a = String(action || "").trim();
  if (!a) return "";
  const s = String(street || "").trim();
  const hasPrep = / (en|por|hacia|onto|on|toward|towards|to|at|sur|vers|auf|in|em|para)$/i.test(a);
  const where = s ? `${hasPrep ? " " : " en "}${s}` : "";
  const dist = spokenDistance(metersToTurn);
  const when = dist ? `, en ${dist}` : "";
  return `${a}${where}${when}`;
}

// Umbrales de aviso al acercarse a la maniobra (16 dic 2026): la voz
// anuncia al entrar al paso y vuelve a anunciar con la distancia YA
// actualizada al cruzar cada umbral, como Google Maps. Sin esto, en
// un paso largo a pie la única locución decía la distancia del
// principio y la barra ya iba en 42 m: la distancia oída no era la
// de ese momento.
export const NAV_SPEECH_THRESHOLDS_METERS = [2000, 1000, 500, 200, 100, 50];
// No repetir un aviso si la distancia apenas cambió desde el último
// (entrar al paso a 55 m y cruzar los 50 a los pocos pasos): el aviso
// espera a que la diferencia sea real.
export const NAV_SPEECH_MIN_DIFF_METERS = 15;

// Rastreador de maniobras habladas con distancia viva: anuncia la
// maniobra nueva y re-anuncia la misma solo al cruzar un umbral hacia
// abajo con diferencia real. El jitter del GPS alrededor de un
// umbral (49 → 52 → 48) no repite, porque se compara contra la
// distancia del último aviso, no contra el fix anterior; un
// recálculo que devuelve la misma maniobra tampoco la relee si la
// distancia no cruzó umbral nuevo. `next(clave, texto, metros)`
// devuelve el texto a leer o null. La clave es la identidad del paso
// (`índice:texto`), como antes.
export function createManeuverSpeechTracker() {
  let lastKey = null;
  let lastAnnouncedMeters = null;
  return {
    next(key, text, metersToTurn) {
      const k = String(key ?? "").trim();
      const clean = String(text ?? "").trim();
      if (!k || !clean) return null;
      const meters = Number.isFinite(metersToTurn) ? Math.max(0, metersToTurn) : null;
      if (k !== lastKey) {
        lastKey = k;
        lastAnnouncedMeters = meters;
        return clean;
      }
      if (meters == null || lastAnnouncedMeters == null) return null;
      const crossed = NAV_SPEECH_THRESHOLDS_METERS.some(
        (t) => lastAnnouncedMeters > t && meters <= t,
      );
      if (!crossed) return null;
      if (lastAnnouncedMeters - meters < NAV_SPEECH_MIN_DIFF_METERS) return null;
      lastAnnouncedMeters = meters;
      return clean;
    },
    reset() {
      lastKey = null;
      lastAnnouncedMeters = null;
    },
  };
}

// Rastreador de lo ya leído en navegación (5 dic 2026, Jonathan: la
// voz en Transporte se cortaba a media frase): la voz solo lee un
// texto nuevo. Un recálculo pasa el tramo por null y vuelve al mismo
// —o el índice vuelve a 0— y sin esto el efecto de voz volvía a
// correr, su limpieza cancelaba la locución en curso y se releía
// desde el principio; si el GPS deriva parado, el recálculo se repite
// y la voz reinicia una y otra vez. `next(clave, texto)` devuelve el
// texto a leer, o null si no hay nada nuevo: texto vacío, o la misma
// clave de antes. Que llegue null (recálculo) no borra lo último: al
// volver el mismo tramo, la clave coincide y no se relee. En
// Transporte la clave es el propio texto (`transitDisplay.speech`);
// en Auto es la identidad del paso (`índice:texto`), porque el texto
// leído lleva los metros y cambia en cada fix sin cambiar de paso.
export function createSpokenTracker() {
  let lastKey = null;
  return {
    next(key, text) {
      const k = String(key ?? "").trim();
      const clean = String(text ?? k).trim();
      if (!k || !clean || k === lastKey) return null;
      lastKey = k;
      return clean;
    },
    reset() {
      lastKey = null;
    },
  };
}

// Lee un texto en el idioma pedido (etiqueta BCP 47: es-MX, en-US,
// fr-FR, ja-JP) cancelando antes la locución anterior: nunca se
// enciman dos. Devuelve false si no hay síntesis o el texto está
// vacío. En Android nativo devuelve true y la lectura arranca en
// segundo plano vía el plugin (si el binario no trae el plugin, el
// botón ya estaba escondido/deshabilitado por `speechSupported`, así
// que no se llega aquí). `onEnd` avisa al terminar de sonar (estado
// visual del botón) y `onError` si el sistema no pudo leerlo; cortar
// una locución para leer otra no cuenta como error.
export function speakText(text, langTag, win, env, { onEnd, onError } = {}) {
  const clean = String(text || "").trim();
  if (!clean) return false;
  const lang = String(langTag || NAV_VOICE_LANG);
  if (nativeTtsAvailable(env)) {
    void speakNative(clean, lang, env, { onEnd, onError });
    return true;
  }
  const speech = speechOf(win);
  if (!speech) return false;
  try {
    speech.cancel();
    const w = win ?? (typeof window !== "undefined" ? window : null);
    const Utterance = w?.SpeechSynthesisUtterance
      || function (t) { this.text = t; };
    const utterance = new Utterance(clean);
    utterance.lang = lang;
    // Si el dispositivo trae una voz de ese idioma, se usa esa; si no,
    // el `lang` ya orienta al sistema a elegir una de ese idioma. Para
    // español manda la voz guardada por primeNavVoices (MAPA-NN5): la
    // lista ya estaba cargada cuando se guardó, así la primera
    // indicación no sale con la voz del sistema en otro idioma.
    try {
      const prefix = lang.toLowerCase().split("-")[0];
      const voice = (prefix === "es" && cachedSpanishVoice)
        || (() => {
          const voices = typeof speech.getVoices === "function" ? speech.getVoices() : [];
          return (voices || []).find((v) => String(v?.lang || "").toLowerCase().startsWith(prefix));
        })();
      if (voice) utterance.voice = voice;
    } catch {
      // Sin lista de voces no se bloquea la lectura.
    }
    utterance.onend = () => onEnd?.();
    utterance.onerror = (event) => {
      // Cortar para leer otra cosa no es un fallo del dispositivo.
      if (event?.error === "canceled" || event?.error === "interrupted") return;
      onError?.(event);
    };
    speech.speak(utterance);
    return true;
  } catch (err) {
    onError?.(err);
    return false;
  }
}

// Lee una maniobra en español de México, como siempre.
export function speakManeuver(text, win, env) {
  return speakText(text, NAV_VOICE_LANG, win, env);
}

// Calla la voz: al pulsar Finalizar, al salir de navegación, al
// silenciar con el botón o al cerrar las frases útiles. No falla si
// no hay síntesis.
export function stopSpeech(win, env) {
  if (nativeTtsAvailable(env)) void stopNative(env);
  const speech = speechOf(win);
  if (!speech) return;
  try {
    speech.cancel();
  } catch {
    // Sin síntesis no hay nada que callar.
  }
}

export function stopNavVoice(win, env) {
  stopSpeech(win, env);
}
