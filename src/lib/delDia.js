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

export function weatherCondition(code) {
  if (code === null || code === undefined) return WEATHER_UNKNOWN;
  return WEATHER_CONDITIONS[Number(code)] || WEATHER_UNKNOWN;
}

// Una línea de plan según el clima: lluvia → bajo techo; calor ≥30° →
// terrazas y helados; si no, neutra. La lluvia manda sobre el calor.
export function weatherPlanKind(code, tempC) {
  const { kind } = weatherCondition(code);
  if (kind === 'rain' || kind === 'drizzle' || kind === 'storm') return 'rain';
  if (typeof tempC === 'number' && tempC >= 30) return 'heat';
  return 'neutral';
}

export function openMeteoUrl(lat, lng) {
  return `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code&timezone=America/Mexico_City`;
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
// primero; sin resultados, null. Nunca inventa coordenadas.
export function pickGeocodeResult(results, countryCode) {
  if (!Array.isArray(results) || results.length === 0) return null;
  const cc = String(countryCode || '').toLowerCase();
  const match =
    (cc && results.find((r) => String(r.country_code || '').toLowerCase() === cc)) ||
    results[0];
  const lat = parseFloat(match.latitude);
  const lng = parseFloat(match.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

// Caché en localStorage de las coords geocodificadas por ciudad: las
// coordenadas no cambian, 30 días bastan (la caché del clima sigue en
// 30 min, por coordenadas).
export const GEOCODED_COORDS_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function geocodedCoordsCacheKey(citySlug) {
  return `citymap_weather_geo_${String(citySlug || '').toLowerCase()}`;
}

// Lee una entrada de esa caché (`{ lat, lng, at }` en JSON): coords
// válidas y dentro del TTL, o null (ausente, corrupta o vencida).
export function parseCachedGeocodedCoords(raw, nowMs = Date.now()) {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const lat = parseFloat(parsed.lat);
    const lng = parseFloat(parsed.lng);
    const at = Number(parsed.at);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (!Number.isFinite(at) || nowMs - at > GEOCODED_COORDS_TTL_MS) return null;
    return { lat, lng };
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
