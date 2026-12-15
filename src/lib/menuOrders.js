// Pedidos del menú interactivo al panel del negocio (14 dic 2026,
// Jonathan): el pedido se guarda SIEMPRE en `menu_orders` y aparece
// solo en el panel de su dueño (Mi Perfil → Mi Negocio → Pedidos /
// Clientes); WhatsApp es adicional cuando el negocio tiene número.
// Sin WhatsApp el menú ya no es solo visor: el pedido llega al panel.
// Presencia (pro) sigue siendo menú de solo lectura, como hoy.
//
// Estructura copiada de WEED DEM BOYZ (pedido guardado, estados
// nuevo → entregado (15 dic 2026; antes en preparación/listo), historial,
// clientes derivados de los pedidos), adaptada a muchos negocios:
// cada fila lleva biz_id y la RLS de la tabla solo deja leerla al
// dueño (owner_id/user_id) o al admin. La lista de clientes no es
// una tabla aparte: se agrupa de los pedidos por teléfono.
//
// Si la tabla aún no existe (SQL sin correr), todo degrada con
// gracia: con WhatsApp el pedido sale como hoy; sin WhatsApp se
// avisa al cliente que no se pudo enviar y el carrito se conserva;
// el panel del dueño avisa que falta activar los pedidos.
//
// ESQUEMA REAL en base (verificado en vivo 14 dic 2026, Barbarella,
// tras #757/#758): la tabla que quedó creada NO es la del diseño
// #757. Columnas reales: id, biz_id, customer_name, customer_phone,
// items, total, order_type, address, notes, status, created_at,
// updated_at. No existen city_slug, currency, channel, client_token,
// customer_user_id, customer_phone_key, payment_method, subtotal ni
// status_updated_at: mandarlas da PGRST204 y el pedido no se guarda
// (eso pasó: WhatsApp abría y Pedidos quedaba en 0). Además los
// checks reales son en inglés: status in ('new','confirmed',
// 'preparing','ready','delivered','cancelled') — 'nuevo' viola
// menu_orders_status_check — y order_type solo acepta 'pickup' /
// 'delivery' ('dinein' viola menu_orders_order_type_check). Por eso
// el CÓDIGO se adapta a la base (sin correr otro SQL): traduce
// estados en la frontera, manda solo columnas reales y guarda pago,
// tipo «comer en el lugar», moneda y token en un marcador al inicio
// de notes que el panel interpreta y no muestra. La moneda, si el
// marcador no la trae, se deriva de la ciudad al leer.

import { normalizePaymentMethod } from './storeUtils.js';
import { isBizOwner } from './bizForm.js';

export const MENU_ORDERS_TABLE = 'menu_orders';

// Planes con menú que pueden recibir pedidos (los mismos que hoy
// piden por WhatsApp: Ventas/Fideliza y claves viejas). Presencia
// (pro) es visor y queda fuera, igual que hoy.
export const ORDER_PLANS = ['elite', 'fideliza', 'premium', 'destacado'];

// Flujo visible (15 dic 2026, Jonathan): Nuevo → Entregado, sin
// «En preparación» ni «Listo» en la UI. Cancelado queda como
// acción/filtro secundario. Un pedido entregado o cancelado ya no
// se mueve (historial).
export const ORDER_STATUSES = ['nuevo', 'entregado', 'cancelado'];

export const ORDER_TRANSITIONS = {
  nuevo: ['entregado', 'cancelado'],
  // Compatibilidad: un pedido viejo en preparación/listo (antes de
  // simplificar) se lee como Nuevo (ver UI_STATUS_BY_DB), pero si
  // algún objeto en memoria aún trae el estado viejo, solo puede
  // pasar a Entregado o Cancelado, nunca a otro paso intermedio.
  en_preparacion: ['entregado', 'cancelado'],
  listo: ['entregado', 'cancelado'],
  entregado: [],
  cancelado: [],
};

// Estado que se MUESTRA de un pedido: los pasos viejos
// (en_preparacion/listo y sus claves de base preparing/ready/
// confirmed) cuentan como Nuevo, porque siguen sin entregar. Así
// no se pierden en filtros, conteos, corte ni Mis pedidos.
export function visibleOrderStatus(status) {
  return UI_STATUS_BY_DB[status] || status;
}

export function canTransitionOrder(from, to) {
  return (ORDER_TRANSITIONS[from] || []).includes(to);
}

