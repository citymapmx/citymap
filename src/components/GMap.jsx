import {useUIStore} from '../store/useUIStore.js';
import React, { useState, useEffect, useRef } from "react";
import MapCompass from "./map/MapCompass.jsx";
import { MarkerClusterer } from "@googlemaps/markerclusterer";
import { bizEmoji, getThumbUrl, getLocalIsoDate, isGpsNearActiveCity } from "../lib/utils.js";
import { selectionZoom, shouldRecenterOnPinsArrival, routeFitPadding } from "../lib/mapCentering.js";
import { flyDurationMs, flyDistancePx, interpolateFlyCamera, sameFlyTarget } from "../lib/mapFly.js";
import { parseStoredCoords, runInstantLocate } from "../lib/locateInstant.js";
import { isEventPinVisible, eventCalendarDay, eventCityTimeZone } from "../lib/eventListing.js";
import { mapContainerHasSize, shouldRefreshMapTiles, tilesWatchdogShouldRetry, TILES_WATCHDOG_MS } from "../lib/mapTilesRecovery.js";
import { createOverlayMarker } from "../lib/googleOverlayMarker.js";
import { haversineMeters } from "../lib/placeIdMatch.js";
import { isKnownGasBrand, isPemexGasBrand } from "../lib/gasBrands.js";
import { isBankAtm } from "../lib/atmBanks.js";
import { useDataStore } from "../store/useDataStore.js";
import { getCountryCode } from "../lib/domain.js";
import { parseRouteSteps, parseTransitLeg, routePolylineOptions, walkingDotsIcons, nextWalkingDotsOffset, shouldAnimateWalkingDots, walkingRoutePath } from "../lib/route.js";
import { smoothMapHeading, pinOffsetForHeading, navArrowOffsetPx, NAV_MAP_HEADING_DEAD_ZONE_DEG, camMoved } from "../lib/navigation.js";
import { navHiddenPins, isDestinationUtilityPin } from "../lib/navPins.js";
import { smoothNavStep } from "../lib/navSmoothing.js";
import { headingDelta } from "../lib/compass.js";
import { GMAPS_KEY } from "../lib/supabase.js";
import { buildMapStyles } from "../lib/mapStyles.js";

// Solo el mapa vectorial (WebGL, con mapId) acepta giro por código
// (30 nov 2026, mapa que gira en navegación): en raster `setHeading`
// no hace nada. El Map ID está puesto en Vercel desde el 30 nov 2026
// (`VITE_GMAPS_MAP_ID`, verificado en vivo por chunk servido) y se
// pasa en los dos modos, así que el mapa es vectorial también en
// oscuro y gira igual que en claro; la variante oscura del estilo
// vive en la nube para ese mismo Map ID (el `colorScheme` de abajo
// elige cuál se usa). Sin mapId (variable ausente) el mapa es raster
// y la navegación queda con el norte arriba.
function isVectorMap(mapInstance) {
  try {
    const maps = window.google?.maps;
    return !!mapInstance && typeof mapInstance.getRenderingType === "function"
      && maps?.RenderingType?.VECTOR != null
      && mapInstance.getRenderingType() === maps.RenderingType.VECTOR;
  } catch {
    return false;
  }
}

// Servicios cercanos (30 nov 2026, decisión de Jonathan: opción 1
// sin píldoras): gasolineras y cajeros siempre prendidos, solo las
// 5 más cercanas de cada tipo. No hay interruptor: las píldoras de
// Gas y Cajero se quitaron por completo para reducir espacio.
// Solo esos dos tipos (decisión de Jonathan, 29 nov 2026: sin
// farmacia).
const UTILITY_TYPES = ["gas_station", "atm"];
// Distancia GPS–centro de la ciudad activa a partir de la cual los
// servicios ya no son de esa ciudad (MAPA-M7, tanda 2): 100 km cubre
// cualquier área metropolitana; más lejos es otra ciudad.
const SERVICES_FAR_FROM_CITY_METERS = 100000;

// useGMaps vive en un solo lugar (S6, 2 dic 2026): la implementación
// es src/components/map/useGMaps.js. Se importa para uso local y se
// re-exporta para no romper los imports de AdminPanel/AdminBizTab.
// Antes había dos copias idénticas; el test google_maps_preload.test.js
// fija la invariante. (OJO: un `export { X } from ...` solo NO crea el
// binding local: sin el import, GMap rompía en runtime con
// «useGMaps is not defined».)
import useGMaps from "./map/useGMaps.js";
// eslint-disable-next-line react-refresh/only-export-components
export { useGMaps };

// Vuelo suave al pin (14 dic 2026, Jonathan: parpadeo al acercarse
// a un pin y en los botones blancos). Antes: panTo() y a los 200 ms
// setZoom() de 2 en 2 cada 80 ms. Cada setZoom era un salto de
// escala instantáneo (13→15 = ×4 en un frame), interrumpía el paneo
// de Google y disparaba 'idle' por paso: el clusterer re-agrupaba y
// quitaba/reponía pines DOM varias veces por vuelo, saturando el
// hilo principal y el compositor (parpadeaban mapa, pines y botones
// sobre el canvas WebGL). Ahora es UNA animación rAF que interpola
// centro + zoom fraccionario (lib/mapFly.js): movimiento continuo,
// un solo 'idle' al final y una sola pasada del clusterer, con el
// easing de salida de los pines intacto. Un vuelo nuevo cancela el
// anterior y retoma desde la cámara actual (sin salto); el mismo
// vuelo ya en curso no se relanza (el efecto de pines se re-corre al
// llegar datos o re-medir la tarjeta). Arrastrar el mapa lo cancela.
let flyRafId = null;
let activeFlyTarget = null;
function clearFlyAnimation() {
  if (flyRafId !== null && typeof cancelAnimationFrame !== "undefined") cancelAnimationFrame(flyRafId);
  flyRafId = null;
  activeFlyTarget = null;
}
export function cancelFlyToLocation() {
  clearFlyAnimation();
}

function flyToLocation(mapInstance, lat, lng, targetZoom = 15, yOffsetPx = 0) {
  if (!mapInstance) return;
  const target = { lat, lng, targetZoom, yOffsetPx };
  if (sameFlyTarget(activeFlyTarget, target)) return;
  clearFlyAnimation();

  // Desplazar el centro de cámara para que el pin quede yOffsetPx por
  // debajo del centro del mapa (30 nov 2026): el pin no va al centro
  // sino centrado en el espacio libre debajo de la tarjeta (arriba
  // completa a pantalla completa, centrada en incrustado). El
  // desplazamiento se calcula en coordenadas de mundo (256 px en zoom
  // 0, como `latLngToWorldPoint` en mapCentering.js) con el zoom
  // DESTINO: al hacer zoom el centro se mantiene fijo, así que el pin
  // termina exactamente donde debe. Con el mapa girado (navegación),
  // el «abajo» de la pantalla ya no es el sur: el vector se rota con
  // el rumbo del mapa (pinOffsetForHeading); fuera de navegación el
  // rumbo es 0 y queda igual que antes.
  let dest = { lat, lng };
  if (yOffsetPx && window.google?.maps) {
    const proj = mapInstance.getProjection();
    if (proj) {
      const scale = Math.pow(2, targetZoom);
      const point = proj.fromLatLngToPoint(new window.google.maps.LatLng(lat, lng));
      const headingDeg = Number.isFinite(mapInstance.getHeading?.()) ? mapInstance.getHeading() : 0;
      const { dx, dy } = pinOffsetForHeading(yOffsetPx, headingDeg);
      point.x += dx / scale;
      point.y += dy / scale;
      const targetLatLng = proj.fromPointToLatLng(point);
      dest = { lat: targetLatLng.lat(), lng: targetLatLng.lng() };
    }
  }

  const centerNow = mapInstance.getCenter?.();
  const startCenter = centerNow ? { lat: centerNow.lat(), lng: centerNow.lng() } : dest;
  const startZoom = Number.isFinite(mapInstance.getZoom?.()) ? mapInstance.getZoom() : targetZoom;
  const distancePx = flyDistancePx(startCenter, dest, startZoom);
  // Destino lejano (p. ej. «Mi ubicación» en otra zona): como hacía
  // panTo, el centro salta y solo el zoom se anima; volar cruzando
  // media ciudad obligaría a cargar teselas sin parar (parpadeo).
  const fromCenter = distancePx > 2500 ? dest : startCenter;

  const applyCamera = (center, zoom) => {
    if (typeof mapInstance.moveCamera === "function") {
      // heading/tilt explícitos: moveCamera sin ellos puede aplanar
      // el mapa (tilt 45) o perder el giro de navegación.
      const camera = { center, zoom };
      if (Number.isFinite(mapInstance.getHeading?.())) camera.heading = mapInstance.getHeading();
      if (Number.isFinite(mapInstance.getTilt?.())) camera.tilt = mapInstance.getTilt();
      mapInstance.moveCamera(camera);
    } else {
      mapInstance.setCenter(center);
      mapInstance.setZoom(zoom);
    }
  };

  const reduceMotion = typeof window !== "undefined"
    && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (reduceMotion || typeof requestAnimationFrame === "undefined"
    || (distancePx < 2 && Math.abs(targetZoom - startZoom) < 0.01)) {
    applyCamera(dest, targetZoom);
    return;
  }

  const duration = flyDurationMs({ zoomDelta: targetZoom - startZoom, distancePx });
  activeFlyTarget = target;
  let startTime = null;
  const frame = (now) => {
    if (startTime === null) startTime = now;
    const progress = Math.min(1, (now - startTime) / duration);
    const cam = interpolateFlyCamera({
      startCenter: fromCenter, destCenter: dest, startZoom, targetZoom, progress,
    });
    applyCamera(cam.center, cam.zoom);
    if (progress < 1) {
      flyRafId = requestAnimationFrame(frame);
    } else {
      flyRafId = null;
      activeFlyTarget = null;
    }
  };
  flyRafId = requestAnimationFrame(frame);
}

// Destino de cámara en navegación (30 nov 2026, Jonathan: la flecha
// al centro deja poca ruta por delante; 6 dic 2026, Jonathan: más
// centrada): la flecha queda al 60% del alto visible del mapa, para
// ver más ruta por delante sin que el punto quede tan abajo. Se
// desplaza el centro en coordenadas de mundo con el zoom ACTUAL del
// mapa (MAPA-N-N1, tanda 3: con zoom libre por pellizco la escala fija
// de 18 dejaba la flecha en el centro al alejar —con zoom 15 el
// desplazamiento salía 8× más chico—; con el zoom actual la flecha
// queda al 60% al zoom que el usuario eligió), rotado por el rumbo
// del mapa (pinOffsetForHeading). Sin proyección o sin alto del
// contenedor, el destino es la posición tal cual.
function navCameraTarget(mapInstance, containerEl, lat, lng) {
  let dest = { lat, lng };
  const yOffsetPx = navArrowOffsetPx(containerEl?.clientHeight);
  if (yOffsetPx && window.google?.maps) {
    const proj = mapInstance.getProjection();
    if (proj) {
      const zoom = Number.isFinite(mapInstance.getZoom?.()) ? mapInstance.getZoom() : 18;
      const scale = Math.pow(2, zoom);
      const point = proj.fromLatLngToPoint(new window.google.maps.LatLng(lat, lng));
      const headingDeg = Number.isFinite(mapInstance.getHeading?.()) ? mapInstance.getHeading() : 0;
      const { dx, dy } = pinOffsetForHeading(yOffsetPx, headingDeg);
      point.x += dx / scale;
      point.y += dy / scale;
      const target = proj.fromPointToLatLng(point);
      dest = { lat: target.lat(), lng: target.lng() };
    }
  }
  return dest;
}

