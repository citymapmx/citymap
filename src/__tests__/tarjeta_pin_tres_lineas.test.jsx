import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Tarjeta del pin: quitar 3 líneas (2 dic 2026, Jonathan, «Quita las
// tres», captura de Fresas con crema Tepic a pantalla completa):
// 1) «Ver pasos (21)», 2) el resumen «210.6 km • 2 h 45 min» debajo
// de las píldoras (solo a pantalla completa, donde la barra inferior
// ya trae lo mismo), 3) «Estás a 189.3 km (662 min en auto) 🚗»
// cuando la ruta ya está calculada. Queda: foto, nombre, Abierto y
// rating, dirección, «Abrir en Google Maps» y las píldoras Auto /
// A pie / Bici. Ni la barra inferior, ni el panel de maniobra de
// navegación, ni la preview de la ficha, ni el menú (S7) se tocan.
//
// Matiz verificado en el código: routeControls devuelve null en
// incrustado (`if (!mapFullScreen) return null`), así que el resumen
// y «Ver pasos» SOLO existían a pantalla completa — en incrustado
// nunca hubo resumen que quitar, y ahí la tarjeta queda intacta.
// Por eso «en incrustado el resumen sigue» se fija como «la tarjeta
// en incrustado no cambia»: sin controles de ruta y con su fila de
// botones y la línea recta cuando no hay ruta.
describe('tarjeta del pin: quitar 3 líneas (2 dic 2026)', () => {
  const mapSrc = read('../views/MapView.jsx');
  // routeControls entero: de su definición al comentario del botón
  // «Iniciar ruta» que lo sigue.
  const rc = mapSrc.slice(mapSrc.indexOf('const routeControls ='), mapSrc.indexOf('El botón «Iniciar ruta» no sale'));
  // Tarjeta compacta de navegación: del comentario a la barra inferior
  // (mismo corte que tarjeta_pin_6_cambios.test.jsx).
  const nav = mapSrc.slice(mapSrc.indexOf('Tarjeta compacta de navegación'), mapSrc.indexOf('Barra inferior — Estado 1'));

  it('1. «Ver pasos» fuera entero: botón, lista desplegable, estado y parámetro', () => {
    expect(mapSrc).not.toContain('Ver pasos (${routeInfo.steps.length})');
    expect(mapSrc).not.toContain('Ocultar pasos');
    expect(mapSrc).not.toContain('showRouteSteps');
    expect(mapSrc).not.toContain('hideSteps');
    expect(mapSrc).not.toContain('aria-expanded={showRouteSteps}');
    // La firma ya no lleva hideSteps ni expandChevron: la compacta
    // pasa solo el modo (5 dic 2026, Jonathan: la tarjeta ya no se
    // despliega en navegación).
    expect(mapSrc).toContain('const routeControls = (onImage) => {');
    expect(mapSrc).toContain('{routeControls(false)}');
    expect(mapSrc).not.toContain('{routeControls(false, (');
    expect(mapSrc).not.toContain('routeControls(false, true');
    // Siguen siendo 4 usos de routeControls: evento, negocio,
    // servicio y compacta.
    expect((mapSrc.match(/\{routeControls\(/g) || []).length).toBe(4);
    // Los pasos siguen existiendo donde hacen falta: vienen en
    // routeInfo (leg.steps) y la navegación los usa para la maniobra.
    expect(mapSrc).toContain('routeInfo?.steps?.length');
    expect(mapSrc).toContain('const navSteps = routeInfo?.steps || []');
  });

  it('2. con ruta calculada la tarjeta ya no trae el resumen «210.6 km • 2 h 45 min»', () => {
    // La plantilla combinada (distancia por ruta • tiempo) ya no
    // existe en el fuente: con routeInfo el bloque devuelve null
    // (o solo la chevron, en la compacta).
    expect(mapSrc).not.toContain('${formatRouteDistance(routeInfo.distanceMeters)} • ${formatRouteDuration(routeInfo.durationSeconds)}');
    expect(rc).toContain('if (routeInfo) {');
    expect(rc).not.toContain('formatRouteDistance(routeInfo.distanceMeters)} • ');
    // La distancia y el tiempo siguen en la barra inferior, que es
    // la que ya los traía: Estado 1 (vista previa) y Estado 2
    // (restantes en navegación).
    expect(mapSrc).toContain('{mapFullScreen && mapPin && routeInfo && !navActive && (');
    expect(mapSrc).toContain('{formatRouteDistance(routeInfo.distanceMeters)}');
    expect(mapSrc).toContain('{formatRouteDuration(routeInfo.durationSeconds)}');
    expect(mapSrc).toContain('{mapFullScreen && navActive && (');
    expect(mapSrc).toContain('navProgress?.remainingSeconds');
    expect(mapSrc).toContain('navProgress?.remainingMeters');
  });

  it('2b. sin ruta el estado sigue: «Calculando ruta…» o la línea recta si Directions falló (E2)', () => {
    // Sin routeInfo no hay barra abajo, así que la tarjeta sigue
    // diciendo en qué está: calculando, o la línea recta del E2.
    expect(rc).toContain('Calculando ruta');
    expect(rc).toContain('routeStatus === "error"');
    expect(rc).toContain('? routeErrorText()');
    expect(mapSrc).toContain('const routeErrorText = () => {');
  });

  it('3. la línea recta «Estás a … km (… min en auto) 🚗» solo se va con ruta calculada', () => {
    // La rama mapa_a_distancia devuelve null si routeInfo existe;
    // mientras la ruta se calcula (o falló) es la única distancia
    // que hay y se queda.
    expect(mapSrc).toContain('mapa_a_distancia');
    const capsule = mapSrc.slice(mapSrc.indexOf('SMART CONTEXT CAPSULE'), mapSrc.indexOf('Sin «Cómo llegar»'));
    expect(capsule).toContain('if (routeInfo) return null;');
    // Las demás ramas de la cápsula no se tocan: son contexto
    // (a unos pasos, desayunar, comer, nocturno), no la línea recta.
    expect(mapSrc).toContain('mapa_a_pasos');
    expect(mapSrc).toContain('mapa_para_desayunar');
    expect(mapSrc).toContain('mapa_para_comer');
    expect(mapSrc).toContain('mapa_nocturno');
    // La fila «A … de ti» de la tarjeta de servicio no es esta
    // línea y se queda.
    expect(mapSrc).toContain('})()} de ti</span>');
  });

  it('en incrustado la tarjeta no cambia: sin controles de ruta y con sus botones', () => {
    // routeControls devuelve null en incrustado: ahí nunca hubo
    // resumen ni «Ver pasos», y la fila de botones sigue detrás de
    // !mapFullScreen.
    expect(rc).toContain('if (!mapFullScreen) return null;');
    expect(mapSrc).toContain('{!mapFullScreen && (\n                <div style={{ display: "flex", gap: 8 }}>');
    // «Abrir en Google Maps» ya NO está en la tarjeta del pin:
    // se quitó el 5 dic 2026 (Jonathan: es la competencia).
    expect(mapSrc).not.toContain('mapa_abrir_google_maps');
    expect(mapSrc).not.toContain('Abrir en Google Maps');
  });

  it('la compacta en navegación: sin chevron para desplegar (5 dic 2026, Jonathan)', () => {
    // En navegación la tarjeta es compacta y ya no se despliega: la
    // chevron ⌄ de arriba no le ve función. No queda ni la de
    // desplegar ni las de compactar, ni el estado que las movía.
    // Con ruta, routeControls no pinta nada debajo de las píldoras.
    expect(nav).toContain('{routeControls(false)}');
    expect(nav).not.toContain('routeControls(false, (');
    expect(rc).toContain('if (routeInfo) {');
    expect(mapSrc).not.toContain('aria-label="Desplegar tarjeta"');
    expect(mapSrc).not.toContain('aria-label="Compactar tarjeta"');
    expect(mapSrc).not.toContain('navCardExpanded');
    expect(mapSrc).not.toContain('setNavCardExpanded');
    expect(mapSrc).not.toContain('expandChevron');
  });

  it('el panel de maniobra al navegar sigue funcionando', () => {
    // La sección oscura de la maniobra se define con la última
    // maniobra y se monta en la compacta y en las tarjetas
    // completas (4 montajes): 2 con sangrado (servicio y compacta,
    // tarjetas con padding) y 2 sin margen (evento y negocio,
    // tarjetas sin padding, MAPA-R15, 4 dic 2026); los pasos la
    // alimentan. En Transporte no se monta: ahí va la barra de tramos.
    expect(mapSrc).toContain('const navManeuverSection = navActive && routeMode !== "TRANSIT" && maneuverStep && maneuverSplit');
    expect((mapSrc.match(/\{navManeuverSection\}/g) || []).length).toBe(2);
    expect((mapSrc.match(/\{navManeuverSectionInset\}/g) || []).length).toBe(2);
    expect(mapSrc).toContain('const navManeuverSectionInset = navActive && routeMode !== "TRANSIT" && maneuverStep && maneuverSplit');
    // 6 dic 2026, Jonathan: sin emoji en la barra de maniobra —
    // el icono de maniobra ya no se pinta (la dirección sigue en
    // el texto de la acción); la distancia sí se queda.
    expect(mapSrc).not.toContain('routeStepManeuverIcon(maneuverStep.maneuver)');
    expect(nav).toContain('navManeuverSection');
    // Las píldoras de modo siguen dentro de la tarjeta.
    expect(rc).toContain('ROUTE_MODES.map');
    expect(rc).toContain('changeRouteMode(m.id)');
  });
});