// Estados de la UI (español) ↔ estados reales de la base (inglés,
// check menu_orders_status_check verificado en vivo). Desde el
// 15 dic 2026 la UI solo escribe nuevo/entregado/cancelado; las
// claves viejas se quedan en el mapa de escritura solo por
// compatibilidad, ya no hay botón que las produzca.
export const DB_STATUS_BY_UI = {
  nuevo: 'new',
  en_preparacion: 'preparing',
  listo: 'ready',
  entregado: 'delivered',
  cancelado: 'cancelled',
};
// Lectura: un pedido viejo en 'preparing'/'ready'/'confirmed' (o
// con el estado español viejo) sigue sin entregar, así que se lee
// como «nuevo» y aparece en el filtro Nuevo con su acción de
// Entregado: no se pierde ni rompe conteos/corte/Mis pedidos.
export const UI_STATUS_BY_DB = {
  new: 'nuevo',
  confirmed: 'nuevo',
  preparing: 'nuevo',
  ready: 'nuevo',
  delivered: 'entregado',
  cancelled: 'cancelado',
  // Por si algún día la base sí trae el diseño #757, se lee igual.
  nuevo: 'nuevo',
  en_preparacion: 'nuevo',
  listo: 'nuevo',
  entregado: 'entregado',
  cancelado: 'cancelado',
};

// Marcador en notes con lo que la tabla real no tiene columna para
// guardar (pago, «comer en el lugar», moneda, token anti-duplicado y
// el usuario del cliente cuando pidió con sesión iniciada). Va en la
// primera línea; los paneles lo interpretan y no lo muestran. El
// `cliente=<uid>` es lo que permite «Mis pedidos» en Mi actividad
// (14 dic 2026, Jonathan): la tabla real no tiene customer_user_id y
// la RLS no deja al cliente leer menu_orders, así que la ruta consolidada
// ?action=mis-pedidos valida el JWT y devuelve solo las filas con su marcador. Un pedido
// de invitado no lleva marcador y no aparece en la cuenta de nadie.
const ORDER_META_RE = /^\[citymap([^\]]*)\]\n?/;
export function buildOrderMetaNote({
  paymentMethod, orderType, currency, clientToken, customerUserId, deleted,
  paid, paidMethod, cashReceived,
} = {}) {
  const parts = [];
  if (paymentMethod) parts.push(`pago=${paymentMethod}`);
  if (orderType) parts.push(`tipo=${orderType}`);
  if (currency) parts.push(`moneda=${currency}`);
  if (clientToken) parts.push(`token=${clientToken}`);
  if (customerUserId) parts.push(`cliente=${customerUserId}`);
  // Caja simple (15 dic 2026): la tabla real no tiene columna de
  // pagado, así que el cobro vive en el mismo marcador, sin SQL.
  // `pago=` sigue siendo la forma que eligió el cliente al pedir;
  // `cobro=` es la forma REAL con la que el negocio cobró (pueden
  // diferir) y `recibido=` el efectivo que entregó el cliente para
  // derivar el cambio. Sin terminal ni cobro en línea: «tarjeta»
  // aquí solo es registro manual de un cobro ya hecho fuera.
  if (paid) {
    parts.push('pagado=1');
    if (paidMethod) parts.push(`cobro=${paidMethod}`);
    if (paidMethod === 'efectivo' && cashReceived !== null && cashReceived !== undefined
      && Number.isFinite(Number(cashReceived))) {
      parts.push(`recibido=${Math.round(Number(cashReceived) * 100) / 100}`);
    }
  }
  // Borrado por el negocio cuando la RLS no permite DELETE (ver
  // deleteOwnerOrder): la fila queda oculta en panel/corte/badge/
  // clientes/Mis pedidos, sin contar en nada.
  if (deleted) parts.push('borrado=1');
  return parts.length ? `[citymap ${parts.join(' ')}]` : '';
}
export function parseOrderMetaNote(notes) {
  const text = String(notes || '');
  const match = text.match(ORDER_META_RE);
  if (!match) return { meta: {}, notes: text || null };
  const meta = {};
  match[1].trim().split(/\s+/).forEach((pair) => {
    const eq = pair.indexOf('=');
    if (eq > 0) meta[pair.slice(0, eq)] = pair.slice(eq + 1);
  });
  const rest = text.slice(match[0].length).trim();
  return { meta, notes: rest || null };
}

