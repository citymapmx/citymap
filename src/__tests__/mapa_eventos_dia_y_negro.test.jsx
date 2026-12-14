// 13 dic 2026 (Jonathan, capturas Android Mapa Tepic): dos cosas en
// la misma visita al mapa.
//
// 1) «Los eventos en el mapa solo quiero que salgan el día del evento
//    para no saturar con eso»: antes el pin salía hoy y hasta 4 días
//    antes. Ahora solo el día del evento (multi-día en curso y
//    recurrente en su día de ocurrencia incluidos), con el «hoy» de
//    la zona horaria de la ciudad del evento.
//
// 2) Mapa en negro / teselas sin cargar, pines flotando sobre el
//    fondo oscuro y una esquina de teselas en una captura. El mapa es
//    vectorial (WebGL): las teselas viven en un canvas y los pines
//    son DOM. Nada re-pedía las teselas si el canvas nacía sin
//    tamaño final, si Android soltaba el contexto WebGL en segundo
//    plano (desde el 13 dic la app ya no se recarga al reanudar y la
//    instancia sobrevive) o si la primera carga fallaba: no había
//    listener de visibilitychange, ni de webglcontextlost, ni
//    vigilancia de 'tilesloaded', el ResizeObserver solo disparaba
//    'resize' sin el micro-desplazamiento que re-pide, y el efecto
//    de tema reaplicaba el colorScheme recién creado invalidando el
//    estilo. La recuperación vive en lib/mapTilesRecovery.js (pura) y
//    el cableado en GMap.jsx.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { isEventPinVisible, eventCalendarDay, eventCityTimeZone } from '../lib/eventListing.js';
import {
  mapContainerHasSize,
  shouldRefreshMapTiles,
  tilesWatchdogShouldRetry,
  TILES_WATCHDOG_MAX_ATTEMPTS,
} from '../lib/mapTilesRecovery.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const gmapSrc = read('../components/GMap.jsx');

// Hoy de referencia: domingo 13 dic 2026.
const TODAY = '2026-12-13';
const ev = (over = {}) => ({ id: 'e1', lat: 21.5, lng: -104.89, date: TODAY, city_slug: 'tepic', ...over });

