import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// «Iniciar ruta» desde la primera tarjeta (1 dic 2026, Jonathan
// eligió la opción A con capturas: Tía Martina Tlaquepaque): el
// segundo paso —la vista previa a pantalla completa— no es necesario.
// Hoy es: tocas el pin, tocas «Ruta», y luego «Iniciar ruta». Ahora
// la primera tarjeta ya trae «Iniciar ruta» y arranca la navegación
// en un toque. La vista previa no se pierde: si amplías el mapa
// antes de iniciar, ahí sigue la ruta dibujada con los pasos y el
// modo. Vale para las tres tarjetas (negocio, evento y servicio).
describe('iniciar ruta desde la primera tarjeta (1 dic 2026)', () => {
  const mapSrc = read('../views/MapView.jsx');

  it('las tres tarjetas en incrustado traen «Iniciar ruta», no «Ruta»', () => {
    // Definición + 3 usos (evento con stopPropagation, negocio y
    // servicio con referencia directa).
    expect((mapSrc.match(/startRouteFromCard/g) || []).length).toBe(4);
    expect(mapSrc).toContain('onClick={(e) => { e.stopPropagation(); startRouteFromCard(); }}');
    expect((mapSrc.match(/onClick=\{startRouteFromCard\}/g) || []).length).toBe(2);
    // Los 3 botones dicen «Iniciar ruta» (píldora del evento sin
    // icono; negocio y servicio con icono nav, como la barra de la
    // vista previa).
    expect((mapSrc.match(/Iniciar ruta<\/button>/g) || []).length).toBe(3);
    // (1 dic 2026, tarjetas de navegación siempre claras): los iconos
    // usan navT, la paleta de la tarjeta (clara en navegación).
    // (2 dic 2026, mismo peso visual): los dos botones con icono usan
    // el mismo color que «Ver detalles» (navT.bg, el texto sobre el
    // fondo invertido) — antes el de negocio llevaba navT.text.
    expect((mapSrc.match(/<Icon name="nav" size=\{13\} color=\{navT\.bg\} \/> Iniciar ruta<\/button>/g) || []).length).toBe(2);
    expect(mapSrc).not.toContain('<Icon name="nav" size={13} color={navT.text} /> Iniciar ruta</button>');
    // Ya no queda ningún botón «Ruta» ni el viejo openRoute.
    expect(mapSrc).not.toContain('>Ruta</button>');
    expect(mapSrc).not.toContain('onClick={openRoute}');
    expect(mapSrc).not.toContain('const openRoute');
  });

  it('el botón sigue oculto a pantalla completa (ahí ya estás dentro)', () => {
    // La barra inferior de la vista previa ya trae su propio
    // «Iniciar ruta»; a pantalla completa el de la tarjeta no hace
    // falta. Vale para las tres tarjetas.
    expect(mapSrc).toContain('const hideRouteButton = mapFullScreen');
    expect((mapSrc.match(/\{!hideRouteButton &&/g) || []).length).toBe(3);
  });

  it('al tocarlo pide GPS si falta, amplía el mapa y marca arrancar al llegar la ruta (con GPS)', () => {
    // La ruta solo se pide a pantalla completa (GMap): en incrustado
    // no hay routeInfo todavía, así que el tap no puede arrancar
    // directo — deja la bandera y la navegación arranca sola en
    // cuanto Directions devuelve los pasos.
    expect(mapSrc).toContain('const startRouteFromCard = () => {');
    // R1 (1 dic 2026): el permiso de orientación se pide en el tap,
    // dentro del gesto; el arranque corre después, en un efecto.
    expect(mapSrc).toContain('askCompassPermissionOnce();');
    // R2 (1 dic 2026): sin GPS NO se deja la bandera puesta — se
    // pide la ubicación, se avisa y se amplía a la vista previa; la
    // navegación solo arranca con otro tap en «Iniciar ruta».
    expect(mapSrc).toContain('if (!userCoords) {');
    expect(mapSrc).toContain('toast$("Activa tu ubicación para iniciar la ruta");');
    expect(mapSrc).toContain('startNavWhenReadyRef.current = mapPin.id ?? mapPin.slug ?? null;');
    expect(mapSrc).toContain('setMapFullScreen(true);');
    expect(mapSrc).toContain('const startNavWhenReadyRef = useRef(null);');
  });

  it('la navegación arranca sola al llegar la ruta y la bandera se limpia si no hay ruta o no hay GPS', () => {
    // Efecto sobre routeInfo/routeStatus: con pasos, arranca; si
    // Directions falló, se limpia la bandera y queda la vista previa
    // como hoy (tarjeta a pantalla completa con la línea recta).
    expect(mapSrc).toContain('if (!startNavWhenReadyRef.current) return;');
    expect(mapSrc).toContain('if (routeInfo?.steps?.length) {');
    expect(mapSrc).toContain('startNavWhenReadyRef.current = null;\n      startNavigation();');
    expect(mapSrc).toContain('} else if (routeStatus === "error" || routeStatus === "no-transit") {');
    // R2: sin GPS la ruta queda en 'idle' y la bandera tampoco se
    // quedaría colgada: se limpia para no arrancar sola al conceder
    // el permiso después.
    expect(mapSrc).toContain('if (routeStatus === "idle" && !userCoords) { startNavWhenReadyRef.current = null; return; }');
    // Si se cierra el pin o se reduce el mapa antes de que llegue
    // la ruta, la bandera se limpia: no se arranca nada solo.
    expect(mapSrc).toContain('if (!mapPin || !mapFullScreen) { startNavWhenReadyRef.current = null; return; }');
    // MAPA-R3: la bandera guarda el id del pin que pidió la ruta; si
    // el pin actual es otro, se limpia sin arrancar.
    expect(mapSrc).toContain("if ((mapPin.id ?? mapPin.slug) !== startNavWhenReadyRef.current) { startNavWhenReadyRef.current = null; return; }");
    expect(mapSrc).toContain('}, [routeInfo, routeStatus, mapPin, mapFullScreen, userCoords]);');
  });

  it('la vista previa sigue existiendo al ampliar el mapa (píldoras, pasos y su propio «Iniciar ruta»)', () => {
    // Ampliar con ⤢ muestra la ruta dibujada y la barra inferior
    // con «Iniciar ruta» como antes: solo se salta el paso, no se
    // quita la previa.
    expect(mapSrc).toContain('{mapFullScreen && mapPin && routeInfo && !navActive && (');
    expect(mapSrc).toContain('onClick={() => startNavigation()}');
    expect(mapSrc).toContain('{routeControls(false)}');
    expect(mapSrc).toContain('{routeControls()}');
    // startNavigation sigue exigiendo pasos: sin ruta no arranca.
    expect(mapSrc).toContain('if (!mapPin || !routeInfo?.steps?.length) return;');
    // La navegación activa sigue con su barra de «Finalizar».
    expect(mapSrc).toContain('onClick={stopNavigation}');
    expect(mapSrc).toContain('Finalizar');
  });
});