// Folio REAL del pedido (14 dic 2026, Jonathan: «quiero que el folio
// sea real y se guarde en cada pedido»): consecutivo por negocio
// (#1, #2, …) guardado en la columna `folio` de menu_orders, que
// asigna un trigger en la base al insertar (SQL en la PR /
// supabase/migrations). El cliente NUNCA lo manda ni lo calcula: sin
// correr el SQL la columna no existe, folio llega null y la UI
// muestra solo una referencia honesta derivada del id (últimos 6),
// sin llamarla folio ni inventar un consecutivo. Con el SQL corrido,
// los pedidos viejos quedan numerados por el backfill en orden de
// creación y cada pedido nuevo toma el siguiente de SU negocio.
export function realOrderFolio(order) {
  const n = Number(order?.folio);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

// Referencia de respaldo sin SQL: últimos 6 caracteres del id real.
// Es estable y sirve para identificar el pedido, pero NO es un folio
// consecutivo y la UI la etiqueta «Ref.», nunca «Folio».
export function orderReference(order) {
  const id = String(order?.id || '').replace(/-/g, '');
  return id ? id.slice(-6).toUpperCase() : '';
}

// Qué mostrar como identificador del pedido: { kind:'folio',
// text:'#12' } con folio real guardado, { kind:'ref', text:'#50F290' }
// sin él, o null si ni id hay. Panel, ticket, Mis pedidos y corte
// usan esto mismo: el mismo pedido se ve igual en todos lados.
export function orderFolioDisplay(order) {
  const folio = realOrderFolio(order);
  if (folio) return { kind: 'folio', text: `#${folio}` };
  const ref = orderReference(order);
  return ref ? { kind: 'ref', text: `#${ref}` } : null;
}

// Fila de la base → forma que usa la UI: estado en español, pago /
// tipo / moneda / token desde el marcador (o de columnas si algún
// día existen), folio real si la columna ya existe y notas sin el
// marcador.
export function normalizeOrderRow(row) {
  if (!row || typeof row !== 'object') return row;
  const { meta, notes } = parseOrderMetaNote(row.notes);
  const orderType = ['pickup', 'delivery', 'dinein'].includes(meta.tipo)
    ? meta.tipo
    : (row.order_type || 'pickup');
  return {
    ...row,
    status: UI_STATUS_BY_DB[row.status] || row.status,
    order_type: orderType,
    payment_method: row.payment_method
      || (['efectivo', 'transferencia', 'tarjeta'].includes(meta.pago) ? meta.pago : null),
    currency: row.currency || (meta.moneda === 'USD' || meta.moneda === 'MXN' ? meta.moneda : null),
    client_token: row.client_token || meta.token || null,
    customer_user_id: row.customer_user_id || meta.cliente || null,
    // Folio consecutivo por negocio guardado en la fila; null sin el
    // SQL (la columna no existe y PostgREST no la devuelve).
    folio: realOrderFolio(row),
    deleted: meta.borrado === '1',
    // Caja: pagado es marca aparte del estado (un pedido puede
    // estar entregado y pendiente, o pagado y todavía nuevo).
    paid: meta.pagado === '1',
    paid_method: ['efectivo', 'transferencia', 'tarjeta'].includes(meta.cobro)
      ? meta.cobro : null,
    cash_received: meta.recibido !== undefined && Number.isFinite(Number(meta.recibido))
      ? Math.round(Number(meta.recibido) * 100) / 100 : null,
    notes,
  };
}

// Forma con la que se cobró de verdad: la del marcador `cobro=` y,
// si un pagado viejo no la trae, la que el cliente eligió al pedir.
export function collectedMethodOf(order) {
  if (!order?.paid) return null;
  if (['efectivo', 'transferencia', 'tarjeta'].includes(order.paid_method)) {
    return order.paid_method;
  }
  if (['efectivo', 'transferencia', 'tarjeta'].includes(order.payment_method)) {
    return order.payment_method;
  }
  return 'sin_pago';
}

const emptyCollectionBucket = () => ({ orders: 0, sales: 0 });

// Cobrado vs pendiente por cobrar de un conjunto de pedidos (corte
// diario/semanal): cancelados y borrados fuera, siempre. Lo cobrado
// se desglosa por la forma REAL de cobro; lo pendiente es un solo
// total (todavía no se sabe con qué pagarán).
export function summarizeOrderCollection(orders = []) {
  const collected = {
    efectivo: emptyCollectionBucket(),
    transferencia: emptyCollectionBucket(),
    tarjeta: emptyCollectionBucket(),
    sin_pago: emptyCollectionBucket(),
  };
  let collectedOrders = 0;
  let collectedSales = 0;
  let pendingCollectionOrders = 0;
  let pendingCollectionSales = 0;
  (orders || []).forEach((o) => {
    if (!o || o.deleted || o.status === 'cancelado') return;
    const total = Math.round((Number(o.total) || 0) * 100) / 100;
    if (o.paid) {
      const bucket = collected[collectedMethodOf(o)] || collected.sin_pago;
      bucket.orders += 1;
      bucket.sales = Math.round((bucket.sales + total) * 100) / 100;
      collectedOrders += 1;
      collectedSales = Math.round((collectedSales + total) * 100) / 100;
    } else {
      pendingCollectionOrders += 1;
      pendingCollectionSales = Math.round((pendingCollectionSales + total) * 100) / 100;
    }
  });
  return {
    collected, collectedOrders, collectedSales,
    pendingCollectionOrders, pendingCollectionSales,
  };
}

// ¿Este negocio puede recibir pedidos al panel? Plan con menú de
// pedido y aprobado (sin status en la fila se asume publicado, como
// en canShareMenuKit). No exige WhatsApp: el panel es el destino
// principal y WhatsApp solo un canal adicional.
export function canReceivePanelOrders(biz) {
  if (!biz) return false;
  if (biz.status && biz.status !== 'approved') return false;
  return ORDER_PLANS.includes(biz.plan);
}

// ¿Se le ofrece el panel de pedidos/clientes a quien mira? Solo al
// dueño reclamado (owner_id o user_id) o al admin, y solo con plan
// que recibe pedidos. Un visitante nunca ve datos de clientes.
export function canShowOrdersPanel(biz, { userId = null, isAdmin = false } = {}) {
  if (!canReceivePanelOrders(biz)) return false;
  return isAdmin || isBizOwner(biz, userId);
}

// Teléfono del cliente: se guardan solo dígitos (con prefijo de país
// si lo escribió). La clave de cliente son los últimos 10 dígitos,
// para que «311 204 7441» y «+52 311 204 7441» sean el mismo cliente.
export function normalizeCustomerPhone(value) {
  return String(value || '').replace(/\D/g, '');
}

export function customerPhoneKey(value) {
  const digits = normalizeCustomerPhone(value);
  return digits.length > 10 ? digits.slice(-10) : digits;
}

// 7–15 dígitos: cubre fijos/móviles de México (10, o 12 con +52) y
// formatos extranjeros sin rechazar pedidos legítimos.
export function isValidCustomerPhone(value) {
  const digits = normalizeCustomerPhone(value);
  return digits.length >= 7 && digits.length <= 15;
}

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const cleanText = (value, max) => String(value || '').trim().slice(0, max);

// Foto del renglón tal como se pidió (nombre, opciones, precios):
// si mañana cambia el menú, el historial sigue diciendo la verdad.
export function orderItemSnapshot(item) {
  const unitPrice = round2(item?.unitTotal ?? item?.product?.price ?? 0);
  const quantity = Math.max(1, Math.trunc(Number(item?.quantity) || 1));
  const options = (item?.selectedOptions || []).map((opt) => {
    const values = Array.isArray(opt.value) ? opt.value : [opt.value];
    return {
      name: cleanText(opt.name, 120),
      labels: values.map((v) => cleanText(v?.label, 120)).filter(Boolean),
      extra_price: round2(values.reduce((sum, v) => sum + (Number(v?.extra_price) || 0), 0)),
    };
  }).filter((opt) => opt.name || opt.labels.length > 0);
  return {
    product_id: item?.product?.id || null,
    name: cleanText(item?.product?.name, 200),
    cat_name: cleanText(item?.product?.cat_name, 120) || null,
    quantity,
    unit_price: unitPrice,
    line_total: round2(unitPrice * quantity),
    options,
    notes: cleanText(item?.specialInstructions, 300) || null,
  };
}

// Fila lista para insertar en menu_orders TAL COMO ESTÁ EN BASE:
// solo columnas reales (mandar una inexistente da PGRST204 y el
// pedido no se guarda), status 'new' (el check real es en inglés),
// SIN folio (el consecutivo por negocio lo asigna el trigger de la
// base al insertar; si el SQL aún no se corre, el pedido se guarda
// igual, sin folio, y la UI muestra la referencia del id) y
// order_type solo 'pickup'/'delivery' («comer en el lugar» viaja en
// el marcador de notes). El total sale de los renglones y el pago se
// normaliza: en domicilio nunca tarjeta, igual que WhatsApp hoy.
export function buildMenuOrderPayload({
  business,
  items = [],
  customerName = '',
  customerPhone = '',
  orderType = 'pickup',
  address = '',
  references = '',
  notes = '',
  paymentMethod = 'efectivo',
  currency = 'MXN',
  clientToken = null,
  customerUserId = null,
} = {}) {
  const snapshot = (items || []).map(orderItemSnapshot).filter((i) => i.name);
  const total = round2(snapshot.reduce((sum, i) => sum + i.line_total, 0));
  const safeOrderType = ['pickup', 'delivery', 'dinein'].includes(orderType) ? orderType : 'pickup';
  const finalAddress = safeOrderType === 'delivery'
    ? cleanText(references.trim() ? `${address.trim()} (Ref: ${references.trim()})` : address, 500) || null
    : null;
  const meta = buildOrderMetaNote({
    paymentMethod: normalizePaymentMethod(safeOrderType, paymentMethod),
    orderType: safeOrderType,
    currency: currency === 'USD' ? 'USD' : 'MXN',
    clientToken: clientToken || null,
    customerUserId: customerUserId || null,
  });
  const cleanNotes = cleanText(notes, 500);
  return {
    biz_id: business?.id || null,
    customer_name: cleanText(customerName, 120),
    customer_phone: normalizeCustomerPhone(customerPhone),
    order_type: safeOrderType === 'delivery' ? 'delivery' : 'pickup',
    address: finalAddress,
    notes: cleanNotes ? `${meta}\n${cleanNotes}` : meta,
    items: snapshot,
    total,
    status: DB_STATUS_BY_UI.nuevo,
  };
}

// La tabla aún no existe (SQL sin correr) o PostgREST no la conoce:
// se distingue de un fallo de red para degradar con el aviso correcto.
// OJO (14 dic 2026, Barbarella): un error de COLUMNA no es tabla
// faltante. La tabla se creó con `business_id` en vez de `biz_id` y
// el panel decía «aún no están activados» cuando sí estaba creada,
// solo que con otro esquema: «column menu_orders.biz_id does not
// exist» (42703) y «Could not find the 'biz_id' column of
// 'menu_orders' in the schema cache» (PGRST204) deben salir como
// error de carga, nunca como falta de activación.
export function isMissingOrdersTableError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  if (!msg.includes('menu_orders') || msg.includes('column')) return false;
  return msg.includes("could not find the table")
    || msg.includes('relation "public.menu_orders" does not exist')
    || msg.includes('relation "menu_orders" does not exist')
    || msg.includes('pgrst205')
    || msg.includes('42p01');
}

