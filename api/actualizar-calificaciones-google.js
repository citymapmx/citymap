/* global process */
// Refresco mensual de calificaciones de Google para las tarjetas.
// La invoca el cron de Vercel (vercel.json) el día 1 de cada mes a las 04:00 CST.
// Pide a Places API (New) SOLO rating + userRatingCount (sin textos de
// reseñas: es la categoría Enterprise, $20 por cada 1,000 llamadas, con
// 1,000 gratis al mes; ~111 negocios de pago (Destacado/Premium) con
// place_id = $0; los gratuitos no se refrescan). El dato se guarda
// en public.google_ratings_cache con vencimiento a 30 días: por reglas de
// Google la calificación no se guarda fija en businesses, solo en caché
// con expiración, y el front solo lee filas vigentes. Las reseñas propias
// de CityMap no se tocan. Auth: Vercel envía Authorization: Bearer
// <CRON_SECRET> en las llamadas del cron (misma clave que
// limpiar-imagenes-pasadas). Llave de Google: GOOGLE_PLACES_API_KEY
// (llave de servidor restringida a Places API, en Vercel).
//
// Refresco también desde el panel de admin (botón acotado a los
// filtrados, ver abajo): el mismo refresco acepta el JWT de un admin
// (verificado contra Supabase Auth, igual que completar-place-ids) y
// soporta offset+limit para procesar por tandas. Los place_id se recortan y
// los que no empiezan por «ChIJ» se saltan sin llamar a Google.
// ?action=completar-place-ids llena el google_place_id de los negocios
// aprobados que no lo tienen, con Text Search de Places API (New) y
// verificación de nombre + distancia/dirección (ver src/lib/placeIdMatch.js).
// Auth de esta acción: JWT del admin (NO CRON_SECRET), verificado contra
// Supabase Auth. Costo: Text Search ~$32 por cada 1,000 llamadas.
//
// Modo ACOTADO (15 dic 2026): ambas acciones aceptan body.business_ids
// (arreglo de 1 a 20 ids). Con business_ids solo se consultan esos
// negocios (siguen exigiendo approved + plan de pago) y el refresco
// acotado NO borra el caché vencido global: el upsert sobrescribe las
// filas de esos negocios y las demás no se tocan. Sin business_ids el
// comportamiento global es el de siempre (cron mensual incluido). Un
// business_ids presente pero inválido (vacío, más de 20, no arreglo)
// devuelve 400: nunca cae al modo global por accidente. Lo usa el botón
// «Reseñas Google (filtrados)» del admin: Jonathan filtra (p. ej.
// «Qin», 16 sucursales) y solo se consulta Google por esos.

import { acceptPlaceCandidate, buildPlaceSearchQuery } from '../src/lib/placeIdMatch.js';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://dpkjxhjkzdlkvyotoeai.supabase.co';
const PLACES_URL = 'https://places.googleapis.com/v1/places';
const SEARCH_TEXT_URL = 'https://places.googleapis.com/v1/places:searchText';
const CACHE_TTL_DAYS = 30;
const CONCURRENCY = 10;
const PLACE_IDS_BATCH = 20;
const PLACE_IDS_CONCURRENCY = 5;
const MAX_SCOPED_IDS = 20;
const ADMIN_EMAIL = 'admin@cityguide.com';

// Solo los planes de pago muestran reseñas de Google (decisión 12 Nov
// 2026). Valores viejos ('destacado', 'premium') y actuales ('pro',
// 'elite', 'fideliza'): la base todavía tiene filas con los valores
// viejos y el webhook escribe los nuevos. Un plan null, 'free' u otro
// se trata como gratuito y se salta sin gastar llamadas a Places.
const isPaidPlan = (plan) => ['destacado', 'premium', 'pro', 'elite', 'fideliza'].includes(plan);

// business_ids del modo acotado: ausente/null = modo global (null).
// Presente pero inválido = error 400, NUNCA global: un arreglo vacío o
// gigante no debe convertirse en «todos» y gastar llamadas a Google.
function parseBusinessIds(body) {
  if (!body || body.business_ids === undefined || body.business_ids === null) return { ids: null };
  const raw = body.business_ids;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_SCOPED_IDS) {
    return { error: `business_ids debe ser un arreglo de 1 a ${MAX_SCOPED_IDS} ids` };
  }
  const ids = [];
  for (const value of raw) {
    const id = typeof value === 'string' ? value.trim() : '';
    if (!/^[A-Za-z0-9_-]+$/.test(id)) return { error: 'business_ids trae un id inválido' };
    if (!ids.includes(id)) ids.push(id);
  }
  return { ids };
}

