// Carrusel de menús del inicio (10 dic 2026, Jonathan, opción A2
// «Compacto dividido»): tarjeta con foto a la izquierda y texto a la
// derecha, que abre el menú directo (/:city/:slug/menu) para pedir.
//
// Rendimiento (PRs #656/#658): el inicio NO paga una oleada nueva por
// esto. El rango de precios sale de una consulta ligera (una fila por
// categoría con su producto más barato y el más caro), cacheada por
// sesión en el módulo y pedida al montar el componente, así no compite
// con la oleada del inicio. La consulta va PAGINADA (11 dic 2026): PostgREST devuelve
// máximo 1.000 filas por respuesta y store_categories ya pasó de 1.000
// categorías con la carga masiva de menús; sin paginar, los negocios
// cargados después (La Leche, La Palapa, Hacienda San Ángel en Puerto
// Vallarta) no tenían precio mínimo en la respuesta y quedaban fuera
// del carrusel aunque tuvieran menú y plan Ventas. La detección de «negocio con menú» es plan de pago +
// filas en store_categories: el plan SOLO no basta (hay que tener el
// menú cargado) y las filas SOLAS tampoco (10 dic 2026, Jonathan:
// El Rincón del aguachile tenía 6 categorías cargadas pero plan `free`
// y abría «Menú no disponible»). El portón del plan es el COMPARTIDO
// `bizCanHaveMenu` de antojos.js — el mismo que DetailView usa para
// mostrar el botón del menú y que MenuView usa en su `isElite` (su
// lista en línea añade además la clave vieja 'destacado', que ya no
// tiene filas en base desde la migración del 15 nov 2026, así que en
// datos reales ambas condiciones coinciden; no se toca MenuView).
// Si un negocio cambia de plan, el carrusel lo refleja sin tocar
// código: el filtro lee `b.plan` del pool en cada render.
//
// RANGO de precios SIN bebidas (11 dic 2026, Jonathan, opción C: el
// «desde $15 MXN» de Roma Pizza se veía engañoso porque el mínimo sale
// de lo más barato del menú — una salsa, un extra — y todos los
// negocios mostraban mínimos muy bajos; la tarjeta ahora dice
// «$15 – $320 MXN»). Mínimo y máximo se calculan solo sobre comida:
// las categorías de bebidas se excluyen por NOMBRE
// (isDrinkCategoryName, ver abajo), así ni un refresco fija el mínimo
// ni una botella cara fija el máximo. Si un negocio solo tiene bebidas
// con precio, no entra al carrusel.
import { sb } from './supabase.js';
import { isCacheFresh, isSavedAtFresh, cacheSavedAtMs, MENU_PRICE_RANGES_REVALIDATE_MS } from './cacheTtl.js';
import { cleanCityPrefix } from './utils.js';
import { bizCanHaveMenu } from './antojos.js';
import { currencyForCity } from './domain.js';

export const MENU_CAROUSEL_AUTOPLAY_MS = 5000;
export const MENU_CAROUSEL_SWIPE_MIN_PX = 50;
// Geometría exacta del bloque (11 dic 2026, Jonathan: «primero
// aparece sin el espacio y rápido aparece»): tarjeta de 156 px +
// fila de puntos (8 px de margen + 6 px de punto) = 170 px, sin
// contar los márgenes exteriores de la sección (6 px arriba y 8 px
// abajo, iguales en el esqueleto y en el carrusel real). El
// esqueleto anterior solo reservaba los 156 px de la tarjeta y, con
// precios en caché pero sin pool de negocios todavía, no reservaba
// nada: al aparecer el carrusel empujaba «Próximos eventos» hacia
// abajo. Estas constantes son la única fuente de la altura para que
// esqueleto y tarjeta no vuelvan a divergir.
export const MENU_CAROUSEL_CARD_HEIGHT = 156;
export const MENU_CAROUSEL_DOTS_HEIGHT = 14;
export const MENU_CAROUSEL_BLOCK_HEIGHT =
  MENU_CAROUSEL_CARD_HEIGHT + MENU_CAROUSEL_DOTS_HEIGHT;
// Tras interactuar (deslizar o tocar un punto) el autoplay se pausa y
// se REANUDA solo tras este rato sin tocarlo (10 dic 2026, Jonathan:
// antes se pausaba para siempre en esa visita y el carrusel «no tenía
// movimiento automático»).
export const MENU_CAROUSEL_RESUME_MS = 8000;