export function isDuplicateOrderError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return msg.includes('duplicate') || msg.includes('23505') || msg.includes('client_token');
}

// Guarda el pedido. Nunca lanza: devuelve { ok } o { ok:false,
// missingTable } para que el checkout decida (con WhatsApp sigue
// como hoy; sin WhatsApp avisa y conserva el carrito). Un duplicado
// por client_token cuenta como guardado: es el mismo pedido tocado
// dos veces, no uno nuevo. `minimal` evita pedir la fila de vuelta:
// anon puede insertar pero no leer, y return=representation exigiría
// lectura.
//
// Reintento como anon (14 dic 2026, Barbarella: pedidos de prueba con
// sesión iniciada no llegaron al panel y Pedidos quedó en 0): la
// inserción pública verificada en vivo es la de anon (201 con el
// payload exacto); con el JWT del usuario la base puede rechazar el
// insert (política/grant solo para anon, o sesión vencida) y ese
// rechazo no debe perder el pedido. Si el primer intento falla se
// reintenta UNA vez sin JWT; si el primero sí había entrado y solo
// se perdió la respuesta, el segundo crea otra fila con el MISMO
// token y el panel la deduplica al leer (fetchOwnerOrders). No hay
// límite por cliente: cada pedido confirmado renueva el token.
export async function submitMenuOrder(db, payload, { timeoutMs = undefined } = {}) {
  if (!db?.post || !payload?.biz_id || !payload.items?.length) {
    return { ok: false, missingTable: false };
  }
  const options = timeoutMs ? { minimal: true, keepalive: true, timeoutMs } : { minimal: true, keepalive: true };
  try {
    await db.post(MENU_ORDERS_TABLE, payload, options);
    return { ok: true, missingTable: false };
  } catch (err) {
    if (isDuplicateOrderError(err)) return { ok: true, missingTable: false, duplicate: true };
    try {
      await db.post(MENU_ORDERS_TABLE, payload, { ...options, anon: true });
      return { ok: true, missingTable: false, retriedAnon: true };
    } catch (errAnon) {
      if (isDuplicateOrderError(errAnon)) return { ok: true, missingTable: false, duplicate: true };
      return { ok: false, missingTable: isMissingOrdersTableError(errAnon), error: errAnon };
    }
  }
}

