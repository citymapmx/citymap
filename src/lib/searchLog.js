// Registro de búsquedas para «Lo más buscado hoy» (8 dic 2026).
// Una fila por búsqueda enviada (no por cada tecla): el log se llama donde
// se confirma la búsqueda (debounce + Enter de DebouncedSearchBar), solo
// consultas de ≥2 caracteres y con deduplicado en corto plazo (misma
// consulta normalizada = una sola fila). Fire-and-forget: si el log falla
// (tabla aún sin crear, sin internet), la búsqueda sigue igual.
import { sb } from './supabase.js';
import { normalizeQuery, shouldLogQuery } from './delDia.js';

let lastLogged = null;

export function logSearchQuery(rawQuery, citySlug) {
  if (!citySlug) return false;
  const query = normalizeQuery(rawQuery);
  const now = Date.now();
  if (!shouldLogQuery(query, lastLogged, now)) return false;
  lastLogged = { query, at: now };
  sb.post('search_logs', { query, city_slug: citySlug }).catch(() => {});
  return true;
}

// Solo para tests.
export function _resetSearchLogForTests() {
  lastLogged = null;
}
