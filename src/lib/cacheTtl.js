// TTL de la caché local (13 dic 2026, opción A de Jonathan: «que se
// quede la información»). Antes el fast-path del splash y los precios
// del carrusel vencían a medianoche: la caché completa de ayer se
// restauraba en memoria pero la app esperaba la red como si no
// hubiera nada guardado. Ahora la caché vale 72 h desde que se
// guardó (timestamp `savedAt`) y se pinta tal cual al abrir,
// refrescando por detrás (stale-while-revalidate). Pasado el TTL no
// se pinta como lista: el arranque espera a la red como en frío,
// aunque los datos restaurados sigan en memoria como respaldo si la
// red falla.
//
// Compatibilidad: las cachés guardadas antes de este cambio solo
// traen el sello de día (`savedDay` en datos de ciudad, `day` en
// precios del carrusel). Se interpretan como guardadas al inicio de
// ese día local: la de ayer entra en el TTL y pinta al instante en
// la primera apertura tras actualizar, sin esperar a que la red la
// re-estampe.
export const CACHE_TTL_MS = 72 * 60 * 60 * 1000;

// TTL por sección (13 dic 2026, opción B de Jonathan: ciudad completa
// en IndexedDB y ficha/menú stale-while-revalidate). Cada sección
// pinta lo guardado al instante; el TTL solo decide si además se
// revalida por detrás o se ahorra la petición:
// - Ciudad completa (cityPins): 6 h. Trae horario/plan/foto de toda
//   la ciudad (cientos de KB); dentro de 6 h no se re-descarga, y
//   pasado el TTL se pinta lo guardado y se refresca en silencio.
// - Ficha del negocio: 1 min desde que se guardó en el teléfono
//   (18 dic 2026, caso Tela: con 1 h un cambio de foto/logo tardaba
//   hasta una hora en verse y parecía que no se había guardado).
//   La copia guardada se pinta SIEMPRE al instante, tenga la edad
//   que tenga; este TTL solo es la ventana anti-repetición: dentro
//   del minuto no se vuelve a pedir (ir y volver rápido no gasta
//   red), pasado el minuto se revalida por detrás sin pantalla de
//   carga y la ficha se actualiza sola si algo cambió. Es una sola
//   fila (~1,4 KB), así que revalidar seguido no pesa ni en el
//   Motorola: 1 petición chica por apertura con copia de más de
//   1 min, 0 si se reabre dentro del minuto.
// - Menú (nombres, productos por categoría y promos): 30 min, el
//   mismo staleTime que ya tenía en sesión. Los precios se pintan
//   guardados y se revalidan por detrás pasado ese rato.
// - Rangos de precios del carrusel: se pintan hasta 72 h (como en la
//   opción A), pero la consulta cara (~3,9 s) solo se repite si el
//   caché tiene más de 24 h; entre 24 y 72 h se refresca detrás.
// - Ratings de Google cacheados en servidor: 7 días en el teléfono.
//   El refresco del servidor es mensual y Jonathan no quiere pagar
//   refrescos de Google; leer la tabla cada arranque era desperdicio.
//   Pasados 7 días se pinta lo guardado y se re-lee la tabla detrás.
export const CITY_PINS_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
export const BIZ_DETAIL_CACHE_TTL_MS = 60 * 1000;
export const MENU_CACHE_TTL_MS = 30 * 60 * 1000;
export const MENU_PRICE_RANGES_REVALIDATE_MS = 24 * 60 * 60 * 1000;
export const GOOGLE_RATINGS_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Frescura de un timestamp suelto (savedAt en ms) contra un TTL de
// sección. Sin sello utilizable no hay frescura: se pinta lo guardado
// si existe, pero se revalida por detrás.
export function isSavedAtFresh(savedAt, nowMs = Date.now(), ttlMs = CACHE_TTL_MS) {
  const saved = Number(savedAt);
  if (!Number.isFinite(saved) || saved <= 0 || !Number.isFinite(nowMs)) return false;
  const ageMs = nowMs - saved;
  return ageMs >= -5 * 60 * 1000 && ageMs <= ttlMs;
}

// Instante en que se guardó la caché, en ms, o null si no hay sello
// utilizable (caché vieja sin sello, sello corrupto): sin sello no
// hay frescura que valga y el arranque va por red, como antes.
export function cacheSavedAtMs(cache) {
  if (!cache || typeof cache !== 'object') return null;
  const savedAt = Number(cache.savedAt);
  if (Number.isFinite(savedAt) && savedAt > 0) return savedAt;
  const day = cache.savedDay || cache.day;
  if (typeof day === 'string') {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
    if (match) {
      const startOfDay = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
      const ms = startOfDay.getTime();
      if (Number.isFinite(ms)) return ms;
    }
  }
  return null;
}

export function isCacheFresh(cache, nowMs = Date.now(), ttlMs = CACHE_TTL_MS) {
  const savedAt = cacheSavedAtMs(cache);
  if (savedAt === null || !Number.isFinite(nowMs)) return false;
  // Un sello en el futuro (reloj del teléfono cambiado) no es
  // frescura eterna: se tolera un desfase chico y más allá no vale.
  const ageMs = nowMs - savedAt;
  return ageMs >= -5 * 60 * 1000 && ageMs <= ttlMs;
}
