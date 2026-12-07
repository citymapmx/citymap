import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { formatArrivalTime } from '../lib/route.js';
import {
  NAV_ARROW_SCREEN_FRACTION,
  navArrowOffsetPx,
} from '../lib/navigation.js';
import {
  NAV_VOICE_LANG,
  speechSupported,
  maneuverSpeechText,
  speakManeuver,
  stopNavVoice,
} from '../lib/navVoice.js';

const gmapSrc = readFileSync(new URL('../components/GMap.jsx', import.meta.url), 'utf8');
const mapViewSrc = readFileSync(new URL('../views/MapView.jsx', import.meta.url), 'utf8');
const iconSrc = readFileSync(new URL('../components/ui/Icon.jsx', import.meta.url), 'utf8');
const i18nEs = readFileSync(new URL('../lib/i18n.js', import.meta.url), 'utf8');
const i18nEn = readFileSync(new URL('../lib/i18n-en.js', import.meta.url), 'utf8');

// 30 nov 2026 (Jonathan, «Las tres»): giro en modo oscuro, hora de
// llegada en la barra inferior y voz en navegación. Más la flecha baja
// al 60% del alto para ver más ruta por delante (6 dic 2026,
// Jonathan: más centrada; antes 72%).

describe('hora de llegada: formatArrivalTime', () => {
  it('sin segundos no hay hora', () => {
    expect(formatArrivalTime(undefined)).toBe('');
    expect(formatArrivalTime(null)).toBe('');
    expect(formatArrivalTime(NaN)).toBe('');
  });

  it('ahora + tiempo restante, en 12 h como el resto de la app', () => {
    // 30 nov 2026, 23:05 local + 21 min = 11:26 p. m. (12 h, nunca 23:26).
    const now = new Date(2026, 10, 30, 23, 5, 0).getTime();
    const arrival = formatArrivalTime(21 * 60, now);
    expect(arrival.startsWith('11:26')).toBe(true);
    expect(arrival).not.toContain('23:');
  });

  it('segundos negativos se tratan como ahora mismo', () => {
    const now = new Date(2026, 10, 30, 10, 0, 0).getTime();
    expect(formatArrivalTime(-300, now).startsWith('10:00')).toBe(true);
  });
});

describe('flecha baja en navegación', () => {
  it('la flecha queda al 60% del alto del mapa', () => {
    expect(NAV_ARROW_SCREEN_FRACTION).toBe(0.60);
  });

  it('el desplazamiento es el 10% del alto del contenedor', () => {
    expect(navArrowOffsetPx(1000)).toBe(100);
    expect(navArrowOffsetPx(800)).toBe(80);
  });

  it('sin alto válido no hay desplazamiento', () => {
    expect(navArrowOffsetPx(0)).toBe(0);
    expect(navArrowOffsetPx(-50)).toBe(0);
    expect(navArrowOffsetPx(NaN)).toBe(0);
    expect(navArrowOffsetPx(undefined)).toBe(0);
  });

  it('el seguimiento usa el destino con el desplazamiento; el tap recentra y vuelve al giro, el norte arriba es por pulsación larga', () => {
    // 1 dic 2026 (Jonathan: sin jaloneos): el seguimiento ya no es
    // panTo por fix, sino el loop rAF que desliza la flecha y centra
    // con setCenter sobre el destino al 60%.
    expect(gmapSrc).toContain('map.current.setCenter(cam)');
    expect(gmapSrc).toContain('navCameraTarget(map.current, ref.current, next.lat, next.lng)');
    // 6 dic 2026 (Jonathan: el mapa no giraba): el tap en la
    // brújula ya NO alterna girado/norte arriba — recentra y vuelve
    // al giro con el rumbo. El norte arriba es solo por pulsación
    // larga (600 ms). El alternador vive solo en toggleNorthUp.
    expect(gmapSrc).not.toContain('alreadyCentered');
    expect(gmapSrc).toContain('setNavNorthUp(false)');
    expect(gmapSrc).toContain('onToggleNorthUp={toggleNorthUp}');
    expect(gmapSrc.match(/setNavNorthUp\(\(v\) => !v\)/g)).toHaveLength(1);
  });
});

describe('giro en modo oscuro: mapId en los dos modos', () => {
  it('el mapId se pasa también en oscuro (nada de dark ? undefined)', () => {
    expect(gmapSrc).not.toContain('mapId: dark ? undefined');
    expect(gmapSrc).toContain('mapId: import.meta.env.VITE_GMAPS_MAP_ID || undefined');
  });

  it('el colorScheme elige la variante del Map ID según el modo', () => {
    expect(gmapSrc).toContain("colorScheme: dark ? 'DARK' : 'LIGHT'");
  });
});

describe('voz en navegación: texto de la maniobra', () => {
  it('acción + calle + metros, con los datos reales del paso', () => {
    expect(maneuverSpeechText({ action: 'Gira a la derecha', street: 'Río Tizapan', metersToTurn: 96 }))
      .toBe('Gira a la derecha en Río Tizapan, en 96 metros');
  });

  it('sin calle, solo la acción y los metros', () => {
    expect(maneuverSpeechText({ action: 'Gira a la derecha', street: '', metersToTurn: 96 }))
      .toBe('Gira a la derecha, en 96 metros');
  });

  it('un metro en singular, sin metros no hay distancia', () => {
    expect(maneuverSpeechText({ action: 'Continúa recto', street: 'Av. Juárez', metersToTurn: 1 }))
      .toBe('Continúa recto en Av. Juárez, en 1 metro');
    expect(maneuverSpeechText({ action: 'Gira a la derecha', street: 'Río Tizapan', metersToTurn: null }))
      .toBe('Gira a la derecha en Río Tizapan');
  });

  it('sin acción no hay nada que leer', () => {
    expect(maneuverSpeechText({ action: '', street: 'Río Tizapan', metersToTurn: 96 })).toBe('');
    expect(maneuverSpeechText({})).toBe('');
  });
});