// Controlador del autoplay, sin React: la lógica de pausa/reanudación
// vive aquí para probarla con temporizadores falsos sin montar el
// componente (el repo no tiene jsdom/Testing Library). `onTick` avanza
// un slide. `start`/`stop` montan y desmontan; `pause` detiene el
// avance y programa la reanudación tras `resumeMs` sin tocarlo (si se
// vuelve a interactuar antes, el temporizador se reinicia);
// `reset` es para el cambio de ciudad: vuelve al primer slide con el
// autoplay corriendo, aunque estuviera pausado.
export function createMenuCarouselAutoplay({
  intervalMs = MENU_CAROUSEL_AUTOPLAY_MS,
  resumeMs = MENU_CAROUSEL_RESUME_MS,
  onTick,
} = {}) {
  let intervalId = null;
  let resumeId = null;
  let paused = false;
  let started = false;
  // Fuera de pantalla el autoplay se duerme (11 dic 2026, auditoría
  // de desperdicio): sin intervalo ni reanudación corriendo mientras
  // nadie lo ve. La pausa por toque se conserva: al volver a verse
  // se reprograma su reanudación, no se pierde ni se adelanta.
  let visible = true;

  const stopInterval = () => {
    if (intervalId !== null) { clearInterval(intervalId); intervalId = null; }
  };
  const startInterval = () => {
    stopInterval();
    intervalId = setInterval(() => { onTick?.(); }, intervalMs);
  };
  const clearResume = () => {
    if (resumeId !== null) { clearTimeout(resumeId); resumeId = null; }
  };
  const maybeStart = () => {
    if (started && !paused && visible) startInterval();
    else stopInterval();
  };
  const scheduleResume = () => {
    clearResume();
    resumeId = setTimeout(() => {
      resumeId = null;
      paused = false;
      maybeStart();
    }, resumeMs);
  };

  return {
    start() {
      if (started) return;
      started = true;
      maybeStart();
    },
    stop() {
      started = false;
      stopInterval();
      clearResume();
    },
    pause() {
      paused = true;
      stopInterval();
      if (visible) scheduleResume();
      else clearResume();
    },
    setVisible(next) {
      visible = Boolean(next);
      if (!visible) {
        stopInterval();
        clearResume();
      } else if (paused) {
        scheduleResume();
      } else {
        maybeStart();
      }
    },
    reset() {
      clearResume();
      paused = false;
      maybeStart();
    },
    isPaused() { return paused; },
  };
}

// Una fila por categoría con su producto más barato (`cheapest`,
// precio asc) y el más caro (`priciest`, precio desc), nulos al final
// y 1 por embed, más el NOMBRE de la categoría (para excluir bebidas,
// ver isDrinkCategoryName). PostgREST permite dos embeds de la misma
// tabla con alias y order/limit propios (verificado contra la API
// real 11 dic 2026). El rango del negocio es el mínimo de los
// `cheapest` y el máximo de los `priciest` de sus categorías de
// comida. Se pide en tandas de MENU_PRICES_PAGE_SIZE con limit/offset
// y order=id.asc (orden estable: sin orden, Postgres puede repetir o
// saltar filas entre tandas). Verificado contra la API real (11 dic
// 2026): 1.451 filas / 91 negocios en 2 tandas; sin paginar la
// respuesta se cortaba en 1.000 filas / 70 negocios.
const MENU_PRICE_RANGES_QUERY =
  "?select=business_id,name,cheapest:store_products(price),priciest:store_products(price)" +
  "&cheapest.order=price.asc.nullslast&cheapest.limit=1" +
  "&priciest.order=price.desc.nullslast&priciest.limit=1";
export const MENU_PRICES_PAGE_SIZE = 1000;

