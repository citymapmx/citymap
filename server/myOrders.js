import { authenticatePushRequest } from './pushTokenAuth.js';

// «Mis pedidos» del cliente (14 dic 2026, Jonathan): en Mi Perfil →
// Mi actividad el cliente ve sus pedidos con su estado (nuevo / en
// preparación / entregado / cancelado, el que mueve el negocio en
// su panel).
//
// CONSOLIDACIÓN — límite de funciones de Vercel (12/12 serverless en
// Hobby, al límite): NO es un archivo nuevo en api/. Vive en server/
// y lo despacha api/delete-account.js como rama
// `?action=mis-pedidos` (la otra ruta de datos de la cuenta del
// usuario, con la misma validación de JWT), igual que apple-music
// vive en tiktok-resolve.js.
//
// Por qué una ruta del servidor y no PostgREST directo: la tabla real
// menu_orders no tiene customer_user_id y su RLS solo deja leer al
// dueño del negocio o al admin (verificado: anon lee 0 filas). El
// pedido hecho con sesión iniciada lleva `cliente=<uid>` en el
// marcador de notes (src/lib/menuOrders.js); aquí se valida el JWT
// del cliente, se lee con la clave de servicio y se devuelve SOLO lo
// que lleva su marcador exacto. El uid sale del JWT validado, nunca
// de un parámetro: nadie puede pedir los pedidos de otro. Un pedido
// de invitado no lleva marcador y no aparece en ninguna cuenta.
//
// No se devuelven customer_name/customer_phone: el cliente ya sabe
// quién es y esos datos no hacen falta para pintar su lista.
const ORDER_META_RE = /^\[citymap([^\]]*)\]\n?/;

export function orderCustomerUserId(notes) {
  const match = String(notes || '').match(ORDER_META_RE);
  if (!match) return null;
  for (const pair of match[1].trim().split(/\s+/)) {
    const eq = pair.indexOf('=');
    if (eq > 0 && pair.slice(0, eq) === 'cliente') return pair.slice(eq + 1) || null;
  }
  return null;
}

export async function handleMyOrders(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method Not Allowed' });

  const auth = await authenticatePushRequest(req);
  if (auth.error) return res.status(auth.status).json({ error: auth.error });
  const uid = auth.userId;

  try {
    // El `like` acota en la base; el filtro exacto por marcador va
    // después en JS para que un uid parecido no cuele filas ajenas.
    const pattern = encodeURIComponent(`*cliente=${uid}*`);
    // Folio real por negocio (columna `folio`, trigger en la base):
    // se pide para que Mis pedidos muestre el mismo folio que el
    // panel y el ticket. Si el SQL aún no se corre, la columna no
    // existe y PostgREST rechaza el select: se reintenta sin folio y
    // la lista sigue funcionando (la UI muestra la referencia).
    const baseSelect = 'id,biz_id,items,total,order_type,address,notes,status,created_at,updated_at';
    const folioSelect = 'id,folio,biz_id,items,total,order_type,address,notes,status,created_at,updated_at';
    const fetchOrders = (select) => fetch(
      `${auth.url}/rest/v1/menu_orders?select=${select}&notes=like.${pattern}&order=created_at.desc&limit=100`,
      { headers: auth.headers },
    );
    let ordersRes = await fetchOrders(folioSelect);
    if (!ordersRes.ok) ordersRes = await fetchOrders(baseSelect);
    if (!ordersRes.ok) throw new Error(`PostgREST ${ordersRes.status}`);
    const rows = await ordersRes.json();
    const mine = (Array.isArray(rows) ? rows : [])
      .filter((row) => orderCustomerUserId(row?.notes) === uid)
      // Pedido borrado por el negocio (borrado=1 en el marcador,
      // cuando la RLS no permite DELETE): tampoco sale en Mis pedidos.
      .filter((row) => !/\bborrado=1\b/.test(String(row?.notes || '')));

    // Nombre y ciudad del negocio para pintar cada pedido sin que el
    // cliente tenga que cruzar ids a mano.
    const bizIds = [...new Set(mine.map((row) => row.biz_id).filter(Boolean))];
    const bizById = new Map();
    if (bizIds.length) {
      const bizRes = await fetch(
        `${auth.url}/rest/v1/businesses?id=in.(${bizIds.map(encodeURIComponent).join(',')})&select=id,name,city_slug`,
        { headers: auth.headers },
      );
      if (bizRes.ok) {
        const businesses = await bizRes.json();
        (Array.isArray(businesses) ? businesses : []).forEach((b) => {
          if (b?.id) bizById.set(b.id, b);
        });
      }
    }

    return res.status(200).json({
      orders: mine.map((row) => ({
        ...row,
        biz_name: bizById.get(row.biz_id)?.name || null,
        city_slug: bizById.get(row.biz_id)?.city_slug || null,
      })),
    });
  } catch {
    return res.status(500).json({ error: 'No se pudieron cargar tus pedidos, inténtalo de nuevo' });
  }
}
