// «Del día» (8 dic 2026, ideas 1, 4 y 7): mapeo de weather_code, línea de
// plan según el clima, filtro de especiales por fecha de hoy, agregación
// top 5 del día y normalización/deduplicado de consultas.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  cityLocalParts,
  deviceLocalParts,
  filterTodaySpecials,
  geocodeCityUrl,
  geocodedCoordsCacheKey,
  GEOCODED_COORDS_TTL_MS,
  isDaytime,
  isPaidPlan,
  localPartsFromOffset,
  normalizeQuery,
  openMeteoUrl,
  parseCachedGeocodedCoords,
  pickGeocodeResult,
  resolveCityLocalParts,
  resolveWeatherCoords,
  SEARCH_LOG_DEDUPE_MS,
  shouldLogQuery,
  todayInTimezone,
  topSearches,
  weatherCacheKey,
  weatherCondition,
  weatherPlanKind,
} from '../lib/delDia.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('clima: mapeo de weather_code (Open-Meteo / WMO)', () => {
  it('códigos de cielo despejado y nublado', () => {
    expect(weatherCondition(0).label).toBe('Despejado');
    expect(weatherCondition(1).label).toBe('Mayormente despejado');
    expect(weatherCondition(2).label).toBe('Parcialmente nublado');
    expect(weatherCondition(3).label).toBe('Nublado');
  });

  it('lluvia, tormenta, nieve y niebla', () => {
    expect(weatherCondition(51).label).toBe('Llovizna');
    expect(weatherCondition(61).label).toBe('Lluvia ligera');
    expect(weatherCondition(63).label).toBe('Lluvia');
    expect(weatherCondition(80).label).toBe('Chubascos');
    expect(weatherCondition(95).label).toBe('Tormenta');
    expect(weatherCondition(96).label).toBe('Tormenta con granizo');
    expect(weatherCondition(71).label).toBe('Nieve ligera');
    expect(weatherCondition(45).label).toBe('Niebla');
  });

  it('código desconocido o ausente no rompe: etiqueta genérica', () => {
    expect(weatherCondition(999).label).toBe('Clima no disponible');
    expect(weatherCondition(null).label).toBe('Clima no disponible');
    expect(weatherCondition(undefined).label).toBe('Clima no disponible');
  });

  it('la URL de Open-Meteo es la del encargo (sin llave, timezone=auto, is_day)', () => {
    // timezone=auto (8 dic 2026): el America/Mexico_City fijo estaba mal
    // para cualquier ciudad fuera de México; con auto el «current» viene
    // en la hora local de la ciudad y la respuesta trae utc_offset_seconds.
    // is_day (9 dic 2026): sin él, a medianoche el icono era un sol.
    expect(openMeteoUrl(20.67, -103.35)).toBe(
      'https://api.open-meteo.com/v1/forecast?latitude=20.67&longitude=-103.35&current=temperature_2m,weather_code,is_day&timezone=auto',
    );
    expect(weatherCacheKey(20.6767, -103.3474)).toBe('citymap_weather_20.68_-103.35');
  });
});

