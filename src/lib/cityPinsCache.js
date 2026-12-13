// Ciudad completa (cityPins) persistida en IndexedDB (13 dic 2026,
// opción B de Jonathan). Antes los pines ligeros de TODA la ciudad
// vivían solo en memoria: cada arranque re-descargaba cientos de KB
// y el mapa / «cerca de ti» / secciones por horario esperaban a la
// red aunque la ciudad no hubiera cambiado. Ahora se guardan las
// últimas 2 ciudades (LRU) y al abrir se pintan al instante; si el
// guardado tiene más de CITY_PINS_CACHE_TTL_MS (6 h) se revalida por
// detrás en silencio, y si la red falla se queda lo guardado.
//
// Reglas:
// - Nunca lanza y nunca bloquea el arranque: sin IndexedDB, con la
//   base bloqueada o corrupta, leer devuelve null y guardar false,
//   y la carga sigue por red como siempre. La lectura tiene tope de
//   tiempo para que un IndexedDB colgado no retrase la red.
// - LRU de 2 ciudades: al guardar una tercera se borra la menos
//   usada. El uso se anota en un almacén `meta` chico (city →
//   lastUsedAt) para no re-escribir los pines solo por leerlos.
// - Cada entrada guarda la zona metropolitana con la que se pidió
//   (`zone`): una carga estrecha (solo la ciudad, antes de conocer
//   la zona) no debe tapar ni reemplazar una ancha ya guardada.

import { CITY_PINS_CACHE_TTL_MS, isSavedAtFresh } from './cacheTtl.js';

export const CITY_PINS_DB_NAME = 'cg-city-pins-v1';
export const CITY_PINS_CACHE_MAX_CITIES = 2;
const PINS_STORE = 'cities';
const META_STORE = 'meta';
const READ_TIMEOUT_MS = 1000;

export function hasCityPinsCache(idbFactory) {
  try {
    return Boolean(idbFactory ?? (typeof indexedDB !== 'undefined' ? indexedDB : null));
  } catch {
    return false;
  }
}

const defaultFactory = (idbFactory) => {
  try {
    return idbFactory ?? (typeof indexedDB !== 'undefined' ? indexedDB : null);
  } catch {
    return null;
  }
};

// ¿La zona guardada cubre la zona que se pediría ahora? Solo así el
// guardado puede sustituir a la red: si la zona actual es más ancha
// (apareció la zona metropolitana), hay que revalidar aunque el
// guardado sea reciente, o faltarían los pines de las ciudades
// vecinas. Sin zona actual conocida no se puede asegurar cobertura.
export function cityPinsZoneCovers(cachedZone, currentZone) {
  if (!Array.isArray(cachedZone) || cachedZone.length === 0) return false;
  if (!Array.isArray(currentZone) || currentZone.length === 0) return false;
  const cached = new Set(cachedZone);
  return currentZone.every((slug) => cached.has(slug));
}

export function isCityPinsCacheFresh(entry, nowMs = Date.now()) {
  return Boolean(entry) && isSavedAtFresh(entry.savedAt, nowMs, CITY_PINS_CACHE_TTL_MS);
}

// Ciudades a borrar para dejar como máximo `maxCities`: las menos
// usadas primero; la recién guardada nunca se borra. `entries` es
// [{ city, lastUsedAt, savedAt }].
export function cityPinsCitiesToEvict(entries, keepCity, maxCities = CITY_PINS_CACHE_MAX_CITIES) {
  const sorted = [...(entries || [])]
    .filter((e) => e && typeof e.city === 'string' && e.city)
    .sort((a, b) => (Number(a.lastUsedAt ?? a.savedAt) || 0) - (Number(b.lastUsedAt ?? b.savedAt) || 0));
  const evict = [];
  let remaining = sorted.length;
  for (const entry of sorted) {
    if (remaining <= maxCities) break;
    if (entry.city === keepCity) continue;
    evict.push(entry.city);
    remaining--;
  }
  return evict;
}

