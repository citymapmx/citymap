import { searchCandidatePattern } from '../lib/searchPattern.js';
import { deriveEventBooking } from '../lib/eventDetails.js';
import { eventsDateFilterOr, localTodayStr } from '../lib/eventListing.js';
import { create } from 'zustand';
import { sb } from '../lib/supabase.js';
import { preloadFirstEventImage } from '../lib/eventPreload.js';

import { METRO_ZONES, updateMetroZones } from '../lib/utils.js';
import { boundingBox, nearbyCacheKey, nearbyPoolKind, shouldRecomputeNearby, sortNearbyBusinesses, NEARBY_DEFAULT_RADIUS_KM } from '../lib/nearby.js';
import { topLugaresCandidates } from '../lib/lugaresIncreibles.js';
import { safeSetItem } from '../lib/safeStorage.js';
import { sameRows } from '../lib/rowsFingerprint.js';
import { isCacheFresh, isSavedAtFresh, GOOGLE_RATINGS_CACHE_TTL_MS } from '../lib/cacheTtl.js';
import { hasCityPinsCache, readCityPinsCache, writeCityPinsCache, isCityPinsCacheFresh, cityPinsZoneCovers } from '../lib/cityPinsCache.js';
import { readCachedGoogleRatings, writeCachedGoogleRatings } from '../lib/googleRatings.js';
import { writeCitiesToLocalCaches } from '../lib/cityHeroImages.js';

const getCityFilterEq = (city) => {
  const zone = METRO_ZONES[city];
  return zone ? `city_slug=in.(${zone.join(',')})` : `city_slug=eq.${city}`;
};

export const getCityFilterOr = (city) => {
  const zone = METRO_ZONES[city];
  return zone ? zone.map(z => `city_slug.ilike.*${z}*`).join(',') : `city_slug.ilike.*${city}*`;
};

// Filtros PostgREST de la búsqueda/filtro de negocios por ciudad
// (INICIO-E1, 4 dic 2026): EXACTAMENTE los mismos que usa fetchMoreBiz
// para pedir las páginas — el conteo del total (countFilteredBiz) tiene
// que usar esta misma cadena, si no el contador y la lista discrepan.
// Sin select/order/limit/offset: solo filtros. El `query` se normaliza
// igual que en fetchMoreBiz (se quita el «Buscar » del sugerido).
export function buildBusinessSearchFilters({ targetCity, query, category, jsonTags = false }) {
  const q = (query || '').replace(/^(buscar|busca)\s+/i, '').trim();
  let filters = `status=eq.approved&plan=neq.menu&${getCityFilterEq(targetCity)}`;
  if (category && category !== "todas" && category !== "explorar") {
    // Simple match on category column for remote fetch
    filters += `&category=ilike.*${category}*`;
  }
  if (!q) return filters;
  // Quote PostgREST patterns before URL encoding, including punctuation.
  const pattern = JSON.stringify(`*${q}*`);
  const textFilters = ["name", "type", "category", "tagline", "description"].map(field => `${field}.ilike.${pattern}`);
  const candidate = searchCandidatePattern(q);
  if (candidate) {
    for (const field of ['name', 'type', 'category', 'tagline']) textFilters.push(`${field}.imatch.${JSON.stringify(candidate)}`);
  }
  const tags = jsonTags ? JSON.stringify([q]) : `{${JSON.stringify(q)}}`;
  return `${filters}&or=${encodeURIComponent(`(${[...textFilters, `tags.cs.${tags}`].join(',')})`)}`;
}

// Unión por id/slug, sin duplicados: el refetch de zona es un
// superconjunto del early fetch, pero fusionar es más seguro que
// reemplazar si algún filtro se comporta distinto.
const mergeById = (first, second) => {
  if (!Array.isArray(second)) return first;
  if (!Array.isArray(first)) return second;
  const seen = new Set(first.map(row => row?.id ?? row?.slug));
  return [...first, ...second.filter(row => row && !seen.has(row?.id ?? row?.slug))];
};

// Selects recortados del arranque (nov 2026, optimización 1): las
// consultas de eventos/experiencias/ciudades iban con select=* y
// bajaban columnas que nadie usa en el arranque. La lista es el mínimo
// que lee TODA la cadena de consumo — no solo la rueda:
// - Eventos: la ficha lee el objeto de la lista (no hay full fetch:
//   getEventBySlugOrId está sin usar) — description, website (de ahí
//   sale booking_config), lat/lng, is_recurring (píldora «Cada semana»),
//   status (homeEventSelection), visibility, user_id, biz_id, active.
//   La lista es la misma que ya usaba EventDetailModal para «Más
//   eventos». Fuera: updated_at, created_at, tag, currency, whatsapp
//   (medido: nadie los lee; −22,8 kB por arranque).
// - Experiencias: la ficha (ExperienceViewer) y la búsqueda de TripsView
//   leen description/description_en/title_en. Fuera: updated_at, status,
//   active, rating, review_count (nadie los lee).
// - Ciudades: civitatis_widget_code (38,8 kB, el 79 % de la tabla) solo
//   lo usa TripsView para el widget — se pide bajo demanda allí (ver
//   TripsView). Fuera también created_at. La zona metropolitana sale de
//   `state` (updateMetroZones), que SÍ va.
// - loadCityPins NO se recorta: schedule/rating/review_count los usa
//   «Lo más cerca de ti», booking_config es obligatoria en todas las
//   listas (botón «Reservar», test reservar_boton_siempre) y photos la
//   usan el popup del mapa y las tarjetas cercanas.
const EVENTS_SELECT = "id,title,title_en,description_en,slug,date,end_date,time,end_time,venue_name,venue_address,lat,lng,city_slug,img_url,img,status,description,event_category,is_recurring,biz_id,price,price_type,currency,website,visibility,active,updated_at";
// Select LIGERO para el listado del arranque (auditoría Supabase 24 nov 2026,
// PR #464): solo lo que leen las tarjetas y la hoja de compartir — título,
// galería, precio, duración, tema, personas, idiomas y booking_config (el
// fallback de duración lee booking_config.quick_facts). Medido en
// Guadalajara (58 filas): 141 KB gzip con el select completo → 10 KB con
// este. Fuera: description, description_en, meeting_point, meeting_url,
// route_url, includes, not_includes, faq, author_name, affiliate_products
// y biz_id — solo los usa la ficha, que pide la fila completa bajo demanda
// (experienceLookup.js) cuando se abre el detalle. Sin limit de filas: la
// ciudad mayor (Guadalajara) tiene 58 y la Revista las muestra todas con
// «Cargar más»; un limit rompería el listado.
// description/description_en YA NO van en el select del arranque
// (13 dic 2026, «tardó muchísimo» al entrar): medido en vivo en
// Guadalajara, eran 131 de los 142 KB gzip de esta consulta (67
// filas) y nadie en el inicio las pinta —TopImperdibles solo lee
// título y galería—. La búsqueda de Revista por palabra del cuerpo
// (INICIO-E3, 4 dic 2026) sigue funcionando: TripsView pide
// id+description+description_en al abrir la sección y las fusiona en
// el store (loadExperienceDescriptions). La ficha de un artículo ya
// pedía la fila completa bajo demanda (experienceLookup.js). De
// paso la caché de ciudad deja de guardar ~300 KB de descripciones
// que se parseaban en cada arranque.
const EXPERIENCES_SELECT = "id,slug,title,title_en,city_slug,price,duration,gallery,activity_type,theme,people,created_at,languages,booking_config,updated_at";
const CITIES_SELECT = "id,slug,name,state,country,country_code,lat,lng,bg_image,timezone,active";

let inFlightLoadPromise = null;
let inFlightCity = null;
let citiesRefreshPromise = null;
let googleRatingsInFlight = null;
let experienceDescriptionsInFlight = null;
let experienceDescriptionsKey = null;

// Frescura en sesión (14 dic 2026, Jonathan: «todo en general lo
// estoy sintiendo más lento» y «al cambiar la ciudad también se
// siente pesado»). Medido en vivo: cada consulta a Supabase tarda
// ~0,6–1,1 s desde la VM y la oleada de ciudad son ~13 consultas
// (cities, eventos, pines x2, banners, categories, city_categories,
// favoritos globales, experiencias, rifas, promos, cupones +
// destacados). Cambiar de ciudad y volver a la anterior un minuto
// después repetía la oleada ENTERA aunque todo siguiera en
// memoria/caché, compitiendo con el pintado en un gama baja.
// - Tablas globales (cities/categories/city_categories/favoritos
//   globales): no dependen de la ciudad; dentro de 5 min en la
//   misma sesión se reusan las filas crudas ya leídas (las
//   categorías se re-filtran por ciudad en cliente, como siempre).
// - Oleada de ciudad: si esa ciudad ya cargó completa hace menos
//   de 3 min en esta sesión y su caché local está completa/fresca
//   (fast-path), volver a ella no re-dispara la oleada: pinta la
//   caché y listo. loadData() sin ciudad explícita (arranque,
//   cierre del Admin tras editar, reintentos) SIEMPRE revalida.
export const GLOBAL_TABLES_FRESH_MS = 5 * 60 * 1000;
export const CITY_WAVE_FRESH_MS = 3 * 60 * 1000;
let citiesLoadedAt = 0;
let categoriesRaw = null;
let categoriesLoadedAt = 0;
let cityCategoriesRaw = null;
let cityCategoriesLoadedAt = 0;
let globalFavsLoadedAt = 0;
const cityWaveLoadedAt = new Map();
const homeHighlightsByCity = new Map();
const isFreshAt = (loadedAt, ttlMs) => loadedAt > 0 && Date.now() - loadedAt < ttlMs;

// ¿Falló DE VERDAD el núcleo de datos? (14 dic 2026, Jonathan:
// «me apareció un mensaje que no pudo encontrar los datos y me iba
// mostrar lo guardado» en uso normal). Antes cualquier tabla core
// que fallara (banners O categories O city_categories) marcaba
// dbError y App enseñaba «Problema de conexión o base de datos.
// Mostrando info guardada.». La regresión que lo disparó siempre:
// #741 recortó el select de categories a columnas supuestas e
// incluyó `emoji`, que NO existe en categories (verificado en vivo:
// 400 42703 «column categories.emoji does not exist» en cada
// arranque/cambio de ciudad). Eso además dejaba las categorías sin
// refrescar y cityWaveLoadedAt sin marcar, así que la oleada de
// ciudad se repetía entera: el mensaje y parte de la lentitud eran
// el mismo bug. Regla nueva: dbError (y su aviso) solo si TODAS las
// fuentes core fallaron —sin red o base caída, mostrando lo
// guardado es la verdad—; si una tabla falla y las demás llegan, esa
// sección se queda con su caché en silencio.
export function isCoreDataFailure(results) {
  return Array.isArray(results) && results.length > 0 && results.every(rows => !Array.isArray(rows));
}

const updateCityCache = (key, updates) => {
  try {
    const existing = JSON.parse(localStorage.getItem(key) || "{}");
    // H2 (velocidad, 5 dic 2026) + opción A (13 dic 2026): estampar
    // cuándo se guardó en cada escritura de red. El fast-path del
    // splash vale con caché de hasta 72 h (lib/cacheTtl.js), ya no
    // solo del día: la de ayer pinta al abrir y refresca por detrás.
    // `savedDay` se sigue estampando por compatibilidad con lectores
    // viejos; la frescura se decide con `savedAt`. Un caché sin sello
    // (anterior a H2) nunca se toma como «listo».
    safeSetItem(key, JSON.stringify({ ...existing, ...updates, savedDay: localTodayStr(), savedAt: Date.now() }));
  } catch (err) {
    console.warn("City cache write error", err);
  }
};