describe('pines de eventos: solo el día del evento', () => {
  it('el evento de hoy sale', () => {
    expect(isEventPinVisible(ev(), TODAY)).toBe(true);
  });

  it('el de mañana no sale (antes salía hasta 4 días antes)', () => {
    expect(isEventPinVisible(ev({ date: '2026-12-14' }), TODAY)).toBe(false);
    expect(isEventPinVisible(ev({ date: '2026-12-17' }), TODAY)).toBe(false);
  });

  it('el de ayer no sale', () => {
    expect(isEventPinVisible(ev({ date: '2026-12-12' }), TODAY)).toBe(false);
  });

  it('multi-día en curso sale cada día del rango, y fuera no', () => {
    const multi = ev({ date: '2026-12-11', end_date: '2026-12-15' });
    expect(isEventPinVisible(multi, '2026-12-10')).toBe(false);
    expect(isEventPinVisible(multi, '2026-12-11')).toBe(true);
    expect(isEventPinVisible(multi, TODAY)).toBe(true);
    expect(isEventPinVisible(multi, '2026-12-15')).toBe(true);
    expect(isEventPinVisible(multi, '2026-12-16')).toBe(false);
  });

  it('recurrente semanal solo sale el día de su ocurrencia', () => {
    // Martes de Glamour: empieza martes 17 nov 2026, serie hasta el
    // 12 ene 2027. El 13 dic 2026 es domingo: no sale. El martes
    // 15 dic sí.
    const rec = ev({ date: '2026-11-17', end_date: '2027-01-12', is_recurring: true });
    expect(isEventPinVisible(rec, TODAY)).toBe(false);
    expect(isEventPinVisible(rec, '2026-12-15')).toBe(true);
    expect(isEventPinVisible(rec, '2026-12-16')).toBe(false);
    // Terminada la serie, ni en su día de semana.
    expect(isEventPinVisible(rec, '2027-01-19')).toBe(false);
  });

  it('sin lat/lng o sin fecha válida no sale', () => {
    expect(isEventPinVisible(ev({ lat: null }), TODAY)).toBe(false);
    expect(isEventPinVisible(ev({ lng: null }), TODAY)).toBe(false);
    expect(isEventPinVisible(ev({ date: null }), TODAY)).toBe(false);
    expect(isEventPinVisible(ev({ date: 'pronto' }), TODAY)).toBe(false);
    expect(isEventPinVisible(null, TODAY)).toBe(false);
  });

  it('acepta un Date como hoy (compatibilidad) y lee su día local', () => {
    expect(isEventPinVisible(ev(), new Date(2026, 11, 13, 21, 56))).toBe(true);
    expect(isEventPinVisible(ev(), new Date(2026, 11, 14, 0, 1))).toBe(false);
  });

  it('el «hoy» es el de la ciudad del evento, no el del dispositivo', () => {
    // 13 dic 2026 21:56 en Tepic (America/Mazatlan, UTC-7) ya es
    // 14 dic en Madrid: el mismo instante da días distintos y el pin
    // sigue el día de su ciudad.
    const instante = Date.UTC(2026, 11, 14, 4, 56);
    const hoyTepic = eventCalendarDay(instante, eventCityTimeZone(ev(), []));
    const hoyMadrid = eventCalendarDay(instante, eventCityTimeZone(ev({ city_slug: 'madrid' }), []));
    expect(hoyTepic).toBe('2026-12-13');
    expect(hoyMadrid).toBe('2026-12-14');
    expect(isEventPinVisible(ev(), hoyTepic)).toBe(true);
    expect(isEventPinVisible(ev({ city_slug: 'madrid' }), hoyMadrid)).toBe(false);
  });

  it('GMap calcula el hoy por zona horaria del evento y lo cachea', () => {
    expect(gmapSrc).toContain('const todayByTimeZone = new Map();');
    expect(gmapSrc).toContain('eventCalendarDay(Date.now(), timeZone)');
    expect(gmapSrc).toContain('if (!isEventPinVisible(ev, eventTodayStr(ev))) return;');
    // La ventana vieja de 4 días no queda en el bucle.
    expect(gmapSrc).not.toContain('RENDER EVENTS (UP TO 3 DAYS IN ADVANCE)');
  });
});

describe('mapa en negro: decisiones de recuperación (puras)', () => {
  it('contenedor sin tamaño no cuenta como listo', () => {
    expect(mapContainerHasSize(360, 396)).toBe(true);
    expect(mapContainerHasSize(0, 396)).toBe(false);
    expect(mapContainerHasSize(360, 0)).toBe(false);
    expect(mapContainerHasSize(undefined, undefined)).toBe(false);
    expect(mapContainerHasSize(NaN, 100)).toBe(false);
  });

  it('solo se re-piden teselas con mapa, visible y con tamaño', () => {
    const base = { hasMap: true, documentHidden: false, width: 360, height: 396 };
    expect(shouldRefreshMapTiles(base)).toBe(true);
    expect(shouldRefreshMapTiles({ ...base, hasMap: false })).toBe(false);
    expect(shouldRefreshMapTiles({ ...base, documentHidden: true })).toBe(false);
    expect(shouldRefreshMapTiles({ ...base, width: 0 })).toBe(false);
    expect(shouldRefreshMapTiles()).toBe(false);
  });

  it('el watchdog reintenta con tope y nunca con teselas ya cargadas', () => {
    expect(tilesWatchdogShouldRetry({ tilesLoaded: false, attempts: 0 })).toBe(true);
    expect(tilesWatchdogShouldRetry({ tilesLoaded: false, attempts: TILES_WATCHDOG_MAX_ATTEMPTS - 1 })).toBe(true);
    expect(tilesWatchdogShouldRetry({ tilesLoaded: false, attempts: TILES_WATCHDOG_MAX_ATTEMPTS })).toBe(false);
    expect(tilesWatchdogShouldRetry({ tilesLoaded: true, attempts: 0 })).toBe(false);
    expect(tilesWatchdogShouldRetry({ tilesLoaded: false, attempts: 0, documentHidden: true })).toBe(false);
  });
});

