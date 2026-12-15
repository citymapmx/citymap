// Caché de lo último visto: ficha y menú de un negocio.
//
// El muro ya se guarda por ciudad (cg_data_<ciudad>_v5 y cg_mapPins_<ciudad>),
// pero la ficha (fetchFullBusiness) y el menú (fetchStoreCategories) solo
// vivían en la memoria de React Query: al cerrar la app sin internet no
// había nada que mostrar. Aquí se guardan en localStorage la última ficha
// y el último menú vistos, para servirlos cuando la red falla.
//
// Opción B (13 dic 2026, Jonathan): lo guardado ya no es solo rescate
// offline, también se PINTA al instante al reabrir la ficha o el menú
// (stale-while-revalidate en DetailView/MenuView con initialData +
// initialDataUpdatedAt de React Query) y se refresca por detrás solo
// si pasó el TTL de su sección (lib/cacheTtl.js). Para eso cada
// guardado estampa su `savedAt` en el índice (la forma de cada entrada
// no cambia: la ficha sigue siendo el objeto y el menú el arreglo).
// Una caché vieja sin sello se pinta igual, pero se revalida siempre.
//
// Reglas:
// - Nunca lanza: sin localStorage o sin cuota, leer devuelve null y
//   guardar devuelve false.
// - Máximo 20 entradas por tipo (LRU por orden de guardado): al pasar de
//   20 se borra la más vieja. La lista índice vive en cg_offline_index.
// - La ficha se guarda SIN reviews: DetailView las extrae aparte del
//   resultado de fetchFullBusiness y las reseñas cambian mucho; sin
//   internet la ficha se ve sin reseñas.
// - Las fotos NO se guardan: son URLs remotas y sin internet no cargan;
//   sin internet la ficha y el menú se ven en texto.

import { safeSetItem } from './safeStorage.js';

export const OFFLINE_BIZ_PREFIX = 'cg_biz_';
export const OFFLINE_MENU_PREFIX = 'cg_menu_';
// Nombres de categorías del menú (S7, ficha lenta): la primera carga
// del menú ya no descarga el árbol completo, así que los nombres
// tienen su propia entrada versionada (`_v2`) en vez de reutilizar la
// del árbol: una lectura vieja del árbol no debe interpretarse como
// nombres, ni viceversa.
export const OFFLINE_MENU_NAMES_PREFIX = 'cg_menu_names_v2_';
export const OFFLINE_CACHE_INDEX_KEY = 'cg_offline_index';
export const OFFLINE_CACHE_MAX = 20;

