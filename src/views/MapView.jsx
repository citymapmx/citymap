import SectionCategoryBar from '../components/ui/SectionCategoryBar.jsx';
import { Suspense, useCallback, useEffect, useMemo, useState, useRef } from "react";
import { m, AnimatePresence } from "framer-motion";
import { FONT_BIZ } from "../lib/constants.js";

import { getThumbUrl, getThumbSrcSet, photoCrossOrigin, getScheduleStatus, isNear, getKm, isOpenNow, iconFile, categoryEmoji, bizEmoji } from "../lib/utils";
import { ROUTE_MODES, getRouteMode, formatRouteDistance, formatRouteDuration, formatArrivalTime, formatTransfers, transitLineChip, transitVehicleIcon, groupTransitSegments, transitSegmentDisplay } from "../lib/route.js";
import { updateNavigation, splitStepInstruction, bearingFromAnchor, routeStartBearing, resolveNavHeading, NAV_GPS_FRESH_MS, NAV_OFF_ROUTE_FIXES, NAV_BAD_FIX_ACCURACY_METERS, NAV_LOW_ACCURACY_RECOVER_FIXES, nextOffRouteStreak } from "../lib/navigation.js";
import { speakManeuver, stopNavVoice, speechSupported, maneuverSpeechText, createSpokenTracker, createManeuverSpeechTracker, primeNavVoices } from "../lib/navVoice.js";
import { snapNavPosition } from "../lib/navSmoothing.js";
import { watchCompass, requestCompassPermission, headingDelta } from "../lib/compass.js";
import { isGeolocationAvailable, watchGeolocation } from "../lib/geolocationSource.js";
import { filterNearbyByActiveCity, belongsToActiveCity } from "../lib/nearby.js";
import { getCityCenter } from "../lib/mapCentering.js";
import { useAppContext } from "../context/AppContext";
import { useUIStore } from "../store/useUIStore.js";
import { useDataStore } from "../store/useDataStore.js";
import { useAuthStore } from "../store/useAuthStore.js";
import { useShallow } from 'zustand/react/shallow';
import Icon from "../components/ui/Icon.jsx";
import { useTranslation } from "../hooks/useTranslation.js";
import { prefersReducedMotion } from "../lib/smoothScroll.js";
import { safeAreaTop } from "../lib/safeArea.js";
import { displayRating, formatReviewCount, shouldShowRating } from "../lib/googleRatings.js";

// Aplica una alternativa de transporte a un routeInfo (5 dic 2026):
// distancia, duración, pasos y resumen de esa alternativa (ya vienen
// en routeInfo.alternatives). Lo usan tanto elegir en la vista previa
// como conservar la elegida al llegar una ruta nueva navegando.
const withRouteAlternative = (info, index) => {
  const alt = info?.alternatives?.[index];
  if (!alt) return info;
  return {
    ...info,
    distanceMeters: alt.distanceMeters ?? info.distanceMeters,
    durationSeconds: alt.durationSeconds ?? info.durationSeconds,
    steps: alt.steps || info.steps,
    transit: alt.transit || info.transit,
    selectedAlt: index,
  };
};