let businessLoadId = 0;
let cityPinsLoadId = 0;
// Reintento único de loadData tras fallar los pines (2 dic 2026,
// rendimiento gama baja): el auto-reintento del splash solo cubre su
// propia ventana; si el fallo llega tarde (timeout a los 15 s) el splash
// ya salió y nadie reintenta. Una sola vez por ciudad hasta que los
// pines vuelvan a cargar bien: si el reintento vuelve a fallar no se
// insiste (el botón manual del splash sigue ahí cuando aplica).
let pinsRetryCity = null;
let pinsRetryTimer = null;
let cityPinsPromise = null;
let cityPinsPromiseCity = null;
const highlightRequests = new Map();
const nearbyRequests = new Map();

// Revalidación diferida (velocidad, 5 dic 2026 — arreglo nº 1 del
// perfilado del arranque en caliente): en la 2ª visita la oleada de
// revalidación (cities, events, businesses ×2, experiences) se dispara
// al arrancar y sus callbacks (112–517 ms de supabase-js) compiten con
// el montaje del fast-path (H2): si las respuestas llegan primero, el
// contenido sale a los ~3,2 s; si gana el montaje, a los ~1,9 s. Con el
// fast-path tomado (caché completa dentro del TTL de 72 h) la oleada se lanza cuando
// el hilo queda libre tras el primer pintado — requestIdleCallback con
// tope, o doble rAF / setTimeout donde no hay idle callback — y el
// contenido monta siempre en el tiempo del caso rápido. La
// revalidación sigue ocurriendo igual (mismas consultas, mismos set):
// solo se mueve en el tiempo, y el tope garantiza que ocurra aunque el
// hilo nunca quede idle o la pestaña esté en segundo plano. En frío
// (sin fast-path) la oleada sale inmediata, como siempre: ahí la red
// ES el contenido.
const REVALIDATION_IDLE_TIMEOUT_MS = 1500;
let deferredRevalidationTimer = null;
let deferredRevalidationIdleId = null;
let deferredRevalidationRafId = null;
let deferredRevalidationFallbackTimer = null;
let deferredRevalidationCity = null;
let deferredRevalidationResolve = null;
// Generación de la oleada programada: los callbacks que no se pueden
// cancelar (el setTimeout 0 del fallback, el segundo rAF) se anulan
// comprobando que su generación sigue siendo la vigente.
let deferredRevalidationGen = 0;

const cancelDeferredRevalidation = () => {
  deferredRevalidationGen++;
  if (deferredRevalidationTimer !== null) { clearTimeout(deferredRevalidationTimer); deferredRevalidationTimer = null; }
  if (deferredRevalidationFallbackTimer !== null) { clearTimeout(deferredRevalidationFallbackTimer); deferredRevalidationFallbackTimer = null; }
  if (deferredRevalidationIdleId !== null && typeof cancelIdleCallback === 'function') { cancelIdleCallback(deferredRevalidationIdleId); deferredRevalidationIdleId = null; }
  if (deferredRevalidationRafId !== null && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(deferredRevalidationRafId); deferredRevalidationRafId = null; }
  deferredRevalidationCity = null;
  if (deferredRevalidationResolve) {
    const resolve = deferredRevalidationResolve;
    deferredRevalidationResolve = null;
    resolve(undefined);
  }
};

const scheduleDeferredRevalidation = (city, run) => {
  cancelDeferredRevalidation();
  deferredRevalidationCity = city;
  const gen = ++deferredRevalidationGen;
  let fired = false;
  const done = new Promise((resolve) => { deferredRevalidationResolve = resolve; });
  const fire = () => {
    if (fired || gen !== deferredRevalidationGen) return;
    fired = true;
    if (deferredRevalidationTimer !== null) { clearTimeout(deferredRevalidationTimer); deferredRevalidationTimer = null; }
    if (deferredRevalidationFallbackTimer !== null) { clearTimeout(deferredRevalidationFallbackTimer); deferredRevalidationFallbackTimer = null; }
    deferredRevalidationIdleId = null;
    deferredRevalidationRafId = null;
    deferredRevalidationCity = null;
    const resolve = deferredRevalidationResolve;
    deferredRevalidationResolve = null;
    Promise.resolve().then(run).then(resolve, resolve);
  };
  if (typeof requestIdleCallback === 'function') {
    deferredRevalidationIdleId = requestIdleCallback(fire, { timeout: REVALIDATION_IDLE_TIMEOUT_MS });
  } else if (typeof requestAnimationFrame === 'function') {
    // Sin requestIdleCallback: tras el siguiente pintado (doble rAF).
    deferredRevalidationRafId = requestAnimationFrame(() => {
      deferredRevalidationRafId = null;
      requestAnimationFrame(fire);
    });
  } else {
    // Sin rAF (Node/tests): al siguiente tick.
    deferredRevalidationFallbackTimer = setTimeout(fire, 0);
  }
  // Tope: la revalidación ocurre sí o sí aunque el hilo nunca quede
  // idle o la pestaña esté en segundo plano (requestIdleCallback no
  // dispara ahí). Si el idle ya disparó, el guarda `fired` lo anula.
  deferredRevalidationTimer = setTimeout(fire, REVALIDATION_IDLE_TIMEOUT_MS);
  return done;
};

