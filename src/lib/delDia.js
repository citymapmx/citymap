// «Del día» (8 dic 2026, ideas 1, 4 y 7): clima, menú del día y lo más
// buscado hoy. Solo funciones puras y constantes, sin red ni React, para
// poder probarlas sin montar el inicio.

export const PAID_PLANS = ['pro', 'elite', 'fideliza'];

export function isPaidPlan(plan) {
  return PAID_PLANS.includes(plan);
}

// ─── Clima (Open-Meteo, códigos WMO) ────────────────────────────────────────
// Etiqueta corta en español + icono + tipo genérico (para la línea de plan).
export const WEATHER_CONDITIONS = {
  0: { label: 'Despejado', icon: '☀️', kind: 'clear' },
  1: { label: 'Mayormente despejado', icon: '🌤️', kind: 'clear' },
  2: { label: 'Parcialmente nublado', icon: '⛅', kind: 'cloud' },
  3: { label: 'Nublado', icon: '☁️', kind: 'cloud' },
  45: { label: 'Niebla', icon: '🌫️', kind: 'fog' },
  48: { label: 'Niebla', icon: '🌫️', kind: 'fog' },
  51: { label: 'Llovizna', icon: '🌦️', kind: 'drizzle' },
  53: { label: 'Llovizna', icon: '🌦️', kind: 'drizzle' },
  55: { label: 'Llovizna', icon: '🌦️', kind: 'drizzle' },
  56: { label: 'Llovizna helada', icon: '🌦️', kind: 'drizzle' },
  57: { label: 'Llovizna helada', icon: '🌦️', kind: 'drizzle' },
  61: { label: 'Lluvia ligera', icon: '🌧️', kind: 'rain' },
  63: { label: 'Lluvia', icon: '🌧️', kind: 'rain' },
  65: { label: 'Lluvia fuerte', icon: '🌧️', kind: 'rain' },
  66: { label: 'Lluvia helada', icon: '🌧️', kind: 'rain' },
  67: { label: 'Lluvia helada', icon: '🌧️', kind: 'rain' },
  71: { label: 'Nieve ligera', icon: '🌨️', kind: 'snow' },
  73: { label: 'Nieve', icon: '🌨️', kind: 'snow' },
  75: { label: 'Nieve fuerte', icon: '🌨️', kind: 'snow' },
  77: { label: 'Granizo', icon: '🌨️', kind: 'snow' },
  80: { label: 'Chubascos', icon: '🌧️', kind: 'rain' },
  81: { label: 'Chubascos', icon: '🌧️', kind: 'rain' },
  82: { label: 'Chubascos fuertes', icon: '🌧️', kind: 'rain' },
  85: { label: 'Chubascos de nieve', icon: '🌨️', kind: 'snow' },
  86: { label: 'Chubascos de nieve', icon: '🌨️', kind: 'snow' },
  95: { label: 'Tormenta', icon: '⛈️', kind: 'storm' },
  96: { label: 'Tormenta con granizo', icon: '⛈️', kind: 'storm' },
  99: { label: 'Tormenta con granizo', icon: '⛈️', kind: 'storm' },
};

const WEATHER_UNKNOWN = { label: 'Clima no disponible', icon: '🌡️', kind: 'unknown' };

// Iconos de noche (9 dic 2026, reporte de Jonathan: a medianoche el
// clima mostraba un sol). De día el icono lleva sol; de noche, luna:
// despejado / mayormente despejado / parcialmente nublado → 🌙, y la
// llovizna (🌦️, sol tras la nube de lluvia) → 🌧️. Nublado, niebla,
// lluvia, nieve y tormenta no llevan sol y quedan igual de día y de
// noche. La etiqueta no cambia: «Despejado» vale de día y de noche.
const NIGHT_ICON_BY_CODE = {
  0: '🌙',
  1: '🌙',
  2: '🌙',
  51: '🌧️',
  53: '🌧️',
  55: '🌧️',
  56: '🌧️',
  57: '🌧️',
};

export function weatherCondition(code, isDay = true) {
  if (code === null || code === undefined) return WEATHER_UNKNOWN;
  const cond = WEATHER_CONDITIONS[Number(code)] || WEATHER_UNKNOWN;
  const night = isDay === 0 || isDay === false;
  const nightIcon = night ? NIGHT_ICON_BY_CODE[Number(code)] : null;
  return nightIcon ? { ...cond, icon: nightIcon } : cond;
}

// Día o noche en la CIUDAD que se muestra, no en el teléfono (9 dic
// 2026). Fuente principal: `is_day` del forecast (Open-Meteo lo calcula
// con el amanecer y el atardecer del lugar, con timezone=auto). Sin
// `is_day` (respuesta vieja), la hora local de la ciudad por la cadena
// de la #636: de 6:00 a 19:00 es de día.
export function isDaytime({ isDay, timezone, utcOffsetSeconds } = {}, now = new Date()) {
  if (isDay === 1 || isDay === true) return true;
  if (isDay === 0 || isDay === false) return false;
  const { hour } = resolveCityLocalParts({ timezone, utcOffsetSeconds }, now);
  return hour >= 6 && hour < 19;
}

