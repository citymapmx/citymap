// Calificaciones de Google en caché (refresco mensual en el servidor).
// REGLA (decisión 12 nov 2026): las reseñas/calificaciones de Google
// SOLO se muestran en negocios de plan de pago. Los gratuitos NO
// muestran el dato de Google (ni estrellas ni conteo con la G): usan
// su conteo propio de CityMap, como cualquier negocio sin dato en
// caché. Un plan null o distinto se trata como gratuito. La lista
// incluye los valores viejos ('destacado', 'premium') y los actuales
// ('pro', 'elite', 'fideliza'): la base todavía tiene filas con los
// valores viejos y el webhook escribe los nuevos.
// El refresco del servidor tampoco les pide el dato (ver
// api/actualizar-calificaciones-google.js); si queda una fila vieja en
// caché para un gratuito, aquí simplemente no se usa (vence a 30 días).
export const GOOGLE_REVIEWS_PLANS = ['destacado', 'premium', 'pro', 'elite', 'fideliza'];

// Ratings guardados en el teléfono (13 dic 2026, opción B): la tabla
// google_ratings_cache se re-leía entera en cada arranque aunque el
// refresco del servidor es mensual. Ahora el mapa se guarda en
// localStorage con su sello: se pinta al instante (tarjetas y ficha
// con el rating de Google desde el primer fotograma, también el
// vencido etiquetado como Google, decisión 13 dic) y solo se re-lee
// la tabla si el guardado tiene más de GOOGLE_RATINGS_CACHE_TTL_MS
// (7 días, lib/cacheTtl.js). `expiresAt` viaja en cada entrada para
// que el JSON-LD siga declarando solo el vigente. Nunca lanza y no
// usa safeSetItem: guardar ratings no debe evictar la caché de la
// ciudad por cuota; si no cabe, simplemente no se guarda.
export const GOOGLE_RATINGS_CACHE_KEY = 'cg_google_ratings_v1';
const GOOGLE_RATINGS_CACHE_MAX_BYTES = 512 * 1024;

function defaultRatingsStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