// Pedidos del negocio para su panel (la RLS ya limita al dueño/admin;
// el filtro por biz_id es para traer solo los de este negocio). Las
// filas se normalizan a la forma de la UI y se deduplican por token:
// la tabla real no tiene índice único, así que un reintento del mismo
// pedido no debe salir dos veces en Pedidos/Clientes.
export function dedupeOrdersByToken(rows) {
  const seenTokens = new Set();
  return (Array.isArray(rows) ? rows : []).map(normalizeOrderRow).filter((row) => {
    if (row?.deleted) return false;
    if (!row?.client_token) return true;
    if (seenTokens.has(row.client_token)) return false;
    seenTokens.add(row.client_token);
    return true;
  });
}

// Límite del panel: el día a día carga los últimos 300 (ligero en
// gama baja, se refresca cada 30 s); el historial buscable y la
// vista Semana piden hasta 1,000 solo al abrirlos. La UI dice el
// límite cuando se alcanza: nunca se finge historial completo.
export const OWNER_ORDERS_LIMIT = 300;
export const OWNER_ORDERS_HISTORY_LIMIT = 1000;

export async function fetchOwnerOrders(db, bizId, { limit = OWNER_ORDERS_LIMIT } = {}) {
  const rows = await db.get(
    MENU_ORDERS_TABLE,
    `?biz_id=eq.${bizId}&order=created_at.desc&limit=${limit}`,
  );
  return dedupeOrdersByToken(rows);
}