// Una línea de plan según el clima: lluvia → bajo techo; frío <10° →
// algo caliente / bajo techo; calor ≥30° → terrazas y helados; si no,
// neutra. La lluvia manda sobre el frío y el calor.
export function weatherPlanKind(code, tempC) {
  const { kind } = weatherCondition(code);
  if (kind === 'rain' || kind === 'drizzle' || kind === 'storm') return 'rain';
  if (typeof tempC === 'number' && tempC < 10) return 'cold';
  if (typeof tempC === 'number' && tempC >= 30) return 'heat';
  return 'neutral';
}

export function openMeteoUrl(lat, lng) {
  // timezone=auto: el «current» viene en la hora local de la ciudad y
  // la respuesta trae utc_offset_seconds. El America/Mexico_City fijo
  // estaba mal para cualquier ciudad fuera de México (8 dic 2026).
  // is_day (9 dic 2026): 1 de día, 0 de noche, en la hora local de la
  // ciudad — sin él, a medianoche el icono era un sol.
  return `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code,is_day&timezone=auto`;
}

export const WEATHER_CACHE_TTL_MS = 30 * 60 * 1000;

export function weatherCacheKey(lat, lng) {
  return `citymap_weather_${Number(lat).toFixed(2)}_${Number(lng).toFixed(2)}`;
}

// Coordenadas de la ciudad activa (del store `cities`). Si la ciudad no
// tiene lat/lng (10 de 40 en base, entre ellas Vancouver), devuelve null:
// NUNCA cae a Guadalajara en silencio (8 dic 2026, reporte de Jonathan:
// Vancouver mostraba 20°, la temperatura de Guadalajara). Esas ciudades
// se resuelven por geocoding (Open-Meteo, gratis y sin llave) en el
// widget; aquí solo se resuelve lo que la base ya trae.
export function resolveWeatherCoords(cities, activeCitySlug) {
  const list = Array.isArray(cities) ? cities : [];
  const toCoords = (c) => {
    if (!c) return null;
    const lat = parseFloat(c.lat);
    const lng = parseFloat(c.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat, lng };
  };
  return toCoords(list.find((c) => c.slug === activeCitySlug)) || null;
}

// ─── Geocoding (ciudades sin lat/lng en base) ──────────────────────────────
// Open-Meteo Geocoding API, gratis y sin llave. `count=5` para poder
// desambiguar por país (hay un Vancouver en Canadá y otro en EE. UU.).
export function geocodeCityUrl(name) {
  return `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=5&language=es&format=json`;
}

// Elige el resultado del geocoding: primero el que coincida con el
// country_code de la ciudad (ca, us, es…); si ninguno coincide, el
// primero; sin resultados, null. Nunca inventa coordenadas. Devuelve
// también la zona horaria IANA del resultado (el geocoding la trae):
// es la fuente de la hora local para las ciudades que no la traen en
// base (34 de 40, entre ellas Barcelona y Vancouver).
export function pickGeocodeResult(results, countryCode) {
  if (!Array.isArray(results) || results.length === 0) return null;
  const cc = String(countryCode || '').toLowerCase();
  const match =
    (cc && results.find((r) => String(r.country_code || '').toLowerCase() === cc)) ||
    results[0];
  const lat = parseFloat(match.latitude);
  const lng = parseFloat(match.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const timezone = String(match.timezone || '').trim() || null;
  return { lat, lng, timezone };
}

// Caché en localStorage de las coords geocodificadas por ciudad: las
// coordenadas no cambian, 30 días bastan (la caché del clima sigue en
// 30 min, por coordenadas).
export const GEOCODED_COORDS_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function geocodedCoordsCacheKey(citySlug) {
  return `citymap_weather_geo_${String(citySlug || '').toLowerCase()}`;
}

// Lee una entrada de esa caché (`{ lat, lng, timezone, at }` en JSON):
// coords válidas y dentro del TTL, o null (ausente, corrupta o vencida).
// `timezone` es null en las entradas viejas (de antes de guardar la zona
// horaria): las coords siguen valiendo, la hora local sale entonces del
// utc_offset_seconds del forecast.
export function parseCachedGeocodedCoords(raw, nowMs = Date.now()) {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const lat = parseFloat(parsed.lat);
    const lng = parseFloat(parsed.lng);
    const at = Number(parsed.at);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (!Number.isFinite(at) || nowMs - at > GEOCODED_COORDS_TTL_MS) return null;
    const timezone = String(parsed.timezone || '').trim() || null;
    return { lat, lng, timezone };
  } catch {
    return null;
  }
}

