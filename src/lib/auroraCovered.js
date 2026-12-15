// Aurora que pausa tapada (11 dic 2026, hallazgo 1 de la auditoría de
// desperdicio, elección de Jonathan «A · Aurora que pausa tapada»): la
// aurora (CosmicBackground) vive fija detrás de toda la app y animaba
// sus 5 manchas con blur también cuando una vista opaca la cubría por
// completo — mapa a pantalla completa, menú, ficha y detalle de
// evento —, multiplicando además el costo de todo el cristal encima.
// Aquí se decide SOLO si está tapada del todo: si se ve aunque sea
// parcialmente (inicio, Revista, Eventos, paneles y hojas con fondo
// oscurecido translúcido, selector de ciudades), sigue animando igual
// que siempre. La pausa en segundo plano la maneja el propio
// CosmicBackground con visibilitychange.
import { isBusinessDetailPath } from './categoryRouting.js';
import { isMenuPath } from './menuRoute.js';
import { isLegacyOwnerPanelPath, isOwnerPanelPath } from './ownerPanelLink.js';

export function isAuroraCovered({ pathname = '', isWorld = false, mapFullScreen = false, hasSelectedEvent = false } = {}) {
  // Mapa a pantalla completa (incluye navegación): contenedor fijo
  // opaco (MapView, background T.bg) sobre toda la ventana.
  if (mapFullScreen) return true;
  // Detalle de evento abierto como modal: fijo inset 0 con fondo
  // opaco (EventDetailModal), abra por ruta o desde una tarjeta.
  if (hasSelectedEvent) return true;
  // Ficha de negocio: fija inset 0 con fondo plano opaco (DetailView,
  // sin aurora desde la #630). /reservar cuelga de la ficha.
  if (isBusinessDetailPath(pathname, isWorld)) return true;
  // Detalle de evento por ruta /evento/:ciudad/:slug.
  if (String(pathname || '').startsWith('/evento/')) return true;
  // Menú de un negocio: MenuView raíz opaca minHeight 100vh.
  if (isMenuPath(pathname)) return true;
  // Panel de administración /mipanel (y la ruta vieja
  // /<slug>/panel que redirige ahí) y Herramientas directo:
  // pantallas opacas de pantalla completa.
  if (isOwnerPanelPath(pathname) || isLegacyOwnerPanelPath(pathname)) return true;
  if (String(pathname || '') === '/herramientas') return true;
  return false;
}