// Filas de businesses: en modo global, todos los aprobados paginando
// como siempre; en acotado, una sola consulta por id (sin filtro de
// status, para poder reportar los no aprobados en `skipped`) y un
// segundo filtro en JS por si la respuesta trajera algo de más.
async function fetchBusinessRows({ supabaseUrl, headers, select, scopedIds }) {
  if (scopedIds) {
    const r = await fetch(`${supabaseUrl}/rest/v1/businesses?select=${select}&id=in.(${scopedIds.join(',')})&limit=${MAX_SCOPED_IDS}`, { headers });
    if (!r.ok) throw new Error(`PostgREST businesses: HTTP ${r.status}`);
    const wanted = new Set(scopedIds);
    return (await r.json()).filter((b) => wanted.has(b.id));
  }
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const r = await fetch(`${supabaseUrl}/rest/v1/businesses?select=${select}&status=eq.approved&order=id.asc&limit=1000&offset=${offset}`, { headers });
    if (!r.ok) throw new Error(`PostgREST businesses: HTTP ${r.status}`);
    const batch = await r.json();
    rows.push(...batch);
    if (batch.length < 1000) break;
  }
  return rows;
}

// En acotado: ids pedidos que no están en la base (para el resumen).
const missingScoped = (scopedIds, rows) => {
  const found = new Set(rows.map((b) => b.id));
  return scopedIds.filter((id) => !found.has(id))
    .map((id) => ({ business_id: id, name: id, reason: 'no-encontrado' }));
};

const shiftDays = (iso, days) => {
  const d = new Date(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
};

// Verifica el JWT del usuario contra Supabase Auth. Solo pasa si el
// usuario es admin (app_metadata.isAdmin) o es admin@cityguide.com.
// user_metadata NUNCA autoriza: la edita el propio usuario.
async function requireAdmin(req) {
  const auth = req.headers['authorization'] || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return { ok: false, status: 401 };
  const supabaseUrl = process.env.VITE_SUPABASE_URL || SUPABASE_URL;
  const apiKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!apiKey) return { ok: false, status: 500 };
  try {
    const r = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: apiKey, Authorization: `Bearer ${token}` },
    });
    if (!r.ok) return { ok: false, status: 401 };
    const user = await r.json();
    const isAdmin = user?.app_metadata?.isAdmin === true;
    const isAdminEmail = typeof user?.email === 'string'
      && user.email.toLowerCase() === ADMIN_EMAIL
      && Boolean(user?.email_confirmed_at);
    if (user?.id && (isAdmin || isAdminEmail)) return { ok: true, userId: user.id };
    return { ok: false, status: 403 };
  } catch {
    return { ok: false, status: 401 };
  }
}

