import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  NAV_VOICE_LANG,
  speechSupported,
  speakManeuver,
  stopNavVoice,
} from '../lib/navVoice.js';

const navVoiceSrc = readFileSync(new URL('../lib/navVoice.js', import.meta.url), 'utf8');
const mapViewSrc = readFileSync(new URL('../views/MapView.jsx', import.meta.url), 'utf8');
const packageJson = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

// Voz de navegación en Android (5 dic 2026, reporte de Jonathan: en
// iPhone sí se escuchan las indicaciones, en Android no): el WebView
// de Android no implementa `window.speechSynthesis`, así que en la app
// nativa de Android la voz va por el motor de texto a voz del sistema
// vía el plugin `@capacitor-community/text-to-speech`. En iOS y en web
// sigue la Web Speech API como siempre.
//
// En vitest no hay `window` ni app nativa: el tercer parámetro `env`
// simula la app Android (`nativeAndroid: true`) con un plugin falso
// (`tts`). La importación real del plugin es dinámica y nunca se toca
// aquí.

// Deja correr las promesas del camino nativo (importación + stop +
// speak) antes de mirar lo que grabó el plugin falso.
async function flush() {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
}

function fakeTts({ failSpeak = false } = {}) {
  const calls = [];
  return {
    calls,
    speak: async (opts) => {
      calls.push({ name: 'speak', opts });
      if (failSpeak) throw new Error('sin motor TTS');
    },
    stop: async () => {
      calls.push({ name: 'stop' });
    },
  };
}

const nativeEnv = (tts) => ({ nativeAndroid: true, tts });

describe('plugin nativo de texto a voz instalado', () => {
  it('el plugin es la versión 8, compatible con Capacitor 8', () => {
    expect(packageJson.dependencies['@capacitor-community/text-to-speech']).toMatch(/^\^8\./);
    expect(packageJson.dependencies['@capacitor/core']).toMatch(/^\^8\./);
  });

  it('navVoice usa el plugin solo en Android nativo y con el plugin registrado', () => {
    expect(navVoiceSrc).toContain("@capacitor-community/text-to-speech");
    expect(navVoiceSrc).toContain("isPluginAvailable('TextToSpeech')");
    expect(navVoiceSrc).toContain("getPlatform() === \"android\"");
  });

  it('MapView no cambia: sigue usando las mismas tres funciones', () => {
    expect(mapViewSrc).toContain('speakManeuver(text)');
    expect(mapViewSrc).toContain('setNavVoiceOn(speechSupported())');
    expect(mapViewSrc).toContain('navVoiceSupported &&');
  });
});

describe('voz en Android nativo: el botón aparece sin speechSynthesis', () => {
  it('speechSupported es true en Android nativo aunque no haya síntesis web', () => {
    expect(speechSupported({}, { nativeAndroid: true })).toBe(true);
    expect(speechSupported(undefined, { nativeAndroid: true })).toBe(true);
  });

  it('speechSupported sigue false en web sin síntesis', () => {
    expect(speechSupported({})).toBe(false);
    expect(speechSupported()).toBe(false);
    expect(speechSupported({}, { nativeAndroid: false })).toBe(false);
  });
});

describe('voz en Android nativo: leer con el plugin', () => {
  it('lee con el texto y lang es-MX, parando antes la locución anterior', async () => {
    const tts = fakeTts();
    expect(speakManeuver('Gira a la derecha en Río Tizapan, en 96 metros', {}, nativeEnv(tts))).toBe(true);
    await flush();
    expect(tts.calls.map((c) => c.name)).toEqual(['stop', 'speak']);
    expect(tts.calls[1].opts).toEqual({ text: 'Gira a la derecha en Río Tizapan, en 96 metros', lang: NAV_VOICE_LANG });
    expect(NAV_VOICE_LANG).toBe('es-MX');
  });

  it('sin texto no llama al plugin', async () => {
    const tts = fakeTts();
    expect(speakManeuver('   ', {}, nativeEnv(tts))).toBe(false);
    expect(speakManeuver('', {}, nativeEnv(tts))).toBe(false);
    await flush();
    expect(tts.calls).toEqual([]);
  });

  it('si el motor falla, no lanza y no rompe la navegación', async () => {
    const tts = fakeTts({ failSpeak: true });
    expect(() => speakManeuver('Hola', {}, nativeEnv(tts))).not.toThrow();
    await flush();
    expect(tts.calls.map((c) => c.name)).toEqual(['stop', 'speak']);
  });

  it('stopNavVoice para el motor nativo', async () => {
    const tts = fakeTts();
    expect(() => stopNavVoice({}, nativeEnv(tts))).not.toThrow();
    await flush();
    expect(tts.calls.map((c) => c.name)).toEqual(['stop']);
  });

  it('en web no se toca el plugin aunque exista uno falso', async () => {
    const tts = fakeTts();
    expect(speakManeuver('Hola', {}, { nativeAndroid: false, tts })).toBe(false);
    await flush();
    expect(tts.calls).toEqual([]);
  });
});

describe('voz en web / iOS: sin cambios', () => {
  function fakeWin() {
    const spoken = [];
    return {
      win: {
        speechSynthesis: {
          speak: (u) => spoken.push(u),
          cancel: () => spoken.length = 0,
          getVoices: () => [{ lang: 'es-MX', name: 'Español' }],
        },
        SpeechSynthesisUtterance: function (t) { this.text = t; },
      },
      spoken,
    };
  }

  it('sigue leyendo con speechSynthesis y lang es-MX', () => {
    const f = fakeWin();
    expect(speechSupported(f.win)).toBe(true);
    expect(speakManeuver('Gira a la derecha en Río Tizapan, en 96 metros', f.win)).toBe(true);
    expect(f.spoken).toHaveLength(1);
    expect(f.spoken[0].text).toBe('Gira a la derecha en Río Tizapan, en 96 metros');
    expect(f.spoken[0].lang).toBe('es-MX');
  });

  it('stopNavVoice sigue cancelando la síntesis web', () => {
    const f = fakeWin();
    speakManeuver('Hola', f.win);
    stopNavVoice(f.win);
    expect(f.spoken).toHaveLength(0);
  });
});