// «Mis pedidos» del cliente (14 dic 2026, Jonathan): la RLS de
// menu_orders solo deja leer al dueño/admin, así que el cliente no
// puede consultar la tabla directo. La ruta consolidada ?action=mis-pedidos
// (en api/delete-account.js, límite Hobby de 12 funciones) valida
// su JWT en el servidor y devuelve solo los pedidos cuyo marcador
// `cliente=<uid>` es el suyo (los que hizo con sesión iniciada),
// con el estado actual que mueve el negocio en su panel.
export async function fetchMyOrders({ token, fetchFn = fetch } = {}) {
  if (!token) throw new Error('Debes iniciar sesión');
  const res = await fetchFn('/api/delete-account?action=mis-pedidos', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return dedupeOrdersByToken(data?.orders);
}

// Conteo de pedidos nuevos para el punto/badge de «Mi Negocio».
// Sin tabla (o sin permiso) devuelve 0: el aviso simplemente no sale.
export async function countNewOrders(db, bizId) {
  try {
    // Se traen id+notes (no HEAD): un pedido borrado/oculto lleva
    // borrado=1 en el marcador y no debe encender el badge.
    // También los pasos viejos (preparing/ready/confirmed): se leen
    // como Nuevo y deben encender el badge igual.
    const rows = await db.get(
      MENU_ORDERS_TABLE,
      `?biz_id=eq.${bizId}&status=in.(new,preparing,ready,confirmed)&select=id,notes&limit=300`,
    );
    return dedupeOrdersByToken(rows).length;
  } catch {
    return 0;
  }
}

// Borrar un pedido (14 dic 2026, Jonathan): primero DELETE real con
// el JWT del dueño/admin (sb.del lanza si la RLS devuelve []: hoy no
// hay evidencia de política DELETE en menu_orders, solo insert/
// select/update). Si la base no deja borrar la fila, se oculta con
// borrado=1 en el marcador vía UPDATE —que sí funciona, es el mismo
// permiso de cambiar estados— y deja de salir/contar en panel,
// corte, badge, clientes y Mis pedidos. La fila queda en base hasta
// que se corra el SQL de política DELETE de la PR; con ese SQL, este
// mismo botón borra de verdad. Si todo falla, lanza y el pedido
// sigue visible: nada desaparece en pantalla sin guardarse.
export async function deleteOwnerOrder(db, order, now = new Date()) {
  if (!order?.id) throw new Error('Pedido no válido');
  try {
    await db.del(MENU_ORDERS_TABLE, order.id);
    return { mode: 'deleted' };
  } catch (delErr) {
    const meta = buildOrderMetaNote({
      paymentMethod: order.payment_method || null,
      orderType: order.order_type || null,
      currency: order.currency || null,
      clientToken: order.client_token || null,
      customerUserId: order.customer_user_id || null,
      deleted: true,
      paid: !!order.paid,
      paidMethod: order.paid_method || null,
      cashReceived: order.cash_received ?? null,
    });
    const cleanNotes = cleanText(order.notes, 500);
    const rows = await db.patch(MENU_ORDERS_TABLE, order.id, {
      notes: cleanNotes ? `${meta}\n${cleanNotes}` : meta,
      updated_at: now.toISOString(),
    }).catch(() => { throw delErr; });
    const saved = Array.isArray(rows) ? rows[0] : rows;
    if (!saved || !normalizeOrderRow(saved).deleted) throw delErr;
    return { mode: 'hidden' };
  }
}

// Cambia el estado validando la transición antes de tocar la base;
// sb.patch ya lanza si la RLS no guardó nada (200 con []).
export async function updateOrderStatus(db, order, nextStatus, now = new Date()) {
  if (!order?.id || !canTransitionOrder(order.status, nextStatus)) {
    throw new Error('Transición de pedido no válida');
  }
  const stamp = now.toISOString();
  // Solo columnas reales: status en inglés de la base y updated_at
  // (status_updated_at no existe: mandarla daba PGRST204).
  const rows = await db.patch(MENU_ORDERS_TABLE, order.id, {
    status: DB_STATUS_BY_UI[nextStatus] || nextStatus,
    updated_at: stamp,
  });
  const saved = Array.isArray(rows) ? rows[0] : rows;
  return {
    ...order,
    ...(saved ? normalizeOrderRow(saved) : {}),
    status: nextStatus,
    updated_at: stamp,
  };
}

// Caja simple: marcar/desmarcar pagado reescribiendo SOLO el
// marcador de notes (columna real) + updated_at, con el mismo
// permiso UPDATE que cambiar estados. Se preserva todo el marcador
// anterior (pago elegido, tipo, moneda, token, cliente) y las notas
// del cliente. En efectivo, lo recibido no puede ser menor que el
// total: eso no es un cobro completo y se rechaza antes de tocar
// la base. Limitación honesta del marcador: si dos dispositivos
// cobran el mismo pedido a la vez, gana el último guardado.
export async function updateOrderPayment(db, order, {
  paid = true, method = null, cashReceived = null,
} = {}, now = new Date()) {
  if (!order?.id) throw new Error('Pedido no válido');
  const total = round2(order.total);
  const safeMethod = ['efectivo', 'transferencia', 'tarjeta'].includes(method)
    ? method : null;
  if (paid && !safeMethod) throw new Error('Forma de pago no válida');
  let safeReceived = null;
  if (paid && safeMethod === 'efectivo') {
    safeReceived = cashReceived === null || cashReceived === undefined
      ? total : round2(cashReceived);
    if (!Number.isFinite(safeReceived) || safeReceived < total) {
      throw new Error('El efectivo recibido es menor que el total');
    }
  }
  const meta = buildOrderMetaNote({
    paymentMethod: order.payment_method || null,
    orderType: order.order_type || null,
    currency: order.currency || null,
    clientToken: order.client_token || null,
    customerUserId: order.customer_user_id || null,
    deleted: !!order.deleted,
    paid: !!paid,
    paidMethod: paid ? safeMethod : null,
    cashReceived: safeReceived,
  });
  const cleanNotes = cleanText(order.notes, 500);
  const stamp = now.toISOString();
  const rows = await db.patch(MENU_ORDERS_TABLE, order.id, {
    notes: cleanNotes ? `${meta}\n${cleanNotes}` : meta,
    updated_at: stamp,
  });
  const saved = Array.isArray(rows) ? rows[0] : rows;
  const normalized = saved ? normalizeOrderRow(saved) : null;
  // Si la fila que vuelve no trae el cobro pedido, no se anuncia
  // guardado (mismo criterio que agotar productos).
  if (normalized && normalized.paid !== !!paid) {
    throw new Error('No se guardó el cobro');
  }
  return {
    ...order,
    ...(normalized || {}),
    paid: !!paid,
    paid_method: paid ? safeMethod : null,
    cash_received: safeReceived,
    updated_at: stamp,
  };
}

// Fecha local (YYYY-MM-DD) de un instante en una zona horaria: el
// «día» del resumen es el día del negocio, no el del servidor UTC.
export function localDateKey(date, timeZone) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || undefined,
      year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(date);
    const get = (type) => parts.find((p) => p.type === type)?.value || '';
    return `${get('year')}-${get('month')}-${get('day')}`;
  } catch {
    const d = date instanceof Date ? date : new Date(date);
    return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
  }
}