describe('clima: icono de día y de noche (9 dic 2026)', () => {
  // Reporte de Jonathan con captura a medianoche: «Es de noche y en el
  // clima sale un sol» (☀️ 17° a las 00:02 en Guadalajara). De noche, luna.
  it('despejado: sol de día, luna de noche', () => {
    expect(weatherCondition(0, true).icon).toBe('☀️');
    expect(weatherCondition(0, 1).icon).toBe('☀️');
    expect(weatherCondition(0, false).icon).toBe('🌙');
    expect(weatherCondition(0, 0).icon).toBe('🌙');
  });

  it('mayormente despejado y parcialmente nublado: sin sol de noche', () => {
    expect(weatherCondition(1, true).icon).toBe('🌤️');
    expect(weatherCondition(1, false).icon).toBe('🌙');
    expect(weatherCondition(2, true).icon).toBe('⛅');
    expect(weatherCondition(2, false).icon).toBe('🌙');
  });

  it('nublado, niebla, lluvia, nieve y tormenta: igual de día y de noche', () => {
    expect(weatherCondition(3, false).icon).toBe('☁️');
    expect(weatherCondition(45, false).icon).toBe('🌫️');
    expect(weatherCondition(63, false).icon).toBe('🌧️');
    expect(weatherCondition(71, false).icon).toBe('🌨️');
    expect(weatherCondition(95, false).icon).toBe('⛈️');
    expect(weatherCondition(3, true).icon).toBe('☁️');
    expect(weatherCondition(63, true).icon).toBe('🌧️');
  });

  it('llovizna: sol tras la nube de día, solo lluvia de noche', () => {
    expect(weatherCondition(51, true).icon).toBe('🌦️');
    expect(weatherCondition(51, false).icon).toBe('🌧️');
    expect(weatherCondition(55, false).icon).toBe('🌧️');
  });

  it('sin is_day (llamada vieja): día, y la etiqueta no cambia de noche', () => {
    expect(weatherCondition(0).icon).toBe('☀️');
    expect(weatherCondition(0, false).label).toBe('Despejado');
    expect(weatherCondition(999, false).label).toBe('Clima no disponible');
    expect(weatherCondition(999, false).icon).toBe('🌡️');
  });

  it('isDaytime: is_day manda; sin él, la hora local de la ciudad', () => {
    // is_day del forecast, sin importar la hora del instante.
    const noon = new Date('2026-12-09T18:00:00Z');
    expect(isDaytime({ isDay: 1 }, noon)).toBe(true);
    expect(isDaytime({ isDay: 0 }, noon)).toBe(false);
    // Guadalajara 00:02 (medianoche, el reporte): de noche.
    const gdlMidnight = new Date('2026-12-09T06:02:00Z');
    expect(isDaytime({ utcOffsetSeconds: -21600 }, gdlMidnight)).toBe(false);
    expect(isDaytime({ timezone: 'America/Mexico_City' }, gdlMidnight)).toBe(false);
    // Guadalajara al mediodía: de día.
    expect(isDaytime({ utcOffsetSeconds: -21600 }, noon)).toBe(true);
    // Barcelona de madrugada con el teléfono en noche de México: el
    // instante 2026-12-09T03:57:00Z son las 21:57 en México y las
    // 04:57 en Barcelona; en los dos lados es de noche, pero a las
    // 11:00 UTC Madrid ya es mediodía y México sigue de madrugada.
    const bcnDawn = new Date('2026-12-09T03:57:00Z');
    expect(isDaytime({ timezone: 'Europe/Madrid' }, bcnDawn)).toBe(false);
    expect(isDaytime({ utcOffsetSeconds: 3600 }, bcnDawn)).toBe(false);
    const bcnNoon = new Date('2026-12-09T11:00:00Z');
    expect(isDaytime({ timezone: 'Europe/Madrid' }, bcnNoon)).toBe(true);
    expect(isDaytime({ utcOffsetSeconds: -21600 }, bcnNoon)).toBe(false);
  });

  it('el widget pide is_day, lo guarda y pinta el icono con isDaytime', () => {
    const widget = read('../components/home/WeatherWidget.jsx');
    expect(widget).toContain('is_day');
    expect(widget).toContain('isDaytime(');
    expect(widget).toContain('weatherCondition(weather.code, day)');
    // Caché vieja sin is_day: no vale, se vuelve a pedir.
    expect(widget).toContain('cached.data.isDay === 0 || cached.data.isDay === 1');
  });
});

