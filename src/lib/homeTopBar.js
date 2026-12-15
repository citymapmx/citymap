// Barra superior de cristal en el inicio: nació sólida el 11 dic 2026
// (blanca en claro, #141416 en oscuro) porque hamburguesa y mundo en
// blanco no se veían sobre fotos claras. El 13 dic 2026 Jonathan pidió
// «Quiero que la barra de arriba tenga el mismo efecto que la de
// abajo»: ahora es el cristal translúcido de la barra inferior
// (fondo al 82% + blur 8px, claro y oscuro) desde el primer momento,
// igual arriba y al bajar, sin salto. Al 82% logo e iconos en contraste
// se siguen leyendo sobre cualquier foto.
//
// La condición es la misma que ya marcaba «los botones flotan sobre la
// foto»: ciudad con foto de fondo y ruta de inicio de ciudad o de
// categoría. Fuera de ahí (Revista, Mapa, Eventos, ciudades sin foto)
// la barra queda como estaba: transparente arriba y de cristal al
// bajar (el mismo cristal de la barra inferior). App.jsx (la barra) y HomeHero.jsx (quitar su logo duplicado y
// bajar el contenido para que la barra no lo tape) comparten este
// helper para no divergir.
//
// En citymap.world la ruta canónica lleva prefijo de país
// (/es/madrid, /es/madrid/c/restaurantes). Hay que quitarlo antes de
// comparar: comparar contra /madrid dejaba Madrid sin barra de cristal
// aunque el JS nuevo sí hubiera cargado (11 dic 2026).

import { parseSegments } from './domain.js';

export const HOME_TOP_BAR_HEIGHT = 50; // px, más el safe-area superior

export function hasHomeTopBar({ pathname, activeCity, hasCityPhoto }) {
  if (!hasCityPhoto || !activeCity) return false;
  const { segments } = parseSegments(String(pathname || '').split('/').filter(Boolean));
  return segments[0] === activeCity
    && (segments.length === 1 || (segments.length > 2 && segments[1] === 'c'));
}

// Fondo de cristal de la barra superior: EXACTAMENTE el de la barra
// inferior (BottomNav.jsx), pedido de Jonathan 13 dic 2026 «Quiero que
// la barra de arriba tenga el mismo efecto que la de abajo». Sustituye
// al fondo sólido del 11 dic (blanco/#141416): translúcido al 82% con
// blur(8px) en App.jsx, en claro y en oscuro, para que el contenido se
// vea desenfocado al pasar por debajo igual que abajo.
export function glassTopBarBackground(dark) {
  return dark ? "rgba(24,24,27,0.82)" : "rgba(255,255,255,0.82)";
}
