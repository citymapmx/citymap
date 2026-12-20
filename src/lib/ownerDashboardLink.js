// Enlace frío al panel de Reservaciones: /manage/<slug-o-id>.
//
// El push de reserva nueva enlaza aquí. Al tocarlo, la app recarga en
// esta ruta sin ownerView en memoria (a diferencia de entrar desde Mi
// Negocio, que primero pone el negocio en el store). La vista debe
// resolver el negocio desde la URL y esperar sesión/negocios antes de
// decidir: antes montaba con ownerView=null y navegaba al inicio en
// el primer efecto, así que el toque del push abría el home aunque el
// negocio sí fuera del usuario. Para admin, además, el negocio puede
// no estar en «mis negocios»: se busca por slug/id y solo se abre si
// la sesión es admin (la RLS de reservations sigue siendo el candado).
import { isBizOwner } from './bizForm.js';

export function parseManageKey(pathname) {
  const segments = String(pathname || '').split('/').filter(Boolean);
  if (segments.length !== 2 || segments[0] !== 'manage') return null;
  try {
    return decodeURIComponent(segments[1]) || null;
  } catch {
    return segments[1] || null;
  }
}

export function businessMatchesManageKey(biz, key) {
  if (!biz || !key) return false;
  return biz.id === key || biz.slug === key
    || (typeof biz.slug === 'string' && biz.slug.endsWith(`-${key}`));
}

export function findManageBusiness(list, key) {
  if (!Array.isArray(list) || !key) return null;
  return list.find((b) => businessMatchesManageKey(b, key)) || null;
}

export function canAccessManageBusiness(biz, { userId = null, isAdmin = false } = {}) {
  if (!biz || !userId) return false;
  return isAdmin === true || isBizOwner(biz, userId);
}

// Negocio a abrir desde el enlace frío, o null si quien mira no es
// dueño ni admin de ese negocio. `ownedList` son los negocios del
// usuario en sesión; `fetchedBiz` es el buscado por slug/id (vía
// admin). Nunca se abre un negocio ajeno a un no-admin.
export function resolveManageBusiness({ ownedList = [], fetchedBiz = null, key = null, userId = null, isAdmin = false } = {}) {
  const owned = findManageBusiness(ownedList, key);
  if (owned && canAccessManageBusiness(owned, { userId, isAdmin })) return owned;
  if (fetchedBiz && businessMatchesManageKey(fetchedBiz, key)
    && canAccessManageBusiness(fetchedBiz, { userId, isAdmin })) return fetchedBiz;
  return null;
}
