// Firmas del reloj global (11 dic 2026, auditoría de desperdicio,
// tanda 3, hallazgo 8): el reloj cambiaba cada minuto y repintaba
// Inicio, Ficha y Eventos enteros aunque nada visible hubiera
// cambiado. Ahora cada vista se suscribe a una firma (cadena) de lo
// que de verdad depende de la hora: si la firma no cambia, zustand
// no repinta. La firma de abiertos se calcula sobre los negocios
// del pool con los mismos dos criterios que usan las listas del
// inicio («cierra en más de 0 minutos» y «abierto ahora»), así que
// ninguna transición de horario se pierde: en cuanto un negocio
// abre o cierra, la firma cambia y las listas se re-evalúan.
import { getMinutesToClose, isOpenNow } from './utils.js';

// Día UTC en formato ISO (el mismo que usaba el memo de banners con
// now.toISOString().split('T')[0]).
export function utcDayKey(now) {
  return now.toISOString().split('T')[0];
}

// Hora local del dispositivo (0–23): la franja de las listas por
// horario se calcula con getHours(), igual que antes.
export function localHourKey(now) {
  return now.getHours();
}

// Firma de estados abierto/cerrado del pool: un par de bits por
// negocio, en el orden del pool. Pool vacío → cadena vacía. Los dos
// criterios se evalúan tal como los evalúan las listas: minutos al
// cierre sin zona explícita (la de la ciudad en window.CITY_TZ) y
// abierto ahora con la zona de la ciudad activa.
export function openStatesSignature(businesses, timeZone, now) {
  if (!businesses || businesses.length === 0) return '';
  let sig = '';
  for (const b of businesses) {
    sig += getMinutesToClose(b, undefined, now) > 0 ? '1' : '0';
    sig += isOpenNow(b, timeZone, now) ? '1' : '0';
  }
  return sig;
}