export const useDataStore = create((set, get) => ({
  events: [], setEvents: (val) => set(s => ({ events: typeof val === 'function' ? val(s.events) : val })),
  experiences: [], setExperiences: (val) => set(s => ({ experiences: typeof val === 'function' ? val(s.experiences) : val })),
  raffles: [], setRaffles: (val) => set(s => ({ raffles: typeof val === 'function' ? val(s.raffles) : val })),
  promos: [], setPromos: (val) => set(s => ({ promos: typeof val === 'function' ? val(s.promos) : val })),
  coupons: [], setCoupons: (val) => set(s => ({ coupons: typeof val === 'function' ? val(s.coupons) : val })),
  banners: [], setBanners: (val) => set(s => ({ banners: typeof val === 'function' ? val(s.banners) : val })),
  reviews: [], setReviews: (val) => set(s => ({ reviews: typeof val === 'function' ? val(s.reviews) : val })),
  cats: [], setCats: (val) => set(s => ({ cats: typeof val === 'function' ? val(s.cats) : val })),
  cityCats: [],
  cities: [], setCities: (val) => set(s => ({ cities: typeof val === 'function' ? val(s.cities) : val })),
  // Caché de calificaciones de Google (rating + conteo, refresco mensual en
  // servidor). Se carga completo, también vencido: desde el 13 dic 2026
  // (Jonathan, caso Barbarella) el último dato cacheado se sigue
  // mostrando etiquetado como Google en tarjeta y ficha, sin refrescar
  // (cobra); expiresAt viaja para que el JSON-LD solo declare el
  // vigente. Sin dato en caché, la tarjeta usa el conteo de CityMap.
  // Opción B (13 dic 2026): el mapa también se guarda en el teléfono
  // (lib/googleRatings.js) y arranca desde ahí, así la tarjeta pinta
  // el rating de Google desde el primer fotograma sin esperar a la
  // tabla; la tabla solo se re-lee si el guardado tiene más de 7 días
  // (el refresco del servidor es mensual).
  googleRatings: readCachedGoogleRatings()?.ratings || {},
  googleRatingsLoaded: false,
  // force (17 dic 2026, caso Qin Gran Plaza): la ficha de un negocio de
  // pago con place_id pero SIN entrada en el mapa guardado re-lee la
  // tabla aunque el guardado del teléfono siga «fresco» (<7 días). Sin
  // esto, una fila nueva en google_ratings_cache (tanda de reseñas)
  // tardaba hasta 7 días en llegar al encabezado y las tarjetas,
  // aunque abajo la sección en vivo ya mostrara «4.4 ★ (1,291)».
  loadGoogleRatings: async (force = false) => {
    if (googleRatingsInFlight) return googleRatingsInFlight;
    if (get().googleRatingsLoaded && !force) return undefined;
    // Lo guardado en el teléfono manda primero: si está dentro del
    // TTL de 7 días no se pide nada a la red en este arranque.
    const cached = readCachedGoogleRatings();
    if (cached && Object.keys(get().googleRatings).length === 0 && Object.keys(cached.ratings).length > 0) {
      set({ googleRatings: cached.ratings });
    }
    if (!force && cached && isSavedAtFresh(cached.savedAt, Date.now(), GOOGLE_RATINGS_CACHE_TTL_MS)) {
      set({ googleRatingsLoaded: true });
      return undefined;
    }
    googleRatingsInFlight = (async () => {
      try {
        const rows = await sb.getAll("google_ratings_cache", "?select=business_id,rating,review_count,expires_at&order=business_id.asc");
        if (!Array.isArray(rows)) throw new Error("Invalid Google ratings response");
        const map = {};
        rows.forEach(r => {
          if (!r?.business_id) return;
          map[r.business_id] = { rating: r.rating != null ? Number(r.rating) : null, count: Number(r.review_count) || 0, expiresAt: r.expires_at || null };
        });
        writeCachedGoogleRatings(map);
        // Rapidez H11 (10 dic 2026): si el mapa es el mismo que ya está
        // en memoria no se publica: el set() re-ordenaba «Mejor
        // calificados» tras el montaje aunque nada hubiera cambiado. Solo
        // se marca como cargado para no volver a pedirlo en la sesión.
        // (No se toca el refresco del caché: Jonathan no lo quiere.)
        const same = JSON.stringify(Object.entries(map).sort()) === JSON.stringify(Object.entries(get().googleRatings).sort());
        set(same ? { googleRatingsLoaded: true } : { googleRatings: map, googleRatingsLoaded: true });
      } catch (err) {
        // Sin red se queda lo guardado en el teléfono (ya pintado):
        // no se marca como cargado para reintentar en otro arranque,
        // pero tampoco se borra el rating que ya se ve.
        console.warn("Could not load Google ratings cache", err);
      } finally {
        googleRatingsInFlight = null;
      }
    })();
    return googleRatingsInFlight;
  },
  // Dato en vivo de la sección «Reseñas en Google» (rating + conteo que
  // ya se pidieron para los textos): alimenta el mismo mapa que leen
  // encabezado y tarjetas, para que arriba deje de decir «Sin reseñas
  // aún» en la misma visita aunque la fila aún no esté en el guardado
  // del teléfono. No copia nada a businesses ni toca reseñas propias.
  // Se persiste conservando el savedAt original: fusionar un negocio
  // no debe extender el TTL de 7 días del resto del mapa.
  mergeGoogleRating: (businessId, rating, count) => {
    const r = rating == null || rating === '' ? NaN : Number(rating);
    const c = Number(count);
    if (!businessId || !Number.isFinite(r) || r <= 0 || r > 5 || !Number.isFinite(c) || c <= 0) return;
    const prev = get().googleRatings[businessId];
    if (prev && Number(prev.rating) === r && Number(prev.count) === c) return;
    const map = { ...get().googleRatings, [businessId]: { rating: r, count: c, expiresAt: prev?.expiresAt || null } };
    set({ googleRatings: map });
    const cached = readCachedGoogleRatings();
    writeCachedGoogleRatings(map, undefined, cached?.savedAt || Date.now());
  },
  refreshCities: async (force = false) => {
    if(citiesRefreshPromise) return citiesRefreshPromise;
    // Ciudades frescas en sesión: no re-descargar la tabla en cada
    // cambio de ciudad ni al abrir el selector (14 dic 2026). El
    // Admin fuerza tras editar una ciudad (refreshCities(true)).
    if(!force && get().cities.length > 0 && isFreshAt(citiesLoadedAt, GLOBAL_TABLES_FRESH_MS)) {
      return get().cities;
    }
    citiesRefreshPromise=(async()=>{
      try {
        const rows=await sb.get('cities',`?select=${CITIES_SELECT}&order=name.asc`);
        if(!Array.isArray(rows)) throw new Error('Invalid cities response');
        const cities=rows.filter(Boolean);
        citiesLoadedAt = Date.now();
        // Foto de ciudad borrada que repintaba al reabrir (14 dic
        // 2026, Tepic): la caché local cg_data_* guarda `ci` con el
        // bg_image viejo y loadData pinta desde ahí antes de
        // revalidar. Con la lista fresca de base se deja el `ci` de
        // cada caché como vino, sin alargar su TTL.
        if (typeof localStorage !== 'undefined') writeCitiesToLocalCaches(localStorage, cities);
        // Rapidez H11: si son las mismas no se publica un arreglo
        // nuevo (re-renderizaba selector, detección GPS y home).
        if (!sameRows(get().cities, cities)) set({cities});
        updateMetroZones(cities);
        return cities;
      } catch(error) {
        console.warn('Could not refresh cities',error);
        return get().cities;
      } finally { citiesRefreshPromise=null; }
    })();
    return citiesRefreshPromise;
  },
  // Descripciones de experiencias bajo demanda (13 dic 2026): fuera
  // del arranque (131 de 142 KB gzip en Guadalajara), solo las lee la
  // búsqueda de Revista por cuerpo. TripsView llama esto al abrir la
  // sección; se piden solo las que faltan y se fusionan en el store
  // sin tocar el resto de campos. Llamadas concurrentes con el mismo
  // conjunto comparten promesa; si falla, la búsqueda sigue por
  // título/tema como si no hubiera cuerpo, sin romper la sección.
  loadExperienceDescriptions: async () => {
    const missing = get().experiences.filter((ex) => ex?.id && ex.description === undefined && ex.description_en === undefined);
    if (missing.length === 0) return;
    const key = missing.map((ex) => ex.id).sort().join(",");
    if (experienceDescriptionsInFlight && experienceDescriptionsKey === key) {
      return experienceDescriptionsInFlight;
    }
    experienceDescriptionsKey = key;
    experienceDescriptionsInFlight = (async () => {
      try {
        const rows = await sb.get("experiences", `?select=id,description,description_en&id=in.(${missing.map((ex) => ex.id).join(",")})`);
        if (!Array.isArray(rows) || rows.length === 0) return;
        const byId = new Map(rows.map((r) => [r.id, r]));
        set({
          experiences: get().experiences.map((ex) => {
            const row = byId.get(ex.id);
            return row ? { ...ex, description: row.description ?? null, description_en: row.description_en ?? null } : ex;
          }),
        });
      } catch (error) {
        console.warn("Could not load experience descriptions", error);
      } finally {
        experienceDescriptionsInFlight = null;
        experienceDescriptionsKey = null;
      }
    })();
    return experienceDescriptionsInFlight;
  },
  wallet: (() => { try { return JSON.parse(localStorage.getItem("citymap_wallet") || "[]"); } catch { return []; } })(),
  setWallet: (val) => set(s => ({ wallet: typeof val === 'function' ? val(s.wallet) : val })),
  claimedCoupons: (() => { try { return JSON.parse(localStorage.getItem("citymap_claims") || "{}"); } catch { return {}; } })(),
  setClaimedCoupons: (val) => set(s => ({ claimedCoupons: typeof val === 'function' ? val(s.claimedCoupons) : val })),
  homeCoreCity: null,
  homeCoreError: false,
  homeSecondaryCity: null,
  homeSecondaryError: false,
  // true cuando la restauración síncrona de loadData encontró alguna
  // caché guardada para la ciudad (muro o pines): sin internet pero con
  // caché, el splash sale y se ve lo último cargado.
  homeCacheAvailable: false,
  dbReady: false, setDbReady: (val) => set(s => ({ dbReady: typeof val === 'function' ? val(s.dbReady) : val })),
  dbError: false, setDbError: (val) => set(s => ({ dbError: typeof val === 'function' ? val(s.dbError) : val })),
  mapPins: [], setMapPins: (val) => set(s => ({ mapPins: typeof val === 'function' ? val(s.mapPins) : val })),
  // Pines ligeros de TODA la ciudad para el mapa (nov 2026, mapa lento):
  // la consulta completa con solo las columnas del pin. mapPins sigue
  // siendo la lista pesada y paginada de la home (primeros 20 + «Ver más»).
  cityPins: [], setCityPins: (val) => set(s => ({ cityPins: typeof val === 'function' ? val(s.cityPins) : val })),
  cityPinsCity: null,
  myBizList: [], setMyBizList: (val) => set(s => ({ myBizList: typeof val === 'function' ? val(s.myBizList) : val })),
  globalFavCounts: {}, setGlobalFavCounts: (val) => set(s => ({ globalFavCounts: typeof val === 'function' ? val(s.globalFavCounts) : val })),
  myItineraries: [], setMyItineraries: (val) => set(s => ({ myItineraries: typeof val === 'function' ? val(s.myItineraries) : val })),

  parseJSON: (val) => {
    if (typeof val === 'string') {
      try { return JSON.parse(val); } catch(e) { return {}; }
    }
    return val || {};
  },

  mapPinsCity: null,
  initialBizCount: null,
  homeHighlights: [],
  highlightsCity: null,
  // «Lugares increíbles»: top por rating con fuente propia (ver
  // loadTopLugares). No sale de mapPins: los primeros 20 de la lista
  // paginada traían 1-2 lugares en la zona de Guadalajara y la sección
  // no se montaba.
  topLugares: [],
  topLugaresCity: null,
  // «Cerca de ti» por distancia real (28 nov 2026): los 20 negocios
  // aprobados más cercanos al GPS, sin importar su ciudad (ver
  // loadNearbyBusinesses). La clave es la celda de coordenadas + radio.
  nearbyBusinesses: [],
  nearbyBusinessesKey: null,
  // De qué pool salió la lista guardada ('cityPins:<ciudad>', 'mapPins'
  // o 'network'): para re-evaluar en local cuando el pool mejora sin
  // volver a pedir a la red (fluidez 4ª pasada, nº 2). No se resetea
  // en loadData, igual que nearbyBusinesses/nearbyBusinessesKey.
  nearbyBusinessesPool: null,

  loadMapPins: async (targetCity, opts = {}) => {
    if (!targetCity) return;
    // Refetch de zona (arreglo 4): la primera carga salió con el filtro
    // estrecho (solo la ciudad) en paralelo con refreshCities; al
    // resolverse las ciudades la zona es más ancha y se vuelve a pedir
    // con el filtro ancho. No se resetea el estado: los pines estrechos
    // ya pintaron y el splash ya salió con ellos; vaciarlos volvería a
    // poner initialBizCount en null y la home en esqueleto.
    const refetchZone = Boolean(opts.refetchZone);
    const requestId = ++businessLoadId;
    const cacheKey = `cg_mapPins_${targetCity}`;
    if (!refetchZone) {
      set({ mapPinsCity: targetCity, initialBizCount: null, mapPins: [], homeHighlights: [], highlightsCity: null, topLugares: [], topLugaresCity: null });
    }
    try {
      // Old caches may contain the entire city. Restore only the first page.
      if (!refetchZone) {
        const cached = typeof localStorage !== 'undefined' ? localStorage.getItem(cacheKey) : null;
        if (cached) {
          try {
            const rows = JSON.parse(cached);
            if (Array.isArray(rows)) {
              const restored = rows.slice(0, 20);
              // Sin internet el fetch falla y el conteo quedaba en null:
              // el splash no salía aunque los pines sí estaban en caché.
              set({ mapPins: restored, initialBizCount: restored.length });
            }
          } catch { /* Invalid caches are replaced by the network response. */ }
        }
      }
      // booking_config VA en el select (nov 2026, botón Reservar
      // intermitente): la ficha decide si muestra «Reservar» con
      // selected.booking_config?.enabled, y si la lista no trae la
      // columna el botón no existe hasta que resuelve fullBusiness — o
      // nunca, si esa consulta falla con red floja. No quitarla de
      // ninguna lista de columnas de negocios (esta, la de abajo, la de
      // búsqueda, la de destacados ni la de pines del mapa).
      let selectCols = "id,name,lat,lng,category,emoji,logo_url,photos,rating,review_count,schedule,plan,city_slug,status,address,created_at,updated_at,slug,is_place,type,tagline,whatsapp,phone,facebook,instagram,social_links,hide_location,tags,mercado_libre_url,mercado_libre_nickname,banner_url,is_catalog,booking_config,price";
      
      const processBatch = (batch) => Array.isArray(batch) ? batch.map(b => ({
        ...b,
        schedule: get().parseJSON(b.schedule),
        social_links: get().parseJSON(b.social_links),
        photos: get().parseJSON(b.photos)
      })) : [];

      let firstBatch;
      try {
        firstBatch = await sb.get("businesses", `?select=${selectCols},subcategory&status=eq.approved&plan=neq.menu&${getCityFilterEq(targetCity)}&order=plan.desc,rating.desc.nullslast,id.desc&limit=20`);
        selectCols = selectCols + ",subcategory";
      } catch (err) {
        if (err?.message?.includes("subcategory") || err?.message?.includes("column")) {
          firstBatch = await sb.get("businesses", `?select=${selectCols}&status=eq.approved&plan=neq.menu&${getCityFilterEq(targetCity)}&order=plan.desc,rating.desc.nullslast,id.desc&limit=20`);
        } else {
          throw err;
        }
      }
      if (requestId !== businessLoadId) return;
      const initialPins = processBatch(firstBatch);
      // Rapidez H11 (10 dic 2026): la revalidación diferida vuelve a pedir
      // los mismos 20 pines y el set() re-renderiza la home aunque nada
      // haya cambiado. Si son los mismos (misma huella id+updated_at),
      // no se publican los pines: las listas quedan quietas tras el
      // montaje. El conteo SÍ se fija siempre que difiera: sin caché y
      // sin negocios la red devuelve [] y el conteo quedaría en null, y
      // el gate del splash (initialBizCount !== null) no saldría nunca.
      if (!sameRows(get().mapPins, initialPins)) {
        set({ mapPins: initialPins, initialBizCount: initialPins.length });
      } else if (get().initialBizCount !== initialPins.length) {
        set({ initialBizCount: initialPins.length });
      }
      pinsRetryCity = null;
      if (typeof localStorage !== 'undefined') safeSetItem(cacheKey, JSON.stringify(initialPins));
      // Further rows are requested only by pagination or the map viewport.
    } catch (e) {
      console.warn("Error fetching map pins", e);
      if (requestId !== businessLoadId) return;
      // En refetch de zona el fallo no toca nada: los pines estrechos
      // siguen visibles y ya se pintaron.
      if (refetchZone) return;
      // Sin pines, initialBizCount se quedaba en null y el splash (y la
      // lista) no salían nunca del estado de carga: fijarlo a lo que
      // haya en memoria (la caché restaurada, o 0) deja salir el splash
      // y la home pinta con lo que hay; homeCoreError abre el mensaje
      // con «Reintentar» del splash cuando no hay caché que mostrar.
      set({ initialBizCount: get().mapPins.length, homeCoreError: true });
      // Reintento único de loadData: el auto-reintento del splash solo
      // cubre su propia ventana; si el fallo llega tarde (timeout a los
      // 15 s) el splash ya salió y nadie reintenta. Solo si sigue sin
      // haber pines y solo una vez por ciudad hasta que carguen bien.
      if (get().mapPins.length === 0 && pinsRetryCity !== targetCity) {
        pinsRetryCity = targetCity;
        pinsRetryTimer = setTimeout(() => {
          pinsRetryTimer = null;
          if (get().mapPinsCity === targetCity && get().initialBizCount === 0 && get().mapPins.length === 0) {
            get().loadData();
          }
        }, 4000);
        pinsRetryTimer.unref?.();
      }
    }
  },

  // Precarga ligera de TODA la ciudad para el mapa (nov 2026, mapa lento).
  // Antes el mapa solo traía los primeros 20 (loadMapPins) y el resto
  // llegaba por viewport con loadMapPinsByBounds (limit=200 sin order):
  // al mover el mapa «Lo más cerca de ti» pasaba de 80 a 64 lugares y
  // Guadalajara (330+) nunca se cargaba entera. Ahora se trae la ciudad
  // completa en una consulta ligera y se pagina con rangos hasta agotar
  // las filas (PostgREST limita a 1000 por petición). Solo columnas del
  // pin — id, name, lat, lng, category, emoji, logo_url, plan, slug,
  // city_slug y status — más schedule, rating y review_count, que son
  // escalares pequeños y los necesita «Lo más cerca de ti» (el filtro
  // «Abiertos ahora», el punto de estado y la calificación de la tarjeta),
  // más booking_config: es un JSONB pequeño y la ficha lo necesita desde
  // el primer render para el botón «Reservar» (nov 2026, botón
  // intermitente; el test reservar_boton_siempre lo exige en TODAS las
  // listas de columnas, pines del mapa incluidos). photos SÍ va (nov 2026:
  // sin ella el popup del mapa y las tarjetas de «Lo más cerca de ti»
  // mostraban solo el emoji; medido +20% gzip en Tepic y +22% en
  // Guadalajara, una sola petición por ciudad y sesión). subcategory SÍ va
  // (nov 2026, «¿Qué se te antoja?»: el antojo se deriva de subcategory +
  // nombre; sin ella la precarga solo vería el nombre). Sin
  // social_links, description, tags ni banner_url: eso era lo que pesaba.
  // Se cachea por ciudad en memoria: no se re-pide para la misma ciudad
  // en la sesión; al cambiar de ciudad se vuelve a pedir. Llamadas
  // concurrentes para la misma ciudad comparten la misma promesa.
  // Opción B (13 dic 2026): además se persiste en IndexedDB (últimas
  // 2 ciudades, lib/cityPinsCache.js). Al abrir se pinta lo guardado
  // al instante —mapa, cerca de ti y secciones por horario sin
  // esperar la descarga— y la red solo se pide si el guardado tiene
  // más de 6 h o si la zona metropolitana actual es más ancha que la
  // guardada; el refresco es silencioso y si falla se queda lo
  // guardado. En frío sin guardado, todo sigue como siempre: la red
  // es el contenido y el splash no se toca (esta carga nunca lo ha
  // bloqueado).
  loadCityPins: async (targetCity, opts = {}) => {
    if (!targetCity) return;
    // Refetch de zona (arreglo 4): como loadMapPins, la primera carga
    // salió estrecha en paralelo con refreshCities y se repite con el
    // filtro ancho. El resultado ancho es autoritativo (mismo orden,
    // superconjunto): reemplaza los pines estrechos. Si el refetch
    // falla, los estrechos se quedan: no se vacía nada.
    const refetchZone = Boolean(opts.refetchZone);
    if (!refetchZone) {
      if (get().cityPinsCity === targetCity && get().cityPins.length > 0) return;
      if (cityPinsPromise && cityPinsPromiseCity === targetCity) return cityPinsPromise;
    }
    const requestId = ++cityPinsLoadId;
    const request = (async () => {
      // No vaciar los pines al cambiar de ciudad: antes el mapa se
      // pintaba una vez con 0 pines (el clusterer se vaciaba) y otra
      // con la ciudad completa. Se ven los pines viejos un instante.
      set({ cityPinsCity: targetCity });
      let restoredFromCache = false;
      try {
        // Zona con la que saldría la petición ahora mismo. La zona se
        // conoce cuando la lista de ciudades ya cargó (METRO_ZONES
        // solo trae ciudades con zona: una ciudad sola como Tepic no
        // tiene entrada y su zona es ella misma). Sin ciudades, la
        // petición saldría estrecha y luego llegaría el refetch ancho.
        const zoneKnown = get().cities.length > 0;
        const currentZone = METRO_ZONES[targetCity] || [targetCity];
        // Pintar lo guardado en IndexedDB antes de decidir la red.
        // Sin IndexedDB no se espera nada: la petición sale en el
        // mismo tick, como siempre.
        const cached = hasCityPinsCache() ? await readCityPinsCache(targetCity) : null;
        if (requestId !== cityPinsLoadId || get().cityPinsCity !== targetCity) return;
        if (cached) {
          const cachedPins = cached.pins.map(b => ({ ...b, schedule: get().parseJSON(b.schedule), photos: get().parseJSON(b.photos) }));
          restoredFromCache = true;
          if (!sameRows(get().cityPins, cachedPins) || get().timeBasedBizCity !== targetCity) {
            set({ cityPins: cachedPins, cityPinsCity: targetCity, timeBasedBiz: cachedPins, timeBasedBizCity: targetCity });
          }
          // Fresco y con la zona cubierta: no se re-descarga la
          // ciudad en este arranque. El refetch de zona también se
          // ahorra si lo guardado ya trae la zona ancha. Con la zona
          // aún desconocida tampoco se pide estrecho: si al cargar
          // las ciudades la zona resulta más ancha, el refetch de
          // loadData pide la ancha y ahí la cobertura manda.
          if (isCityPinsCacheFresh(cached) && (!zoneKnown || cityPinsZoneCovers(cached.zone, currentZone))) {
            return;
          }
        }
        const selectCols = "id,name,lat,lng,category,emoji,logo_url,plan,slug,city_slug,status,schedule,rating,review_count,booking_config,photos,subcategory,price,updated_at";
        const pageSize = 1000;
        const all = [];
        let offset = 0;
        for (;;) {
          const page = await sb.get("businesses", `?select=${selectCols}&status=eq.approved&plan=neq.menu&${getCityFilterEq(targetCity)}&order=id.asc&limit=${pageSize}&offset=${offset}`);
          if (requestId !== cityPinsLoadId || get().cityPinsCity !== targetCity) return;
          if (!Array.isArray(page)) throw new Error("Invalid city pins response");
          all.push(...page);
          if (page.length < pageSize) break;
          offset += pageSize;
        }
        if (requestId !== cityPinsLoadId || get().cityPinsCity !== targetCity) return;
        // Una respuesta estrecha (zona aún desconocida) no pisa ni
        // reemplaza en IndexedDB una ciudad ancha ya guardada y
        // pintada: los pines vecinos desaparecerían un instante hasta
        // el refetch ancho. Ese refetch, ya con la zona, sí manda.
        if (cached && !cityPinsZoneCovers(currentZone, cached.zone)) return;
        const pins = all.map(b => ({ ...b, schedule: get().parseJSON(b.schedule), photos: get().parseJSON(b.photos) }));
        // Guardar para el próximo arranque (sin esperar: pintar no
        // espera a IndexedDB). Solo tras la descarga completa: una
        // ciudad a medias nunca pisa la guardada entera.
        writeCityPinsCache(targetCity, pins, { zone: currentZone });
        // A12 (21 nov 2026): el pool por horario se deriva de aquí. Son
        // las mismas filas (schedule, rating, review_count, plan, photos)
        // que usaban las secciones; la tercera descarga (200 filas
        // pesadas, que además truncaba Guadalajara) ya no existe.
        // Rapidez H11 (10 dic 2026): como en loadMapPins, si la ciudad
        // completa es la misma que ya está en memoria no se publica: el
        // set() re-renderizaría el mapa y las secciones por horario sin
        // que nada haya cambiado. El salto solo ocurre cuando los pines
        // ya son los de esta ciudad (misma ciudad, revalidación); al
        // cambiar de ciudad las filas difieren y se publica como siempre.
        if (!sameRows(get().cityPins, pins)) {
          set({ cityPins: pins, cityPinsCity: targetCity, timeBasedBiz: pins, timeBasedBizCity: targetCity });
        } else if (get().timeBasedBizCity !== targetCity) {
          set({ timeBasedBiz: pins, timeBasedBizCity: targetCity });
        }
      } catch (e) {
        console.warn("Error fetching city pins", e);
        // Si falló y nadie más pidió otra ciudad, limpiar para no
        // dejar los pines de la ciudad anterior. En refetch de zona no
        // se vacía: los pines estrechos siguen siendo válidos. Y si se
        // pintó la ciudad guardada en IndexedDB, tampoco: sin red se
        // queda lo guardado, que es justo para lo que se persistió.
        if (!refetchZone && requestId === cityPinsLoadId && get().cityPinsCity === targetCity) {
          if (!restoredFromCache) set({ cityPins: [] });
        }
      }
    })();
    cityPinsPromise = request;
    cityPinsPromiseCity = targetCity;
    request.finally(() => { if (cityPinsPromise === request) { cityPinsPromise = null; cityPinsPromiseCity = null; } });
    return request;
  },

  timeBasedBiz: [], setTimeBasedBiz: (val) => set(s => ({ timeBasedBiz: typeof val === 'function' ? val(s.timeBasedBiz) : val })),
  timeBasedBizCity: null,

  // Pool para las listas por horario de la home ("Para iniciar el día",
  // "Hora de comer", "Para cerrar el día"): TODOS los negocios aprobados
  // de la ciudad, sin ordenar por plan, para que restaurantes y cafeterías
  // free, destacados y premium compitan en igualdad. loadMapPins solo
  // trae los primeros 20 ordenados por plan, por eso antes solo salían
  // premium.
  // A12 (21 nov 2026): el pool ya NO se descarga aparte: se deriva de
  // cityPins (la ciudad completa ligera que ya trae el mapa), que trae
  // schedule, rating, review_count, plan y photos — lo que usan las
  // secciones y el primer render de la ficha. Antes era una tercera
  // descarga de los mismos negocios (200 filas pesadas con limit=200,
  // que además truncaba Guadalajara). Si los pines aún no llegaron, se
  // piden (loadCityPins) y el pool se deriva de ellos al resolver.
  loadTimeBasedBiz: async (targetCity) => {
    if (!targetCity) return;
    await get().loadCityPins(targetCity);
    if (get().cityPinsCity === targetCity) {
      set({ timeBasedBiz: get().cityPins, timeBasedBizCity: targetCity });
    }
  },

  fetchMoreBiz: async ({ targetCity, query, category, offset = 0, limit = 20, onBatch }) => {
    try {
      if (!targetCity) return null;
      const selectCols = "id,name,lat,lng,category,emoji,logo_url,photos,rating,review_count,schedule,plan,city_slug,status,address,created_at,slug,is_place,type,tagline,whatsapp,phone,facebook,instagram,social_links,hide_location,tags,mercado_libre_url,mercado_libre_nickname,banner_url,description,is_catalog,booking_config,price";

      const requestBatch = async (jsonTags = false, includeSubcategory = true) => {
        try {
          // Los filtros salen del constructor compartido (mismos que el
          // conteo de countFilteredBiz): si divergen, el contador y la
          // lista dirían totales distintos.
          const filters = buildBusinessSearchFilters({ targetCity, query, category, jsonTags });
          return await sb.get("businesses", `?select=${selectCols}${includeSubcategory ? ",subcategory" : ""}&${filters}&order=plan.desc,rating.desc.nullslast,id.desc&limit=${limit}&offset=${offset}`);
        } catch (error) {
          const message = error?.message || "";
          if (includeSubcategory && /subcategory/i.test(message) && /column|schema cache/i.test(message)) return requestBatch(jsonTags, false);
          // Support either text[] or jsonb tags without fetching the full city.
          if (query && !jsonTags && /invalid input syntax for type json/i.test(message)) return requestBatch(true, includeSubcategory);
          throw error;
        }
      };
      const batch = await requestBatch();

      if (get().mapPinsCity !== targetCity) return null;
      if (!Array.isArray(batch)) return null;
      if (batch.length === 0) { onBatch?.([]); return 0; }
      
      const processBatch = (bArray) => Array.isArray(bArray) ? bArray.map(b => ({
        ...b,
        schedule: get().parseJSON(b.schedule),
        social_links: get().parseJSON(b.social_links),
        photos: get().parseJSON(b.photos)
      })) : [];
      
      const processed = processBatch(batch);
      onBatch?.(processed);
      
      // Merge with existing mapPins
      const currentPins = get().mapPins;
      const allPinsMap = new Map();
      currentPins.forEach(p => allPinsMap.set(p.id, p));
      processed.forEach(p => allPinsMap.set(p.id, p));
      
      set({ mapPins: Array.from(allPinsMap.values()) });
      
      return processed.length;
    } catch (e) {
      console.error("Error fetching paginated biz:", e);
      return null;
    }
  },

  // Total real de negocios que matchean la búsqueda/categoría (INICIO-E1,
  // 4 dic 2026): el contador del inicio no puede usar la página cargada
  // (20 por tanda en búsqueda, 100 en categoría). HEAD con count=exact y
  // los MISMOS filtros que fetchMoreBiz (buildBusinessSearchFilters). Si
  // el conteo falla, null y el llamador cae al conteo de lo cargado.
  countFilteredBiz: async ({ targetCity, query, category }) => {
    try {
      if (!targetCity) return null;
      const filters = buildBusinessSearchFilters({ targetCity, query, category });
      return await sb.count("businesses", `?${filters}`);
    } catch (e) {
      console.error("Error contando negocios filtrados:", e);
      return null;
    }
  },

  loadHomeHighlights: (targetCity) => {
    if (!targetCity || get().mapPinsCity !== targetCity || get().highlightsCity === targetCity) return Promise.resolve();
    // Destacados de esta ciudad ya leídos en la sesión (14 dic
    // 2026): volver a la ciudad no repite sus 2 consultas.
    const cachedHighlights = homeHighlightsByCity.get(targetCity);
    if (cachedHighlights && isFreshAt(cachedHighlights.at, CITY_WAVE_FRESH_MS)) {
      set({ homeHighlights: cachedHighlights.rows, highlightsCity: targetCity });
      return Promise.resolve();
    }
    if (highlightRequests.has(targetCity)) return highlightRequests.get(targetCity);
    const request = (async () => {
      try {
        const filters = `status=eq.approved&plan=neq.menu&${getCityFilterEq(targetCity)}`;
        // F2-P2 (4 dic 2026): la fila de highlights ya lleva los campos
        // que la ficha pinta (descripción, web, dirección, horario,
        // teléfono, WhatsApp, tagline). Antes la tarjeta de TOP RATED llegaba sin
        // ellos y la ficha dependía por completo de que la consulta
        // fullBusiness la completara; con la F2-P1 el render ya no
        // depende de eso, pero esta es la defensa en profundidad: si la
        // completitud falla, la ficha igual pinta lo principal. Costo:
        // unas decenas de KB más en esta consulta de 10 filas.
        const columns = "id,name,lat,lng,category,emoji,logo_url,photos,rating,review_count,plan,city_slug,status,slug,is_catalog,booking_config,description,website,address,schedule,phone,whatsapp,tagline,subcategory,price";
        const ratedRequest = sb.get("businesses", `?select=${columns}&${filters}&review_count=gt.0&order=rating.desc.nullslast,review_count.desc,id.desc&limit=10`);
        const favoriteRequest = (async () => {
          const ids = Object.entries(get().globalFavCounts).filter(([, count]) => count > 0).sort((a, b) => b[1] - a[1]).map(([id]) => id);
          const found = [];
          // Look up ranked candidates in bounded batches, only for this city.
          for (let offset = 0; offset < ids.length && found.length < 10; offset += 50) {
            if (get().mapPinsCity !== targetCity) return [];
            const chunk = ids.slice(offset, offset + 50);
            const rows = await sb.get("businesses", `?select=${columns}&${filters}&id=in.(${chunk.join(',')})&limit=50`);
            const byId = new Map((Array.isArray(rows) ? rows : []).map(row => [row.id, row]));
            chunk.forEach(id => { if (byId.has(id)) found.push(byId.get(id)); });
          }
          return found.slice(0, 10);
        })();
        const [rated, favorites] = await Promise.all([ratedRequest, favoriteRequest]);
        if (get().mapPinsCity !== targetCity) return;
        if (!Array.isArray(rated)) throw new Error("Invalid ranked businesses response");
        // El horario se parsea como en loadCityPins: PostgREST lo puede
        // devolver como texto y la ficha lo espera como objeto.
        const unique = new Map([...rated, ...favorites].map(b => [b.id, { ...b, photos: get().parseJSON(b.photos), schedule: get().parseJSON(b.schedule) }]));
        const highlightRows = Array.from(unique.values());
        homeHighlightsByCity.set(targetCity, { rows: highlightRows, at: Date.now() });
        set({ homeHighlights: highlightRows, highlightsCity: targetCity });
      } catch (e) {
        console.warn("Error fetching home highlights", e);
      }
    })();
    highlightRequests.set(targetCity, request);
    request.finally(() => highlightRequests.delete(targetCity));
    return request;
  },

  // «Lugares increíbles»: el top se deriva de cityPins, mismo patrón
  // A12 que loadTimeBasedBiz. La ciudad completa ligera ya trae
  // category, rating, review_count, photos y price — exactamente las
  // columnas que pedía la consulta propia — así que cada cambio de
  // ciudad ya no suma una petición a la ráfaga post-core por una
  // sección que está varios scrolls abajo. topLugaresCandidates
  // replica el orden y el límite 10 de la consulta vieja (rating DESC
  // nulos al final, desempate review_count DESC); el top 5 y el mínimo
  // de 3 los aplica topLugaresIncreibles en el componente, igual que
  // antes. Caché por ciudad en memoria, como antes.
  loadTopLugares: async (targetCity) => {
    if (!targetCity) return;
    if (get().topLugaresCity === targetCity) return;
    await get().loadCityPins(targetCity);
    if (get().cityPinsCity !== targetCity) return;
    set({ topLugares: topLugaresCandidates(get().cityPins), topLugaresCity: targetCity });
  },

  // «Cerca de ti» por distancia real (28 nov 2026): los negocios a menos
  // de `radiusKm` del GPS, sin importar la ciudad en la que estén
  // registrados. Caso que lo motivó: en Plaza Punto Sur la ciudad
  // detectada era «San Agustín» (no existe en la base) y el inicio decía
  // que estaba vacía, con Campomar y Aloft a metros registrados como
  // Guadalajara. Primero se prueba el pool local (cityPins de la zona
  // metropolitana, que ya trae lat/lng): si hay cercanos ahí, no se pide
  // nada a la red. Si no — ciudad vacía, o el usuario está lejos de su
  // ciudad activa — se consulta PostgREST por bounding box y el corte
  // exacto por distancia lo hace sortNearbyBusinesses en cliente. Caché por
  // celda de coordenadas (ver nearbyCacheKey) y peticiones concurrentes
  // para la misma celda compartiendo la misma promesa, como
  // loadTopLugares. Si la red falla no se vacía nada ni se muestra
  // error: la sección simplemente no se monta (robustez invisible).
  // 3ª pasada de fluidez (28 nov 2026): (a) el vacío TAMBIÉN queda
  // cacheado por celda — antes la guarda exigía length > 0, así que
  // una zona sin nada cerca re-disparaba la consulta en cada
  // movimiento de GPS; (b) el fallback ya no descarga hasta 1000
  // filas pesadas para quedarse con 20: primero pide solo id+lat+lng
  // (ligero) y luego las columnas completas solo de los 20 más
  // cercanos — el mismo top 20 exacto, con ~95 % menos bytes.
  loadNearbyBusinesses: async (lat, lng, radiusKm = NEARBY_DEFAULT_RADIUS_KM) => {
    if (lat == null || lng == null || Number.isNaN(Number(lat)) || Number.isNaN(Number(lng))) return;
    const key = nearbyCacheKey(lat, lng, radiusKm);
    // Misma celda (fluidez 4ª pasada, nº 2): la lista puede haberse
    // calculado con el pool corto (mapPins, 20 por plan) antes de que
    // llegaran los cityPins. Solo se re-evalúa si el pool mejoró; el
    // recompute es local y no descarga nada. Si la lista salió de la
    // red ('network', top 20 completo del servidor) no hay nada que
    // mejorar en local y no se re-pide.
    if (get().nearbyBusinessesKey === key) {
      const poolKind = nearbyPoolKind(get().cityPins, get().cityPinsCity);
      if (!shouldRecomputeNearby(get().nearbyBusinessesPool, poolKind)) return;
      const pool = get().cityPins.length > 0 ? get().cityPins : get().mapPins;
      const fromPool = sortNearbyBusinesses(pool, lat, lng, radiusKm);
      set({ nearbyBusinesses: fromPool, nearbyBusinessesKey: key, nearbyBusinessesPool: poolKind });
      return;
    }
    if (nearbyRequests.has(key)) return nearbyRequests.get(key);
    const request = (async () => {
      try {
        // Pool local primero: la zona metropolitana ya cargada trae
        // lat/lng y evita una descarga entera en el caso común (el
        // usuario está en su ciudad). Si el pool está vacío o no tiene
        // nada dentro del radio, se pide a la red.
        const pool = get().cityPins.length > 0 ? get().cityPins : get().mapPins;
        const poolKind = nearbyPoolKind(get().cityPins, get().cityPinsCity);
        const fromPool = sortNearbyBusinesses(pool, lat, lng, radiusKm);
        if (fromPool.length > 0) {
          set({ nearbyBusinesses: fromPool, nearbyBusinessesKey: key, nearbyBusinessesPool: poolKind });
          return;
        }
        const box = boundingBox(lat, lng, radiusKm);
        const light = await sb.get("businesses", `?select=id,lat,lng&status=eq.approved&plan=neq.menu&lat=gte.${box.minLat}&lat=lte.${box.maxLat}&lng=gte.${box.minLng}&lng=lte.${box.maxLng}&limit=1000`);
        if (!Array.isArray(light)) throw new Error("Invalid nearby businesses response");
        const nearestLight = sortNearbyBusinesses(light, lat, lng, radiusKm);
        if (nearestLight.length === 0) {
          set({ nearbyBusinesses: [], nearbyBusinessesKey: key, nearbyBusinessesPool: 'network' });
          return;
        }
        const distById = new Map(nearestLight.map(b => [b.id, b.distanceKm]));
        const columns = "id,name,lat,lng,category,emoji,logo_url,plan,slug,city_slug,status,schedule,rating,review_count,booking_config,photos,subcategory,price";
        const rows = await sb.get("businesses", `?select=${columns}&status=eq.approved&id=in.(${[...distById.keys()].join(',')})`);
        if (!Array.isArray(rows)) throw new Error("Invalid nearby businesses response");
        const parsed = rows.map(b => ({ ...b, schedule: get().parseJSON(b.schedule), photos: get().parseJSON(b.photos) }));
        const full = parsed
          .filter(b => distById.has(b.id))
          .map(b => ({ ...b, distanceKm: distById.get(b.id), _km: distById.get(b.id) }))
          .sort((a, b) => a.distanceKm - b.distanceKm);
        set({ nearbyBusinesses: full, nearbyBusinessesKey: key, nearbyBusinessesPool: 'network' });
      } catch (e) {
        console.warn("Error fetching nearby businesses", e);
      }
    })();
    nearbyRequests.set(key, request);
    request.finally(() => nearbyRequests.delete(key));
    return request;
  },

  loadData: (cityOverride) => {
    const rawTarget = cityOverride || localStorage.getItem("cg_city_slug") || (get().cities?.[0]?.slug) || "";
    // Revalidación diferida: si quedó una oleada pendiente para OTRA
    // ciudad, cancelarla antes de nada: sus fetch ni siquiera han
    // salido, y si salieran después pisarían la ciudad nueva
    // (loadMapPins fija mapPinsCity al arrancar). Para la MISMA ciudad
    // el dedupe de abajo devuelve la promesa pendiente: una sola oleada.
    if (deferredRevalidationCity !== null && deferredRevalidationCity !== rawTarget) {
      cancelDeferredRevalidation();
      inFlightLoadPromise = null;
      inFlightCity = null;
    }
    if (inFlightLoadPromise && inFlightCity === rawTarget && rawTarget !== "") {
      return inFlightLoadPromise;
    }
    inFlightCity = rawTarget;
    // Ciudad en memoria: la de los datos que se ven ahora. NO leerla de
    // localStorage: setActiveCity ya persistió la nueva antes de llamar a
    // loadData, así que ahí siempre es igual al destino y la limpieza
    // nunca corría (código muerto; hallazgo 3 de fluidez, nov 2026).
    const prevCity = get().mapPinsCity || get().homeCoreCity || null;
    set({homeCoreCity:null,homeCoreError:false,homeSecondaryCity:null,homeSecondaryError:false,homeCacheAvailable:false});

    // Al cambiar de ciudad, vaciar en memoria los datos de la anterior
    // ANTES de restaurar la caché de la nueva: si no, la rueda y las
    // secciones muestran los eventos de la ciudad anterior hasta que
    // resuelve la red (~15 s). Con los arreglos vacíos y dbReady en
    // false, las secciones muestran su esqueleto (decisión de Jonathan,
    // 21 nov 2026: esqueleto vacío mientras carga). La caché de
    // localStorage NO se toca: si la ciudad nueva tiene caché, la
    // restauración de abajo la hidrata enseguida. También se invalidan
    // los loaders en vuelo de la ciudad anterior (sus completados ven el
    // contador cambiado y no publican nada) y se resetea mapPinsCity
    // para que ni fetchSecondary ni los highlights viejos puedan
    // publicar después de la limpieza.
    if (rawTarget && prevCity && rawTarget !== prevCity) {
      businessLoadId++;
      cityPinsLoadId++;
      set({ dbReady: false, events: [], experiences: [], banners: [], promos: [], coupons: [], raffles: [], mapPins: [], cityPins: [], cityPinsCity: null, mapPinsCity: null, timeBasedBiz: [], timeBasedBizCity: null, homeHighlights: [], highlightsCity: null, topLugares: [], topLugaresCity: null, initialBizCount: null });
    }

    // Instant synchronous cache restoration before any network call
    // fastPathTaken: la restauración síncrona tomó el fast-path de H2
    // (caché completa dentro del TTL de 72 h) — lo usa la revalidación diferida de
    // abajo para decidir si la oleada de red sale inmediata o tras el
    // primer pintado.
    let fastPathTaken = false;
    if (rawTarget) {
      const cacheKey = `cg_data_${rawTarget}_v5`;
      let foundCache = false;

      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        try {
          const c = JSON.parse(cached);
          foundCache = true;
          const now = new Date();
          const todayStr = localTodayStr(now);
          // Eventos vigentes restaurados: los pasados se filtran aquí
          // siempre, también con caché de ayer o de hace 3 días — lo
          // que pinta al abrir nunca incluye eventos ya terminados.
          let validCachedEvents = null;
          if (Array.isArray(c.e)) {
            validCachedEvents = c.e.filter(ev => {
              if (!ev || !ev.date) return false;
              if (ev.end_date) return ev.end_date >= todayStr;
              return ev.date >= todayStr;
            });
            set({ events: validCachedEvents });
            // La primera imagen del carrusel ya se conoce: precargarla
            // ahora, antes de que React pinte el carrusel con el caché.
            preloadFirstEventImage(validCachedEvents, rawTarget);
          }
          if (c.ex) {
            // Cachés anteriores al 13 dic 2026 guardaban las
            // descripciones completas (~300 KB que se parseaban en
            // cada arranque): se quitan al restaurar y la caché se
            // reescribe ligera una sola vez. Revista las vuelve a
            // pedir al abrirse (loadExperienceDescriptions).
            const cachedEx = c.ex.filter(Boolean);
            const hadDescriptions = cachedEx.some((ex) => ex.description || ex.description_en);
            const slimEx = hadDescriptions
              ? cachedEx.map(({ description, description_en, ...rest }) => rest)
              : cachedEx;
            set({ experiences: slimEx });
            if (hadDescriptions) updateCityCache(cacheKey, { ex: slimEx });
          }
          if (c.r) set({ raffles: c.r.filter(Boolean) });
          if (c.p) set({ promos: c.p.filter(Boolean) });
          if (c.c) set({ coupons: c.c.filter(Boolean) });
          if (c.bn) set({ banners: c.bn.filter(Boolean) });
          if (c.cc) set({ cityCats: c.cc.filter(Boolean) });
          if (c.ca) {
            const cityLinks = Array.isArray(c.cc) ? c.cc.filter(Boolean) : [];
            const cityLinkedSlugs = cityLinks.map(l => l.category_slug);
            const filteredCa = c.ca.filter(Boolean).filter(cat => {
              if (!cityLinkedSlugs.includes(cat.slug)) return true;
              return cityLinks.some(l => l.category_slug === cat.slug && l.city_slug === rawTarget);
            });
            set({ cats: filteredCa.map(cat => ({ id: cat.slug, label: cat.name?.trim(), icon: cat.icon || "pin", slug: cat.slug, emoji: cat.emoji, img_url: cat.img_url || null, subtitle: cat.subtitle || null })) });
          }
          if (c.ci) {
            const validCities = c.ci.filter(Boolean);
            set({ cities: validCities });
            updateMetroZones(validCities);
          }
          if (c.globalFavs) {
            const counts = {};
            c.globalFavs.filter(Boolean).forEach(f => { counts[f.biz_id] = parseInt(f.fav_count, 10); });
            set({ globalFavCounts: counts });
          }
          
          if (localStorage.getItem(`cg_mapPins_${rawTarget}`)) {
            foundCache = true;
            set({ dbReady: true });
            // Con fast-path, la oleada (y con ella loadMapPins) sale
            // diferida: restaurar aquí los primeros 20 pines en el acto
            // para que el gate del splash (mapPinsCity +
            // initialBizCount) ya esté satisfecho antes de la oleada.
            // loadMapPins vuelve a hacer esta misma restauración al
            // arrancar la oleada (idempotente) antes de pedir a la red.
            try {
              const pinRows = JSON.parse(localStorage.getItem(`cg_mapPins_${rawTarget}`));
              if (Array.isArray(pinRows)) {
                const restoredPins = pinRows.slice(0, 20);
                set({ mapPinsCity: rawTarget, mapPins: restoredPins, initialBizCount: restoredPins.length });
              }
            } catch { /* La caché inválida la reemplaza la red. */ }
          }
          // H2 (velocidad, 5 dic 2026) + opción A (13 dic 2026, «que
          // se quede la información»): fast-path del splash desde la
          // caché. homeCoreCity solo se fijaba al final de loadData,
          // tras la ronda de red, aunque la restauración síncrona ya
          // tuviera los datos. Si la caché local está COMPLETA (pines
          // + eventos + experiencias + ciudades) y dentro del TTL de
          // 72 h (lib/cacheTtl.js; antes vencía a medianoche y la
          // caché completa de ayer esperaba la red tras el splash),
          // fijar homeCoreCity aquí: el splash sale con lo guardado
          // y la red refresca por detrás (stale-while-revalidate).
          // NO es soltar el splash antes: mapPinsCity e
          // initialBizCount salen de la caché de pines en el mismo
          // arranque, dbReady ya está arriba, los eventos pasados ya
          // se filtraron al restaurar, y al final de loadData
          // homeCoreCity se vuelve a fijar con el mismo valor. Sin
          // sello, con sello de más de 72 h, sin pines o sin alguna
          // sección core, NO se toma el fast-path: el primer arranque
          // sin caché (o con caché vencida) sigue cargando todo tras
          // el splash, como prefiere Jonathan.
          const pinsCached = Boolean(localStorage.getItem(`cg_mapPins_${rawTarget}`));
          const coreComplete = Array.isArray(c.e) && Array.isArray(c.ex) && Array.isArray(c.ci) && c.ci.length > 0;
          const cacheFresh = isCacheFresh(c, now.getTime());
          if (pinsCached && coreComplete && cacheFresh) {
            set({ homeCoreCity: rawTarget });
            fastPathTaken = true;
          }
          // Secundaria desde caché (opción A): homeSecondaryCity solo
          // se fijaba cuando llegaban los eventos de red, así que la
          // rueda de eventos y el carrusel de menús mostraban
          // esqueleto teniendo los datos ya restaurados en el store.
          // Si la caché trae eventos, la secundaria se da por lista
          // en el acto y lo guardado pinta sin esqueleto; la red
          // refresca por detrás y fetchSecondary la vuelve a fijar.
          // Con caché vencida solo si quedan eventos vigentes: si
          // todos ya pasaron, pintar «sin eventos» sería mentir
          // hasta que llegue la red, y ahí el esqueleto es lo honesto.
          if (Array.isArray(c.e) && (cacheFresh || (validCachedEvents && validCachedEvents.length > 0))) {
            set({ homeSecondaryCity: rawTarget });
          }
        } catch (e) { console.error(e); }
      }
      if (foundCache) set({ homeCacheAvailable: true });
    }

    // La oleada de red (revalidación) va en runWave para poder
    // lanzarla inmediata o diferida según haya fast-path o no (abajo).
    const runWave = () => {
      inFlightLoadPromise = (async () => {
      try {
        // Las consultas de eventos y experiencias para la rueda no
        // dependen de la lista de ciudades, salvo por la zona
        // metropolitana: si la zona no se conoce, cities se resuelve
        // primero (una ronda chica, 3,3 KB) para que la única oleada
        // ya salga con el filtro ancho. La primera imagen de la rueda
        // se descubre cuando terminan las dos consultas, y ese es el
        // grueso del retraso del LCP.
        const earlyCity = cityOverride || (typeof localStorage !== 'undefined' ? localStorage.getItem("cg_city_slug") : null);
        // H1 (velocidad, 5 dic 2026): resolver la zona metropolitana
        // ANTES de disparar las consultas grandes, para que la única
        // oleada ya salga con el filtro ancho. En frío la zona no se
        // conoce (sin ciudades en caché): cities es una consulta chica
        // (3,3 KB, una ronda). refreshCities() se reutiliza abajo para
        // no pagarla dos veces (no deduplica tras completar). Antes el
        // early fetch salía estrecho en paralelo con refreshCities y
        // luego todo se volvía a pedir ancho (~208 KB duplicados +
        // refetch de pines, ~5 s secuenciales).
        let currentCities = null;
        if (earlyCity && !METRO_ZONES[earlyCity]) {
          try { currentCities = await get().refreshCities(); } catch { /* estrecho, como antes */ }
        }
        // Si la zona metropolitana ya se conoce (ciudades en caché de
        // una sesión anterior, o resuelta arriba), el early fetch sale
        // con el filtro ancho. Si no (refreshCities falló, p. ej. sin
        // internet), sale estrecho (solo la ciudad) y el refetch de
        // fetchSecondary lo vuelve a pedir con la zona ya poblada: el
        // PR #166 introdujo esa carrera (los 37 eventos de Zapopan
        // faltaban en Guadalajara). Esa rama NO se toca.
        const earlyZoneReady = earlyCity ? Boolean(METRO_ZONES[earlyCity]) : false;
        // D2/A10 (2 dic 2026, rendimiento gama baja): antes el early
        // fetch salía en paralelo con refreshCities, estrecho, y el
        // refetch de zona cubría la zona ancha. H1 lo sustituye: el
        // serial de una ronda de cities es lo que permite una sola
        // oleada ancha; el costo de ~1 ronda se compensa con creces
        // al eliminar la segunda oleada completa.
        // H2+H3 (rapidez gama baja, 10 dic 2026): solo los EVENTOS salen
        // en el early fetch. La rueda solo necesita eventos; experiences
        // (143 KB, 65 % de la oleada, y su sección está bajo el pliegue)
        // se pide DESPUÉS de que la rueda monte (ver fetchSecondary).
        const earlyEvents = earlyCity ? sb.get("events", `?select=${EVENTS_SELECT}&status=eq.approved&or=(city_slug.eq.all,${getCityFilterOr(earlyCity)})&${eventsDateFilterOr(localTodayStr())}&order=date.asc&limit=1000`).catch(() => null) : null;
        // Las descargas grandes tampoco dependen de la lista de
        // ciudades, solo del slug: pines y precarga ligera salen con
        // el filtro ancho cuando la zona ya se conoce (resuelta arriba
        // o por caché). Si salieron estrechos y aparece una zona más
        // ancha, se repiten con el filtro ancho (ver abajo).
        const pPinsEarly = earlyCity ? get().loadMapPins(earlyCity) : null;
        if (earlyCity) get().loadCityPins(earlyCity);

        // H1: reutilizar el resultado de cities de arriba (si se pidió);
        // refreshCities() no deduplica tras completar y una segunda
        // llamada secuencial re-descargaría cities entera.
        if (!currentCities) currentCities = await get().refreshCities();

        const targetCity = cityOverride || localStorage.getItem("cg_city_slug") || (currentCities?.[0]?.slug) || "";
        if (!targetCity) {
           set({ dbReady: true });
           return; // Avoid crashing if no cities are loaded yet
        }
        
        const cacheKey = `cg_data_${targetCity}_v5`;
        const pPins = (pPinsEarly && earlyCity === targetCity) ? pPinsEarly : get().loadMapPins(targetCity);
        // La precarga ligera de la ciudad corre en fondo con la lista
        // pesada: así el mapa y «Lo más cerca de ti» ya tienen la ciudad
        // completa cuando el usuario los abre.
        get().loadCityPins(targetCity);
        // Zona más ancha que la ciudad sola: SOLO si los pines salieron
        // estrechos se repiten con el filtro ancho, sin resetear el
        // estado (lo estrecho ya pintó; el refetch solo completa).
        // Con la zona ya conocida al disparar, la primera carga ya trajo
        // la zona ancha y repetirla descargaría lo mismo dos veces
        // (también pasaba sin earlyCity: los pines de arriba ya salen
        // anchos tras refreshCities).
        if (earlyCity && !earlyZoneReady && METRO_ZONES[targetCity] && METRO_ZONES[targetCity].some((s) => s !== targetCity)) {
          get().loadMapPins(targetCity, { refetchZone: true });
          get().loadCityPins(targetCity, { refetchZone: true });
        }
        // El pool por horario ya no se pide aparte: se deriva de
        // loadCityPins (arriba), que trae la ciudad completa ligera
        // (A12). La ficha usa el objeto de la lista en su primer render
        // hasta que resuelve fullBusiness, y booking_config es
        // obligatoria en todas las listas (también va en cityPins).
      
      
      // Secondary fetches (Non-blocking)
      const fetchSecondary = async () => {
        try {
          // Fase 1 — eventos (H3): la rueda solo necesita eventos. Si la
          // petición ya se disparó en paralelo con refreshCities, se
          // espera esa misma promesa en vez de pedir de nuevo.
          // EVENTOS-R2 (tanda 3): order + limit explícitos. Sin ellos,
          // PostgREST corta en 1000 en silencio el día que los eventos
          // vigentes superen 1000 filas; con date.asc el corte se queda
          // con los más próximos. Hoy hay ~400, no pica.
          let e = earlyEvents
            ? await earlyEvents
            : await sb.get("events", `?select=${EVENTS_SELECT}&status=eq.approved&or=(city_slug.eq.all,${getCityFilterOr(targetCity)})&${eventsDateFilterOr(localTodayStr())}&order=date.asc&limit=1000`).catch(() => null);

          // El early fetch se disparó en paralelo con refreshCities: si
          // la zona aún no se conocía, su filtro fue estrecho (solo la
          // ciudad) y faltan los eventos de la zona metropolitana
          // (Zapopan/Tlaquepaque en Guadalajara). Se vuelve a pedir con
          // la zona ya poblada y se fusiona por id. Solo cuando la
          // ciudad tiene zona (si no, la consulta sería idéntica).
          // Costo: una consulta extra solo en la primera carga en frío;
          // con ciudades en caché la zona ya está y no se repite.
          if (earlyEvents && !earlyZoneReady && METRO_ZONES[targetCity] && METRO_ZONES[targetCity].length > 1) {
            const e2 = await sb.get("events", `?select=${EVENTS_SELECT}&status=eq.approved&or=(city_slug.eq.all,${getCityFilterOr(targetCity)})&${eventsDateFilterOr(localTodayStr())}&order=date.asc&limit=1000`).catch(() => null);
            e = mergeById(e, e2);
          }
          
          const now = new Date();
          const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
          
          const updates = {};
          const cacheUpdates = {};

          if (Array.isArray(e)) {
            const validEvents = e.filter(ev => {
              if (!ev || !ev.date) return false;
              // Los eventos privados no entran al store: solo se abren con su enlace.
              if (ev.visibility === 'private') return false;
              if (ev.end_date) return ev.end_date >= todayStr;
              return ev.date >= todayStr;
            }).map(ev => {
              // booking_config se deriva de `website` (deriveEventBooking,
              // lib/eventDetails.js): una sola fuente de verdad, también
              // usada por getEventLinks para filas crudas (carga directa).
              const { booking_config, website } = deriveEventBooking(ev);
              return { ...ev, booking_config, website };
            });
            // Rapidez H11 (10 dic 2026): si los eventos son los mismos
            // que ya están montados no se publican (ni se reescribe la
            // caché): el set() re-renderizaría la rueda y las listas.
            // homeSecondaryCity sí se fija siempre: es lo que monta la
            // rueda, y no depende de que los eventos hayan cambiado.
            if (!sameRows(get().events, validEvents)) {
              updates.events = validEvents;
              cacheUpdates.e = validEvents;
            }
          }

          // El muro ya tiene eventos: publicarlos ahora, sin esperar a
          // experiences ni a rifas, promos y cupones.
          if (get().mapPinsCity === targetCity) {
            // El carrusel va a pintarse con estos eventos: precargar la
            // primera imagen ahora, antes del re-render.
            preloadFirstEventImage(updates.events || [], targetCity);
            // 2 dic 2026 (rendimiento gama baja): la rueda no espera a
            // rifas/promos/cupones. Esas tres consultas devuelven 0
            // filas y su ronda secuencial dejaba la rueda en esqueleto
            // hasta 30 s (15 s + 15 s de timeout). Rifas/promos/cupones
            // actualizan el estado cuando resuelvan, sin bloquearla.
            updates.homeSecondaryCity = targetCity;
            set(updates);
            if (Object.keys(cacheUpdates).length > 0) {
              updateCityCache(cacheKey, cacheUpdates);
            }
          }

          // Fase 2 — experiences (H2): se pide DESPUÉS de que la rueda
          // monte (su sección está bajo el pliegue). La zona ya se
          // conoce (refreshCities resolvió antes de que fetchSecondary
          // arrancara), así que el filtro ya es ancho y no necesita el
          // refetch de la #166. Se dispara en paralelo con
          // rifas/promos/cupones para no sumar otra ronda.
          // Cada fuente de la fase 2 publica al llegar (14 dic 2026,
          // auditoría): antes experiences esperaba a rifas/promos/
          // cupones (3 consultas que hoy devuelven 0 filas, ~0,8 s
          // cada una en vivo, y hasta 15 s si una se cuelga) aunque ya
          // hubiera llegado. Ahora la que llega pinta; las demás
          // actualizan cuando resuelvan, sin bloquearse entre sí.
          const publishSecondary = (key, cacheKey2, rows) => {
            if (!Array.isArray(rows) || get().mapPinsCity !== targetCity) return;
            if (sameRows(get()[key], rows)) return;
            set({ [key]: rows });
            updateCityCache(cacheKey, { [cacheKey2]: rows });
          };
          const pExperiences = sb.get("experiences", `?select=${EXPERIENCES_SELECT}&status=eq.approved&or=(city_slug.eq.all,${getCityFilterOr(targetCity)})`)
            .then(rows => { publishSecondary('experiences', 'ex', rows); return rows; })
            .catch(() => null);
          const pRaffles = sb.get("raffles", `?select=*,businesses!inner(city_slug)&businesses.city_slug=eq.${targetCity}`)
            .then(rows => { publishSecondary('raffles', 'r', rows); return rows; })
            .catch(() => null);
          const pPromos = sb.get("promos", `?select=*,businesses!inner(city_slug)&businesses.city_slug=eq.${targetCity}`)
            .then(rows => { publishSecondary('promos', 'p', rows); return rows; })
            .catch(() => null);
          const pCoupons = sb.get("coupons", `?select=*,businesses!inner(city_slug)&businesses.city_slug=eq.${targetCity}`)
            .then(rows => { publishSecondary('coupons', 'c', rows); return rows; })
            .catch(() => null);
          const [ex, r, p, c] = await Promise.all([pExperiences, pRaffles, pPromos, pCoupons]);

          if(get().mapPinsCity !== targetCity)return;
          set({ homeSecondaryCity: targetCity, homeSecondaryError: [e, ex, r, p, c].some(rows => !Array.isArray(rows)) });
        } catch(err) {
          if(get().mapPinsCity===targetCity)set({homeSecondaryCity:targetCity,homeSecondaryError:true});
          console.warn("Secondary fetch failed", err);
        }
      };

      // Fire non-blocking fetch
      fetchSecondary();

      const bannerCities = ["all", ...(METRO_ZONES[targetCity] || [targetCity])];
      // Un fetch fallido devuelve null, no []: con [] el estado y la caché
      // guardada se borraban con vacíos (nov 2026, sin internet). Solo se
      // aplican los fetches que tuvieron éxito (Array).
      const pBanners = sb.get("banners", `?active=eq.true&city_slug=in.(${bannerCities.join(',')})`).catch(() => null);
      // Tablas globales frescas en sesión (14 dic 2026): categories,
      // city_categories y favoritos globales no dependen de la
      // ciudad; re-descargarlos en cada cambio eran 3 rondas más
      // compitiendo con el pintado. Se reusan las filas crudas y
      // abajo se re-filtran por ciudad igual que con red. El select
      // además va recortado a lo que el store lee (antes select=*).
      // Solo el cambio de ciudad (override explícito) reusa: el
      // arranque y el cierre del Admin tras editar llaman loadData()
      // sin argumento y deben ver el cambio al momento.
      const reuseGlobals = Boolean(cityOverride);
      const pCats = (reuseGlobals && categoriesRaw && isFreshAt(categoriesLoadedAt, GLOBAL_TABLES_FRESH_MS))
        ? Promise.resolve(categoriesRaw)
        : sb.get("categories", "?select=slug,name,icon,img_url,subtitle,sort_order&active=eq.true&order=sort_order.asc")
            .then(rows => { if (Array.isArray(rows)) { categoriesRaw = rows; categoriesLoadedAt = Date.now(); } return rows; })
            .catch(() => null);
      const pCityCats = (reuseGlobals && cityCategoriesRaw && isFreshAt(cityCategoriesLoadedAt, GLOBAL_TABLES_FRESH_MS))
        ? Promise.resolve(cityCategoriesRaw)
        : sb.get("city_categories", "?select=city_slug,category_slug")
            .then(rows => { if (Array.isArray(rows)) { cityCategoriesRaw = rows; cityCategoriesLoadedAt = Date.now(); } return rows; })
            .catch(() => null);
      const pCities = currentCities && currentCities.length > 0 ? Promise.resolve(currentCities) : sb.get("cities", `?select=${CITIES_SELECT}&order=name.asc`).catch(() => null);
      // Favoritos globales: conteos para tarjetas; dentro de 5 min
      // en sesión se queda el mapa ya publicado (null = no tocar).
      const pFavs = (reuseGlobals && isFreshAt(globalFavsLoadedAt, GLOBAL_TABLES_FRESH_MS))
        ? Promise.resolve(null)
        : sb.rpc("get_global_favs").catch(() => sb.get("favorites"))
            .then(rows => { if (Array.isArray(rows)) globalFavsLoadedAt = Date.now(); return rows; })
            .catch(() => null);

      // Solo lo que necesita la primera pantalla: banners, categorías
      // y ciudades. Los favoritos globales (conteos de tarjeta) y los
      // primeros 20 negocios NO se esperan aquí (14 dic 2026,
      // auditoría de regresiones): loadMapPins publica sus pines por
      // su cuenta y el gate del splash ya espera initialBizCount, así
      // que esperarlos en este Promise.all solo retenía banners/
      // categorías/ciudades tras la consulta más lenta (medido en
      // vivo: cada consulta 0,7–1,2 s; pines 3,7 KB y favoritos con
      // fallback a la tabla entera si el RPC falla). Los favoritos se
      // publican cuando lleguen, sin frenar el núcleo.
      void pPins;
      const [bn, ca, cc, ci] = await Promise.all([pBanners, pCats, pCityCats, pCities]);
      const coreError = isCoreDataFailure([bn, ca, cc, ci]);
      pFavs.then(globalFavs => {
        if (!Array.isArray(globalFavs) || get().mapPinsCity !== targetCity) return;
        const counts = {};
        if (globalFavs.length > 0 && globalFavs[0].fav_count !== undefined) {
          globalFavs.forEach(f => { counts[f.biz_id] = parseInt(f.fav_count, 10); });
        } else {
          globalFavs.forEach(f => { if (f.biz_id) counts[f.biz_id] = (counts[f.biz_id] || 0) + 1; });
        }
        if (JSON.stringify(counts) !== JSON.stringify(get().globalFavCounts)) {
          set({ globalFavCounts: counts });
        }
        updateCityCache(cacheKey, { globalFavs });
      }).catch(() => {});
      
      if (ci && Array.isArray(ci)) {
        updateMetroZones(ci);
      }

      const stateUpdates = {};

      // Rapidez H11 (10 dic 2026): cada sección solo se publica si cambió
      // (sameRows: huella id+updated_at, o JSON para las tablas chicas sin
      // esa columna). Si todo es idéntico no hay set() y la home no se
      // re-renderiza tras el montaje. `cities` sí actualiza las zonas
      // siempre: es idempotente y barato.
      if (Array.isArray(bn)) {
        const banners = bn.filter(Boolean);
        if (!sameRows(get().banners, banners)) stateUpdates.banners = banners;
      }
      if (Array.isArray(cc)) {
        if (!sameRows(get().cityCats, cc)) stateUpdates.cityCats = cc;
      }
      if (Array.isArray(ca)) {
        const cityLinks = Array.isArray(cc) ? cc : [];
        const cityLinkedSlugs = cityLinks.map(l => l.category_slug);
        const filteredCa = ca.filter(cat => {
          // No entries in city_categories = global category (show everywhere)
          if (!cityLinkedSlugs.includes(cat.slug)) return true;
          // Has entries = only show in specified cities
          return cityLinks.some(l => l.category_slug === cat.slug && l.city_slug === targetCity);
        });
        const cats = filteredCa.map(c => ({ id: c.slug, label: c.name.trim(), icon: c.icon || "pin", slug: c.slug, emoji: c.emoji, img_url: c.img_url || null, subtitle: c.subtitle || null }));
        if (!sameRows(get().cats, cats)) stateUpdates.cats = cats;
      }
      if (Array.isArray(ci)) {
        if (!sameRows(get().cities, ci)) stateUpdates.cities = ci;
        updateMetroZones(ci);
      }

      // Una carga anterior (otra ciudad) que resuelva tarde no pisa lo
      // de la ciudad actual: sus banners y categorías son de la ciudad
      // vieja. mapPinsCity lo fija loadMapPins al arrancar la carga
      // vigente, así que si ya no coincide, esta carga quedó obsoleta.
      if (get().mapPinsCity !== targetCity) return;
      // Rapidez H11 (10 dic 2026): si nada cambió, stateUpdates queda
      // vacío y no se hace el set(): un set({}) vacío seguiría avisando
      // a todos los suscriptores y re-renderizando la home sin motivo.
      if (Object.keys(stateUpdates).length > 0) set(stateUpdates);

      // Solo se guarda lo que llegó bien: un fetch fallido (null) no pisa
      // la caché guardada con vacíos.
      const cacheUpdates = {};
      if (Array.isArray(bn)) cacheUpdates.bn = bn;
      if (Array.isArray(ca)) cacheUpdates.ca = ca;
      if (Array.isArray(cc)) cacheUpdates.cc = cc;
      if (Array.isArray(ci)) cacheUpdates.ci = ci;
      if (Object.keys(cacheUpdates).length > 0) {
        try {
          updateCityCache(cacheKey, cacheUpdates);
        } catch (cacheErr) { console.error(cacheErr); }
      }

      if(get().mapPinsCity===targetCity){
        set({ dbReady: true, dbError: coreError, homeCoreCity:targetCity,homeCoreError:coreError || get().homeCoreError });
        if (!coreError) cityWaveLoadedAt.set(targetCity, Date.now());
      }
    } catch (err) {
      console.warn("loadData error", err);
      set({ dbError: true, dbReady: true,homeCoreError:true });
    } finally {
      inFlightLoadPromise = null;
      inFlightCity = null;
    }
      })();
      return inFlightLoadPromise;
    };
    // Revalidación diferida (velocidad, 5 dic 2026): con fast-path
    // tomado, la oleada de red se lanza tras el primer pintado (ver
    // scheduleDeferredRevalidation arriba): el contenido monta desde la
    // caché sin que los callbacks de la revalidación le disputen el
    // hilo, y los datos frescos llegan igual, ~1 s después. Sin
    // fast-path (frío o caché vieja/incompleta) la oleada sale
    // inmediata, como siempre: ahí la red es el contenido. El splash
    // no se toca: homeCoreCity ya se fijó arriba por el fast-path y
    // dbReady/mapPinsCity/initialBizCount también (restauración
    // síncrona), así que su gate ya está satisfecho antes de la oleada.
    // Volver a una ciudad cargada hace <3 min en esta sesión
    // (14 dic 2026): la caché completa ya restauró todo y el gate
    // del splash está satisfecho; re-disparar las ~13 consultas de
    // la oleada solo competía con el pintado en gama baja. Solo
    // con ciudad explícita distinta de la actual (cambio de
    // ciudad / GPS / ruta): el arranque y el cierre del Admin
    // llaman loadData() sin argumento y siempre revalidan, así una
    // edición se ve al salir; repetir la misma ciudad también
    // revalida como siempre (revalidación diferida).
    if (fastPathTaken && cityOverride && prevCity && prevCity !== rawTarget && isFreshAt(cityWaveLoadedAt.get(rawTarget) || 0, CITY_WAVE_FRESH_MS)) {
      // Los pines completos de la ciudad pueden seguir en IndexedDB
      // frescos (6 h): loadCityPins pinta eso sin red en el caso
      // normal y solo pide si venció o la zona creció.
      get().loadCityPins(rawTarget);
      inFlightLoadPromise = Promise.resolve();
      inFlightLoadPromise.then(() => {
        if (inFlightCity === rawTarget) { inFlightLoadPromise = null; inFlightCity = null; }
      });
      return inFlightLoadPromise;
    }
    if (fastPathTaken) {
      inFlightLoadPromise = scheduleDeferredRevalidation(rawTarget, runWave);
      return inFlightLoadPromise;
    }
    return runWave();
},

  loadMyBiz: async (userId) => {
    if (!userId) return [];
    try {
      const res = await sb.get("businesses", `?or=(owner_id.eq.${userId},user_id.eq.${userId})`);
      if (Array.isArray(res)) {
        const parsed = res.map(b => ({
          ...b,
          schedule: get().parseJSON(b.schedule),
          social_links: get().parseJSON(b.social_links),
          booking_config: get().parseJSON(b.booking_config),
          blocked_slots: get().parseJSON(b.blocked_slots),
          photos: get().parseJSON(b.photos)
        }));
        set({ myBizList: parsed });
        return parsed;
      }
    } catch (e) {
      console.warn(e);
    }
    return [];
  }
}));


