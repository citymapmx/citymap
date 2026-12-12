// Barra superior sólida en el inicio (11 dic 2026, elección de Jonathan
// «La a y b para claro y oscuro» sobre previews con foto real): los
// botones hamburguesa y mundo flotaban en blanco sobre la foto del hero
// y en fotos claras (Madrid, Tlaquepaque) no se veían. Ahora en el
// inicio la barra global se ve desde el primer momento como barra
// sólida — blanca con logo e iconos oscuros en modo claro (opción A),
// oscura #141416 con logo e iconos blancos en modo oscuro (opción B) —
// igual arriba y al bajar, sin salto ni cambio brusco al hacer scroll.
//
// La condición es la misma que ya marcaba «los botones flotan sobre la
// foto»: ciudad con foto de fondo y ruta de inicio de ciudad o de
// categoría. Fuera de ahí (Revista, Mapa, Eventos, ciudades sin foto)
// la barra queda como estaba: transparente arriba y cristal/sólida al
// bajar. App.jsx (la barra) y HomeHero.jsx (quitar su logo duplicado y
// bajar el contenido para que la barra no lo tape) comparten este
// helper para no divergir.
//
// En citymap.world la ruta canónica lleva prefijo de país
// (/es/madrid, /es/madrid/c/restaurantes). Hay que quitarlo antes de
// comparar: comparar contra /madrid dejaba Madrid sin barra sólida
// aunque el JS nuevo sí hubiera cargado (11 dic 2026).

import { parseSegments } from './domain.js';

export const HOME_TOP_BAR_HEIGHT = 50; // px, más el safe-area superior

export function hasSolidHomeTopBar({ pathname, activeCity, hasCityPhoto }) {
  if (!hasCityPhoto || !activeCity) return false;
  const { segments } = parseSegments(String(pathname || '').split('/').filter(Boolean));
  return segments[0] === activeCity
    && (segments.length === 1 || (segments.length > 2 && segments[1] === 'c'));
}

// Fondo sólido de la barra en el inicio por modo. En claro es el blanco
// de la preview A (el mismo T.bg del tema claro); en oscuro el #141416
// de la preview B.
export function solidHomeTopBarBackground(dark, lightBackground) {
  return dark ? "#141416" : lightBackground;
}
