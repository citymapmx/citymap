// Notificaciones de administración (11 dic 2026, Jonathan: «Quiero
// recibir una notificación cuando alguien haga un pedido por
// WhatsApp en algún negocio»).
//
// «Negocio aprobado» y «Nuevo usuario registrado» no son filas de una
// tabla de notificaciones: AdminNotifs arma la lista al leer las
// tablas de origen (profiles y businesses). El pedido por WhatsApp
// entra por el mismo mecanismo, como tercera fuente: el checkout ya
// registra cada pedido en analytics como event_type = 'menu_order'
// (CartDrawer), así que aquí solo se lee ese registro y se pinta
// «Pedido por WhatsApp» con el negocio y su ciudad. Sin escritura
// nueva en el checkout: nada de esto puede bloquear ni romper el
// envío del pedido.
//
// Punto rojo de no leídas (11 dic 2026, Jonathan: la notificación
// llegó «pero no se puso el punto rojo en las notificaciones y no me
// doy cuenta hasta que me meto»): se guarda en el dispositivo la
// fecha/hora de la última vez que se abrió la lista de
// «Notificaciones de Admin». Hay no leídas si existe algún ítem más
// reciente que esa marca y no descartado. La primera vez (sin marca)
// la marca arranca en «ahora»: el historial viejo no enciende un
// punto permanente al estrenar.

export const ADMIN_NOTIFS_SEEN_KEY = 'admin_notifs_last_seen_at';
export const ADMIN_NOTIFS_DISMISSED_KEY = 'admin_dismissed_notifs';
export const ADMIN_NOTIFS_CACHE_KEY = 'admin_notifs_cache_v1';
// Tope por fuente al leer la lista (14 dic 2026, Jonathan:
// Notificaciones se queda en «Cargando actividad...»). Antes cada
// fuente heredaba el timeout general de 15 s y la 4ª consulta
// (negocio de cada pedido) iba en serie tras las tres: con la red
// colgada al reanudar, la pantalla quedaba en «Cargando» hasta
// ~30 s sin pintar nada ni ofrecer reintento. Una lectura sana de
// 30 filas tarda menos de 2 s; 8 s por fuente es de sobra y el
// fallo se convierte en error visible con reintento.
export const ADMIN_NOTIFS_TIMEOUT_MS = 8000;

function defaultStorage(storage) {
  if (storage) return storage;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; }
  catch { return null; }
}

// Marca de última apertura (Date) o null si nunca se ha abierto /
// el valor guardado no es una fecha válida.
export function getAdminNotifsLastSeen(storage) {
  const store = defaultStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(ADMIN_NOTIFS_SEEN_KEY);
    if (!raw) return null;
    const date = new Date(raw);
    return Number.isNaN(date.getTime()) ? null : date;
  } catch { return null; }
}

// Registra la apertura de la lista: desde este momento nada de lo
// ya existente cuenta como no leído.
export function markAdminNotifsSeen(storage, when = new Date()) {
  const store = defaultStorage(storage);
  const date = when instanceof Date ? when : new Date(when);
  if (!store || Number.isNaN(date.getTime())) return null;
  try { store.setItem(ADMIN_NOTIFS_SEEN_KEY, date.toISOString()); } catch { /* sin almacenamiento no hay punto, pero tampoco se rompe nada */ }
  return date;
}

// Primera vez: sin marca no hay punto por el historial; la marca se
// crea en «ahora» para que solo cuente lo que llegue después.
// Devuelve la marca vigente (la que ya había o la recién creada).
export function ensureAdminNotifsSeenMark(storage, now = new Date()) {
  return getAdminNotifsLastSeen(storage) || markAdminNotifsSeen(storage, now);
}

