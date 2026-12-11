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

// Lectura compartida de las tres fuentes (la lista y el chequeo del
// punto rojo leen lo mismo, sin duplicar consultas). Si una fuente
// falla, las demás siguen.
//
// Con `sinceIso` (chequeo del punto rojo, tanda 2 de la auditoría de
// desperdicio 11 dic 2026) cada fuente filtra en servidor por
// created_at posterior a la marca de última apertura: el ciclo normal
// ya no descarga 30+30+30 filas cada 30 s, solo lo nuevo (casi
// siempre nada, y sin pedidos nuevos tampoco va la 4ª consulta).
export async function loadAdminNotifItems(sb, { sinceIso = null } = {}) {
  const since = sinceIso ? `&created_at=gt.${encodeURIComponent(sinceIso)}` : '';
  const [profiles, businesses, orders] = await Promise.all([
    sb.get("profiles", `?select=id,name,city,avatar_url,created_at&order=created_at.desc&limit=30${since}`).catch(() => []),
    sb.get("businesses", `?select=id,name,category,status,city_slug,created_at&order=created_at.desc&limit=30${since}`).catch(() => []),
    // Pedidos por WhatsApp: el checkout ya los registra en
    // analytics como menu_order; aquí solo se leen (11 dic 2026).
    sb.get("analytics", `?select=id,biz_id,city_slug,created_at&event_type=eq.menu_order&order=created_at.desc&limit=30${since}`).catch(() => [])
  ]);

  // Nombre y ciudad del negocio de cada pedido (la lista de
  // negocios recientes de arriba puede no traerlos).
  const orderBizIds = [...new Set((orders || []).map(o => o.biz_id).filter(Boolean))];
  const orderBusinesses = orderBizIds.length
    ? await sb.get("businesses", `?select=id,name,city_slug&id=in.(${orderBizIds.join(',')})`).catch(() => [])
    : [];

  return buildAdminNotifItems({ profiles, businesses, orders, orderBusinesses });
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
      desc: `${b.name} (${b.type || 'Sin categoría'})`,
      city: b.city_slug || 'Ciudad no especificada',
      status: b.status,
      date: new Date(b.created_at),
      raw: b
    });
  });

  const bizById = new Map((orderBusinesses || []).map(b => [b.id, b]));
  (orders || []).forEach(o => {
    const biz = bizById.get(o.biz_id);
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