// Categorías de bebidas, por PALABRA del nombre (10 dic 2026, nombres
// reales de store_categories, 261 distintos): se normaliza (minúsculas,
// sin acentos) y se parte en palabras; basta UNA palabra de bebida para
// excluir la categoría completa. Palabra completa, no subcadena: así
// «AGUACHILE» no se excluye por «aguas» y «TACOS» no cae por «té».
// Mezcladas («Postres & Bebidas», «SOPAS Y COCTELES») se excluyen
// enteras: es mejor perder un platillo de esa categoría que vender el
// menú con el precio de una bebida en el rango. NO se excluyen las ambiguas
// («LITROS», «FRESH & LIGHT», «LO FRESCO», «OTROS»): si el nombre no
// dice claramente bebida, la categoría cuenta como comida.
const DRINK_WORDS = new Set([
  'agua', 'aguas', 'bebida', 'bebidas', 'refresco', 'refrescos',
  'refrescar', 'refrescarte', 'cerveza', 'cervezas', 'vino', 'vinos',
  'tequila', 'mezcal', 'whisky', 'whiskey', 'vodka', 'ron', 'brandy',
  'cognac', 'licor', 'licores', 'destilado', 'destilados',
  'digestivo', 'digestivos', 'coctel', 'cocteles', 'cocteleria',
  'mixologia', 'mocktail', 'mocktails', 'shot', 'shots', 'cubeta',
  'cubetas', 'tarro', 'tarros', 'vermouth', 'vampiro', 'vampiros',
  'cafe', 'coffee', 'tizana', 'tizanas', 'te', 'chai', 'chais',
  'frappe', 'frappes', 'malteada', 'malteadas', 'licuado', 'licuados',
  'jugo', 'jugos', 'chocolate', 'chocolates', 'frozen', 'soda', 'sodas',
  'latte', 'lattes', 'matcha', 'tonic', 'metodo', 'metodos',
  'botella', 'botellas',
]);

export function isDrinkCategoryName(name) {
  const words = String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  return words.some((w) => DRINK_WORDS.has(w));
}

let priceRangesPromise = null;

// rows: [{ business_id, name, cheapest: [{ price }], priciest: [{ price }] }]
// Devuelve Map<businessId, { min, max }> SOLO sobre comida: las
// categorías de bebidas no cuentan ni para el mínimo ni para el
// máximo. Precios 0 (anuncios sin precio) y nulos tampoco: un rango
// que arranca en $0 no vende nada. Se miran los dos extremos de cada
// categoría para ambos lados del rango (si una categoría tuviera un
// solo producto, cheapest y priciest son el mismo).
export function priceRangeByBusiness(rows) {
  const out = new Map();
  for (const row of rows || []) {
    if (isDrinkCategoryName(row?.name)) continue;
    for (const embed of [row?.cheapest, row?.priciest]) {
      const price = Number(embed?.[0]?.price);
      if (!Number.isFinite(price) || price <= 0) continue;
      const prev = out.get(row.business_id);
      if (!prev) {
        out.set(row.business_id, { min: price, max: price });
      } else {
        if (price < prev.min) prev.min = price;
        if (price > prev.max) prev.max = price;
      }
    }
  }
  return out;
}

// Trae TODAS las filas de categorías paginando: tandas de `pageSize`
// hasta que una devuelva menos que el tamaño de página (esa es la
// última). `getPage(offset, limit)` hace la petición de cada tanda.
//
// Las tandas se piden EN PARALELO (11 dic 2026, Jonathan: el carrusel
// «tarda mucho en cargar, es lo que más tarda»; medido contra la API
// real: la consulta tardaba ~6,6 s con las dos tandas secuenciales y
// ~3,9 s en paralelo, porque el costo está en el cálculo del
// servidor, no en el peso). Como no se sabe el total de antemano, se
// piden de a MENU_PRICES_PARALLEL_PAGES tandas especulativas por
// ronda (offsets 0 y 1.000 a la vez hoy; si la segunda también viene
// llena, la siguiente ronda pide 2.000 y 3.000). Pedir una tanda de
// más que regresa vacía es barato: sin filas que devolver, el
// servidor no evalúa los embeds. Un conteo previo (sb.count) sería
// una vuelta extra en serie antes de empezar, así que no se usa.
//
// Semántica de fallos, la misma que cuando era secuencial: si una
// tanda falla (sin red), se devuelve lo acumulado de las tandas
// anteriores a ella y se descarta lo demás — si falló la primera, el
// arreglo va vacío y el carrusel no se muestra (igual que antes de
// paginar); si falló una posterior, el carrusel se muestra con los
// negocios ya traídos en vez de desaparecer completo por un fallo a
// mitad de camino. Igual con la tanda corta que marca el final: lo
// que una tanda especulativa posterior trajera se descarta. El rango
// de un negocio a medias solo puede salir igual o más angosto que el
// real (mínimo igual o más alto, máximo igual o más bajo), nunca más
// amplio.
export const MENU_PRICES_PARALLEL_PAGES = 2;