const readJson = (key) => {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const asRecord = (value) => (
  value && typeof value === 'object' && !Array.isArray(value) ? value : {}
);

// Índice: listas LRU de siempre (`biz`, `menu`) + metadatos de la
// opción B. `savedAt` lleva un sello por sección (ficha, nombres del
// menú, árbol completo y productos por categoría: refrescar una
// categoría no rejuvenece a las demás) y `bizSlug` permite encontrar
// la ficha guardada por slug sin parsear las 20 entradas al abrir un
// enlace directo. Un índice viejo sin metadatos se lee igual.
const readIndex = () => {
  const parsed = readJson(OFFLINE_CACHE_INDEX_KEY);
  if (!parsed || typeof parsed !== 'object') {
    return { biz: [], menu: [], savedAt: { biz: {}, menuNames: {}, menuTree: {}, menuCats: {} }, bizSlug: {} };
  }
  const savedAt = asRecord(parsed.savedAt);
  return {
    biz: Array.isArray(parsed.biz) ? parsed.biz.filter((id) => typeof id === 'string') : [],
    menu: Array.isArray(parsed.menu) ? parsed.menu.filter((id) => typeof id === 'string') : [],
    savedAt: {
      biz: asRecord(savedAt.biz),
      menuNames: asRecord(savedAt.menuNames),
      menuTree: asRecord(savedAt.menuTree),
      menuCats: asRecord(savedAt.menuCats),
    },
    bizSlug: asRecord(parsed.bizSlug),
  };
};

const writeIndex = (index) => safeSetItem(OFFLINE_CACHE_INDEX_KEY, JSON.stringify(index));

const savedAtOf = (value) => {
  const ms = Number(value);
  return Number.isFinite(ms) && ms > 0 ? ms : 0;
};

// Registra el id como el más reciente de su tipo, aplica los
// metadatos del guardado y borra los más viejos si se pasa del
// máximo. Nunca lanza.
const touchIndex = (kind, id, applyMeta) => {
  try {
    const index = readIndex();
    const list = index[kind].filter((entry) => entry !== id);
    list.push(id);
    while (list.length > OFFLINE_CACHE_MAX) {
      const oldest = list.shift();
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem(`${kind === 'biz' ? OFFLINE_BIZ_PREFIX : OFFLINE_MENU_PREFIX}${oldest}`);
          // La entrada de nombres (S7) comparte la lista LRU del menú:
          // al evictar un negocio se borran árbol y nombres juntos.
          if (kind === 'menu') localStorage.removeItem(`${OFFLINE_MENU_NAMES_PREFIX}${oldest}`);
        }
      } catch {
        // Seguir: el índice es lo que manda.
      }
      // Solo los metadatos de su tipo: la ficha y el menú del mismo
      // negocio tienen LRU independientes.
      if (kind === 'biz') {
        delete index.savedAt.biz[oldest];
        delete index.bizSlug[oldest];
      } else {
        delete index.savedAt.menuNames[oldest];
        delete index.savedAt.menuTree[oldest];
        delete index.savedAt.menuCats[oldest];
      }
    }
    index[kind] = list;
    applyMeta?.(index);
    writeIndex(index);
  } catch {
    // El índice es un derivado: si no se puede escribir, la entrada
    // guardada sigue sirviendo aunque no entre en el LRU.
  }
};

export const readBizCache = (bizId) => {
  if (!bizId) return null;
  const parsed = readJson(`${OFFLINE_BIZ_PREFIX}${bizId}`);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  return parsed;
};

export const saveBizCache = (bizId, biz, nowMs = Date.now()) => {
  if (!bizId || !biz || typeof biz !== 'object' || Array.isArray(biz)) return false;
  // Sin reviews: DetailView las extrae aparte del resultado.
  const { reviews: _reviews, ...withoutReviews } = biz;
  const ok = safeSetItem(`${OFFLINE_BIZ_PREFIX}${bizId}`, JSON.stringify(withoutReviews));
  if (ok) {
    const id = String(bizId);
    touchIndex('biz', id, (index) => {
      index.savedAt.biz[id] = nowMs;
      if (typeof biz.slug === 'string' && biz.slug) {
        index.bizSlug[id] = { slug: biz.slug, city_slug: biz.city_slug || null };
      }
    });
  }
  return ok;
};

// Campos JSON de la ficha que PostgREST puede devolver como texto:
// al pintar la guardada deben venir como objeto/arreglo, igual que
// los parsea el enlace directo de App.jsx.
const parseBizJsonFields = (biz) => {
  if (!biz || typeof biz !== 'object') return biz;
  const out = { ...biz };
  for (const field of ['schedule', 'social_links', 'booking_config', 'blocked_slots', 'photos']) {
    if (typeof out[field] === 'string') {
      try { out[field] = JSON.parse(out[field]); } catch { out[field] = field === 'photos' ? [] : {}; }
    }
  }
  return out;
};

// Entrada de ficha para SWR: { data, savedAt } o null. savedAt 0 =
// caché anterior a la opción B (sin sello): se pinta y se revalida.
export const readBizCacheEntry = (bizId) => {
  const data = readBizCache(bizId);
  if (!data) return null;
  return {
    data: parseBizJsonFields(data),
    savedAt: savedAtOf(readIndex().savedAt.biz[String(bizId)]),
  };
};

