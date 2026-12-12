import { sb, cloudDelete } from '../lib/supabase';
import { saveBizCache, readBizCache } from '../lib/offlineCache.js';

// ── Analytics ─────────────────────────────────────────────────────────────
export const trackAnalyticsEvent = async (bizId, type, citySlug, extra = {}) => {
  try {
    // extra: columnas adicionales (p. ej. { event_id } en view_event).
    // Se mandan solo cuando vienen; los demás tipos no cambian.
    await sb.post("analytics", { biz_id: bizId ?? null, event_type: type, city_slug: citySlug, ...extra });
  } catch (e) {
    console.warn("Analytics error:", e);
  }
};

// ── Notifications ─────────────────────────────────────────────────────────
export const getUnreadNotifications = async (userId, afterIsoString) => {
  return await sb.get(
    "notifications",
    `?user_id=eq.${userId}&read=eq.false&created_at=gt.${afterIsoString}&order=created_at.desc`
  );
};

// Total de notificaciones sin leer (globito de /cuenta y punto de Mi Perfil).
export const getUnreadNotificationCount = async (userId) => {
  if (!userId) return 0;
  const rows = await sb.get(
    "notifications",
    `?user_id=eq.${userId}&read=eq.false&select=id`
  );
  return Array.isArray(rows) ? rows.length : 0;
};

// Una sola consulta por ciclo de sondeo (tanda 2 de la auditoría de
// desperdicio, 11 dic 2026): antes cada ciclo pedía las nuevas Y el
// total por separado (2 peticiones cada 15 s por usuario logueado).
// De esta foto salen las dos cosas: el total es rows.length y las
// nuevas son las de created_at posterior a la última revisión.
export const getUnreadNotificationsSnapshot = async (userId) => {
  if (!userId) return [];
  const rows = await sb.get(
    "notifications",
    `?user_id=eq.${userId}&read=eq.false&select=id,title,body,created_at&order=created_at.desc`
  );
  return Array.isArray(rows) ? rows : [];
};

// ── Reviews ───────────────────────────────────────────────────────────────
// Perfiles públicos (id,name,avatar_url) por la vista public_profiles:
// profiles se cierra a anon en base. Fallback a profiles mientras la
// vista aún no exista (el código se despliega antes que el SQL).
const getPublicProfiles = async (userIds, select) => {
  const query = `?id=in.(${userIds.join(",")})&select=${select}`;
  try {
    return await sb.get("public_profiles", query);
  } catch {
    return await sb.get("profiles", query);
  }
};

// La foto del autor vive en el perfil (avatar_url); la reseña solo
// guarda user_name/user_init/user_color. Un solo fetch batch por los
// user_ids distintos (no una query por reseña); si un perfil no tiene
// foto o la consulta falla, la reseña queda sin avatar_url y el render
// usa el círculo de iniciales como hoy.
export const enrichReviewsWithAvatars = async (reviews) => {
  if (!Array.isArray(reviews) || reviews.length === 0) return reviews;
  const userIds = [...new Set(reviews.map(r => r.user_id).filter(Boolean))];
  if (userIds.length === 0) return reviews;
  try {
    const profs = await getPublicProfiles(userIds, "id,avatar_url");
    if (!Array.isArray(profs) || profs.length === 0) return reviews;
    const byId = new Map(profs.map(p => [p.id, p.avatar_url || null]));
    return reviews.map(r => {
      const avatar_url = byId.get(r.user_id) || null;
      return avatar_url ? { ...r, avatar_url } : r;
    });
  } catch {
    return reviews;
  }
};

export const getBusinessReviews = async (bizId) => {
  // limit=100 (2 dic 2026, ficha lenta S4.2): sin límite latente; la
  // tabla tiene 387 filas y máx. 6 por negocio, pero la ficha solo
  // pinta 3 (o todas con «ver más») y el contador es de Google.
  const rows = await sb.get("reviews", `?biz_id=eq.${bizId}&order=created_at.desc&limit=100`);
  return enrichReviewsWithAvatars(rows);
};

export const getExperienceReviews = async (expId) => {
  const rows = await sb.get("reviews", `?experience_id=eq.${expId}&order=created_at.desc&limit=100`);
  return enrichReviewsWithAvatars(rows);
};

export const createReview = async (reviewData) => {
  return await sb.post("reviews", reviewData);
};

export const deleteReview = async (reviewId) => {
  return await sb.del("reviews", reviewId);
};

export const toggleLikeOnReview = async (reviewId, userId) => {
  return await sb.rpc("toggle_review_like", { r_id: reviewId, u_id: userId });
};

// ── Business ──────────────────────────────────────────────────────────────
export const getBusinessBySlugOrId = async (queryParam, isUUID = false) => {
  const query = isUUID ? `?id=eq.${queryParam}` : `?slug=eq.${queryParam}`;
  return await sb.get("businesses", `${query}&status=eq.approved`);
};

export const searchBusinessByName = async (name) => {
  return await sb.get("businesses", `?name=ilike.*${name}*&status=eq.approved`);
};

export const updateBusinessStats = async (bizId, updates) => {
  return await sb.patch("businesses", bizId, updates).catch(() => {});
};