export async function fetchAllMenuPriceRowsWithStatus(getPage, pageSize = MENU_PRICES_PAGE_SIZE) {
  const rows = [];
  for (let base = 0; ; base += MENU_PRICES_PARALLEL_PAGES * pageSize) {
    const offsets = Array.from(
      { length: MENU_PRICES_PARALLEL_PAGES },
      (_, i) => base + i * pageSize,
    );
    const pages = await Promise.all(offsets.map(async (offset) => {
      try {
        return await getPage(offset, pageSize);
      } catch {
        return null;
      }
    }));
    for (const page of pages) {
      // Fallo antes de la tanda corta: lo acumulado es parcial.
      if (!Array.isArray(page)) return { rows, complete: false };
      rows.push(...page);
      // Tanda corta: fin real. Una especulativa posterior que
      // fallara no cuenta: ya no había más filas que traer.
      if (page.length < pageSize) return { rows, complete: true };
    }
  }
}

export async function fetchAllMenuPriceRows(getPage, pageSize = MENU_PRICES_PAGE_SIZE) {
  const { rows } = await fetchAllMenuPriceRowsWithStatus(getPage, pageSize);
  return rows;
}

// Caché en el teléfono con TTL de 72 h (11 dic 2026, Jonathan: el
// carrusel es lo que más tarda en cargar; 13 dic 2026, opción A
// «que se quede la información»: antes vencía a medianoche y el
// primer arranque del día pagaba la espera con esqueleto). La
// consulta de precios tarda segundos en el servidor y la promesa de
// sesión no sobrevive al cerrar la app. El mapa de rangos ya
// calculado se guarda en localStorage con su timestamp (`savedAt`;
// el `day` se sigue guardando por compatibilidad); al arrancar, si
// está dentro del TTL (lib/cacheTtl.js, el mismo criterio que la
// caché de ciudad), el carrusel sale al instante con lo guardado y
// la consulta se refresca en segundo plano (los precios de menú
// cambian poco; si el refresco trae cambios, la tarjeta se
// actualiza sin reordenar, ver reorderMenuItemsByIds). Un caché de
// más de 72 h o sin sello se ignora y se carga normal. Son ~91
// negocios: el JSON pesa unos pocos KB; aun así se pone un tope y
// no se guarda si lo pasa. Un caché corrupto (JSON roto, forma
// inesperada, precios imposibles) se ignora sin romper nada, y
// cualquier fallo de localStorage (modo privado, cuota) también.
export const MENU_PRICE_RANGES_CACHE_KEY = 'cg_menu_price_ranges_v1';
const MENU_PRICE_RANGES_CACHE_MAX_BYTES = 64 * 1024;

export function menuPriceRangesDayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function defaultCacheStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

// Entrada del caché de precios: { ranges, savedAt } si está dentro
// del TTL de pintado de 72 h y sano; si no, null (y el carrusel
// carga como siempre). Las cachés viejas solo con `day` se
// interpretan como guardadas al inicio de ese día (ver
// lib/cacheTtl.js): la de ayer pinta al instante tras actualizar.
export function readCachedMenuPriceRangesEntry(
  storage = defaultCacheStorage(),
  nowMs = Date.now(),
) {
  if (!storage) return null;
  let parsed;
  try {
    const raw = storage.getItem(MENU_PRICE_RANGES_CACHE_KEY);
    if (!raw) return null;
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || !isCacheFresh(parsed, nowMs)) return null;
  const ranges = parsed.ranges;
  if (!ranges || typeof ranges !== 'object' || Array.isArray(ranges)) return null;
  const out = new Map();
  for (const [businessId, pair] of Object.entries(ranges)) {
    if (!businessId || !Array.isArray(pair) || pair.length !== 2) continue;
    const min = Number(pair[0]);
    const max = Number(pair[1]);
    if (!Number.isFinite(min) || !Number.isFinite(max)) continue;
    if (min <= 0 || max < min) continue;
    out.set(businessId, { min, max });
  }
  if (out.size === 0) return null;
  return { ranges: out, savedAt: cacheSavedAtMs(parsed) || 0 };
}

