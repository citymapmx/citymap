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
