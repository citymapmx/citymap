// Enlace directo propio por negocio a su Panel de administración
// (15 dic 2026, Jonathan): ruta corta citymap.mx/<slug>/panel, sin
// prefijo de ciudad (p. ej. citymap.mx/tostadas-raul/panel). El slug
// es el del negocio sin el prefijo de ciudad que lleva en la base
// (tepic-tostadas-raul → tostadas-raul), igual que el segmento de la
// ficha y del menú. Solo el dueño puede entrar: la vista resuelve el
// negocio SOLO dentro de los negocios del usuario en sesión
// (myBizList, owner_id/user_id) y además exige isBizOwner; un
// visitante o un usuario que no es el dueño nunca ve el panel ni
// datos de clientes. La RLS de menu_orders sigue siendo el candado
// de fondo en la base.
import { isBizOwner } from './bizForm.js';
import { cleanCityPrefix } from './utils.js';

// Primeros segmentos que ya son secciones de la app: /cuenta/panel
// no es el panel de un negocio llamado «cuenta».
const RESERVED_FIRST_SEGMENTS = new Set([
  'mapa', 'eventos', 'explorar', 'explorer', 'mis-planes', 'revista',
  'experiencias', 'tours', 'negocios', 'planes', 'favoritos', 'cuenta',
  'itinerarios', 'itinerario', 'plan', 'about', 'privacy', 'terms',
  'admin_notifs', 'user_notifs', 'manage', 'stats', 'precios',
  'lealtad', 'wallet', 'scan', 'login', 'reservar', 'evento', 'herramientas',
]);

export function parseOwnerPanelSlug(pathname) {
  const segments = String(pathname || '').split('/').filter(Boolean);
  if (segments.length !== 2 || segments[1] !== 'panel') return null;
  if (RESERVED_FIRST_SEGMENTS.has(segments[0])) return null;
  return segments[0];
}

export function isOwnerPanelPath(pathname) {
  return parseOwnerPanelSlug(pathname) !== null;
}

// Slug corto del negocio para su enlace: sin prefijo de ciudad.
export function ownerPanelSlug(biz) {
  if (!biz) return null;
  const slug = cleanCityPrefix(biz.slug || '', biz.city_slug || '');
  return slug || biz.id || null;
}

export function buildOwnerPanelPath(biz) {
  const slug = ownerPanelSlug(biz);
  return slug ? `/${slug}/panel` : null;
}

export function buildOwnerPanelUrl(biz, origin) {
  const path = buildOwnerPanelPath(biz);
  if (!path) return null;
  const base = String(origin || '').replace(/\/$/, '');
  return base ? `${base}${path}` : path;
}

// Resuelve el negocio del enlace SOLO entre los del dueño en sesión:
// coincide por slug corto, slug completo o id, y exige ser el dueño
// (owner_id o user_id). Sin sesión o sin coincidencia: null.
export function resolveOwnerPanelBiz(myBizList, slug, userId) {
  if (!slug || !userId || !Array.isArray(myBizList)) return null;
  const biz = myBizList.find((b) => b && (
    ownerPanelSlug(b) === slug || b.slug === slug || b.id === slug
  ));
  if (!biz || !isBizOwner(biz, userId)) return null;
  return biz;
}