// Ficha guardada por slug (enlace directo / menú directo, donde aún
// no se conoce el id). `candidates` son los slugs posibles de la URL
// (corto y con prefijo de ciudad); si se conoce la ciudad, una ficha
// de otra ciudad con el mismo slug corto no debe pintarse. Primero
// se busca en los metadatos del índice; las entradas viejas sin
// metadatos se revisan parseando, de la más reciente a la más vieja.
export const readBizCacheEntryBySlug = (candidates, { citySlug = null } = {}) => {
  const wanted = (Array.isArray(candidates) ? candidates : [candidates])
    .filter((slug) => typeof slug === 'string' && slug);
  if (wanted.length === 0) return null;
  const index = readIndex();
  const matches = (slug, entryCity) => {
    if (!slug || !wanted.includes(slug)) return false;
    if (!citySlug || !entryCity || entryCity === citySlug) return true;
    // Slug con prefijo de la ciudad de la URL: es de esa ciudad
    // aunque el city_slug guardado diga otra cosa (zona metropolitana).
    return wanted.some((candidate) => candidate.startsWith(`${citySlug}-`) && candidate === slug);
  };
  for (const id of [...index.biz].reverse()) {
    const meta = index.bizSlug[id];
    if (meta && matches(meta.slug, meta.city_slug)) {
      const entry = readBizCacheEntry(id);
      if (entry) return entry;
    }
  }
  for (const id of [...index.biz].reverse()) {
    if (index.bizSlug[id]) continue;
    const entry = readBizCacheEntry(id);
    if (entry && matches(entry.data.slug, entry.data.city_slug)) return entry;
    if (entry && wanted.includes(String(entry.data.id))) return entry;
  }
  return null;
};

// Fusión ficha guardada + fila de la lista (la tarjeta que tocó el
// usuario): la guardada completa lo que la lista no trae
// (descripción, dirección, horario, web) y la lista manda en lo que
// sí trae con valor (nombre, foto, plan, rating), para que la ficha
// abra igual que la tarjeta y no salte al refrescar por detrás. Los
// vacíos de la lista (null, '', []) no borran lo guardado.
export const mergeCachedBusiness = (selected, cached) => {
  if (!cached) return selected || null;
  if (!selected) return parseBizJsonFields(cached);
  const out = { ...parseBizJsonFields(cached) };
  for (const [key, value] of Object.entries(selected)) {
    if (value == null || value === '') continue;
    if (Array.isArray(value) && value.length === 0) continue;
    out[key] = value;
  }
  delete out.reviews;
  return out;
};

export const readMenuCache = (bizId) => {
  if (!bizId) return null;
  const parsed = readJson(`${OFFLINE_MENU_PREFIX}${bizId}`);
  if (!Array.isArray(parsed)) return null;
  return parsed;
};

export const saveMenuCache = (bizId, categories, nowMs = Date.now()) => {
  if (!bizId || !Array.isArray(categories)) return false;
  const ok = safeSetItem(`${OFFLINE_MENU_PREFIX}${bizId}`, JSON.stringify(categories));
  if (ok) {
    const id = String(bizId);
    touchIndex('menu', id, (index) => {
      index.savedAt.menuTree[id] = nowMs;
      // Árbol completo fresco: todas sus categorías quedan frescas.
      const cats = {};
      for (const cat of categories) {
        if (cat?.id) cats[cat.id] = nowMs;
      }
      index.savedAt.menuCats[id] = cats;
    });
  }
  return ok;
};

// Nombres de categorías del menú (S7): la primera carga del menú solo
// pide nombres, así que se guardan aparte del árbol completo. Sin
// internet, MenuView pinta las pestañas desde aquí.
export const readMenuNamesCache = (bizId) => {
  if (!bizId) return null;
  const parsed = readJson(`${OFFLINE_MENU_NAMES_PREFIX}${bizId}`);
  if (!Array.isArray(parsed)) return null;
  return parsed;
};

export const saveMenuNamesCache = (bizId, names, nowMs = Date.now()) => {
  if (!bizId || !Array.isArray(names)) return false;
  const ok = safeSetItem(`${OFFLINE_MENU_NAMES_PREFIX}${bizId}`, JSON.stringify(names));
  if (ok) {
    const id = String(bizId);
    touchIndex('menu', id, (index) => { index.savedAt.menuNames[id] = nowMs; });
  }
  return ok;
};

