import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { formatArrivalTime } from '../lib/route.js';
import {
  isNear,
  isGpsNearActiveCity,
  updateMetroZones,
  METRO_ZONES,
  CITY_CENTERS,
} from '../lib/utils.js';
import { belongsToActiveCity } from '../lib/nearby.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const mapViewSrc = read('../views/MapView.jsx');
const gmapSrc = read('../components/GMap.jsx');
const heroSrc = read('../components/home/HomeHero.jsx');
const modalSrc = read('../components/modals/EventDetailModal.jsx');
const starsSrc = read('../components/ui/TwinklingStars.jsx');
const lottieSrc = read('../lib/lottieAnimaciones.js');

// PR «tarjeta fusionada, bocina y barra» (1 dic 2026, Jonathan, con
// capturas navegando a Tía Martina y Taco Fish La Paz): 7 cambios en
// una sola PR — (1) bocina junto a las píldoras, (2) barra inferior
// sin partirse, (3) tarjeta fusionada con la maniobra, (4) hora de
// llegada en vivo, (5) nieve retirada por completo, (6) Villa Ganz
// fuera de Barcelona, (7) fuera trineo y destellos dorados.

// GPS en Guadalajara (López Cotilla, junto a Villa Ganz) y en San
// Agustín (Tlajomulco), con los centros de ciudad reales.
const GPS_GDL = { lat: 20.6733, lng: -103.3722 };
const GPS_SAN_AGUSTIN = { lat: 20.5497, lng: -103.4481 };
const VILLA_GANZ = {
  id: '8a6f5f50-6529-4e55-98a4-361dfead466f',
  name: 'Villa Ganz Boutique Hotel',
  slug: 'guadalajara-villa-ganz-boutique-hotel',
  city_slug: 'guadalajara',
  lat: 20.673365,
  lng: -103.372186,
};
const CAMPOMAR = { id: 'campomar', name: 'Campomar Punto Sur', city_slug: 'guadalajara', lat: 20.56855, lng: -103.452988 };
const NEGOCIO_SAN_AGUSTIN = { id: 'san-agustin-1', name: 'Negocio de San Agustín', city_slug: 'san-agustin', lat: 20.5497, lng: -103.4481 };
const NEGOCIO_BARCELONA = { id: 'bcn-1', name: 'Negocio de Barcelona', city_slug: 'barcelona', lat: 41.3874, lng: 2.1686 };

describe('1. bocina junto a las píldoras de modo', () => {
  it('el botón de voz vive en routeControls, al final de la fila de píldoras', () => {
    const at = mapViewSrc.indexOf('ROUTE_MODES.map(m => {');
    expect(at).toBeGreaterThan(0);
    const pills = mapViewSrc.slice(at, mapViewSrc.indexOf('</div>', at));
    expect(pills).toContain('navActive && navVoiceSupported');
    expect(pills).toContain('toggleNavVoice()');
    expect(pills).toContain('"volume"');
    expect(pills).toContain('"volume_off"');
    // 28 px, a la altura de las píldoras (5 dic 2026, Jonathan: a
    // 36 px no cabía junto a Bici y bajaba a su propia fila).
    expect(pills).toContain('width: 28, height: 28');
    // Sin salto de línea: si no cabe, la fila se desplaza en
    // horizontal, con la barra escondida.
    expect(mapViewSrc).toContain('flexWrap: "nowrap", overflowX: "auto"');
    expect(mapViewSrc).toContain('.route-pills-row::-webkit-scrollbar');
  });

  it('la bocina aparece una sola vez: ya no está en la barra inferior', () => {
    const hits = mapViewSrc.split('navVoiceOn ? "volume"').length - 1;
    expect(hits).toBe(1);
    expect(mapViewSrc).not.toContain('onClick={toggleNavVoice}');
  });
});

