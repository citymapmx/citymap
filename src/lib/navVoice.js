// Voz en navegación (30 nov 2026, Jonathan): lee la maniobra en voz
// alta con la Web Speech API (misma idea que «Escuchar el artículo»,
// que está en cola). Solo con la app abierta: en segundo plano el GPS
// se duerme y la síntesis también se pausa sola, así que no hay nada
// que hacer para eso.
//
// Todo pasa por `win` (por defecto la ventana real) para poder
// probarlo con una síntesis falsa: en vitest no hay jsdom ni
// `window`, así que nunca se toca el global en tiempo de importación.

// Español de México: la voz que el dispositivo tenga en español.
export const NAV_VOICE_LANG = "es-MX";

function speechOf(win) {
  const w = win ?? (typeof window !== "undefined" ? window : null);
  return w?.speechSynthesis ?? null;
}

export function speechSupported(win) {
  const speech = speechOf(win);
  return !!speech && typeof speech.speak === "function" && typeof speech.cancel === "function";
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

// Lee un texto cancelando antes la locución anterior: al cambiar de
// paso no se enciman dos maniobras. Devuelve false si no hay síntesis
// o el texto está vacío (el botón de voz no se muestra en ese caso).
export function speakManeuver(text, win) {
  const clean = String(text || "").trim();
  const speech = speechOf(win);
  if (!clean || !speech) return false;
  try {
    speech.cancel();
    const w = win ?? (typeof window !== "undefined" ? window : null);
    const Utterance = w?.SpeechSynthesisUtterance
      || function (t) { this.text = t; };
    const utterance = new Utterance(clean);
    utterance.lang = NAV_VOICE_LANG;
    // Si el dispositivo trae una voz en español, se usa esa; si no,
    // el idioma ya orienta al sistema a elegir una en español.
    try {
      const voices = typeof speech.getVoices === "function" ? speech.getVoices() : [];
      const spanish = (voices || []).find((v) => String(v?.lang || "").toLowerCase().startsWith("es"));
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
export function stopNavVoice(win) {
  const speech = speechOf(win);
  if (!speech) return;
  try {
    speech.cancel();
  } catch {
    // Sin síntesis no hay nada que callar.
  }
}
