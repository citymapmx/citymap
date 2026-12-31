/* global process */
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { buildReminderPlan, countReminderPairs, todayInMexicoCity } from '../src/lib/recordatoriosEventos.js';
import { buildChangeAlert, diffEventChanges, eventSnapshot } from '../src/lib/eventChangeAlerts.js';
import { buildChatMessage, chatRecipients, CHAT_MESSAGE_DEDUP_MINUTES } from '../src/lib/chatNotifications.js';
import { buildBookingMessage, bookingRecipients, isDuplicateBookingNotification, BOOKING_NOTIFICATION_TYPE, BOOKING_NOTIFICATION_FRESH_MINUTES, BOOKING_NOTIFICATION_DEDUP_MINUTES } from '../src/lib/bookingNotifications.js';
import { buildOrderMessage, countRecentOrderNotifications, isDuplicateOrderNotification, normalizeOrderPhoneDigits, orderRecipients, ORDER_NOTIFICATION_DEDUP_MINUTES, ORDER_NOTIFICATION_FRESH_MINUTES, ORDER_NOTIFICATION_HOURLY_CAP, ORDER_NOTIFICATION_TYPE } from '../src/lib/orderNotifications.js';
import { parseOrderMetaNote } from '../src/lib/menuOrders.js';
import { PUSH_ALERT_CHANNEL_ID, PUSH_ALERT_SOUND_NAME } from '../src/lib/pushAlertChannel.js';
import { getApnsConfig, sendApnsTokens } from '../src/lib/apns.js';

// 1. Iniciar Firebase Admin si no está iniciado
if (!getApps().length) {
  try {
    const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!serviceAccountJson) throw new Error("FIREBASE_SERVICE_ACCOUNT env var missing");
    initializeApp({ credential: cert(JSON.parse(serviceAccountJson)) });
  } catch (err) {
    console.error("Firebase init error:", err);
  }
}

// Recordatorios de eventos guardados (PR #214; antes vivían en
// api/recordatorios-eventos.js, borrado). Sin función nueva: Vercel Hobby
// permite máx. 12 Serverless Functions y el endpoint aparte era la 13ª, por
// eso falló el despliegue de producción del #213. El modo recordatorios vive
// aquí: el cron de Vercel (vercel.json) llama con GET + Authorization:
// Bearer <CRON_SECRET>; el disparo manual usa JWT de admin +
// bandera explícita (body {recordatorios: true} o query ?recordatorios=1).
// Tanda A 20 dic 2026: ADMIN_SECRET ya no autoriza nada (su valor viejo
// circuló en el bundle como VITE_ADMIN_SECRET). Los avisos internos
// (recordatorios/chat/reserva) llaman deliverPush() directo, sin
// secreto en el cuerpo ni llamada HTTP a sí mismo.
// El escaneo reutiliza la lógica pura de src/lib/recordatoriosEventos.js y
// manda cada aviso por este mismo endpoint (que guarda la copia en la
// bandeja y envía el push por FCM).
const SUPABASE_URL_FALLBACK = 'https://dpkjxhjkzdlkvyotoeai.supabase.co';


// Alertas de cambio en eventos favoritos (31 dic 2026): la tarjeta de
// invitación promete «alertas si cambia la fecha, el lugar o el
// precio» y esto es lo que lo cumple. En el mismo escaneo diario se
// compara cada evento futuro con favoritos contra su foto en
// event_alert_snapshots (SQL en supabase/migrations). Sin foto previa
// solo se guarda la foto, sin avisar. Con cambio: un aviso por
// usuario (anti-duplicado por enlace+cuerpo en notifications) y la
// foto se actualiza solo si todos los avisos salieron; si alguno
// falla, la foto vieja queda y mañana se reintenta sin duplicar a
// los que ya recibieron. Si la tabla aún no existe, se reporta en
// changes.error y los recordatorios siguen funcionando.
async function runChangeAlerts({ supabaseUrl, headers, dry, today }) {
  const result = { scanned: 0, snapshotsSaved: 0, changed: [], sent: [], failed: [], skipped: 0, error: null };
  try {
    const favorites = [];
    for (let offset = 0; ; offset += 1000) {
      const r = await fetch(`${supabaseUrl}/rest/v1/event_favorites?select=user_id,event_id&limit=1000&offset=${offset}`, { headers });
      if (!r.ok) throw new Error(`PostgREST event_favorites: HTTP ${r.status}`);
      const batch = await r.json();
      favorites.push(...batch);
      if (batch.length < 1000) break;
    }
    const eventIds = [...new Set(favorites.map((f) => f.event_id).filter(Boolean))];
    if (eventIds.length === 0) return result;
    const idsParam = encodeURIComponent(eventIds.map((id) => JSON.stringify(id)).join(','));

    const evRes = await fetch(`${supabaseUrl}/rest/v1/events?select=id,title,slug,city_slug,date,end_date,time,status,venue_name,venue_address,price_type,price,img_url,img&id=in.(${idsParam})&status=eq.approved&limit=1000`, { headers });
    if (!evRes.ok) throw new Error(`PostgREST events: HTTP ${evRes.status}`);
    const events = ((await evRes.json()) || []).filter((ev) => String(ev.end_date || ev.date || '') >= today);

    const snapRes = await fetch(`${supabaseUrl}/rest/v1/event_alert_snapshots?select=*&event_id=in.(${idsParam})&limit=1000`, { headers });
    if (!snapRes.ok) throw new Error(`PostgREST event_alert_snapshots: HTTP ${snapRes.status} (¿falta correr el SQL de la migración?)`);
    const snapshots = new Map(((await snapRes.json()) || []).map((row) => [row.event_id, row]));

    const saveSnapshot = async (event) => {
      const r = await fetch(`${supabaseUrl}/rest/v1/event_alert_snapshots?on_conflict=event_id`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ ...eventSnapshot(event), updated_at: new Date().toISOString() }),
      });
      if (!r.ok) throw new Error(`PostgREST event_alert_snapshots upsert: HTTP ${r.status}`);
      result.snapshotsSaved += 1;
    };

    for (const event of events) {
      result.scanned += 1;
      const snapshot = snapshots.get(event.id);
      if (!snapshot) {
        if (!dry) await saveSnapshot(event);
        continue;
      }
      const changed = diffEventChanges(snapshot, event);
      if (changed.length === 0) continue;
      const alert = buildChangeAlert(event, changed);
      if (!alert) continue;
      const userIds = [...new Set(favorites.filter((f) => f.event_id === event.id).map((f) => f.user_id).filter(Boolean))];
      result.changed.push({ eventId: event.id, changed, users: userIds.length, title: alert.title, body: alert.body });
      if (dry) continue;

      const absoluteLink = `https://citymap.mx${alert.deepLink}`;
      const dupRes = await fetch(
        `${supabaseUrl}/rest/v1/notifications?select=user_id&type=eq.event_change&deep_link=eq.${encodeURIComponent(absoluteLink)}&body=eq.${encodeURIComponent(alert.body)}&limit=1000`,
        { headers },
      );
      const already = new Set();
      if (dupRes.ok) for (const n of (await dupRes.json()) || []) if (n?.user_id) already.add(n.user_id);

      let allSent = true;
      for (const userId of userIds) {
        if (already.has(userId)) { result.skipped += 1; continue; }
        try {
          const { status, data } = await deliverPush({ title: alert.title, body: alert.body, type: 'event_change', user_id: userId, deepLink: alert.deepLink, ...(alert.imageUrl ? { imageUrl: alert.imageUrl } : {}) });
          if (status < 200 || status >= 300) throw new Error(data?.error || `HTTP ${status}`);
          result.sent.push({ eventId: event.id, userId, successCount: data.successCount ?? null });
        } catch (err) {
          allSent = false;
          result.failed.push({ eventId: event.id, userId, error: String(err?.message || err) });
        }
      }
      if (allSent) await saveSnapshot(event);
    }
    return result;
  } catch (err) {
    result.error = String(err?.message || err);
    console.error('alertas de cambio error:', err);
    return result;
  }
}