// Productos de UNA categoría (S7): al cargar una categoría se fusionan
// sus productos en el árbol guardado, para que el árbol offline no se
// quede viejo cuando ya no se descarga completo. Si no hay árbol, se
// guarda la categoría sola (sin nombre: los nombres viven en su propia
// entrada); readMenuCache sigue devolviendo el árbol con la forma de
// siempre.
export const saveMenuCategoryProducts = (bizId, categoryId, products, nowMs = Date.now()) => {
  if (!bizId || !categoryId || !Array.isArray(products)) return false;
  const tree = readMenuCache(bizId) || [];
  const idx = tree.findIndex((c) => c && c.id === categoryId);
  if (idx >= 0) {
    tree[idx] = { ...tree[idx], store_products: products };
  } else {
    tree.push({ id: categoryId, store_products: products });
  }
  const ok = safeSetItem(`${OFFLINE_MENU_PREFIX}${bizId}`, JSON.stringify(tree));
  if (ok) {
    const id = String(bizId);
    touchIndex('menu', id, (index) => {
      // Solo esta categoría rejuvenece: el sello del árbol no se
      // toca, o las demás categorías se darían por frescas sin serlo.
      const cats = asRecord(index.savedAt.menuCats[id]);
      cats[categoryId] = nowMs;
      index.savedAt.menuCats[id] = cats;
    });
  }
  return ok;
};

// Agotar/reactivar desde Pedidos (14 dic 2026, Barbarella): el dueño
// marca Pasta Amatriciana agotada y su propio teléfono seguía
// sirviendo el menú guardado (TTL 30 min) con el producto normal y
// botón +. Al guardar se parchea SOLO ese producto en el árbol
// guardado, sin tocar los sellos savedAt: el resto del menú no se
// rejuvenece y revalida cuando le tocaba, pero este producto ya
// pinta agotado al reabrir. Sin árbol guardado no hay nada que
// parchear (la invalidación de React Query trae el dato fresco).
export const updateMenuCacheProductAvailability = (bizId, productId, isAvailable) => {
  if (!bizId || !productId) return false;
  const tree = readMenuCache(bizId);
  if (!tree) return false;
  let changed = false;
  const nextTree = tree.map((cat) => {
    if (!Array.isArray(cat?.store_products)) return cat;
    let catChanged = false;
    const products = cat.store_products.map((product) => {
      if (product?.id !== productId || product.is_available === isAvailable) return product;
      catChanged = true;
      return { ...product, is_available: isAvailable };
    });
    if (!catChanged) return cat;
    changed = true;
    return { ...cat, store_products: products };
  });
  if (!changed) return false;
  return safeSetItem(`${OFFLINE_MENU_PREFIX}${bizId}`, JSON.stringify(nextTree));
};

// ── Entradas SWR del menú (opción B) ────────────────────────────────
// Cada una devuelve { data, savedAt } o null si no hay nada guardado
// que pintar. savedAt 0 = sin sello: se pinta y se revalida.

export const readMenuCacheEntry = (bizId) => {
  const data = readMenuCache(bizId);
  if (!data) return null;
  return { data, savedAt: savedAtOf(readIndex().savedAt.menuTree[String(bizId)]) };
};

// Nombres guardados, o derivados del árbol completo si todas sus
// categorías traen nombre. Un árbol parcial (categorías guardadas de
// una en una, sin nombre) NO sirve como nombres: pintar pestañas sin
// nombre o incompletas sería peor que el esqueleto.
export const readMenuNamesCacheEntry = (bizId) => {
  const names = readMenuNamesCache(bizId);
  if (names) {
    return { data: names, savedAt: savedAtOf(readIndex().savedAt.menuNames[String(bizId)]) };
  }
  const treeEntry = readMenuCacheEntry(bizId);
  if (!treeEntry || treeEntry.data.length === 0) return null;
  if (!treeEntry.data.every((cat) => cat && cat.id && typeof cat.name === 'string' && cat.name)) return null;
  return {
    data: treeEntry.data.map(({ store_products: _products, ...rest }) => rest),
    savedAt: treeEntry.savedAt,
  };
};