// Devuelve Map<businessId, { min, max }> del caché si está dentro
// del TTL de 72 h y sano; si no, null.
export function readCachedMenuPriceRanges(
  storage = defaultCacheStorage(),
  nowMs = Date.now(),
) {
  return readCachedMenuPriceRangesEntry(storage, nowMs)?.ranges || null;
}

// ¿Dos mapas de rangos dicen lo mismo? El refresco en segundo plano
// que trae los mismos precios no debe publicar un mapa nuevo: el
// carrusel se re-renderizaría sin que nada hubiera cambiado.
export function sameMenuPriceRanges(a, b) {
  if (a === b) return true;
  if (!a || !b || a.size !== b.size) return false;
  for (const [businessId, range] of a) {
    const other = b.get(businessId);
    if (!other || other.min !== range.min || other.max !== range.max) return false;
  }
  return true;
}

// Lectura síncrona para el estado inicial del componente: con caché
// dentro del TTL no hay esqueleto; sin caché, null y el esqueleto de
// siempre mientras llega la consulta.
export function getCachedMenuPriceRanges() {
  return readCachedMenuPriceRanges();
}

export function writeCachedMenuPriceRanges(
  priceRanges,
  storage = defaultCacheStorage(),
  nowMs = Date.now(),
) {
  if (!storage || !priceRanges || priceRanges.size === 0) return;
  try {
    const ranges = {};
    for (const [businessId, range] of priceRanges) {
      ranges[businessId] = [range.min, range.max];
    }
    const raw = JSON.stringify({ savedAt: nowMs, day: menuPriceRangesDayKey(new Date(nowMs)), ranges });
    if (raw.length > MENU_PRICE_RANGES_CACHE_MAX_BYTES) return;
    storage.setItem(MENU_PRICE_RANGES_CACHE_KEY, raw);
  } catch {
    // Sin caché no pasa nada: la siguiente visita carga normal.
  }
}

// Memoria por ciudad de si el carrusel apareció la última vez que se
// pudo saber con certeza (11 dic 2026, salto de layout en
// Tlaquepaque): sin ella, cada arranque tenía que adivinar si
// reservar el hueco — reservar en una ciudad sin menús deja una caja
// que luego se retira (salto inverso) y no reservar en una con menús
// empuja todo al aparecer. Se guarda también si llevaba puntos
// (más de un menú) para reservar 170 px o solo los 156 px de la
// tarjeta. Es una pista de layout, no un dato: si la ciudad gana o
// pierde menús, la primera visita puede saltar una vez y la memoria
// se corrige sola en cuanto el resultado es definitivo. Corrupta o
// sin storage se ignora sin romper nada.
export const MENU_CAROUSEL_CITY_MEMORY_KEY = 'cg_menu_carousel_cities_v1';
const MENU_CAROUSEL_CITY_MEMORY_MAX = 100;