// Escaneo de recordatorios: eventos de hoy (status approved), usuarios que
// los guardaron en event_favorites, aviso por este mismo endpoint.
// ?dry=1 (o body.dry): calcula el plan sin mandar nada.
async function runReminders(req, res) {
  const query = req.query || {};
  const reqBody = req.body || {};
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.VITE_SUPABASE_URL || SUPABASE_URL_FALLBACK;
  if (!serviceRoleKey) return res.status(500).json({ error: 'Supabase env vars missing' });
  const headers = { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` };

  const dry = query.dry === '1' || reqBody.dry === true;
  const today = todayInMexicoCity();
  const changes = await runChangeAlerts({ supabaseUrl, headers, dry, today });

  try {
    // 1. Eventos de hoy aprobados.
    const events = [];
    for (let offset = 0; ; offset += 1000) {
      const r = await fetch(`${supabaseUrl}/rest/v1/events?select=id,title,slug,city_slug,date,time,status,venue_name,img_url,img&status=eq.approved&date=eq.${today}&order=time.asc&limit=1000&offset=${offset}`, { headers });
      if (!r.ok) throw new Error(`PostgREST events: HTTP ${r.status}`);
      const batch = await r.json();
      events.push(...batch);
      if (batch.length < 1000) break;
    }
    if (events.length === 0) {
      return res.status(200).json({ ok: true, dry, today, events: 0, reminders: 0, sent: [], failed: [], skipped: 0, changes });
    }

    // 2. Quién guardó esos eventos.
    const eventIds = [...new Set(events.map((e) => e.id))];
    const favorites = [];
    const idsParam = encodeURIComponent(eventIds.map((id) => JSON.stringify(id)).join(','));
    for (let offset = 0; ; offset += 1000) {
      const r = await fetch(`${supabaseUrl}/rest/v1/event_favorites?select=user_id,event_id&event_id=in.(${idsParam})&limit=1000&offset=${offset}`, { headers });
      if (!r.ok) throw new Error(`PostgREST event_favorites: HTTP ${r.status}`);
      const batch = await r.json();
      favorites.push(...batch);
      if (batch.length < 1000) break;
    }

    // 3. Avisos de hoy ya enviados (anti-duplicados).
    const userIds = [...new Set(favorites.map((f) => f.user_id).filter(Boolean))];
    let existingNotifs = [];
    if (userIds.length > 0) {
      const usersParam = encodeURIComponent(userIds.map((id) => JSON.stringify(id)).join(','));
      const r = await fetch(`${supabaseUrl}/rest/v1/notifications?select=user_id,deep_link,type,read,created_at&type=eq.reminder&user_id=in.(${usersParam})&created_at=gte.${today}T00:00:00Z&limit=1000`, { headers });
      if (!r.ok) throw new Error(`PostgREST notifications: HTTP ${r.status}`);
      existingNotifs = await r.json();
    }

    const pairs = countReminderPairs(events, favorites, today);
    const plan = buildReminderPlan({ events, favorites, existingNotifs, todayISO: today });
    const skipped = pairs - plan.length;
    if (dry) {
      return res.status(200).json({ ok: true, dry: true, today, events: events.length, reminders: plan.length, plan, sent: [], failed: [], skipped, changes });
    }

    // 4. Mandar cada aviso con deliverPush directo (guarda la copia en la
    // bandeja y envía el push). Un fallo no frena los demás.
    const sent = [];
    const failed = [];
    for (const item of plan) {
      try {
        const { status, data } = await deliverPush({ title: item.title, body: item.body, type: 'reminder', user_id: item.userId, deepLink: item.deepLink, ...(item.imageUrl ? { imageUrl: item.imageUrl } : {}) });
        if (status < 200 || status >= 300) throw new Error(data?.error || `HTTP ${status}`);
        sent.push({ eventId: item.eventId, userId: item.userId, successCount: data.successCount ?? null });
      } catch (err) {
        failed.push({ eventId: item.eventId, userId: item.userId, error: String(err?.message || err) });
      }
    }
    return res.status(200).json({ ok: true, dry: false, today, events: events.length, reminders: plan.length, sent, failed, skipped, changes });
  } catch (err) {
    console.error('recordatorios error:', err);
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
}

// Aviso de mensaje nuevo en el chat de un evento privado (PR #227). El
// cliente lo dispara tras enviar su mensaje, con su propio JWT; el servidor
// verifica ese JWT y la pertenencia al evento antes de avisar a los demás
// participantes (anfitrión + invitados que confirmaron con cuenta + quienes
// ya escribieron en ese chat, menos el remitente; PR #230: antes faltaban
// los invitados confirmados que nunca escribieron). El cuerpo del aviso
// sale del mensaje guardado en la base, nunca del cliente: un usuario solo
// puede avisar del mensaje que él mismo escribió, a los participantes del
// evento en el que lo escribió. Los invitados sin cuenta no disparan avisos
// (sin JWT no hay identidad verificable). Sin función nueva: vive en este
// mismo endpoint.
async function runChatMessage(req, res, senderId) {
  const reqBody = req.body || {};
  const { eventId, messageId } = reqBody;
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }
  if (!senderId) return res.status(401).json({ error: 'Unauthorized' });
  const isUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || ''));
  if (!isUuid(eventId) || !isUuid(messageId)) {
    return res.status(400).json({ error: 'Faltan campos: eventId y messageId son requeridos' });
  }
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.VITE_SUPABASE_URL || SUPABASE_URL_FALLBACK;
  if (!serviceRoleKey) return res.status(500).json({ error: 'Supabase env vars missing' });
  const headers = { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` };

  try {
    // 1. Evento (título, enlace e imagen del aviso; anfitrión).
    const evRes = await fetch(`${supabaseUrl}/rest/v1/events?select=id,title,slug,city_slug,user_id,img_url,img&id=eq.${eventId}`, { headers });
    if (!evRes.ok) throw new Error(`PostgREST events: HTTP ${evRes.status}`);
    const event = (await evRes.json())?.[0];
    if (!event) return res.status(404).json({ error: 'Evento no encontrado' });

    // 2. Mensaje exacto del remitente: el cuerpo real sale de la base.
    // Si no existe o no es suyo, no hay aviso (y no hay pertenencia).
    const msgRes = await fetch(`${supabaseUrl}/rest/v1/event_messages?select=id,guest_name,user_id,body,created_at&id=eq.${messageId}&event_id=eq.${eventId}&user_id=eq.${senderId}`, { headers });
    if (!msgRes.ok) throw new Error(`PostgREST event_messages: HTTP ${msgRes.status}`);
    const message = (await msgRes.json())?.[0];
    if (!message) return res.status(403).json({ error: 'Mensaje no encontrado o no es tuyo' });

    // 3. Destinatarios: anfitrión + invitados que confirmaron con cuenta
    // (RSVP) + autores del chat, menos el remitente. La lectura de RSVP
    // tolera que la columna user_id aún no exista (migración pendiente):
    // en ese caso solo avisa a anfitrión y autores, como antes.
    const chatRes = await fetch(`${supabaseUrl}/rest/v1/event_messages?select=user_id&event_id=eq.${eventId}&limit=1000`, { headers });
    if (!chatRes.ok) throw new Error(`PostgREST event_messages: HTTP ${chatRes.status}`);
    const chatRows = await chatRes.json();
    let rsvpUserIds = [];
    try {
      const rsvpRes = await fetch(`${supabaseUrl}/rest/v1/event_rsvps?select=user_id&event_id=eq.${eventId}&limit=1000`, { headers });
      if (rsvpRes.ok) rsvpUserIds = ((await rsvpRes.json()) || []).map((r) => r.user_id);
      else console.warn('aviso chat: no se pudieron leer los RSVP', rsvpRes.status);
    } catch (err) {
      console.warn('aviso chat: no se pudieron leer los RSVP', String(err?.message || err));
    }
    const recipientIds = chatRecipients({
      hostId: event.user_id,
      messageUserIds: (chatRows || []).map((r) => r.user_id),
      rsvpUserIds,
      senderId,
    });
    const built = buildChatMessage({
      authorName: message.guest_name,
      eventTitle: event.title,
      messageBody: message.body,
      event,
    });
    if (!built) return res.status(400).json({ error: 'No se pudo armar el aviso' });
    if (recipientIds.length === 0) {
      return res.status(200).json({ ok: true, sent: [], failed: [], skipped: 0 });
    }

    // 4. Anti-duplicados: el mismo aviso en los últimos 5 minutos no se
    // vuelve a mandar a ese participante (reenvío o doble toque).
    // La bandeja guarda el enlace absoluto, así que se compara con ese.
    const since = new Date(Date.now() - CHAT_MESSAGE_DEDUP_MINUTES * 60000).toISOString();
    const absoluteLink = `https://citymap.mx${built.deepLink}`;
    const dupRes = await fetch(
      `${supabaseUrl}/rest/v1/notifications?select=user_id&type=eq.chat&deep_link=eq.${encodeURIComponent(absoluteLink)}&body=eq.${encodeURIComponent(built.body)}&created_at=gte.${since}&limit=1000`,
      { headers },
    );
    const already = new Set();
    if (dupRes.ok) {
      for (const n of (await dupRes.json()) || []) if (n?.user_id) already.add(n.user_id);
    }

    // 5. Mandar cada aviso por este mismo endpoint (que guarda la copia en
    // la bandeja y envía el push). Un fallo no frena los demás.
    const sent = [];
    const failed = [];
    let skipped = 0;
    for (const userId of recipientIds) {
      if (already.has(userId)) { skipped++; continue; }
      try {
        const { status, data } = await deliverPush({ title: built.title, body: built.body, type: 'chat', user_id: userId, deepLink: built.deepLink, ...(built.imageUrl ? { imageUrl: built.imageUrl } : {}) });
        if (status < 200 || status >= 300) throw new Error(data?.error || `HTTP ${status}`);
        sent.push({ eventId, userId, successCount: data.successCount ?? null });
      } catch (err) {
        failed.push({ eventId, userId, error: String(err?.message || err) });
      }
    }
    return res.status(200).json({ ok: true, sent, failed, skipped });
  } catch (err) {
    console.error('aviso chat error:', err);
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
}

// Quiénes son admins para la copia del aviso de reserva: la unión de
// (1) perfiles con role 'admin', (2) correos de ADMIN_EMAILS y (3)
// usuarios con app_metadata.isAdmin. Ninguna fuente sola alcanza:
// Jonathan tiene role 'user' en profiles y su admin viene de (2) o (3).
// Falla abierta por fuente: si una lectura falla, se usan las demás.
async function resolveAdminUserIds({ serviceRoleKey, supabaseUrl }) {
  const headers = { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` };
  const ids = new Set();
  try {
    const r = await fetch(`${supabaseUrl}/rest/v1/profiles?select=id&role=eq.admin&limit=1000`, { headers });
    if (r.ok) {
      for (const row of (await r.json()) || []) if (row?.id) ids.add(row.id);
    } else {
      console.warn('aviso reserva: no se pudieron leer los perfiles admin', r.status);
    }
  } catch (err) {
    console.warn('aviso reserva: no se pudieron leer los perfiles admin', String(err?.message || err));
  }
  try {
    const wantedEmails = new Set(
      (process.env.ADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean),
    );
    let page = 1;
    for (;;) {
      const r = await fetch(`${supabaseUrl}/auth/v1/admin/users?page=${page}&per_page=100`, { headers });
      if (!r.ok) {
        console.warn('aviso reserva: no se pudieron listar los usuarios de Auth', r.status);
        break;
      }
      const data = await r.json();
      for (const u of data?.users || []) {
        if (!u?.id) continue;
        const email = String(u?.email || '').toLowerCase();
        if ((email && wantedEmails.has(email)) || u?.app_metadata?.isAdmin === true) ids.add(u.id);
      }
      if (!data?.next_page || page >= 20) break;
      page = data.next_page;
    }
  } catch (err) {
    console.warn('aviso reserva: no se pudieron listar los usuarios de Auth', String(err?.message || err));
  }
  return [...ids];
}

// Aviso de reserva nueva (PR #301). El cliente lo dispara tras confirmar
// con secure_reserve, con su JWT si tiene sesión (o sin él si fue
// invitado). El servidor verifica la reserva en la base — nunca confía en
// el cuerpo que manda el cliente — y avisa al dueño y a los admins por
// este mismo endpoint (que guarda la copia en la bandeja y envía el push
// por FCM). Sin función nueva: vive en este mismo endpoint, como el modo
// de aviso de chat.
async function runBookingNotification(req, res, callerId) {
  const reqBody = req.body || {};
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }
  const { reservationId, bizId, date, time, clientPhone } = reqBody;
  const isUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || ''));
  const phoneDigits = String(clientPhone || '').replace(/\D/g, '');
  if (reservationId && !isUuid(reservationId)) {
    return res.status(400).json({ error: 'reservationId inválido' });
  }
  if (!reservationId && (!isUuid(bizId) || !/^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) || !/^\d{1,2}:\d{2}/.test(String(time || '')))) {
    return res.status(400).json({ error: 'Faltan campos: bizId, date y time son requeridos' });
  }
  if (!phoneDigits) {
    return res.status(400).json({ error: 'Falta el teléfono de la reserva' });
  }
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.VITE_SUPABASE_URL || SUPABASE_URL_FALLBACK;
  if (!serviceRoleKey) return res.status(500).json({ error: 'Supabase env vars missing' });
  const headers = { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` };

  try {
    // 1. La reserva exacta, de la base. Por id si el cliente lo trae (el
    // RPC lo devuelve a veces); si no, por negocio+fecha+hora y se filtra
    // por teléfono en código (el teléfono guardado puede llevar formato).
    let reservation = null;
    if (reservationId) {
      const r = await fetch(`${supabaseUrl}/rest/v1/reservations?select=id,biz_id,date,time,client_name,client_phone,service,status,user_id,created_at&id=eq.${reservationId}`, { headers });
      if (!r.ok) throw new Error(`PostgREST reservations: HTTP ${r.status}`);
      reservation = (await r.json())?.[0] || null;
    } else {
      const r = await fetch(`${supabaseUrl}/rest/v1/reservations?select=id,biz_id,date,time,client_name,client_phone,service,status,user_id,created_at&biz_id=eq.${bizId}&date=eq.${date}&time=eq.${time}&order=created_at.desc&limit=10`, { headers });
      if (!r.ok) throw new Error(`PostgREST reservations: HTTP ${r.status}`);
      reservation = ((await r.json()) || []).find((row) => String(row?.client_phone || '').replace(/\D/g, '') === phoneDigits) || null;
    }
    if (!reservation) return res.status(404).json({ error: 'Reserva no encontrada' });

    // 2. Solo reservas vigentes y recientes: canceladas o viejas no avisan
    // (así una reserva vieja no se puede reutilizar para avisar de más).
    if (reservation.status === 'cancelled' || reservation.status === 'deleted') {
      return res.status(400).json({ error: 'La reserva ya no está vigente' });
    }
    const createdAt = new Date(reservation.created_at).getTime();
    if (!Number.isFinite(createdAt) || Date.now() - createdAt > BOOKING_NOTIFICATION_FRESH_MINUTES * 60000) {
      return res.status(400).json({ error: 'La reserva ya no es reciente' });
    }

    // 3. Identidad: si la reserva tiene usuario, quien dispara debe ser
    // ese usuario (JWT verificado arriba); si fue invitado, el teléfono
    // que manda debe coincidir con el guardado.
    if (reservation.user_id) {
      if (!callerId || callerId !== reservation.user_id) {
        return res.status(403).json({ error: 'No eres quien hizo esta reserva' });
      }
    } else if (String(reservation.client_phone || '').replace(/\D/g, '') !== phoneDigits) {
      return res.status(403).json({ error: 'El teléfono no coincide con la reserva' });
    }

    // 4. El negocio (dueño) y el mensaje, armados desde la base.
    const bizRes = await fetch(`${supabaseUrl}/rest/v1/businesses?select=id,name,slug,owner_id,user_id,logo_url,banner_url,photos&id=eq.${reservation.biz_id}`, { headers });
    if (!bizRes.ok) throw new Error(`PostgREST businesses: HTTP ${bizRes.status}`);
    const business = (await bizRes.json())?.[0];
    if (!business) return res.status(404).json({ error: 'Negocio no encontrado' });
    const built = buildBookingMessage({ reservation, business });
    if (!built) return res.status(400).json({ error: 'No se pudo armar el aviso' });

    // 5. Destinatarios: dueño + admins, sin quien reservó. Si la
    // resolución de admins falla, el aviso al dueño sale igual (falla
    // abierta: el dueño es lo principal).
    const ownerId = business.owner_id || business.user_id || null;
    let adminIds = [];
    try {
      adminIds = await resolveAdminUserIds({ serviceRoleKey, supabaseUrl });
    } catch (err) {
      console.warn('aviso reserva: no se pudieron resolver los admins', String(err?.message || err));
    }
    const recipientIds = bookingRecipients({ ownerId, adminIds, callerId });
    if (recipientIds.length === 0) {
      return res.status(200).json({ ok: true, sent: [], failed: [], skipped: 0 });
    }

    // 6. Anti-duplicados: el mismo aviso en los últimos 30 minutos no se
    // vuelve a mandar a ese destinatario (reenvío o doble toque).
    const since = new Date(Date.now() - BOOKING_NOTIFICATION_DEDUP_MINUTES * 60000).toISOString();
    const absoluteLink = `https://citymap.mx${built.deepLink}`;
    const dupRes = await fetch(
      `${supabaseUrl}/rest/v1/notifications?select=user_id&type=eq.${BOOKING_NOTIFICATION_TYPE}&deep_link=eq.${encodeURIComponent(absoluteLink)}&body=eq.${encodeURIComponent(built.body)}&created_at=gte.${since}&limit=1000`,
      { headers },
    );
    const dupRows = dupRes.ok ? (await dupRes.json()) || [] : [];

    // 7. Mandar cada aviso con deliverPush directo (guarda la copia
    // en la bandeja y envía el push). Un fallo no frena los demás.
    const sent = [];
    const failed = [];
    let skipped = 0;
    for (const userId of recipientIds) {
      if (isDuplicateBookingNotification(dupRows, userId, absoluteLink, built.body, since)) { skipped++; continue; }
      try {
        const { status, data } = await deliverPush({ title: built.title, body: built.body, type: BOOKING_NOTIFICATION_TYPE, user_id: userId, deepLink: built.deepLink, ...(built.imageUrl ? { imageUrl: built.imageUrl } : {}) });
        if (status < 200 || status >= 300) throw new Error(data?.error || `HTTP ${status}`);
        sent.push({ reservationId: reservation.id, userId, successCount: data.successCount ?? null });
      } catch (err) {
        failed.push({ reservationId: reservation.id, userId, error: String(err?.message || err) });
      }
    }
    return res.status(200).json({ ok: true, sent, failed, skipped });
  } catch (err) {
    console.error('aviso reserva error:', err);
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
}

// Aviso de pedido nuevo al dueño (20 dic 2026, Jonathan). El cliente
// lo dispara tras guardar el pedido en menu_orders, con su JWT si
// tiene sesión (o sin él si fue invitado). El servidor verifica el
// pedido en la base — nunca confía en el cuerpo que manda el
// cliente — y avisa al dueño reclamado (o a los admins si el negocio
// no tiene dueño) por este mismo endpoint, con imagen del negocio y
// enlace a /mipanel. Sin función nueva: vive aquí, como reserva/chat.
async function runOrderNotification(req, res, callerId) {
  const reqBody = req.body || {};
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }
  const { bizId, clientToken, clientPhone } = reqBody;
  const isUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || ''));
  const phoneDigits = normalizeOrderPhoneDigits(clientPhone);
  if (!isUuid(bizId)) {
    return res.status(400).json({ error: 'Falta el negocio del pedido' });
  }
  if (clientToken && !isUuid(clientToken)) {
    return res.status(400).json({ error: 'clientToken inválido' });
  }
  if (!phoneDigits) {
    return res.status(400).json({ error: 'Falta el teléfono del pedido' });
  }
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.VITE_SUPABASE_URL || SUPABASE_URL_FALLBACK;
  if (!serviceRoleKey) return res.status(500).json({ error: 'Supabase env vars missing' });
  const headers = { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` };

  try {
    // 1. El pedido exacto, de la base: los recientes del negocio y se
    // filtra en código por token de cliente (marcador de notes) y
    // teléfono. Sin token (navegador viejo sin randomUUID) basta el
    // teléfono del pedido más reciente.
    const r = await fetch(
      `${supabaseUrl}/rest/v1/menu_orders?select=id,biz_id,customer_phone,total,order_type,notes,status,folio,created_at&biz_id=eq.${bizId}&order=created_at.desc&limit=20`,
      { headers },
    );
    if (!r.ok) throw new Error(`PostgREST menu_orders: HTTP ${r.status}`);
    const rows = (await r.json()) || [];
    const order = rows.find((row) => {
      if (normalizeOrderPhoneDigits(row?.customer_phone) !== phoneDigits) return false;
      if (!clientToken) return true;
      return parseOrderMetaNote(row?.notes).meta.token === clientToken;
    }) || null;
    if (!order) return res.status(404).json({ error: 'Pedido no encontrado' });

    // 2. Solo pedidos nuevos y recientes: entregado/cancelado o viejo
    // no avisa (así un pedido viejo no se reutiliza para avisar de
    // más). Los estados viejos en preparación/listo cuentan como
    // nuevo, igual que en el panel.
    if (!['new', 'confirmed', 'preparing', 'ready'].includes(order.status)) {
      return res.status(400).json({ error: 'El pedido ya no está nuevo' });
    }
    const createdAt = new Date(order.created_at).getTime();
    if (!Number.isFinite(createdAt) || Date.now() - createdAt > ORDER_NOTIFICATION_FRESH_MINUTES * 60000) {
      return res.status(400).json({ error: 'El pedido ya no es reciente' });
    }

    // 3. Identidad: si el pedido trae usuario en el marcador, quien
    // dispara debe ser ese usuario (JWT verificado arriba); si fue
    // invitado, el teléfono ya coincidió al buscar la fila. El dueño
    // que pide en su propio negocio SÍ recibe su aviso (a diferencia
    // de reservas): es su prueba y su pedido real.
    const { meta } = parseOrderMetaNote(order.notes);
    if (meta.cliente && callerId !== meta.cliente) {
      return res.status(403).json({ error: 'No eres quien hizo este pedido' });
    }

    // 4. El negocio (dueño) y el mensaje, armados desde la base.
    const bizRes = await fetch(`${supabaseUrl}/rest/v1/businesses?select=id,name,slug,owner_id,user_id,logo_url,banner_url,photos&id=eq.${order.biz_id}`, { headers });
    if (!bizRes.ok) throw new Error(`PostgREST businesses: HTTP ${bizRes.status}`);
    const business = (await bizRes.json())?.[0];
    if (!business) return res.status(404).json({ error: 'Negocio no encontrado' });
    const built = buildOrderMessage({ order, business });
    if (!built) return res.status(400).json({ error: 'No se pudo armar el aviso' });

    // 5. Destinatarios: dueño reclamado; sin dueño, admins. Si la
    // resolución de admins falla y hay dueño, el aviso sale igual.
    const ownerId = business.owner_id || business.user_id || null;
    let adminIds = [];
    if (!ownerId) {
      try {
        adminIds = await resolveAdminUserIds({ serviceRoleKey, supabaseUrl });
      } catch (err) {
        console.warn('aviso pedido: no se pudieron resolver los admins', String(err?.message || err));
      }
    }
    const recipientIds = orderRecipients({ ownerId, adminIds });
    if (recipientIds.length === 0) {
      return res.status(200).json({ ok: true, sent: [], failed: [], skipped: 0 });
    }

    // 6. Anti-duplicados y tope por hora, desde la bandeja: el mismo
    // aviso en 30 min no se repite a ese destinatario, y un negocio
    // no avisa más de ORDER_NOTIFICATION_HOURLY_CAP pedidos por hora.
    const since = new Date(Date.now() - ORDER_NOTIFICATION_DEDUP_MINUTES * 60000).toISOString();
    const sinceHour = new Date(Date.now() - 60 * 60000).toISOString();
    const absoluteLink = `https://citymap.mx${built.deepLink}`;
    const dupRes = await fetch(
      `${supabaseUrl}/rest/v1/notifications?select=user_id,title,body,type,deep_link,created_at&type=eq.${ORDER_NOTIFICATION_TYPE}&title=eq.${encodeURIComponent(built.title)}&created_at=gte.${sinceHour}&limit=1000`,
      { headers },
    );
    const recentRows = dupRes.ok ? (await dupRes.json()) || [] : [];
    const alreadyCounted = isDuplicateOrderNotification(recentRows, recipientIds[0], absoluteLink, built.body, since)
      || recentRows.some((n) => n?.body === built.body && n?.deep_link === absoluteLink);
    if (!alreadyCounted && countRecentOrderNotifications(recentRows, built.title, sinceHour) >= ORDER_NOTIFICATION_HOURLY_CAP) {
      return res.status(200).json({ ok: true, sent: [], failed: [], skipped: recipientIds.length, capped: true });
    }

    // 7. Mandar cada aviso con deliverPush directo (guarda la copia
    // en la bandeja y envía el push). Un fallo no frena los demás.
    const sent = [];
    const failed = [];
    let skipped = 0;
    for (const userId of recipientIds) {
      if (isDuplicateOrderNotification(recentRows, userId, absoluteLink, built.body, since)) { skipped++; continue; }
      try {
        const { status, data } = await deliverPush({ title: built.title, body: built.body, type: ORDER_NOTIFICATION_TYPE, user_id: userId, deepLink: built.deepLink, ...(built.imageUrl ? { imageUrl: built.imageUrl } : {}) });
        if (status < 200 || status >= 300) throw new Error(data?.error || `HTTP ${status}`);
        sent.push({ orderId: order.id, userId, successCount: data.successCount ?? null });
      } catch (err) {
        failed.push({ orderId: order.id, userId, error: String(err?.message || err) });
      }
    }
    return res.status(200).json({ ok: true, sent, failed, skipped });
  } catch (err) {
    console.error('aviso pedido error:', err);
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
}

