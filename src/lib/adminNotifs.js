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
