// Enlace general al Panel de administración (15 dic 2026, Jonathan):
// citymap.mx/mipanel, una sola ruta para todos. Abre el panel del
// negocio del usuario en sesión solo si tiene un negocio registrado
// (reclamado, owner_id/user_id) con plan que recibe pedidos; con
// varios negocios elegibles se elige en un selector. Sin sesión se
// pide iniciar sesión y con sesión sin negocio no se muestra ningún
// dato. La RLS de menu_orders sigue siendo el candado de fondo.
//
// Reemplaza la ruta por negocio /<slug>/panel de la #773: esa ruta
// chocaba en enlace frío con el arranque de ciudad/ficha
// (/barbarella/panel se leía como ciudad «barbarella» + ficha
// «panel», se guardaba esa ciudad fantasma y la app mandaba al
// inicio vacío antes de montar el panel). /<slug>/panel ya no abre
// panel: redirige a /mipanel para no romper el enlace ya probado.
import { isBizOwner } from './bizForm.js';
import { canReceivePanelOrders } from './menuOrders.js';

export const OWNER_PANEL_PATH = '/mipanel';

// Primeros segmentos que ya son secciones de la app: /cuenta/panel
// no es la ruta vieja de un negocio llamado «cuenta».
const RESERVED_FIRST_SEGMENTS = new Set([
  'mapa', 'eventos', 'explorar', 'explorer', 'mis-planes', 'revista',
  'experiencias', 'tours', 'negocios', 'planes', 'favoritos', 'cuenta',
  'itinerarios', 'itinerario', 'plan', 'about', 'privacy', 'terms',
  'admin_notifs', 'user_notifs', 'manage', 'stats', 'precios',
  'lealtad', 'wallet', 'scan', 'login', 'reservar', 'evento',
  'herramientas', 'mipanel',
]);

export function isOwnerPanelPath(pathname) {
  const segments = String(pathname || '').split('/').filter(Boolean);
  return segments.length === 1 && segments[0] === 'mipanel';
}

// Ruta vieja por negocio (/#773): ya no abre panel, solo redirige a
// /mipanel. Se reconoce para que ni el arranque ni el router la
// lean como ciudad/ficha en enlace frío.
export function isLegacyOwnerPanelPath(pathname) {
  const segments = String(pathname || '').split('/').filter(Boolean);
  if (segments.length !== 2 || segments[1] !== 'panel') return false;
  return !RESERVED_FIRST_SEGMENTS.has(segments[0]);
}

export function buildOwnerPanelPath() {
  return OWNER_PANEL_PATH;
}

export function buildOwnerPanelUrl(origin) {
  const base = String(origin || '').replace(/\/$/, '');
  return base ? `${base}${OWNER_PANEL_PATH}` : OWNER_PANEL_PATH;
}

// Negocios registrados del usuario en sesión: solo los suyos
// (owner_id o user_id), aunque la lista trajera uno ajeno.
export function listOwnedBiz(myBizList, userId) {
  if (!userId || !Array.isArray(myBizList)) return [];
  return myBizList.filter((b) => b && isBizOwner(b, userId));
}

// Estado de /mipanel para quien mira:
// - 'sin_sesion': pedir iniciar sesión.
// - 'sin_negocio': sesión sin negocio registrado; ningún dato.
// - 'sin_plan': tiene negocio, pero ninguno aprobado con plan que
//   reciba pedidos (el mismo candado de Mi Negocio → Pedidos).
// - 'elegir': varios negocios elegibles; selector antes de abrir.
// - 'listo': un negocio (o el elegido) listo para abrir su panel.
export function myPanelState(myBizList, userId, selectedBizId = null) {
  if (!userId) return { status: 'sin_sesion', biz: null, options: [] };
  const owned = listOwnedBiz(myBizList, userId);
  if (owned.length === 0) return { status: 'sin_negocio', biz: null, options: [] };
  const options = owned.filter((b) => canReceivePanelOrders(b));
  if (options.length === 0) return { status: 'sin_plan', biz: null, options: [] };
  if (options.length === 1) return { status: 'listo', biz: options[0], options };
  const selected = options.find((b) => b.id === selectedBizId) || null;
  if (!selected) return { status: 'elegir', biz: null, options };
  return { status: 'listo', biz: selected, options };
}
