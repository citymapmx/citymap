// Rutas en vivo en el mapa (M1, 29 nov 2026, Jonathan: «Rutas dentro
// de la app»).
//
// La ruta por las calles la dibuja `DirectionsService` /
// `DirectionsRenderer` de Google Maps (ver `GMap.jsx`), con su guarda:
// solo si las clases existen. La #519 afirmó que esas clases se habían
// eliminado de la API weekly (v3.66) y las reemplazó por la clase
// `Route` (Routes API, que NO está habilitada para la llave → 403) con
// una línea recta punteada «aproximada» como respaldo. Esa afirmación
// era falsa: verificado en vivo 30 nov 2026, el archivo weekly SÍ
// exporta `DirectionsService` y `DirectionsRenderer` (el constructor
// solo avisa deprecación por consola, sin fecha de retirada). La línea
// punteada se quitó por completo el 30 nov 2026 (Jonathan: «Eso de la
// línea punteada quítalo, no es necesario»): si Directions no existe o
// la ruta falla, no se dibuja ninguna línea, solo se acerca al pin.
//
// Este archivo ya solo guarda los modos de ruta y el formato del
// resumen que muestra la tarjeta del pin (distancia y tiempo de la
// ruta real), más los pasos de la ruta (30 nov 2026, Jonathan: lista
// de pasos en la tarjeta). Los controles viven dentro de la tarjeta
// (`MapView.jsx`, `routeControls`), no en un panel flotante: el panel
// quedaba tapado detrás de la tarjeta (30 nov 2026).

// Modos de ruta (M1): a pie, en auto y en bici. Transporte público
// (5 dic 2026, propuesta 2 elegida por Jonathan): el mismo
// DirectionsService en modo TRANSIT, sin Routes API (da 403) y sin
// línea punteada de respaldo. `kmh` no se usa en ningún sitio (solo
// está en la forma del modo); el de Transporte es orientativo.
export const ROUTE_MODES = [
  { id: "DRIVING", label: "Auto", emoji: "🚗", kmh: 28 },
  { id: "TRANSIT", label: "Transporte", emoji: "🚌", kmh: 18 },
  { id: "WALKING", label: "A pie", emoji: "🚶", kmh: 5 },
  { id: "BICYCLING", label: "Bici", emoji: "🚲", kmh: 15 },
];

export function getRouteMode(id) {
  return ROUTE_MODES.find((m) => m.id === id) || ROUTE_MODES[0];
}

// Color y estilo de la línea de ruta (13 dic 2026, Jonathan: «usa un
// color azul más claro para las rutas» y, al presionar la píldora
// «A pie», «que la animación también sean bolitas», como el tramo
// peatonal que Google ya pinta con bolitas en Transporte). El azul
// claro #29B6F6 reemplaza al #4285F4 en TODOS los modos (auto,
// transporte, a pie y bici): sobre el mapa oscuro resalta mucho más
// y en claro se sigue leyendo porque la línea sube a peso 6 y
// opacidad 0.95 (antes 5 y 0.85). La flecha de navegación no es la
// ruta y se queda en #4285F4.
export const ROUTE_LINE_COLOR = "#29B6F6";

// Opciones de la polilínea del DirectionsRenderer. En «A pie» la
// línea sólida se apaga (opacidad 0) porque la ruta la pintan las
// bolitas animadas de abajo sobre la misma geometría; si el mapa no
// trae Polyline/SymbolPath para dibujarlas, `walkingDots` va en
// falso y la ruta a pie se queda sólida en azul claro (nunca
// invisible). Esto no es la línea punteada recta que se quitó el
// 30 nov: las bolitas siguen las calles de la ruta real.
export function routePolylineOptions(mode, walkingDots = false) {
  return {
    strokeColor: ROUTE_LINE_COLOR,
    strokeWeight: 6,
    strokeOpacity: mode === "WALKING" && walkingDots ? 0 : 0.95,
  };
}

// Bolitas de la ruta a pie: círculos del azul claro con borde blanco
// (el borde las despega tanto del mapa claro como del oscuro),
// repetidos cada 18 px sobre la ruta. `circlePath` es
// google.maps.SymbolPath.CIRCLE, que solo existe en el navegador;
// por eso entra como parámetro y esto se puede probar sin Google.
// `offsetPx` desplaza las bolitas a lo largo de la ruta: al avanzar
// de 0 a 18 px y volver, parece que caminan hacia el destino.
export const WALKING_DOTS_REPEAT_PX = 18;

