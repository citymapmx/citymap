import { useEffect } from 'react';
import { scheduleGoogleMapsPreload } from '../lib/googleMapsPreload.js';

// Precarga de Google Maps (M18): baja el script en segundo plano tras
// el primer pintado + 30 s de espera (H6, 10 dic 2026), para que el mapa
// abra casi al instante la primera vez que se toca sin que su ejecución
// caiga en plena interacción inicial. Mismo patrón de antes (idle con
// tope de 2 s) y misma condición de activación: nunca durante la
// selección de ciudad, solo cuando el contenido de la ciudad ya está
// listo.
//
// 2 dic 2026 (rendimiento gama baja): con la ciudad conocida, la
// precarga espera además a que la primera pantalla esté pintada CON
// fotos (tope 10 s) y se salta con ahorro de datos o conexión lenta.
// Sin ciudad no hay primera pantalla que esperar: camino viejo.
export default function useGoogleMapsPreload(enabled = true, citySlug = null) {
  useEffect(() => {
    if (!enabled) return;
    return scheduleGoogleMapsPreload(window, document, { citySlug });
  }, [enabled, citySlug]);
}
