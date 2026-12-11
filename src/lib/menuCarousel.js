// Carrusel de menús del inicio (10 dic 2026, Jonathan, opción A2
// «Compacto dividido»): tarjeta con foto a la izquierda y texto a la
// derecha, que abre el menú directo (/:city/:slug/menu) para pedir.
//
// Rendimiento (PRs #656/#658): el inicio NO paga una oleada nueva por
// esto. El «desde $X» sale de una consulta ligera (una fila por
// categoría con su producto más barato), cacheada por sesión en el
// módulo y pedida al montar el componente, así no compite con la oleada
// del inicio. La consulta va PAGINADA (11 dic 2026): PostgREST devuelve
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
// «Desde $X» SIN bebidas (10 dic 2026, Jonathan): el mínimo se calcula
// solo sobre comida. Las categorías de bebidas se excluyen por NOMBRE
// (isDrinkCategoryName, ver abajo): el precio de un refresco o un café
// no debe ser el «desde $X» que vende el menú. Si un negocio solo tiene
// bebidas con precio, no entra al carrusel.
import { sb } from './supabase.js';
import { cleanCityPrefix } from './utils.js';
import { bizCanHaveMenu } from './antojos.js';
import { currencyForCity } from './domain.js';

export const MENU_CAROUSEL_AUTOPLAY_MS = 5000;
export const MENU_CAROUSEL_SWIPE_MIN_PX = 50;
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

  return {
    start() {
      if (started) return;
      started = true;
      if (!paused) startInterval();
    },
    stop() {
      started = false;
      stopInterval();
      clearResume();
    },
    pause() {
      paused = true;
      stopInterval();
      clearResume();
      resumeId = setTimeout(() => {
        resumeId = null;
        paused = false;
        if (started) startInterval();
      }, resumeMs);
    },
    reset() {
      clearResume();
      paused = false;
      if (started) startInterval();
    },
    isPaused() { return paused; },
  };
}

// Una fila por categoría con su producto más barato (precio asc, nulos al
// final, 1 por categoría) y el NOMBRE de la categoría (para excluir
// bebidas, ver isDrinkCategoryName). El mínimo del negocio es el mínimo
// de sus categorías de comida. Se pide en tandas de
// MENU_MIN_PRICES_PAGE_SIZE con limit/offset y order=id.asc (orden
// estable: sin orden, Postgres puede repetir o saltar filas entre
// tandas). Verificado contra la API real (11 dic 2026): 1.451 filas /
// 91 negocios en 2 tandas; sin paginar la respuesta se cortaba en
// 1.000 filas / 70 negocios.
const MENU_MIN_PRICES_QUERY =
  "?select=business_id,name,store_products(price)&store_products.order=price.asc.nullslast&store_products.limit=1";
export const MENU_MIN_PRICES_PAGE_SIZE = 1000;

// Categorías de bebidas, por PALABRA del nombre (10 dic 2026, nombres
// reales de store_categories, 261 distintos): se normaliza (minúsculas,
// sin acentos) y se parte en palabras; basta UNA palabra de bebida para
// excluir la categoría completa. Palabra completa, no subcadena: así
// «AGUACHILE» no se excluye por «aguas» y «TACOS» no cae por «té».
// Mezcladas («Postres & Bebidas», «SOPAS Y COCTELES») se excluyen
// enteras: es mejor perder un platillo de esa categoría que vender el
// menú con el precio de una bebida. NO se excluyen las ambiguas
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

let minPricesPromise = null;

// rows: [{ business_id, name, store_products: [{ price }] }]
// Devuelve Map<businessId, precio mínimo > 0> SOLO sobre comida: las
// categorías de bebidas no cuentan. Precios 0 (anuncios sin precio) y
// nulos tampoco: un «desde $0» no vende nada.
export function minPriceByBusiness(rows) {
  const out = new Map();
  for (const row of rows || []) {
    if (isDrinkCategoryName(row?.name)) continue;
    const price = Number(row?.store_products?.[0]?.price);
    if (!Number.isFinite(price) || price <= 0) continue;
    const prev = out.get(row.business_id);
    if (prev === undefined || price < prev) out.set(row.business_id, price);
  }
  return out;
}

// Trae TODAS las filas de categorías paginando: tandas de `pageSize`
// hasta que una devuelva menos que el tamaño de página (esa es la
// última). `getPage(offset, limit)` hace la petición de cada tanda.
// Si una tanda falla (sin red), se devuelve lo acumulado hasta ahí:
// si falló la primera, el arreglo va vacío y el carrusel no se
// muestra (igual que antes de paginar); si falló una posterior, el
// carrusel se muestra con los negocios ya traídos en vez de
// desaparecer completo por un fallo a mitad de camino. El «desde $X»
// de un negocio a medias solo puede salir igual o más alto que el
// real, nunca más bajo.
export async function fetchAllMenuMinPriceRows(getPage, pageSize = MENU_MIN_PRICES_PAGE_SIZE) {
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    let page;
    try {
      page = await getPage(offset, pageSize);
    } catch {
      break;
    }
    if (!Array.isArray(page) || page.length === 0) break;
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return rows;
}

// Una sola carga cacheada por sesión (la promesa es una, aunque por
// dentro pagine): ni por ciudad ni por visita se vuelve a pedir.
export function loadMenuMinPrices() {
  if (!minPricesPromise) {
    minPricesPromise = fetchAllMenuMinPriceRows((offset, limit) =>
      sb.get(
        'store_categories',
        `${MENU_MIN_PRICES_QUERY}&order=id.asc&limit=${limit}&offset=${offset}`,
      ),
    ).then((rows) => minPriceByBusiness(rows));
  }
  return minPricesPromise;
}

// pool: negocios de la ciudad (cityPins/timeBasedBiz del store, con id,
// name, slug, city_slug, photos, logo_url, category, subcategory,
// rating, review_count, status, plan). Solo aprobados de la ciudad
// activa CON plan que da acceso al menú (bizCanHaveMenu, el mismo
// portón que MenuView/DetailView: un `free` con categorías cargadas
// abre «Menú no disponible» y no debe salir en el carrusel) Y con
// precio mínimo de comida: sin precio no hay «desde $X» que mostrar.
// Orden: mejor calificados primero, luego por nombre.
export function menuBusinessesForCity(pool, minPrices, activeCity) {
  const items = [];
  for (const b of pool || []) {
    if (!b || b.status !== 'approved') continue;
    if ((b.city_slug || '') !== activeCity) continue;
    if (!bizCanHaveMenu(b)) continue;
    const minPrice = minPrices?.get?.(b.id);
    if (minPrice === undefined) continue;
    items.push({
      id: b.id,
      name: b.name,
      url: menuUrlForBusiness(b),
      photo: b.photos?.[0]?.url || b.logo_url || b.banner_url || null,
      cuisine: b.subcategory || b.category || '',
      citySlug: b.city_slug || '',
      minPrice,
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