export function walkingDotsIcons(offsetPx, circlePath) {
  const offset = ((offsetPx % WALKING_DOTS_REPEAT_PX) + WALKING_DOTS_REPEAT_PX)
    % WALKING_DOTS_REPEAT_PX;
  return [{
    icon: {
      path: circlePath,
      scale: 3.2,
      fillColor: ROUTE_LINE_COLOR,
      fillOpacity: 1,
      strokeColor: "#FFFFFF",
      strokeWeight: 1.4,
    },
    offset: `${offset}px`,
    repeat: `${WALKING_DOTS_REPEAT_PX}px`,
  }];
}

export function nextWalkingDotsOffset(offsetPx) {
  return (offsetPx + 1.5) % WALKING_DOTS_REPEAT_PX;
}

// Geometría de las bolitas: la detallada de los pasos, NO el
// overview_path (14 dic 2026, Jonathan: «la ruta a pie con bolitas
// sale entre las casas, no sobre la calle»). El overview_path de
// Directions es una polilínea SIMPLIFICADA para ver la ruta de
// lejos: recorta esquinas y a zoom de calle las bolitas cruzaban
// manzanas y casas. La geometría que sigue las calles es la de
// cada paso (`leg.steps[].path`, la misma que pinta el
// DirectionsRenderer en la línea sólida). Se concatenan los pasos
// sin repetir el punto de unión; el overview solo queda de
// respaldo si los pasos no traen geometría.
export function walkingRoutePath(leg, overviewPath) {
  const path = [];
  for (const step of leg?.steps || []) {
    for (const point of Array.isArray(step?.path) ? step.path : []) {
      const prev = path[path.length - 1];
      const same = prev && point
        && (prev === point
          || (typeof prev.lat === 'function' && typeof point.lat === 'function'
            && prev.lat() === point.lat() && prev.lng() === point.lng()));
      if (!same) path.push(point);
    }
  }
  if (path.length > 1) return path;
  return Array.isArray(overviewPath) ? overviewPath : [];
}

// Cuándo avanzan las bolitas (13 dic 2026: sin gastar batería cuando
// no se ven). Se pausan con la pestaña/app oculta, con el mapa fuera
// de pantalla, con prefers-reduced-motion (quedan fijas, como el
// resto de animaciones de la app) y en navegación cuando la
// posición lleva quieta más de 4 s; en vista previa (sin navegar)
// animan mientras se ven, que es lo que Jonathan pidió al tocar la
// píldora «A pie». Al reanudarse siguen donde iban, sin saltos.
export const WALKING_DOTS_QUIET_MS = 4000;

export function shouldAnimateWalkingDots({
  documentHidden = false,
  mapVisible = true,
  reducedMotion = false,
  navActive = false,
  msSinceNavMove = 0,
} = {}) {
  if (documentHidden || !mapVisible || reducedMotion) return false;
  if (navActive && msSinceNavMove > WALKING_DOTS_QUIET_MS) return false;
  return true;
}

export function formatRouteDistance(distanceMeters) {
  if (!Number.isFinite(distanceMeters)) return "";
  if (distanceMeters < 1000) return `${Math.round(distanceMeters)} m`;
  return `${(distanceMeters / 1000).toFixed(1)} km`;
}