export function readMenuCarouselCityMemory(storage = defaultCacheStorage()) {
  if (!storage) return {};
  let parsed;
  try {
    const raw = storage.getItem(MENU_CAROUSEL_CITY_MEMORY_KEY);
    if (!raw) return {};
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const out = {};
  for (const [city, entry] of Object.entries(parsed)) {
    if (!city || !entry || typeof entry !== 'object') continue;
    if (typeof entry.hasMenus !== 'boolean') continue;
    out[city] = {
      hasMenus: entry.hasMenus,
      hasDots: entry.hasMenus && entry.hasDots === true,
    };
  }
  return out;
}

export function rememberMenuCarouselCity(
  city,
  entry,
  storage = defaultCacheStorage(),
) {
  const memory = readMenuCarouselCityMemory(storage);
  if (!city || !entry || typeof entry.hasMenus !== 'boolean') return memory;
  // Reinsertar al final: al recortar se van las ciudades más viejas.
  delete memory[city];
  memory[city] = {
    hasMenus: entry.hasMenus,
    hasDots: entry.hasMenus && entry.hasDots === true,
  };
  const cities = Object.keys(memory);
  for (const old of cities.slice(0, Math.max(0, cities.length - MENU_CAROUSEL_CITY_MEMORY_MAX))) {
    delete memory[old];
  }
  if (storage) {
    try {
      storage.setItem(MENU_CAROUSEL_CITY_MEMORY_KEY, JSON.stringify(memory));
    } catch {
      // Sin memoria no pasa nada: se reserva como ciudad desconocida.
    }
  }
  return memory;
}

// Qué reservar mientras el carrusel aún no puede pintarse. Devuelve
// null si no hay que reservar nada (ya hay tarjetas, la ciudad se
// sabe sin menús, o el resultado ya es definitivo: precios cargados
// y pool de la ciudad listo y aun así cero menús). Si hay que
// reservar, la altura es la exacta del bloque real: 170 px con
// puntos (lo normal y lo desconocido) o 156 px si la ciudad se
// recuerda con un solo menú. Con caché dentro del TTL no se muestra
// esqueleto: solo se reserva el espacio en blanco mientras llega el
// pool de negocios, y la tarjeta lo ocupa sin saltar. Un mapa de
// precios vacío es fallo de red, no «no hay menús»: no se reserva
// para siempre ni se recuerda la ciudad como sin menús.
export function menuCarouselPlaceholder({
  count = 0,
  priceRanges = null,
  poolReady = false,
  cityMemory = null,
  startedWithCache = false,
} = {}) {
  if (count > 0) return null;
  if (cityMemory?.hasMenus === false) return null;
  if (priceRanges && priceRanges.size === 0) return null;
  if (priceRanges && poolReady) return null;
  return {
    height: cityMemory?.hasDots === false
      ? MENU_CAROUSEL_CARD_HEIGHT
      : MENU_CAROUSEL_BLOCK_HEIGHT,
    // Esqueleto solo mientras los precios aún no llegan y no había
    // caché dentro del TTL; con precios (caché o recién cargados) basta el
    // espacio en blanco hasta que el pool permita pintar.
    skeleton: !startedWithCache && !priceRanges,
  };
}

// Una sola carga cacheada por sesión (la promesa es una, aunque por
// dentro pagine en paralelo): ni por ciudad ni por visita se vuelve
// a pedir. Opción B (13 dic 2026): si el caché del teléfono tiene
// menos de 24 h ni siquiera se pide en este arranque —la consulta
// tarda ~3,9 s en el servidor y los rangos cambian poco—; entre 24 y
// 72 h se pinta lo guardado y esta carga refresca por detrás. Al
// resolver completo, deja el caché guardado para el próximo
// arranque; un resultado vacío o parcial (fallo de red a mitad de la
// paginación) no pisa un caché bueno ni se guarda como si fuera el
// total, o el salto de 24 h lo daría por bueno un día entero.
export function loadMenuPriceRanges() {
  if (!priceRangesPromise) {
    const cached = readCachedMenuPriceRangesEntry();
    if (cached && isSavedAtFresh(cached.savedAt, Date.now(), MENU_PRICE_RANGES_REVALIDATE_MS)) {
      priceRangesPromise = Promise.resolve(cached.ranges);
      return priceRangesPromise;
    }
    priceRangesPromise = fetchAllMenuPriceRowsWithStatus((offset, limit) =>
      sb.get(
        'store_categories',
        `${MENU_PRICE_RANGES_QUERY}&order=id.asc&limit=${limit}&offset=${offset}`,
      ),
    ).then(({ rows, complete }) => {
      const priceRanges = priceRangeByBusiness(rows);
      if (complete) writeCachedMenuPriceRanges(priceRanges);
      return priceRanges;
    });
  }
  return priceRangesPromise;
}

// pool: negocios de la ciudad (cityPins/timeBasedBiz del store, con id,
// name, slug, city_slug, photos, logo_url, category, subcategory,
// rating, review_count, status, plan). Solo aprobados de la ciudad
// activa CON plan que da acceso al menú (bizCanHaveMenu, el mismo
// portón que MenuView/DetailView: un `free` con categorías cargadas
// abre «Menú no disponible» y no debe salir en el carrusel) Y con
// rango de precios de comida: sin precios no hay rango que mostrar.
// Orden: mejor calificados primero, luego por nombre.
export function menuBusinessesForCity(pool, priceRanges, activeCity) {
  const items = [];
  for (const b of pool || []) {
    if (!b || b.status !== 'approved') continue;
    if ((b.city_slug || '') !== activeCity) continue;
    if (!bizCanHaveMenu(b)) continue;
    const range = priceRanges?.get?.(b.id);
    if (!range) continue;
    items.push({
      id: b.id,
      name: b.name,
      url: menuUrlForBusiness(b),
      photo: b.photos?.[0]?.url || b.logo_url || b.banner_url || null,
      cuisine: b.subcategory || b.category || '',
      citySlug: b.city_slug || '',
      minPrice: range.min,
      maxPrice: range.max,
      rating: b.rating ?? null,
      reviewCount: b.review_count ?? 0,
    });
  }
  items.sort((a, b) => {
    const ra = a.rating ?? -1;
    const rb = b.rating ?? -1;
    if (rb !== ra) return rb - ra;
    if (b.reviewCount !== a.reviewCount) return b.reviewCount - a.reviewCount;
    return String(a.name || '').localeCompare(String(b.name || ''));
  });
  return items;
}

// Orden ALEATORIO al inicio (10 dic 2026, Jonathan: «quiero que
// siempre aparezca un menú diferente al inicio, que sea aleatorio»):
// el carrusel siempre abría con el mejor calificado (orden por rating
// y luego por nombre), así que en Tepic siempre era Carrito La Paz
// Tostadas de Atún. Fisher-Yates sin sesgo: cada posición tiene la
// misma probabilidad de acabar en cualquier sitio. Devuelve un arreglo
// NUEVO, no toca el de entrada (el orden canónico por rating se
// conserva para la siguiente barajada). `random` es inyectable para
// probar con una fuente determinista.
export function shuffleMenuItems(items, random = Math.random) {
  const arr = [...(items || [])];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

// Aplica un orden barajado GUARDADO (lista de ids) a la lista actual
// de menús: el orden queda fijo aunque la lista se re-renderice o se
// refresque. Los negocios que NO estaban cuando se barajó (aparecen
// después por un refresco de datos) van al final, sin reordenar los
// que ya estaban; los que ya no están simplemente no salen.
export function reorderMenuItemsByIds(items, ids) {
  const byId = new Map((items || []).map((it) => [it.id, it]));
  const out = [];
  for (const id of ids || []) {
    const it = byId.get(id);
    if (it) {
      out.push(it);
      byId.delete(id);
    }
  }
  for (const it of byId.values()) out.push(it);
  return out;
}

export function menuUrlForBusiness(b) {
  const citySlug = b.city_slug || '';
  const slug = cleanCityPrefix(b.slug || b.id, citySlug);
  return `/${citySlug}/${slug}/menu`;
}

export function formatMenuPrice(price) {
  const n = Number(price);
  if (!Number.isFinite(n)) return '';
  const decimals = Number.isInteger(n) ? 0 : 2;
  return '$' + n.toLocaleString('es-MX', { minimumFractionDigits: decimals, maximumFractionDigits: 2 });
}

// Precio del carrusel CON código de moneda siempre (11 dic 2026,
// Jonathan, captura de Nueva York: «desde $3» de Boucherie no decía
// si eran dólares o pesos). La moneda sale de la ciudad del negocio
// con currencyForCity, el mismo helper de la leyenda USD del menú:
// extranjero «$3 USD», mexicano «$14 MXN».
export function formatMenuPriceWithCurrency(price, citySlug, cities = []) {
  const formatted = formatMenuPrice(price);
  return formatted ? `${formatted} ${currencyForCity(citySlug, cities)}` : '';
}

// Rango de precios de la tarjeta (11 dic 2026, Jonathan, opción C):
// «$15 – $320 MXN», mínimo y máximo de comida con el código de moneda
// una sola vez al final. Si mínimo y máximo coinciden (o falta el
// máximo), un solo precio «$15 MXN», sin rango repetido.
export function formatMenuPriceRangeWithCurrency(minPrice, maxPrice, citySlug, cities = []) {
  const minNum = Number(minPrice);
  if (!Number.isFinite(minNum) || minNum <= 0) return '';
  const min = formatMenuPrice(minNum);
  const currency = currencyForCity(citySlug, cities);
  const max = Number(maxPrice);
  if (!Number.isFinite(max) || max <= minNum) return `${min} ${currency}`;
  return `${min} – ${formatMenuPrice(max)} ${currency}`;
}