export function getDismissedAdminNotifIds(storage) {
  const store = defaultStorage(storage);
  if (!store) return [];
  try {
    const parsed = JSON.parse(store.getItem(ADMIN_NOTIFS_DISMISSED_KEY));
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

// Cuántas notificaciones de admin no se han visto: ítems con fecha
// posterior a la marca de última apertura y no descartados. Sin
// marca (primera vez) son 0: el historial no enciende el punto.
export function countUnreadAdminNotifs(items = [], lastSeenAt = null, dismissedIds = []) {
  const seen = lastSeenAt instanceof Date ? lastSeenAt : (lastSeenAt ? new Date(lastSeenAt) : null);
  if (!seen || Number.isNaN(seen.getTime())) return 0;
  const dismissed = new Set(dismissedIds || []);
  return (items || []).filter(item => {
    if (!item || dismissed.has(item.id)) return false;
    const date = item.date instanceof Date ? item.date : new Date(item.date);
    return !Number.isNaN(date.getTime()) && date > seen;
  }).length;
}

// Última lista leída, guardada en el dispositivo (14 dic 2026):
// abrir Notificaciones pinta al instante lo último conocido y la
// red refresca por detrás, igual que la ciudad con su caché. Sin
// esto, cada apertura esperaba la oleada completa mirando
// «Cargando actividad...» aunque la lista fuera la misma de hace
// un minuto. Solo se guarda lo que la lista pinta (sin `raw`).
export function readCachedAdminNotifs(storage) {
  const store = defaultStorage(storage);
  if (!store) return [];
  try {
    const parsed = JSON.parse(store.getItem(ADMIN_NOTIFS_CACHE_KEY));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(item => item && item.id && item.date)
      .map(item => ({ ...item, date: new Date(item.date) }))
      .filter(item => !Number.isNaN(item.date.getTime()));
  } catch { return []; }
}

export function writeCachedAdminNotifs(items, storage) {
  const store = defaultStorage(storage);
  if (!store || !Array.isArray(items)) return;
  try {
    const slim = items.map(({ id, type, title, desc, city, status, date }) => ({
      id, type, title, desc, city, status,
      date: date instanceof Date ? date.toISOString() : date,
    }));
    store.setItem(ADMIN_NOTIFS_CACHE_KEY, JSON.stringify(slim));
  } catch { /* sin almacenamiento la lista sigue por red */ }
}

// Lectura compartida de las tres fuentes (la lista y el chequeo del
// punto rojo leen lo mismo, sin duplicar consultas). Si una fuente
// falla, las demás siguen; si fallan TODAS se lanza, para que la
// lista muestre error con reintento en vez de «No hay actividad»
// (mentira) o «Cargando» eterno.
//
// Con `sinceIso` (chequeo del punto rojo, tanda 2 de la auditoría de
// desperdicio 11 dic 2026) cada fuente filtra en servidor por
// created_at posterior a la marca de última apertura: el ciclo normal
// ya no descarga 30+30+30 filas cada 30 s, solo lo nuevo (casi
// siempre nada, y sin pedidos nuevos tampoco va la 4ª consulta).
//
// Rendimiento general (14 dic 2026):
// - El negocio de cada pedido viene EMBEBIDO en la consulta de
//   analytics (businesses(name,city_slug), relación verificada en
//   vivo contra PostgREST): la 4ª consulta en serie solo va si
//   algún pedido quedó sin negocio resuelto (p. ej. RLS lo esconde
//   en el embed), no en el caso normal. Era una ronda completa
//   (~0,8 s medidos) esperando tras las tres fuentes.
// - `onPartial(items)` publica la lista en cuanto llega CADA
//   fuente: la pantalla deja de esperar a la fuente más lenta
//   para pintar la primera actividad.
// - Llamadas concurrentes idénticas comparten promesa (doble
//   montaje, reapertura inmediata): una sola oleada en vuelo.
const adminNotifLoadsInFlight = new Map();

export function loadAdminNotifItems(sb, { sinceIso = null, onPartial = null, timeoutMs = ADMIN_NOTIFS_TIMEOUT_MS } = {}) {
  const key = sinceIso || 'full';
  const inFlight = adminNotifLoadsInFlight.get(key);
  if (inFlight) {
    if (onPartial) inFlight.then(onPartial, () => {});
    return inFlight;
  }
  const promise = (async () => {
    const since = sinceIso ? `&created_at=gt.${encodeURIComponent(sinceIso)}` : '';
    const parts = { profiles: [], businesses: [], orders: [], orderBusinesses: [] };
    let failures = 0;
    const publishPartial = () => {
      if (onPartial) {
        try { onPartial(buildAdminNotifItems(parts)); } catch { /* pintar parcial nunca rompe la carga */ }
      }
    };
    const readSource = (name, request) => request
      .then(rows => { parts[name] = Array.isArray(rows) ? rows : []; publishPartial(); })
      .catch(() => { failures += 1; parts[name] = []; });
    await Promise.all([
      readSource('profiles', sb.get("profiles", `?select=id,name,city,avatar_url,created_at&order=created_at.desc&limit=30${since}`, timeoutMs)),
      readSource('businesses', sb.get("businesses", `?select=id,name,category,status,city_slug,created_at&order=created_at.desc&limit=30${since}`, timeoutMs)),
      // Pedidos por WhatsApp: el checkout ya los registra en
      // analytics como menu_order; aquí solo se leen (11 dic 2026),
      // con el negocio embebido para no pagar la 4ª ronda en serie.
      readSource('orders', sb.get("analytics", `?select=id,biz_id,city_slug,created_at,businesses(name,city_slug)&event_type=eq.menu_order&order=created_at.desc&limit=30${since}`, timeoutMs)),
    ]);
    if (failures === 3) throw new Error('No se pudo cargar la actividad');

    // Respaldo: pedidos cuyo negocio no vino embebido ni está en la
    // lista de negocios recientes. Solo entonces va la 4ª consulta.
    const knownBizIds = new Set(parts.businesses.map(b => b.id));
    const unresolvedBizIds = [...new Set(parts.orders
      .filter(o => o.biz_id && !o.businesses?.name && !knownBizIds.has(o.biz_id))
      .map(o => o.biz_id))];
    if (unresolvedBizIds.length) {
      parts.orderBusinesses = await sb.get("businesses", `?select=id,name,city_slug&id=in.(${unresolvedBizIds.join(',')})`, timeoutMs).catch(() => []);
      publishPartial();
    }

    const items = buildAdminNotifItems(parts);
    // La lista completa (sin sinceIso) es la que se pinta al abrir:
    // se guarda para la próxima apertura instantánea. El chequeo
    // del punto rojo (sinceIso) no pisa la caché con un parcial.
    if (!sinceIso) writeCachedAdminNotifs(items);
    return items;
  })();
  adminNotifLoadsInFlight.set(key, promise);
  promise.then(
    () => adminNotifLoadsInFlight.delete(key),
    () => adminNotifLoadsInFlight.delete(key),
  );
  return promise;
}

export function buildAdminNotifItems({ profiles = [], businesses = [], orders = [], orderBusinesses = [] } = {}) {
  const items = [];

  (profiles || []).forEach(p => {
    items.push({
      id: `p_${p.id}`,
      type: 'user',
      title: 'Nuevo usuario registrado',
      desc: p.name || 'Usuario sin nombre',
      city: p.city || 'Ciudad no especificada',
      date: new Date(p.created_at),
      raw: p
    });
  });

  (businesses || []).forEach(b => {
    let title = 'Nuevo negocio registrado';
    if (b.status === 'approved') title = 'Negocio aprobado';
    if (b.status === 'rejected') title = 'Negocio rechazado';

    items.push({
      id: `b_${b.id}_${b.status}`,
      type: 'biz',
      title: title,
      desc: `${b.name} (${b.category || b.type || 'Sin categoría'})`,
      city: b.city_slug || 'Ciudad no especificada',
      status: b.status,
      date: new Date(b.created_at),
      raw: b
    });
  });

  const bizById = new Map((orderBusinesses || []).map(b => [b.id, b]));
  (businesses || []).forEach(b => { if (!bizById.has(b.id)) bizById.set(b.id, b); });
  (orders || []).forEach(o => {
    // Negocio embebido en la consulta de analytics (14 dic 2026);
    // bizById queda como respaldo de la 4ª consulta / lista reciente.
    const biz = o.businesses?.name ? o.businesses : bizById.get(o.biz_id);
    items.push({
      id: `o_${o.id}`,
      type: 'order',
      title: 'Pedido por WhatsApp',
      desc: biz?.name || 'Negocio',
      city: biz?.city_slug || o.city_slug || 'Ciudad no especificada',
      date: new Date(o.created_at),
      raw: o
    });
  });

  items.sort((a, b) => b.date - a.date);
  return items;
}