export function formatRouteDuration(seconds) {
  if (!Number.isFinite(seconds)) return "";
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

// Hora estimada de llegada en navegación (30 nov 2026, Jonathan):
// ahora + tiempo restante, en 12 h como en el resto de la app
// («11:26 p. m.», mismo formato que los horarios de eventos y
// reservas). `nowMs` solo existe para poder probarlo con una hora
// fija; en la app siempre es la hora actual.
export function formatArrivalTime(seconds, nowMs = Date.now()) {
  if (!Number.isFinite(seconds)) return "";
  const arrival = new Date(nowMs + Math.max(0, seconds) * 1000);
  return arrival.toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" });
}

// Pasos de la ruta (30 nov 2026): la respuesta de DirectionsService
// ya trae cada paso en `leg.steps` con `instructions` (HTML),
// `distance` y `maneuver`. Se quitan las etiquetas y se deja texto
// plano para la tarjeta: nunca se inyecta ese HTML en el DOM. Las
// instrucciones también traen entidades HTML: se decodifican las
// numéricas (&#8211;, &#x2013;) y las nombradas latinas más comunes
// (&eacute;, &ntilde;) para que las calles no salgan con códigos
// (30 nov 2026, análisis de la sección).
export function stripRouteHtml(html) {
  if (typeof html !== "string") return "";
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (m, h) => decodeNumericEntity(h, 16) ?? m)
    .replace(/&#(\d+);/g, (m, d) => decodeNumericEntity(d, 10) ?? m)
    .replace(/&([a-zA-Z]+);/g, (m, name) => NAMED_HTML_ENTITIES[name] ?? m)
    .replace(/\s+/g, " ")
    .trim();
}

// Entidades HTML nombradas latinas que salen en nombres de calles
// («José», «Niño», «Cañada»): solo las que Google usa en las
// instrucciones; el resto se deja tal cual en vez de inventar.
const NAMED_HTML_ENTITIES = {
  eacute: "é", Eacute: "É", aacute: "á", Aacute: "Á", iacute: "í", Iacute: "Í",
  oacute: "ó", Oacute: "Ó", uacute: "ú", Uacute: "Ú", ntilde: "ñ", Ntilde: "Ñ",
  agrave: "à", Agrave: "À", egrave: "è", Egrave: "È", igrave: "ì", Igrave: "Ì",
  ograve: "ò", Ograve: "Ò", ugrave: "ù", Ugrave: "Ù", acirc: "â", Acirc: "Â",
  ecirc: "ê", Ecirc: "Ê", icirc: "î", Icirc: "Î", ocirc: "ô", Ocirc: "Ô",
  ucirc: "û", Ucirc: "Û", atilde: "ã", Atilde: "Ã", otilde: "õ", Otilde: "Õ",
  auml: "ä", Auml: "Ä", euml: "ë", Euml: "Ë", iuml: "ï", Iuml: "Ï",
  ouml: "ö", Ouml: "Ö", uuml: "ü", Uuml: "Ü", yuml: "ÿ", ccedil: "ç", Ccedil: "Ç",
  szlig: "ß", aelig: "æ", Aelig: "Æ", oslash: "ø", Oslash: "Ø", aring: "å", Aring: "Å",
  hellip: "…", mdash: "—", ndash: "–", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”",
  laquo: "«", raquo: "»", copy: "©", reg: "®", trade: "™", deg: "°", plusmn: "±",
  frac12: "½", frac14: "¼", frac34: "¾", times: "×", divide: "÷", minus: "−",
  euro: "€", pound: "£", yen: "¥", cent: "¢",
};

function decodeNumericEntity(code, base) {
  const n = parseInt(code, base);
  if (!Number.isFinite(n) || n < 0 || n > 0x10ffff) return null;
  try {
    return String.fromCodePoint(n);
  } catch {
    return null;
  }
}

// Icono de maniobra para cada paso (glifo de flecha, no emoji).
const ROUTE_MANEUVER_ICONS = {
  "turn-slight-left": "↰",
  "turn-left": "↰",
  "turn-sharp-left": "↩",
  "uturn-left": "↩",
  "turn-slight-right": "↱",
  "turn-right": "↱",
  "turn-sharp-right": "↪",
  "uturn-right": "↪",
  straight: "↑",
  "ramp-left": "↰",
  "ramp-right": "↱",
  "fork-left": "↰",
  "fork-right": "↱",
  merge: "⤴",
  "roundabout-left": "↻",
  "roundabout-right": "↻",
  ferry: "⛴",
  "keep-left": "↰",
  "keep-right": "↱",
};

export function routeStepManeuverIcon(maneuver) {
  return ROUTE_MANEUVER_ICONS[maneuver] || "→";
}

// Navegación guiada (30 nov 2026): los pasos también llevan su
// geometría (la polilínea del paso) y sus extremos, que es lo que la
// navegación usa para saber cuánto falta para la siguiente maniobra,
// si el usuario se desvió y cuánto queda de ruta. Las coordenadas de
// Google son objetos LatLng con métodos lat()/lng() (no propiedades),
// así que se leen de las dos formas. Sin geometría el paso queda con
// `path: []` y la navegación cae a la línea recta inicio→fin.
function toPlainLatLng(p) {
  if (!p) return null;
  const lat = typeof p.lat === "function" ? p.lat() : p.lat;
  const lng = typeof p.lng === "function" ? p.lng() : p.lng;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

// `leg.steps` → [{ text, distanceMeters, maneuver, path,
// startLocation, endLocation }], solo pasos con texto. Distancia nula
// si el paso no la trae. Con `withTransit` (5 dic 2026, propuesta 2)
// cada paso lleva además su modo de viaje, su duración y, si es un
// tramo en transporte, el detalle de `transit_details` (línea, paradas,
// horas, paradas intermedias): es lo que pinta la línea de tiempo.
// Sin la bandera la forma es exactamente la de siempre, para no
// tocar la navegación guiada ni sus pruebas.
export function parseRouteSteps(leg, withTransit = false) {
  const steps = Array.isArray(leg?.steps) ? leg.steps : [];
  return steps
    .map((s) => {
      const rawPath = Array.isArray(s?.path) ? s.path : [];
      const path = rawPath.map(toPlainLatLng).filter(Boolean);
      const startLocation = toPlainLatLng(s?.start_location);
      const endLocation = toPlainLatLng(s?.end_location);
      // Sin polilínea pero con extremos, la geometría del paso es la
      // línea recta inicio→fin: sin ella la navegación no podría medir
      // nada sobre ese paso.
      const geom = path.length > 0 ? path : [startLocation, endLocation].filter(Boolean);
      const step = {
        text: stripRouteHtml(s?.instructions || ""),
        distanceMeters: typeof s?.distance?.value === "number" ? s.distance.value : null,
        maneuver: typeof s?.maneuver === "string" ? s.maneuver : null,
        path: geom,
        startLocation,
        endLocation,
      };
      if (withTransit) {
        step.travelMode = typeof s?.travel_mode === "string" ? s.travel_mode : null;
        step.durationSeconds = typeof s?.duration?.value === "number" ? s.duration.value : null;
        step.transit = parseTransitStepDetails(s);
      }
      return step;
    })
    .filter((s) => s.text);
}

// Detalle de un tramo en transporte público (5 dic 2026, propuesta
// 2): el tramo trae la línea (nombre corto como TL-2 o C120, color
// oficial, vehículo), la dirección (headsign), las paradas de subida
// y bajada, la hora de salida y llegada y el número de paradas.
// OJO: en la API JS la clave es `transit`, no `transit_details`
// (ese es el nombre en la API REST) — verificado en vivo 5 dic 2026
// con una ruta real Juárez → Zapopan: el paso trae `transit` y
// `transit_details` no existe. Se aceptan las dos por si otra fuente
// trae la forma REST. Sin detalle no hay tramo: null.
// La frecuencia («sale cada N min») NO la devuelve Directions, así
// que no se muestra nunca: nada de frecuencias inventadas.
export function parseTransitStepDetails(s) {
  const d = s?.transit || s?.transit_details;
  if (!d) return null;
  const line = d.line || {};
  const text = (v) => (typeof v === "string" ? v : "");
  return {
    lineName: text(line.name),
    lineShortName: text(line.short_name),
    lineColor: text(line.color),
    lineTextColor: text(line.text_color),
    vehicleType: text(line.vehicle?.type),
    vehicleName: text(line.vehicle?.name),
    headsign: text(d.headsign),
    departureStop: text(d.departure_stop?.name),
    arrivalStop: text(d.arrival_stop?.name),
    departureTimeText: text(d.departure_time?.text),
    arrivalTimeText: text(d.arrival_time?.text),
    numStops: typeof d.num_stops === "number" ? d.num_stops : null,
  };
}

// Icono del vehículo de un tramo en transporte (glifo, no emoji de
// línea: el distintivo de línea es el chip con su color).
const TRANSIT_VEHICLE_ICONS = {
  SUBWAY: "🚈",
  HEAVY_RAIL: "🚆",
  TRAIN: "🚆",
  TRAM: "🚊",
  BUS: "🚌",
  FERRY: "⛴",
  CABLE_CAR: "🚡",
  GONDOLA_LIFT: "🚡",
  FUNICULAR: "🚡",
};

export function transitVehicleIcon(vehicleType) {
  return TRANSIT_VEHICLE_ICONS[vehicleType] || "🚍";
}

// Distintivo de línea (5 dic 2026, propuesta 2): el nombre corto
// (TL-2, C120) sobre el color oficial de la línea que devuelve
// Google; sin color, fondo neutro — nunca se inventa un color de
// línea. Sin nombre no hay chip.
export function transitLineChip(transit) {
  if (!transit) return null;
  const label = transit.lineShortName || transit.lineName || "";
  if (!label) return null;
  return {
    label,
    bg: transit.lineColor || "#475569",
    fg: transit.lineTextColor || "#FFFFFF",
  };
}

// Resumen de una ruta en transporte (5 dic 2026, propuesta 2):
// pasaje (`leg.fare`, solo lo trae TRANSIT), transbordos (un
// transbordo por cada tramo en transporte después del primero, con
// la estación donde se hace) y hora de salida/llegada de todo el
// recorrido. Sin fare Google no publica pasaje: fareText queda ""
// y la tarjeta no pinta la caja del pasaje, nunca un precio
// inventado.
export function parseTransitLeg(leg) {
  const steps = Array.isArray(leg?.steps) ? leg.steps : [];
  const transitSteps = steps.filter((s) => s?.travel_mode === "TRANSIT");
  const fare = leg?.fare || null;
  const text = (v) => (typeof v === "string" ? v : "");
  return {
    fareText: text(fare?.text),
    fareValue: typeof fare?.value === "number" ? fare.value : null,
    fareCurrency: text(fare?.currency),
    transfers: Math.max(0, transitSteps.length - 1),
    transferStations: transitSteps
      .slice(0, -1)
      .map((s) => (s?.transit || s?.transit_details)?.arrival_stop?.name)
      .filter((n) => typeof n === "string" && n),
    departureTimeText: text(leg?.departure_time?.text),
    arrivalTimeText: text(leg?.arrival_time?.text),
  };
}

// Tramos de una ruta en transporte para la navegación guiada
// (5 dic 2026, propuesta 1 elegida por Jonathan: «navegación guiada
// por tramos, igual que en Auto»): los pasos crudos de Directions se
// agrupan en tramos — cada tramo en transporte es un tramo propio
// (una línea), y los pasos a pie seguidos se juntan en un solo tramo
// a pie. Un tramo a pie ENTRE dos tramos en transporte es un
// transbordo. Cada tramo lleva su polilínea concatenada y sus
// extremos, así que la maquinaria de navegación de Auto
// (`updateNavigation`, que solo pide path/startLocation/endLocation/
// distanceMeters) avanza de tramo por proximidad GPS sin tocarse.
export function groupTransitSegments(steps) {
  const list = Array.isArray(steps) ? steps : [];
  const segments = [];
  let walk = null;
  const flushWalk = () => {
    if (walk) segments.push(walk);
    walk = null;
  };
  for (const step of list) {
    if (!step) continue;
    const isTransit = step.travelMode === "TRANSIT" && step.transit;
    if (isTransit) {
      flushWalk();
      segments.push({
        kind: "transit",
        steps: [step],
        path: Array.isArray(step.path) ? [...step.path] : [],
        startLocation: step.startLocation || null,
        endLocation: step.endLocation || null,
        distanceMeters: Number.isFinite(step.distanceMeters) ? step.distanceMeters : null,
        durationSeconds: Number.isFinite(step.durationSeconds) ? step.durationSeconds : null,
        transit: step.transit,
        text: step.text || "",
      });
      continue;
    }
    if (!walk) {
      walk = {
        kind: "walk",
        steps: [],
        path: [],
        startLocation: step.startLocation || null,
        endLocation: null,
        distanceMeters: 0,
        durationSeconds: 0,
        transit: null,
        text: "",
      };
    }
    walk.steps.push(step);
    // La polilínea de un paso empieza donde termina la anterior:
    // sin quitar el punto repetido, el tramo llevaría el cruce dos
    // veces (un tramo de longitud cero que no aporta nada).
    if (Array.isArray(step.path)) {
      const last = walk.path[walk.path.length - 1];
      const first = step.path[0];
      const dup = first && last && last.lat === first.lat && last.lng === first.lng;
      walk.path.push(...(dup ? step.path.slice(1) : step.path));
    }
    walk.endLocation = step.endLocation || walk.endLocation;
    if (Number.isFinite(step.distanceMeters)) walk.distanceMeters += step.distanceMeters;
    if (Number.isFinite(step.durationSeconds)) walk.durationSeconds += step.durationSeconds;
    if (step.text) walk.text = step.text;
  }
  flushWalk();
  // El tramo a pie entre dos transportes es el transbordo.
  for (let i = 0; i < segments.length; i++) {
    if (
      segments[i].kind === "walk" &&
      segments[i - 1]?.kind === "transit" &&
      segments[i + 1]?.kind === "transit"
    ) {
      segments[i].kind = "transfer";
    }
  }
  return segments;
}

// Destino de un tramo a pie: la parada donde se sube al siguiente
// transporte, o el nombre del destino si ya no hay más transportes.
function transitWalkTarget(segments, index, destinationName) {
  const next = Array.isArray(segments) ? segments[index + 1] : null;
  const stop = next?.kind === "transit" ? next.transit?.departureStop : "";
  if (stop) return stop;
  return typeof destinationName === "string" && destinationName.trim()
    ? destinationName.trim()
    : "";
}

// Lo que pinta la barra azul de maniobra para un tramo en la
// navegación guiada de transporte (propuesta 1): el tramo actual en
// grande, como en Auto — «Tramo 2 de 4 · C41-V1» arriba en chico y
// «Sube en Del Ladrillero» abajo en grande. `right` es lo que va a
// la derecha: en transporte, las estaciones que faltan (o la hora de
// llegada del tramo); a pie, null — ahí MapView pone los metros que
// faltan en vivo. `speech` es lo que lee la voz al cambiar de tramo.
// Nada inventado: sin parada, sin línea o sin estaciones, esa parte
// se omite.
export function transitSegmentDisplay(segments, index, destinationName) {
  const list = Array.isArray(segments) ? segments : [];
  const segment = list[index];
  if (!segment) return null;
  const total = list.length;
  const num = `${index + 1} de ${total}`;
  if (segment.kind === "transit" && segment.transit) {
    const t = segment.transit;
    const chip = transitLineChip(t);
    const label = chip?.label || "";
    const stops = t.numStops != null
      ? (t.numStops === 1 ? "1 estación" : `${t.numStops} estaciones`)
      : "";
    const route = t.departureStop && t.arrivalStop
      ? `${t.departureStop} → ${t.arrivalStop}`
      : (segment.text || "");
    return {
      kind: "transit",
      icon: transitVehicleIcon(t.vehicleType),
      chip,
      small: `Tramo ${num}${label ? ` · ${label}` : ""}${t.arrivalStop ? ` → ${t.arrivalStop}` : ""}`,
      big: t.departureStop ? `Sube en ${t.departureStop}` : route,
      right: stops || t.arrivalTimeText || "",
      speech: label && t.headsign
        ? `Sube al ${label} dirección ${t.headsign}`
        : (t.departureStop ? `Sube en ${t.departureStop}` : route),
    };
  }
  const isTransfer = segment.kind === "transfer";
  const target = transitWalkTarget(list, index, destinationName);
  const isLast = index === list.length - 1;
  return {
    kind: segment.kind,
    icon: isTransfer ? "🔀" : isLast ? "📍" : "🚶",
    chip: null,
    small: `Tramo ${num} · ${isTransfer ? "Transbordo" : "A pie"}`,
    big: target ? `Camina hasta ${target}` : "Camina",
    right: null,
    speech: target ? `Camina hasta ${target}` : "Camina",
  };
}

// «Sin transbordos» / «1 transbordo» / «2 transbordos».
export function formatTransfers(n) {
  if (!Number.isFinite(n) || n <= 0) return "Sin transbordos";
  return n === 1 ? "1 transbordo" : `${n} transbordos`;
}