// Envío real del push (bandeja + FCM/APNs). Lo llaman el handler tras
// verificar JWT de admin y los modos internos (recordatorios, chat,
// reserva) ya verificados en servidor: ningún secreto viaja en el
// cuerpo ni se hace llamada HTTP a sí mismo.
async function deliverPush(reqBody, authenticatedUserId = null) {
  try {
    const { title, body, deepLink, user_id: requestedUserId, test_self = false, imageUrl, type = 'system', target_city } = reqBody;

    if (test_self && !authenticatedUserId) return { status: 401, data: { error: 'La prueba requiere una sesión de administrador' } };
    const user_id = test_self ? authenticatedUserId : requestedUserId;

    if (!title || !body) {
      return { status: 400, data: { error: 'Faltan campos: title y body son requeridos' } };
    }

    if (!getApps().length) {
      return { status: 500, data: { error: 'Firebase Admin no está inicializado' } };
    }

    const supabaseUrl = process.env.VITE_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return { status: 500, data: { error: 'Supabase env vars missing' } };
    }

    const safeUrl = (value, base) => {
      if (!value) return undefined;
      try { const url = new URL(value, base); return url.protocol === 'https:' ? url.href : undefined; } catch { return undefined; }
    };
    const link = safeUrl(deepLink, "https://citymap.mx");
    if (deepLink && (!link || !['citymap.mx', 'www.citymap.mx', 'citymap.world', 'www.citymap.world'].includes(new URL(link).hostname))) return { status: 400, data: { error: 'El destino debe ser una URL HTTPS de CityMap' } };
    const image = safeUrl(imageUrl);
    if (imageUrl && !image) return { status: 400, data: { error: 'La imagen debe usar HTTPS' } };

    // 1. Fetch push tokens (con su user_id para la bandeja de notificaciones
    // y su platform para separar el envío: iOS va directo a APNs).
    let tokenRecords = [];
    let inboxUserIds = new Set();
    let queryUrl = `${supabaseUrl}/rest/v1/push_tokens?select=token,user_id,platform`;
    if (user_id) {
      // Fetch SOLO los tokens de ese usuario específico
      queryUrl += `&user_id=eq.${user_id}`;
    } else if (target_city) {
      // Filtro por ciudad si se solicita envío masivo segmentado
      queryUrl += `&city_slug=eq.${target_city}`;
    } // else: Fetch ALL tokens (Envío masivo global)

    for (let offset = 0; ; offset += 1000) {
      const r = await fetch(`${queryUrl}&order=token.asc&limit=1000&offset=${offset}`, { headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` } });
      if (!r.ok) throw new Error(`Supabase fetch tokens error: ${r.status}`);
      const data = await r.json();
      if (!Array.isArray(data)) throw new Error('Respuesta de dispositivos inválida');
      for (const t of data) {
        if (typeof t?.token === 'string' && t.token.length) tokenRecords.push({ token: t.token, platform: t.platform });
        if (typeof t?.user_id === 'string' && t.user_id) inboxUserIds.add(t.user_id);
      }
      if (data.length < 1000) break;
    }
    // Sin duplicados (mismo token en varias filas): se queda la primera.
    const seenTokens = new Set();
    const tokens = tokenRecords.filter((r) => { if (seenTokens.has(r.token)) return false; seenTokens.add(r.token); return true; });
    // Los tokens iOS son APNs crudos: FCM los rechaza y la limpieza los
    // borraba. Se separan por plataforma: los ios van directo a APNs y
    // NUNCA pasan por FCM; el resto (android, web, sin platform) sigue
    // por FCM como hasta hoy.
    const iosTokens = tokens.filter((r) => r.platform === 'ios').map((r) => r.token);
    const fcmTokens = tokens.filter((r) => r.platform !== 'ios').map((r) => r.token);

    // 2. Guardar copia en la bandeja de notificaciones (bypass RLS con service role).
    // Envío a un usuario: una fila para él. Envío masivo o por ciudad: una fila por
    // cada usuario con token en el destino, con el enlace para abrir el destino.
    const saveInbox = async (rows) => fetch(`${supabaseUrl}/rest/v1/notifications`, {
      method: 'POST',
      headers: {
        'apikey': serviceRoleKey,
        'Authorization': `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(rows)
    });
    if (user_id) {
      const inboxResult = await saveInbox([{ user_id, title, body, type, read: false, deep_link: link || null }]);
      if (!inboxResult.ok) throw new Error("No se pudo guardar la notificación en la bandeja");
    } else if (inboxUserIds.size > 0) {
      try {
        const inboxResult = await saveInbox([...inboxUserIds].map(uid => ({ user_id: uid, title, body, type, read: false, deep_link: link || null })));
        if (!inboxResult.ok) console.error("No se pudo guardar la bandeja de notificaciones:", inboxResult.status);
      } catch (err) {
        console.error("No se pudo guardar la bandeja de notificaciones:", err);
      }
    }

    if (tokens.length === 0) {
      return { status: 200, data: { message: 'No hay tokens registrados para enviar push', successCount: 0, failureCount: 0 } };
    }

    // 3. Enviar los tokens no-iOS en lotes de 500 (límite de FCM)
    const messages = [];
    for (let i = 0; i < fcmTokens.length; i += 500) {
      const chunk = fcmTokens.slice(i, i + 500);
      messages.push(
        getMessaging().sendEachForMulticast({
          tokens: chunk,
          notification: { title, body, ...(image ? { imageUrl: image } : {}) },
          data: link ? { deepLink: link } : {},
          webpush: { fcmOptions: { link: link || "https://citymap.mx" }, notification: { icon: "/icon-192.png", ...(image ? { image } : {}) } },
          // Sonido y canal propios de la app Android (canal citymap_alerts con
          // res/raw/citymap_alert.mp3). En la app vieja (sin el recurso)
          // Android cae al sonido por defecto. En el navegador el sonido
          // sigue siendo el del sistema: webpush no se toca.
          android: { notification: { channelId: PUSH_ALERT_CHANNEL_ID, sound: PUSH_ALERT_SOUND_NAME } }
        })
      );
    }

    const responses = await Promise.all(messages);
    const fcmSuccessCount = responses.reduce((acc, r) => acc + r.successCount, 0);
    const fcmFailureCount = responses.reduce((acc, r) => acc + r.failureCount, 0);

    // Limpiar tokens inválidos de FCM (solo los que se mandaron por FCM:
    // un token iOS nunca se manda por FCM, así que un rechazo de FCM
    // nunca puede borrar un token iOS).
    const invalidTokens = [];
    responses.forEach((r, batchIndex) => {
      r.responses.forEach((resp, idx) => {
        if (!resp.success && (
          resp.error?.code === 'messaging/invalid-registration-token' ||
          resp.error?.code === 'messaging/registration-token-not-registered'
        )) {
          invalidTokens.push(fcmTokens[batchIndex * 500 + idx]);
        }
      });
    });

    // 4. Tokens iOS: envío directo a APNs. Sin la llave .p8 configurada
    // en Vercel no se intenta nada: los tokens se conservan y el aviso
    // queda en el log (apnsSkipped), nunca se borran.
    let apnsSuccessCount = 0;
    let apnsFailureCount = 0;
    let apnsSkipped = 0;
    if (iosTokens.length > 0) {
      const apnsConfig = getApnsConfig();
      if (!apnsConfig) {
        console.warn(`APNs no configurado: se omiten ${iosTokens.length} tokens iOS (faltan APNS_KEY, APNS_KEY_ID o APNS_TEAM_ID en Vercel)`);
        apnsSkipped = iosTokens.length;
      } else {
        const apnsResult = await sendApnsTokens({ tokens: iosTokens, title, body, deepLink: link, imageUrl: image, config: apnsConfig });
        apnsSuccessCount = apnsResult.successCount;
        apnsFailureCount = apnsResult.failureCount;
        invalidTokens.push(...apnsResult.invalidTokens);
      }
    }

    const successCount = fcmSuccessCount + apnsSuccessCount;
    const failureCount = fcmFailureCount + apnsFailureCount;

    // Opcional: borrar invalidTokens de la base de datos (se podría hacer aquí con serviceRoleKey)
    if (invalidTokens.length > 0) {
      const deleteUrl = `${supabaseUrl}/rest/v1/push_tokens?token=in.(${encodeURIComponent(invalidTokens.map(token => JSON.stringify(token)).join(','))})`;
      await fetch(deleteUrl, {
        method: 'DELETE',
        headers: {
          'apikey': serviceRoleKey,
          'Authorization': `Bearer ${serviceRoleKey}`,
        }
      });
    }

    return { status: 200, data: {
      success: true,
      successCount,
      failureCount,
      apnsSuccessCount,
      apnsFailureCount,
      apnsSkipped,
      invalidTokensCleaned: invalidTokens.length,
      message: `Notificaciones enviadas: ${successCount} exitosas, ${failureCount} fallidas`
    } };
  } catch (err) {
    console.error('Send push error:', err);
    return { status: 500, data: { error: err.message } };
  }
}