describe('2. barra inferior sin partirse', () => {
  it('duración y distancia•modo no se parten: nowrap con ellipsis de seguridad', () => {
    expect(mapViewSrc).toContain('formatRouteDuration(navProgress?.remainingSeconds ?? routeInfo?.durationSeconds)');
    const nav = mapViewSrc.slice(mapViewSrc.indexOf('mapFullScreen && navActive && ('));
    expect(nav).toContain('whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"');
    // La llegada ya era nowrap; ahora es un poco más chica (20 → 18).
    expect(nav).toContain('fontSize: 18, fontWeight: 900');
  });

  it('Finalizar e Iniciar ruta más compactos para que quepa todo', () => {
    expect(mapViewSrc).toContain('padding: "10px 14px", fontSize: 13, fontWeight: 800');
    expect(mapViewSrc).toContain('Iniciar ruta');
  });

  it('la vista previa tampoco parte sus números', () => {
    const preview = mapViewSrc.slice(
      mapViewSrc.indexOf('mapFullScreen && mapPin && routeInfo && !navActive && ('),
      mapViewSrc.indexOf('mapFullScreen && navActive && ('),
    );
    expect(preview).toContain('whiteSpace: "nowrap"');
  });
});

describe('3. tarjeta fusionada con la maniobra', () => {
  it('una sola sección de maniobra, dentro de la tarjeta, en las 4 tarjetas', () => {
    // E-A (1 dic 2026): la sección usa la última maniobra guardada
    // como respaldo, para no desmontarse al recalcular. MAPA-R15
    // (4 dic 2026): el mismo contenido en dos variantes — con sangrado
    // en servicio/compacta (tarjetas con padding) y sin margen en
    // evento/negocio (tarjetas sin padding) — 2 montajes de cada una.
    // En Transporte no se monta: ahí va la barra de tramos
    // (transitManeuverSection), con los mismos 2 + 2 montajes.
    expect(mapViewSrc).toContain('const navManeuverSection = navActive && routeMode !== "TRANSIT" && maneuverStep && maneuverSplit');
    expect(mapViewSrc).toContain('const navManeuverSectionInset = navActive && routeMode !== "TRANSIT" && maneuverStep && maneuverSplit');
    const uses = mapViewSrc.split('{navManeuverSection}').length - 1;
    expect(uses).toBe(2);
    const usesInset = mapViewSrc.split('{navManeuverSectionInset}').length - 1;
    expect(usesInset).toBe(2);
  });

  it('la sección es azul Facebook, a sangre hasta el borde, con el mismo contenido y aria-live', () => {
    expect(mapViewSrc).toContain('background: "#1877F2", margin: "0 -14px -6px"');
    expect(mapViewSrc).toContain('aria-live="polite"');
    // 6 dic 2026, Jonathan: sin emoji en la barra de maniobra —
    // el icono de maniobra ya no se pinta (la dirección sigue en
    // el texto de la acción); la distancia sí se queda.
    expect(mapViewSrc).not.toContain('routeStepManeuverIcon(maneuverStep.maneuver)');
    expect(mapViewSrc).toContain('maneuverSplit.street');
    expect(mapViewSrc).toContain('formatRouteDistance(maneuverMeters)');
    // El click en la sección no abre la ficha (la tarjeta de evento sí).
    expect(mapViewSrc).toContain('onClick={(e) => e.stopPropagation()}');
  });

  it('sin sección de maniobra fuera de navegación y sin panel suelto', () => {
    expect(mapViewSrc).not.toContain('pinCardBottom');
    expect(mapViewSrc).not.toContain('top: pinCardBottom + 8');
  });

  it('la medición de la tarjeta sigue viva para centrar el pin (ahora con la tarjeta más alta)', () => {
    expect(mapViewSrc).toContain('pinCenterOffset');
    expect(mapViewSrc).toContain('data-pin-card');
  });
});