// ─── Fechas («hoy» en la zona horaria de la ciudad) ─────────────────────────
export function todayInTimezone(timezone, now = new Date()) {
  const tz = timezone || 'America/Mexico_City';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

// ─── Hora local de la ciudad (saludo y subtítulo) ───────────────────────────
// El saludo y el subtítulo usan la hora de la CIUDAD que se muestra, no
// la del teléfono (8 dic 2026, reporte de Jonathan: en Barcelona eran
// las 5:00 de la mañana y el subtítulo hablaba de cena). Las tres
// funciones devuelven { hour (0–23), weekday (0=domingo…6=sábado),
// dayOfYear (1–366) } para que la rotación por día también sea la del
// día local de la ciudad, no la del dispositivo.
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Partes locales del dispositivo (respaldo cuando no hay zona horaria).
export function deviceLocalParts(now = new Date()) {
  const start = new Date(now.getFullYear(), 0, 0);
  return {
    hour: now.getHours(),
    weekday: now.getDay(),
    dayOfYear: Math.floor((now - start) / 86400000),
  };
}

// Partes locales en una zona horaria IANA (de `cities.timezone` o del
// geocoding). Sin zona o con zona inválida, las del dispositivo.
export function cityLocalParts(timezone, now = new Date()) {
  const tz = String(timezone || '').trim();
  if (!tz) return deviceLocalParts(now);
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour: 'numeric',
      hourCycle: 'h23',
      weekday: 'short',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    });
    const parts = {};
    for (const p of fmt.formatToParts(now)) parts[p.type] = p.value;
    const year = Number(parts.year);
    const month = Number(parts.month);
    const day = Number(parts.day);
    const dayOfYear =
      Math.floor((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / 86400000) + 1;
    return {
      hour: Number(parts.hour),
      weekday: WEEKDAY_SHORT.indexOf(parts.weekday),
      dayOfYear,
    };
  } catch {
    return deviceLocalParts(now);
  }
}

// Partes locales desde un desplazamiento UTC en segundos (el forecast
// con timezone=auto devuelve utc_offset_seconds): la hora local es
// UTC + offset. El offset es el vigente al pedir el clima (caché 30
// min), así que el cambio de horario no se queda viejo.
export function localPartsFromOffset(offsetSeconds, now = new Date()) {
  if (!Number.isFinite(offsetSeconds)) return deviceLocalParts(now);
  const shifted = new Date(now.getTime() + offsetSeconds * 1000);
  const start = Date.UTC(shifted.getUTCFullYear(), 0, 0);
  return {
    hour: shifted.getUTCHours(),
    weekday: shifted.getUTCDay(),
    dayOfYear: Math.floor((shifted.getTime() - start) / 86400000),
  };
}

// Resolución en orden: zona horaria IANA (base o geocoding) → offset UTC
// del forecast → hora del dispositivo. El saludo NO espera al fetch del
// clima: la zona geocodificada vive 30 días en caché, así que en la
// segunda visita la hora ya es la de la ciudad desde el primer pintado.
export function resolveCityLocalParts({ timezone, utcOffsetSeconds } = {}, now = new Date()) {
  if (String(timezone || '').trim()) return cityLocalParts(timezone, now);
  if (Number.isFinite(utcOffsetSeconds)) return localPartsFromOffset(utcOffsetSeconds, now);
  return deviceLocalParts(now);
}

// ─── Menú del día ───────────────────────────────────────────────────────────
export function filterTodaySpecials(rows, today) {
  if (!Array.isArray(rows)) return [];
  return rows.filter((r) => r && r.date === today);
}

// ─── Lo más buscado hoy ─────────────────────────────────────────────────────
export function normalizeQuery(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// Deduplicado: misma consulta normalizada en corto plazo = una sola fila.
// `last` es { query, at } (ms) o null. Ventana de 5 minutos.
export const SEARCH_LOG_DEDUPE_MS = 5 * 60 * 1000;

export function shouldLogQuery(normalized, last, nowMs, windowMs = SEARCH_LOG_DEDUPE_MS) {
  if (!normalized || normalized.length < 2) return false;
  if (!last) return true;
  if (last.query !== normalized) return true;
  return nowMs - last.at >= windowMs;
}

// Top N consultas de hoy en la ciudad: cuenta por `query` normalizada.
// `rows` son filas de search_logs ({ query, created_at }); `today` es la
// fecha YYYY-MM-DD en la zona horaria de la ciudad.
export function topSearches(rows, { today, timezone, limit = 5 } = {}) {
  if (!Array.isArray(rows) || !today) return [];
  const counts = new Map();
  for (const row of rows) {
    if (!row || !row.created_at) continue;
    const day = todayInTimezone(timezone, new Date(row.created_at));
    if (day !== today) continue;
    const q = normalizeQuery(row.query);
    if (q.length < 2) continue;
    counts.set(q, (counts.get(q) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([query, count]) => ({ query, count }))
    .sort((a, b) => b.count - a.count || a.query.localeCompare(b.query))
    .slice(0, limit);
}