describe('clima: línea de plan según el clima', () => {
  it('lluvia, llovizna o tormenta → bajo techo', () => {
    expect(weatherPlanKind(63, 22)).toBe('rain');
    expect(weatherPlanKind(51, 22)).toBe('rain');
    expect(weatherPlanKind(95, 22)).toBe('rain');
    expect(weatherPlanKind(80, 22)).toBe('rain');
  });

  it('calor ≥30° sin lluvia → terrazas y helados', () => {
    expect(weatherPlanKind(0, 30)).toBe('heat');
    expect(weatherPlanKind(2, 35)).toBe('heat');
  });

  it('frío <10° sin lluvia → algo caliente / bajo techo', () => {
    expect(weatherPlanKind(0, 9)).toBe('cold');
    expect(weatherPlanKind(0, 6)).toBe('cold');
    expect(weatherPlanKind(3, 0)).toBe('cold');
    expect(weatherPlanKind(0, -2)).toBe('cold');
  });

  it('10° ya no es frío: neutro (y 29° o menos sin lluvia → línea neutra)', () => {
    expect(weatherPlanKind(0, 10)).toBe('neutral');
    expect(weatherPlanKind(0, 29)).toBe('neutral');
    expect(weatherPlanKind(3, 18)).toBe('neutral');
    expect(weatherPlanKind(45, 12)).toBe('neutral');
  });

  it('la lluvia manda sobre el frío y sobre el calor', () => {
    expect(weatherPlanKind(63, 35)).toBe('rain');
    expect(weatherPlanKind(63, 5)).toBe('rain');
    expect(weatherPlanKind(95, 2)).toBe('rain');
  });
});

describe('clima: coordenadas de la ciudad activa', () => {
  const cities = [
    { slug: 'guadalajara', lat: 20.6767, lng: -103.3474 },
    { slug: 'tlaquepaque', lat: 20.6407, lng: -103.293 },
    { slug: 'madrid', lat: null, lng: null },
  ];

  it('usa las de la ciudad activa cuando las tiene', () => {
    expect(resolveWeatherCoords(cities, 'tlaquepaque')).toEqual({ lat: 20.6407, lng: -103.293 });
  });

  it('sin lat/lng en la activa, NO cae a Guadalajara en silencio: null', () => {
    // 8 dic 2026 (reporte de Jonathan, captura de Vancouver): Vancouver
    // no trae lat/lng en base y la caída a Guadalajara le pintaba 20°,
    // la temperatura de Guadalajara. La ciudad sin coords se resuelve
    // por geocoding en el widget (ver tests de abajo); aquí, null.
    expect(resolveWeatherCoords(cities, 'madrid')).toBeNull();
  });

  it('sin Guadalajara tampoco, devuelve null (widget oculto)', () => {
    expect(resolveWeatherCoords([{ slug: 'madrid', lat: null, lng: null }], 'madrid')).toBeNull();
    expect(resolveWeatherCoords([], 'guadalajara')).toBeNull();
  });
});

