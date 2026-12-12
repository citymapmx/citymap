// Kit «Compartir mi menú» (opción A del panel, Jonathan, 11 dic 2026):
// botón del dueño que abre una hoja con WhatsApp, Instagram, copiar
// enlace y QR, todo apuntando al enlace directo del menú.
//
// Solo negocios con menú activo y WhatsApp: sin WhatsApp el menú es
// visor y el kit no debe prometer pedidos (regla del 11 dic). El plan
// debe permitir menú (bizCanHaveMenu, el mismo portón de la ficha) y
// el negocio estar aprobado. Que tenga platillos con precio lo sabe
// la hoja al cargar (loadMenuItems); aquí hasMenuItems es opcional:
// si se conoce y es falso, no hay kit.
import { bizCanHaveMenu } from './antojos.js';
import { buildCityUrl } from './domain.js';
import { businessHasWhatsApp } from './menuIntent.js';
import { cleanCityPrefix } from './utils.js';

export const MENU_KIT_ACTIONS = ['whatsapp', 'instagram', 'copiar', 'qr'];

// ¿Se le ofrece el kit a este negocio? isOwner/isAdmin: el botón vive
// en «Mi Negocio» (solo negocios propios) y el admin también puede
// abrirlo; un visitante nunca.
export function canShareMenuKit(biz, { isOwner = false, isAdmin = false, hasMenuItems = null } = {}) {
  if (!biz || (!isOwner && !isAdmin)) return false;
  if (biz.status && biz.status !== 'approved') return false;
  if (!bizCanHaveMenu(biz)) return false;
  if (!businessHasWhatsApp(biz)) return false;
  if (hasMenuItems === false) return false;
  return true;
}

// Enlace canónico del menú en SU dominio: México →
// citymap.mx/<ciudad>/<slug>/menu; extranjero →
// www.citymap.world/<país>/<ciudad>/<slug>/menu (buildCityUrl ya pone
// dominio y prefijo; buildMenuShareUrl de shareCard.js no lleva
// prefijo de país y en .world caía como ficha, lección de menuRoute).
export function buildMenuKitUrl(biz, cities = []) {
  const city = biz?.city_slug || '';
  const slug = cleanCityPrefix(biz?.slug || biz?.id || '', city);
  if (!city || !slug) return null;
  return `${buildCityUrl(city, cities)}/${slug}/menu`;
}

// Mensaje ya escrito para WhatsApp: nombre del negocio y enlace
// directo al menú, listo para enviar a clientes.
export function buildMenuKitWhatsAppMessage(biz, url) {
  if (!url) return '';
  const name = String(biz?.name || '').trim();
  return name
    ? `¡Hola! Ya puedes ver nuestro menú y pedir por WhatsApp en ${name}: ${url}`
    : `¡Hola! Ya puedes ver nuestro menú y pedir por WhatsApp: ${url}`;
}

export function buildMenuKitWhatsAppUrl(biz, url) {
  const message = buildMenuKitWhatsAppMessage(biz, url);
  return message ? `https://wa.me/?text=${encodeURIComponent(message)}` : null;
}