// Resumen del día (como WEED DEM BOYZ): pedidos, ventas y ticket
// promedio de hoy, sin contar cancelados. `now`/`timeZone` se pueden
// inyectar en tests; en la app la zona es la de la ciudad del negocio.
export function summarizeDayOrders(orders = [], { now = new Date(), timeZone = null } = {}) {
  const todayKey = localDateKey(now, timeZone);
  const today = (orders || []).filter((o) => o?.created_at && !o.deleted
    && localDateKey(new Date(o.created_at), timeZone) === todayKey
    && o.status !== 'cancelado');
  const sales = round2(today.reduce((sum, o) => sum + (Number(o.total) || 0), 0));
  return {
    dateKey: todayKey,
    orders: today.length,
    sales,
    averageTicket: today.length ? round2(sales / today.length) : 0,
    newOrders: (orders || []).filter(
      (o) => visibleOrderStatus(o?.status) === 'nuevo' && !o.deleted,
    ).length,
  };
}

export function countOrdersByStatus(orders = []) {
  // Las claves viejas se quedan en 0 por compatibilidad de forma;
  // un pedido en preparación/listo cuenta como Nuevo.
  const counts = { nuevo: 0, en_preparacion: 0, listo: 0, entregado: 0, cancelado: 0, total: 0 };
  (orders || []).forEach((o) => {
    if (o?.deleted) return;
    counts.total += 1;
    const status = visibleOrderStatus(o?.status);
    if (Object.prototype.hasOwnProperty.call(counts, status)) counts[status] += 1;
  });
  return counts;
}