describe('clima: geocoding de ciudades sin lat/lng en base', () => {
  // Respuesta real de geocoding-api.open-meteo.com para «Vancouver»
  // (8 dic 2026): Canadá primero, EE. UU. después. El geocoding trae
  // `timezone`: es la fuente de la hora local para las ciudades que no
  // la traen en base (34 de 40).
  const vancouverResults = [
    { name: 'Vancouver', latitude: 49.24966, longitude: -123.11934, country_code: 'CA', timezone: 'America/Vancouver' },
    { name: 'Vancouver', latitude: 45.63873, longitude: -122.66149, country_code: 'US', timezone: 'America/Los_Angeles' },
  ];

  it('la URL es la de Open-Meteo Geocoding, sin llave, con el nombre codificado', () => {
    expect(geocodeCityUrl('Vancouver')).toBe(
      'https://geocoding-api.open-meteo.com/v1/search?name=Vancouver&count=5&language=es&format=json',
    );
    expect(geocodeCityUrl('San Pedro Garza García')).toContain('name=San%20Pedro%20Garza%20Garc%C3%ADa');
  });

  it('desambigua por country_code: Vancouver CA, no la de EE. UU.', () => {
    expect(pickGeocodeResult(vancouverResults, 'ca')).toEqual({ lat: 49.24966, lng: -123.11934, timezone: 'America/Vancouver' });
    expect(pickGeocodeResult(vancouverResults, 'CA')).toEqual({ lat: 49.24966, lng: -123.11934, timezone: 'America/Vancouver' });
    expect(pickGeocodeResult(vancouverResults, 'us')).toEqual({ lat: 45.63873, lng: -122.66149, timezone: 'America/Los_Angeles' });
  });

  it('sin coincidencia de país, toma el primer resultado; sin resultados, null', () => {
    expect(pickGeocodeResult(vancouverResults, 'mx')).toEqual({ lat: 49.24966, lng: -123.11934, timezone: 'America/Vancouver' });
    expect(pickGeocodeResult(vancouverResults, null)).toEqual({ lat: 49.24966, lng: -123.11934, timezone: 'America/Vancouver' });
    expect(pickGeocodeResult([], 'ca')).toBeNull();
    expect(pickGeocodeResult(null, 'ca')).toBeNull();
    expect(pickGeocodeResult([{ name: 'X' }], 'ca')).toBeNull();
  });

  it('sin timezone en el resultado, timezone null (no se inventa)', () => {
    expect(pickGeocodeResult([{ latitude: 49.24, longitude: -123.11, country_code: 'CA' }], 'ca'))
      .toEqual({ lat: 49.24, lng: -123.11, timezone: null });
  });

  it('la caché de coords geocodificadas es por slug y dura 30 días', () => {
    expect(geocodedCoordsCacheKey('vancouver')).toBe('citymap_weather_geo_vancouver');
    expect(geocodedCoordsCacheKey('Vancouver')).toBe('citymap_weather_geo_vancouver');
    expect(GEOCODED_COORDS_TTL_MS).toBe(30 * 24 * 60 * 60 * 1000);
    const now = 1_700_000_000_000;
    // Entrada vieja sin timezone: las coords valen, timezone null.
    expect(parseCachedGeocodedCoords(JSON.stringify({ lat: 49.24966, lng: -123.11934, at: now }), now))
      .toEqual({ lat: 49.24966, lng: -123.11934, timezone: null });
    // Con timezone guardada, vuelve con ella.
    expect(parseCachedGeocodedCoords(
      JSON.stringify({ lat: 49.24966, lng: -123.11934, timezone: 'America/Vancouver', at: now }), now,
    )).toEqual({ lat: 49.24966, lng: -123.11934, timezone: 'America/Vancouver' });
    // Vencida (31 días) y corrupta: null.
    expect(parseCachedGeocodedCoords(
      JSON.stringify({ lat: 49.24966, lng: -123.11934, at: now - 31 * 24 * 60 * 60 * 1000 }), now,
    )).toBeNull();
    expect(parseCachedGeocodedCoords('no-json', now)).toBeNull();
    expect(parseCachedGeocodedCoords(JSON.stringify({ lat: null, lng: -123.1, at: now }), now)).toBeNull();
    expect(parseCachedGeocodedCoords(null, now)).toBeNull();
  });

  it('el widget geocodifica cuando no hay coords en base y nunca usa las de Guadalajara', () => {
    const widget = read('../components/home/WeatherWidget.jsx');
    expect(widget).toContain('geocodeCityUrl(');
    expect(widget).toContain('pickGeocodeResult(');
    expect(widget).toContain('geocodedCoordsCacheKey(');
    expect(widget).toContain('parseCachedGeocodedCoords(');
    expect(widget).toContain('city.country_code');
    const lib = read('../lib/delDia.js');
    // resolveWeatherCoords ya no menciona Guadalajara: la caída murió.
    expect(lib.slice(lib.indexOf('export function resolveWeatherCoords'), lib.indexOf('// ─── Geocoding'))).not.toContain('guadalajara');
  });
});

describe('fechas: «hoy» en la zona horaria de la ciudad', () => {
  it('las 04:00 UTC son todavía el día anterior en Ciudad de México', () => {
    const d = new Date('2026-12-08T04:00:00Z');
    expect(todayInTimezone('America/Mexico_City', d)).toBe('2026-12-07');
    expect(todayInTimezone('UTC', d)).toBe('2026-12-08');
  });
});