function openDb(factory) {
  return new Promise((resolve, reject) => {
    let request;
    try {
      request = factory.open(CITY_PINS_DB_NAME, 1);
    } catch (err) {
      reject(err);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PINS_STORE)) db.createObjectStore(PINS_STORE, { keyPath: 'city' });
      if (!db.objectStoreNames.contains(META_STORE)) db.createObjectStore(META_STORE, { keyPath: 'city' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('indexedDB open failed'));
    request.onblocked = () => reject(new Error('indexedDB open blocked'));
  });
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('indexedDB request failed'));
  });
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('indexedDB transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('indexedDB transaction aborted'));
  });
}

const withTimeout = (promise, ms) => Promise.race([
  promise,
  new Promise((resolve) => { setTimeout(() => resolve(null), ms); }),
]);

const validEntry = (entry, city) => {
  if (!entry || typeof entry !== 'object' || entry.city !== city) return null;
  if (!Array.isArray(entry.pins)) return null;
  return {
    city,
    pins: entry.pins.filter((pin) => pin && typeof pin === 'object' && pin.id != null),
    savedAt: Number(entry.savedAt) || 0,
    zone: Array.isArray(entry.zone) ? entry.zone.filter((slug) => typeof slug === 'string' && slug) : [],
  };
};

// Lee la ciudad guardada o null. Anota el uso (LRU) en el almacén
// meta sin esperar a que termine: pintar no espera al toque.
export async function readCityPinsCache(city, { idbFactory, timeoutMs = READ_TIMEOUT_MS } = {}) {
  const factory = defaultFactory(idbFactory);
  if (!city || !factory) return null;
  const read = (async () => {
    const db = await openDb(factory);
    try {
      const tx = db.transaction([PINS_STORE, META_STORE], 'readwrite');
      const entry = await requestToPromise(tx.objectStore(PINS_STORE).get(city));
      const valid = validEntry(entry, city);
      if (valid) {
        try { tx.objectStore(META_STORE).put({ city, lastUsedAt: Date.now() }); } catch { /* el LRU es un derivado */ }
      }
      await transactionDone(tx).catch(() => {});
      return valid;
    } finally {
      try { db.close?.(); } catch { /* cerrar es opcional */ }
    }
  })().catch(() => null);
  return timeoutMs > 0 ? withTimeout(read, timeoutMs) : read;
}

// Guarda la ciudad y poda el LRU a 2 ciudades. Devuelve true/false,
// nunca lanza: sin cuota o sin IndexedDB la app sigue por red.
export async function writeCityPinsCache(city, pins, { zone = [], nowMs = Date.now(), idbFactory } = {}) {
  const factory = defaultFactory(idbFactory);
  if (!city || !Array.isArray(pins) || !factory) return false;
  try {
    const db = await openDb(factory);
    try {
      const tx = db.transaction([PINS_STORE, META_STORE], 'readwrite');
      const pinsStore = tx.objectStore(PINS_STORE);
      const metaStore = tx.objectStore(META_STORE);
      pinsStore.put({ city, pins, savedAt: nowMs, zone: [...zone] });
      metaStore.put({ city, lastUsedAt: nowMs });
      const [allPins, allMeta] = await Promise.all([
        requestToPromise(pinsStore.getAll()),
        requestToPromise(metaStore.getAll()),
      ]);
      const lastUsedByCity = new Map((allMeta || []).map((m) => [m?.city, Number(m?.lastUsedAt) || 0]));
      const entries = (allPins || []).map((entry) => ({
        city: entry?.city,
        savedAt: Number(entry?.savedAt) || 0,
        lastUsedAt: lastUsedByCity.get(entry?.city) || Number(entry?.savedAt) || 0,
      }));
      // La recién guardada cuenta como usada ahora aunque getAll no
      // la trajera todavía en algún motor.
      if (!entries.some((e) => e.city === city)) {
        entries.push({ city, savedAt: nowMs, lastUsedAt: nowMs });
      }
      for (const evictCity of cityPinsCitiesToEvict(entries, city)) {
        pinsStore.delete(evictCity);
        metaStore.delete(evictCity);
      }
      await transactionDone(tx);
      return true;
    } finally {
      try { db.close?.(); } catch { /* cerrar es opcional */ }
    }
  } catch {
    return false;
  }
}
