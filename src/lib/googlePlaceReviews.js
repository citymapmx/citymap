// Reseñas de Google en la ficha con la clase Place nueva (17 dic 2026,
// caso Donatella: no aparecía la sección «Reseñas en Google»).
//
// CAUSA: Google retiró `google.maps.places.PlacesService` del canal
// weekly (v3.66, igual que `google.maps.Marker`; ver
// lib/googleOverlayMarker.js). La ficha seguía llamando
// `new PlacesService(...).getDetails(...)`: el constructor ya no
// existe, lanzaba TypeError, el catch lo tragaba y la sección colapsaba
// en silencio en TODOS los negocios de pago, tuvieran o no place_id y
// caché. Era la degradación conocida desde el 13 nov 2026; la
// migración al Place nuevo quedó pendiente y hoy se hace.
//
// La vía vigente es `google.maps.importLibrary('places')` →
// `new Place({ id })` → `fetchFields({ fields: ['rating',
// 'userRatingCount', 'reviews'] })`. Mismo SKU que antes (Place
// Details Enterprise+Atmosphere por llevar textos), solo en negocios
// de pago y solo cuando el usuario se acerca a la sección (puertas
// S6 en DetailView); no se guarda ningún texto, se pinta en vivo con
// su atribución, como pide Google.
//
// Normalización al formato que ya pinta GoogleReviewItem
// (author_name / profile_photo_url / relative_time_description /
// rating / text), para no tocar el componente ni su geometría.
export function normalizeGooglePlace(place) {
  if (!place || typeof place !== "object") return null;
  const reviews = (Array.isArray(place.reviews) ? place.reviews : []).map((r) => ({
    author_name: r?.authorAttribution?.displayName || "",
    profile_photo_url: r?.authorAttribution?.photoURI || "",
    relative_time_description: r?.relativePublishTimeDescription || "",
    rating: r?.rating ?? null,
    text: typeof r?.text === "string" ? r.text : (r?.text?.text || ""),
  }));
  return {
    rating: place.rating ?? null,
    count: place.userRatingCount ?? null,
    reviews,
  };
}

// Pide las reseñas en vivo. Nunca lanza: sin librería, sin Place o con
// fallo de red/cuota devuelve null y la ficha colapsa la sección como
// hasta hoy (sin skeleton colgado: quien llama marca el vuelo como
// resuelto en su finally).
export async function fetchGooglePlaceReviews(placeId, google = typeof window !== "undefined" ? window.google : undefined) {
  if (!placeId || !google?.maps?.importLibrary) return null;
  try {
    const { Place } = await google.maps.importLibrary("places");
    if (!Place) return null;
    const place = new Place({ id: placeId });
    await place.fetchFields({ fields: ["rating", "userRatingCount", "reviews"] });
    return normalizeGooglePlace(place);
  } catch (e) {
    console.error("Error fetching Google Reviews:", e);
    return null;
  }
}