const GMap = React.memo(function GMap({ events = [], businesses, selected, onPin, userLocation, onRequestLocation, categories = [], radiusKm, showRoute = false, routeMode = 'DRIVING', routeAltIndex = 0, onRouteInfo, onRouteStatus, dark = false, camera, cityCenter, cityKey, pinCenterOffset = 0, navActive = false, navPosition = null, navHeading = null, navOrigin = null, navRecalcSeq = 0, bottomBarVisible = false }) {
  const ref = useRef(); 
  const map = useRef(); 
  const pins = useRef([]); 
  const markerCache = useRef(new Map());
  const prevCityKey = useRef(cityKey);
  // Caché de los círculos de grupo del clusterer (hallazgo 2): el
  // renderer creaba un div nuevo por grupo en cada pasada; ahora se
  // reutiliza el div cuando el grupo (posición + conteo) no cambió.
  // El HTMLMarker sí se crea nuevo en cada pasada: la librería quita
  // los marcadores viejos en el siguiente rAF, así que reutilizar el
  // marcador lo borraría del mapa. El div es solo presentación.
  const clusterContentCache = useRef(new Map());
  const clusterer = useRef(null);
  const infoWin = useRef(null); 
  const userPin = useRef(null);
  // Flecha azul de navegación (30 nov 2026): en modo navegación el
  // punto azul se sustituye por un círculo azul con una flecha blanca.
  // Con el mapa girado al rumbo (vectorial), la flecha apunta arriba
  // sin rotación CSS: el mapa gira debajo de ella; con norte arriba
  // (o mapa raster, sin giro) la flecha gira con el rumbo como antes.
  const navArrow = useRef(null);
  const lastNavHeading = useRef(0);
  // Deslizamiento de la flecha (1 dic 2026, Jonathan: sin jaloneos):
  // navDisplayRef es la posición MOSTRADA (interpolada por el loop
  // rAF de abajo) y navTargetRef el objetivo (navPosition, ya pegada
  // a la ruta en MapView). El loop mueve el marcador y la cámara; la
  // posición animada vive en refs, no en estado, para no re-renderizar
  // por cada frame.
  const navDisplayRef = useRef(null);
  const navTargetRef = useRef(null);
  // Destino actual de la cámara (el centro que se está mostrando):
  // se desliza hacia navCameraTarget igual que la flecha.
  const navCameraRef = useRef(null);
  // Mapa girado o norte arriba en navegación (30 nov 2026, Jonathan:
  // que el mapa gire como Google Maps): por defecto girado al rumbo;
  // el tap en la brújula alterna a norte arriba (y la flecha vuelve a
  // girar con el rumbo). Solo en mapa vectorial; en raster (sin mapId)
  // no hay giro y este estado no hace nada.
  const [navNorthUp, setNavNorthUp] = useState(false);
  // Rumbo aplicado al mapa (para la aguja de la brújula: el norte en
  // pantalla queda a -rumbo).
  const [appliedMapHeading, setAppliedMapHeading] = useState(0);
  // Espejo en ref (tanda 3, hallazgo 14): el intervalo de giro
  // llamaba setAppliedMapHeading cada 60 ms aunque el rumbo no
  // hubiera cambiado, repintando GMap ~16 veces por segundo. Solo
  // se avisa a React cuando el rumbo aplicado cambia de verdad; la
  // aguja de la brújula se mueve igual.
  const appliedMapHeadingRef = useRef(0);
  const applyMapHeading = (value) => {
    if (appliedMapHeadingRef.current !== value) {
      appliedMapHeadingRef.current = value;
      setAppliedMapHeading(value);
    }
  };
  // Modo «explorar» en navegación (30 nov 2026, análisis de la
  // sección): si el usuario arrastra el mapa, el seguimiento se pausa
  // para que pueda mirar la ruta que viene; la flecha sigue
  // moviéndose y girando, solo la cámara se queda donde la dejó. El
  // zoom a mano NO pausa el seguimiento (2 dic 2026, Jonathan:
  // zoom libre en navegación). La brújula (recenterOnUser) lo
  // reanuda, y también se reanuda solo tras 15 s sin tocar el mapa.
  const navFollowRef = useRef(true);
  // Despertar del loop rAF (tanda 3, hallazgo 14): el loop duerme
  // cuando la flecha y la cámara ya llegaron a su objetivo y
  // despierta con cada fix nuevo o al reanudar el seguimiento. El
  // deslizamiento (tau 350 ms) no cambia: solo deja de gastar
  // frames quieto.
  const navLoopWakeRef = useRef(null);
  const navActiveRef = useRef(navActive);
  navActiveRef.current = navActive;
  const navResumeTimerRef = useRef(null);
  const pauseNavFollow = () => {
    navFollowRef.current = false;
    if (navResumeTimerRef.current) clearTimeout(navResumeTimerRef.current);
    navResumeTimerRef.current = setTimeout(() => {
      if (navActiveRef.current) { navFollowRef.current = true; navLoopWakeRef.current?.(); }
    }, 15000);
  };
  const radiusCircle = useRef(null);
  const utilityPins = useRef([]);
  // Pin del destino elegido (negocio o evento): lo marca el efecto de
  // pines cuando `selected` coincide. En navegación es el ÚNICO pin
  // que se queda (efecto de abajo); los demás se quitan del clusterer
  // y se vuelven a agregar al salir.
  const selectedPinRef = useRef(null);
  // Pines quitados del clusterer al iniciar la navegación: hay que
  // volverlos a agregar al salir, porque el efecto de pines no los
  // repone (siguen en `pins.current`, así que para su diff no son
  // "nuevos").
  const hiddenNavPinsRef = useRef([]);
  const activeDirectionsRef = useRef(null);
  // Bolitas animadas de la ruta a pie (13 dic 2026, Jonathan: al
  // presionar la píldora «A pie» la ruta se veía línea sólida y la
  // quiere con bolitas como el tramo peatonal de Transporte). Es una
  // polilínea propia sobre la geometría de la ruta activa (la línea
  // sólida del renderer se apaga en ese modo) y su intervalo mueve
  // el offset de los círculos hacia el destino. El intervalo se
  // pausa sin gastar batería: pestaña/app oculta, mapa fuera de
  // pantalla (IntersectionObserver, como las animaciones del
  // inicio), prefers-reduced-motion o navegación quieta (posición
  // sin moverse más de 4 s) — ver shouldAnimateWalkingDots.
  const walkingDotsRef = useRef(null);
  const walkingDotsTimerRef = useRef(null);
  const mapVisibleRef = useRef(true);
  const navLastMoveRef = useRef(null);
  const clearWalkingDots = () => {
    if (walkingDotsTimerRef.current) {
      clearInterval(walkingDotsTimerRef.current);
      walkingDotsTimerRef.current = null;
    }
    walkingDotsRef.current?.line?.setMap(null);
    walkingDotsRef.current = null;
  };
  const startWalkingDots = (line, circlePath) => {
    clearWalkingDots();
    walkingDotsRef.current = { line, circlePath, offsetPx: 0 };
    walkingDotsTimerRef.current = setInterval(() => {
      const dots = walkingDotsRef.current;
      if (!dots) return;
      const animate = shouldAnimateWalkingDots({
        documentHidden: typeof document !== "undefined" && document.hidden,
        mapVisible: mapVisibleRef.current,
        reducedMotion: Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches),
        navActive: navActiveRef.current,
        msSinceNavMove: navLastMoveRef.current
          ? Date.now() - navLastMoveRef.current.at
          : 0,
      });
      if (!animate) return;
      dots.offsetPx = nextWalkingDotsOffset(dots.offsetPx);
      dots.line.set("icons", walkingDotsIcons(dots.offsetPx, dots.circlePath));
    }, 90);
  };
  // Últimos bounds de la ruta activa (MAPA-R10): para re-encuadrar
  // cuando cambia la altura medida de la tarjeta sin volver a pedir
  // la ruta a Directions.
  const lastRouteBoundsRef = useRef(null);
  const routeSeq = useRef(0);
  const ok = useGMaps();
  const [mapReady, setMapReady] = useState(false);
  // «Mi ubicación» instantáneo (15 dic 2026): spinner mientras llega
  // el fix fresco que refina el centrado ya hecho con la última
  // ubicación; el intento en curso recuerda si el usuario arrastró
  // el mapa mientras tanto, para no robarle la cámara al refinar
  // (lib/locateInstant.js).
  const [locatingUser, setLocatingUser] = useState(false);
  const locateAttemptRef = useRef(null);
  // MAPA-R7: si la creación del mapa falla (Map ID inválido o estilo
  // en la nube roto), se marca el fallo y se pinta el aviso en el
  // área del mapa en vez de dejar el gris vacío sin decir nada.
  const [mapError, setMapError] = useState(false);
  // Recuperación de teselas (13 dic 2026, Jonathan: mapa en negro con
  // los pines flotando, Android Tepic; ver lib/mapTilesRecovery.js).
  // containerSized despierta el efecto de creación si el contenedor
  // nació sin tamaño (0×0) y luego creció; tilesLoadedRef y el
  // watchdog vigilan que la primera carga de teselas sí llegue.
  const [containerSized, setContainerSized] = useState(false);
  const containerSizedRef = useRef(false);
  const tilesLoadedRef = useRef(false);
  const tilesWatchdogAttemptsRef = useRef(0);
  const tilesWatchdogTimerRef = useRef(null);

  // Recarga de mosaicos (2 dic 2026, Jonathan: huecos blancos tras
  // tocar la brújula en navegación; 13 dic 2026: también al reanudar
  // la app, al cambiar el tamaño del contenedor y si la primera
  // carga no llega): si un mosaico falló sin conexión, llegó tarde o
  // el canvas WebGL se quedó en negro al pasar a segundo plano, el
  // renderizador no lo reintenta solo una vez la cámara converge. El
  // 'resize' obliga al renderizador a re-evaluar el viewport y el
  // micro-desplazamiento del centro (1e-6 grados, ~10 cm,
  // imperceptible) fuerza la re-petición de los que faltan. En
  // navegación el loop vuelve a centrar solo en el siguiente frame;
  // fuera de navegación el mapa queda 10 cm desplazado, invisible.
  // Sin mapa, en segundo plano o sin tamaño no se pide nada: al
  // volver a verse, el listener de visibilidad lo dispara.
  const refreshMapTiles = () => {
    const m = map.current;
    if (!shouldRefreshMapTiles({
      hasMap: Boolean(m),
      documentHidden: typeof document !== "undefined" && document.hidden,
      width: ref.current?.clientWidth,
      height: ref.current?.clientHeight,
    })) return;
    window.google?.maps?.event?.trigger(m, 'resize');
    const center = m.getCenter?.();
    if (center) {
      m.setCenter({ lat: center.lat() + 0.000001, lng: center.lng() });
    }
  };

  // Si el contexto WebGL se pierde (segundo plano en Android, presión
  // de GPU con la aurora y el cristal encima), sin preventDefault el
  // canvas queda en negro para siempre aunque los pines DOM sigan
  // pintando: con él, el navegador puede restaurarlo y al volver se
  // re-piden las teselas. El canvas lo crea Google dentro del
  // contenedor y puede aparecer después de crear el mapa, así que se
  // intenta enganchar al crear, al cargar teselas y en el watchdog.
  const attachWebglRecovery = () => {
    const canvas = ref.current?.querySelector?.('canvas');
    if (!canvas || canvas.dataset?.cgWebglRecovery) return;
    if (canvas.dataset) canvas.dataset.cgWebglRecovery = '1';
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
    canvas.addEventListener('webglcontextrestored', () => { refreshMapTiles(); });
  };

  // Limpieza al desmontar el mapa (N-M1, 3 dic 2026: antes este
  // efecto guardaba la cámara para el remontaje al cambiar de tema;
  // el tema ya no remonta, así que esto solo corre al salir del
  // mapa — la cámara guardada restaura centro y zoom al volver).
  useEffect(()=>()=>{
    if(map.current && camera){
      const center=map.current.getCenter();
      if(center) camera.current={center:{lat:center.lat(),lng:center.lng()},zoom:map.current.getZoom()};
    }
    cancelFlyToLocation();
    clusterer.current?.clearMarkers();
    clusterer.current?.setMap(null);
    [...pins.current,...utilityPins.current,userPin.current,radiusCircle.current].filter(Boolean).forEach(pin=>pin.setMap(null));
    navArrow.current?.marker?.setMap(null);
    navArrow.current = null;
    activeDirectionsRef.current?.setMap(null);
    activeDirectionsRef.current = null;
    if (walkingDotsTimerRef.current) clearInterval(walkingDotsTimerRef.current);
    walkingDotsTimerRef.current = null;
    walkingDotsRef.current?.line?.setMap(null);
    walkingDotsRef.current = null;
    infoWin.current?.close();
    if(map.current) window.google?.maps?.event?.clearInstanceListeners(map.current);
    if (tilesWatchdogTimerRef.current) clearTimeout(tilesWatchdogTimerRef.current);
    tilesWatchdogTimerRef.current = null;
  },[]);

  // Al cambiar el tamaño del contenedor (pantalla completa, dvh al
  // ocultarse la barra del navegador, rotación) se re-piden las
  // teselas con refreshMapTiles, no solo 'resize' (13 dic 2026, mapa
  // en negro / una esquina de teselas): el 'resize' solo re-evalúa
  // el viewport, pero si el canvas nació con otro tamaño o una
  // tesela falló, nada la vuelve a pedir. Un refresh por frame como
  // mucho: el RO puede disparar en ráfaga durante el cambio.
  // Si el contenedor nació sin tamaño y el mapa aún no se creó, el
  // primer tamaño real despierta el efecto de creación
  // (containerSized): crear con 0×0 dejaba el canvas en una esquina.
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === "undefined") return;
    let rafId = null;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      const width = rect?.width ?? ref.current?.clientWidth;
      const height = rect?.height ?? ref.current?.clientHeight;
      if (!map.current && mapContainerHasSize(width, height) && !containerSizedRef.current) {
        containerSizedRef.current = true;
        setContainerSized(true);
      }
      if (map.current && rafId === null) {
        rafId = requestAnimationFrame(() => { rafId = null; refreshMapTiles(); });
      }
    });
    ro.observe(ref.current);
    return () => { ro.disconnect(); if (rafId !== null) cancelAnimationFrame(rafId); };
    // refreshMapTiles solo lee refs: no hace falta re-suscribir.
  }, [ok, mapReady]);

  // ¿El mapa se está viendo? (13 dic 2026, bolitas a pie): si el
  // contenedor sale de pantalla la animación se pausa, mismo patrón
  // IntersectionObserver que las animaciones del inicio. Sin
  // IntersectionObserver se asume visible (la pausa por pestaña
  // oculta sigue cubriendo el segundo plano).
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver((entries) => {
      mapVisibleRef.current = entries.some((e) => e.isIntersecting);
    });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [ok, mapReady]);

  // Último movimiento real en navegación (13 dic 2026, bolitas a
  // pie): si la posición no se mueve más de 3 m, la animación se
  // pausa a los 4 s para no gastar batería quieto; al arrancar la
  // navegación hay gracia desde el primer fix. Fuera de navegación
  // no se toca: en vista previa las bolitas animan mientras se ven.
  useEffect(() => {
    if (!navActive) { navLastMoveRef.current = null; return; }
    if (!navPosition?.lat || !navPosition?.lng) return;
    const prev = navLastMoveRef.current;
    if (!prev || haversineMeters(prev.lat, prev.lng, navPosition.lat, navPosition.lng) > 3) {
      navLastMoveRef.current = { lat: navPosition.lat, lng: navPosition.lng, at: Date.now() };
    }
  }, [navActive, navPosition]);

  // Al volver la conexión, recargar los mosaicos que fallaron sin
  // ella (2 dic 2026, Jonathan: huecos blancos que no se iban al
  // recuperar la señal): sin este refresh el mapa se queda con los
  // huecos hasta que la cámara se mueva de forma apreciable.
  useEffect(() => {
    const onOnline = () => { if (map.current) refreshMapTiles(); };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Al volver a primer plano, re-pedir las teselas (13 dic 2026,
  // Jonathan: mapa en negro con los pines flotando). Desde que la app
  // ya no se recarga al reanudar (13 dic, «que se quede la
  // información»), la instancia del mapa sobrevive al segundo plano y
  // Android puede soltar el canvas WebGL: los pines DOM siguen, las
  // teselas no, y nada las re-pedía. Se espera un frame (layout ya
  // asentado) y se repite a los 350 ms por si el WebView aún estaba
  // restaurando el tamaño. pageshow cubre la vuelta desde bfcache.
  useEffect(() => {
    let timerId = null;
    const onVisible = () => {
      if (document.hidden || !map.current) return;
      requestAnimationFrame(() => refreshMapTiles());
      if (timerId) clearTimeout(timerId);
      timerId = setTimeout(() => refreshMapTiles(), 350);
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', onVisible);
      if (timerId) clearTimeout(timerId);
    };
  }, []);

  // Servicios siempre prendidos, solo las 5 más cercanas de cada
  // tipo (30 nov 2026, decisión de Jonathan). Se consulta uno por
  // uno con la Places API (New) por REST (searchNearby). El servicio
  // viejo de lugares se eliminó de la API weekly (v3.66); la llave
  // del sitio responde (verificado 29 nov 2026: 200 con gasolineras
  // reales alrededor de Guadalajara). Sin GPS no hay servicios: las
  // 5 más cercanas son respecto a ti, así que sin ubicación no se
  // consulta nada (el mapa ya pide la ubicación por su lado). La
  // consulta se hace al abrir el mapa, al cambiar de ciudad y
  // cuando se obtiene el GPS por primera vez — nunca en cada paneo:
  // el centro del mapa no está en las dependencias. `userLocation`
  // SÍ está (R11, 3 dic 2026: el comentario viejo decía que no, pero
  // el efecto lleva `userLocation` en sus dependencias desde que se
  // añadió la guarda de 1 km); lo que evita re-consultar en cada
  // actualización del GPS es esa guarda, no la ausencia en las deps.
  // Solo marcas conocidas de gas (30 nov 2026, Jonathan): Google
  // clasifica como gasolinera lugares que no lo son («Refa Aceite»
  // en Tepic es una refaccionaria de aceites). Las de gas se filtran
  // por nombre con la lista mundial de `src/lib/gasBrands.js` — y en
  // México SOLO Pemex (5 dic 2026, Jonathan, para no saturar el mapa
  // de gas). Los cajeros se filtran por nombre con la lista de bancos
  // de `src/lib/atmBanks.js` (solo bancos, nada dentro de tiendas) y
  // por estado operativo cuando Google lo publica; sin exigir horario
  // (muchos cajeros 24 h no lo publican y desaparecerían). Se piden
  // 20 de gas y 20 de cajeros porque los filtros descartan muchos y
  // hay que poder completar las 5 más cercanas; la API cobra por
  // consulta, no por resultado, así que no cuesta más que pedir 5.
  const hasUserLocation = Number.isFinite(userLocation?.lat) && Number.isFinite(userLocation?.lng);
  // ¿La ciudad activa está en México? (5 dic 2026): `cities` trae
  // `country_code`; las ciudades sin código se tratan como mexicanas,
  // igual que en el resto de la app.
  const cities = useDataStore((state) => state.cities);
  const isMexico = (getCountryCode(cityKey, cities) || "mx").toLowerCase() === "mx";
  // Centro con el que se consultaron los servicios por última vez
  // (30 nov 2026, análisis de la sección): si el usuario se mueve de
  // zona sin cambiar de ciudad, los servicios viejos ya no son los
  // cercanos; se re-consulta al alejarse más de 1 km de ese centro.
  const servicesCenterRef = useRef(null);
  // País con el que se consultaron los servicios por última vez
  // (5 dic 2026): `cities` carga después del mapa, así que una
  // ciudad extranjera empieza como mexicana (el default de
  // `getCountryCode` es "mx") y corrige al llegar la lista; si el
  // país cambió desde la última consulta, se vuelve a pedir todo.
  const servicesCountryRef = useRef(null);
  const servicesRetryTimersRef = useRef([]);
  // Tipos pendientes de cargar para el centro actual (R11, 3 dic
  // 2026): sin este registro, la guarda de 1 km solo miraba si había
  // pines y en una zona sin servicios cada cambio de GPS volvía a
  // pedir a Places (2 consultas por cambio).
  const servicesPendingRef = useRef(new Set(UTILITY_TYPES));
  // Reintentos ya programados por tipo (R11): un solo reintento por
  // tipo y zona; sin este tope, cada cambio de GPS re-dispararía la
  // consulta del tipo fallido.
  const servicesRetriedRef = useRef(new Set());
  // Tipos con una consulta en vuelo (R11): si `userLocation` cambia
  // mientras la consulta de un tipo sigue en vuelo, la ejecución
  // nueva NO la duplica; cuando la vieja se resuelve, su `cancelled`
  // despierta el efecto para que la vigente pida lo que quedó
  // pendiente (ver el `setServicesSeq` de los dos `cancelled`).
  const servicesInFlightRef = useRef(new Set());
  // Contador para re-ejecutar el efecto cuando dispara un reintento
  // (R11): el temporizador vive fuera del cleanup del efecto, así
  // que despierta el efecto con un bump en vez de llamar a loadType
  // con el `cancelled` de una ejecución vieja.
  const [servicesSeq, setServicesSeq] = useState(0);
  useEffect(() => {
    if (!ok || !map.current) return;

    if (!hasUserLocation) {
      utilityPins.current.forEach(m => m.setMap(null));
      utilityPins.current = [];
      servicesCenterRef.current = null;
      servicesCountryRef.current = null;
      servicesPendingRef.current = new Set();
      servicesRetriedRef.current = new Set();
      servicesInFlightRef.current = new Set();
      return;
    }

    // Puerta por ciudad (MAPA-M7, tanda 2): los servicios son «cerca
    // de ti» y siguen al GPS por diseño, pero si el GPS está en otra
    // ciudad que la activa (Barcelona activa, GPS en Guadalajara),
    // los pines serían de Guadalajara: invisibles si el centrado
    // funciona, en el mapa equivocado si falla. A más de 100 km del
    // centro de la ciudad activa no se piden ni se muestran: al
    // llegar a la ciudad activa el GPS ya está cerca y se piden solos.
    if (cityCenter?.lat && cityCenter?.lng
      && haversineMeters(userLocation.lat, userLocation.lng, cityCenter.lat, cityCenter.lng) > SERVICES_FAR_FROM_CITY_METERS) {
      utilityPins.current.forEach(m => m.setMap(null));
      utilityPins.current = [];
      servicesCenterRef.current = null;
      servicesCountryRef.current = null;
      servicesPendingRef.current = new Set();
      servicesRetriedRef.current = new Set();
      servicesInFlightRef.current = new Set();
      return;
    }

    const center = { lat: userLocation.lat, lng: userLocation.lng };
    // Ya hay servicios de esta zona y nada pendiente: no re-consultar
    // por cada cambio de `userLocation` (tocar «Mi ubicación» no mueve
    // los servicios). La guarda ya NO depende de que haya pines: en
    // una zona sin servicios el centro consultado queda registrado
    // igual y no se vuelve a pedir hasta alejarse 1 km.
    const lastCenter = servicesCenterRef.current;
    const sameZone = lastCenter &&
      haversineMeters(lastCenter.lat, lastCenter.lng, center.lat, center.lng) < 1000;
    if (sameZone && servicesPendingRef.current.size === 0) {
      return;
    }

    if (!sameZone) {
      // Zona nueva: limpiar y pedir los dos tipos desde cero.
      utilityPins.current.forEach(m => m.setMap(null));
      utilityPins.current = [];
      servicesCenterRef.current = center;
      servicesCountryRef.current = isMexico;
      servicesPendingRef.current = new Set(UTILITY_TYPES);
      servicesRetriedRef.current = new Set();
      servicesInFlightRef.current = new Set();
    } else if (servicesCountryRef.current !== null && servicesCountryRef.current !== isMexico) {
      // El país cambió desde la última consulta (llegó la lista de
      // ciudades y la ciudad no era mexicana, o viceversa): los
      // pines se filtraron con el país equivocado, así que se
      // limpian y se vuelven a pedir los dos tipos con el filtro
      // correcto, sin esperar a moverse 1 km.
      utilityPins.current.forEach(m => m.setMap(null));
      utilityPins.current = [];
      servicesCountryRef.current = isMexico;
      servicesPendingRef.current = new Set(UTILITY_TYPES);
      servicesRetriedRef.current = new Set();
      servicesInFlightRef.current = new Set();
    }

    let cancelled = false;
    const loadType = (type) => {
      // Ya hay una consulta de este tipo en vuelo para esta zona:
      // no duplicarla (R11). Se libera en el `finally` de abajo.
      if (servicesInFlightRef.current.has(type)) return;
      servicesInFlightRef.current.add(type);
      fetch('https://places.googleapis.com/v1/places:searchNearby', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': GMAPS_KEY,
          'X-Goog-FieldMask': 'places.id,places.displayName,places.location,places.businessStatus',
        },
        body: JSON.stringify({
          includedTypes: [type],
          maxResultCount: 20,
          rankPreference: 'DISTANCE',
          locationRestriction: {
            circle: {
              center: { latitude: center.lat, longitude: center.lng },
              radius: 5000,
            },
          },
        }),
      })
        .then((r) => {
          if (!r.ok) throw new Error(`Places ${r.status}`);
          return r.json();
        })
        .then((data) => {
          if (cancelled) {
            // La ejecución vieja se canceló con la consulta en
            // vuelo: el tipo sigue pendiente y ya no está en vuelo
            // (lo libera el `finally`); despertar el efecto para
            // que la ejecución vigente lo pida.
            if (servicesPendingRef.current.has(type)) setServicesSeq((s) => s + 1);
            return;
          }
          // Sin `places` no hay resultados (zona vacía): también se
          // marca como cargado para no re-preguntar en cada GPS.
          servicesPendingRef.current.delete(type);
          if (!data.places) return;
          // La API no garantiza el orden por distancia: primero el
          // filtro por tipo (gas: solo Pemex en México, lista mundial
          // fuera; cajeros: solo bancos, nunca dentro de tiendas, y
          // nunca cerrados cuando Google publica el estado), luego
          // ordenar por haversine desde ti y quedarse solo con las 5
          // más cercanas. Si sobreviven menos de 5, se muestran
          // menos: no se rellena con gasolineras sin marca ni con
          // cajeros que no sean de banco.
          const nearest = data.places
            .filter((place) => place.location)
            .filter((place) => {
              if (type === 'gas_station') return isMexico ? isPemexGasBrand(place.displayName?.text) : isKnownGasBrand(place.displayName?.text);
              if (type === 'atm') return isBankAtm(place.displayName?.text, place.businessStatus);
              return true;
            })
            .sort((a, b) => haversineMeters(center.lat, center.lng, a.location.latitude, a.location.longitude) - haversineMeters(center.lat, center.lng, b.location.latitude, b.location.longitude))
            .slice(0, 5);
          nearest.forEach((place) => {
            if (!place.location) return;
            const iconStr = type === 'gas_station' ? '⛽' : '🏧';
            const content = document.createElement('div');
            content.textContent = iconStr;
            content.style.fontSize = '20px';
            content.style.lineHeight = '1';
            content.style.textShadow = '0 1px 3px rgba(0,0,0,.5)';
            // OverlayView, no google.maps.Marker (eliminado en v3.66).
            // En navegación el pin nace sin mapa (6 dic 2026, pines
            // ocultos): si se creara visible, aparecería en medio
            // del viaje al cambiar de zona; el efecto de abajo lo
            // repone al salir de navegación junto con los demás.
            const marker = createOverlayMarker(window.google, {
              map: navActiveRef.current ? null : map.current,
              position: { lat: place.location.latitude, lng: place.location.longitude },
              title: place.displayName?.text || '',
              content,
              onClick: () => {
                if (!onPinRef.current) return;
                onPinRef.current({
                  id: `util_${place.id}`,
                  name: place.displayName?.text || (type === 'gas_station' ? 'Gasolinera' : 'Cajero'),
                  lat: place.location.latitude,
                  lng: place.location.longitude,
                  _isUtility: true,
                  _utilityType: type,
                });
              },
            });
            utilityPins.current.push(marker);
          });
        })
        .catch(() => {
          // Igual que en el éxito: si la ejecución vieja se canceló,
          // el tipo sigue pendiente; despertar el efecto para que la
          // vigente lo reintente (con su propio temporizador).
          if (cancelled) {
            if (servicesPendingRef.current.has(type)) setServicesSeq((s) => s + 1);
            return;
          }
          // Un fallo de red o de cuota no deja sin servicios para
          // siempre: un reintento silencioso 1,5 s después, UNA sola
          // vez por tipo y zona. El temporizador vive fuera del
          // cleanup del efecto (R11): antes el cleanup lo cancelaba
          // si el usuario se movía antes de 1,5 s y el tipo quedaba
          // sin servicios hasta moverse >1 km o cambiar de ciudad.
          // El reintento solo despierta el efecto si el centro no
          // cambió; si ya se reintentó una vez, el tipo se da por
          // perdido en esta zona (se vuelve a pedir al cambiar de
          // zona). Si también falla, el mapa sigue igual, sin aviso.
          if (servicesRetriedRef.current.has(type)) {
            servicesPendingRef.current.delete(type);
            return;
          }
          servicesRetriedRef.current.add(type);
          const retryCenter = center;
          const timer = setTimeout(() => {
            if (servicesCenterRef.current === retryCenter) setServicesSeq((s) => s + 1);
          }, 1500);
          servicesRetryTimersRef.current.push(timer);
        })
        .finally(() => {
          // La consulta ya no está en vuelo: si la ejecución vigente
          // la necesita (sigue pendiente), la puede volver a pedir.
          servicesInFlightRef.current.delete(type);
        });
    };
    // Solo los tipos pendientes: en la misma zona, un tipo que ya
    // cargó no se vuelve a pedir.
    [...servicesPendingRef.current].forEach((type) => loadType(type));
    return () => {
      cancelled = true;
      // Los temporizadores de reintento NO se cancelan aquí (R11):
      // sobreviven a que el efecto se re-ejecute; cada uno comprueba
      // que el centro no cambió antes de despertar el efecto. Solo
      // se limpian al desmontar el mapa (efecto de abajo).
    };
  }, [ok, mapReady, cityKey, hasUserLocation, userLocation, servicesSeq, isMexico, cityCenter]);

  // Los reintentos de servicios viven fuera del cleanup de su efecto
  // (R11): solo se cancelan al desmontar el mapa.
  useEffect(() => () => {
    servicesRetryTimersRef.current.forEach((t) => clearTimeout(t));
    servicesRetryTimersRef.current = [];
  }, []);

  // Live Geolocation Tracking Effect
  React.useEffect(() => {
    if (!ok || !map.current) return;
    // En modo navegación el punto azul lo sustituye la flecha azul
    // (efecto de navegación, abajo): se quita el punto para no
    // pintar los dos encima. Al salir de navegación el efecto
    // recrea el punto porque userPin.current queda en null.
    if (navActive) {
      if (userPin.current) { userPin.current.setMap(null); userPin.current = null; }
      if (radiusCircle.current) { radiusCircle.current.setMap(null); radiusCircle.current = null; }
      return;
    }
    if (!Number.isFinite(userLocation?.lat) || !Number.isFinite(userLocation?.lng)) return;

    if (!userPin.current) {
      const svgUser = `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r="20" fill="rgba(59,130,246,0.12)"/>
        <circle cx="22" cy="22" r="14" fill="rgba(59,130,246,0.20)"/>
        <circle cx="22" cy="22" r="9" fill="#fff"/>
        <circle cx="22" cy="22" r="6" fill="#3B82F6"/>
        <circle cx="22" cy="22" r="9" fill="none" stroke="#3B82F6" stroke-width="1.5" opacity="0.6"/>
      </svg>`;
      // Pin de usuario con OverlayView: google.maps.Marker se eliminó
      // en la API weekly (v3.66) y `new Marker` con el GPS activo tumbaba
      // el mapa entero igual que en Favoritos. El dibujo es el mismo SVG
      // de antes, centrado sobre el punto (anchor 'center').
      const userContent = document.createElement('div');
      userContent.innerHTML = svgUser;
      userContent.style.width = '44px';
      userContent.style.height = '44px';
      userPin.current = createOverlayMarker(window.google, {
        map: map.current,
        position: { lat: userLocation.lat, lng: userLocation.lng },
        title: "Tu ubicación",
        content: userContent,
        anchor: 'center',
        zIndex: 1000,
      });
    } else {
      userPin.current.setPosition({ lat: userLocation.lat, lng: userLocation.lng });
    }

    if (radiusKm) {
      if (!radiusCircle.current) {
        radiusCircle.current = new window.google.maps.Circle({
          strokeColor: "#3B82F6", strokeOpacity: 0.1, strokeWeight: 1,
          fillColor: "#3B82F6", fillOpacity: 0.04,
          map: map.current,
          center: { lat: userLocation.lat, lng: userLocation.lng },
          radius: radiusKm * 1000
        });
      } else {
        radiusCircle.current.setCenter({ lat: userLocation.lat, lng: userLocation.lng });
        radiusCircle.current.setRadius(radiusKm * 1000);
      }
    } else if (radiusCircle.current) {
      radiusCircle.current.setMap(null);
      radiusCircle.current = null;
    }
  }, [ok, mapReady, userLocation, radiusKm, navActive]);

  // Flecha de navegación + seguimiento de cámara (30 nov 2026): en
  // modo navegación el mapa acerca (zoom 18, el máximo) y centra en
  // la posición del usuario, con la flecha al 60% del alto
  // (navCameraTarget) para ver más ruta por delante. Con el mapa
  // girado al rumbo, la flecha apunta arriba (sin rotación CSS: el
  // mapa gira debajo de ella); con norte arriba (o mapa raster, sin
  // giro) la flecha gira con el rumbo como antes. Sin rumbo (quieto
  // o GPS sin heading) la flecha queda con el último rumbo.
  // La POSICIÓN no se mueve aquí: este efecto solo crea el marcador
  // y gira la flecha; el deslizamiento (marcador + cámara) lo hace
  // el loop rAF de abajo con smoothNavStep (1 dic 2026, Jonathan:
  // sin jaloneos). Antes, cada fix hacía setPosition + panTo y cada
  // panTo reinterrumpía la animación anterior: de ahí el rebote.
  useEffect(() => {
    if (!ok || !map.current) return;
    if (!navActive || !navPosition?.lat || !navPosition?.lng) {
      if (navArrow.current) { navArrow.current.marker.setMap(null); navArrow.current = null; }
      navDisplayRef.current = null;
      navTargetRef.current = null;
      navCameraRef.current = null;
      return;
    }
    if (!navArrow.current) {
      const wrap = document.createElement('div');
      wrap.style.width = '40px';
      wrap.style.height = '40px';
      wrap.style.display = 'flex';
      wrap.style.alignItems = 'center';
      wrap.style.justifyContent = 'center';
      const circle = document.createElement('div');
      circle.style.width = '36px';
      circle.style.height = '36px';
      circle.style.borderRadius = '50%';
      circle.style.background = '#4285F4';
      circle.style.border = '2.5px solid #fff';
      circle.style.boxShadow = '0 2px 10px rgba(0,0,0,0.35)';
      circle.style.display = 'flex';
      circle.style.alignItems = 'center';
      circle.style.justifyContent = 'center';
      const arrow = document.createElement('div');
      arrow.style.display = 'flex';
      arrow.style.transition = 'transform 0.3s linear';
      arrow.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M12 2 L19 20 L12 16 L5 20 Z"/></svg>';
      circle.appendChild(arrow);
      wrap.appendChild(circle);
      navDisplayRef.current = { lat: navPosition.lat, lng: navPosition.lng };
      navTargetRef.current = navDisplayRef.current;
      navArrow.current = {
        marker: createOverlayMarker(window.google, {
          map: map.current,
          position: { lat: navPosition.lat, lng: navPosition.lng },
          title: 'Vas aquí',
          content: wrap,
          anchor: 'center',
          zIndex: 1001,
        }),
        arrowEl: arrow,
      };
    } else {
      // Nuevo objetivo para el loop: la flecha se desliza hasta él,
      // no salta. El marcador lo mueve el loop, no este efecto.
      navTargetRef.current = { lat: navPosition.lat, lng: navPosition.lng };
    }
    navLoopWakeRef.current?.();
    const heading = Number.isFinite(navHeading) ? navHeading : lastNavHeading.current;
    lastNavHeading.current = heading;
    // Mapa girado al rumbo: la flecha apunta arriba (0°); si no hay
    // giro (norte arriba o mapa raster), gira con el rumbo como antes.
    const mapRotated = isVectorMap(map.current) && !navNorthUp;
    if (navArrow.current.arrowEl) navArrow.current.arrowEl.style.transform = `rotate(${mapRotated ? 0 : heading}deg)`;
    // El zoom NO se toca aquí (2 dic 2026, Jonathan: el mapa tenía
    // como un candado): antes cada fix de GPS volvía a poner zoom 18
    // y el pellizco para alejar se revertía solo. El zoom 18 se pone
    // una sola vez al iniciar la navegación (efecto de navActive) y
    // después es del usuario: si aleja, el zoom alejado se queda y
    // el seguimiento solo mueve el centro.
  }, [ok, mapReady, navActive, navPosition, navHeading, navNorthUp]);

  // Loop de deslizamiento de la flecha + cámara con easing (1 dic
  // 2026, Jonathan: sin jaloneos): cada frame la posición mostrada
  // se acerca al objetivo con smoothNavStep (tau 350 ms) y la cámara
  // la sigue con setCenter sobre el destino al 60% (navCameraTarget).
  // setCenter por frame es movimiento continuo: panTo por fix
  // reinterrumpía su propia animación y rebotaba. La cámara también
  // se desliza (mismo suavizado, sin teletransporte): al recentrar
  // desde lejos vuela suave hasta la flecha en vez de saltar. Solo
  // si se está siguiendo: en modo «explorar» la cámara se queda
  // donde el usuario la dejó y la flecha se mueve sola. Se cancela
  // al salir de navegación y al desmontar; sin fugas ni trabajo en
  // segundo plano.
  useEffect(() => {
    if (!ok || !map.current || !navActive) return;
    let rafId = 0;
    let lastMs = 0;
    let running = false;
    const schedule = () => {
      if (running) return;
      running = true;
      lastMs = 0;
      rafId = requestAnimationFrame(tick);
    };
    navLoopWakeRef.current = schedule;
    const tick = (nowMs) => {
      const dt = lastMs ? Math.max(0, nowMs - lastMs) : 0;
      lastMs = nowMs;
      const target = navTargetRef.current;
      const marker = navArrow.current?.marker;
      let camTarget = null;
      if (target && marker && navDisplayRef.current && map.current) {
        const next = smoothNavStep(navDisplayRef.current, target, dt);
        navDisplayRef.current = next;
        marker.setPosition({ lat: next.lat, lng: next.lng });
        if (navFollowRef.current) {
          camTarget = navCameraTarget(map.current, ref.current, next.lat, next.lng);
          const center = map.current.getCenter();
          if (!navCameraRef.current) {
            // Primer frame de la navegación: la cámara salta al
            // usuario (11 dic 2026, Jonathan: se acercaba a un punto
            // cualquiera de la ruta). Antes la referencia arrancaba
            // en el centro de la vista previa —mitad del camino— y
            // el zoom 18 caía ahí; deslizar desde ahí cruzaría el
            // mapa a zoom 18. El recentrado tras explorar no pasa
            // por aquí (la referencia se sincroniza en ese modo) y
            // sigue volando suave como siempre.
            navCameraRef.current = camTarget;
            map.current.setCenter(camTarget);
          }
          const cam = smoothNavStep(navCameraRef.current ?? camTarget, camTarget, dt, Infinity);
          navCameraRef.current = cam;
          // (4 dic 2026, mapa en blanco al iniciar ruta): no llamar a
          // setCenter si la cámara no se movió — con el GPS quieto el
          // loop disparaba setCenter cada frame con valores casi
          // idénticos (777 llamadas en ~15 s) y la transición de zoom
          // 15→18 se congelaba sin completar (la capa de mosaicos se
          // quedaba escalada a 0,125). Con movimiento real la llamada
          // pasa igual y la flecha sigue deslizándose (tau 350 ms
          // intacto). Sin centro actual no se puede comparar: centrar.
          if (camMoved(center && { lat: center.lat(), lng: center.lng() }, cam)) {
            map.current.setCenter(cam);
          }
        } else {
          // En modo explorar la cámara no se toca, pero su referencia
          // se sincroniza con el centro real: al reanudar el
          // seguimiento el deslizamiento arranca desde donde está el
          // mapa, no desde donde estaba.
          const center = map.current.getCenter();
          if (center) navCameraRef.current = { lat: center.lat(), lng: center.lng() };
        }
      }
      // Dormir si ya se llegó (tanda 3, hallazgo 14): flecha en el
      // objetivo y cámara EN su destino (o sin seguimiento) = no
      // gastar más frames hasta el siguiente fix, que despierta el
      // loop. Ojo (11 dic 2026, Jonathan: al iniciar la ruta el mapa
      // se acercaba a un punto cualquiera del camino): la cámara
      // quieta no basta —al arrancar, la flecha ya nace en su
      // objetivo y la referencia de cámara era el centro de la vista
      // previa, así que el loop dormía en el primer frame (dt 0) sin
      // llevar la cámara al usuario, y quieto iOS tarda en entregar
      // otro fix que lo despertara. Lo mismo al reanudar el
      // seguimiento tras explorar estando quieto. Dormir exige que
      // la referencia haya llegado a camTarget (épsilon ~11 cm: el
      // deslizamiento exponencial nunca llega exacto).
      const settled = !target || !marker || (
        navDisplayRef.current &&
        navDisplayRef.current.lat === target.lat &&
        navDisplayRef.current.lng === target.lng &&
        (!navFollowRef.current || (camTarget && navCameraRef.current &&
          !camMoved(camTarget, navCameraRef.current, 1e-6) &&
          !camMoved({ lat: map.current.getCenter()?.lat(), lng: map.current.getCenter()?.lng() }, navCameraRef.current)))
      );
      if (settled) {
        running = false;
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    schedule();
    return () => {
      cancelAnimationFrame(rafId);
      running = false;
      if (navLoopWakeRef.current === schedule) navLoopWakeRef.current = null;
    };
  }, [ok, mapReady, navActive]);

  // Giro del mapa con el rumbo en navegación (30 nov 2026, Jonathan:
  // que el mapa gire como Google Maps): en mapa vectorial,
  // `setHeading` gira el mapa para que hacia donde vas quede arriba;
  // la flecha apunta arriba y la brújula marca el norte. El objetivo
  // es el rumbo unificado (o 0 con norte arriba, por el tap en la
  // brújula); al salir de navegación el objetivo es 0 y el mapa
  // vuelve al norte con la misma transición suave. Suavizado por el
  // camino corto (smoothMapHeading, máx 20° por paso y zona muerta de
  // 4°) en un intervalo de 60 ms: el giro llega a su objetivo aunque
  // el rumbo no cambie (quieto), sin dar vueltas completas ni
  // temblar. Sin mapa vectorial (raster, sin mapId) no se llama a
  // setHeading y la navegación queda con el norte arriba.
  useEffect(() => {
    if (!ok || !map.current) return;
    if (!isVectorMap(map.current)) return;
    const target = navActive
      ? (navNorthUp ? 0 : (Number.isFinite(navHeading) ? navHeading : lastNavHeading.current))
      : 0;
    const tick = () => {
      const m = map.current;
      if (!m) return;
      const cur = Number.isFinite(m.getHeading?.()) ? m.getHeading() : 0;
      const next = smoothMapHeading(cur, target);
      if (next !== cur) m.setHeading(next);
      applyMapHeading(next);
      if (Math.abs(headingDelta(next, target)) <= NAV_MAP_HEADING_DEAD_ZONE_DEG) {
        if (next !== target) {
          m.setHeading(target);
          applyMapHeading(target);
        }
        clearInterval(id);
      }
    };
    // El intervalo se crea ANTES del primer tick (2 dic 2026,
    // Jonathan: el mapa no giraba): el tick llama a clearInterval(id)
    // al llegar al objetivo, y con el orden viejo (tick() antes de
    // crear el intervalo) ese primer tick síncrono lanzaba
    // ReferenceError si el mapa ya estaba en el objetivo — p. ej. con
    // cada cambio pequeño de rumbo caminando recto, o con cada cambio
    // de rumbo en norte arriba — y el giro se quedaba congelado.
    const id = setInterval(tick, 60);
    tick();
    return () => clearInterval(id);
  }, [ok, mapReady, navActive, navHeading, navNorthUp]);

  // Al iniciar la navegación el seguimiento arranca encendido
  // (aunque en la navegación anterior se hubiera quedado explorando)
  // y el mapa vuelve a girar al rumbo (aunque antes se hubiera puesto
  // norte arriba con la brújula). El zoom 18 se pone UNA sola vez
  // aquí (2 dic 2026, Jonathan: zoom libre en navegación): antes lo
  // ponía cada fix de GPS y el pellizco para alejar se revertía solo.
  useEffect(() => {
    if (navActive) {
      navFollowRef.current = true; navLoopWakeRef.current?.();
      if (navResumeTimerRef.current) clearTimeout(navResumeTimerRef.current);
      setNavNorthUp(false);
      if (map.current) {
        if (map.current.getZoom() < 18) {
          map.current.setZoom(18);
        }
        // Y la cámara va al usuario ANTES de que el zoom se vea
        // (11 dic 2026, Jonathan: se acercaba a un punto cualquiera
        // de la ruta): la vista previa encuadra todo el camino y su
        // centro es mitad de la ruta; acercar ahí dejaba el mapa
        // zoom 18 en un lugar random sin la flecha. El origen de la
        // navegación es la posición del usuario al iniciar; sin él
        // no se toca el centro y el loop centra con el primer fix.
        const start = navPosition || navOrigin || userLocation;
        if (start?.lat && start?.lng) {
          const dest = navCameraTarget(map.current, ref.current, start.lat, start.lng);
          navCameraRef.current = dest;
          map.current.setCenter(dest);
        }
      }
    }
    // Solo al encender la navegación: navPosition/navOrigin/
    // userLocation se leen de ese render (el origen llega en el
    // mismo lote que navActive), no se re-centra en cada fix.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navActive]);

  // Pausar el seguimiento al mover el mapa a mano en navegación
  // (30 nov 2026, análisis de la sección): arrastrar entra en modo
  // «explorar» para mirar la ruta que viene. El zoom a mano NO pausa
  // el seguimiento (2 dic 2026, Jonathan: poder alejar sin candado):
  // antes un cambio de zoom pausaba el seguimiento 15 s y la cámara
  // dejaba de ajustarse aunque ya se estuviera moviendo; ahora el
  // zoom es libre y el seguimiento sigue centrando en el usuario
  // con el zoom que él eligió. La brújula (recenterOnUser) reanuda
  // el seguimiento tras arrastrar, y también se reanuda solo tras
  // 15 s sin tocar el mapa.
  useEffect(() => {
    if (!ok || !map.current) return;
    // Arrastrar cancela el vuelo al pin (14 dic 2026): si no, la
    // animación rAF seguiría peleando con la mano del usuario.
    const onDrag = () => {
      cancelFlyToLocation();
      // Si «Mi ubicación» espera el fix fresco, este arrastre es el
      // usuario explorando: el refinado no debe robarle la cámara.
      if (locateAttemptRef.current) locateAttemptRef.current.interacted = true;
      if (navActiveRef.current) pauseNavFollow();
    };
    const dragListener = map.current.addListener('dragstart', onDrag);
    return () => {
      dragListener.remove();
      if (navResumeTimerRef.current) clearTimeout(navResumeTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok, mapReady]);

  useEffect(() => {
    if (!ok || !ref.current) return;

    // No crear el mapa con el contenedor sin tamaño (13 dic 2026,
    // mapa en negro / una esquina de teselas): el canvas WebGL nace
    // con ese tamaño y el resto queda en el fondo oscuro aunque el
    // contenedor crezca después. El ResizeObserver despierta este
    // efecto (containerSized) en cuanto haya tamaño real. Sin
    // ResizeObserver no se guarda nada: se crea como siempre.
    if (!map.current && typeof ResizeObserver !== "undefined"
      && !mapContainerHasSize(ref.current.clientWidth, ref.current.clientHeight)) return;

    // Init map once
    if (!map.current) {
      // MAPA-R7: el constructor no tenía manejo de error — un Map ID
      // inválido o un estilo en la nube roto dejaba el mapa en gris
      // sin aviso. Si la creación falla, se marca el error y no se
      // intenta usar la instancia.
      try {
        map.current = new window.google.maps.Map(ref.current, {
          center: camera?.current?.center || cityCenter || { lat: 21.5042, lng: -104.8944 },
          zoom: camera?.current?.zoom ?? 13,
        // Custom dark colors retain the same POI filtering as the light map.
        // Con mapId el mapa es vectorial y estos `styles` se ignoran:
        // la paleta la manda el estilo en la nube del Map ID (claro y
        // oscuro); se dejan como respaldo para el caso raster (sin
        // mapId). El `colorScheme` elige la variante del Map ID: en
        // oscuro, la oscura de la nube; en claro, la clara.
        colorScheme: dark ? 'DARK' : 'LIGHT',
        backgroundColor: dark ? "#18181B" : "#F4F4F5",
        disableDefaultUI: true,
        zoomControl: false,
        gestureHandling: "greedy",
        tilt: 45,
        // El mapId va en los dos modos (30 nov 2026, Jonathan: giro en
        // modo oscuro): antes en oscuro no se pasaba y el mapa era
        // raster, así que `setHeading` no hacía nada. El tema ya no
        // recrea el mapa SOLO al cambiar de tema (14 dic 2026, ver
        // ThemedGMap): colorScheme es de solo-inicialización en la
        // API de Google y setOptions no lo cambia.
        mapId: import.meta.env.VITE_GMAPS_MAP_ID || undefined, // Required for WebGL Vector Maps
        maxZoom: 18,
        minZoom: 10,
        styles: buildMapStyles(dark),
      });
      map.current._hasCentered = Boolean(camera?.current?.center);
      infoWin.current = new window.google.maps.InfoWindow();
      setMapReady(true);
      attachWebglRecovery();

      // Vigilancia de la primera carga de teselas (13 dic 2026, mapa
      // en negro): si 'tilesloaded' no llega en el plazo, se
      // re-piden con refreshMapTiles (tope de intentos en
      // lib/mapTilesRecovery.js; sin conexión, el listener 'online'
      // refresca al volver). Antes nadie comprobaba que las teselas
      // hubieran llegado: si la primera carga fallaba, el fondo
      // oscuro se quedaba con los pines flotando.
      tilesLoadedRef.current = false;
      tilesWatchdogAttemptsRef.current = 0;
      window.google.maps.event.addListenerOnce(map.current, 'tilesloaded', () => {
        tilesLoadedRef.current = true;
        if (tilesWatchdogTimerRef.current) clearTimeout(tilesWatchdogTimerRef.current);
        tilesWatchdogTimerRef.current = null;
        attachWebglRecovery();
      });
      const armTilesWatchdog = () => {
        if (tilesWatchdogTimerRef.current) clearTimeout(tilesWatchdogTimerRef.current);
        tilesWatchdogTimerRef.current = setTimeout(() => {
          tilesWatchdogTimerRef.current = null;
          if (!tilesWatchdogShouldRetry({
            tilesLoaded: tilesLoadedRef.current,
            attempts: tilesWatchdogAttemptsRef.current,
            documentHidden: typeof document !== "undefined" && document.hidden,
          })) return;
          tilesWatchdogAttemptsRef.current += 1;
          attachWebglRecovery();
          refreshMapTiles();
          armTilesWatchdog();
        }, TILES_WATCHDOG_MS);
      };
      armTilesWatchdog();

      window.google.maps.event.addListener(map.current, 'idle', () => {
        const center=map.current?.getCenter();
        if(center && camera) camera.current={center:{lat:center.lat(),lng:center.lng()},zoom:map.current.getZoom()};
        // Sin fetch por bounds: la ciudad completa ya está precargada
        // (loadCityPins) y el mapa filtra en local. Antes cada 'idle'
        // —también el zoom suave de flyToLocation, un setZoom cada 80 ms—
        // pedía al servidor y cada respuesta re-disparaba este efecto.
      });
      } catch (e) {
        console.warn('No se pudo crear el mapa', e);
        map.current = null;
        setMapError(true);
      }
    }

    // Diff logic will handle marker updates automatically, 
    // avoiding unnecessary cluster recalculations and bouncy animations.

    // Custom HTML Marker class for rich markers without mapId
    class HTMLMarker extends window.google.maps.OverlayView {
      constructor(position, content, title, zIndex, onClick) {
        super();
        this.position = position;
        this.content = content;
        this.onMarkerClick = onClick;
        this.div = document.createElement("div");
        this.div.style.position = "absolute";
        this.div.style.cursor = "pointer";
        // Sin el guard, un título ausente queda como el texto "undefined"
        // en el tooltip del pin (así salían los pines de evento).
        this.div.title = title || "";
        this.div.style.zIndex = zIndex;
        
        this.div.appendChild(this.content);
        this.div.addEventListener("click", (e) => {
          e.stopPropagation();
          if (this.onMarkerClick) this.onMarkerClick();
        });
      }
      onAdd() {
        this._justAdded = true;
        this.getPanes().overlayMouseTarget.appendChild(this.div);
      }
      draw() {
        const pos = this.getProjection().fromLatLngToDivPixel(this.position);
        if (pos) {
          // Posición en píxeles enteros y sin reescribir si no cambió
          // (14 dic 2026, parpadeo al acercarse a un pin): draw()
          // corre en cada frame del vuelo para cada pin visible;
          // escribir left/top con decimales obligaba a repintar
          // sombras y filtros (drop-shadow/text-shadow) en posiciones
          // subpíxel distintas cada frame —brillo tembloroso— y a
          // recalcular layout de decenas de divs por frame, lo que
          // también hacía parpadear los botones sobre el mapa.
          const x = Math.round(pos.x);
          const y = Math.round(pos.y);
          if (this._drawnX !== x || this._drawnY !== y) {
            this._drawnX = x;
            this._drawnY = y;
            this.div.style.left = x + "px";
            this.div.style.top = y + "px";
          }

          if (this.lastClusterPosition && this._justAdded) {
            const oldPos = this.getProjection().fromLatLngToDivPixel(this.lastClusterPosition);
            if (oldPos) {
              const dx = oldPos.x - pos.x;
              const dy = oldPos.y - pos.y;
              // Salida desde el grupo con easing (se conserva): nace
              // desplazado y desliza a su sitio. Sin reflow forzado
              // por pin (void offsetWidth): con decenas de pines
              // saliendo a la vez era una ráfaga de layouts síncronos
              // en pleno vuelo; un rAF compartido arranca la
              // transición en el siguiente frame igual de bien.
              this.div.style.transition = "none";
              this.div.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
              const div = this.div;
              requestAnimationFrame(() => {
                div.style.transition = "transform 0.4s cubic-bezier(0.25, 1, 0.5, 1)";
                div.style.transform = "translate(-50%, -50%)";
              });
            } else {
              this.div.style.transform = "translate(-50%, -50%)";
            }
            this.lastClusterPosition = null;
            this._justAdded = false;
          } else {
            if (!this.div.style.transition) {
              this.div.style.transform = "translate(-50%, -50%)";
            }
            this._justAdded = false;
          }
        }
      }
      onRemove() {
        if (this.div.parentNode) this.div.parentNode.removeChild(this.div);
      }
      getPosition() { return this.position; }
      getVisible() { return true; }
    }

    // Al cambiar de ciudad, soltar el caché de marcadores: si no,
    // crece con cada ciudad visitada (los marcadores viejos quedan en
    // memoria aunque ya no estén en el mapa). El caché queda solo con
    // los marcadores de la ciudad activa.
    if (prevCityKey.current !== cityKey) {
      markerCache.current.clear();
      prevCityKey.current = cityKey;
    }

    const newPins = [];

    // Sin selección no hay pin de destino: se limpia antes de los
    // bucles y se vuelve a marcar abajo si `selected` coincide con
    // un negocio o un evento.
    selectedPinRef.current = null;

    businesses.forEach(biz => {
      if (!biz.lat || !biz.lng) return;
      const sel = selected?.id === biz.id;
      const cacheKey = "pin_" + biz.id;

      let m = markerCache.current.get(cacheKey);

      if (!m) {
        const emoji = bizEmoji(biz, categories.find(c => c.id === biz.category)?.icon);

        // Dispersión Automática (Jittering) basada en el ID para evitar empalmes perfectos
        const strId = String(biz.id);
        const hash = (strId.charCodeAt(0) || 0) + (strId.charCodeAt(strId.length - 1) || 0) + strId.length;
        const offsetLat = ((hash % 10) - 5) * 0.00004; // ~4 metros max offset
        const offsetLng = (((hash * 3) % 10) - 5) * 0.00004;

        const isPremiumLogo = (["premium", "elite", "fideliza", "destacado", "pro"].includes(biz.plan)) && biz.logo_url;
        const size = isPremiumLogo ? (sel ? 38 : 30) : (sel ? 44 : 36);
        const content = document.createElement("div");
        content.style.width = `${size}px`;
        content.style.height = `${size}px`;
        content.style.display = "flex";
        content.style.alignItems = "center";
        content.style.justifyContent = "center";
        content.style.transition = "transform 0.2s ease, width 0.2s ease, height 0.2s ease, border-color 0.2s ease, font-size 0.2s ease";

        if (isPremiumLogo) {
          content.style.borderRadius = "50%";
          content.style.boxShadow = "0 3px 6px rgba(0,0,0,0.4)";
          content.style.background = "#fff";
          content.style.border = sel ? "2px solid #3B82F6" : "1px solid #E4E4E7";
          content.style.position = "relative";
          
          const spinner = document.createElement("div");
          spinner.style.position = "absolute";
          spinner.style.inset = "0";
          spinner.style.display = "flex";
          spinner.style.alignItems = "center";
          spinner.style.justifyContent = "center";
          spinner.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" stroke-width="3" stroke-linecap="round"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="1s" repeatCount="indefinite"/></path></svg>`;
          content.appendChild(spinner);
          // Spinner con fin (13 dic 2026, auditoría de animaciones):
          // si la imagen cuelga, no rota para siempre.
          setTimeout(() => { if (spinner.parentNode) spinner.parentNode.removeChild(spinner); }, 8000);
          
          const img = document.createElement("img");
          img.src = getThumbUrl(biz.logo_url, 100, 100);
          img.style.width = "100%";
          img.style.height = "100%";
          img.style.objectFit = "cover";
          img.style.borderRadius = "50%";
          img.style.padding = "1px";
          img.style.boxSizing = "border-box";
          img.style.opacity = "0"; // oculto hasta que cargue
          img.style.transition = "opacity 0.2s";
          
          img.onload = () => {
            if (spinner.parentNode) spinner.parentNode.removeChild(spinner);
            img.style.opacity = "1";
          };
          // Logo ya en caché del navegador (14 dic 2026, parpadeo del
          // mapa): sin esto el pin nacía con spinner y logo invisible
          // al menos un frame aunque la imagen ya estuviera en el
          // teléfono; con decenas de pines premium se veía como un
          // parpadeo de rueditas al entrar o al llegar la ciudad
          // completa. En caché pinta directo, sin spinner.
          if (img.complete && img.naturalWidth > 0) {
            if (spinner.parentNode) spinner.parentNode.removeChild(spinner);
            img.style.transition = "none";
            img.style.opacity = "1";
          }
          
          img.onerror = () => {
            if (spinner.parentNode) spinner.parentNode.removeChild(spinner);
            img.style.display = "none";
            const fallback = document.createElement("div");
            fallback.innerText = "📍";
            fallback.style.fontSize = "16px";
            fallback.style.lineHeight = "1";
            content.appendChild(fallback);
          };
          
          content.appendChild(img);
        } else {
          // La categoría «Puntos de interés» (lugares) muestra 🏛️ como las
          // demás categorías: el override va antes de iconFile porque el
          // archivo de la categoría (lugar.svg) taparía el emoji.
          const emojiVal = bizEmoji(biz, categories.find(c => c.id === biz.category)?.icon);
          const cleanEmoji = typeof emojiVal === 'string' ? emojiVal.trim() : emojiVal;
          const isImg = typeof cleanEmoji === 'string' && (cleanEmoji.toLowerCase().endsWith('.svg') || cleanEmoji.toLowerCase().endsWith('.png'));

          if (isImg) {
            const img = document.createElement("img");
            img.src = `/${cleanEmoji}`;
            img.style.width = `${sel ? 28 : 22}px`;
            img.style.height = `${sel ? 28 : 22}px`;
            img.style.objectFit = "contain";
            img.style.filter = "drop-shadow(0 3px 6px rgba(0,0,0,0.4))";
            content.appendChild(img);
          } else {
            content.innerText = cleanEmoji;
            content.style.fontSize = `${sel ? 28 : 22}px`;
            content.style.textShadow = "0 3px 6px rgba(0,0,0,0.4)";
          }
        }

        // 2. Animación de rebote (pulse) para los eventos del día
        const isEvent = biz.type === 'event' || biz.category === 'eventos' || biz.event_category;
        if (isEvent && biz.date) {
          try {
            // Fecha LOCAL (MAPA-NN3, tanda 2): con toISOString (UTC),
            // de 18:00 a 24:00 hora local un evento de mañana ganaba
            // el pulso y uno de hoy lo perdía; el filtro de pines ya
            // usa fecha local (todayObj).
            const nowStr = getLocalIsoDate(); // YYYY-MM-DD
            if (biz.date === nowStr || biz.date <= nowStr && (biz.end_date && biz.end_date >= nowStr)) {
              content.classList.add("gmap-event-pulse");
            }
          } catch (e) { console.error(e); }
        }

        m = new HTMLMarker(
          new window.google.maps.LatLng(parseFloat(biz.lat) + offsetLat, parseFloat(biz.lng) + offsetLng),
          content,
          biz.name,
          sel ? 999 : 1,
          () => {
            onPinRef.current?.(biz);
          }
        );
        markerCache.current.set(cacheKey, m);
      } else {
        // Asegurar que el zIndex se mantiene correcto aunque reciclemos
        m.div.style.zIndex = sel ? 999 : 1;
        // Solo para estar seguros de llamar a la última función onPin
        // (N-R2, 3 dic 2026): se lee por ref, así el cierre no se
        // congela aunque el memo salte renders.
        m.onMarkerClick = () => {
          onPinRef.current?.(biz);
        };
      }

      // El pin del destino en navegación: se queda solo en el mapa
      // cuando se ocultan los demás (efecto de abajo).
      if (sel) selectedPinRef.current = m;
      
      newPins.push(m);
    });

    // Tope de pines de fiesta animando (13 dic 2026, auditoría de
    // animaciones): el latido se queda, pero no en decenas de pines
    // a la vez repintando sombra cada frame.
    let partyPinsAnimando = 0;
    // PINES DE EVENTOS: SOLO EL DÍA DEL EVENTO (13 dic 2026,
    // Jonathan: «los eventos en el mapa solo quiero que salgan el día
    // del evento para no saturar con eso»). Antes salían hoy y hasta
    // 4 días antes. El «hoy» es el de la zona horaria de la ciudad
    // del evento, no el del dispositivo; se cachea por zona para no
    // formatear la fecha por cada evento. Un evento de varios días
    // sale cada día en curso y un recurrente solo su día de
    // ocurrencia (isEventPinVisible → eventCoversDay).
    const todayByTimeZone = new Map();
    const eventTodayStr = (ev) => {
      const timeZone = eventCityTimeZone(ev, cities);
      if (!todayByTimeZone.has(timeZone)) {
        todayByTimeZone.set(timeZone, eventCalendarDay(Date.now(), timeZone));
      }
      return todayByTimeZone.get(timeZone);
    };

    events.forEach(ev => {
      if (!isEventPinVisible(ev, eventTodayStr(ev))) return;
      const cacheKey = "event_" + ev.id;
      let m = markerCache.current.get(cacheKey);

      if (!m) {
        const size = 46;
        const content = document.createElement("div");
        content.style.width = `${size}px`;
        content.style.height = `${size}px`;
        content.style.display = "flex";
        content.style.alignItems = "center";
        content.style.justifyContent = "center";
        content.style.transition = "transform 0.2s ease";
        content.style.borderRadius = "50%";
        content.style.boxShadow = "0 4px 16px rgba(0, 0, 0, 0.6)";
        content.style.background = "#000";
        content.style.border = "3px solid #fff";
        content.style.position = "relative";
        content.style.zIndex = "999";
        content.className = partyPinsAnimando < 12 ? "party-pin" : ""; partyPinsAnimando += 1;
        
        // El emoji de fiesta
        const eDiv = document.createElement("div");
        eDiv.textContent = "🎉";
        eDiv.style.fontSize = "22px";
        eDiv.style.lineHeight = "1";
        eDiv.style.transform = "translateY(-1px)";
        content.appendChild(eDiv);

        content.addEventListener("click", () => {
          if (!onPinRef.current) return;
          onPinRef.current({ ...ev, _isEvent: true });
        });

        m = new HTMLMarker(new window.google.maps.LatLng(ev.lat, ev.lng), content, ev.title);
        markerCache.current.set(cacheKey, m);
      }
      
      // Update active state based on selected
      const sel = selected?.id === ev.id;
      m.content.style.border = sel ? "4px solid #FCD34D" : "3px solid #fff";
      m.content.style.transform = sel ? "scale(1.15)" : "scale(1)";

      // El pin del destino en navegación (igual que en negocios).
      if (sel) selectedPinRef.current = m;

      newPins.push(m);
    });
    
    const oldPinsSet = new Set(pins.current || []);
    const newPinsSet = new Set(newPins);
    
    const pinsToAdd = newPins.filter(p => !oldPinsSet.has(p));
    const pinsToRemove = (pins.current || []).filter(p => !newPinsSet.has(p));
    pinsToRemove.forEach(p => p.setMap(null));

    pins.current = newPins;

    // 3. Inicializar el MarkerClusterer oficial
    const renderer = {
      render: (cluster, stats, map) => {
        if (cluster.markers) {
          cluster.markers.forEach(m => {
            m.lastClusterPosition = cluster.position;
          });
        }

        // Reutilizar el círculo del grupo si ya existe uno igual
        // (misma posición y mismo conteo): evita crear el div y sus
        // estilos en cada fin de paneo y cada paso de zoom.
        const clusterKey = `${cluster.position.lat().toFixed(5)}|${cluster.position.lng().toFixed(5)}|${cluster.count}`;
        const cached = clusterContentCache.current.get(clusterKey);
        let content;
        if (cached) {
          cached.lastUsed = Date.now();
          content = cached.div;
        } else {
          content = document.createElement("div");
          content.style.width = "30px";
          content.style.height = "30px";
          content.style.backgroundColor = "rgba(24, 24, 27, 0.85)"; 
          content.style.color = "#fff";
          content.style.borderRadius = "50%";
          content.style.display = "flex";
          content.style.alignItems = "center";
          content.style.justifyContent = "center";
          content.style.fontSize = "13px";
          content.style.fontWeight = "800";
          content.style.border = "none";
          // Sin backdrop-filter (5 dic 2026, parpadeo al mover el mapa):
          // el círculo ya es rgba(15,23,42,0.85), casi opaco, así que
          // el blur no se nota; pero obligaba al compositor a
          // remuestrear el fondo del mapa en cada frame del paneo en
          // la GPU del teléfono. Sin él el círculo se ve igual.
          content.style.boxShadow = "0 4px 12px rgba(0,0,0,0.25)";
          content.innerText = String(cluster.count);
          clusterContentCache.current.set(clusterKey, { div: content, lastUsed: Date.now() });
          // Acotar la memoria: si hay más de 200 grupos guardados,
          // soltar los que llevan más tiempo sin usarse.
          if (clusterContentCache.current.size > 200) {
            const entries = [...clusterContentCache.current.entries()].sort((a, b) => a[1].lastUsed - b[1].lastUsed);
            for (const [key] of entries.slice(0, clusterContentCache.current.size - 150)) {
              clusterContentCache.current.delete(key);
            }
          }
        }

        return new HTMLMarker(cluster.position, content, `${cluster.count} lugares`, 100, () => {
          if (cluster.bounds) map.fitBounds(cluster.bounds, { padding: 50 });
        });
      }
    };

    if (clusterer.current) {
      clusterer.current.renderer = renderer;
      if (pinsToRemove.length > 0) {
        clusterer.current.removeMarkers(pinsToRemove, true);
      }
      if (pinsToAdd.length > 0) {
        if (navActiveRef.current) {
          // MAPA-N8 (tanda 2): un negocio genuinamente nuevo que llega
          // por revalidación en plena navegación NO se muestra: la
          // navegación es solo destino y flecha (#620). Se guarda en
          // hiddenNavPinsRef y vuelve al salir, como los demás. El pin
          // del destino sí se agrega (si llegara nuevo, es el destino).
          const heldBack = pinsToAdd.filter((p) => p !== selectedPinRef.current);
          const toAddNow = pinsToAdd.filter((p) => p === selectedPinRef.current);
          if (toAddNow.length > 0) clusterer.current.addMarkers(toAddNow, false);
          else if (pinsToRemove.length > 0) clusterer.current.render();
          if (heldBack.length > 0) hiddenNavPinsRef.current.push(...heldBack);
        } else {
          clusterer.current.addMarkers(pinsToAdd, false);
        }
      } else if (pinsToRemove.length > 0) {
        clusterer.current.render();
      }
    } else {
      clusterer.current = new MarkerClusterer({
        map: map.current,
        // En navegación el clusterer nace solo con el destino (MAPA-N8):
        // los demás pines los repone el efecto de ocultar al salir.
        markers: navActiveRef.current ? pins.current.filter((p) => p === selectedPinRef.current) : pins.current,
        renderer: renderer,
        // Agrupar solo desde 4 lugares juntos: con el mínimo de 2 el mapa
        // se veía vacío porque casi todo quedaba dentro de un grupo.
        algorithmOptions: { minPoints: 4 }
      });
      if (navActiveRef.current) {
        hiddenNavPinsRef.current.push(...pins.current.filter((p) => p !== selectedPinRef.current));
      }
    }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok, businesses, events, selected, containerSized]);

  // Vuelo al pin seleccionado, en efecto propio (14 dic 2026,
  // parpadeo al seleccionar): antes vivía al final del efecto de
  // pines, así que CADA re-corrida de ese efecto (llegan negocios o
  // eventos, se re-mide la tarjeta a los 500 ms, cambia el offset)
  // relanzaba panTo + zoom y el acercamiento parpadeaba y se
  // reiniciaba; incluso un refresco de datos devolvía la cámara al
  // pin aunque el usuario ya hubiera movido el mapa. Ahora solo se
  // vuela cuando cambia el pin o cuando el desplazamiento bajo la
  // tarjeta cambia de verdad (>24 px: la primera medida llega tras
  // el primer render, con offset viejo, y la corrección retoma el
  // vuelo desde la cámara actual sin salto). La ruta en vivo la
  // dibuja el efecto de ruta (abajo), solo a pantalla completa y con
  // GPS; aquí solo se acerca (mini mapa), hasta 15 si está lejos y
  // nunca alejando si ya está cerca. El pin queda centrado en el
  // espacio libre debajo de la tarjeta (pinCenterOffset, medido en
  // MapView; vale para incrustado y pantalla completa).
  const lastSelectionFlyRef = useRef(null);
  useEffect(() => {
    if (!ok || !map.current || showRoute) return;
    if (!selected?.lat || !selected?.lng) { lastSelectionFlyRef.current = null; return; }
    const key = `${selected.id ?? ""}|${selected.lat}|${selected.lng}`;
    const last = lastSelectionFlyRef.current;
    if (last?.key === key && Math.abs(last.offset - pinCenterOffset) <= 24) return;
    lastSelectionFlyRef.current = { key, offset: pinCenterOffset };
    flyToLocation(
      map.current,
      parseFloat(selected.lat),
      parseFloat(selected.lng),
      selectionZoom(map.current.getZoom()),
      pinCenterOffset,
    );
  }, [ok, mapReady, selected, showRoute, pinCenterOffset]);

  // Pines ocultos en navegación (6 dic 2026, Jonathan: más rápido y
  // limpio al manejar): al iniciar la navegación se ocultan TODOS los
  // pines menos el del destino y la flecha; al salir vuelven. La
  // línea de la ruta se queda (no es un pin) y en la vista previa
  // (antes de iniciar) los pines se quedan como hoy.
  // Cómo se esconde cada capa:
  // - Negocios, eventos y grupos: `removeMarkers` del clusterer con
  //   todos menos el destino (setMap(null) síncrono por marcador y
  //   re-cálculo de grupos, así que no quedan círculos huérfanos).
  //   Al salir se vuelven a agregar con `addMarkers` (el efecto de
  //   pines no los repone: siguen en `pins.current`, así que para su
  //   diff no son "nuevos").
  // - Servicios (gas/cajeros): setMap(null) uno a uno, salvo el que
  //   sea el destino (una gasolinera o un cajero también puede ser
  //   el destino de la ruta). Los que nacen en navegación ya vienen
  //   sin mapa (efecto de servicios) y se reponen al salir.
  // La flecha de navegación no se toca (efecto propio) y la ruta
  // tampoco (DirectionsRenderer con suppressMarkers). La restauración
  // es idempotente (solo repone lo que está fuera del mapa) porque el
  // efecto también corre cuando cambia `selected` fuera de navegación.
  useEffect(() => {
    if (!ok || !map.current) return;
    if (!navActive) {
      if (hiddenNavPinsRef.current.length > 0 && clusterer.current) {
        // MAPA-N8 (tanda 2): solo vuelven los pines que siguen en
        // pins.current; uno retenido en navegación y borrado de los
        // datos mientras tanto no se repone.
        const stillThere = hiddenNavPinsRef.current.filter((p) => pins.current.includes(p));
        if (stillThere.length > 0) clusterer.current.addMarkers(stillThere, false);
        hiddenNavPinsRef.current = [];
      }
      utilityPins.current.forEach((m) => {
        if (!m.getMap()) m.setMap(map.current);
      });
      return;
    }
    const toHide = navHiddenPins(pins.current, selectedPinRef.current);
    if (toHide.length > 0 && clusterer.current) {
      clusterer.current.removeMarkers(toHide, false);
    }
    hiddenNavPinsRef.current = toHide;
    utilityPins.current.forEach((m) => {
      if (isDestinationUtilityPin(m, selected)) return;
      m.setMap(null);
    });
  }, [ok, mapReady, navActive, selected]);

  // Centrado inicial en el usuario (30 nov 2026, análisis de la
  // sección): antes vivía dentro del efecto de pines y cada cambio de
  // `userLocation` re-corría el diff de marcadores y el clusterer con
  // cientos de pines. Solo se centra una vez, al llegar el primer GPS
  // y sin pin seleccionado. Con gate de ciudad (1 dic 2026, E-B): el
  // mismo gate del efecto de ciudad — si el GPS está lejos de la
  // ciudad activa (p. ej. GPS en Guadalajara con Barcelona activa y
  // GPS tardío, que llega después del montaje), NO se salta al GPS:
  // se centra en la ciudad elegida, o no se mueve si no hay centro.
  // El caso #490 sigue pasando: San Agustín está a ~16 km del centro
  // de Guadalajara, dentro de los 50 km del gate.
  useEffect(() => {
    if (!ok || !map.current) return;
    if (selected || map.current._hasCentered) return;
    if (!userLocation?.lat || !userLocation?.lng) return;
    map.current._hasCentered = true;
    if (isGpsNearActiveCity(userLocation, cityKey)) {
      map.current.panTo({ lat: userLocation.lat, lng: userLocation.lng });
      map.current.setZoom(14);
    } else if (cityCenter?.lat && cityCenter?.lng) {
      map.current.panTo(cityCenter);
      map.current.setZoom(13);
    }
  }, [ok, mapReady, userLocation, selected, cityKey, cityCenter]);

  // Ruta en vivo (M1, 29 nov 2026): solo a pantalla completa y con GPS.
  // Se dibuja SOLO por las calles con DirectionsService /
  // DirectionsRenderer (con el guarda: solo si las clases existen).
  // La #519 afirmó que esas clases se habían eliminado de la API weekly
  // (v3.66) y las cambió por la clase Route + una línea recta punteada
  // «aproximada»; esa afirmación era falsa (verificado en vivo 30 nov
  // 2026: el archivo weekly SÍ las exporta, el constructor solo avisa
  // deprecación por consola). La línea punteada se quitó por completo
  // el 30 nov 2026 (Jonathan: «Eso de la línea punteada quítalo, no es
  // necesario»): si Directions no existe o la ruta falla, NO se dibuja
  // ninguna línea, solo se acerca al pin.
  const onRouteInfoRef = useRef(onRouteInfo);
  onRouteInfoRef.current = onRouteInfo;
  const onRouteStatusRef = useRef(onRouteStatus);
  onRouteStatusRef.current = onRouteStatus;
  // N-R2 (3 dic 2026): el comparador del memo no puede comparar
  // `onPin`/`onRequestLocation` por identidad (la flecha de MapView
  // se recrea en cada render y rompería el memo), así que se leen
  // siempre por ref, como ya se hacía con onRouteInfoRef: el cierre
  // que guarda el marcador es siempre el último, aunque el memo
  // salte renders.
  const onPinRef = useRef(onPin);
  onPinRef.current = onPin;
  const onRequestLocationRef = useRef(onRequestLocation);
  onRequestLocationRef.current = onRequestLocation;
  // El origen fuera de navegación es la ubicación actual, pero NO va
  // en las dependencias (30 nov 2026, análisis de la sección): cada
  // cambio de `userLocation` (tocar «Mi ubicación») volvía a pedir la
  // ruta a Directions y reseteaba el avance de la navegación. El
  // booleano `hasUserLocation` sí va en las dependencias: al llegar el
  // primer GPS la ruta se pide; los cambios posteriores de posición
  // no la re-piden (el origen se lee del ref).
  const userLocationRef = useRef(userLocation);
  userLocationRef.current = userLocation;
  const routeRetryTimerRef = useRef(null);
  // El desplazamiento de la tarjeta en un ref, no en las dependencias:
  // la tarjeta crece al desplegar los pasos y cada cambio re-pediría
  // la ruta a Directions; el fallback solo lo lee cuando le toca.
  const pinCenterOffsetRef = useRef(pinCenterOffset);
  pinCenterOffsetRef.current = pinCenterOffset;
  useEffect(() => {
    // La línea vieja solo se quita cuando hay una nueva que ponerla
    // (R5, 1 dic 2026): antes se quitaba al inicio de cada
    // re-ejecución, así que en un recálculo fallido en navegación el
    // mapa quedaba sin línea aunque la ruta vieja siguiera valiendo.
    const clearOldRoute = () => {
      if (activeDirectionsRef.current) {
        activeDirectionsRef.current.setMap(null);
        activeDirectionsRef.current = null;
      }
      // Las bolitas a pie van con la ruta: sin ruta no quedan
      // bolitas huérfanas ni su intervalo corriendo.
      clearWalkingDots();
      lastRouteBoundsRef.current = null;
    };
    // Renderer de la petición en curso (aún sin ruta): si el efecto
    // se re-ejecuta o se desmonta antes de que responda, se quita del
    // mapa para no dejar renderers invisibles acumulados.
    let pendingRenderer = null;
    if (routeRetryTimerRef.current) {
      clearTimeout(routeRetryTimerRef.current);
      routeRetryTimerRef.current = null;
    }
    const mySeq = ++routeSeq.current;
    // Sin pin o sin pantalla completa no hay ruta que dibujar.
    if (!ok || !map.current || !showRoute || !selected?.lat || !selected?.lng) {
      clearOldRoute();
      onRouteInfoRef.current?.(null);
      onRouteStatusRef.current?.('idle');
      return;
    }
    const dest = { lat: parseFloat(selected.lat), lng: parseFloat(selected.lng) };
    // Origen de la ruta: en modo navegación es el origen de la
    // navegación (la posición al iniciar o al recalcular tras un
    // desvío), no la última posición del GPS global — si no, cada
    // actualización del GPS re-pediría la ruta. Fuera de navegación
    // es la ubicación actual, como siempre.
    const origin = navActive && Number.isFinite(navOrigin?.lat) && Number.isFinite(navOrigin?.lng)
      ? { lat: navOrigin.lat, lng: navOrigin.lng }
      : userLocationRef.current;
    // Sin GPS no hay origen: solo acercar al pin (como el mini mapa),
    // centrado en el espacio libre debajo de la tarjeta. En
    // navegación la ruta vieja se conserva (R5): el progreso por
    // proximidad y la llegada siguen con ella, y no se vuela al pin
    // (flyToLocation pausaba el seguimiento 15 s).
    if (!origin?.lat || !origin?.lng) {
      if (!navActive) {
        clearOldRoute();
        flyToLocation(map.current, dest.lat, dest.lng, selectionZoom(map.current.getZoom()), pinCenterOffsetRef.current);
        onRouteInfoRef.current?.(null);
      }
      onRouteStatusRef.current?.('idle');
      return;
    }
    // Sin las clases no hay ruta por calles: solo acercar al pin.
    const maps = window.google?.maps;
    if (!maps || typeof maps.DirectionsService !== 'function'
      || typeof maps.DirectionsRenderer !== 'function') {
      if (!navActive) {
        clearOldRoute();
        flyToLocation(map.current, dest.lat, dest.lng, selectionZoom(map.current.getZoom()), pinCenterOffsetRef.current);
        onRouteInfoRef.current?.(null);
      }
      onRouteStatusRef.current?.('error');
      return;
    }
    // En navegación la ruta vieja se conserva hasta que llegue la
    // nueva (R5 + E-A): no se vacía routeInfo ni se quita la línea,
    // así que el panel no se desmonta y el watch sigue calculando el
    // progreso por proximidad. Fuera de navegación sí se vacía, para
    // que la tarjeta muestre «Calculando ruta…».
    if (!navActive) {
      clearOldRoute();
      onRouteInfoRef.current?.(null);
    }
    onRouteStatusRef.current?.('loading');
    const requestRoute = (attempt) => {
      // Una petición más nueva ya tomó el relevo: no pedir otra.
      if (mySeq !== routeSeq.current) return;
      const directionsService = new maps.DirectionsService();
      // Azul claro en todos los modos y bolitas animadas a pie
      // (13 dic 2026, Jonathan). Las bolitas solo si el mapa trae
      // Polyline y SymbolPath para dibujarlas; si no, la ruta a pie
      // se queda sólida en azul claro, nunca invisible.
      const walkingDots = routeMode === 'WALKING'
        && typeof maps.Polyline === 'function'
        && maps.SymbolPath?.CIRCLE != null;
      const directionsRenderer = new maps.DirectionsRenderer({
        suppressMarkers: true,
        preserveViewport: true,
        polylineOptions: routePolylineOptions(routeMode, walkingDots),
      });
      directionsRenderer.setMap(map.current);
      pendingRenderer = directionsRenderer;
      directionsService.route(
        {
          origin: { lat: origin.lat, lng: origin.lng },
          destination: dest,
          travelMode: maps.TravelMode[routeMode] || maps.TravelMode.DRIVING,
          // Alternativas solo en transporte (5 dic 2026, propuesta 2):
          // Google devuelve hasta 3 rutas (tren, camión, Mi Macro) y
          // la tarjeta deja elegir entre ellas sin volver a pedir.
          provideRouteAlternatives: routeMode === 'TRANSIT',
        },
        (result, status) => {
          // Una petición más nueva ya tomó el relevo: no tocar su renderer.
          if (mySeq !== routeSeq.current) return;
          const leg = status === "OK" ? result?.routes?.[0]?.legs?.[0] : null;
          if (leg?.distance?.value != null && leg?.duration?.value != null) {
            // La línea vieja se quita solo ahora que la nueva ya
            // está: mientras se recalculaba en navegación, la vieja
            // seguía visible (R5).
            if (activeDirectionsRef.current && activeDirectionsRef.current !== directionsRenderer) {
              activeDirectionsRef.current.setMap(null);
            }
            activeDirectionsRef.current = directionsRenderer;
            directionsRenderer.setDirections(result);
            // Bolitas a pie sobre la geometría de la ruta nueva
            // (13 dic 2026): se reemplazan junto con la línea, así
            // en un recálculo las viejas aguantan hasta que llega la
            // ruta nueva (R5) y en otro modo desaparecen. Si la
            // geometría no alcanza para dibujarlas, la línea sólida
            // azul claro vuelve (nunca ruta invisible).
            clearWalkingDots();
            if (walkingDots) {
              // Geometría detallada de los pasos, no el
              // overview_path simplificado (14 dic 2026: con el
              // overview las bolitas cruzaban entre las casas).
              const path = walkingRoutePath(leg, result.routes?.[0]?.overview_path);
              if (path.length > 1) {
                const dotsLine = new maps.Polyline({
                  path,
                  // Segmentos rectos entre puntos densos de calle,
                  // como la línea del DirectionsRenderer; geodesic
                  // curvaría cada tramo fuera de la calle.
                  geodesic: false,
                  clickable: false,
                  strokeOpacity: 0,
                  icons: walkingDotsIcons(0, maps.SymbolPath.CIRCLE),
                  zIndex: 60,
                });
                dotsLine.setMap(map.current);
                startWalkingDots(dotsLine, maps.SymbolPath.CIRCLE);
              } else {
                directionsRenderer.setOptions({
                  polylineOptions: routePolylineOptions(routeMode, false),
                });
              }
            }
            // Transporte (5 dic 2026, propuesta 2): los pasos llevan
            // el detalle de cada tramo (línea, paradas, horas) y el
            // resumen trae pasaje, transbordos y llegada; las rutas
            // alternativas van en el mismo paquete para la sección
            // «Otras opciones». En los demás modos no hay nada de
            // esto: los pasos siguen como siempre.
            const isTransit = routeMode === 'TRANSIT';
            const routes = Array.isArray(result?.routes) ? result.routes : [];
            onRouteInfoRef.current?.({
              mode: routeMode,
              distanceMeters: leg.distance.value,
              durationSeconds: leg.duration.value,
              steps: parseRouteSteps(leg, isTransit),
              transit: isTransit ? parseTransitLeg(leg) : null,
              alternatives: isTransit ? routes.slice(0, 3).map((r) => {
                const altLeg = r?.legs?.[0];
                return {
                  distanceMeters: altLeg?.distance?.value ?? null,
                  durationSeconds: altLeg?.duration?.value ?? null,
                  steps: parseRouteSteps(altLeg, true),
                  transit: parseTransitLeg(altLeg),
                };
              }) : null,
              selectedAlt: 0,
            });
            onRouteStatusRef.current?.('ok');
            // Ajustar la cámara dejando hueco para la tarjeta del pin
            // (MAPA-R10, tanda 1: el hueco ya no es el 248 fijo, es el
            // borde inferior real de la tarjeta medido por MapView, y
            // abajo se suma la barra + safe-area). En modo navegación
            // NO se encuadra: la cámara la lleva el seguimiento del
            // usuario (efecto de navegación) y el fitBounds la
            // arrancaría de ahí.
            if (result.routes[0].bounds && map.current && !navActive) {
              lastRouteBoundsRef.current = result.routes[0].bounds;
              map.current.fitBounds(result.routes[0].bounds, routeFitPadding(pinCenterOffsetRef.current));
            }
          } else {
            // La ruta por calles falló: reintento silencioso 2 veces
            // (a 1,5 s y a 3 s); si sigue fallando, estado de error
            // para que la tarjeta deje de decir «Calculando ruta…»
            // (30 nov 2026, análisis de la sección). Sin botón
            // «Reintentar» visible: tocar una píldora de modo vuelve
            // a pedir la ruta.
            directionsRenderer.setMap(null);
            if (attempt < 2) {
              routeRetryTimerRef.current = setTimeout(() => requestRoute(attempt + 1), attempt === 0 ? 1500 : 3000);
              return;
            }
            // Sin servicio de transporte (MAPA-N9, tanda 2): en TRANSIT,
            // ZERO_RESULTS tras los reintentos es «no hay camiones o
            // trenes a esta hora», no un error genérico — la tarjeta lo
            // dice así en vez de la distancia en línea recta.
            const noTransitService = routeMode === "TRANSIT" && status === "ZERO_RESULTS";
            const failStatus = noTransitService ? "no-transit" : "error";
            // Recálculo fallido EN NAVEGACIÓN (R5, 1 dic 2026): la
            // navegación NO queda muerta. Se conserva la ruta vieja
            // —línea en el mapa y routeInfo— para que el progreso por
            // proximidad y la llegada sigan funcionando con ella; si
            // el usuario sigue fuera de ruta, el watch dispara otro
            // navRecalcSeq y se vuelve a pedir (con sus 2 reintentos
            // silenciosos). Sin flyToLocation: su setZoom pausaba el
            // seguimiento 15 s. Fuera de navegación, como antes:
            // ninguna línea, solo acercar al pin.
            if (navActive) {
              onRouteStatusRef.current?.(failStatus);
              return;
            }
            // La ruta por calles falló: ninguna línea, solo acercar al pin,
            // centrado en el espacio libre debajo de la tarjeta.
            clearOldRoute();
            if (map.current) flyToLocation(map.current, dest.lat, dest.lng, selectionZoom(map.current.getZoom()), pinCenterOffsetRef.current);
            onRouteInfoRef.current?.(null);
            onRouteStatusRef.current?.(failStatus);
          }
        }
      );
    };
    requestRoute(0);
    return () => {
      if (routeRetryTimerRef.current) {
        clearTimeout(routeRetryTimerRef.current);
        routeRetryTimerRef.current = null;
      }
      // La petición en curso (aún sin ruta) se quita del mapa: si
      // llegó a éxito ya es la activa y no se toca.
      if (pendingRenderer && pendingRenderer !== activeDirectionsRef.current) {
        pendingRenderer.setMap(null);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok, mapReady, showRoute, selected, hasUserLocation, routeMode, navActive, navOrigin, navRecalcSeq]);

  // Re-encuadrar la ruta cuando cambia la altura medida de la tarjeta
  // (MAPA-R10, tanda 1): la tarjeta crece al desplegar los pasos o al
  // entrar a pantalla completa y el fitBounds inicial se hizo con la
  // altura vieja; sin esto el borde superior de la ruta quedaba detrás
  // de la tarjeta crecida. No re-pide la ruta: reusa los bounds de la
  // ruta activa. En navegación no se toca (la cámara la lleva el
  // seguimiento).
  useEffect(() => {
    if (!ok || !map.current || navActive || !showRoute) return;
    const bounds = lastRouteBoundsRef.current;
    if (!bounds || !pinCenterOffset) return;
    try {
      map.current.fitBounds(bounds, routeFitPadding(pinCenterOffset));
    } catch { /* mapa no listo: el próximo fitBounds lo cubre */ }
  }, [ok, pinCenterOffset, navActive, showRoute]);

  // Cambio de alternativa en transporte (5 dic 2026, propuesta 2):
  // el renderer ya tiene todas las rutas del resultado; cambiar de
  // alternativa solo mueve el índice, sin volver a pedir la ruta.
  // MapView cambia además su routeInfo con los datos de esa
  // alternativa (ya los tiene en routeInfo.alternatives).
  useEffect(() => {
    const renderer = activeDirectionsRef.current;
    if (!renderer || typeof renderer.setRouteIndex !== 'function') return;
    try {
      renderer.setRouteIndex(routeAltIndex || 0);
    } catch {
      // Índice fuera de rango (la ruta nueva trae menos
      // alternativas): se queda la 0, que es la que pinta.
    }
  }, [routeAltIndex]);

  // Líneas de tren/metro en el mapa (5 dic 2026, Jonathan: «Líneas
  // de tren en el mapa», propuesta 2 de transporte):
  // google.maps.TransitLayer es parte de la carga del mapa, sin
  // costo extra ni API nueva. Solo con el modo Transporte activo y
  // a pantalla completa; con los otros modos se apaga. El guarda es
  // el mismo que el de Directions: solo si la clase existe.
  const transitLayerRef = useRef(null);
  useEffect(() => {
    if (!ok || !map.current) return;
    const maps = window.google?.maps;
    if (!maps || typeof maps.TransitLayer !== 'function') return;
    if (!transitLayerRef.current) transitLayerRef.current = new maps.TransitLayer();
    transitLayerRef.current.setMap(routeMode === 'TRANSIT' && showRoute ? map.current : null);
    return () => {
      transitLayerRef.current?.setMap(null);
    };
  }, [ok, mapReady, showRoute, routeMode]);

  // Recentrar cuando cambia la ciudad. Antes el mapa arrancaba siempre en
  // Tepic porque la cámara guardada conservaba el centro anterior y nada
  // lo movía a la ciudad activa. En la primera carga con GPS, el GPS manda
  // (si está cerca de la ciudad activa; si está lejos, manda la ciudad).
  const lastCenteredCity = useRef(null);
  // Centro que se aplicó la última vez (MAPA-R13, tanda 3): si el primer
  // montaje centró en el fallback de Tepic porque la ciudad no tiene
  // coords y aún no había pines, al llegar los pines se corrige una vez
  // al centroide real. Si el centro aplicado ya era real, no se toca.
  const lastAppliedCenter = useRef(null);
  useEffect(() => {
    if (!map.current || !cityCenter) return;
    if (lastCenteredCity.current === cityKey) {
      // Misma ciudad, centro nuevo: llegaron los pines después del primer
      // montaje. Solo se corrige el caso fallback → real, sin tocar el
      // zoom (el usuario ya pudo acercar o alejar) y respetando el GPS:
      // si está cerca de la ciudad activa, el mapa se queda donde está.
      if (shouldRecenterOnPinsArrival(lastAppliedCenter.current, cityCenter)) {
        if (userLocation?.lat && userLocation?.lng && isGpsNearActiveCity(userLocation, cityKey)) return;
        map.current.panTo(cityCenter);
        lastAppliedCenter.current = cityCenter;
      }
      return;
    }
    const firstRun = lastCenteredCity.current === null;
    lastCenteredCity.current = cityKey;
    // Solo si el GPS está cerca de la ciudad activa (1 dic 2026, Villa
    // Ganz en Barcelona: con Barcelona activa y el GPS en Guadalajara,
    // el mapa se quedaba en Guadalajara porque el primer montaje
    // consumía el guard sin centrar nunca en la ciudad elegida). Si el
    // GPS está lejos de la ciudad activa, se centra en la ciudad.
    if (firstRun && userLocation?.lat && userLocation?.lng && isGpsNearActiveCity(userLocation, cityKey)) return;
    map.current.panTo(cityCenter);
    map.current.setZoom(13);
    lastAppliedCenter.current = cityCenter;
  }, [cityCenter, cityKey, userLocation]);

  // Recentrar en navegación (30 nov 2026, Jonathan: la brújula no se
  // podía pulsar): el seguimiento ya centra en cada fix del GPS, pero
  // si el usuario movió el mapa a mano (o está quieto, sin fixes
  // nuevos) el tap en la brújula lo vuelve a centrar ahora mismo a
  // zoom 18, y el seguimiento sigue solo en el siguiente fix.
  // Brújula en navegación (6 dic 2026, Jonathan: el mapa no giraba
  // aunque el giro ya existía): el tap en la brújula recentra y
  // DEVUELVE el mapa al giro con el rumbo — ya NO alterna el modo.
  // Antes cada tap alternaba norte arriba / girado (2 dic 2026,
  // «como Google Maps»), así que tocar la brújula para recentrarse
  // dejaba el mapa en norte arriba para el resto del viaje sin que
  // se notara: la ruta iba hacia abajo y solo la flecha giraba. El
  // norte arriba sigue siendo explícito: mantener pulsada la brújula
  // 600 ms (toggleNorthUp); el botón muestra «N» mientras está
  // activo. La brújula reanuda el seguimiento (30 nov 2026,
  // análisis de la sección): si el usuario estaba explorando el
  // mapa, vuelve a centrarlo en él a zoom 18 y el seguimiento sigue
  // solo. En navegación la flecha queda al 60% del alto
  // (navCameraTarget), no al centro.
  // MAPA-M9 (tanda 2): la rama no-navegación (panTo) era muerta —
  // MapCompass solo llama a onRecenter en navMode — y se borró; la
  // función solo se alcanza navegando.
  const recenterOnUser = (opts) => {
    const pos = navPosition || userLocation;
    if (!map.current || !pos?.lat || !pos?.lng) return;
    navFollowRef.current = true; navLoopWakeRef.current?.();
    if (navResumeTimerRef.current) clearTimeout(navResumeTimerRef.current);
    if (navActiveRef.current) {
      // Volver al giro con el rumbo (norte arriba = false): el tap
      // es para recentrarse, no para cambiar de modo. Con keepNorthUp
      // (MAPA-N10: la pulsación larga recentra ADEMÁS de alternar el
      // norte arriba) no se toca el modo.
      if (!opts?.keepNorthUp) setNavNorthUp(false);
      // Sin panTo: el loop rAF desliza la cámara hasta la flecha
      // (1 dic 2026, sin jaloneos). Un panTo aquí pelearía con el
      // setCenter por frame del loop y el recentrado saltaría.
    }
    // El tap en la brújula sí recentra a zoom 18 a propósito (acción
    // explícita del usuario, no el seguimiento): vuelve a centrarlo
    // en él a zoom 18 y el seguimiento sigue solo.
    map.current.setZoom(18);
    // Recarga de mosaicos tras el giro y el cambio de zoom (2 dic
    // 2026, Jonathan: huecos blancos tras tocar la brújula): el giro
    // expone zonas nuevas y si sus mosaicos fallan (sin conexión o
    // lentos) el renderizador no los reintenta una vez la cámara
    // converge.
    refreshMapTiles();
  };

  // «Mi ubicación» instantáneo (15 dic 2026, Jonathan: el botón
  // tarda). Antes solo volaba en el callback del fix fresco de alta
  // precisión: la cámara esperaba al GPS (hasta 10 s) aunque la
  // última ubicación ya estuviera pintada. Ahora vuela AL INSTANTE
  // a la última conocida (memoria; respaldo `cg_coords` sin TTL,
  // la misma que pinta el punto al abrir) con el vuelo suave de
  // siempre, pide el fix fresco en paralelo —ese tap sí es la
  // acción explícita que puede pedir el permiso— y refina al
  // llegar, salvo que el usuario haya arrastrado el mapa a otra
  // zona mientras esperaba. Sin última ubicación se centra al
  // llegar el fix, como antes, con spinner en el botón. Un segundo
  // tap mientras se espera re-centra al instante y renueva el
  // intento, sin apilar otra petición de GPS.
  const handleLocateUser = () => {
    if (!map.current) return;
    const lastKnown = userLocationRef.current || parseStoredCoords(
      (() => { try { return localStorage.getItem("cg_coords"); } catch { return null; } })(),
    );
    const fly = (coords) => {
      if (map.current && coords) flyToLocation(map.current, coords.lat, coords.lng, 15);
    };
    if (locateAttemptRef.current) {
      locateAttemptRef.current.interacted = false;
      if (lastKnown) fly(lastKnown);
      return;
    }
    const attempt = { interacted: false };
    locateAttemptRef.current = attempt;
    runInstantLocate({
      lastKnown,
      fly,
      requestFresh: onRequestLocationRef.current
        ? () => onRequestLocationRef.current()
        : null,
      getCenter: () => {
        const center = map.current?.getCenter?.();
        return center ? { lat: center.lat(), lng: center.lng() } : null;
      },
      wasInteracted: () => attempt.interacted,
      onLoading: (loading) => {
        if (loading) setLocatingUser(true);
        else if (locateAttemptRef.current === attempt) {
          locateAttemptRef.current = null;
          setLocatingUser(false);
        }
      },
    }).finally(() => {
      // Sin petición fresca no hay onLoading que limpie el intento.
      if (locateAttemptRef.current === attempt) {
        locateAttemptRef.current = null;
        setLocatingUser(false);
      }
    });
  };

  // Norte arriba explícito en navegación (6 dic 2026): solo por
  // pulsación larga en la brújula (600 ms, MapCompass). Un tap
  // accidental no puede dejar el mapa en norte arriba: el tap
  // recentra y vuelve al giro con el rumbo.
  const toggleNorthUp = () => {
    if (!navActiveRef.current) return;
    setNavNorthUp((v) => !v);
  };

  if (!ok) return (
    <div style={{ width: "100%", height: "100%", background: dark ? "#18181B" : "#F4F4F5", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10 }}>
      <div style={{ width: 28, height: 28, border: "2px solid #E4E4E7", borderTop: "2px solid #18181B", borderRadius: "50%", animation: "spin .9s linear infinite" }} />
      <span style={{ fontSize: 13, color: dark ? "#A1A1AA" : "#71717A" }}>Cargando mapa…</span>
    </div>
  );
  
  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <style>{`
        @keyframes gmapBounce {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-10px); }
        }
        .gmap-event-pulse {
          animation: gmapBounce 2s infinite ease-in-out;
        }
      `}</style>
      <div ref={ref} style={{ width: "100%", height: "100%", background: dark ? "#18181B" : "#F4F4F5" }} />
      {/* MAPA-R7: aviso cuando la creación del mapa falló. */}
      {mapError && (
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: dark ? "#18181B" : "#F4F4F5", zIndex: 5 }}>
          <div style={{ textAlign: "center", color: dark ? "#A1A1AA" : "#52525B", fontSize: 14, fontWeight: 600, padding: 24 }}>No se pudo cargar el mapa</div>
        </div>
      )}
      <MapCompass
        map={mapReady ? map.current : null}
        location={navActive ? (navPosition || userLocation) : userLocation}
        navMode={navActive}
        heading={navHeading}
        mapHeading={appliedMapHeading}
        northUp={navNorthUp}
        // En raster no hay giro (MAPA-M14, tanda 2): la brújula no
        // promete ni marca el norte arriba.
        canRotate={mapReady && map.current ? isVectorMap(map.current) : true}
        // Con la barra inferior la brújula sube con el resto de
        // botones (30 nov 2026): antes quedaba fija en bottom 82 y el
        // botón de ubicación (bottom 100) la tapaba entera, así que no
        // se veía ni se podía pulsar. 152 = 100 + 42 (alto del botón)
        // + 10 de separación.
        bottom={bottomBarVisible ? 152 : 82}
        onRecenter={recenterOnUser}
        onToggleNorthUp={toggleNorthUp}
      />
      {/* Mi Ubicación — SOLO fuera de navegación (30 nov 2026,
          Jonathan: en navegación ya no es importante y al pulsarlo
          se alejaba): en navegación la brújula ya recentra (zoom 18
          y reanuda el seguimiento), y este botón volaba a zoom 15
          fijo con flyToLocation y además pausaba el seguimiento al
          interpretarse su zoom como manual. */}
      {!navActive && (
      <div style={{
        position: "absolute",
        // Con la barra inferior de ruta/navegación, los botones
        // suben por encima de ella (30 nov 2026): si no, la barra
        // los tapaba.
        bottom: 30,
        right: 14,
        display: "flex",
        flexDirection: "column",
        gap: 10,
        zIndex: 10,
        // Sube deslizando cuando aparece la barra de ruta (14 dic
        // 2026, parpadeo de botones): por transform, no animando
        // `bottom` — animar bottom/top es layout + repintado de la
        // sombra en cada frame sobre el canvas WebGL, y los botones
        // blancos parpadeaban justo al seleccionar un pin (cuando
        // aparece la barra). transform lo mueve el compositor.
        transform: bottomBarVisible ? "translateY(-70px)" : "translateY(0)",
        transition: "transform 0.3s ease",
        willChange: "transform",
      }}>
        {/* Mi Ubicación */}
        <button
          className="press"
          aria-label="Mi ubicación"
          aria-busy={locatingUser}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            handleLocateUser();
          }}
          style={{
            width: 42,
            height: 42,
            background: "rgba(255, 255, 255, 0.9)",
            // Sin backdrop-filter (5 dic 2026, parpadeo al mover el
            // mapa): el fondo ya es 0.9 opaco y el blur no se nota;
            // quitarlo evita que el compositor remuestree el mapa en
            // cada frame del paneo en la GPU del teléfono.
            border: "1px solid rgba(0,0,0,0.08)",
            borderRadius: 14,
            boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            position: "relative",
            transition: "transform 0.2s",
            // Capa propia del compositor (14 dic 2026): el botón va
            // sobre el canvas WebGL del mapa y sin capa su sombra se
            // repintaba en cada frame del paneo (parpadeo).
            willChange: "transform"
          }}
          title="Mi ubicación"
        >
          {/* Mientras llega el fix fresco que refina el centrado
              instantáneo (o el primero, si no había última
              ubicación): spinner sobre el icono, sin tapar el mapa.
              Se apaga en éxito y en error/permiso denegado. */}
          {locatingUser && (
            <span style={{
              position: "absolute",
              width: 30,
              height: 30,
              border: "2px solid rgba(14,165,233,0.25)",
              borderTop: "2px solid #0ea5e9",
              borderRadius: "50%",
              animation: "spin .9s linear infinite",
              pointerEvents: "none",
            }} />
          )}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1f2937" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="5"></circle>
            <line x1="12" y1="2" x2="12" y2="5"></line>
            <line x1="12" y1="19" x2="12" y2="22"></line>
            <line x1="2" y1="12" x2="5" y2="12"></line>
            <line x1="19" y1="12" x2="22" y2="12"></line>
          </svg>
        </button>
      </div>
      )}
    </div>
  );
}, (prev, next) => {
  return (
    prev.businesses === next.businesses &&
    prev.events === next.events &&
    prev.selected?.id === next.selected?.id &&
    prev.userLocation?.lat === next.userLocation?.lat &&
    prev.userLocation?.lng === next.userLocation?.lng &&
    prev.showRoute === next.showRoute &&
    prev.routeMode === next.routeMode &&
    prev.routeAltIndex === next.routeAltIndex &&
    prev.pinCenterOffset === next.pinCenterOffset &&
    prev.navActive === next.navActive &&
    prev.navPosition?.lat === next.navPosition?.lat &&
    prev.navPosition?.lng === next.navPosition?.lng &&
    prev.navHeading === next.navHeading &&
    prev.navOrigin?.lat === next.navOrigin?.lat &&
    prev.navOrigin?.lng === next.navOrigin?.lng &&
    prev.navRecalcSeq === next.navRecalcSeq &&
    prev.bottomBarVisible === next.bottomBarVisible &&
    prev.categories === next.categories &&
    prev.cityKey === next.cityKey &&
    prev.cityCenter?.lat === next.cityCenter?.lat &&
    prev.cityCenter?.lng === next.cityCenter?.lng &&
    // N-R2 (3 dic 2026): también `dark` (sin él, el cambio de tema
    // no re-renderizaba y el efecto de N-M1 no corría), `radiusKm`,
    // `camera` (ref estable) y los setters `onRouteInfo` /
    // `onRouteStatus` (estables por React). `onPin` y
    // `onRequestLocation` NO se comparan: sus identidades cambian en
    // cada render del padre y romperían el memo; se leen por ref.
    prev.dark === next.dark &&
    prev.radiusKm === next.radiusKm &&
    prev.camera === next.camera &&
    prev.onRouteInfo === next.onRouteInfo &&
    prev.onRouteStatus === next.onRouteStatus
  );
});

export default function ThemedGMap(props) {
  const dark=useUIStore(state=>state.dark);
  const camera=useRef(null);
  // Remontar SOLO al cambiar claro/oscuro (14 dic 2026, Jonathan:
  // «el mapa debe ser claro en modo claro, hoy sale oscuro»). Causa:
  // `colorScheme` de Google Maps solo vale al inicializar el mapa;
  // el setOptions({ colorScheme }) que había desde N-M1 (3 dic) no
  // tiene efecto según la documentación oficial, así que un mapa
  // creado en oscuro (de noche, o antes de cambiar a claro) se
  // quedaba oscuro para siempre, más con el keep-alive de la #743.
  // La única vía es crear la instancia de nuevo con el esquema
  // correcto; la cámara se conserva (camera ref: el cleanup guarda
  // centro/zoom y la instancia nueva nace ahí). El costo —recrear
  // pines/clusterer y re-pedir teselas— solo se paga al cambiar de
  // tema, no al entrar a la sección.
  return <GMap key={dark?'dark':'light'} {...props} dark={dark} camera={camera}/>;
}