export default async function handler(req, res) {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  // Handle preflight OPTIONS request
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const reqBody = req.body || {};
  const query = req.query || {};
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers['authorization'] || '';
  const jwtToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  // El cron de Vercel manda Authorization: Bearer <CRON_SECRET>, solo
  // por header: ningún secreto se acepta en el cuerpo.
  const isCron = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);
  const wantsReminders = reqBody.recordatorios === true || query.recordatorios === '1';

  // El cron de Vercel llama con GET; el envío normal solo acepta POST
  // (el GET con autenticación válida pero sin modo recordatorios cae en 405
  // más abajo, tras la autenticación).
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    // Proteger el endpoint — solo JWT de admin verificado (el secreto
    // viejo ya no autoriza: tanda A 20 dic 2026).
    let isAuthorized = false;
    let authenticatedUserId = null;
    // Cualquier JWT válido identifica al remitente (no solo admins): el modo
    // de aviso de chat lo usa para verificar pertenencia al evento.
    let verifiedUserId = null;

    if (jwtToken && jwtToken !== cronSecret) {
      // Autenticación moderna: verificar JWT con Supabase
      try {
        const supabaseUrl = process.env.VITE_SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
          headers: { 'apikey': serviceRoleKey, 'Authorization': `Bearer ${jwtToken}` }
        });
        const userData = await userRes.json();
        // Solo administradores autorizados por el servidor
        // Only server-managed metadata or a verified allowlisted email can grant access.
        // user_metadata is editable by the user and must never authorize an admin.
        const adminEmails = (process.env.ADMIN_EMAILS || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
        const isListedAdmin = Boolean(userData?.email_confirmed_at && userData?.email && adminEmails.includes(userData.email.toLowerCase()));
        const isManagedAdmin = userData?.app_metadata?.isAdmin === true;
        if (userRes.ok && userData?.id) {
          verifiedUserId = userData.id;
          if (isListedAdmin || isManagedAdmin) {
            isAuthorized = true;
            authenticatedUserId = userData.id;
          }
        }
      } catch { /* JWT inválido */ }
    }

    // Modo recordatorios: el cron lo distingue por CRON_SECRET; el disparo
    // manual, por JWT de admin + bandera explícita.
    if (isCron || (isAuthorized && wantsReminders)) {
      return runReminders(req, res);
    }

    // Modo aviso de chat: cualquier usuario autenticado puede dispararlo,
    // solo para un mensaje que él mismo escribió en ese evento. runChatMessage
    // verifica el mensaje y la pertenencia antes de avisar a los demás.
    const wantsChatMessage = reqBody.chatMensaje === true;
    if (wantsChatMessage) {
      return runChatMessage(req, res, verifiedUserId);
    }

    // Modo aviso de reserva: lo dispara quien reservó tras confirmar con
    // secure_reserve (con su JWT si tiene sesión, o sin él si fue
    // invitado). runBookingNotification verifica la reserva en la base
    // antes de avisar al dueño y a los admins.
    const wantsBooking = reqBody.reserva === true;
    if (wantsBooking) {
      return runBookingNotification(req, res, verifiedUserId);
    }

    // Modo aviso de pedido: lo dispara quien pidió tras guardar el
    // pedido en menu_orders (con su JWT si tiene sesión, o sin él si
    // fue invitado). runOrderNotification verifica el pedido en la
    // base antes de avisar al dueño (o a los admins sin dueño).
    const wantsOrder = reqBody.pedido === true;
    if (wantsOrder) {
      return runOrderNotification(req, res, verifiedUserId);
    }

    if (!isAuthorized) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method Not Allowed' });
    }

    const result = await deliverPush(reqBody, authenticatedUserId);
    return res.status(result.status).json(result.data);
  } catch (err) {
    console.error("Send push error:", err);
    return res.status(500).json({ error: err.message });
  }
}