describe('hora local de la ciudad (saludo y subtítulo, 8 dic 2026)', () => {
  // El instante del reporte de Jonathan: en su teléfono 21:57 CST del
  // 8 dic; en Barcelona 04:57 del 9 dic; en Vancouver 20:57 del 8 dic
  // (UTC-7 desde nov 2026, ver test de cityLocalParts).
  const instant = new Date('2026-12-09T03:57:00Z');

  it('cityLocalParts: mismo instante, hora distinta por ciudad', () => {
    // OJO Vancouver: desde nov 2026 BC ya no vuelve a PST y se queda en
    // UTC-7 todo el año (tzdata: 1 nov 2026 09:00 UT → MST, -25200; lo
    // confirman el `date` del sistema, Node y Open-Meteo en vivo).
    expect(cityLocalParts('Europe/Madrid', instant)).toEqual({ hour: 4, weekday: 3, dayOfYear: 343 });
    expect(cityLocalParts('America/Mexico_City', instant)).toEqual({ hour: 21, weekday: 2, dayOfYear: 342 });
    expect(cityLocalParts('America/Vancouver', instant)).toEqual({ hour: 20, weekday: 2, dayOfYear: 342 });
  });

  it('localPartsFromOffset: UTC + offset, sin nombre IANA', () => {
    expect(localPartsFromOffset(3600, instant)).toEqual({ hour: 4, weekday: 3, dayOfYear: 343 });
    expect(localPartsFromOffset(-21600, instant)).toEqual({ hour: 21, weekday: 2, dayOfYear: 342 });
    expect(localPartsFromOffset(-25200, instant)).toEqual({ hour: 20, weekday: 2, dayOfYear: 342 });
  });

  it('resolveCityLocalParts: la zona IANA manda sobre el offset; sin nada, el dispositivo', () => {
    expect(resolveCityLocalParts({ timezone: 'Europe/Madrid', utcOffsetSeconds: -21600 }, instant))
      .toEqual({ hour: 4, weekday: 3, dayOfYear: 343 });
    expect(resolveCityLocalParts({ utcOffsetSeconds: 3600 }, instant))
      .toEqual({ hour: 4, weekday: 3, dayOfYear: 343 });
    const device = resolveCityLocalParts({}, instant);
    expect(device).toEqual(deviceLocalParts(instant));
    expect(resolveCityLocalParts(undefined, instant)).toEqual(deviceLocalParts(instant));
  });

  it('zona inválida o ausente: cae a la hora del dispositivo, sin lanzar', () => {
    expect(cityLocalParts('Zona/NoExiste', instant)).toEqual(deviceLocalParts(instant));
    expect(cityLocalParts('', instant)).toEqual(deviceLocalParts(instant));
    expect(cityLocalParts(null, instant)).toEqual(deviceLocalParts(instant));
    expect(localPartsFromOffset(null, instant)).toEqual(deviceLocalParts(instant));
    expect(localPartsFromOffset(undefined, instant)).toEqual(deviceLocalParts(instant));
  });

  it('deviceLocalParts coincide con los métodos del Date', () => {
    expect(deviceLocalParts(instant).hour).toBe(instant.getHours());
    expect(deviceLocalParts(instant).weekday).toBe(instant.getDay());
  });
});

describe('menú del día: filtro por fecha de hoy', () => {
  it('solo las filas con date = hoy', () => {
    const rows = [
      { id: 1, date: '2026-12-08', title: 'Birria' },
      { id: 2, date: '2026-12-07', title: 'Pozole' },
      { id: 3, date: '2026-12-08', title: 'Tacos' },
      null,
    ];
    expect(filterTodaySpecials(rows, '2026-12-08').map((r) => r.id)).toEqual([1, 3]);
    expect(filterTodaySpecials(null, '2026-12-08')).toEqual([]);
  });

  it('solo pro/elite/fideliza son plan de pago', () => {
    expect(isPaidPlan('pro')).toBe(true);
    expect(isPaidPlan('elite')).toBe(true);
    expect(isPaidPlan('fideliza')).toBe(true);
    expect(isPaidPlan('free')).toBe(false);
    expect(isPaidPlan('menu')).toBe(false);
    expect(isPaidPlan('destacado')).toBe(false);
    expect(isPaidPlan('premium')).toBe(false);
    expect(isPaidPlan(undefined)).toBe(false);
  });
});