describe('4. hora de llegada en vivo', () => {
  it('la llegada se calcula con el reloj actual, no con la hora del primer render', () => {
    expect(mapViewSrc).toContain('formatArrivalTime(navRemainingSeconds, navNowMs)');
    expect(mapViewSrc).toContain('const [navNowMs, setNavNowMs] = useState(() => Date.now())');
  });

  it('un tick cada 20 s mueve el reloj mientras navega, aunque no lleguen fixes de GPS', () => {
    expect(mapViewSrc).toContain('setInterval(() => setNavNowMs(Date.now()), 20000)');
    expect(mapViewSrc).toContain('}, [navActive, isBackground])');
  });

  it('al cambiar de modo o recalcular, el progreso se recalcula en el acto (no espera al siguiente fix)', () => {
    // El avance usa navRouteStepsRef: tramos en Transporte, pasos
    // en los demás modos.
    expect(mapViewSrc).toContain('setNavProgress(updateNavigation(navRouteStepsRef.current, 0, posNow, routeInfo.distanceMeters, routeInfo.durationSeconds))');
  });

  it('formatArrivalTime: la llegada cambia cuando pasa el tiempo o cambia el tiempo restante', () => {
    const base = new Date(2026, 11, 1, 10, 0, 0).getTime();
    // Mismo tiempo restante, 20 minutos después: la llegada se retrasa 20 min.
    expect(formatArrivalTime(3600, base)).not.toBe(formatArrivalTime(3600, base + 20 * 60 * 1000));
    // Misma hora, menos tiempo restante: la llegada se adelanta.
    expect(formatArrivalTime(3600, base)).not.toBe(formatArrivalTime(1800, base));
    // Determinista con la misma entrada.
    expect(formatArrivalTime(3600, base)).toBe(formatArrivalTime(3600, base));
    // Sin tiempo restante no hay llegada (respaldo: la barra muestra los totales).
    expect(formatArrivalTime(undefined)).toBe('');
  });
});

describe('5. nieve retirada por completo (3 dic 2026, Jonathan: «quita las partículas del oscuro»)', () => {
  it('la app ya no monta ni importa la nieve en ningún modo', () => {
    const appSrc = read('../App.jsx');
    expect(appSrc).not.toContain('ChristmasSnow');
    expect(appSrc).not.toContain('isChristmasSeason');
    expect(appSrc).not.toContain('snowflake');
  });

  it('el componente de nieve ya no existe en el repo', () => {
    expect(existsSync(new URL('../components/ui/ChristmasSnow.jsx', import.meta.url))).toBe(false);
  });
});

describe('7. fuera trineo y destellos dorados', () => {
  it('el hero ya no monta el trineo y el componente no existe', () => {
    expect(heroSrc).not.toContain('ChristmasSleigh');
    expect(heroSrc).not.toContain('isChristmasSeason');
    expect(existsSync(new URL('../components/ui/ChristmasSleigh.jsx', import.meta.url))).toBe(false);
  });

  it('la constante del trineo también se retiró (no quedaba ningún uso)', () => {
    expect(lottieSrc).not.toContain('TRINEO_NAVIDAD_SRC');
    // Las demás animaciones siguen ahí (reloj, corazón, trofeo...).
    expect(lottieSrc).toContain('RELOJ_DURACION_SRC');
    expect(lottieSrc).toContain('CORAZON_LATE_SRC');
  });

  it('los destellos del detalle del evento siempre blancos, sin variante dorada', () => {
    expect(modalSrc).toContain('{dark && <TwinklingStars />}');
    expect(modalSrc).not.toContain('"gold"');
    expect(modalSrc).not.toContain('isChristmasSeason');
    expect(starsSrc).not.toContain('gold');
    expect(starsSrc).not.toContain('GOLD_DOT');
    expect(starsSrc).not.toContain('twinkle-star-gold');
  });
});

