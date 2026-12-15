import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

// ── Fluidez del mapa, 3ª tanda (REPORTE-3, 3 dic 2026) ──
// R11 (efecto de servicios frágil), N-M1 (cambiar de tema recrea
// el mapa entero), R6 (otro pin en navegación reorienta en silencio
// desde el origen viejo) y N-R2 (el memo de GMap omite props y
// congela cierres viejos). Como los demás tests de la sección, son
// aserciones sobre el texto fuente y funciones puras: no cubren el
// comportamiento en runtime (eso se verificó con la app construida).

const readSource = (rel) =>
  fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('fluidez 3: R11 — efecto de servicios', () => {
  const gmap = readSource('../components/GMap.jsx');

  it('la guarda de 1 km ya no depende de que haya pines', () => {
    // En una zona sin servicios el centro consultado queda registrado
    // igual: no se vuelve a pedir hasta alejarse 1 km.
    expect(gmap).not.toContain('utilityPins.current.length > 0');
    expect(gmap).toContain('servicesPendingRef.current.size === 0');
    expect(gmap).toContain('const sameZone = lastCenter &&');
  });

  it('los tipos pendientes se registran por zona', () => {
    expect(gmap).toContain('const servicesPendingRef = useRef(new Set(UTILITY_TYPES));');
    expect(gmap).toContain('servicesPendingRef.current = new Set(UTILITY_TYPES);');
    expect(gmap).toContain('[...servicesPendingRef.current].forEach((type) => loadType(type));');
    // Un resultado vacío también se marca como cargado: si no, la
    // zona vacía se re-preguntaría en cada cambio de GPS.
    expect(gmap).toContain('servicesPendingRef.current.delete(type);');
  });

  it('el reintento vive fuera del cleanup del efecto', () => {
    // El temporizador solo despierta el efecto (bump) si el centro
    // no cambió; el cleanup del efecto ya no cancela temporizadores.
    expect(gmap).toContain('servicesCenterRef.current === retryCenter');
    expect(gmap).toContain('setServicesSeq((s) => s + 1)');
    // 5 dic 2026: `isMexico` se suma a las deps para re-pedir los
    // servicios si el país corrige al cargar `cities`.
    expect(gmap).toContain('[ok, mapReady, cityKey, hasUserLocation, userLocation, servicesSeq, isMexico, cityCenter]');
    // Un solo reintento por tipo y zona.
    expect(gmap).toContain('const servicesRetriedRef = useRef(new Set());');
    expect(gmap).toContain('servicesRetriedRef.current.has(type)');
    // Los temporizadores solo se limpian al desmontar el mapa.
    expect(gmap).toContain('servicesRetryTimersRef.current.forEach((t) => clearTimeout(t));');
  });

  it('una consulta en vuelo no se duplica si el GPS cambia antes de que llegue', () => {
    // Carrera cazada en la verificación real: dos cambios de GPS en
    // <0,5 s pedían el mismo tipo 3 veces porque la guarda solo
    // miraba `pending` (vacío solo cuando llega la respuesta).
    expect(gmap).toContain('const servicesInFlightRef = useRef(new Set());');
    expect(gmap).toContain('if (servicesInFlightRef.current.has(type)) return;');
    expect(gmap).toContain('servicesInFlightRef.current.add(type);');
    // La consulta se libera al resolverse (éxito o fallo).
    expect(gmap).toContain('servicesInFlightRef.current.delete(type);');
    // Si la ejecución vieja se canceló con la consulta en vuelo, el
    // tipo sigue pendiente: se despierta el efecto para que la
    // ejecución vigente lo pida (en éxito y en fallo).
    expect(gmap).toContain('if (servicesPendingRef.current.has(type)) setServicesSeq((s) => s + 1);');
  });

  it('el comentario desactualizado de las dependencias está corregido', () => {
    expect(gmap).not.toContain('y `userLocation`\n  // tampoco (su cambio continuo');
    expect(gmap).toContain('SÍ está (R11');
  });
});

describe('fluidez 3: tema del mapa claro/oscuro (14 dic 2026)', () => {
  const gmap = readSource('../components/GMap.jsx');

  it('ThemedGMap remonta SOLO al cambiar de tema, conservando la cámara', () => {
    // colorScheme de Google es de solo-inicialización: el
    // setOptions de N-M1 no cambiaba nada y el mapa creado en
    // oscuro se quedaba oscuro en modo claro (Jonathan, 14 dic).
    expect(gmap).toContain("return <GMap key={dark?'dark':'light'} {...props} dark={dark} camera={camera}/>;");
    expect(gmap).not.toContain('map.current.setOptions({');
  });

  it('la instancia nace con el colorScheme y estilos del modo', () => {
    expect(gmap).toContain("colorScheme: dark ? 'DARK' : 'LIGHT',");
    expect(gmap).toContain('styles: buildMapStyles(dark)');
    // buildMapStyles vive en lib/mapStyles.js desde el 14 dic 2026
    // (lo comparte MapPicker); GMap lo importa.
    expect(gmap).toContain('import { buildMapStyles } from "../lib/mapStyles.js";');
  });
});

describe('fluidez 3: R6 — otro pin en navegación sale limpio', () => {
  const mapView = readSource('../views/MapView.jsx');

  it('al tocar otro pin navegando se sale de navegación antes de cambiar el pin', () => {
    expect(mapView).toContain(
      'if (navActive && mapPin && mapPin.id !== b.id) stopNavigationRef.current();',
    );
    expect(mapView).toContain('setMapPin(p => p?.id === b.id ? null : b);');
  });
});

describe('fluidez 3: N-R2 — memo de GMap sin cierres viejos', () => {
  const gmap = readSource('../components/GMap.jsx');

  it('el comparador también mira dark, radiusKm, camera y los setters de ruta', () => {
    expect(gmap).toContain('prev.dark === next.dark');
    expect(gmap).toContain('prev.radiusKm === next.radiusKm');
    expect(gmap).toContain('prev.camera === next.camera');
    expect(gmap).toContain('prev.onRouteInfo === next.onRouteInfo');
    expect(gmap).toContain('prev.onRouteStatus === next.onRouteStatus');
  });

  it('onPin y onRequestLocation se leen por ref, no por identidad', () => {
    expect(gmap).toContain('const onPinRef = useRef(onPin);');
    expect(gmap).toContain('onPinRef.current = onPin;');
    expect(gmap).toContain('const onRequestLocationRef = useRef(onRequestLocation);');
    expect(gmap).toContain('onRequestLocationRef.current = onRequestLocation;');
    // Los cierres viejos ya no se usan en ningún consumo.
    expect(gmap).not.toContain('onPin(biz)');
    expect(gmap).not.toContain('onPin({');
    expect(gmap).not.toContain('if (!onPin) return;');
    expect(gmap).toContain('onPinRef.current?.(biz)');
    expect(gmap).toContain('onPinRef.current({ ...ev, _isEvent: true })');
    // 15 dic 2026: «Mi ubicación» instantáneo pide el fix fresco por
    // el ref (sin callback: devuelve promesa) y vuela antes con la
    // última ubicación; sigue leyéndose por ref, no por identidad.
    expect(gmap).toContain('() => onRequestLocationRef.current()');
  });
});