// { ratings: { [businessId]: { rating, count, expiresAt } }, savedAt }
// o null si no hay nada sano guardado.
export function readCachedGoogleRatings(storage = defaultRatingsStorage()) {
  if (!storage) return null;
  let parsed;
  try {
    const raw = storage.getItem(GOOGLE_RATINGS_CACHE_KEY);
    if (!raw) return null;
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const source = parsed.ratings;
  if (!source || typeof source !== 'object' || Array.isArray(source)) return null;
  const ratings = {};
  for (const [businessId, entry] of Object.entries(source)) {
    if (!businessId || !entry || typeof entry !== 'object') continue;
    const rating = entry.rating == null || entry.rating === '' ? null : Number(entry.rating);
    ratings[businessId] = {
      rating: Number.isFinite(rating) ? rating : null,
      count: Number(entry.count) || 0,
      expiresAt: entry.expiresAt || null,
    };
  }
  const savedAt = Number(parsed.savedAt);
  return { ratings, savedAt: Number.isFinite(savedAt) && savedAt > 0 ? savedAt : 0 };
}

export function writeCachedGoogleRatings(ratings, storage = defaultRatingsStorage(), nowMs = Date.now()) {
  if (!storage || !ratings || typeof ratings !== 'object' || Array.isArray(ratings)) return false;
  try {
    const raw = JSON.stringify({ savedAt: nowMs, ratings });
    if (raw.length > GOOGLE_RATINGS_CACHE_MAX_BYTES) return false;
    storage.setItem(GOOGLE_RATINGS_CACHE_KEY, raw);
    return true;
  } catch {
    return false;
  }
}

export function businessShowsGoogleRating(biz) {
  return GOOGLE_REVIEWS_PLANS.includes(biz?.plan);
}

// La tarjeta y la ficha dan prioridad al conteo de Google cuando el
// negocio es de pago y hay un dato real en caché; si no lo hay (sin
// place_id, sin refresco aún o plan gratuito), usan el conteo propio
// de CityMap. Decisión 13 dic 2026 (Jonathan, caso Barbarella): el
// caché venció el 10 dic y las tarjetas salieron con estrellas vacías
// teniendo el dato en base (4.5 · 4,569); se sigue mostrando ese
// último dato cacheado, etiquetado como Google, sin refrescar (el
// refresco cobra). El JSON-LD sí sigue exigiendo caché vigente
// (googleAggregateRating). Las reseñas propias de CityMap se conservan
// siempre: esto solo cambia el número que se muestra.
//
// En la ficha se pueden pasar las reseñas CityMap ya cargadas de ese
// negocio: si el agregado guardado en businesses.rating/review_count
// quedó viejo, el promedio sale de esas filas reales. Nunca se suma
// el agregado con las filas (serían las mismas reseñas contadas dos
// veces) y una misma fila repetida por id cuenta una sola vez.
export function displayRating(biz, googleMap, citymapReviews = null) {
  const g = businessShowsGoogleRating(biz) && biz?.id ? googleMap?.[biz.id] : null;
  const gRating = g?.rating == null || g.rating === '' ? NaN : Number(g.rating);
  const gCount = Number(g?.count ?? g?.review_count);
  if (Number.isFinite(gRating) && gRating > 0 && gRating <= 5 && Number.isFinite(gCount) && gCount > 0) {
    return { rating: gRating, count: gCount, source: "google" };
  }

  if (Array.isArray(citymapReviews) && citymapReviews.length > 0) {
    const seen = new Set();
    let sum = 0;
    let count = 0;
    for (const review of citymapReviews) {
      const stars = Number(review?.stars);
      if (!Number.isFinite(stars) || stars <= 0 || stars > 5) continue;
      if (review?.id) {
        if (seen.has(review.id)) continue;
        seen.add(review.id);
      }
      sum += stars;
      count += 1;
    }
    if (count > 0) {
      return { rating: sum / count, count, source: "citymap" };
    }
  }

  const rating = parseFloat(String(biz?.rating ?? "").replace(",", "."));
  const count = Number(biz?.review_count);
  return {
    rating: Number.isFinite(rating) && rating > 0 && rating <= 5 ? rating : null,
    count: Number.isFinite(count) && count > 0 ? count : 0,
    source: "citymap",
  };
}

// Calificación que sí se puede declarar en el JSON-LD de un negocio:
// únicamente la real de Google, con plan de pago y una fila vigente en
// caché (la vigencia la filtra quien lee el caché). Si no hay ese dato,
// se devuelve null y el aggregateRating se omite; nunca se sustituye
// por el rating/review_count interno de CityMap.
export function googleAggregateRating(biz, google) {
  if (!businessShowsGoogleRating(biz)) return null;
  // El dato vencido se puede mostrar etiquetado como Google, pero no
  // se declara en datos estructurados: ahí solo va caché vigente.
  const expiresAt = google?.expires_at ?? google?.expiresAt;
  if (expiresAt && !(Date.parse(expiresAt) > Date.now())) return null;
  const rating = google?.rating == null || google.rating === '' ? NaN : Number(google.rating);
  const rawCount = google?.count ?? google?.review_count;
  const count = rawCount == null || rawCount === '' ? NaN : Number(rawCount);
  if (!Number.isFinite(rating) || rating <= 0 || rating > 5) return null;
  if (!Number.isFinite(count) || count <= 0) return null;
  return { rating, count };
}

// Conteo con separador de miles (8,824 en lugar de 8824).
export const formatReviewCount = (n) =>
  new Intl.NumberFormat("es-MX").format(Number(n) || 0);

// "Los más valorados": orden por la calificación que se muestra (Google en
// caché cuando hay, solo en negocios de pago; los gratuitos usan su conteo
// propio de CityMap), con mínimo de reseñas para entrar. Sin mínimo, un
// 5.0 con 2 reseñas quedaría en #1 por encima de un 4.7 con cientos (caso
// Café Drama: 5.0 interno con 2 reseñas, 2.5 en Google con 82). Si no hay
// 10 con el mínimo, se completa con los mejores restantes para que la lista
// no quede corta en ciudades chicas.
export const TOP_RATED_MIN_REVIEWS = 50;

export function rankTopRated(businesses, googleMap, minReviews = TOP_RATED_MIN_REVIEWS) {
  const scored = (businesses || [])
    .map((biz) => ({ biz, d: displayRating(biz, googleMap) }))
    .filter(({ d }) => typeof d.rating === "number" && (d.count ?? 0) > 0)
    .sort((x, y) => y.d.rating - x.d.rating || (y.d.count ?? 0) - (x.d.count ?? 0));
  const qualified = scored.filter(({ d }) => (d.count ?? 0) >= minReviews);
  const picked =
    qualified.length >= 10
      ? qualified
      : [...qualified, ...scored.filter((s) => (s.d.count ?? 0) < minReviews)];
  return picked.slice(0, 10).map(({ biz }) => biz);
}

// ¿Se muestran estrellas? Decisión 18 dic 2026 (Jonathan, caso Beto
// Romano): si no hay Google pero sí una reseña CityMap, arriba se
// muestra «★ 5.0 en CityMap · 1 reseña»; esconderla dejaba «Sin
// reseñas aún» y estrellas vacías aunque la reseña sí existía. Esto
// sustituye la regla anterior de ocultar 0–1 reseñas propias. Sin
// ninguna reseña real, o con un promedio inválido, no se muestra.
export function shouldShowRating(disp) {
  if (!disp || disp.rating == null || !(disp.count > 0)) return false;
  const rating = Number(disp.rating);
  return Number.isFinite(rating) && rating > 0 && rating <= 5;
}