describe('lo más buscado: normalización de consultas', () => {
  it('minúsculas, sin espacios de más, sin extremos', () => {
    expect(normalizeQuery('  Tacos   al   Pastor ')).toBe('tacos al pastor');
    expect(normalizeQuery('PIZZA')).toBe('pizza');
    expect(normalizeQuery('  ')).toBe('');
    expect(normalizeQuery(null)).toBe('');
    expect(normalizeQuery('café\tdel\ncentro')).toBe('café del centro');
  });

  it('deduplicado: misma consulta en corto plazo = una sola fila', () => {
    const now = 1_000_000;
    expect(shouldLogQuery('tacos', null, now)).toBe(true);
    expect(shouldLogQuery('tacos', { query: 'tacos', at: now - 1000 }, now)).toBe(false);
    expect(shouldLogQuery('tacos', { query: 'tacos', at: now - SEARCH_LOG_DEDUPE_MS }, now)).toBe(true);
    expect(shouldLogQuery('pizza', { query: 'tacos', at: now - 1000 }, now)).toBe(true);
  });

  it('menos de 2 caracteres nunca se registra', () => {
    expect(shouldLogQuery('a', null, 1000)).toBe(false);
    expect(shouldLogQuery('', null, 1000)).toBe(false);
    expect(shouldLogQuery('ta', null, 1000)).toBe(true);
  });
});

describe('lo más buscado: agregación top 5 del día', () => {
  const TZ = 'America/Mexico_City';
  const TODAY = '2026-12-08';
  // 2026-12-08 02:00 UTC = 2026-12-07 20:00 en CDMX (día anterior).
  const rows = [
    { query: 'Tacos', created_at: '2026-12-08T15:00:00Z' },
    { query: ' tacos ', created_at: '2026-12-08T16:00:00Z' },
    { query: 'TACOS', created_at: '2026-12-08T17:00:00Z' },
    { query: 'pizza', created_at: '2026-12-08T15:30:00Z' },
    { query: 'pizza', created_at: '2026-12-08T16:30:00Z' },
    { query: 'sushi', created_at: '2026-12-08T15:00:00Z' },
    { query: 'café', created_at: '2026-12-08T15:00:00Z' },
    { query: 'mariscos', created_at: '2026-12-08T15:00:00Z' },
    { query: 'helados', created_at: '2026-12-08T15:00:00Z' },
    { query: 'ramen', created_at: '2026-12-08T15:00:00Z' },
    { query: 'tacos', created_at: '2026-12-08T02:00:00Z' }, // día anterior en CDMX
    { query: 'a', created_at: '2026-12-08T15:00:00Z' }, // < 2 caracteres
  ];

  it('cuenta por consulta normalizada y solo del día (en la zona de la ciudad)', () => {
    const top = topSearches(rows, { today: TODAY, timezone: TZ, limit: 5 });
    expect(top[0]).toEqual({ query: 'tacos', count: 3 });
    expect(top[1]).toEqual({ query: 'pizza', count: 2 });
    expect(top).toHaveLength(5);
    expect(top.map((t) => t.query)).not.toContain('a');
  });

  it('el empate se desempata por orden alfabético', () => {
    const top = topSearches(rows, { today: TODAY, timezone: TZ, limit: 5 });
    expect(top.slice(2).map((t) => t.query)).toEqual(['café', 'helados', 'mariscos']);
  });

  it('sin filas de hoy, lista vacía (la sección se oculta)', () => {
    expect(topSearches(rows, { today: '2026-12-09', timezone: TZ })).toEqual([]);
    expect(topSearches([], { today: TODAY, timezone: TZ })).toEqual([]);
  });
});