describe('6. Villa Ganz fuera de Barcelona', () => {
  let metroSnapshot;
  let centersSnapshot;
  beforeAll(() => {
    metroSnapshot = { ...METRO_ZONES };
    centersSnapshot = { ...CITY_CENTERS };
    updateMetroZones([
      { slug: 'guadalajara', state: 'Jalisco', metro_zone: 'guadalajara', lat: 20.6597, lng: -103.3496 },
      { slug: 'zapopan', state: 'Jalisco;guadalajara', lat: 20.7217, lng: -103.3918 },
      { slug: 'barcelona', state: 'Cataluña', lat: 41.3874, lng: 2.1686 },
      { slug: 'madrid', state: 'Madrid', lat: 40.4168, lng: -3.7038 },
    ]);
  });
  afterAll(() => {
    Object.keys(METRO_ZONES).forEach((k) => delete METRO_ZONES[k]);
    Object.assign(METRO_ZONES, metroSnapshot);
    Object.keys(CITY_CENTERS).forEach((k) => delete CITY_CENTERS[k]);
    Object.assign(CITY_CENTERS, centersSnapshot);
  });

  it('updateMetroZones puebla los centros de ciudad', () => {
    expect(CITY_CENTERS.barcelona).toEqual({ lat: 41.3874, lng: 2.1686 });
    expect(CITY_CENTERS.guadalajara).toEqual({ lat: 20.6597, lng: -103.3496 });
  });

  it('el caso reportado: GPS en Guadalajara + Barcelona activa → Villa Ganz NO pasa', () => {
    expect(isNear(VILLA_GANZ, GPS_GDL, 'barcelona')).toBe(false);
    expect(isNear(VILLA_GANZ, GPS_GDL, 'guadalajara')).toBe(true);
  });

  it('el GPS está cerca de Guadalajara y lejos de Barcelona', () => {
    expect(isGpsNearActiveCity(GPS_GDL, 'guadalajara')).toBe(true);
    expect(isGpsNearActiveCity(GPS_GDL, 'barcelona')).toBe(false);
    expect(isGpsNearActiveCity(GPS_GDL, 'madrid')).toBe(false);
  });

  it('caso #490 preservado: GPS en San Agustín + Guadalajara activa → los de Guadalajara siguen pasando', () => {
    // El negocio de Guadalajara pasa por ciudad (rama 1), y el de San
    // Agustín —municipio conurbado no registrado— pasa por distancia:
    // el GPS está a ~16 km del centro de Guadalajara.
    expect(isNear(CAMPOMAR, GPS_SAN_AGUSTIN, 'guadalajara')).toBe(true);
    expect(isNear(NEGOCIO_SAN_AGUSTIN, GPS_SAN_AGUSTIN, 'guadalajara')).toBe(true);
    expect(isGpsNearActiveCity(GPS_SAN_AGUSTIN, 'guadalajara')).toBe(true);
  });

  it('la rama de ciudad no se toca: un negocio de Barcelona pasa con Barcelona activa aunque el GPS esté lejos', () => {
    expect(isNear(NEGOCIO_BARCELONA, GPS_GDL, 'barcelona')).toBe(true);
  });

  it('sin centro conocido de la ciudad, el gate cierra (MAPA-R12, tanda 1: antes permisivo)', () => {
    expect(isGpsNearActiveCity(GPS_GDL, 'ciudad-fantasma')).toBe(false);
    expect(isNear(VILLA_GANZ, GPS_GDL, 'ciudad-fantasma')).toBe(false);
  });

  it('MapView: el fallback y los pines pasan por el gate estricto por city_slug', () => {
    expect(mapViewSrc).toContain('filterNearbyByActiveCity(allNearby.filter(b => displayedPinIds.has(b.id)), activeCity)');
    expect(mapViewSrc).toContain('.filter(b => belongsToActiveCity(b, activeCity))');
    expect(mapViewSrc).not.toContain('que sí es de la ciudad activa');
  });

  it('MapView: con el gate, Villa Ganz queda fuera de la lista y de los pines bajo Barcelona', () => {
    // El pool viejo (Guadalajara) filtrado por pertenencia a Barcelona.
    const poolViejo = [VILLA_GANZ, CAMPOMAR, NEGOCIO_BARCELONA];
    expect(poolViejo.filter((b) => belongsToActiveCity(b, 'barcelona')).map((b) => b.id)).toEqual(['bcn-1']);
    expect(poolViejo.filter((b) => belongsToActiveCity(b, 'guadalajara')).map((b) => b.id)).toEqual([
      '8a6f5f50-6529-4e55-98a4-361dfead466f',
      'campomar',
    ]);
  });

  it('GMap: en el primer montaje con GPS, el GPS solo manda si está cerca de la ciudad activa', () => {
    expect(gmapSrc).toContain('isGpsNearActiveCity(userLocation, cityKey)');
    expect(gmapSrc).not.toContain('if (firstRun && userLocation?.lat && userLocation?.lng) return;');
  });
});