export default function MapView({ isBackground = false }) {
  // Keep-alive (14 dic 2026): la vista queda montada al salir a otra
  // sección para que el mapa y sus botones no se remonten ni
  // parpadeen al volver. En fondo se pausan el watch GPS de
  // navegación, la brújula y la voz (batería y no hablar desde otra
  // sección); al volver se reanudan donde iban.
  const { t } = useTranslation();
  const ctx = useAppContext();
  
  const dark = useUIStore(s => s.dark);
  const activeCity = useUIStore(s => s.activeCity);
  const toast$ = useUIStore(s => s.toast$);
  const mapFullScreen = useUIStore(s => s.mapFullScreen);
  const setMapFullScreen = useUIStore(s => s.setMapFullScreen);
  const setSelectedEvent = useUIStore(s => s.setSelectedEvent);
  const setOpenedFromMap = useUIStore(s => s.setOpenedFromMap);
  const mapPin = useUIStore(s => s.mapPin);
  const setMapPin = useUIStore(s => s.setMapPin);
  const setSelected = useUIStore(s => s.setSelected);
  const setShowAddBiz = useUIStore(s => s.setShowAddBiz);

  const cats = useDataStore(s => s.cats);
  const events = useDataStore(s => s.events);
  const cityPinsFull = useDataStore(s => s.cityPins);
  const loadCityPins = useDataStore(s => s.loadCityPins);
  const nearbyBusinesses = useDataStore(s => s.nearbyBusinesses);
  const loadNearbyBusinesses = useDataStore(s => s.loadNearbyBusinesses);
  const cities = useDataStore(s => s.cities);
  const mapPins = useDataStore(s => s.mapPins);
  const googleRatings = useDataStore(s => s.googleRatings);


  const user = useAuthStore(s => s.user);
  const setShowAuth = useAuthStore(s => s.setShowAuth);

  
  
  const { viewStyle, T, activeCat, setActiveCat, GMap, navigate, userCoords, userCoordsFresh, locationGranted, requestLocation, allNearby, nearbyRadius, setNearbyRadius, setNearbyFilter, nearbyFilter, city, handleCardTap } = ctx;
  const tz = city?.timezone || "America/Mexico_City";
  const isOpen = (b) => isOpenNow(b, tz);


  const [visibleCount, setVisibleCount] = useState(5);
  const scrollRef = useRef(null);

  // M1: modo de ruta y resumen de la ruta. (Los servicios gas y
  // cajeros ya no tienen píldoras ni estado aquí: desde el 30 nov
  // 2026 GMap los carga siempre, 5 más cercanos de cada tipo.)
  const [routeMode, setRouteMode] = useState("DRIVING");
  // La ruta nueva resetea la alternativa elegida (5 dic 2026,
  // propuesta 2): el índice 0 es la primera ruta de Google. Estable
  // por useCallback para no romper el memo de GMap (N-R2): los
  // setters de React no cambian, así que la identidad se mantiene.
  // Navegando NO se resetea si hay una alternativa elegida a mano
  // (5 dic 2026, Jonathan: ver pasos y cambiar de ruta navegando):
  // `navAltKeepRef` guarda el índice elegido y la ruta nueva (recálculo
  // por desvío o por cambiar de alternativa) lo conserva con sus datos.
  const navAltKeepRef = useRef(null);
  const handleRouteInfo = useCallback((info) => {
    const keep = useUIStore.getState().navActive ? navAltKeepRef.current : null;
    if (keep != null && info?.alternatives?.length > keep) {
      setRouteAltIndex(keep);
      setRouteInfo(withRouteAlternative(info, keep));
    } else {
      setRouteAltIndex(0);
      setRouteInfo(info);
    }
  }, []);

  // Alternativa elegida en transporte (5 dic 2026, propuesta 2):
  // índice dentro de routeInfo.alternatives; GMap mueve el renderer
  // con setRouteIndex y la tarjeta cambia su resumen y su línea de
  // tiempo con los datos de esa alternativa.
  const [routeAltIndex, setRouteAltIndex] = useState(0);
  const [routeInfo, setRouteInfo] = useState(null);
  // Estado de la ruta (30 nov 2026, análisis de la sección): si
  // Directions falla, la tarjeta se quedaba en «Calculando ruta…»
  // para siempre porque no había forma de distinguir cargando de
  // fallido. GMap lo informa por onRouteStatus.
  const [routeStatus, setRouteStatus] = useState("idle");

  // Navegación guiada en vivo (30 nov 2026, Jonathan, con 2 capturas
  // de referencia): al pulsar «Iniciar ruta» el mapa sigue al usuario
  // con la flecha azul y el panel muestra la siguiente maniobra con
  // la calle y los metros que faltan. La posición en vivo es LOCAL a
  // esta vista (watchPosition propio con alta precisión): NO se escribe
  // en `userCoords` global, porque ese watch (50 m, baja precisión)
  // alimenta media app y cada actualización re-renderizaría todo.
  // El mapa gira con el rumbo en navegación (vectorial, 30 nov 2026):
  // la flecha apunta arriba con el mapa girado. Sin voz (no pedida)
  // y solo con la app abierta y la pantalla encendida: en segundo plano
  // el GPS se duerme.
  // navActive vive en useUIStore (no local): App.jsx la lee para
  // ocultar la píldora «Volver a mantenimiento» en navegación.
  const navActive = useUIStore(s => s.navActive);
  const setNavActive = useUIStore(s => s.setNavActive);
  // Baja precisión tras un timeout de GPS (E8, 30 nov 2026, análisis
  // de la sección): antes de avisar de la pérdida de señal, el watch
  // reintenta solo con `enableHighAccuracy: false`.
  const [navLowAccuracy, setNavLowAccuracy] = useState(false);
  // Racha de fixes buenos para salir de baja precisión (MAPA-M12).
  const goodFixStreakRef = useRef(0);
  // Voz en navegación (30 nov 2026, Jonathan): lee la maniobra con la
  // Web Speech API. Se enciende al iniciar la ruta (si el dispositivo
  // tiene síntesis de voz); el botón junto a las píldoras de modo la
  // silencia o la vuelve a activar (1 dic 2026: en la barra inferior
  // se veía mal y apretaba el tiempo y la distancia). Sin síntesis no
  // hay botón ni voz, y nada falla. Se apaga al salir de navegación.
  const [navVoiceOn, setNavVoiceOn] = useState(false);
  const navVoiceSupported = useMemo(() => speechSupported(), []);
  // navPosition es la posición que se MUESTRA (flecha y cámara):
  // el fix crudo pegado a la ruta (snapNavPosition, 1 dic 2026,
  // Jonathan: sin jaloneos). La cruda vive en navPositionRef y es
  // la que manda en progreso, desvío y llegada.
  const [navPosition, setNavPosition] = useState(null);
  const [navHeading, setNavHeading] = useState(null);
  const [navStepIndex, setNavStepIndex] = useState(0);
  const [navProgress, setNavProgress] = useState(null);
  // Reloj de la llegada (1 dic 2026, Jonathan: la hora no se movía):
  // `formatArrivalTime` se calcula en el render con Date.now(); sin
  // re-render no se recalcula, y quieto iOS entrega pocos fixes de
  // GPS o ninguno. Este estado lo mueve un tick cada 20 s mientras
  // navega, así la llegada avanza con el reloj aunque no lleguen
  // fixes (quieto, llegarás más tarde; en marcha, el tiempo
  // restante manda).
  const [navNowMs, setNavNowMs] = useState(() => Date.now());
  // Origen de la ruta en navegación (al iniciar o al recalcular tras
  // un desvío) y contador que dispara el recálculo en GMap.
  const [navOrigin, setNavOrigin] = useState(null);
  const [navRecalcSeq, setNavRecalcSeq] = useState(0);
  // En navegación la tarjeta va compacta (como la referencia:
  // título, distancia y píldoras) y ya no se despliega (5 dic 2026,
  // Jonathan: la chevron ⌄ de arriba no le ve función).
  // Pasos del viaje desplegados navegando en Transporte (5 dic 2026,
  // Jonathan): la chevron de la barra azul abre la lista completa de
  // pasos + «Otras opciones» sin salir de la navegación.
  const [navTransitStepsOpen, setNavTransitStepsOpen] = useState(false);
  const navCompact = navActive;
  // Tarjetas de navegación siempre claras (1 dic 2026, Jonathan: en
  // modo oscuro la tarjeta del pin y la barra inferior se perdían
  // contra el mapa oscuro): en navegación usan la paleta clara —
  // blancas con el azul — aunque el tema sea oscuro. En claro NAVT es
  // idéntica a T, así que ahí nada cambia. La sección de maniobra es
  // azul Facebook #1877F2 fija (2 dic 2026, Jonathan: no le gusta el
  // azul marino #18181B). `navT` es la paleta de las tarjetas
  // del pin (clara solo navegando); las dos barras inferiores son
  // superficies de ruta y usan NAVT siempre.
  const NAVT = { ...T, bg: "#F4F4F5", white: "#FFFFFF", text: "#18181B", sub: "#71717A", border: "#E4E4E7" };
  const navT = navActive ? NAVT : T;
  // Respaldo del logo de la tarjeta compacta (30 nov 2026): la foto
  // viene de Storage (restringido con 402 hasta el 2 dic) y si falla
  // al cargar se muestra el emoji en vez del «?» de imagen rota.
  const [navLogoFailed, setNavLogoFailed] = useState(false);
  useEffect(() => { setNavLogoFailed(false); }, [mapPin?.id]);
  const routeInfoRef = useRef(routeInfo);
  routeInfoRef.current = routeInfo;
  // Tramos de la navegación guiada en transporte (5 dic 2026,
  // propuesta 1): los pasos crudos se agrupan en tramos (a pie /
  // tren / transbordo) y la maquinaria de navegación trabaja sobre
  // ellos, no sobre los pasos — `navRouteSteps` es la lista que
  // alimenta `updateNavigation`, el snap y el rumbo inicial. En los
  // demás modos son los pasos crudos de siempre.
  const transitSegments = useMemo(
    () => (routeMode === "TRANSIT" && routeInfo?.steps?.length ? groupTransitSegments(routeInfo.steps) : null),
    [routeMode, routeInfo]
  );
  const navRouteSteps = (routeMode === "TRANSIT" && transitSegments?.length) ? transitSegments : routeInfo?.steps;
  const navRouteStepsRef = useRef(navRouteSteps);
  navRouteStepsRef.current = navRouteSteps;
  // Último tramo de transporte conocido (E-A, como la maniobra de
  // Auto): mientras se recalcula, routeInfo es null y el banner del
  // tramo se desmontaría; se muestra el guardado hasta que llegue la
  // ruta nueva.
  const lastTransitSegmentRef = useRef(null);
  // Última maniobra conocida (E-A, 1 dic 2026): al recalcular
  // (cambio de modo o desvío) routeInfo se vuelve null y navNextStep
  // también, así que la sección oscura se desmontaba y la tarjeta se
  // acortaba ~70 px hasta que Directions respondía. Se guarda la
  // última maniobra con sus metros y se sigue mostrando hasta que
  // llegue la nueva: la tarjeta no cambia de alto en el recálculo.
  const lastNavManeuverRef = useRef(null);
  const navStepIndexRef = useRef(0);
  const navPositionRef = useRef(null);
  // Ancla del tramo actual (MAPA-N7, tanda 2): posición donde se entró
  // al tramo/paso que se está siguiendo; updateNavigation exige haberse
  // alejado ≥15 m de ella para avanzar de tramo en Transporte, así la
  // deriva del GPS parado no hace flip-flopear la barra azul.
  const navStepAnchorRef = useRef(null);
  // Rumbo unificado (30 nov 2026, Jonathan: quieto la flecha apuntaba
  // al norte porque el GPS no entrega rumbo sin moverse): el rumbo del
  // GPS solo vale al moverse; quieto, la orientación del teléfono dice
  // hacia dónde se está volteando; al iniciar, el primer tramo de la
  // ruta. Una sola fuente (resolveNavHeading) para la flecha, el cono
  // y la aguja de la brújula.
  const gpsHeadingRef = useRef(null); // último rumbo de GPS válido
  const gpsHeadingAtRef = useRef(0); // cuándo llegó (ms)
  const routeBearingRef = useRef(null); // rumbo del primer tramo de la ruta
  const deviceHeadingRef = useRef(null); // última orientación del teléfono aplicada
  // Ancla del rumbo por desplazamiento (2 dic 2026, giro en Chrome
  // Android): última posición con rumbo conocido; el desplazamiento
  // se acumula desde ella hasta pasar 5 m (bearingFromAnchor), así
  // el rumbo sale también yendo despacio por ciudad.
  const headingAnchorRef = useRef(null);
  // Racha de fixes seguidos fuera de ruta con buena precisión (E3):
  // un solo fix GPS malo no dispara el recálculo.
  const offRouteStreakRef = useRef(0);
  // Firma de la ruta actual (E1): solo cuando cambia de verdad
  // (modo + distancia + textos de los pasos) el avance vuelve al
  // paso 0; la identidad del objeto cambia en cada re-petición.
  const routeSignatureRef = useRef(null);
  // Códigos de error de GPS ya avisados en esta sesión (E8): el aviso
  // se muestra una sola vez por tipo.
  const gpsErrorToastedRef = useRef(new Set());

  const stopNavigation = () => {
    setNavActive(false);
    setNavPosition(null);
    setNavProgress(null);
    setNavHeading(null);
    setNavLowAccuracy(false);
    // La voz se calla al pulsar Finalizar o salir de navegación.
    stopNavVoice();
    setNavVoiceOn(false);
    navPositionRef.current = null;
    gpsHeadingRef.current = null;
    gpsHeadingAtRef.current = 0;
    routeBearingRef.current = null;
    deviceHeadingRef.current = null;
    headingAnchorRef.current = null;
    navStepAnchorRef.current = null;
    offRouteStreakRef.current = 0;
    routeSignatureRef.current = null;
    lastNavManeuverRef.current = null;
    lastTransitSegmentRef.current = null;
    navAltKeepRef.current = null;
    setNavTransitStepsOpen(false);
    gpsErrorToastedRef.current.clear();
  };
  const stopNavigationRef = useRef(stopNavigation);
  stopNavigationRef.current = stopNavigation;

  // Al desmontar la vista, la navegación no queda encendida en el
  // store: si el usuario cambia de sección navegando, la píldora
  // «Volver a mantenimiento» seguiría oculta fuera del mapa.
  useEffect(() => () => { useUIStore.getState().setNavActive(false); }, []);

  // Al desmontar la vista la voz se calla (5 dic 2026): antes lo hacía
  // la limpieza de los efectos de voz, que ya no cancelan para no
  // cortar la locución en cada recálculo (ver efectos de abajo).
  useEffect(() => () => stopNavVoice(), []);

  // Permiso de orientación pedido una sola vez por sesión (R1, 1 dic
  // 2026): iOS solo lo concede dentro de un gesto, y pedirlo en cada
  // arranque es ruido. Se pide en el tap de «Iniciar ruta» (gesto) y
  // los arranques posteriores ya no lo vuelven a pedir.
  const compassPermissionAskedRef = useRef(false);
  const askCompassPermissionOnce = () => {
    if (compassPermissionAskedRef.current) return;
    compassPermissionAskedRef.current = true;
    requestCompassPermission();
  };

  const startNavigation = (originOverride) => {
    // En transporte la navegación guiada es por tramos (5 dic 2026,
    // propuesta 1): el avance usa los tramos agrupados
    // (navRouteSteps), no los pasos crudos.
    if (!mapPin || !routeInfo?.steps?.length) return;
    // La última ubicación guardada se pinta sin TTL, pero como
    // origen de ruta solo vale fresca (<10 min, tanda C): con una
    // vieja se pide el fix actual y se arranca cuando llegue.
    const origin = originOverride || (userCoordsFresh ? userCoords : null) || navPositionRef.current;
    if (!origin) {
      // Sin GPS fresco no hay desde dónde navegar: se pide y se
      // arranca cuando llegue (requestLocation acepta callback).
      requestLocation((coords) => startNavigation(coords));
      return;
    }
    // iOS exige el permiso de orientación dentro de un gesto: se pide
    // aquí (tap en «Iniciar ruta») para que la brújula del teléfono
    // pueda orientar la flecha cuando se está quieto. En Android no
    // hace falta y no muestra nada. Nunca bloquea el arranque. Una
    // sola vez por sesión (R1): el flujo #544 arranca en un efecto,
    // fuera de gesto, así que el permiso se pide además en el tap de
    // la primera tarjeta.
    askCompassPermissionOnce();
    // Si se eligió una alternativa en la vista previa, la navegación
    // la conserva en los recálculos (5 dic 2026): sin esto, el primer
    // desvío volvía a la alternativa 0.
    navAltKeepRef.current = routeAltIndex > 0 ? routeAltIndex : null;
    navStepIndexRef.current = 0;
    setNavStepIndex(0);
    setNavOrigin(origin);
    // La flecha y la cámara arrancan en el usuario (11 dic 2026,
    // Jonathan: al iniciar la ruta el mapa se acercaba a un punto
    // cualquiera del camino): sin esto navPosition quedaba null
    // hasta el primer fix del watch y el zoom 18 de GMap caía sobre
    // el centro de la vista previa (mitad de la ruta). El primer fix
    // lo corrige pegado a la ruta, como siempre.
    setNavPosition(origin);
    // El ancla del tramo arranca en el origen (MAPA-N7).
    navStepAnchorRef.current = origin;
    setNavProgress(null);
    setNavLowAccuracy(false);
    offRouteStreakRef.current = 0;
    gpsErrorToastedRef.current.clear();
    // Rumbo inicial por la ruta (quieto, sin rumbo de GPS todavía):
    // la flecha apunta por el primer tramo en vez de al norte. El
    // GPS o la orientación del teléfono lo corrigen en cuanto llegan.
    routeBearingRef.current = routeStartBearing(navRouteStepsRef.current, origin);
    // El ancla del rumbo por desplazamiento arranca en el origen:
    // el primer rumbo por desplazamiento se mide desde aquí.
    headingAnchorRef.current = origin;
    setNavHeading((prev) => resolveNavHeading({
      gpsHeading: gpsHeadingRef.current,
      gpsHeadingAtMs: gpsHeadingAtRef.current,
      deviceHeading: null,
      routeBearing: routeBearingRef.current,
      lastHeading: prev,
    }));
    // La voz se activa al iniciar la ruta (el tap en «Iniciar ruta»
    // es el gesto del usuario); si el dispositivo no tiene síntesis,
    // queda apagada y no se muestra el botón. Las voces se calientan
    // aquí (MAPA-NN5): sin esto la primera indicación salía con la
    // voz del sistema porque la lista aún no había cargado.
    primeNavVoices();
    setNavVoiceOn(speechSupported());
    setNavActive(true);
  };

  // «Iniciar ruta» desde la primera tarjeta (1 dic 2026, Jonathan:
  // el segundo paso —la vista previa a pantalla completa— no es
  // necesario): arranca la navegación en un toque. La ruta solo se
  // pide a pantalla completa, así que primero se amplía el mapa y la
  // navegación arranca sola en cuanto Directions devuelve los pasos
  // (bandera startNavWhenReadyRef + efecto sobre routeInfo). Si
  // Directions falla, la bandera se limpia y queda la vista previa
  // como hoy (tarjeta a pantalla completa con la línea recta); si se
  // cierra el pin o se reduce el mapa antes de que llegue la ruta,
  // también se limpia: no se arranca nada solo.
  // MAPA-R3: la bandera guarda el id del pin que pidió la ruta, no
  // un booleano: tocar «Iniciar ruta» en A y luego el pin B antes de
  // que llegara la ruta arrancaba navegación hacia B sin haberlo
  // pedido. Con otro pin activo, el efecto limpia sin arrancar.
  const startNavWhenReadyRef = useRef(null);
  const startRouteFromCard = () => {
    if (!mapPin) return;
    // En transporte también se navega (5 dic 2026, propuesta 1): el
    // modo se queda como está y la navegación arranca guiada por
    // tramos cuando llegue la ruta.
    // Permiso de orientación DENTRO del gesto del tap (R1): el
    // arranque corre después, en un efecto fuera de gesto, y en iOS
    // ahí ya no se puede pedir. Una sola vez por sesión.
    askCompassPermissionOnce();
    // Sin GPS no hay desde dónde navegar (R2): se pide la ubicación
    // y se amplía el mapa a la vista previa, pero NO se deja la
    // bandera puesta — si quedara, al conceder el permiso después la
    // navegación arrancaría sola. Se arranca solo con otro tap en
    // «Iniciar ruta» (barra de vista previa).
    if (!userCoords || !userCoordsFresh) {
      requestLocation();
      toast$("Activa tu ubicación para iniciar la ruta");
      setMapFullScreen(true);
      return;
    }
    startNavWhenReadyRef.current = mapPin.id ?? mapPin.slug ?? null;
    setMapFullScreen(true);
  };
  useEffect(() => {
    if (!startNavWhenReadyRef.current) return;
    if (!mapPin || !mapFullScreen) { startNavWhenReadyRef.current = null; return; }
    // MAPA-R3: si el pin actual ya no es el que pidió la ruta (el
    // usuario tocó otro pin mientras llegaba), se limpia sin arrancar.
    if ((mapPin.id ?? mapPin.slug) !== startNavWhenReadyRef.current) { startNavWhenReadyRef.current = null; return; }
    // Red de seguridad (R2): sin GPS la ruta queda en 'idle' y la
    // bandera no se limpiaría nunca; se limpia aquí para que no
    // arranque sola cuando el GPS llegue después.
    if (routeStatus === "idle" && !userCoords) { startNavWhenReadyRef.current = null; return; }
    if (routeInfo?.steps?.length) {
      startNavWhenReadyRef.current = null;
      startNavigation();
    } else if (routeStatus === "error" || routeStatus === "no-transit") {
      startNavWhenReadyRef.current = null;
    } else if (routeStatus === "ok" && routeInfo && (routeInfo.steps?.length ?? 0) === 0) {
      // MAPA-R4 (tanda 1): ruta OK con pasos vacíos (parseRouteSteps
      // filtra los pasos sin texto) también limpia la bandera. Sin
      // esto quedaba puesta hasta que llegara otra ruta con pasos y
      // podía arrancar una navegación vieja.
      startNavWhenReadyRef.current = null;
    }
  }, [routeInfo, routeStatus, mapPin, mapFullScreen, userCoords]);

  // Silenciar o reactivar la voz en navegación: al silenciar se
  // cancela la locución en curso; al reactivar, el efecto de voz lee
  // la maniobra actual enseguida.
  const toggleNavVoice = () => {
    if (navVoiceOn) {
      stopNavVoice();
      setNavVoiceOn(false);
    } else {
      setNavVoiceOn(true);
    }
  };

  // Seguir al usuario mientras navega: watchPosition propio con alta
  // precisión. En cada posición se actualiza el rumbo (del GPS si lo
  // trae; si no, del desplazamiento entre posiciones) y el avance por
  // los pasos de la ruta. Desvío de más de 50 m de la polilínea:
  // recálculo solo desde la posición actual hasta el mismo destino y
  // modo. Llegada (menos de 25 m restantes): se sale de navegación.
  useEffect(() => {
    if (!navActive || isBackground) return;
    if (!isGeolocationAvailable()) {
      toast$("Tu dispositivo no permite ubicación");
      setNavActive(false);
      return;
    }
    const stopWatch = watchGeolocation(
      (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        // Precisión del fix (E3): un fix con accuracy mala (túnel,
        // interior, salto de torre) no cuenta para el desvío.
        const accuracy = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null;
        // Salir de baja precisión (MAPA-M12): el degradado por
        // timeout nunca volvía a alta. Con 3 fixes seguidos con
        // buena precisión (<= 65 m, el mismo umbral de E3) se
        // vuelve a alta precisión y el watch se recrea.
        if (navLowAccuracy) {
          if (accuracy != null && accuracy <= NAV_BAD_FIX_ACCURACY_METERS) {
            goodFixStreakRef.current += 1;
            if (goodFixStreakRef.current >= NAV_LOW_ACCURACY_RECOVER_FIXES) {
              goodFixStreakRef.current = 0;
              setNavLowAccuracy(false);
            }
          } else {
            goodFixStreakRef.current = 0;
          }
        } else {
          goodFixStreakRef.current = 0;
        }
        let heading = Number.isFinite(pos.coords.heading) ? pos.coords.heading : null;
        // Sin rumbo del GPS, rumbo por desplazamiento ACUMULADO desde
        // el ancla (2 dic 2026, giro en Chrome Android): el respaldo
        // viejo pedía >5 m entre dos fixes seguidos y a menos de
        // ~18 km/h nunca salía rumbo; con ancla el desplazamiento se
        // acumula entre fixes. Parado o con precisión mala no se
        // calcula (el jitter giraría el mapa solo).
        if (heading == null) {
          const speed = Number.isFinite(pos.coords.speed) ? pos.coords.speed : null;
          heading = bearingFromAnchor(headingAnchorRef.current, next, { speed, accuracy });
        }
        // Cada fix con rumbo mueve el ancla a la posición actual: el
        // desplazamiento del siguiente rumbo se mide desde aquí.
        if (heading != null) headingAnchorRef.current = next;
        navPositionRef.current = next;
        // El rumbo del GPS manda mientras esté fresco: se guarda con
        // su hora para que la orientación del teléfono solo entre
        // cuando se está quieto (sin rumbo de GPS reciente).
        if (heading != null) {
          gpsHeadingRef.current = heading;
          gpsHeadingAtRef.current = Date.now();
          setNavHeading(heading);
        }
        // La posición que se MUESTRA (flecha y cámara) es la pegada a
        // la ruta (1 dic 2026, Jonathan: sin jaloneos): se proyecta
        // el fix crudo sobre la polilínea que queda desde el paso
        // actual (antes de actualizarlo, así incluye el paso que se
        // está terminando). El progreso, la desviación y la llegada
        // de abajo siguen usando `next` (la cruda): medirlos con la
        // pegada escondería el desvío (la proyección siempre cae
        // sobre la ruta). Sin ruta todavía, se muestra la cruda.
        // Fuera de ruta (más de 50 m) el snap devuelve la cruda, así
        // que al desviarse la flecha vuelve sola a su posición real.
        const info = routeInfoRef.current;
        // En transporte el avance es por tramos agrupados, no por
        // pasos crudos (propuesta 1); en los demás modos, los pasos
        // de siempre. La distancia y el tiempo totales son los de la
        // ruta entera, así que lo que queda se escala igual.
        const steps = navRouteStepsRef.current;
        if (!info || !steps?.length) { setNavPosition(next); return; }
        const progress = updateNavigation(steps, navStepIndexRef.current, next, info.distanceMeters, info.durationSeconds,
          routeMode === "TRANSIT" ? { anchor: navStepAnchorRef.current } : undefined);
        setNavPosition(snapNavPosition(next, steps, navStepIndexRef.current));
        // Un solo fix fuera de ruta no dispara el recálculo, salvo
        // desvío grande (6 dic 2026): con más de 150 m de la
        // polilínea basta un fix aunque su precisión sea mediocre
        // (hasta 200 m) —entre edificios la precisión cae a 100–200 m
        // y con la puerta vieja la racha nunca se completaba—.
        // Desvío chico (50–150 m): 2 fixes seguidos con buena
        // precisión (E3), como antes.
        offRouteStreakRef.current = nextOffRouteStreak(offRouteStreakRef.current, progress.offRoute, accuracy, progress.offRouteMeters);
        if (progress.offRoute) {
          if (offRouteStreakRef.current < NAV_OFF_ROUTE_FIXES) return;
          offRouteStreakRef.current = 0;
          // MAPA-N11 (tanda 2): el índice NO se resetea aquí — la ruta
          // nueva aún no llegó y la vieja se conserva (R5), así que
          // resetearlo mostraba la primera maniobra de la ruta vieja
          // hasta que llegara la nueva (y se quedaba ahí si el
          // recálculo fallaba). El reseteo lo hace el efecto de la
          // firma cuando llega la ruta nueva; mientras tanto el panel
          // conserva la maniobra que venía (lastNavManeuverRef).
          setNavOrigin(next);
          setNavRecalcSeq((s) => s + 1);
          // El panel conserva el último progreso hasta tener el nuevo
          // (E14): no se vacía con setNavProgress(null).
          toast$("Recalculando ruta…");
          return;
        }
        // Al avanzar de tramo, el ancla se mueve a la posición actual
        // (MAPA-N7): el desplazamiento del tramo nuevo se mide desde aquí.
        if (progress.stepIndex !== navStepIndexRef.current) navStepAnchorRef.current = next;
        navStepIndexRef.current = progress.stepIndex;
        setNavStepIndex(progress.stepIndex);
        setNavProgress(progress);
        if (progress.arrived) {
          stopNavigationRef.current();
          toast$("Llegaste a tu destino");
        }
      },
      (err) => {
        // Errores de GPS distinguidos (E8): mismo aviso para todo y
        // repetido en cada fix. Denegación: se avisa una vez y se
        // sale de navegación (sin permiso no hay nada que seguir).
        // Timeout: primero se baja a baja precisión y el watch
        // reintenta solo, sin avisar; si también expira, un aviso.
        // Pérdida real: un solo aviso por sesión.
        const code = err?.code;
        if (code === 1) {
          if (!gpsErrorToastedRef.current.has(1)) {
            gpsErrorToastedRef.current.add(1);
            toast$("Sin permiso de ubicación");
          }
          stopNavigationRef.current();
          return;
        }
        if (code === 3) {
          if (!navLowAccuracy) {
            setNavLowAccuracy(true);
            return;
          }
          if (!gpsErrorToastedRef.current.has(3)) {
            gpsErrorToastedRef.current.add(3);
            toast$("Se perdió la señal GPS");
          }
          return;
        }
        if (code === 2) {
          // POSITION_UNAVAILABLE (MAPA-M12): el GPS no da posición;
          // degradar a baja precisión (el watch reintenta solo con
          // timeout de 30 s) en vez de quedarse en alta precisión
          // con timeouts de 15 s. El aviso sigue siendo uno solo
          // por sesión, como antes.
          if (!navLowAccuracy) setNavLowAccuracy(true);
          if (!gpsErrorToastedRef.current.has(2)) {
            gpsErrorToastedRef.current.add(2);
            toast$("Se perdió la señal GPS");
          }
          return;
        }
        if (!gpsErrorToastedRef.current.has(code ?? 0)) {
          gpsErrorToastedRef.current.add(code ?? 0);
          toast$("Se perdió la señal GPS");
        }
      },
      { enableHighAccuracy: !navLowAccuracy, maximumAge: 0, timeout: navLowAccuracy ? 30000 : 15000 }
    );
    return stopWatch;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navActive, navLowAccuracy, isBackground]);

  // Orientación del teléfono solo en navegación (30 nov 2026,
  // Jonathan: quieto la flecha apuntaba al norte): el GPS no entrega
  // rumbo sin moverse, pero el teléfono sí sabe hacia dónde está
  // volteando. Este listener vive aquí, no en la brújula (en
  // navegación su botón es recentrar, no alternar la brújula, así que
  // su listener nunca se enciende). Solo aplica cuando el rumbo del
  // GPS lleva más de NAV_GPS_FRESH_MS sin llegar —moviéndose manda el
  // GPS— y con zona muerta de 3° para no re-renderizar por cada grado
  // que se mueve el teléfono en la mano. Sin orientación disponible
  // (sin permiso en iOS, sin sensor) no hace nada y queda el rumbo de
  // la ruta o el último conocido.
  useEffect(() => {
    if (!navActive || isBackground) return;
    return watchCompass((heading) => {
      if (heading == null) return;
      if (Date.now() - gpsHeadingAtRef.current < NAV_GPS_FRESH_MS) return;
      const prev = deviceHeadingRef.current;
      if (prev != null && Math.abs(headingDelta(prev, heading)) < 3) return;
      deviceHeadingRef.current = heading;
      setNavHeading((last) => resolveNavHeading({
        gpsHeading: gpsHeadingRef.current,
        gpsHeadingAtMs: gpsHeadingAtRef.current,
        deviceHeading: heading,
        routeBearing: routeBearingRef.current,
        lastHeading: last,
      }));
    }, () => {});
  }, [navActive, isBackground]);

  // Ruta nueva en navegación (recálculo tras desvío o cambio de modo):
  // el avance vuelve al primer paso. Solo cuando cambia la firma real
  // de la ruta (modo + distancia + duración + textos de los pasos), no
  // la identidad del objeto: antes cada re-petición de la misma ruta
  // (tocar «Mi ubicación») reseteaba el paso a 0 (E1). La duración
  // (MAPA-M16, tanda 2) también va en la firma: si un re-pedido
  // devuelve misma distancia/pasos pero distinto tiempo, el progreso
  // se recalcula en el acto en vez de quedarse con el tiempo viejo
  // hasta el siguiente fix.
  useEffect(() => {
    if (!navActive) return;
    const sig = routeInfo
      ? `${routeInfo.mode}|${routeInfo.distanceMeters}|${routeInfo.durationSeconds ?? ""}|${(routeInfo.steps || []).map((s) => s.text).join("|")}`
      : null;
    if (sig === routeSignatureRef.current) return;
    routeSignatureRef.current = sig;
    navStepIndexRef.current = 0;
    setNavStepIndex(0);
    // El ancla del tramo arranca en la posición actual (MAPA-N7):
    // la ruta nueva nace donde va el usuario.
    navStepAnchorRef.current = navPositionRef.current || navOrigin;
    // El progreso se recalcula AQUÍ MISMO con la ruta nueva (1 dic
    // 2026, Jonathan: la hora de llegada no se movía): antes solo se
    // recalculaba en el siguiente fix de GPS, así que al cambiar de
    // modo navegando el tiempo restante —y la llegada, que depende
    // de él— se quedaban con los valores de la ruta vieja hasta que
    // llegara un fix; quieto, nunca. Con la posición actual (o el
    // origen si aún no hay fixes) el avance queda al día en el acto.
    // Si no hay posición todavía, el siguiente fix lo calcula (E14:
    // no se vacía el progreso con setNavProgress(null)).
    const posNow = navPositionRef.current || navOrigin;
    if (posNow && routeInfo?.steps?.length) {
      setNavProgress(updateNavigation(navRouteStepsRef.current, 0, posNow, routeInfo.distanceMeters, routeInfo.durationSeconds));
    }
    // El panel conserva el último progreso hasta que llegue el nuevo
    // (E14): no se vacía con setNavProgress(null).
    // Tras un recálculo, si no hay rumbo de GPS fresco, la flecha
    // vuelve a apuntar por el primer tramo de la ruta nueva (quieto,
    // sin orientación del teléfono, no se queda en el norte).
    const pos = navPositionRef.current || navOrigin;
    if (Date.now() - gpsHeadingAtRef.current > NAV_GPS_FRESH_MS) {
      routeBearingRef.current = routeStartBearing(navRouteStepsRef.current, pos);
      if (routeBearingRef.current != null) setNavHeading(routeBearingRef.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeInfo, navActive]);

  // Sin pin o sin pantalla completa no hay navegación que seguir.
  useEffect(() => {
    if (navActive && (!mapPin || !mapFullScreen)) stopNavigationRef.current();
  }, [mapPin, mapFullScreen, navActive]);

  // Siguiente maniobra del panel (la del paso que viene, con lo que
  // falta del paso actual) y su texto partido en acción + calle.
  const navSteps = routeInfo?.steps || [];
  const navNextStep = navActive && navProgress && navSteps.length > 0
    ? navSteps[Math.min(navProgress.stepIndex + 1, navSteps.length - 1)]
    : null;
  const navNextSplit = navNextStep ? splitStepInstruction(navNextStep.text) : null;
  // Última maniobra conocida (E-A): mientras se recalcula, routeInfo
  // es null y navNextStep también; se muestra la guardada para no
  // desmontar la sección. Al llegar la ruta nueva se actualiza sola
  // (y GMap ya no vacía routeInfo en navegación, R5).
  if (navActive && navNextStep && navNextSplit && navProgress) {
    lastNavManeuverRef.current = { step: navNextStep, split: navNextSplit, metersToTurn: navProgress.metersToTurn };
  }
  const maneuverStep = navNextStep ?? lastNavManeuverRef.current?.step;
  const maneuverSplit = navNextSplit ?? lastNavManeuverRef.current?.split;
  const maneuverMeters = navProgress?.metersToTurn ?? lastNavManeuverRef.current?.metersToTurn;
  // Tramo actual en transporte (5 dic 2026, propuesta 1): la barra
  // azul muestra el tramo en el que se va, no la siguiente maniobra
  // — en el camión lo que importa es en qué línea vas y dónde bajar.
  // El índice es el del avance: navProgress.stepIndex ya es índice
  // de tramo en transporte, porque updateNavigation trabaja sobre
  // los tramos agrupados (navRouteSteps).
  const transitSegmentIndex = (navActive && routeMode === "TRANSIT" && transitSegments?.length)
    ? Math.min(navProgress?.stepIndex ?? 0, transitSegments.length - 1)
    : null;
  const transitDisplay = transitSegmentIndex != null
    ? transitSegmentDisplay(transitSegments, transitSegmentIndex, mapPin?.name || mapPin?.title || "")
    : null;
  if (navActive && routeMode === "TRANSIT" && transitDisplay) {
    lastTransitSegmentRef.current = { display: transitDisplay, metersToTurn: navProgress?.metersToTurn };
  }
  const transitBannerDisplay = transitDisplay ?? lastTransitSegmentRef.current?.display;
  const transitBannerMeters = navProgress?.metersToTurn ?? lastTransitSegmentRef.current?.metersToTurn;
  // Progreso total del viaje para la barra del banner (0–1): lo que
  // queda entre lo que mide la ruta entera.
  const transitProgressFrac = (navProgress?.remainingMeters != null && routeInfo?.distanceMeters > 0)
    ? Math.max(0, Math.min(1, 1 - navProgress.remainingMeters / routeInfo.distanceMeters))
    : 0;
  // Hora de llegada (30 nov 2026, Jonathan): ahora + tiempo restante
  // de la ruta; se actualiza sola con cada fix de GPS, como el tiempo
  // restante, y desaparece con la barra al salir de navegación. Sin
  // tiempo restante no hay hora que mostrar.
  const navRemainingSeconds = navProgress?.remainingSeconds ?? routeInfo?.durationSeconds;
  const navArrivalTime = formatArrivalTime(navRemainingSeconds, navNowMs);
  // Voz: lee la maniobra siguiente cuando cambia de paso (30 nov
  // 2026) y vuelve a leerla con la distancia actualizada al cruzar
  // los umbrales de acercamiento (16 dic 2026, Jonathan: «en el audio
  // me dice la distancia mal» — solo hablaba al empezar el paso y la
  // distancia oída quedaba vieja mientras la barra bajaba a 42 m).
  // La locución anterior se cancela al cambiar (speakManeuver)
  // y al salir de navegación (stopNavigation) o silenciar; los metros
  // que faltan son los del paso actual, que es la distancia hasta esa
  // maniobra. El efecto corre en cada fix (los metros van en las
  // dependencias), pero el rastreador solo deja hablar en paso nuevo
  // o umbral cruzado: sin eso serían avisos en cada fix. SIN limpieza
  // que cancele (5 dic 2026, Jonathan: la
  // voz se cortaba a media frase): al recalcular, navNextStep pasa por
  // null y el efecto vuelve a correr; cancelar ahí cortaba la locución
  // en curso y al volver el paso se releía desde el principio, y si el
  // GPS deriva parado el recálculo se repite y la voz reinicia una y
  // otra vez. El rastreador deduplica por paso: al volver el mismo
  // paso tras un recálculo no se relee. Al salir o silenciar, el
  // efecto sí calla la voz y olvida lo leído (abajo).
  const autoSpeechTrackerRef = useRef(null);
  if (autoSpeechTrackerRef.current == null) autoSpeechTrackerRef.current = createManeuverSpeechTracker();
  const transitSpeechTrackerRef = useRef(null);
  if (transitSpeechTrackerRef.current == null) transitSpeechTrackerRef.current = createSpokenTracker();
  useEffect(() => {
    // Al salir de navegación o silenciar, la voz se calla y se olvida
    // lo leído en los dos modos, para que la próxima navegación lo lea
    // de nuevo aunque se cambie de modo entre medias.
    if (!navActive || !navVoiceOn || isBackground) {
      stopNavVoice();
      autoSpeechTrackerRef.current.reset();
      transitSpeechTrackerRef.current.reset();
      return;
    }
    // En transporte la voz la lleva el efecto de tramos de abajo:
    // aquí se leerían giros («Gira a la derecha…») que no existen
    // en el itinerario.
    if (routeMode === "TRANSIT") return;
    if (!navNextStep || !navNextSplit) return;
    const text = maneuverSpeechText({
      action: navNextSplit.action,
      street: navNextSplit.street,
      metersToTurn: navProgress?.metersToTurn,
    });
    if (!text) return;
    // Clave del paso, no del texto leído: el texto lleva los metros
    // y cambia en cada fix sin cambiar de paso. Los metros van aparte
    // para que el rastreador re-anuncie solo al cruzar un umbral
    // (200/100/50 m…) con la distancia de ese momento.
    const toSpeak = autoSpeechTrackerRef.current.next(
      `${navProgress?.stepIndex ?? 0}:${navNextStep.text}`,
      text,
      navProgress?.metersToTurn,
    );
    if (toSpeak) speakManeuver(toSpeak);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navActive, navVoiceOn, isBackground, navNextStep?.text, navProgress?.stepIndex, navProgress?.metersToTurn]);
  // Voz en transporte (propuesta 1): lee el tramo al cambiar —
  // «Camina hasta Del Ladrillero», «Sube al C41-V1 dirección
  // Chulavista». Sin limpieza que cancele, como en Auto (ver arriba):
  // al recalcular, el índice pasa por null y el efecto vuelve a
  // correr; antes su limpieza cancelaba la locución a media frase y
  // al volver el tramo se releía desde el principio. Se deduplica por
  // texto de `transitDisplay.speech`: mismo tramo tras un recálculo,
  // mismo texto, no se relee. Al salir o silenciar, el efecto sí
  // calla la voz y olvida lo leído.
  useEffect(() => {
    // Al salir de navegación o silenciar, la voz se calla y se olvida
    // lo leído en los dos modos (ver efecto de Auto arriba).
    if (!navActive || !navVoiceOn || isBackground) {
      stopNavVoice();
      autoSpeechTrackerRef.current.reset();
      transitSpeechTrackerRef.current.reset();
      return;
    }
    if (routeMode !== "TRANSIT") return;
    // Al recalcular, transitDisplay es null y no hay nada que leer:
    // no se cancela nada y no se olvida lo leído.
    const text = transitSpeechTrackerRef.current.next(transitDisplay?.speech);
    if (text) speakManeuver(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navActive, navVoiceOn, isBackground, routeMode, transitSegmentIndex, transitDisplay?.speech]);
  // Tick de la llegada (1 dic 2026): sin re-render la hora no se
  // mueve (ver comentario de navNowMs). Cada 20 s mientras navega.
  useEffect(() => {
    if (!navActive || isBackground) return;
    setNavNowMs(Date.now());
    const id = setInterval(() => setNavNowMs(Date.now()), 20000);
    return () => clearInterval(id);
  }, [navActive, isBackground]);
  // Sección de la siguiente maniobra DENTRO de la tarjeta (1 dic 2026,
  // Jonathan: el panel oscuro suelto debajo de la tarjeta se veía como
  // dos elementos separados): la sección blanca del negocio/evento/
  // servicio arriba y la azul Facebook de la maniobra abajo, pegadas, con el
  // mismo ancho y un solo borde redondeado (24) para todo el conjunto
  // — el `overflow: hidden` de la tarjeta recorta las esquinas
  // inferiores de la sección oscura al radio de la tarjeta. Solo
  // mientras navega y hay paso actual; fuera de navegación la tarjeta
  // queda como antes. El contenido es el mismo panel de antes (flecha,
  // acción + calle, metros) con su `aria-live`. El click no abre la
  // ficha (la tarjeta de evento abre el detalle al tocarla).
  // El `margin` negativo la lleva a sangre hasta el borde de la tarjeta
  // en las de servicio y compacta, que tienen padding 12px 14px 6px.
  // En las de evento y negocio la tarjeta NO tiene padding: ahí el
  // mismo margen empujaba la sección 14 px fuera y su contenido quedaba
  // pegado al borde (inset 0, MAPA-R15, 4 dic 2026). Por eso hay dos
  // variantes con el mismo contenido: `navManeuverSection` (con
  // sangrado, servicio/compacta) y `navManeuverSectionInset` (sin
  // margen, evento/negocio; el azul ocupa todo el ancho y el contenido
  // queda a 14 px del borde, como en las demás tarjetas).
  // (MAPA-R15, 4 dic 2026): el contenido se evalúa SOLO si hay paso
  // y maniobra — sin el guarda, `maneuverStep.maneuver` reventaba en
  // cada render del mapa (maneuverStep es null fuera de navegación).
  const navManeuverInner = (maneuverStep && maneuverSplit) ? (<>
    {/* Sin emoji en la barra (6 dic 2026, Jonathan: el emoji
        quitaba espacio y la calle quedaba cortada): la columna
        central ocupa todo el ancho menos la distancia, que SE
        QUEDA a la derecha. La calle ya no lleva ellipsis: se
        parte en dos líneas para que el nombre se vea completo. */}
    <div style={{ flex: 1, minWidth: 0 }}>
      {maneuverSplit.street ? (
        <>
          <div style={{ fontSize: 13, color: "rgba(255,255,255,0.85)", fontWeight: 600, lineHeight: 1.2 }}>{maneuverSplit.action}</div>
          <div style={{ fontSize: 22, color: "#FFFFFF", fontWeight: 800, lineHeight: 1.15, overflowWrap: "break-word" }}>{maneuverSplit.street}</div>
        </>
      ) : (
        <div style={{ fontSize: 22, color: "#FFFFFF", fontWeight: 800, lineHeight: 1.15 }}>{maneuverSplit.action}</div>
      )}
    </div>
    <div style={{ borderLeft: "1px solid rgba(255,255,255,0.25)", paddingLeft: 12, fontSize: 24, color: "#FFFFFF", fontWeight: 800, whiteSpace: "nowrap", flexShrink: 0 }}>{formatRouteDistance(maneuverMeters)}</div>
  </>) : null;
  const navManeuverSection = navActive && routeMode !== "TRANSIT" && maneuverStep && maneuverSplit ? (
    <div aria-live="polite" onClick={(e) => e.stopPropagation()} style={{ background: "#1877F2", margin: "0 -14px -6px", padding: "12px 14px", display: "flex", alignItems: "center", gap: 12 }}>{navManeuverInner}</div>
  ) : null;
  const navManeuverSectionInset = navActive && routeMode !== "TRANSIT" && maneuverStep && maneuverSplit ? (
    <div aria-live="polite" onClick={(e) => e.stopPropagation()} style={{ background: "#1877F2", margin: "0", padding: "12px 14px", display: "flex", alignItems: "center", gap: 12 }}>{navManeuverInner}</div>
  ) : null;
  // Sección del tramo actual en transporte (propuesta 1): misma
  // barra azul #1877F2 que en Auto, con el tramo en grande y la
  // barra fina de progreso del viaje debajo. A pie, a la derecha
  // van los metros que faltan del tramo (en vivo); en transporte,
  // las estaciones que faltan (o la hora de llegada del tramo). Las
  // dos variantes son las mismas que en Auto: con sangrado para la
  // compacta y servicios, sin margen para evento y negocio.
  const transitManeuverInner = (navActive && routeMode === "TRANSIT" && transitBannerDisplay) ? (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        {/* Sin emoji en la barra (6 dic 2026, Jonathan: el emoji
            de 34 px + la distancia se comían el ancho y «Camina
            hasta Plaza de Armas» quedaba en «Camina hast…»): la
            columna central ocupa todo el ancho menos la distancia
            («684 m», que SE QUEDA) y el chevron. La instrucción ya
            no lleva ellipsis: se parte en dos líneas para que el
            destino se vea siempre completo. */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, color: "rgba(255,255,255,0.85)", fontWeight: 600, lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{transitBannerDisplay.small}</div>
          <div style={{ fontSize: 22, color: "#FFFFFF", fontWeight: 800, lineHeight: 1.15, overflowWrap: "break-word" }}>{transitBannerDisplay.big}</div>
        </div>
        <div style={{ borderLeft: "1px solid rgba(255,255,255,0.25)", paddingLeft: 12, fontSize: transitBannerDisplay.kind === "transit" && transitBannerDisplay.right && transitBannerDisplay.right.length > 10 ? 16 : 24, color: "#FFFFFF", fontWeight: 800, whiteSpace: "nowrap", flexShrink: 0 }}>{transitBannerDisplay.kind === "transit" ? transitBannerDisplay.right : formatRouteDistance(transitBannerMeters)}</div>
        {/* Chevron para ver los pasos del viaje navegando (5 dic 2026,
            Jonathan): abre la lista completa de pasos + «Otras
            opciones» debajo de la barra, sin salir de la navegación.
            Un solo glifo con rotación (5 dic 2026, Jonathan: la ⌄
            cerrada se veía más chica que la ⌃ abierta — en iOS los
            dos glifos se ven de distinto tamaño con el mismo
            fontSize): siempre ⌃, girada 180° al cerrar, así mide lo
            mismo en los 2 estados, del tamaño grande. El resto de la
            barra no se toca. */}
        <button className="press glass-touch" onClick={(e) => { e.stopPropagation(); setNavTransitStepsOpen((v) => !v); }} aria-label={navTransitStepsOpen ? "Cerrar pasos del viaje" : "Ver pasos del viaje"} aria-expanded={navTransitStepsOpen} style={{ background: "transparent", border: "none", padding: 6, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, position: "relative" }}>
          <span style={{ fontSize: 16, fontWeight: 800, color: "#FFFFFF", lineHeight: 1, display: "inline-block", transform: navTransitStepsOpen ? "none" : "rotate(180deg)", transition: "transform 0.2s ease" }}>⌃</span>
        </button>
      </div>
      <div style={{ height: 3, background: "rgba(255,255,255,0.25)", borderRadius: 2, overflow: "hidden" }}>
        <div style={{ width: `${Math.round(transitProgressFrac * 100)}%`, height: "100%", background: "#FFFFFF", borderRadius: 2 }} />
      </div>
    </div>
  ) : null;
  const transitManeuverSection = navActive && routeMode === "TRANSIT" && transitBannerDisplay ? (
    <div aria-live="polite" onClick={(e) => e.stopPropagation()} style={{ background: "#1877F2", margin: "0 -14px -6px", padding: "12px 14px" }}>{transitManeuverInner}</div>
  ) : null;
  const transitManeuverSectionInset = navActive && routeMode === "TRANSIT" && transitBannerDisplay ? (
    <div aria-live="polite" onClick={(e) => e.stopPropagation()} style={{ background: "#1877F2", margin: "0", padding: "12px 14px" }}>{transitManeuverInner}</div>
  ) : null;
  // Sin «Ver pasos» en Auto/Bici/A pie (2 dic 2026, Jonathan): la
  // lista de pasos ya no se despliega desde la tarjeta — una vez
  // navegando, el panel de maniobra dice cada giro. En Transporte sí
  // hay desplegable (5 dic 2026): la chevron de la barra azul abre
  // los pasos del viaje (navTransitStepsOpen).

  // Medir la tarjeta del pin para centrar el pin en el espacio libre
  // debajo de ella (30 nov 2026): GMap necesita saber cuánto mide
  // para dejar el pin centrado en el hueco de abajo. Se mide el rect
  // de la tarjeta contra el del envoltorio del mapa: (alto de la
  // tarjeta + su distancia a la parte superior del mapa) / 2 es cuánto
  // hay que bajar el pin respecto al centro del mapa — esa fórmula
  // centra el pin en el espacio libre de abajo valga donde valga la
  // tarjeta (arriba completa a pantalla completa o centrada en
  // incrustado). Se re-mide en cada render (la tarjeta crece al
  // entrar a pantalla completa o al desplegarla); el setState
  // tiene guarda para no re-renderizar por gusto.
  const mapWrapRef = useRef(null);
  const [pinCenterOffset, setPinCenterOffset] = useState(0);
  useEffect(() => {
    if (!mapPin) {
      if (pinCenterOffset !== 0) setPinCenterOffset(0);
      return;
    }
    const wrap = mapWrapRef.current;
    if (!wrap) return;
    const measure = () => {
      // Al cambiar entre tarjeta completa y compacta (al iniciar la
      // navegación, o al desplegarla) AnimatePresence deja las DOS en
      // el DOM durante la animación de salida (0.4 s) con el mismo
      // data-pin-card: querySelector cogía la primera (la completa,
      // más alta por la foto) y el panel de maniobra quedaba flotando
      // a mitad de pantalla con un hueco (30 nov 2026, Jonathan). La
      // compacta va después en el DOM, así que con tarjeta compacta
      // se mide la última y si no la primera; cuando solo hay una, es
      // la misma. Esto también centra el pin con la altura correcta.
      const cards = wrap.querySelectorAll(`[data-pin-card="${CSS.escape(mapPin.id)}"]`);
      const card = navCompact ? cards[cards.length - 1] : cards[0];
      if (!card) return;
      const r = card.getBoundingClientRect();
      const w = wrap.getBoundingClientRect();
      const off = (r.top - w.top + r.height) / 2;
      setPinCenterOffset((prev) => (Math.abs(prev - off) > 1 ? off : prev));
    };
    measure();
    // Re-medir al terminar la animación de salida (0.4 s): si la
    // medida inicial cayó en plena transición, la segunda ya ve solo
    // la tarjeta actual.
    const t = setTimeout(measure, 500);
    return () => clearTimeout(t);
    // Solo cuando cambia algo que mueve la tarjeta (E11, 30 nov 2026,
    // análisis de la sección): antes se medía en CADA render,
    // incluido cada fix GPS en navegación (mide dos veces el layout
    // por render y lee rects de capas con animaciones).
    // MAPA-M4 (tanda 2): la altura también cambia con la maniobra
    // (navNextStep: la sección se monta con el primer navProgress y
    // pasa de 1 a 2 líneas si el paso no trae calle), con la bocina
    // (navVoiceOn: la fila de píldoras crece al aparecer) y con el
    // tramo en Transporte (transitSegmentIndex). navProgress a secas
    // NO va: cambia en cada fix y volvería la medición por fix que
    // quitó E11; sus cambios de alto ya los cubren navNextStep y
    // transitSegmentIndex.
  }, [mapPin, mapFullScreen, navActive, routeInfo, navNextStep, navVoiceOn, transitSegmentIndex]);

  // Controles de ruta DENTRO de la tarjeta del pin (30 nov 2026):
  // el panel flotante quedaba tapado detrás de la tarjeta — la tarjeta
  // pinta con zIndex 100000 por encima del contenedor del mapa
  // (zIndex 99999), así que el panel, aunque tenía zIndex 100001, no
  // salía de su propio contexto de apilamiento. Los modos y el resumen
  // viven ahora en la propia tarjeta, solo con píldoras para no
  // hacerla grande. Solo con ruta activa (pantalla completa + pin):
  // al tocar una píldora cambia el travelMode y GMap recalcula la
  // ruta por las calles. `onImage` es para la tarjeta de evento, cuyo
  // fondo es la foto oscura. Sin resumen de ruta ni «Ver pasos»
  // (2 dic 2026, Jonathan): la barra inferior ya trae distancia y
  // tiempo, y navegando el panel de maniobra dice cada giro; solo
  // queda el estado mientras no hay ruta («Calculando ruta…» o la
  // línea recta si Directions falló, E2).
  // Cambiar de modo durante la navegación recalcula desde la posición
  // actual, no desde donde se inició (E6, 30 nov 2026, análisis de la
  // sección): si no, la línea nueva arranca por detrás del usuario y
  // dispara «Recalculando ruta…» en cuanto llega el primer fix.
  // Cambiar a Transporte navegando (5 dic 2026, propuesta 1): la
  // navegación sigue, guiada por tramos — no se para como antes.
  const changeRouteMode = (mode) => {
    // MAPA-M11 (tanda 2): antes del primer fix no hay navPositionRef y
    // la ruta se recalculaba desde el origen viejo; sin fix, el origen
    // es la última posición conocida (userCoords) o el origen actual.
    if (navActive) {
      const origin = navPositionRef.current || (userCoordsFresh ? userCoords : null) || navOrigin;
      if (origin) setNavOrigin(origin);
    }
    setRouteMode(mode);
    setRouteAltIndex(0);
    navAltKeepRef.current = null;
  };

  // Elegir una alternativa en transporte (5 dic 2026, propuesta 2):
  // la tarjeta cambia su resumen y su línea de tiempo con los datos
  // de esa alternativa (ya están en routeInfo.alternatives) y GMap
  // mueve la línea dibujada con setRouteIndex.
  const selectRouteAlternative = (index) => {
    const alt = routeInfo?.alternatives?.[index];
    if (!alt || index === routeAltIndex) return;
    setRouteAltIndex(index);
    setRouteInfo((prev) => (prev ? withRouteAlternative(prev, index) : prev));
  };

  // Elegir una alternativa NAVEGANDO (5 dic 2026, Jonathan: ver pasos
  // y cambiar de ruta sin salir de la navegación — revierte la
  // decisión de la #609): como en la vista previa se cambia routeInfo
  // con los datos de la alternativa, y además se recalcula desde la
  // posición actual (reutiliza el recálculo por desvío) para que la
  // ruta nueva nazca donde va el usuario y no por detrás; la
  // alternativa elegida se conserva al llegar la ruta nueva
  // (handleRouteInfo + navAltKeepRef) y el panel se cierra, volviendo
  // a la barra del tramo actual.
  const selectRouteAlternativeNav = (index) => {
    const alt = routeInfo?.alternatives?.[index];
    if (!alt) { setNavTransitStepsOpen(false); return; }
    if (index !== routeAltIndex) {
      navAltKeepRef.current = index;
      selectRouteAlternative(index);
      if (navPositionRef.current) setNavOrigin(navPositionRef.current);
      setNavRecalcSeq((s) => s + 1);
    }
    setNavTransitStepsOpen(false);
  };

  // Sin ruta por carretera (Directions falló tras los reintentos
  // silenciosos): en vez de «Calculando ruta…» para siempre, la
  // distancia en línea recta (E2). getKm es el helper de la vista.
  // En Transporte sin servicio (MAPA-N9, tanda 2): Directions devuelve
  // ZERO_RESULTS de noche o fuera de horario y GMap reporta
  // 'no-transit' — se dice así, no se finge una ruta en línea recta.
  const routeErrorText = () => {
    if (routeStatus === "no-transit") {
      return "Sin servicio de transporte a esta hora";
    }
    if (userCoords && mapPin?.lat && mapPin?.lng) {
      const d = getKm(userCoords.lat, userCoords.lng, parseFloat(mapPin.lat), parseFloat(mapPin.lng));
      return `A ${d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`} en línea recta`;
    }
    return "Ruta no disponible por ahora";
  };

  const routeControls = (onImage) => {
    if (!mapFullScreen) return null;
    // En navegación la tarjeta es clara aunque el tema sea oscuro, así
    // que los controles usan la paleta clara: `cDark` es el oscuro
    // efectivo y `navT` la paleta de la tarjeta (ver NAVT arriba).
    const cDark = dark && !navActive;
    if (!userCoords) {
      return (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12, color: onImage ? "rgba(255,255,255,0.85)" : navT.sub, fontWeight: 600, flex: 1 }}>Activa tu ubicación para ver la ruta</span>
          <button className="press glass-touch" onClick={(e) => { e.stopPropagation(); requestLocation(); }} style={{ background: "#0ea5e9", color: "#fff", border: "none", padding: "6px 12px", borderRadius: 9999, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", flexShrink: 0, position: "relative" }}>Activar GPS</button>
        </div>
      );
    }
    return (
      <>
        {/* Píldoras de modo (5 dic 2026, propuesta 1): sin partirse —
            «A pie» se partía en «A» / «pie» porque el botón podía
            encogerse y el texto saltaba de línea. Con nowrap + sin
            encoger, la etiqueta siempre va en una línea; en pantallas
            muy estrechas la fila se desplaza en horizontal (5 dic
            2026, Jonathan: la bocina bajaba a su propia fila), nunca
            baja a otra fila. */}
        {/* Área táctil 44 px (MAPA-M3/M3B, tanda 2): las píldoras y la
            bocina miden ~28 px; el ::after de .glass-touch les da 8 px
            por lado sin cambiar el tamaño visible. La fila lleva 8 px
            de relleno vertical con margen negativo para que el ::after
            quepa dentro del área desplazable (con overflow-x auto, sin
            ese relleno la parte de arriba y abajo quedaría recortada
            y no se podría tocar); el alto visual de la tarjeta no cambia. */}
        <div className="route-pills-row" style={{ display: "flex", gap: 4, alignItems: "center", flexWrap: "nowrap", overflowX: "auto", scrollbarWidth: "none", padding: "8px 0", margin: "-8px 0" }}>
          {ROUTE_MODES.map(m => {
            const isSel = routeMode === m.id;
            return (
              <button key={m.id} className="press glass-touch" aria-pressed={isSel} onClick={(e) => { e.stopPropagation(); changeRouteMode(m.id); }} style={{ display: "flex", alignItems: "center", gap: 4, padding: "5px 8px", whiteSpace: "nowrap", flexShrink: 0, position: "relative", background: isSel ? (onImage ? "#FFFFFF" : (cDark ? "#FFFFFF" : "#1877F2")) : (onImage ? "rgba(255,255,255,0.15)" : "transparent"), color: isSel ? (onImage ? "#18181B" : (cDark ? "#18181B" : "#FFFFFF")) : (onImage ? "#FFFFFF" : navT.sub), border: `1px solid ${isSel ? "transparent" : (onImage ? "rgba(255,255,255,0.35)" : navT.border)}`, borderRadius: 9999, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                <span style={{ fontSize: 13 }}>{m.emoji}</span>
                <span>{m.label}</span>
              </button>
            );
          })}
          {/* Bocina junto a las píldoras (1 dic 2026, Jonathan: en la
              barra inferior se veía mal y apretaba el tiempo y la
              distancia): solo en navegación y si el dispositivo tiene
              síntesis de voz. Mismo toggle que antes; no se mueve a la
              sección oscura de la maniobra. A 28 px, a la altura de
              las píldoras (5 dic 2026, Jonathan: a 36 px no cabía y
              bajaba a su propia fila): las 5 van en una fila; si no
              caben, la fila se desplaza en horizontal, nunca baja. */}
          {navActive && navVoiceSupported && (
            <button className="press glass-touch" onClick={(e) => { e.stopPropagation(); toggleNavVoice(); }} aria-label={navVoiceOn ? t("mapa_voz_silenciar", "Silenciar voz") : t("mapa_voz_activar", "Activar voz")} aria-pressed={navVoiceOn} style={{ width: 28, height: 28, borderRadius: 9, border: `1px solid ${onImage ? "rgba(255,255,255,0.35)" : navT.border}`, background: navVoiceOn ? "#1877F2" : (onImage ? "rgba(255,255,255,0.15)" : navT.white), display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0, position: "relative" }}>
              <Icon name={navVoiceOn ? "volume" : "volume_off"} size={15} color={navVoiceOn ? "#FFFFFF" : (onImage ? "#FFFFFF" : navT.text)} />
            </button>
          )}
        </div>
        {/* Resumen de ruta (2 dic 2026, Jonathan: fuera): con ruta
            calculada la barra inferior ya trae la distancia por ruta
            y el tiempo del modo, así que el «210.6 km • 2 h 45 min»
            duplicaba. Sin ruta no hay barra abajo: el estado sigue —
            «Calculando ruta…» mientras se calcula, o la línea recta
            si Directions falló (E2). En navegación la tarjeta es
            compacta y ya no se despliega (5 dic 2026, Jonathan: la
            chevron ⌄ de arriba no le ve función): con ruta no se
            pinta nada debajo de las píldoras. */}
        {(() => {
          if (routeInfo) {
            return null;
          }
          const summaryText = routeStatus === "error" || routeStatus === "no-transit"
            ? routeErrorText()
            : "Calculando ruta…";
          return (
            <div style={{ fontSize: 12, color: onImage ? "rgba(255,255,255,0.85)" : navT.sub, fontWeight: 600 }}>
              {summaryText}
            </div>
          );
        })()}
      </>
    );
  };

  // Fila de la línea de tiempo en transporte (5 dic 2026, propuesta
  // 2): cada tramo con su icono y su detalle — el distintivo de línea
  // con su color oficial en los tramos de tren/camión, y el tramo a
  // pie entre dos transportes como transbordo (🔀). El último tramo a
  // pie lleva 📍. La frecuencia («sale cada N min») NO la devuelve
  // Directions, así que no se muestra nunca.
  const renderTransitStep = (step, index, steps) => {
    const isTransit = step.travelMode === "TRANSIT" && step.transit;
    const prev = steps[index - 1];
    const next = steps[index + 1];
    const isTransfer = !isTransit && prev?.travelMode === "TRANSIT" && next?.travelMode === "TRANSIT";
    const isLast = index === steps.length - 1;
    const icon = isTransit
      ? transitVehicleIcon(step.transit.vehicleType)
      : isTransfer ? "🔀" : isLast ? "📍" : "🚶";
    const dur = step.durationSeconds ? formatRouteDuration(step.durationSeconds) : "";
    const dist = step.distanceMeters != null ? formatRouteDistance(step.distanceMeters) : "";
    const chip = isTransit ? transitLineChip(step.transit) : null;
    const stops = isTransit && step.transit.numStops != null
      ? (step.transit.numStops === 1 ? "1 estación" : `${step.transit.numStops} estaciones`)
      : "";
    const metaBits = isTransit
      ? [
          step.transit.departureTimeText && step.transit.headsign
            ? `${step.transit.departureTimeText} · Dirección ${step.transit.headsign}`
            : step.transit.headsign ? `Dirección ${step.transit.headsign}` : step.transit.departureTimeText,
          [stops, dur].filter(Boolean).join(" · "),
        ].filter(Boolean)
      : [[dur, dist].filter(Boolean).join(" · ")].filter(Boolean);
    const title = isTransit
      ? (step.transit.departureStop && step.transit.arrivalStop
        ? `${step.transit.departureStop} → ${step.transit.arrivalStop}`
        : step.text)
      : isTransfer ? "Transbordo" : step.text;
    return (
      <div key={index} style={{ display: "flex", gap: 10 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0, width: 28 }}>
          <div style={{ width: 28, height: 28, borderRadius: "50%", background: isTransit ? (chip?.bg || "#475569") : navT.white, border: `1px solid ${navT.border}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}>
            {icon}
          </div>
          {!isLast && <div style={{ width: 2, flex: 1, minHeight: 14, background: navT.border }} />}
        </div>
        <div style={{ flex: 1, minWidth: 0, paddingBottom: isLast ? 0 : 12 }}>
          {isTransit && chip && (
            <div style={{ marginBottom: 2 }}>
              <span style={{ display: "inline-block", background: chip.bg, color: chip.fg, borderRadius: 6, padding: "1px 7px", fontSize: 11, fontWeight: 800 }}>{chip.label}</span>
            </div>
          )}
          <div style={{ fontSize: 13, fontWeight: 700, color: navT.text, lineHeight: 1.25 }}>{title}</div>
          {isTransfer && (
            <div style={{ fontSize: 12, color: navT.sub, lineHeight: 1.3 }}>{step.text}</div>
          )}
          {metaBits.map((m, i) => (
            <div key={i} style={{ fontSize: 12, color: navT.sub, lineHeight: 1.3 }}>{m}</div>
          ))}
        </div>
      </div>
    );
  };

  // Itinerario paso a paso en transporte (5 dic 2026, propuesta 2
  // elegida por Jonathan): la línea de tiempo con los distintivos
  // de línea, tiempos por tramo, transbordos y hora de llegada, más
  // «Otras opciones» para cambiar de alternativa. Vive dentro de la
  // tarjeta del pin, debajo de las píldoras de modo, solo con el modo
  // Transporte y ruta calculada. En modo guiado la vista previa se
  // esconde (!navActive) y los pasos viven en el panel desplegable de
  // la barra azul (navTransitStepsPanel, 5 dic 2026: Jonathan pidió
  // verlos y cambiar de ruta navegando, revirtiendo la decisión de la
  // #609 de no poder cambiar de alternativa guiando). La línea de
  // tiempo Y las alternativas van en el MISMO contenedor con scroll
  // (máx. 260): fuera de él, la tarjeta crecía hasta tapar el mapa
  // entero y la línea de la ruta y las líneas de tren (TransitLayer)
  // no se veían. Así queda una franja de mapa visible debajo de la
  // tarjeta. No es el «Ver pasos» que se quitó el 2 dic 2026 (ese era
  // el desplegable de giros en auto/a pie/bici): este es el itinerario
  // de transporte, que es el producto elegido.
  // Pasos + «Otras opciones»: el mismo contenido en la vista previa y
  // navegando; solo cambia qué pasa al elegir una alternativa
  // (`onSelectAlt`: en la vista previa solo cambia la ruta, navegando
  // además recalcula desde la posición actual). A prueba de null: el
  // panel navegando construye su interior en cada render, también
  // antes de que llegue la ruta — sin el guarda reventaba MapView
  // entero al abrir el mapa (`routeInfo.steps` de null).
  const transitStepsContent = (onSelectAlt) => (
    <>
      {(routeInfo?.steps || []).map((step, i) => renderTransitStep(step, i, routeInfo?.steps || []))}
      {routeInfo?.alternatives?.length > 1 && (
        <div style={{ paddingTop: 4 }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: navT.text, marginBottom: 6 }}>Otras opciones</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {(routeInfo?.alternatives || []).map((alt, i) => {
              const isSel = (routeInfo?.selectedAlt ?? 0) === i;
              const chips = [];
              (alt.steps || []).forEach((s) => {
                const c = transitLineChip(s.transit);
                if (c && !chips.some((x) => x.label === c.label)) chips.push(c);
              });
              return (
                <button key={i} className="press" aria-pressed={isSel} onClick={(e) => { e.stopPropagation(); onSelectAlt(i); }} style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "stretch", textAlign: "left", background: isSel ? "rgba(24,119,242,0.06)" : navT.white, border: `1px solid ${isSel ? "#1877F2" : navT.border}`, borderRadius: 12, padding: "8px 10px", cursor: "pointer", fontFamily: "inherit" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ display: "flex", gap: 4, flexWrap: "wrap", flex: 1, minWidth: 0 }}>
                      {chips.map((c) => (
                        <span key={c.label} style={{ display: "inline-block", background: c.bg, color: c.fg, borderRadius: 6, padding: "1px 7px", fontSize: 11, fontWeight: 800 }}>{c.label}</span>
                      ))}
                      {chips.length === 0 && <span style={{ fontSize: 12, fontWeight: 700, color: navT.text }}>A pie</span>}
                    </span>
                    <span style={{ fontSize: 13, fontWeight: 800, color: navT.text, whiteSpace: "nowrap" }}>{formatRouteDuration(alt.durationSeconds)}</span>
                  </div>
                  <div style={{ fontSize: 11, color: navT.sub, fontWeight: 600 }}>
                    {[alt.transit?.fareText ? `${alt.transit.fareText} · ` : "", formatTransfers(alt.transit?.transfers ?? 0)].filter(Boolean).join("") || "—"}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
  const transitItinerary = (routeMode === "TRANSIT" && routeInfo?.steps?.length && !navActive) ? (
    <div onClick={(e) => e.stopPropagation()} style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 4, textAlign: "left" }}>
      <div style={{ maxHeight: 260, overflowY: "auto", display: "flex", flexDirection: "column" }}>
        {transitStepsContent(selectRouteAlternative)}
      </div>
    </div>
  ) : null;

  // Pasos del viaje NAVEGANDO en transporte (5 dic 2026, Jonathan):
  // la lista completa de pasos + «Otras opciones» debajo de la barra
  // azul del tramo actual, sin salir de la navegación. Se abre con la
  // chevron de la barra; al elegir una alternativa o al cerrar, se
  // vuelve a la barra del tramo actual. Dos variantes como las
  // secciones de maniobra: con sangrado para la compacta y servicios,
  // sin margen para evento y negocio.
  // (función, no JSX directo: el interior solo se construye cuando el
  // panel se pinta; en cada render reventaba con routeInfo en null).
  const navTransitStepsPanelInner = () => (
    <>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: 13, fontWeight: 800, color: navT.text }}>Pasos del viaje</span>
        <button className="press" onClick={(e) => { e.stopPropagation(); setNavTransitStepsOpen(false); }} style={{ background: "transparent", border: `1px solid ${navT.border}`, borderRadius: 9999, padding: "4px 10px", fontSize: 12, fontWeight: 700, color: navT.sub, cursor: "pointer", fontFamily: "inherit" }}>Cerrar</button>
      </div>
      <div style={{ maxHeight: 260, overflowY: "auto", display: "flex", flexDirection: "column" }}>
        {transitStepsContent(selectRouteAlternativeNav)}
      </div>
    </>
  );
  const navTransitStepsPanel = (navActive && routeMode === "TRANSIT" && navTransitStepsOpen && routeInfo?.steps?.length) ? (
    <div onClick={(e) => e.stopPropagation()} style={{ background: navT.white, margin: "0 -14px -6px", padding: "10px 14px 12px", display: "flex", flexDirection: "column", gap: 10, textAlign: "left" }}>{navTransitStepsPanelInner()}</div>
  ) : null;
  const navTransitStepsPanelInset = (navActive && routeMode === "TRANSIT" && navTransitStepsOpen && routeInfo?.steps?.length) ? (
    <div onClick={(e) => e.stopPropagation()} style={{ background: navT.white, margin: 0, padding: "10px 14px 12px", display: "flex", flexDirection: "column", gap: 10, textAlign: "left" }}>{navTransitStepsPanelInner()}</div>
  ) : null;

  // El botón «Iniciar ruta» no sale a pantalla completa (30 nov 2026,
  // revisión de la sección): ahí ya estás dentro — la ruta se pide
  // sola al ampliar y las píldoras y la barra inferior de «Iniciar
  // ruta» ya la cubren. Antes se ocultaba solo con la ruta dibujada
  // (routeDrawn), pero a pantalla completa
  // el botón no hace nada en ningún caso, y si falta el GPS la
  // tarjeta ya trae su propio «Activar GPS». En incrustado siempre
  // sale: arranca la navegación en un toque (1 dic 2026).
  const hideRouteButton = mapFullScreen;

  // La ventana de GPS se puede cerrar y el cierre se recuerda
  // (tanda C, 13 dic 2026): antes volvía en cada entrada al mapa y
  // al cambiar de ciudad, como si nunca se hubiera cerrado.
  const [gpsDismissed, setGpsDismissed] = useState(() => {
    try { return localStorage.getItem("cg_gps_card_dismissed") === "1"; } catch { return false; }
  });
  const dismissGpsCard = () => {
    setGpsDismissed(true);
    try { localStorage.setItem("cg_gps_card_dismissed", "1"); } catch { /* Storage es opcional. */ }
  };

  // Sin animación de entrada ni de salida si el usuario prefiere reducir
  // movimiento (la clase .scale-in-center ya se apaga sola por CSS).
  const reduceMotion = prefersReducedMotion();

  // Botón circular de vidrio (30 nov 2026, Jonathan): el botón de
  // ampliar/reducir el mapa y la X de la tarjeta son del mismo tamaño
  // (28, como la X) y el mismo círculo translúcido, estilo iOS, como
  // el botón «Mi ubicación» del mapa (fondo translúcido + borde +
  // sombra). Sin backdrop-filter desde el 5 dic 2026 (parpadeo al
  // mover el mapa): el fondo ya es 0.9 opaco y el blur no se nota,
  // pero obligaba al compositor a remuestrear el mapa en cada frame
  // del paneo en la GPU del teléfono. Nada de un botón sólido y el
  // otro distinto: solo cambia el icono (⤢ / ✕).
  const glassCircleBtn = {
    width: 28, height: 28, borderRadius: "50%",
    background: dark ? "rgba(35,35,38,0.9)" : "rgba(255,255,255,0.9)",
    border: dark ? "1px solid rgba(255,255,255,0.15)" : "1px solid rgba(0,0,0,0.08)",
    boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
    display: "flex", alignItems: "center", justifyContent: "center",
    cursor: "pointer", flexShrink: 0,
    // Relativo para el ::after de .glass-touch (E10): el área táctil
    // crece 8 px por lado sin cambiar el tamaño visible del botón.
    position: "relative",
  };
  const glassCircleIcon = dark ? "#FAFAFA" : "#18181B";

  // Sync URL to /mapa/:city for SEO
  useEffect(() => {
    if (activeCity) {
      const target = `/mapa/${activeCity}`;
      if (window.location.pathname !== target) {
        window.history.replaceState({}, '', target);
      }
    }
  }, [activeCity]);

  // Al abrir el mapa, la ciudad completa ya está precargada (pines
  // ligeros, loadCityPins). El mapa ya no pide al servidor en cada
  // movimiento: filtra en local los pines cargados. Mientras la precarga
  // no llega, se usan los pines pesados como antes.
  useEffect(() => { if (activeCity) loadCityPins(activeCity); }, [activeCity, loadCityPins]);
  // «Lo más cerca de ti» por distancia real (28 nov 2026): mismo loader
  // que la sección del inicio; sin GPS no se pide nada. Fluidez 4ª
  // pasada (nº 2): depende también de `cityPinsFull.length` para que el
  // loader re-evalúe cuando llegan los pines de la ciudad completa.
  useEffect(() => { if (userCoords) loadNearbyBusinesses(userCoords.lat, userCoords.lng); }, [userCoords, cityPinsFull.length, loadNearbyBusinesses]);

  // Solo pines de la ciudad activa (1 dic 2026, Villa Ganz en
  // Barcelona): al cambiar de ciudad los pines viejos se ven un
  // instante (loadCityPins no vacía el pool hasta que llega la ciudad
  // nueva) y con la red caída (402) la ciudad nueva no llega nunca;
  // sin este gate los pines de la ciudad del GPS se quedan pintados
  // bajo la ciudad nueva. El pool YA debería ser de la ciudad activa;
  // esto solo saca lo que se coló por datos viejos (por `city_slug`,
  // sin rama de distancia: el caso #490 sigue pasando porque sus
  // negocios están registrados como Guadalajara).
  // Memoizado de verdad (11 dic 2026, auditoría de desperdicio):
  // sin useMemo este array nacía nuevo en cada render y derrotaba
  // los memos de abajo (cityPins/displayedPins nunca acertaban), así
  // que GMap re-corría el diff de marcadores de toda la ciudad en
  // cada render — en navegación, con cada fix GPS.
  const pinPool = useMemo(
    () => (cityPinsFull.length ? cityPinsFull : mapPins).filter(b => belongsToActiveCity(b, activeCity)),
    [cityPinsFull, mapPins, activeCity]
  );
  // Memoizados: antes cada render de MapView (y de App) armaba arrays
  // nuevos y el memo de GMap (que exige businesses por identidad)
  // siempre fallaba, así que el mapa se re-corría entero por gusto.
  const cityPins = useMemo(
    () => (mapFullScreen ? pinPool : pinPool.filter(b => isNear(b, userCoords, activeCity, 40))),
    [pinPool, mapFullScreen, userCoords, activeCity]
  );
  const displayedPins = useMemo(() => {
    let pins = (activeCat === "todas" || activeCat === "explorar") ? cityPins : cityPins.filter(b => b.category === activeCat);
    if (nearbyFilter === "open") {
      pins = pins.filter(b => isOpenNow(b, tz));
    }
    return pins;
  }, [cityPins, activeCat, nearbyFilter, tz]);
  // Eventos del mapa memoizados (E7, 30 nov 2026, análisis de la
  // sección): antes el filter corría en cada render y el memo de GMap
  // (que compara `events` por identidad) siempre fallaba, así que el
  // efecto de pines se re-corría entero por gusto.
  // MAPA-N-N2 (tanda 3): antes filtraba por igualdad exacta de
  // city_slug, así que un evento de Zapopan no pintaba pin con
  // Guadalajara activa aunque sus negocios sí (belongsToActiveCity).
  // Ahora el evento pasa por la misma pertenencia que los negocios:
  // ciudad activa + zona metropolitana + 'all'.
  const mapEvents = useMemo(
    () => (events || []).filter(e => e.city_slug === 'all' || belongsToActiveCity(e, activeCity)),
    [events, activeCity]
  );
  // Radius limitation removed to show all businesses in the city
  const displayedPinIds = useMemo(() => new Set(displayedPins.map(b => b.id)), [displayedPins]);
  // «Lo más cerca de ti» por distancia real (28 nov 2026): si el loader
  // de cercanía trae filas para los filtros actuales (cualquier ciudad a
  // ≤15 km), la lista sale de ahí; si no, cae al camino viejo (allNearby
  // dentro de los pines de la ciudad activa). Así la vista no pierde
  // resultados cuando el usuario filtra por una categoría sin cercanos.
  // Solo en la ciudad activa (29 nov 2026): el loader es por GPS y sin
  // este filtro, al cambiar a Madrid, se pintaban los negocios de
  // Guadalajara. El fallback TAMBIÉN pasa por el gate estricto
  // (1 dic 2026, Villa Ganz en Barcelona): allNearby se arma con isNear,
  // cuya rama de distancia dejaba pasar negocios de Guadalajara cerca
  // del GPS con Barcelona activa; el comentario anterior afirmaba que
  // el fallback era de la ciudad activa, y era FALSO por esa rama.
  const nearbyFiltered = filterNearbyByActiveCity(nearbyBusinesses, activeCity).filter(b => (activeCat === "todas" || activeCat === "explorar" || b.category === activeCat) && (nearbyFilter !== "open" || isOpen(b)));
  const filteredNearby = nearbyFiltered.length > 0 ? nearbyFiltered : filterNearbyByActiveCity(allNearby.filter(b => displayedPinIds.has(b.id)), activeCity);
  const renderedNearby = filteredNearby.slice(0, visibleCount);

  const [prevFilters, setPrevFilters] = useState([nearbyRadius, nearbyFilter, activeCat]);
  if (prevFilters[0] !== nearbyRadius || prevFilters[1] !== nearbyFilter || prevFilters[2] !== activeCat) {
    setPrevFilters([nearbyRadius, nearbyFilter, activeCat]);
    setVisibleCount(5);
     
    queueMicrotask(() => { if (scrollRef.current) scrollRef.current.scrollLeft = 0; });
  }

  const cityName = cities.find(c => c.slug === activeCity)?.name || (activeCity ? activeCity.charAt(0).toUpperCase() + activeCity.slice(1).replace(/-/g, ' ') : t("tu_ciudad", "tu ciudad"));
  const shortCity = cityName.split(",")[0];

  // Centro del mapa: coordenadas de la ciudad activa (antes siempre Tepic).
  const cityCenter = useMemo(() => getCityCenter(cities.find(c => c.slug === activeCity), cityPins), [cities, activeCity, cityPins]);

  const handleScroll = (e) => {
    const { scrollLeft, scrollWidth, clientWidth } = e.target;
    // If scrolled within 100px of the end
    if (scrollLeft + clientWidth >= scrollWidth - 100) {
      if (visibleCount < filteredNearby.length) {
        setVisibleCount(prev => prev + 5);
      }
    }
  };

  return (
    <div style={{ paddingBottom: 84, ...viewStyle }}>
          {/* Default List Header (Always visible now) */}
          <div>
            <style>{`
              .exp-city-anim {
                display: inline;
                background: linear-gradient(90deg, #34D399 0%, #38BDF8 25%, #818CF8 50%, #38BDF8 75%, #34D399 100%);
                background-size: 200% auto;
                -webkit-background-clip: text;
                -webkit-text-fill-color: transparent;
                background-clip: text;
                animation: expGradientFlow 4s linear 1;
                font-weight: 900;
              }
              .exp-subtitle-anim {
                animation: expFadeUp 0.8s cubic-bezier(0.16, 1, 0.3, 1) forwards;
              }
              /* Área táctil (E10, 30 nov 2026, análisis de la sección):
                 los botones de vidrio de 28 px y la chevron de ~20 px
                 están por debajo de los 44 px recomendados. El
                 pseudo-elemento amplía el área de toque 8 px por lado
                 (44 px efectivos) sin cambiar el tamaño visible; el
                 botón debe ser posicionado (relative o absolute). */
              .glass-touch::after {
                content: "";
                position: absolute;
                inset: -8px;
              }
              /* Fila de píldoras de modo (5 dic 2026): sin salto de
                 línea y con desplazamiento horizontal si no cabe; la
                 barra de scroll va escondida. */
              .route-pills-row::-webkit-scrollbar {
                display: none;
              }
            `}</style>
            {/* Encabezado del mapa (1 dic 2026, Jonathan: el encabezado
                tapaba la aurora boreal): las dos bandas eran `T.white`
                opaco en oscuro (#1F1F1F) y tapaban la aurora en toda la
                zona del logo y las píldoras. Mismo patrón de la #524 y
                la #547 (Revista, /tours y /eventos): cristal
                cristal al 82% + blur(8px) en claro y oscuro, el mismo
                efecto que la barra inferior (13 dic 2026, Jonathan). La
                raíz de la vista no tiene
                fondo, así que la aurora ya pasaba por ahí. */}
            <div style={{ padding: "calc(env(safe-area-inset-top, 0px) + 10px) 20px 10px", background: T.glassBg, backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", textAlign: "center" }}>
              <img
                src="/citymap.mx.png"
                alt="CityMap"
                width={127}
                height={38}
                style={{ height: 38, objectFit: "contain", filter: dark ? "brightness(0) invert(1)" : "brightness(0)", display: "block", margin: "0 auto 4px" }}
              />
              <p className="exp-subtitle-anim section-category-subtitle" style={{ margin: 0, fontSize: 13, fontWeight: 600, color: T.sub, lineHeight: 1.4 }}>
                {t("encuentra_mejores_lugares", "Encuentra los mejores lugares en ")}<span className="exp-city-anim">{shortCity}</span>
              </p>
            </div>
            {/* Category Bar (Above Map) */}
            <div style={{ background: T.glassBg, backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", borderBottom: dark ? "1px solid rgba(255,255,255,0.14)" : "1px solid rgba(0,0,0,0.08)", padding: "0 20px 12px" }}>
              <SectionCategoryBar dark={dark} selectedKey={activeCat}>
                {[{id: "todas", label: t("todos_category", "Todos"), icon: "📍"}, ...cats].map(c => {
                   const isSel = activeCat === c.id || (c.id === "todas" && activeCat === "explorar");
                   return (
                     <button key={c.id} className="press" aria-pressed={isSel} onClick={() => setActiveCat(c.id === "todas" ? "explorar" : c.id)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 16px", background: isSel ? (dark ? "#FFFFFF" : "#18181B") : "transparent", color: isSel ? (dark ? "#18181B" : "#FFFFFF") : (dark ? "#D4D4D8" : T.sub), border: "none", borderRadius: 9999, fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", transition: "background-color 0.2s ease, color 0.2s ease", flexShrink: 0 }}>
                       {(() => {
                         // La categoría «Puntos de interés» (lugares) muestra
                         // el emoji 🏛️ como las demás categorías (decisión de
                         // Jonathan, 13 nov 2026); el resto usa su archivo/emoji.
                         const emojiOverride = categoryEmoji(c.id);
                         if (emojiOverride) return <span style={{ fontSize: 14 }}>{emojiOverride}</span>;
                         let iconVal = iconFile(c.icon) || "📍";
                         let cleanIcon = typeof iconVal === 'string' ? iconVal.trim() : iconVal;
                         let isImg = typeof cleanIcon === 'string' && (cleanIcon.toLowerCase().endsWith('.svg') || cleanIcon.toLowerCase().endsWith('.png'));
                         return isImg ? <img src={`/${cleanIcon}`} alt="" style={{ width: 14, height: 14, objectFit: "contain" }} /> : <span style={{ fontSize: 14 }}>{cleanIcon}</span>;
                       })()}
                       <span>{t(c.label, c.label)}</span>
                     </button>
                   );
                })}
              </SectionCategoryBar>
            </div>
          </div>

          {/* Sección del mapa: el envoltorio relativo ancla la tarjeta
              del pin (30 nov 2026, Jonathan: la tarjeta arriba completa
              no le gustó en vivo): en incrustado la tarjeta es flotante
              y redondeada, centrada en la sección, con velo; a pantalla
              completa va pegada hasta arriba a todo lo ancho, sin velo,
              y el pin queda centrado en el espacio libre de abajo. El
              recorte (bordes redondeados) vive en el div interior para
              que la tarjeta pueda desbordar hacia abajo sin recortarse. */}
          <div ref={mapWrapRef} style={mapFullScreen ? {
            position: "fixed", top: 0, left: 0, right: 0, bottom: 0, height: "100dvh", width: "100vw", zIndex: 99999, margin: 0, background: T.bg
          } : { margin: "16px 16px 8px", aspectRatio: "1 / 1.1", position: "relative", zIndex: 1 }}>
            <div style={{ position: "absolute", inset: 0, borderRadius: mapFullScreen ? 0 : 24, overflow: "hidden", boxShadow: mapFullScreen ? "none" : "0 12px 40px rgba(0,0,0,0.12)", border: mapFullScreen ? "none" : `1px solid ${T.border}`, background: T.bg }}>
            
            {/* Full Screen Toggle */}
            {/* Botón de ampliar/reducir el mapa: mismo círculo de vidrio
                de 28 que la X de la tarjeta (30 nov 2026, Jonathan) y
                por encima de ella (zIndex 100001) para que a pantalla
                completa —con la tarjeta pegada hasta arriba— siga
                visible y se pueda tocar. */}
            {/* Deslizamiento por transform en el envoltorio (14 dic
                2026, auditoría de parpadeos: animaba `top`, layout +
                sombra por frame sobre el canvas, el mismo patrón que
                la #744 quitó de los botones blancos; el botón conserva
                su .press dentro). A pantalla completa baja el
                safe-area de iOS; incrustado, translateY(0). */}
            <div style={{ position: "absolute", top: 16, right: 16, zIndex: 100001, transform: mapFullScreen ? `translateY(env(safe-area-inset-top, 0px))` : "translateY(0)", transition: "transform 0.3s ease", willChange: "transform" }}>
              <button onClick={() => setMapFullScreen(!mapFullScreen)} className="press glass-touch" style={{ ...glassCircleBtn }}>
                <Icon name={mapFullScreen ? "minimize-2" : "maximize-2"} size={14} color={glassCircleIcon} />
              </button>
            </div>

            <Suspense fallback={null}><GMap events={mapEvents} businesses={displayedPins} selected={mapPin} onPin={b => {
              // R6 (3 dic 2026): tocar otro pin en plena navegación
              // reorientaba en silencio desde el origen viejo (la
              // línea arrancaba por detrás y parpadeaba). Ahora se
              // sale de navegación limpio y queda la tarjeta del pin
              // nuevo en vista previa, como al tocar el mismo pin
              // (que cierra y sale por el efecto de abajo).
              if (navActive && mapPin && mapPin.id !== b.id) stopNavigationRef.current();
              setMapPin(p => p?.id === b.id ? null : b);
            }} userLocation={userCoords} onRequestLocation={requestLocation} categories={cats} radiusKm={null} showRoute={mapFullScreen} routeMode={routeMode} routeAltIndex={routeAltIndex} onRouteInfo={handleRouteInfo} onRouteStatus={setRouteStatus} cityCenter={cityCenter} cityKey={activeCity} pinCenterOffset={pinCenterOffset} navActive={navActive} navPosition={navPosition} navHeading={navHeading} navOrigin={navOrigin} navRecalcSeq={navRecalcSeq} bottomBarVisible={mapFullScreen && ((!!mapPin && !!routeInfo) || navActive)} /></Suspense>

            {/* GPS Overlay — se puede cerrar; al ocultarse deja de tapar el mapa y los pines se pueden tocar.
                La animación scale-in-center va en la tarjeta interior: si fuera
                sobre este envoltorio, el keyframe (solo scale) pisaría el
                translate(-50%, -50%) que la centra. */}
            {!userCoords && !locationGranted && !gpsDismissed && (
              <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", zIndex: 15 }}>
              <div className="scale-in-center" style={{ background: T.white, padding: "16px 20px", borderRadius: 20, boxShadow: "0 12px 32px rgba(0,0,0,0.2)", display: "flex", flexDirection: "column", alignItems: "center", gap: 10, maxWidth: 260, textAlign: "center", border: `1px solid ${T.border}`, position: "relative" }}>
                <button type="button" aria-label={t("cerrar", "Cerrar")} onClick={dismissGpsCard} className="glass-touch" style={{ position: "absolute", top: 8, right: 8, width: 28, height: 28, borderRadius: "50%", border: 0, background: "transparent", color: T.sub, fontSize: 16, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>✕</button>
                <div style={{ fontWeight: 800, fontSize: 14, color: T.text }}>{t("que_hay_cerca", "¿Qué hay cerca?")}</div>
                <div style={{ fontSize: 12, color: T.sub, lineHeight: 1.3 }}>{t("activa_ubicacion_desc", "Activa tu ubicación para explorar lugares a tu alrededor.")}</div>
                <button className="press" onClick={() => { localStorage.removeItem("cg_manual_city"); requestLocation(); }} style={{ background: "#0ea5e9", color: "#fff", border: "none", padding: "8px 20px", borderRadius: 20, fontSize: 13, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="2" x2="12" y2="5"></line><line x1="12" y1="19" x2="12" y2="22"></line><line x1="2" y1="12" x2="5" y2="12"></line><line x1="19" y1="12" x2="22" y2="12"></line></svg>
                  {t("activar_gps", "Activar GPS")}
                </button>
              </div>
              </div>
            )}
            </div>

            {/* Backdrop for selected map pin — SOLO en el mapa incrustado
                (30 nov 2026, Jonathan: en esta sección la tarjeta
                vuelve a como estaba, flotante y redondeada): el mapa se
                oscurece al abrir un pin y tocar fuera cierra la
                tarjeta. A pantalla completa no hay velo: la tarjeta va
                pegada hasta arriba y el pin queda visible en el espacio
                libre de abajo. */}
          <AnimatePresence>
            {mapPin && !mapFullScreen && (
              <m.div
                key="backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3 }}
                style={{
                  position: "fixed",
                  top: 0, left: 0, right: 0, bottom: 0,
                  background: dark ? "rgba(0,0,0,0.5)" : "rgba(0,0,0,0.2)",
                  zIndex: 99990
                }}
                onClick={() => setMapPin(null)}
              />
            )}
          </AnimatePresence>

          {/* Map Pin Card — Evento (centrada en incrustado; arriba
              completa a pantalla completa).
              Entrada con scale-in-center (Animista, .scale-in-center en
              index.css): el elemento animado ES la tarjeta visual completa
              (fondo, bordes, sombra, borde) — antes la clase estaba en un
              envoltorio interior sin estilos y la tarjeta blanca aparecía
              de golpe. El exterior de framer-motion solo posiciona y
              anima la salida; el keyframe CSS no lo toca porque va en el
              hijo. La animación se re-dispara sola en cada apertura
              porque la tarjeta se remonta con
              key={"ev_" + mapPin.id} al cambiar de pin. */}
          <AnimatePresence>
          {mapPin && mapPin._isEvent && !navCompact && (
            <m.div
              key={"ev_" + mapPin.id}
              data-pin-card={mapPin.id}
              initial={false}
              exit={reduceMotion ? { opacity: 0 } : (mapFullScreen ? { opacity: 0, scale: 0.9, y: 10 } : { opacity: 0, scale: 0.9, x: "-50%", y: "-50%" })}
              transition={reduceMotion ? { duration: 0 } : { type: "spring", bounce: 0.25, duration: 0.4 }}
              style={{
                position: "absolute",
                // 30 nov 2026 (Jonathan: la tarjeta arriba completa no
                // le gustó en vivo): en incrustado la tarjeta es
                // flotante y redondeada, CENTRADA en la sección del
                // mapa; a pantalla completa va pegada hasta arriba
                // (top en el safe area, sin franja de mapa por encima)
                // a todo lo ancho, con el botón de reducir por encima.
                top: mapFullScreen ? safeAreaTop(0) : "50%",
                left: mapFullScreen ? 0 : "50%",
                right: mapFullScreen ? 0 : undefined,
                x: mapFullScreen ? 0 : "-50%",
                y: mapFullScreen ? 0 : "-50%",
                width: mapFullScreen ? undefined : 280,
                zIndex: 100000,
                cursor: "pointer"
              }}
              onClick={() => { setOpenedFromMap(true); setSelectedEvent(mapPin); setMapPin(null); }}
              // Accesible por teclado (MAPA-NM2, tanda 2): toda la
              // tarjeta abre el evento, así que es un botón para el
              // lector de pantalla y se abre con Enter o Espacio.
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setOpenedFromMap(true); setSelectedEvent(mapPin); setMapPin(null);
                }
              }}
            >
              <div className="scale-in-center" style={{ background: navT.white, borderRadius: 24, boxShadow: "0 16px 40px rgba(0,0,0,0.3)", border: `1px solid ${navT.border}`, display: "flex", flexDirection: "column", width: "100%", overflow: "hidden" }}>
              {/* Imagen que rellena la tarjeta (14 dic 2026,
                  Jonathan: «la imagen de la tarjeta del pin no
                  rellena la tarjeta y tarda en cargar»): caja fija
                  4:3 a todo el ancho y object-fit cover (rellena
                  sin deformar; recorta el sobrante). Sustituye al
                  póster libre con barras del 13 dic en ESTA tarjeta.
                  Al tamaño real de despliegue: la tarjeta mide 280
                  en incrustado y todo el ancho (~390) a pantalla
                  completa, así que se pide recorte de servidor
                  800×600 (2x) con srcset 400/800 y sizes: el
                  teléfono 1x baja 400×300 y el retina 800×600, en
                  vez del 800 proporcional de antes. Eager con
                  prioridad alta (es lo primero que se ve al tocar
                  el pin) y crossOrigin para que entre a la caché
                  SW de 30 días. El título, la cuenta atrás y las
                  píldoras siguen FUERA de la imagen, en el pie. */}
              <div style={{ width: "100%", background: "#111", position: "relative" }}>
                <button onClick={(e) => { e.stopPropagation(); setMapPin(null); }} aria-label={t("cerrar", "Cerrar")} className="press glass-touch" style={{ ...glassCircleBtn, position: "absolute", top: 12, left: 12, zIndex: 5 }}>
                  <Icon name="x" size={14} color={glassCircleIcon} />
                </button>
                <img
                  src={getThumbUrl(mapPin.img_url || mapPin.img, 800, 600)}
                  srcSet={getThumbSrcSet(mapPin.img_url || mapPin.img, [400, 800], 600)}
                  sizes="(max-width: 640px) 100vw, 400px"
                  crossOrigin={photoCrossOrigin(mapPin.img_url || mapPin.img)}
                  alt=""
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                  style={{ display: "block", width: "100%", aspectRatio: "4 / 3", maxHeight: "min(46vh, 380px)", objectFit: "cover", background: "#111" }}
                />
              </div>
              <div style={{ padding: "12px 14px 14px", display: "flex", flexDirection: "column", alignItems: "center", gap: 8, textAlign: "center" }}>
                {(() => {
                  let countdownStr = "";
                  if (mapPin.date) {
                    const evD = new Date(mapPin.date + "T00:00:00");
                    const tod = new Date();
                    tod.setHours(0,0,0,0);
                    const diff = Math.ceil((evD - tod) / (1000 * 60 * 60 * 24));
                    if (diff === 0) countdownStr = t("mapa_es_hoy", "Es hoy 🎉");
                    else if (diff === 1) countdownStr = t("mapa_manana", "Mañana");
                    else if (diff > 1) countdownStr = t("mapa_faltan_dias", `Faltan ${diff} días`, {diff});
                  }
                  return countdownStr ? (
                    <div style={{ background: navT.text, color: navT.bg, padding: "4px 10px", borderRadius: 10, fontSize: 9, fontWeight: 800, textTransform: "uppercase", lineHeight: 1.2, letterSpacing: 0.5 }}>
                      {countdownStr}
                    </div>
                  ) : null;
                })()}
                <div style={{ fontFamily: FONT_BIZ, fontWeight: 900, fontSize: 16, color: navT.text, lineHeight: 1.15 }}>{mapPin.title}</div>
                {/* Sin «Ver detalles» a pantalla completa (2 dic 2026,
                    Jonathan): ahí sobra — se llega desde la ficha y la
                    tarjeta entera ya abre el evento al tocarla. En
                    incrustado la fila sigue: es la entrada a la ficha. */}
                {!mapFullScreen && (
                <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                  <div style={{ display: "inline-block", background: navT.text, color: navT.bg, padding: "3px 12px", borderRadius: 8, fontSize: 10, fontWeight: 800, lineHeight: 1.2 }}>{t("ver_detalles", "Ver detalles")}</div>
                  {!hideRouteButton && (<button className="press glass-touch" onClick={(e) => { e.stopPropagation(); startRouteFromCard(); }} style={{ display: "inline-block", background: navT.text, color: navT.bg, padding: "3px 12px", borderRadius: 8, fontSize: 10, fontWeight: 800, lineHeight: 1.2, border: "none", cursor: "pointer", fontFamily: "inherit", position: "relative" }}>Iniciar ruta</button>)}
                </div>
                )}
                {/* Controles de ruta DEBAJO de la foto (E4, 30 nov 2026,
                    análisis de la sección): en flujo normal y la tarjeta
                    crece hacia abajo. Solo a pantalla completa
                    (routeControls devuelve null en incrustado). */}
                {mapFullScreen && (
                  <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 6, textAlign: "left" }}>
                    {routeControls(false)}
                    {transitItinerary}
                  </div>
                )}
              </div>

              {navManeuverSectionInset}
              {transitManeuverSectionInset}
              {navTransitStepsPanelInset}
              </div>
            </m.div>
          )}
          </AnimatePresence>

          {/* Map Pin Card — Negocio (centrada en incrustado; arriba
              completa a pantalla completa).
              Misma entrada scale-in-center que la de evento: el elemento
              animado es la tarjeta visual completa (fondo, bordes, sombra,
              borde); el exterior solo posiciona y anima la salida.
              Se re-dispara en cada apertura por el
              key={"biz_" + mapPin.id}. */}
          <AnimatePresence>
          {mapPin && !mapPin._isEvent && !mapPin._isUtility && !navCompact && (
            <m.div
              key={"biz_" + mapPin.id}
              data-pin-card={mapPin.id}
              initial={false}
              exit={reduceMotion ? { opacity: 0 } : (mapFullScreen ? { opacity: 0, scale: 0.9, y: 10 } : { opacity: 0, scale: 0.9, x: "-50%", y: "-50%" })}
              transition={reduceMotion ? { duration: 0 } : { type: "spring", bounce: 0.25, duration: 0.4 }}
              style={{
                position: "absolute",
                // Igual que la de evento: centrada y redondeada en
                // incrustado; pegada hasta arriba a todo lo ancho a
                // pantalla completa (30 nov 2026).
                top: mapFullScreen ? safeAreaTop(0) : "50%",
                left: mapFullScreen ? 0 : "50%",
                right: mapFullScreen ? 0 : undefined,
                x: mapFullScreen ? 0 : "-50%",
                y: mapFullScreen ? 0 : "-50%",
                width: mapFullScreen ? undefined : 320,
                zIndex: 100000
              }}
            >
              <div className="scale-in-center" style={{ background: navT.white, borderRadius: 24, boxShadow: "0 16px 40px rgba(0,0,0,0.3)", border: `1px solid ${navT.border}`, display: "flex", flexDirection: "column", width: "100%", overflow: "hidden" }}>
              {/* Imagen que rellena la tarjeta (14 dic 2026,
                  Jonathan: no rellenaba y tardaba): caja fija 16:10
                  a todo el ancho y object-fit cover sin deformar.
                  La tarjeta mide 320 en incrustado y todo el ancho
                  (~390) a pantalla completa: recorte de servidor
                  800×500 (2x) con srcset 400/800 y sizes, eager con
                  prioridad alta (antes lazy: el navegador la
                  dejaba para después y se sentía lenta) y
                  crossOrigin para la caché SW de 30 días. El
                  título y las píldoras siguen debajo. */}
              <div style={{ width: "100%", background: navT.bg, position: "relative" }}>
                <button onClick={() => setMapPin(null)} aria-label={t("cerrar", "Cerrar")} className="press glass-touch" style={{ ...glassCircleBtn, position: "absolute", top: 12, left: 12, zIndex: 5 }}>
                  <Icon name="x" size={14} color={glassCircleIcon} />
                </button>
                {(mapPin.photos?.[0]?.url || mapPin.logo_url || mapPin.banner_url)
                  ? <img
                      src={getThumbUrl(mapPin.photos?.[0]?.url || mapPin.logo_url || mapPin.banner_url, 800, 500)}
                      srcSet={getThumbSrcSet(mapPin.photos?.[0]?.url || mapPin.logo_url || mapPin.banner_url, [400, 800], 500)}
                      sizes="(max-width: 640px) 100vw, 400px"
                      crossOrigin={photoCrossOrigin(mapPin.photos?.[0]?.url || mapPin.logo_url || mapPin.banner_url)}
                      alt=""
                      loading="eager"
                      fetchPriority="high"
                      decoding="async"
                      style={{ display: "block", width: "100%", aspectRatio: "16 / 10", maxHeight: "min(34vh, 240px)", objectFit: "cover", background: navT.bg }}
                    />
                  : <div style={{ width: "100%", height: 110, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 48 }}>
                      {(() => {
                        // La categoría «Puntos de interés» (lugares) muestra
                        // 🏛️ como las demás: el override va antes de iconFile
                        // porque el archivo (lugar.svg) taparía el emoji.
                        let emojiVal = bizEmoji(mapPin, cats.find(c => c.id === mapPin.category)?.icon);
                        let cleanEmoji = typeof emojiVal === 'string' ? emojiVal.trim() : emojiVal;
                        let isImg = typeof cleanEmoji === 'string' && (cleanEmoji.toLowerCase().endsWith('.svg') || cleanEmoji.toLowerCase().endsWith('.png'));
                        return isImg ? <img src={`/${cleanEmoji}`} alt="" style={{ width: 64, height: 64, objectFit: "contain" }} /> : cleanEmoji;
                      })()}
                    </div>
                }
              </div>

              {/* Contenido compacto */}
              <div style={{ padding: "10px 14px 12px", display: "flex", flexDirection: "column", gap: 5, textAlign: "left" }}>
                <div style={{ fontFamily: FONT_BIZ, fontWeight: 900, fontSize: 18, color: navT.text, lineHeight: 1.1, marginBottom: 2, textAlign: "left" }}>{mapPin.name}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap", minWidth: 0 }}>
                  {!getScheduleStatus(mapPin, isOpen(mapPin)).hidden && <span style={{ fontSize: 11, color: getScheduleStatus(mapPin, isOpen(mapPin)).color, fontWeight: 700, whiteSpace: "nowrap" }}>{t(getScheduleStatus(mapPin, isOpen(mapPin)).text)}</span>}
                  {(() => {
                    // Mismo rating que tarjeta y ficha (auditoría 15
                    // dic 2026, P1-5): displayRating (Google en caché
                    // solo en planes de pago, si no el propio) +
                    // shouldShowRating, que oculta el «5.0 (1)»
                    // engañoso que el mapa sí pintaba en crudo.
                    const disp = displayRating(mapPin, googleRatings);
                    if (!shouldShowRating(disp)) return null;
                    return (<>
                      <span style={{ fontSize: 11, color: navT.sub, opacity: 0.4 }}>•</span>
                      <span style={{ fontSize: 11, color: navT.sub, fontWeight: 600, whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 3 }}>
                        ⭐ {disp.rating.toFixed(1)} ({formatReviewCount(disp.count)})
                        {disp.source === "google" && (
                          <img src="/googlelogo.svg" alt="Google" style={{ width: 11, height: 11, objectFit: "contain" }} />
                        )}
                      </span>
                    </>);
                  })()}
                </div>

                {mapPin.address && (
                  <div style={{ fontSize: 11, color: navT.sub, display: "flex", gap: 5, alignItems: "center", opacity: 0.8 }}>
                    <Icon name="pin" size={11} color={navT.sub} />
                    <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{mapPin.address}</span>
                  </div>
                )}

                {mapPin.tagline && (
                  <div style={{ fontSize: 11, color: navT.text, fontWeight: 500, lineHeight: 1.3, display: 'flex', gap: 6, alignItems: 'flex-start', background: navActive ? '#F4F4F5' : (dark ? 'rgba(255,255,255,0.04)' : '#F4F4F5'), padding: '8px 10px', borderRadius: 10, border: `1px solid ${navT.border}` }}>
                    <span style={{ fontSize: 13 }}>✨</span>
                    <span style={{ fontStyle: "italic", opacity: 0.9 }}>"{mapPin.tagline}"</span>
                  </div>
                )}

                {/* ── SMART CONTEXT CAPSULE ── */}
                {(() => {
                  if (!userCoords || !mapPin.lat) return null;
                  if (!isOpen(mapPin)) return null;

                  const d = getKm(userCoords.lat, userCoords.lng, parseFloat(mapPin.lat), parseFloat(mapPin.lng));
                  
                  const hour = new Date().getHours();
                  let msg;
                  
                  if (d < 0.4) {
                     msg = t("mapa_a_pasos", "¡Estás a unos pasos! (Caminando) 🚶");
                  } else {
                     const cat = (mapPin.category || "").toLowerCase();
                     const driveMins = Math.max(2, Math.round(d * 3.5));
                     if (hour < 11 && (cat.includes("cafe") || cat.includes("desayuno"))) {
                         msg = t("mapa_para_desayunar", `Perfecto para desayunar • A ${driveMins} min ☕`, {driveMins});
                     } else if (hour >= 13 && hour <= 17 && (cat.includes("restaurante") || cat.includes("comida") || cat.includes("mariscos") || cat.includes("taco"))) {
                         msg = t("mapa_para_comer", `Excelente para comer ahora • A ${driveMins} min 🍽️`, {driveMins});
                     } else if (hour >= 20 && (cat.includes("bar") || cat.includes("cerveza") || cat.includes("antro") || cat.includes("cena"))) {
                         msg = t("mapa_nocturno", `Gran ambiente nocturno • A ${driveMins} min 🍻`, {driveMins});
                     } else {
                         // Con ruta calculada la línea recta sobra
                         // (2 dic 2026, Jonathan): la distancia por
                         // ruta ya está en la barra inferior. Sin
                         // ruta (calculando o falló) es la única
                         // distancia que hay y se queda.
                         if (routeInfo) return null;
                         msg = t("mapa_a_distancia", `Estás a ${d < 1 ? Math.round(d*1000) + 'm' : d.toFixed(1) + 'km'} (${driveMins} min en auto) 🚗`, {distance: d < 1 ? Math.round(d * 1000) + 'm' : d.toFixed(1) + 'km', driveMins});
                     }
                  }
                  
                  return (
                    <div style={{ fontSize: 11, color: navT.sub, display: "flex", gap: 5, alignItems: "center", opacity: 0.8, marginTop: -2 }}>
                       <span>{msg}</span>
                    </div>
                  );
                })()}

                {/* Sin «Cómo llegar» (30 nov 2026, Jonathan: no quiere
                    que salgan de la app): solo Ver detalles e Iniciar ruta.
                    Los dos botones del mismo color en cada modo (2 dic 2026,
                    Jonathan: mismo peso visual — blancos en oscuro, negros
                    en claro): «Iniciar ruta» usa el mismo fondo invertido
                    que «Ver detalles» (navT.text sobre navT.bg).
                    Restaurado en la PR del azul Facebook: la fusión de la
                    #551 lo había revertido a la versión anterior.
                    A pantalla completa la fila no se pinta (2 dic 2026,
                    Jonathan): «Ver detalles» sobra — se llega desde la
                    ficha — e «Iniciar ruta» ya vive en la barra inferior.
                    En incrustado la fila sigue intacta. */}
                {!mapFullScreen && (
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="press glass-touch" onClick={() => { setOpenedFromMap(true); handleCardTap(mapPin); setMapPin(null); }} style={{ flex: 1, background: navT.text, border: "none", borderRadius: 10, padding: "8px 0", fontSize: 12, fontWeight: 800, color: navT.bg, cursor: "pointer", fontFamily: "inherit", position: "relative" }}>{t("ver_detalles", "Ver detalles")}</button>
                  {!hideRouteButton && (<button className="press glass-touch" onClick={startRouteFromCard} style={{ flex: 1, background: navT.text, border: "none", borderRadius: 10, padding: "8px 0", fontSize: 12, fontWeight: 800, color: navT.bg, cursor: "pointer", fontFamily: "inherit", position: "relative", display: "flex", alignItems: "center", justifyContent: "center", gap: 5 }}><Icon name="nav" size={13} color={navT.bg} /> Iniciar ruta</button>)}
                </div>
                )}
                {routeControls()}
                {transitItinerary}
              </div>
              {navManeuverSectionInset}
              {transitManeuverSectionInset}
              {navTransitStepsPanelInset}
              </div>
            </m.div>
          )}
          </AnimatePresence>

          {/* Map Pin Card — Servicio (M4): gasolinera o cajero de Google
              Places. Sin ficha en citymap: solo nombre, tipo, distancia
              y el botón de iniciar ruta (en vivo). Sin «Cómo llegar» (30 nov
              2026, Jonathan: no quiere que salgan de la app). */}
          <AnimatePresence>
          {mapPin && mapPin._isUtility && !navCompact && (
            <m.div
              key={"util_" + mapPin.id}
              data-pin-card={mapPin.id}
              initial={false}
              exit={reduceMotion ? { opacity: 0 } : (mapFullScreen ? { opacity: 0, scale: 0.9, y: 10 } : { opacity: 0, scale: 0.9, x: "-50%", y: "-50%" })}
              transition={reduceMotion ? { duration: 0 } : { type: "spring", bounce: 0.25, duration: 0.4 }}
              style={{
                position: "absolute",
                // Igual que las demás: centrada y redondeada en
                // incrustado; pegada hasta arriba a todo lo ancho a
                // pantalla completa (30 nov 2026).
                top: mapFullScreen ? safeAreaTop(0) : "50%",
                left: mapFullScreen ? 0 : "50%",
                right: mapFullScreen ? 0 : undefined,
                x: mapFullScreen ? 0 : "-50%",
                y: mapFullScreen ? 0 : "-50%",
                width: mapFullScreen ? undefined : 320,
                zIndex: 100000
              }}
            >
              <div className="scale-in-center" style={{ background: navT.white, borderRadius: 24, boxShadow: "0 16px 40px rgba(0,0,0,0.3)", border: `1px solid ${navT.border}`, display: "flex", flexDirection: "column", width: "100%", overflow: "hidden", padding: "12px 14px 6px", gap: 6, textAlign: "left" }}>
                {/* La X va a la izquierda, como en las de negocio y
                    evento (30 nov 2026, revisión de la sección): a la
                    derecha se solapaba con el botón de reducir el mapa
                    a pantalla completa — dos círculos de vidrio de 28
                    en la misma esquina, y en la captura se veía el
                    doble botón arriba a la derecha. */}
                <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                  <button onClick={() => setMapPin(null)} aria-label={t("cerrar", "Cerrar")} className="press glass-touch" style={{ ...glassCircleBtn }}>
                    <Icon name="x" size={14} color={glassCircleIcon} />
                  </button>
                  <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flex: 1 }}>
                    <span style={{ fontSize: 22, lineHeight: 1 }}>{mapPin._utilityType === "gas_station" ? "⛽" : "🏧"}</span>
                    <div style={{ fontFamily: FONT_BIZ, fontWeight: 900, fontSize: 17, color: navT.text, lineHeight: 1.15 }}>{mapPin.name}</div>
                    <div style={{ fontSize: 12, color: navT.sub, fontWeight: 600 }}>{mapPin._utilityType === "gas_station" ? "Gasolinera" : "Cajero automático"}</div>
                  </div>
                </div>
                {userCoords && mapPin.lat && (
                  <div style={{ fontSize: 12, color: navT.sub, display: "flex", gap: 5, alignItems: "center", fontWeight: 600 }}>
                    <Icon name="pin" size={11} color={navT.sub} />
                    <span>A {(() => { const d = getKm(userCoords.lat, userCoords.lng, parseFloat(mapPin.lat), parseFloat(mapPin.lng)); return d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`; })()} de ti</span>
                  </div>
                )}
                {!hideRouteButton && (
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="press glass-touch" onClick={startRouteFromCard} style={{ flex: 1, background: navT.text, border: "none", borderRadius: 10, padding: "8px 0", fontSize: 12, fontWeight: 800, color: navT.bg, cursor: "pointer", fontFamily: "inherit", position: "relative", display: "flex", alignItems: "center", justifyContent: "center", gap: 5 }}><Icon name="nav" size={13} color={navT.bg} /> Iniciar ruta</button>
                </div>
                )}
                {routeControls()}
                {transitItinerary}
                {navManeuverSection}
                {transitManeuverSection}
                {navTransitStepsPanel}
              </div>
            </m.div>
          )}
          </AnimatePresence>

          {/* Tarjeta compacta de navegación (30 nov 2026, como la
              referencia): en modo navegación la tarjeta va compacta por
              defecto — título, tipo y píldoras, sin foto ni botones;
              la distancia y el tiempo van en la barra inferior (el
              resumen de la tarjeta se quitó el 2 dic 2026, Jonathan).
              La chevron la despliega entera. La fila
              de distancia directa se quitó el 1 dic 2026 (Jonathan,
              opción A): en navegación no sirve, lo que importa es la
              ruta. Vale para los tres tipos de pin. */}
          <AnimatePresence>
          {navCompact && mapPin && (
            <m.div
              key={"nav_" + mapPin.id}
              data-pin-card={mapPin.id}
              initial={false}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 10 }}
              transition={reduceMotion ? { duration: 0 } : { type: "spring", bounce: 0.25, duration: 0.4 }}
              style={{
                position: "absolute",
                top: mapFullScreen ? safeAreaTop(0) : "50%",
                left: mapFullScreen ? 0 : "50%",
                right: mapFullScreen ? 0 : undefined,
                x: mapFullScreen ? 0 : "-50%",
                y: mapFullScreen ? 0 : "-50%",
                width: mapFullScreen ? undefined : 320,
                zIndex: 100000
              }}
            >
              <div className="scale-in-center" style={{ background: navT.white, borderRadius: 24, boxShadow: "0 16px 40px rgba(0,0,0,0.3)", border: `1px solid ${navT.border}`, display: "flex", flexDirection: "column", width: "100%", overflow: "hidden", padding: "12px 14px 6px", gap: 6, textAlign: "left" }}>
                {/* La cabecera NO se toca (30 nov 2026, revisión de
                    la sección): la cabecera tocable duplicaba la
                    chevron ⌄ de abajo — dos controles con la misma
                    acción y la misma etiqueta. Solo queda la chevron
                    centrada de abajo, que ya es de ancho completo. */}
                <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                  {/* X para cerrar el pin navegando (MAPA-M1, tanda 2):
                      antes cerrar exigía Finalizar y luego la X de la
                      tarjeta completa; al cerrar el pin la navegación
                      se para sola (efecto sin pin). Va A LA IZQUIERDA,
                      primera: a la derecha el botón de reducir el mapa
                      (mismo rincón, zIndex mayor) la tapaba y no se
                      podía tocar en navegación — igual que ya les pasó
                      a las tarjetas completas, cuya X va a la izquierda. */}
                  <button onClick={(e) => { e.stopPropagation(); setMapPin(null); }} aria-label={t("cerrar", "Cerrar")} className="press glass-touch" style={{ ...glassCircleBtn, flexShrink: 0 }}>
                    <Icon name="x" size={14} color={glassCircleIcon} />
                  </button>
                  {/* Logotipo junto al nombre (30 nov 2026, Jonathan):
                      44 px con esquinas redondeadas. Negocio: logo o
                      primera foto; evento: póster; servicio: emoji.
                      Si no hay imagen, cajita con el emoji — también
                      para eventos sin póster (MAPA-M2, tanda 2): antes
                      el evento no mostraba nada y el nombre se
                      desplazaba a la izquierda. */}
                  {(() => {
                    const logoSrc = mapPin._isEvent
                      ? (mapPin.img_url || mapPin.img || null)
                      : mapPin._isUtility
                        ? null
                        : (mapPin.logo_url || mapPin.photos?.[0]?.url || mapPin.banner_url || null);
                    if (logoSrc && !navLogoFailed) {
                      return <img src={getThumbUrl(logoSrc, 200, 200)} alt="" onError={() => setNavLogoFailed(true)} style={{ width: 44, height: 44, borderRadius: 12, objectFit: "cover", flexShrink: 0, background: navT.bg }} />;
                    }
                    let emojiVal = mapPin._isEvent
                      ? "🎉"
                      : mapPin._isUtility
                        ? (mapPin._utilityType === "gas_station" ? "⛽" : "🏧")
                        : bizEmoji(mapPin, cats.find(c => c.id === mapPin.category)?.icon);
                    let cleanEmoji = typeof emojiVal === 'string' ? emojiVal.trim() : emojiVal;
                    let isImg = typeof cleanEmoji === 'string' && (cleanEmoji.toLowerCase().endsWith('.svg') || cleanEmoji.toLowerCase().endsWith('.png'));
                    return (
                      <div style={{ width: 44, height: 44, borderRadius: 12, background: "#E4E4E7", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, flexShrink: 0 }}>
                        {isImg ? <img src={`/${cleanEmoji}`} alt="" style={{ width: 28, height: 28, objectFit: "contain" }} /> : cleanEmoji}
                      </div>
                    );
                  })()}
                  <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flex: 1 }}>
                    <div style={{ fontFamily: FONT_BIZ, fontWeight: 900, fontSize: 17, color: navT.text, lineHeight: 1.15 }}>{mapPin.name || mapPin.title}</div>
                    <div style={{ fontSize: 12, color: navT.sub, fontWeight: 600 }}>
                      {mapPin._isUtility
                        ? (mapPin._utilityType === "gas_station" ? "Gasolinera" : "Cajero automático")
                        : mapPin._isEvent
                          ? "Evento"
                          : (cats.find(c => c.id === mapPin.category)?.label || mapPin.category || "")}
                    </div>
                  </div>
                </div>
                {/* En navegación la tarjeta es compacta y ya no se
                    despliega (5 dic 2026, Jonathan): la chevron ⌄ de
                    arriba no le ve función. Solo quedan las píldoras
                    y, si hay, la bocina. */}
                {routeControls(false)}
                {navManeuverSection}
                {transitManeuverSection}
                {navTransitStepsPanel}
              </div>
            </m.div>
          )}
          </AnimatePresence>

          {/* Barra inferior — Estado 1, vista previa de ruta (30 nov
              2026, como la referencia): distancia por ruta y tiempo
              del modo elegido + botón oscuro «Iniciar ruta». En
              Transporte (5 dic 2026, propuesta 1): el resumen es
              tiempo + llegada, pasaje y transbordos, Y botón
              «Iniciar ruta» — entra al modo guiado por tramos. */}
          {mapFullScreen && mapPin && routeInfo && !navActive && (
            <div style={{ position: "absolute", left: 12, right: 12, bottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)", zIndex: 100000, background: NAVT.white, borderRadius: 16, boxShadow: "0 8px 24px rgba(0,0,0,0.2)", padding: "10px 12px", display: "flex", alignItems: "center", gap: 10 }}>
              {routeMode === "TRANSIT" && routeInfo.transit ? (
                <>
                  <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 20, fontWeight: 900, color: NAVT.text, lineHeight: 1.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{formatRouteDuration(routeInfo.durationSeconds)}</div>
                      <div style={{ fontSize: 11, color: NAVT.sub, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Llegas {routeInfo.transit.arrivalTimeText || formatArrivalTime(routeInfo.durationSeconds)}</div>
                    </div>
                    {routeInfo.transit.fareText ? (
                      <>
                        <div style={{ width: 1, alignSelf: "stretch", background: NAVT.border }} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 20, fontWeight: 900, color: NAVT.text, lineHeight: 1.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{routeInfo.transit.fareText}</div>
                          <div style={{ fontSize: 11, color: NAVT.sub, fontWeight: 600 }}>Pasaje</div>
                        </div>
                      </>
                    ) : null}
                    <div style={{ width: 1, alignSelf: "stretch", background: NAVT.border }} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 20, fontWeight: 900, color: NAVT.text, lineHeight: 1.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{formatTransfers(routeInfo.transit.transfers)}</div>
                      <div style={{ fontSize: 11, color: NAVT.sub, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{routeInfo.transit.transfers > 0 ? (routeInfo.transit.transferStations[0] ? `en ${routeInfo.transit.transferStations[0]}` : "con cambio de línea") : "Directo"}</div>
                    </div>
                  </div>
                  {/* «Iniciar ruta» en transporte (5 dic 2026, propuesta 1):
                      entra al modo guiado por tramos, igual que en Auto.
                      El resumen ya no es solo informativo. */}
                  <button className="press glass-touch" onClick={() => startNavigation()} style={{ background: "#1877F2", color: "#FFFFFF", border: "none", borderRadius: 12, padding: "10px 12px", fontSize: 12, fontWeight: 800, cursor: "pointer", fontFamily: "inherit", position: "relative", display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                    <Icon name="nav" size={15} color="#FFFFFF" /> Iniciar ruta
                  </button>
                </>
              ) : (
                <>
                  <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 20, fontWeight: 900, color: NAVT.text, lineHeight: 1.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{formatRouteDistance(routeInfo.distanceMeters)}</div>
                      <div style={{ fontSize: 11, color: NAVT.sub, fontWeight: 600 }}>Por la ruta</div>
                    </div>
                    <div style={{ width: 1, alignSelf: "stretch", background: NAVT.border }} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 20, fontWeight: 900, color: NAVT.text, lineHeight: 1.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{formatRouteDuration(routeInfo.durationSeconds)}</div>
                      <div style={{ fontSize: 11, color: NAVT.sub, fontWeight: 600 }}>{({ DRIVING: "En auto", TRANSIT: "En transporte", WALKING: "Caminando", BICYCLING: "En bici" })[routeMode] || "En auto"}</div>
                    </div>
                  </div>
                  <button className="press glass-touch" onClick={() => startNavigation()} style={{ background: "#1877F2", color: "#FFFFFF", border: "none", borderRadius: 12, padding: "10px 14px", fontSize: 13, fontWeight: 800, cursor: "pointer", fontFamily: "inherit", position: "relative", display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                    <Icon name="nav" size={16} color="#FFFFFF" /> Iniciar ruta
                  </button>
                </>
              )}
            </div>
          )}

          {/* Barra inferior — Estado 2, navegación activa (30 nov 2026,
              como la referencia): tiempo y distancia restantes + botón
              oscuro «Finalizar». Al llegar al destino se sale sola. Sin
              primer fix de GPS todavía, muestra los totales de la ruta
              para que «Finalizar» siempre esté disponible. */}
          {mapFullScreen && navActive && (
            <div style={{ position: "absolute", left: 12, right: 12, bottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)", zIndex: 100000, background: NAVT.white, borderRadius: 16, boxShadow: "0 8px 24px rgba(0,0,0,0.2)", padding: "10px 12px", display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 20, fontWeight: 900, color: NAVT.text, lineHeight: 1.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{formatRouteDuration(navProgress?.remainingSeconds ?? routeInfo?.durationSeconds)}</div>
                  <div style={{ fontSize: 11, color: NAVT.sub, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{formatRouteDistance(navProgress?.remainingMeters ?? routeInfo?.distanceMeters)} • {getRouteMode(routeMode).label}</div>
                </div>
                {/* Hora de llegada (30 nov 2026): ahora + tiempo
                    restante, en 12 h. Solo si hay tiempo restante. */}
                {navArrivalTime ? (
                  <>
                    <div style={{ width: 1, alignSelf: "stretch", background: NAVT.border }} />
                    {/* MAPA-R9: la llegada era flexShrink: 0 sin
                        ellipsis y en 320 px comprimía el tiempo
                        restante a ~44 px («1 h 20 min» se recortaba a
                        «1 h…»). Ahora puede encogerse con ellipsis
                        como el resto de la barra. */}
                    <div style={{ flexShrink: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 18, fontWeight: 900, color: NAVT.text, lineHeight: 1.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{navArrivalTime}</div>
                      <div style={{ fontSize: 11, color: NAVT.sub, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t("mapa_llegada", "Llegas")}</div>
                    </div>
                  </>
                ) : null}
              </div>
              <button className="press glass-touch" onClick={stopNavigation} style={{ background: "#1877F2", color: "#FFFFFF", border: "none", borderRadius: 12, padding: "10px 14px", fontSize: 13, fontWeight: 800, cursor: "pointer", fontFamily: "inherit", position: "relative", display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                <Icon name="nav" size={16} color="#FFFFFF" /> Finalizar
              </button>
            </div>
          )}
          </div>

          <div style={{ padding: "0 20px 0" }}>
            {/* ── CERCA DE TI en Mapa ── */}
            {(() => {
              return (
                <div style={{ marginBottom: 20 }}>
                  {/* Title row */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                    <span style={{ fontFamily: "var(--heading)", fontSize: 20, color: T.text, fontWeight: 800 }}>{activeCat === "explorar" || activeCat === "todas" ? t("mapa_lo_mas_cerca", "Lo más cerca de ti") : `${t(cats.find(c => c.id === activeCat)?.label || "mapa_lugares", cats.find(c => c.id === activeCat)?.label || "Lugares")} ${t("cerca_de_ti_suffix", "cerca de ti")}`}</span>
                    {userCoords && filteredNearby.length > 0 && <span style={{ fontSize: 13, color: T.sub, fontWeight: 600 }}>{filteredNearby.length} {t("lugares", "lugares")}</span>}
                  </div>

                  {/* Filter pills */}


                  {!userCoords && (
                    <div onClick={requestLocation} style={{ padding: "14px 16px", background: T.white, borderRadius: 14, cursor: "pointer", display: "flex", alignItems: "center", gap: 12, boxShadow: T.shadow }}>
                      <div style={{ width: 36, height: 36, borderRadius: 10, background: T.greenL, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                        <Icon name="pin" size={16} color={T.green} />
                      </div>
                      <span style={{ fontSize: 13, color: T.green, fontWeight: 600 }}>{t("toca_ver_negocios_cerca", "Toca para ver negocios cerca de ti")}</span>
                    </div>
                  )}

                  {userCoords && <>
                    {filteredNearby.length === 0 ? (
                      <div style={{ padding: "24px 16px", background: dark ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.03)", borderRadius: 16, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 12 }}>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: 14, color: T.text, marginBottom: 4 }}>{t("primero_descubrir_zona", "¡Sé el primero en descubrir esta zona! 🗺️")}</div>
                          <div style={{ fontSize: 13, color: T.sub }}>{t("primero_descubrir_desc", "Amplía tu radio de búsqueda o sugiere una joya oculta")}</div>
                        </div>
                        <button className="press" onClick={() => { if (!user) { setShowAuth(true); toast$(t("inicia_sesion_sugerir", "Inicia sesión para sugerir un lugar")); } else { setShowAddBiz(true); } }} style={{ background: "#0ea5e9", color: "#fff", border: "none", borderRadius: 20, padding: "8px 16px", fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                          <Icon name="plus" size={16} color="#fff" /> {t("sugerir_lugar", "Sugerir lugar")}
                        </button>
                      </div>
                    ) : (
                      <div 
                        ref={scrollRef}
                        onScroll={handleScroll}
                        className="scroll-fade-x"
                        style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 6, scrollbarWidth: "none", alignItems: "flex-start" }}
                      >
                        {renderedNearby.map(b => {
                          // Foto de la tarjeta: primera foto, y si no tiene, el logo o el banner
                          // (hay negocios como Taquería el Rojo que solo tienen logo).
                          const cardImg = b.photos?.[0]?.url || b.logo_url || b.banner_url;
                          return (
                          <div key={b.id} className="press" onClick={() => setMapPin(b)}
                            style={{ minWidth: 108, maxWidth: 108, height: "max-content", flexShrink: 0, background: T.white, borderRadius: 12, overflow: "hidden", border: `2px solid ${mapPin?.id === b.id ? T.green : "transparent"}`, boxShadow: T.shadow, transition: "border-color .2s ease", cursor: "pointer" }}>
                            {/* Photo */}
                            <div style={{ height: 68, overflow: "hidden", position: "relative", background: T.border }}>
                              {cardImg
                                ? <img src={getThumbUrl(cardImg, 200, 200)} alt={b.name} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                                : <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24 }}>{bizEmoji(b, cats.find(c => c.id === b.category)?.icon) || "📍"}</div>
                              }
                            </div>
                            {/* Info */}
                            <div style={{ padding: "3px 6px 4px" }}>
                              <div style={{ fontFamily: FONT_BIZ, fontWeight: 800, fontSize: 11, color: T.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.1 }}>{b.name}</div>
                              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 2 }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
                                  {!getScheduleStatus(b, isOpen(b)).hidden && (
                                    <>
                                      <div style={{ width: 4, height: 4, borderRadius: "50%", background: getScheduleStatus(b, isOpen(b)).color, flexShrink: 0 }} />
                                      <span style={{ fontSize: 8, color: getScheduleStatus(b, isOpen(b)).color, fontWeight: 800, textTransform: "uppercase", letterSpacing: 0.2 }}>{t(getScheduleStatus(b, isOpen(b)).text)}</span>
                                    </>
                                  )}
                                </div>
                                <div style={{ display: "flex", alignItems: "center", gap: 1, color: T.sub, fontSize: 9, fontWeight: 600 }}>
                                  <Icon name="pin" size={8} color={T.sub} />
                                  {b._km < 1 ? `${Math.round(b._km * 1000)}m` : `${b._km.toFixed(1)}km`}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                        })}
                      </div>
                    )}
                  </>}
                </div>
              );
            })()}
          </div>
        </div>
  );
}