describe('cableado «del día» en el inicio y el admin', () => {
  it('HomeView monta menú del día y lo más buscado bajo el hero, solo en explorar y sin búsqueda', () => {
    const src = read('../views/HomeView.jsx');
    expect(src).toContain('DailySpecialsSection');
    expect(src).toContain('TopSearchesSection');
    expect(src).toContain('<DailySpecialsSection activeCity={activeCity}');
    expect(src).toContain('<TopSearchesSection activeCity={activeCity}');
    expect(src).toContain('onSelect={(q) => setSearch(q)}');
  });

  it('clima opción A (8 dic 2026): el hero monta el widget mínimo arriba del buscador; HomeView ya no lo monta', () => {
    const view = read('../views/HomeView.jsx');
    expect(view).not.toContain('WeatherWidget');
    const hero = read('../components/home/HomeHero.jsx');
    expect(hero).toContain('<WeatherWidget cities={cities} activeCity={activeCity} dark={dark} hasBg={hasBg} T={T} onWeather={onWeather} onCityClock={onCityClock} />');
    // Entre el subtítulo y el buscador: después del mensaje de contexto y
    // antes de la fila del buscador.
    expect(hero.indexOf('contextMessage')).toBeLessThan(hero.indexOf('<WeatherWidget'));
    expect(hero.indexOf('<WeatherWidget')).toBeLessThan(hero.indexOf('hero-search-magic-container'));
  });

  it('el widget mínimo solo pinta emoji + grados, centrado, sin tarjeta ni línea de plan', () => {
    const widget = read('../components/home/WeatherWidget.jsx');
    expect(widget).toContain('data-testid="weather-widget"');
    expect(widget).toContain("textAlign: 'center'");
    expect(widget).toContain('{condition.icon}');
    expect(widget).toContain('{temp}');
    // La condición solo vive en el aria-label (lector de pantalla).
    expect(widget).toContain('aria-label={`${temp}, ${condition.label}`}');
    // Sin tarjeta ni plan: nada de esto existe en la variante mínima.
    expect(widget).not.toContain('PLAN_LINES');
    expect(widget).not.toContain('weatherPlanKind');
    expect(widget).not.toContain('borderRadius: 16');
    expect(widget).not.toContain('home_clima_');
    // El fetch y la caché no cambian.
    expect(widget).toContain('openMeteoUrl(coords.lat, coords.lng)');
    expect(widget).toContain('WEATHER_CACHE_TTL_MS');
    expect(widget).toContain('if (!coords || !weather) return null;');
    // El widget reporta el clima y la hora local al héroe (8 dic 2026):
    // la zona geocodificada y el utc_offset_seconds del forecast.
    expect(widget).toContain('onWeather?.(current)');
    expect(widget).toContain('onCityClock?.({ timezone: coords.timezone })');
    expect(widget).toContain('onCityClock?.({ utcOffsetSeconds: offset })');
    expect(widget).toContain('utc_offset_seconds');
  });

  it('el hero pasa la ciudad activa al buscador para registrar la búsqueda', () => {
    const hero = read('../components/home/HomeHero.jsx');
    expect(hero).toContain('citySlug={activeCity}');
    const bar = read('../components/home/DebouncedSearchBar.jsx');
    expect(bar).toContain('logSearchQuery(localSearch, citySlug)');
    expect(bar).toContain('logSearchQuery(value, citySlug)');
  });

  it('el muro no registra búsquedas (sin ciudad activa)', () => {
    const wall = read('../views/GlobalHomeView.jsx');
    expect(wall).not.toContain('citySlug=');
  });

  it('la pestaña de negocios del admin monta el formulario del menú del día', () => {
    const biz = read('../components/admin/AdminBizTab.jsx');
    expect(biz).toContain("import DailySpecialForm from './DailySpecialForm.jsx';");
    expect(biz).toContain('<DailySpecialForm data={data} onToast={onToast} />');
    const form = read('../components/admin/DailySpecialForm.jsx');
    expect(form).toContain('sb.post(\'daily_specials\'');
    expect(form).toContain('isPaidPlan(b.plan)');
    expect(form).toContain('if (!res || !res[0])');
  });

  it('las secciones se ocultan solas si la tabla no existe (catch → lista vacía)', () => {
    const specials = read('../components/home/DailySpecialsSection.jsx');
    expect(specials).toContain('.catch(() => {');
    expect(specials).toContain('if (!specials || specials.length === 0) return null;');
    const top = read('../components/home/TopSearchesSection.jsx');
    expect(top).toContain('.catch(() => {');
    expect(top).toContain('if (!items || items.length === 0) return null;');
  });
});

