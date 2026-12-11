// Carrusel de menús del inicio (10 dic 2026, Jonathan, opción A2
// «Compacto dividido»): tarjeta con foto a la izquierda y texto a la
// derecha, que abre el menú directo (/:city/:slug/menu) para pedir.
//
// Rendimiento (PRs #656/#658): el inicio NO paga una oleada nueva por
// esto. El «desde $X» sale de UNA sola consulta ligera (~40 KB: una fila
// por categoría con su producto más barato), cacheada por sesión en el
// módulo y pedida al montar el componente, así no compite con la oleada
// del inicio. La detección de «negocio con menú» es tener filas en
// store_categories (no el plan: el plan dice que PUEDE tener menú, la
// tabla dice que lo TIENE, como en la Actividad de la #654).
//
// «Desde $X» SIN bebidas (10 dic 2026, Jonathan): el mínimo se calcula
// solo sobre comida. Las categorías de bebidas se excluyen por NOMBRE
// (isDrinkCategoryName, ver abajo): el precio de un refresco o un café
// no debe ser el «desde $X» que vende el menú. Si un negocio solo tiene
// bebidas con precio, no entra al carrusel.
import { sb } from './supabase.js';
import { cleanCityPrefix } from './utils.js';

export const MENU_CAROUSEL_AUTOPLAY_MS = 5000;
export const MENU_CAROUSEL_SWIPE_MIN_PX = 50;

// Una fila por categoría con su producto más barato (precio asc, nulos al
// final, 1 por categoría) y el NOMBRE de la categoría (para excluir
// bebidas, ver isDrinkCategoryName). El mínimo del negocio es el mínimo
// de sus categorías de comida. Verificado contra la API real (10 dic
// 2026): 419 filas, ~40 KB en total.
const MENU_MIN_PRICES_QUERY =
  "?select=business_id,name,store_products(price)&store_products.order=price.asc.nullslast&store_products.limit=1";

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

// Una sola consulta ligera, cacheada por sesión: ni por ciudad ni por
// visita se vuelve a pedir. Si falla (sin red), resuelve un Map vacío y
// el carrusel simplemente no se muestra.
export function loadMenuMinPrices() {
  if (!minPricesPromise) {
    minPricesPromise = sb
      .get('store_categories', MENU_MIN_PRICES_QUERY)
      .then((rows) => minPriceByBusiness(rows || []))
      .catch(() => new Map());
  }
  return minPricesPromise;
}

// pool: negocios de la ciudad (cityPins/timeBasedBiz del store, con id,
// name, slug, city_slug, photos, logo_url, category, subcategory,
// rating, review_count, status). Solo aprobados de la ciudad activa CON
// precio mínimo: sin precio no hay «desde $X» que mostrar. Orden: mejor
// calificados primero, luego por nombre.
export function menuBusinessesForCity(pool, minPrices, activeCity) {
  const items = [];
  for (const b of pool || []) {
    if (!b || b.status !== 'approved') continue;
    if ((b.city_slug || '') !== activeCity) continue;
    const minPrice = minPrices?.get?.(b.id);
    if (minPrice === undefined) continue;
    items.push({
      id: b.id,
      name: b.name,
      url: menuUrlForBusiness(b),
      photo: b.photos?.[0]?.url || b.logo_url || b.banner_url || null,
      cuisine: b.subcategory || b.category || '',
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
