// Modo del menú: «En el local» o «Para llevar / Domicilio».
//
// El modo decide si el menú permite pedir (botones +, carrito,
// «Agregar promoción») o solo se consulta («Ver promoción», sin
// carrito). Desde nov 2026 (hallazgo #2) el menú ya no pregunta con
// un modal que lo tapa: se muestra con el modo por defecto y el
// visitante cambia cuando quiere desde la píldora del menú. La
// elección se recuerda por negocio en localStorage.

import { safeSetItem } from './safeStorage.js';

export const MENU_INTENT_LOCAL = 'local';
export const MENU_INTENT_DELIVERY = 'delivery';

export function menuIntentKey(businessId) {
  return `intent_${businessId}`;
}

// El pedido del menú llega al panel del negocio y, si hay número,
// también por WhatsApp (14 dic 2026, Jonathan). Sin WhatsApp el menú
// ya no es visor: se puede agregar al carrito y pedir al panel. El
// campo puede venir nulo, vacío o solo con espacios/formato sin
// dígitos; cualquiera de esos casos es «sin WhatsApp» (canal
// adicional apagado, pedido al panel encendido).
export function businessHasWhatsApp(business) {
  const whatsapp = business?.whatsapp;
  return typeof whatsapp === 'string' && /\d/.test(whatsapp);
}

function isValidMenuIntent(value) {
  return value === MENU_INTENT_LOCAL || value === MENU_INTENT_DELIVERY;
}

// Resuelve el modo inicial del menú. Precedencia: solo lectura
// forzado (Presencia pro) siempre es local —como «Estoy en el
// local»— y ni la
// intención explícita (?intent=delivery) ni la guardada en este
// dispositivo lo cambian: entrar directo por la URL del menú también
// abre en local. Catálogo siempre delivery (no tiene modos), salvo
// el solo lectura forzado, que manda; intención explícita (enlace
// con ?intent= o location.state); la guardada en este dispositivo; y
// por defecto delivery, que muestra el menú completo (con pedido)
// sin puerta obligatoria.
export function resolveMenuIntent({ isCatalog, initialIntent, saved, forceLocal }) {
  if (forceLocal) return MENU_INTENT_LOCAL;
  if (isCatalog) return MENU_INTENT_DELIVERY;
  if (isValidMenuIntent(initialIntent)) return initialIntent;
  if (isValidMenuIntent(saved)) return saved;
  return MENU_INTENT_DELIVERY;
}

export function readSavedMenuIntent(businessId) {
  if (!businessId || typeof localStorage === 'undefined') return null;
  try {
    const value = localStorage.getItem(menuIntentKey(businessId));
    return isValidMenuIntent(value) ? value : null;
  } catch {
    return null;
  }
}

export function saveMenuIntent(businessId, intent) {
  if (!businessId || !isValidMenuIntent(intent)) return false;
  return safeSetItem(menuIntentKey(businessId), intent);
}