export const fetchFullBusiness = async (bizId) => {
  try {
    // select=* (2 dic 2026, ficha lenta S4.2): ya no se trae la tabla
    // reviews embebida; las reseñas llegan por vía directa
    // (getBusinessReviews) y DetailView las borraba del objeto para
    // no colarlas en selected.
    const res = await sb.get("businesses", `?id=eq.${bizId}&select=*`);
    if (Array.isArray(res) && res.length > 0) saveBizCache(bizId, res[0]);
    return res;
  } catch (err) {
    // Sin internet (o con la consulta fallida): la última ficha vista.
    // DetailView usa res[0] y completa los datos; sin copia guardada el
    // error se relanza como antes.
    const cached = readBizCache(bizId);
    if (cached) return [cached];
    throw err;
  }
};

export const getBusinesses = async (query) => {
  return await sb.get("businesses", query);
};

// ── Experiences ───────────────────────────────────────────────────────────
// El rating/review_count de experiences lo recalcula un
// trigger en base al insertar la reseña; el cliente ya no hace UPDATE
// anon sobre experiences (se cierra en base).

// ── Events ────────────────────────────────────────────────────────────────
export const getEventBySlugOrId = async (queryParam, isUUID = false) => {
  const query = isUUID ? `?id=eq.${queryParam}` : `?slug=eq.${queryParam}`;
  return await sb.get("events", query);
};

export const searchEventByTitle = async (title) => {
  return await sb.get("events", `?title=ilike.*${title}*&status=eq.approved`);
};

export const getEvents = async (query) => {
  return await sb.get("events", query);
};

// ── Users & Profiles ──────────────────────────────────────────────────────
export const getUserProfile = async (userId) => {
  const profs = await sb.get("profiles", `?id=eq.${userId}`).catch(() => []);
  return profs && profs.length > 0 ? profs[0] : null;
};

export const updateUserProfile = async (userId, updates) => {
  return await sb.patch("profiles", userId, updates).catch(() => {});
};

export const submitBusinessClaim = async (claimData) => {
  return await sb.post("business_claims", claimData);
};

// ── Owner Dashboard ───────────────────────────────────────────────────────
export const getOwnerReservations = async (bizId) => {
  return await sb.getAll("reservations", `?biz_id=eq.${bizId}&status=neq.deleted&order=date.asc,id.asc`).catch(() => []);
};

export const getOwnerAnalytics = async (bizId) => {
  return await sb.getAll("analytics", `?biz_id=eq.${bizId}&select=event_type,city_slug,biz_id,created_at,id&order=created_at.asc,id.asc`).catch(() => []);
};

// ── Raffles ───────────────────────────────────────────────────────────────
export const joinRaffle = async (raffleId, userId) => {
  return await sb.post("raffle_participants", { raffle_id: raffleId, user_id: userId });
};

// ── Itinerarios (Trip Planner) ────────────────────────────────────────────
export const getUserItineraries = async (userId) => {
  return await sb.get("user_itineraries", `?user_id=eq.${userId}&order=created_at.desc`).catch(() => []);
};

export const getPublicItineraries = async () => {
  const plans = await sb.get("user_itineraries", `?is_private=eq.false&order=created_at.desc`).catch(() => []);
  if (!plans || plans.length === 0) return [];
  
  const userIds = [...new Set(plans.map(p => p.user_id).filter(Boolean))];
  if (userIds.length > 0) {
    const profs = await getPublicProfiles(userIds, "id,name").catch(() => []);
    if (profs && profs.length > 0) {
      return plans.map(p => {
        const prof = profs.find(pr => pr.id === p.user_id);
        return { ...p, author_name: prof?.name || null };
      });
    }
  }
  return plans;
};

export const getItineraryByToken = async (token) => {
  const data = await sb.get("user_itineraries", `?share_token=eq.${token}`).catch(() => []);
  return data && data.length > 0 ? data[0] : null;
};

export const getItineraryItems = async (itineraryId) => {
  return await sb.get("itinerary_items", `?itinerary_id=eq.${itineraryId}&order=sort_order.asc`).catch(() => []);
};

export const createItinerary = async (data) => {
  return await sb.post("user_itineraries", data);
};

export const addItineraryItem = async (data) => {
  return await sb.post("itinerary_items", data);
};

export const deleteItineraryItem = async (itemId) => {
  return await sb.del("itinerary_items", itemId);
};

export const updateItineraryItemOrder = async (itemId, newOrder) => {
  return await sb.patch("itinerary_items", itemId, { sort_order: newOrder });
};

export const deleteItinerary = async (itineraryId) => {
  try {
    const data = await sb.get("user_itineraries", `?id=eq.${itineraryId}`).catch(() => []);
    if (data && data.length > 0) {
      const itin = data[0];
      if (itin.cover_image) {
        await cloudDelete(itin.cover_image).catch(err => {
          console.warn("Could not delete itinerary cover image:", err);
        });
      }
    }
  } catch (e) {
    console.warn("Error fetching itinerary cover image for deletion:", e);
  }
  return await sb.del("user_itineraries", itineraryId);
};

export const updateItinerary = async (itineraryId, data) => {
  return await sb.patch("user_itineraries", itineraryId, data);
};

export const updateItineraryItemTime = async (itemId, minutes) => {
  return await sb.patch("itinerary_items", itemId, { estimated_minutes: minutes });
};

export const updateItineraryItemNote = async (itemId, note) => {
  return await sb.patch("itinerary_items", itemId, { notes: note });
};

export const updateItineraryItem = async (itemId, data) => {
  return await sb.patch("itinerary_items", itemId, data);
};

export const updateItineraryItemDay = async (itemId, dayNumber) => {
  return await sb.patch("itinerary_items", itemId, { day_number: dayNumber });
};