async function handleCompletarPlaceIds(req, res) {
  const admin = await requireAdmin(req);
  if (!admin.ok) {
    return res.status(admin.status || 401).json({ error: admin.status === 403 ? 'Forbidden: se requiere administrador' : 'Unauthorized' });
  }

  const scoped = parseBusinessIds(req.body);
  if (scoped.error) return res.status(400).json({ error: scoped.error });

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.VITE_SUPABASE_URL || SUPABASE_URL;
  if (!serviceRoleKey) return res.status(500).json({ error: 'Supabase env vars missing' });

  const dry = req.query?.dry === '1' || req.body?.dry === true;
  const limit = Math.min(PLACE_IDS_BATCH, Math.max(1, parseInt(req.query?.limit ?? req.body?.limit ?? PLACE_IDS_BATCH, 10) || PLACE_IDS_BATCH));
  const excludeIds = new Set(
    (Array.isArray(req.body?.exclude_ids) ? req.body.exclude_ids : []).filter((id) => typeof id === 'string'),
  );
  const googleKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!dry && !googleKey) return res.status(500).json({ error: 'GOOGLE_PLACES_API_KEY no configurado' });

  const headers = { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` };

  try {
    // 1. Negocios sin google_place_id + mapa de ciudades. Global: todos
    // los aprobados. Acotado: solo los business_ids pedidos.
    const rows = await fetchBusinessRows({
      supabaseUrl, headers, scopedIds: scoped.ids,
      select: 'id,name,plan,status,address,lat,lng,city_slug,social_links',
    });
    const approvedRows = scoped.ids ? rows.filter((b) => b.status === 'approved') : rows;
    // Solo planes de pago: los gratuitos sin place_id quedan fuera de
    // without/remaining/targets. skippedFree = gratuitos sin place_id
    // excluidos de la corrida. En acotado, `skipped` nombra a los
    // pedidos que no entran (no encontrado, no aprobado o gratuito sin
    // place_id); los que ya tienen place_id no van aquí: los refresca
    // el paso siguiente.
    const skippedFree = approvedRows.filter((b) => !(b.social_links?.google_place_id || '').trim() && !isPaidPlan(b.plan)).length;
    const skipped = scoped.ids ? [
      ...missingScoped(scoped.ids, rows),
      ...rows.filter((b) => b.status !== 'approved')
        .map((b) => ({ business_id: b.id, name: b.name || b.id, reason: 'no-aprobado' })),
      ...approvedRows.filter((b) => !(b.social_links?.google_place_id || '').trim() && !isPaidPlan(b.plan))
        .map((b) => ({ business_id: b.id, name: b.name || b.id, reason: 'plan-gratuito' })),
    ] : null;
    const without = approvedRows.filter((b) => !(b.social_links?.google_place_id || '').trim() && isPaidPlan(b.plan));
    const remainingBefore = without.length;
    // exclude_ids: negocios ya intentados en tandas anteriores de esta
    // corrida (los ambiguos no se vuelven a consultar a Google).
    const targets = without.filter((b) => !excludeIds.has(b.id)).slice(0, limit);

    let citiesBySlug = {};
    try {
      const cr = await fetch(`${supabaseUrl}/rest/v1/cities?select=slug,name,country_code&limit=1000`, { headers });
      if (cr.ok) {
        const cities = await cr.json();
        citiesBySlug = Object.fromEntries((Array.isArray(cities) ? cities : []).map((c) => [c.slug, c]));
      }
    } catch { /* sin mapa de ciudades: la consulta usa solo nombre + dirección */ }

    if (dry) {
      return res.status(200).json({
        ok: true, dry: true, remaining: remainingBefore, skippedFree,
        ...(scoped.ids ? { scoped: true, skipped } : {}),
        wouldProcess: targets.map((t) => ({ business_id: t.id, name: t.name, city_slug: t.city_slug })),
      });
    }

    // 2. Text Search por negocio; aceptar solo con verificación.
    const updated = [];
    const ambiguous = [];
    const failed = [];
    for (let i = 0; i < targets.length; i += PLACE_IDS_CONCURRENCY) {
      const chunk = targets.slice(i, i + PLACE_IDS_CONCURRENCY);
      const results = await Promise.all(chunk.map(async (biz) => {
        try {
          const city = citiesBySlug[biz.city_slug] || {};
          const body = { textQuery: buildPlaceSearchQuery(biz, city.name || ''), languageCode: 'es', maxResultCount: 1 };
          if (city.country_code) body.regionCode = String(city.country_code).toUpperCase();
          const r = await fetch(SEARCH_TEXT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': googleKey, 'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location' },
            body: JSON.stringify(body),
          });
          if (!r.ok) return { biz, error: `Places API: HTTP ${r.status}` };
          const data = await r.json();
          const place = (data.places || [])[0] || null;
          const check = acceptPlaceCandidate(biz, place);
          if (!check.accepted) return { biz, ambiguous: check };
          return { biz, place, distanceMeters: check.distanceMeters ?? null };
        } catch (err) {
          return { biz, error: String(err?.message || err) };
        }
      }));
      for (const item of results) {
        if (item.error) { failed.push({ business_id: item.biz.id, name: item.biz.name, error: item.error }); continue; }
        if (item.ambiguous) {
          ambiguous.push({
            business_id: item.biz.id, name: item.biz.name, reason: item.ambiguous.reason,
            ...(item.ambiguous.distanceMeters != null ? { distanceMeters: item.ambiguous.distanceMeters } : {}),
            ...(item.ambiguous.candidate ? { candidate: item.ambiguous.candidate } : {}),
          });
          continue;
        }
        // 3. Escribir solo si sigue vacío: releer antes del PATCH.
        try {
          const current = await fetch(`${supabaseUrl}/rest/v1/businesses?select=social_links&id=eq.${encodeURIComponent(item.biz.id)}`, { headers });
          const currentRows = current.ok ? await current.json() : [];
          const currentLinks = currentRows?.[0]?.social_links || {};
          if ((currentLinks.google_place_id || '').trim()) {
            ambiguous.push({ business_id: item.biz.id, name: item.biz.name, reason: 'ya-tiene-place-id' });
            continue;
          }
          const merged = { ...currentLinks, google_place_id: item.place.id };
          const up = await fetch(`${supabaseUrl}/rest/v1/businesses?id=eq.${encodeURIComponent(item.biz.id)}`, {
            method: 'PATCH',
            headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'return=representation' },
            body: JSON.stringify({ social_links: merged }),
          });
          if (!up.ok) { failed.push({ business_id: item.biz.id, name: item.biz.name, error: `PostgREST PATCH: HTTP ${up.status}` }); continue; }
          const saved = await up.json().catch(() => []);
          const savedId = saved?.[0]?.social_links?.google_place_id || '';
          if (savedId !== item.place.id) {
            failed.push({ business_id: item.biz.id, name: item.biz.name, error: 'La relectura no muestra el place_id guardado' });
            continue;
          }
          updated.push({ business_id: item.biz.id, name: item.biz.name, place_id: item.place.id });
        } catch (err) {
          failed.push({ business_id: item.biz.id, name: item.biz.name, error: String(err?.message || err) });
        }
      }
    }

    const alreadyFilled = ambiguous.filter((a) => a.reason === 'ya-tiene-place-id').length;
    return res.status(200).json({
      ok: true, processed: targets.length, updated, ambiguous, failed, skippedFree,
      ...(scoped.ids ? { scoped: true, skipped } : {}),
      remaining: remainingBefore - updated.length - alreadyFilled,
    });
  } catch (err) {
    console.error('completar-place-ids error:', err);
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  // Acción del panel de admin: NO usa CRON_SECRET, usa el JWT del admin.
  const action = req.query?.action || req.body?.action;
  if (action === 'completar-place-ids') return handleCompletarPlaceIds(req, res);

  // Refresco: lo dispara el cron con CRON_SECRET o un admin con su JWT
  // (botón del panel). El cron sigue funcionando exactamente igual.
  const cronSecret = process.env.CRON_SECRET;
  const auth = req.headers['authorization'] || '';
  // Tanda A: el secreto del cron solo viaja por cabecera, nunca en el cuerpo.
  const isCron = Boolean(cronSecret) && auth === `Bearer ${cronSecret}`;
  if (!isCron) {
    const admin = await requireAdmin(req);
    if (!admin.ok) {
      return res.status(admin.status || 401).json({ error: admin.status === 403 ? 'Forbidden: se requiere administrador' : 'Unauthorized' });
    }
  }

  const scoped = parseBusinessIds(req.body);
  if (scoped.error) return res.status(400).json({ error: scoped.error });

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.VITE_SUPABASE_URL || SUPABASE_URL;
  if (!serviceRoleKey) return res.status(500).json({ error: 'Supabase env vars missing' });

  const dry = req.query?.dry === '1' || req.body?.dry === true;
  const limit = Math.max(1, parseInt(req.query?.limit ?? req.body?.limit ?? 1000, 10) || 1000);
  const offset = Math.max(0, parseInt(req.query?.offset ?? req.body?.offset ?? 0, 10) || 0);
  const googleKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!dry && !googleKey) return res.status(500).json({ error: 'GOOGLE_PLACES_API_KEY no configurado' });

  const headers = { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` };

  try {
    // 1. Negocios con place_id de Google. Global: todos los aprobados.
    // Acotado: solo los business_ids pedidos (máx. 20).
    const rows = await fetchBusinessRows({
      supabaseUrl, headers, scopedIds: scoped.ids,
      select: 'id,name,plan,status,social_links',
    });
    const approvedRows = scoped.ids ? rows.filter((b) => b.status === 'approved') : rows;
    // place_id recortado; los que no empiezan por «ChIJ» no son IDs de
    // Google (hay strings CID y blancos en la base) y se saltan sin gastar
    // llamadas, contándolos como fallidos en la tanda que les toque.
    // Solo planes de pago: los gratuitos con place_id
    // se saltan sin llamar a Google y NO cuentan en withPlaceId,
    // remaining ni processed, para que el loop del botón del admin
    // termine igual. skippedFree = negocios aprobados con place_id
    // saltados por ser gratuitos (plan 'free', null u otro).
    const withPlaceIdAll = approvedRows
      .map(b => ({ id: b.id, name: b.name || '', plan: b.plan, placeId: (b.social_links?.google_place_id || '').trim() || null }))
      .filter(t => t.placeId);
    const skippedFree = withPlaceIdAll.filter(t => !isPaidPlan(t.plan)).length;
    const withPlaceId = withPlaceIdAll.filter(t => isPaidPlan(t.plan));
    // Acotado: entran todos los elegibles pedidos (offset/limit no
    // recortan: ya son máx. 20). Global: tandas por offset+limit.
    const targets = scoped.ids ? withPlaceId : withPlaceId.slice(offset, offset + limit);
    const remaining = scoped.ids ? 0 : Math.max(0, withPlaceId.length - offset - targets.length);
    // En acotado, `skipped` nombra a los pedidos que no se refrescan:
    // no encontrado, no aprobado, sin place_id o plan gratuito.
    const skipped = scoped.ids ? [
      ...missingScoped(scoped.ids, rows),
      ...rows.flatMap((b) => {
        const placeId = (b.social_links?.google_place_id || '').trim();
        if (b.status !== 'approved') return [{ business_id: b.id, name: b.name || b.id, reason: 'no-aprobado' }];
        if (!placeId) return [{ business_id: b.id, name: b.name || b.id, reason: 'sin-place-id' }];
        if (!isPaidPlan(b.plan)) return [{ business_id: b.id, name: b.name || b.id, reason: 'plan-gratuito' }];
        return [];
      }),
    ] : null;

    if (dry) {
      return res.status(200).json({ ok: true, dry: true, checked: rows.length, withPlaceId: withPlaceId.length, skippedFree, offset: scoped.ids ? 0 : offset, remaining, ...(scoped.ids ? { scoped: true, skipped } : {}), wouldRefresh: targets.map(t => t.id) });
    }

    // 2. Borrar filas vencidas (el caché nunca guarda datos de más de
    // 30 días). SOLO en global: el refresco acotado no toca el caché de
    // los demás negocios; su upsert sobrescribe a los pedidos.
    let deletedExpired = 0;
    const nowIso = new Date().toISOString();
    if (!scoped.ids) {
      const del = await fetch(`${supabaseUrl}/rest/v1/google_ratings_cache?expires_at=lt.${encodeURIComponent(nowIso)}`, { method: 'DELETE', headers });
      if (del.ok) {
        const deleted = await del.json().catch(() => []);
        deletedExpired = Array.isArray(deleted) ? deleted.length : 0;
      }
    }

    // 3. Pedir rating + conteo a Places API (New), 10 llamadas a la vez.
    // `updated` lleva solo las columnas del caché (el upsert rechaza
    // columnas desconocidas); `updatedItems` es el mismo reporte con nombre.
    const updated = [];
    const updatedItems = [];
    const sinCalificacion = [];
    const failed = [];
    for (let i = 0; i < targets.length; i += CONCURRENCY) {
      const chunk = targets.slice(i, i + CONCURRENCY);
      const results = await Promise.all(chunk.map(async (t) => {
        if (!t.placeId.startsWith('ChIJ')) return { t, invalid: true };
        try {
          const r = await fetch(`${PLACES_URL}/${encodeURIComponent(t.placeId)}`, {
            headers: { 'X-Goog-Api-Key': googleKey, 'X-Goog-FieldMask': 'rating,userRatingCount' },
          });
          if (!r.ok) return { t, error: `Places API: HTTP ${r.status}` };
          const place = await r.json();
          if (typeof place.rating !== 'number') return { t, noRating: true };
          return { t, rating: place.rating, count: Number(place.userRatingCount) || 0 };
        } catch (err) {
          return { t, error: String(err?.message || err) };
        }
      }));
      for (const res of results) {
        if (res.invalid) { failed.push({ business_id: res.t.id, name: res.t.name, place_id: res.t.placeId, error: 'Place ID inválido (no es un ID de Google)' }); continue; }
        if (res.error) failed.push({ business_id: res.t.id, name: res.t.name, place_id: res.t.placeId, error: res.error });
        else if (res.noRating) sinCalificacion.push({ business_id: res.t.id, name: res.t.name, place_id: res.t.placeId });
        else {
          updated.push({ business_id: res.t.id, place_id: res.t.placeId, rating: res.rating, review_count: res.count, fetched_at: nowIso, expires_at: shiftDays(nowIso, CACHE_TTL_DAYS) });
          updatedItems.push({ business_id: res.t.id, name: res.t.name, place_id: res.t.placeId, rating: res.rating, review_count: res.count });
        }
      }
    }

    // 4. Guardar en el caché (upsert por business_id).
    if (updated.length > 0) {
      const up = await fetch(`${supabaseUrl}/rest/v1/google_ratings_cache?on_conflict=business_id`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify(updated),
      });
      if (!up.ok) throw new Error(`PostgREST upsert google_ratings_cache: HTTP ${up.status}`);
    }

    return res.status(200).json({ ok: true, dry: false, checked: rows.length, withPlaceId: withPlaceId.length, skippedFree, offset: scoped.ids ? 0 : offset, remaining, processed: targets.length, updated: updated.length, updatedItems, sinCalificacion: sinCalificacion.length, sinCalificacionItems: sinCalificacion, failed, deletedExpired, ...(scoped.ids ? { scoped: true, skipped } : {}) });
  } catch (err) {
    console.error('actualizar-calificaciones-google error:', err);
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
}