describe('voz en navegación: síntesis', () => {
  function fakeWin(voices = [{ lang: 'es-MX' }]) {
    const spoken = [];
    let cancelled = 0;
    return {
      win: {
        speechSynthesis: {
          speak(u) { spoken.push(u); },
          cancel() { cancelled += 1; },
          getVoices() { return voices; },
        },
        SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
      },
      spoken,
      cancelled: () => cancelled,
    };
  }

  it('idioma español de México', () => {
    expect(NAV_VOICE_LANG).toBe('es-MX');
  });

  it('sin síntesis no hay voz (y nada falla)', () => {
    expect(speechSupported({})).toBe(false);
    expect(speechSupported()).toBe(false);
    expect(speakManeuver('Hola', {})).toBe(false);
    expect(() => stopNavVoice({})).not.toThrow();
    expect(() => stopNavVoice()).not.toThrow();
  });

  it('lee con voz en español y cancela la anterior al cambiar de paso', () => {
    const f = fakeWin();
    expect(speechSupported(f.win)).toBe(true);
    expect(speakManeuver('Gira a la derecha en Río Tizapan, en 96 metros', f.win)).toBe(true);
    expect(f.spoken).toHaveLength(1);
    expect(f.spoken[0].text).toBe('Gira a la derecha en Río Tizapan, en 96 metros');
    expect(f.spoken[0].lang).toBe('es-MX');
    expect(f.spoken[0].voice.lang).toBe('es-MX');
    expect(f.cancelled()).toBe(1);
    speakManeuver('Continúa recto', f.win);
    expect(f.spoken).toHaveLength(2);
    expect(f.cancelled()).toBe(2);
  });

  it('elige una voz en español aunque no sea la primera', () => {
    const f = fakeWin([{ lang: 'en-US' }, { lang: 'es-ES' }]);
    speakManeuver('Hola', f.win);
    expect(f.spoken[0].voice.lang).toBe('es-ES');
  });

  it('sin texto no habla', () => {
    const f = fakeWin();
    expect(speakManeuver('   ', f.win)).toBe(false);
    expect(f.spoken).toHaveLength(0);
  });

  it('stopNavVoice cancela la locución en curso', () => {
    const f = fakeWin();
    speakManeuver('Hola', f.win);
    stopNavVoice(f.win);
    expect(f.cancelled()).toBe(2);
  });
});

describe('respaldo del logo de la tarjeta compacta ante error de carga', () => {
  it('imagen que falla → emoji; imagen que carga → imagen (30 nov 2026)', () => {
    // La foto viene de Storage (restringido con 402 hasta el 2 dic):
    // si falla al cargar, el onError marca el fallo y la miniatura
    // cae al mismo respaldo del emoji que cuando no hay imagen.
    const nav = mapViewSrc.slice(mapViewSrc.indexOf('Tarjeta compacta de navegación'), mapViewSrc.indexOf('Barra inferior — Estado 1'));
    expect(nav).toContain('onError={() => setNavLogoFailed(true)}');
    expect(nav).toContain('if (logoSrc && !navLogoFailed)');
    // El respaldo es el de siempre: cajita con el emoji del negocio
    // (o ⛽/🏧 en servicios); en eventos, nada (como sin imagen).
    expect(nav).toContain('bizEmoji(mapPin, cats.find(c => c.id === mapPin.category)?.icon)');
    // Al cambiar de pin se reintenta la imagen (el fallo no queda pegado).
    expect(mapViewSrc).toContain('useEffect(() => { setNavLogoFailed(false); }, [mapPin?.id])');
  });
});

describe('voz y hora de llegada: cableado en MapView', () => {
  it('la barra inferior muestra la hora de llegada junto al tiempo', () => {
    expect(mapViewSrc).toContain('formatArrivalTime');
    expect(mapViewSrc).toContain('navArrivalTime');
    expect(mapViewSrc).toContain('t("mapa_llegada"');
  });

  it('la voz se lee al cambiar de paso y se calla al salir', () => {
    expect(mapViewSrc).toContain('speakManeuver(text)');
    expect(mapViewSrc).toContain('stopNavVoice()');
    expect(mapViewSrc).toContain('setNavVoiceOn(speechSupported())');
  });

  it('botón visible para silenciar o reactivar, solo si hay síntesis', () => {
    expect(mapViewSrc).toContain('navVoiceSupported &&');
    expect(mapViewSrc).toContain('toggleNavVoice');
    expect(mapViewSrc).toContain('aria-pressed={navVoiceOn}');
    expect(mapViewSrc).toContain('"volume"');
    expect(mapViewSrc).toContain('"volume_off"');
  });

  it('iconos de voz en Icon.jsx y claves i18n en ES y EN', () => {
    expect(iconSrc).toContain('volume:');
    expect(iconSrc).toContain('volume_off:');
    expect(i18nEs).toContain('"mapa_llegada": "Llegas"');
    expect(i18nEs).toContain('"mapa_voz_activar": "Activar voz"');
    expect(i18nEs).toContain('"mapa_voz_silenciar": "Silenciar voz"');
    expect(i18nEn).toContain('"mapa_llegada":');
    expect(i18nEn).toContain('"mapa_voz_activar":');
    expect(i18nEn).toContain('"mapa_voz_silenciar":');
  });
});
