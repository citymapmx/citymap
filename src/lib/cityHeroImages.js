// Foto de fondo (héroe) de la ciudad en el inicio.
//
// Sin foto de respaldo (14 dic 2026, Jonathan borró la foto de Tepic
// en Admin y en el inicio salía otra foto de la catedral): el héroe
// SOLO puede salir de `cities.bg_image` de la propia ciudad. Antes
// había un snapshot fijo slug → archivo (<slug>-bg[-v2].webp, rapidez
// H9 del 10 dic) que cubría el arranque sin fila y, combinado con
// `bg_image || snapshot`, resucitaba para siempre la foto borrada.
// La #745 quitó Tepic del snapshot y resolvió bg_image null con la
// fila conocida, pero el snapshot seguía vivo para las demás
// ciudades: en frío (sin fila todavía, caché limpia o cities caído)
// una foto borrada en Admin volvía a salir hasta que llegaba la
// oleada, y si la oleada fallaba se quedaba. Ahora no hay snapshot:
// sin fila o con bg_image null/vacío no hay foto, y nunca se toma la
// de la ciudad agrupada (Tepic/Xalisco) ni ninguna otra. La precarga
// del héroe sigue existiendo (heroPreload.js): se dispara en cuanto
// `cities` llega de red o de la caché local, que es el mismo momento
// en que el héroe puede pintar con dato real.

// Foto del héroe que manda en el inicio: la de la fila de la ciudad
// activa, tal cual. null si la fila aún no se conoce o si su
// bg_image es null/vacío (foto borrada en Admin = sin foto).
export function resolveCityHeroImage(cities, slug) {
  if (!slug || typeof slug !== 'string' || !Array.isArray(cities)) return null;
  const row = cities.find((c) => c?.slug === slug);
  const bg = row?.bg_image;
  return typeof bg === 'string' && bg.trim() ? bg : null;
}

// Sincroniza la foto de una ciudad en las cachés locales de ciudad
// (cg_data_<slug>_v5, campo `ci` = lista de ciudades guardada). Al
// abrir la app, loadData restaura `ci` y pinta el inicio desde ahí
// antes de revalidar: si Admin borra/sube una foto y la caché local
// no se toca, al reabrir la foto vieja reaparece hasta que llega la
// oleada (y se queda si la red falla). Se actualizan todas las
// cachés de ciudad que traigan `ci`, sin tocar su sello savedAt
// (no se les alarga el TTL de 72 h). Devuelve cuántas cachés cambió.
export function syncCityPhotoInLocalCaches(storage, cityId, bgImage) {
  if (!storage || !cityId) return 0;
  let changed = 0;
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || !/^cg_data_.+_v5$/.test(key)) continue;
      let cache;
      try { cache = JSON.parse(storage.getItem(key) || 'null'); } catch { continue; }
      if (!cache || !Array.isArray(cache.ci)) continue;
      if (!cache.ci.some((c) => c?.id === cityId && c.bg_image !== bgImage)) continue;
      cache.ci = cache.ci.map((c) => (c?.id === cityId ? { ...c, bg_image: bgImage } : c));
      storage.setItem(key, JSON.stringify(cache));
      changed++;
    }
  } catch { /* Storage opcional: la red revalida igual al abrir. */ }
  return changed;
}

// Igual que arriba pero con la lista fresca completa de ciudades
// (refreshCities): deja el `ci` de cada caché local como vino de
// base, para que una foto borrada desde otro dispositivo tampoco
// repinte al reabrir si la revalidación tarda o falla. No toca
// savedAt. Devuelve cuántas cachés cambió.
export function writeCitiesToLocalCaches(storage, cities) {
  if (!storage || !Array.isArray(cities) || cities.length === 0) return 0;
  let changed = 0;
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || !/^cg_data_.+_v5$/.test(key)) continue;
      let cache;
      try { cache = JSON.parse(storage.getItem(key) || 'null'); } catch { continue; }
      if (!cache || !Array.isArray(cache.ci)) continue;
      if (JSON.stringify(cache.ci) === JSON.stringify(cities)) continue;
      cache.ci = cities;
      storage.setItem(key, JSON.stringify(cache));
      changed++;
    }
  } catch { /* Storage opcional: la red revalida igual al abrir. */ }
  return changed;
}