// Lista de clientes del negocio, derivada de sus pedidos: nombre,
// teléfono, # pedidos, total comprado (sin cancelados), último
// pedido e historial completo al tocar. Solo la ve el dueño porque
// solo él puede leer los pedidos (RLS).
export function groupCustomers(orders = []) {
  const byKey = new Map();
  const sorted = [...(orders || [])].filter((o) => !o?.deleted).sort(
    (a, b) => new Date(b?.created_at || 0) - new Date(a?.created_at || 0),
  );
  sorted.forEach((order) => {
    const phone = normalizeCustomerPhone(order?.customer_phone);
    const key = customerPhoneKey(phone) || `nombre:${cleanText(order?.customer_name, 120).toLowerCase()}`;
    if (!key || key === 'nombre:') return;
    if (!byKey.has(key)) {
      byKey.set(key, {
        key,
        name: cleanText(order.customer_name, 120),
        phone,
        orders: [],
        orderCount: 0,
        totalSpent: 0,
        lastOrderAt: order.created_at || null,
        // Sin moneda en la fila, null: el panel deriva de la ciudad
        // (antes caía a MXN y un negocio USD se veía en pesos).
        currency: order.currency === 'USD' || order.currency === 'MXN' ? order.currency : null,
      });
    }
    const customer = byKey.get(key);
    customer.orders.push(order);
    customer.orderCount += 1;
    if (order.status !== 'cancelado') {
      customer.totalSpent = round2(customer.totalSpent + (Number(order.total) || 0));
    }
    if (!customer.name && order.customer_name) customer.name = cleanText(order.customer_name, 120);
  });
  return [...byKey.values()].sort(
    (a, b) => new Date(b.lastOrderAt || 0) - new Date(a.lastOrderAt || 0),
  );
}

// Hora en formato 12 h (regla de la casa) en la zona del negocio.
export function formatOrderTime(iso, { lang = 'es', timeZone = null } = {}) {
  const date = new Date(iso || '');
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'es-MX', {
      timeZone: timeZone || undefined,
      hour: 'numeric', minute: '2-digit', hour12: true,
    }).format(date);
  } catch {
    return date.toLocaleTimeString(lang === 'en' ? 'en-US' : 'es-MX', {
      hour: 'numeric', minute: '2-digit', hour12: true,
    });
  }
}

export function formatOrderDateTime(iso, { lang = 'es', timeZone = null } = {}) {
  const date = new Date(iso || '');
  if (Number.isNaN(date.getTime())) return '';
  try {
    const day = new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'es-MX', {
      timeZone: timeZone || undefined,
      day: 'numeric', month: 'short',
    }).format(date);
    return `${day} · ${formatOrderTime(iso, { lang, timeZone })}`;
  } catch {
    return formatOrderTime(iso, { lang, timeZone });
  }
}

// Monto con código de moneda: «$260 MXN» / «$12.50 USD», como el
// carrusel de menús (el código evita confundir pesos con dólares).
export function formatOrderMoney(amount, currency = 'MXN') {
  const n = Number(amount) || 0;
  const text = n % 1 === 0 ? n.toFixed(0) : n.toFixed(2);
  return `$${text} ${currency === 'USD' ? 'USD' : 'MXN'}`;
}

// Token de idempotencia por intento de pedido: si el cliente toca
// dos veces o vuelve del WhatsApp y reintenta, la base rechaza el
// duplicado en vez de crear dos pedidos iguales en el panel.
export function newClientOrderToken() {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch { /* sigue al respaldo */ }
  return null;
}
