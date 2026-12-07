// Voz en navegación (30 nov 2026, Jonathan): lee la maniobra en voz
// alta con la Web Speech API (misma idea que «Escuchar el artículo»,
// que está en cola). Solo con la app abierta: en segundo plano el GPS
// se duerme y la síntesis también se pausa sola, así que no hay nada
// que hacer para eso.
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

// Lee con el motor nativo de Android. Nunca lanza: si el plugin no
// está (binario viejo) o el teléfono no tiene motor TTS, silencio,
// como hoy. La locución anterior se corta antes (el nativo además
// usa QUEUE_FLUSH, así que nunca se enciman dos maniobras).
async function speakNative(text, env) {
  try {
    const { TextToSpeech } = await loadNativeTts(env);
    try {
      await TextToSpeech.stop();
    } catch {
      // Sin locución previa no hay nada que parar.
    }
    // Sin voz elegida a mano: `lang: 'es-MX'` hace que el sistema use
    // su voz en español; si no hay es-MX instalado, Android cae a la
    // voz en español que tenga. Nunca se inventa una voz.
    await TextToSpeech.speak({ text, lang: NAV_VOICE_LANG });
  } catch {
    // Sin plugin o sin motor: silencio.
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

// Texto que se lee para una maniobra: la instrucción real del paso
// (acción + calle, ya partidas) y los metros que faltan para girar.
// Nunca se inventa nada: si no hay calle o no hay distancia, esa
// parte se omite. Sin acción no hay nada que leer.
export function maneuverSpeechText({ action = "", street = "", metersToTurn = null } = {}) {
  const a = String(action || "").trim();
  if (!a) return "";
  const s = String(street || "").trim();
  const meters = Number.isFinite(metersToTurn) ? Math.max(0, Math.round(metersToTurn)) : null;
  const where = s ? ` en ${s}` : "";
  const when = meters != null ? `, en ${meters} ${meters === 1 ? "metro" : "metros"}` : "";
  return `${a}${where}${when}`;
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

// Lee un texto cancelando antes la locución anterior: al cambiar de
// paso no se enciman dos maniobras. Devuelve false si no hay síntesis
// o el texto está vacío (el botón de voz no se muestra en ese caso).
// En Android nativo devuelve true y la lectura arranca en segundo
// plano vía el plugin (si el binario no trae el plugin, el botón ya
// estaba escondido por `speechSupported`, así que no se llega aquí).
export function speakManeuver(text, win, env) {
  const clean = String(text || "").trim();
  if (!clean) return false;
  if (nativeTtsAvailable(env)) {
    void speakNative(clean, env);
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
    utterance.lang = NAV_VOICE_LANG;
    // Si el dispositivo trae una voz en español, se usa esa; si no,
    // el idioma ya orienta al sistema a elegir una en español. La voz
    // guardada por primeNavVoices (MAPA-NN5) manda: la lista de voces
    // ya estaba cargada cuando se guardó, así la primera indicación
    // no sale con la voz del sistema en otro idioma.
    try {
      const spanish = cachedSpanishVoice
        || (() => {
          const voices = typeof speech.getVoices === "function" ? speech.getVoices() : [];
          return (voices || []).find((v) => String(v?.lang || "").toLowerCase().startsWith("es"));
        })();
      if (spanish) utterance.voice = spanish;
    } catch {
      // Sin lista de voces no se bloquea la lectura.
    }
    speech.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

// Calla la voz: al pulsar Finalizar, al salir de navegación o al
// silenciar con el botón. No falla si no hay síntesis.
export function stopNavVoice(win, env) {
  if (nativeTtsAvailable(env)) void stopNative(env);
  const speech = speechOf(win);
  if (!speech) return;
  try {
    speech.cancel();
  } catch {
    // Sin síntesis no hay nada que callar.
  }
}