// Registro real (fire-and-forget con deduplicado) — sb mockeado.
vi.mock('../lib/supabase.js', () => ({
  sb: {
    post: vi.fn(() => Promise.resolve([{}])),
    get: vi.fn(() => Promise.resolve([])),
    del: vi.fn(() => Promise.resolve(true)),
  },
}));
import { sb } from '../lib/supabase.js';
import { logSearchQuery, _resetSearchLogForTests } from '../lib/searchLog.js';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import DailySpecialForm from '../components/admin/DailySpecialForm.jsx';

describe('registro de búsquedas (search_logs)', () => {
  beforeEach(() => {
    _resetSearchLogForTests();
    vi.mocked(sb.post).mockClear();
    vi.mocked(sb.post).mockImplementation(() => Promise.resolve([{}]));
  });

  it('una búsqueda enviada genera una fila', () => {
    expect(logSearchQuery('Tacos', 'guadalajara')).toBe(true);
    expect(sb.post).toHaveBeenCalledTimes(1);
    expect(sb.post).toHaveBeenCalledWith('search_logs', {
      query: 'tacos',
      city_slug: 'guadalajara',
    });
  });

  it('repetir la misma consulta enseguida no genera otra fila', () => {
    logSearchQuery('Tacos', 'guadalajara');
    expect(logSearchQuery('tacos', 'guadalajara')).toBe(false);
    expect(logSearchQuery('  TACOS  ', 'guadalajara')).toBe(false);
    expect(sb.post).toHaveBeenCalledTimes(1);
  });

  it('otra consulta sí genera fila; de 1 carácter no; sin ciudad no', () => {
    logSearchQuery('tacos', 'guadalajara');
    expect(logSearchQuery('pizza', 'guadalajara')).toBe(true);
    expect(logSearchQuery('a', 'guadalajara')).toBe(false);
    expect(logSearchQuery('sushi', null)).toBe(false);
    expect(sb.post).toHaveBeenCalledTimes(2);
  });

  it('si el POST falla, no lanza (la búsqueda no se bloquea)', async () => {
    vi.mocked(sb.post).mockImplementation(() => Promise.reject(new Error('tabla no existe')));
    expect(() => logSearchQuery('tacos', 'guadalajara')).not.toThrow();
    // Se marca como registrada aunque falle: no se reintenta en bucle.
    expect(logSearchQuery('tacos', 'guadalajara')).toBe(false);
  });
});

describe('formulario del menú del día en el admin', () => {
  const data = {
    biz: [
      { id: 'b1', name: 'SSAM Comida Coreana', plan: 'fideliza', status: 'approved' },
      { id: 'b2', name: 'Qin Chapultepec', plan: 'pro', status: 'approved' },
      { id: 'b3', name: 'Taquería Gratis', plan: 'free', status: 'approved' },
      { id: 'b4', name: 'Pendiente Pago', plan: 'elite', status: 'pending' },
    ],
  };

  it('lista solo negocios con plan de pago y aprobados', () => {
    const html = renderToStaticMarkup(
      React.createElement(DailySpecialForm, { data, onToast: () => {} }),
    );
    expect(html).toContain('Menú del día');
    expect(html).toContain('SSAM Comida Coreana');
    expect(html).toContain('Qin Chapultepec');
    expect(html).not.toContain('Taquería Gratis');
    expect(html).not.toContain('Pendiente Pago');
    expect(html).toContain('Platillo');
    expect(html).toContain('Guardar especial de hoy');
  });
});
