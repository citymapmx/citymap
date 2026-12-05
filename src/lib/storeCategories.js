// Categorías del menú (con productos y opciones) de un negocio.
//
// La misma consulta que BusinessStore.loadStore, compartida por MenuView
// (carga única del menú: negocio + categorías en paralelo) y por
// BusinessStore cuando se usa sin MenuView (ficha del negocio).
// Nunca lanza: si la consulta falla devuelve [] (como el catch de
// loadStore, que dejaba el menú vacío en vez de romper la página).

import { sb } from './supabase.js';
import { saveMenuCache, readMenuCache, saveMenuNamesCache, readMenuNamesCache, saveMenuCategoryProducts } from './offlineCache.js';

const SELECT_WITH_IMAGE = 'id,name,sort_order,image_url,available_from,available_to,store_products(id,name,description,price,image_url,is_available,sort_order,category_id,promotion,store_product_options(id,name,type,is_required,store_option_values(id,label,extra_price)))';
const SELECT_FALLBACK = 'id,name,sort_order,store_products(id,name,description,price,image_url,is_available,sort_order,category_id,promotion,store_product_options(id,name,type,is_required,store_option_values(id,label,extra_price)))';
// El mismo select de productos que el árbol completo, sin la envoltura
// de categoría: para pedir los productos de UNA categoría sola.
const SELECT_PRODUCTS_ONLY = 'id,name,description,price,image_url,is_available,sort_order,category_id,promotion,store_product_options(id,name,type,is_required,store_option_values(id,label,extra_price))';
// Solo nombres de categoría (S7, ficha lenta): la primera carga del
// menú pinta pestañas y skeleton sin descargar los ~272 KB del árbol
// completo de Barbarella (38 categorías, 893 productos).
const SELECT_NAMES = 'id,name,sort_order,image_url,available_from,available_to';

// Nombres de categorías del menú, sin productos (S7). Nunca lanza
// cuando hay copia guardada: sin red devuelve los últimos nombres
// guardados, o los del árbol guardado. Pero si NO hay copia guardada,
// el error SÍ se lanza (EVENTOS-R1, tanda 3): antes se devolvía [] y
// react-query marcaba éxito con lista vacía, así que el menú mostraba
// «Menú no disponible» como si fuera un dato y sin reintentar. Ahora el
// error deja que react-query reintente en silencio (MenuView) y, mientras,
// la sección sigue en skeleton en vez de vacía.
export async function fetchStoreCategoryNames(businessId) {
  if (!businessId) return [];
  const cachedNames = () => readMenuNamesCache(businessId)
    ?? (readMenuCache(businessId) || []).map(({ store_products: _p, ...rest }) => rest)
    ?? [];
  let data;
  try {
    data = await sb.get('store_categories', `?business_id=eq.${businessId}&select=${SELECT_NAMES}&order=sort_order.asc`);
  } catch (err) {
    const cached = cachedNames();
    if (cached.length > 0) return cached;
    throw err;
  }
  if (!data) {
    const cached = cachedNames();
    if (cached.length > 0) return cached;
    throw new Error('store-category-names: sin respuesta y sin copia guardada');
  }
  saveMenuNamesCache(businessId, data);
  return data;
}

// Productos de UNA categoría (S7): una sola fila de store_categories
// con sus productos embebidos. Nunca lanza cuando hay copia guardada:
// sin red devuelve los productos de esa categoría del árbol guardado.
// Pero si NO hay copia guardada, el error SÍ se lanza (EVENTOS-R1,
// tanda 3): antes se devolvía [] y la categoría se trataba como vacía
// y se filtraba, así que un fallo de red borraba la sección en silencio.
// Ahora react-query reintenta en silencio (MenuView) y la sección sigue
// en skeleton mientras tanto.
export async function fetchStoreProductsByCategory(businessId, categoryId) {
  if (!businessId || !categoryId) return [];
  const fallback = () => {
    const tree = readMenuCache(businessId) || [];
    const cat = tree.find((c) => c && c.id === categoryId);
    return [...(cat?.store_products || [])].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  };
  let data;
  try {
    data = await sb.get('store_categories', `?business_id=eq.${businessId}&id=eq.${categoryId}&select=id,store_products(${SELECT_PRODUCTS_ONLY})`);
  } catch (err) {
    const cached = fallback();
    if (cached.length > 0) return cached;
    throw err;
  }
  if (!data) {
    const cached = fallback();
    if (cached.length > 0) return cached;
    throw new Error('store-products: sin respuesta y sin copia guardada');
  }
  if (!data[0]) return fallback();
  // PostgREST no ordena los recursos anidados: se ordenan aquí.
  const products = [...(data[0].store_products || [])].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  saveMenuCategoryProducts(businessId, categoryId, products);
  return products;
}

// Productos con promoción activa del menú (S7): consulta propia y
// ligera para que el carrusel de promos no dependa de haber cargado
// todas las categorías. Sin promoción el campo es {} (no null), así
// que el filtro es sobre la clave `enabled` del JSON, no `is.null`
// (verificado en vivo con Barbarella: 0 promos, 3,5 KB frente a los
// 276 KB del árbol). El cliente sigue aplicando el horario y la
// vigencia con isPromotionActive, como antes. Nunca lanza.
export async function fetchStorePromotions(businessId) {
  if (!businessId) return [];
  let data;
  try {
    data = await sb.get('store_categories', `?business_id=eq.${businessId}&select=id,name,store_products(${SELECT_PRODUCTS_ONLY})&store_products.promotion->>enabled=eq.true&order=sort_order.asc`);
  } catch {
    return [];
  }
  if (!data) return [];
  const out = [];
  data.forEach((cat) => {
    (cat.store_products || []).forEach((product) => {
      out.push({ ...product, cat_name: cat.name });
    });
  });
  return out;
}

export async function fetchStoreCategories(businessId) {
  if (!businessId) return [];
  let data;
  try {
    // Primero con image_url (para el fallback de imagen de categoría).
    data = await sb.get('store_categories', `?business_id=eq.${businessId}&select=${SELECT_WITH_IMAGE}&order=sort_order.asc`);
  } catch {
    // Fallback: sin image_url (por si la columna no tiene permisos aún).
    // Tampoco trae available_from/available_to: sin la migración, las
    // categorías se tratan como siempre visibles.
    try {
      data = await sb.get('store_categories', `?business_id=eq.${businessId}&select=${SELECT_FALLBACK}&order=sort_order.asc`);
    } catch {
      // Sin internet (o con la consulta fallida): el último menú visto.
      // Esta función nunca lanza por diseño: sin copia guardada se
      // devuelve [] como antes.
      return readMenuCache(businessId) ?? [];
    }
  }
  if (!data) return readMenuCache(businessId) ?? [];
  // PostgREST no ordena los recursos anidados: se ordenan aquí.
  data.forEach((cat) => {
    if (cat.store_products) {
      cat.store_products = [...cat.store_products].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
    }
  });
  saveMenuCache(businessId, data);
  return data;
}