describe('mapa en negro: cableado en GMap', () => {
  it('no se crea el mapa con el contenedor sin tamaño; el RO despierta la creación', () => {
    expect(gmapSrc).toContain('!mapContainerHasSize(ref.current.clientWidth, ref.current.clientHeight)) return;');
    expect(gmapSrc).toContain('setContainerSized(true);');
    expect(gmapSrc).toContain('pinCenterOffset, containerSized]);');
  });

  it('al reanudar (visibilitychange/pageshow) se re-piden las teselas', () => {
    expect(gmapSrc).toContain("document.addEventListener('visibilitychange', onVisible);");
    expect(gmapSrc).toContain("window.addEventListener('pageshow', onVisible);");
    expect(gmapSrc).toContain("document.removeEventListener('visibilitychange', onVisible);");
    expect(gmapSrc).toContain("window.removeEventListener('pageshow', onVisible);");
  });

  it('contexto WebGL perdido: preventDefault y refresh al restaurarse', () => {
    expect(gmapSrc).toContain("canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });");
    expect(gmapSrc).toContain("canvas.addEventListener('webglcontextrestored', () => { refreshMapTiles(); });");
    expect(gmapSrc).toContain('attachWebglRecovery();');
  });

  it('vigilancia de la primera carga: tilesloaded + watchdog con limpieza', () => {
    expect(gmapSrc).toContain("addListenerOnce(map.current, 'tilesloaded'");
    expect(gmapSrc).toContain('tilesWatchdogShouldRetry({');
    expect(gmapSrc).toContain('}, TILES_WATCHDOG_MS);');
    // Al desmontar se limpia el temporizador.
    expect(gmapSrc).toContain('if (tilesWatchdogTimerRef.current) clearTimeout(tilesWatchdogTimerRef.current);');
  });

  it('el tema no reaplica el colorScheme recién creado; al cambiar sí y refresca', () => {
    expect(gmapSrc).toContain('createdWithDarkRef.current = dark;');
    expect(gmapSrc).toContain('if (createdWithDarkRef.current === dark) return;');
    const start = gmapSrc.indexOf('Sin setOptions redundante al nacer');
    const end = gmapSrc.indexOf('Centrado inicial en el usuario', start);
    const themeEffect = gmapSrc.slice(start, end);
    expect(themeEffect).toContain('map.current.setOptions({');
    expect(themeEffect).toContain('refreshMapTiles();');
  });

  it('refreshMapTiles sigue siendo resize + micro-desplazamiento, con guardas', () => {
    expect(gmapSrc).toContain("window.google?.maps?.event?.trigger(m, 'resize');");
    expect(gmapSrc).toContain('m.setCenter({ lat: center.lat() + 0.000001, lng: center.lng() });');
    expect(gmapSrc).toContain('if (!shouldRefreshMapTiles({');
    // Los usos medidos de antes siguen: brújula y regreso de conexión.
    expect(gmapSrc).toContain("window.addEventListener('online', onOnline);");
  });

  it('no se tocó lo que Jonathan ama: aurora, cristal ni easing de pines', () => {
    // GMap no apaga la aurora ni quita cristal: eso vive en App/MapView
    // y este arreglo no los toca. El easing de los pines (transición
    // del marcador al salir del grupo) sigue intacto.
    expect(gmapSrc).toContain('this.div.style.transition = "transform 0.4s cubic-bezier(0.25, 1, 0.5, 1)";');
    expect(gmapSrc).not.toContain('CosmicBackground');
  });
});
