import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Tarjeta del pin a pantalla completa en navegación (30 nov 2026,
// Jonathan, con captura navegando a Tía Martina Tlaquepaque, modo
// A pie): 6 cambios en una sola PR — 3 de la tarjeta, la píldora de
// mantenimiento, el 3D (verificado, sin cambio) y la distancia
// repetida.
describe('tarjeta del pin en navegación: 6 cambios (30 nov 2026)', () => {
  const mapSrc = read('../views/MapView.jsx');
  const appSrc = read('../App.jsx');
  const storeSrc = read('../store/useUIStore.js');
  const gmapSrc = read('../components/GMap.jsx');
  // Tarjeta compacta de navegación: del comentario a la barra inferior
  // (1 dic 2026: la maniobra se fusionó dentro de la tarjeta y el
  // panel suelto ya no existe).
  const nav = mapSrc.slice(mapSrc.indexOf('Tarjeta compacta de navegación'), mapSrc.indexOf('Barra inferior — Estado 1'));

  it('1. espacio muerto debajo de las píldoras: chevron y padding inferior justos (E10 intacto)', () => {
    // La banda blanca debajo de la chevron era ~20 px (padding del
    // botón 8+10 + padding inferior de la tarjeta 10): ahora 2+4 y 6.
    // Son 3 botones con ese padding desde el 1 dic 2026: la ⌄ de la
    // compacta va en línea con el resumen, sin padding visible.
    expect((mapSrc.match(/padding: "2px 0 4px"/g) || []).length).toBe(3);
    expect((mapSrc.match(/padding: "12px 14px 6px"/g) || []).length).toBe(2);
    expect(mapSrc).not.toContain('padding: "8px 0 10px"');
    // El área táctil sigue en 44 px (E10): 20 px visibles + 12 px
    // por lado del ::after propio de las chevrons. Son 3 con la clase
    // exacta desde el 1 dic 2026: la ⌄ de la compacta lleva además
    // la clase nav-chevron-inline (su ::after es de 15 px por lado).
    expect((mapSrc.match(/className="press glass-touch nav-chevron"/g) || []).length).toBe(3);
    expect((mapSrc.match(/className="press glass-touch nav-chevron nav-chevron-inline"/g) || []).length).toBe(1);
    expect(mapSrc).toContain('.nav-chevron::after');
    expect(mapSrc).toContain('inset: -12px;');
  });

  it('2. esquinas redondeadas a pantalla completa (la tarjeta no llega hasta arriba)', () => {
    // Las 4 tarjetas (evento, negocio, servicio y compacta) con
    // radio 24 en las cuatro esquinas, también a pantalla completa.
    expect((mapSrc.match(/borderRadius: 24/g) || []).length).toBe(4);
    expect(mapSrc).not.toContain('borderRadius: mapFullScreen ? "0 0 24px 24px" : 24');
    expect(mapSrc).not.toContain('borderTop: mapFullScreen ? "none"');
  });

  it('3. logotipo del negocio junto al nombre, 44 px con esquinas redondeadas', () => {
    // Negocio: logo o primera foto; evento: póster; servicio: emoji.
    expect(nav).toContain('mapPin.logo_url || mapPin.photos?.[0]?.url || mapPin.banner_url');
    expect(nav).toContain('mapPin.img_url || mapPin.img');
    expect(nav).toContain('width: 44, height: 44, borderRadius: 12');
    expect(nav).toContain('⛽');
    expect(nav).toContain('🏧');
    // La cabecera sigue sin ser tocable (revisión de la sección):
    // solo la chevron de abajo despliega.
    expect(nav).toContain('aria-label="Desplegar tarjeta"');
  });

  it('4. la distancia por ruta no se repite: la fila «en línea recta» ya no está en la compacta (1 dic 2026, Jonathan)', () => {
    // Antes arriba decía «A 6.3 km en línea recta • 8.1 km por ruta»
    // y abajo «8.1 km • 1 h 55 min»: el 8.1 km salía dos veces. La #540
    // dejó arriba solo la línea recta; el 1 dic Jonathan eligió
    // quitarla: en navegación no sirve, lo que importa es la ruta.
    // La compacta ya no trae la fila: ni el texto ni el icono pin.
    expect(nav).not.toContain('en línea recta');
    expect(nav).not.toContain('por ruta');
    // El resumen «8.1 km • 1 h 55 min» de la tarjeta se quitó el
    // 2 dic 2026 (Jonathan): la distancia por ruta y el tiempo del
    // modo viven solo en la barra inferior (Estado 1: vista previa;
    // Estado 2: restantes en navegación). La plantilla combinada
    // ya no existe en el fuente.
    expect(mapSrc).not.toContain('${formatRouteDistance(routeInfo.distanceMeters)} • ${formatRouteDuration(routeInfo.durationSeconds)}');
    expect(mapSrc).toContain('{formatRouteDistance(routeInfo.distanceMeters)}');
    expect(mapSrc).toContain('{formatRouteDuration(routeInfo.durationSeconds)}');
    // La línea recta sobrevive SOLO como respaldo cuando Directions
    // falla (E2): sin ruta por carretera es la única distancia que
    // hay. No se borra el helper.
    expect(mapSrc).toContain('routeErrorText');
    expect(mapSrc).toContain('en línea recta');
  });

  it('5. la píldora «Volver a mantenimiento» se oculta en navegación y vuelve al salir', () => {
    // navActive vive en useUIStore (junto a mapFullScreen): MapView
    // la escribe y App.jsx la lee para la píldora.
    expect(storeSrc).toContain('navActive: false');
    expect(storeSrc).toContain('setNavActive:');
    expect(mapSrc).toContain('const navActive = useUIStore(s => s.navActive);');
    expect(mapSrc).toContain('const setNavActive = useUIStore(s => s.setNavActive);');
    expect(mapSrc).not.toContain('const [navActive, setNavActive] = useState(false);');
    // Al desmontar la vista no queda encendida en el store.
    expect(mapSrc).toContain('useUIStore.getState().setNavActive(false)');
    expect(appSrc).toContain('MAINTENANCE_MODE && maintenanceBypass && !navActive');
    // Fuera de navegación la píldora sigue ahí (mismo botón).
    expect(appSrc).toContain('Volver a mantenimiento');
  });

  it('6. 3D en navegación: el tilt 45 ya está aplicado y nada lo resetea (sin cambio)', () => {
    // Diagnóstico 30 nov 2026: el mapa se crea con tilt: 45 y ningún
    // camino (panTo, setZoom, setHeading, fitBounds antes de navegar)
    // lo toca; si en esa zona no se levantan edificios es porque
    // Google no tiene edificios 3D ahí, no por el tilt. No se inventa
    // un cambio: solo se fija que el tilt siga aplicado.
    expect(gmapSrc).toContain('tilt: 45');
    expect(gmapSrc).not.toContain('setTilt(');
  });
});