// Productos guardados de una categoría, ordenados como los sirve la
// red. Un arreglo vacío guardado también es dato (categoría vacía):
// se pinta sin esqueleto y se revalida si pasó el TTL.
export const readMenuCategoryProductsEntry = (bizId, categoryId) => {
  if (!bizId || !categoryId) return null;
  const tree = readMenuCache(bizId);
  const cat = tree?.find((c) => c && c.id === categoryId);
  if (!cat || !Array.isArray(cat.store_products)) return null;
  const index = readIndex();
  const catSavedAt = savedAtOf(asRecord(index.savedAt.menuCats[String(bizId)])[categoryId]);
  return {
    data: [...cat.store_products].sort((a, b) => (a?.sort_order || 0) - (b?.sort_order || 0)),
    savedAt: catSavedAt || savedAtOf(index.savedAt.menuTree[String(bizId)]),
  };
};

// Productos guardados de varias categorías parseando el árbol una
// sola vez (el menú puede tener decenas de categorías y cientos de
// KB: parsearlo por categoría al pintar sería peor que la red).
// Devuelve Map<categoryId, { data, savedAt }> solo con las que
// tienen productos guardados.
export const readMenuCategoryProductsEntries = (bizId, categoryIds) => {
  const out = new Map();
  if (!bizId || !Array.isArray(categoryIds) || categoryIds.length === 0) return out;
  const tree = readMenuCache(bizId);
  if (!tree) return out;
  const index = readIndex();
  const catStamps = asRecord(index.savedAt.menuCats[String(bizId)]);
  const treeSavedAt = savedAtOf(index.savedAt.menuTree[String(bizId)]);
  const byId = new Map(tree.filter(Boolean).map((cat) => [cat.id, cat]));
  for (const categoryId of categoryIds) {
    const cat = byId.get(categoryId);
    if (!cat || !Array.isArray(cat.store_products)) continue;
    out.set(categoryId, {
      data: [...cat.store_products].sort((a, b) => (a?.sort_order || 0) - (b?.sort_order || 0)),
      savedAt: savedAtOf(catStamps[categoryId]) || treeSavedAt,
    });
  }
  return out;
};

// ¿El negocio tiene menú, según lo guardado? Para pintar el botón
// «VER MENÚ» de la ficha sin esperar a la red. null = no se sabe
// (nada guardado); un nombres vacío guardado sí es un «no» sabido.
export const readCachedHasMenuEntry = (bizId) => {
  const namesEntry = readMenuNamesCacheEntry(bizId);
  if (namesEntry) return { data: namesEntry.data.length > 0, savedAt: namesEntry.savedAt };
  const treeEntry = readMenuCacheEntry(bizId);
  if (treeEntry && treeEntry.data.length > 0) return { data: true, savedAt: treeEntry.savedAt };
  return null;
};

// Promos guardadas, derivadas del árbol solo si el árbol cubre todas
// las categorías conocidas: con un árbol parcial el carrusel de
// promos pintaría incompleto y saltaría al refrescar. El sello es el
// de la categoría más vieja (conservador).
export const readCachedMenuPromotionsEntry = (bizId) => {
  const namesEntry = readMenuNamesCacheEntry(bizId);
  const tree = readMenuCache(bizId);
  if (!namesEntry || !tree || namesEntry.data.length === 0) return null;
  const byId = new Map(tree.filter(Boolean).map((cat) => [cat.id, cat]));
  if (!namesEntry.data.every((cat) => Array.isArray(byId.get(cat.id)?.store_products))) return null;
  const index = readIndex();
  const catStamps = asRecord(index.savedAt.menuCats[String(bizId)]);
  const treeSavedAt = savedAtOf(index.savedAt.menuTree[String(bizId)]);
  let savedAt = Infinity;
  const data = [];
  for (const nameCat of namesEntry.data) {
    const cat = byId.get(nameCat.id);
    savedAt = Math.min(savedAt, savedAtOf(catStamps[nameCat.id]) || treeSavedAt);
    for (const product of cat.store_products) {
      if (product?.promotion?.enabled === true) {
        data.push({ ...product, cat_name: cat.name || nameCat.name });
      }
    }
  }
  return { data, savedAt: Number.isFinite(savedAt) ? savedAt : 0 };
};
