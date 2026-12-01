import SectionCategoryBar from '../components/ui/SectionCategoryBar.jsx';
import { Suspense, useEffect, useMemo, useState, useRef } from "react";
import { m, AnimatePresence } from "framer-motion";
import { FONT_BIZ } from "../lib/constants.js";

import { getThumbUrl, getScheduleStatus, isNear, getKm, isOpenNow, iconFile, categoryEmoji, bizEmoji } from "../lib/utils";
import { ROUTE_MODES, formatRouteDistance, formatRouteDuration, routeStepManeuverIcon } from "../lib/route.js";
import { filterNearbyByActiveCity } from "../lib/nearby.js";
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

export default function MapView() {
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


  const user = useAuthStore(s => s.user);
  const setShowAuth = useAuthStore(s => s.setShowAuth);

  
  
  const { viewStyle, T, activeCat, setActiveCat, GMap, navigate, userCoords, requestLocation, allNearby, nearbyRadius, setNearbyRadius, setNearbyFilter, nearbyFilter, city, handleCardTap } = ctx;
  const tz = city?.timezone || "America/Mexico_City";
  const isOpen = (b) => isOpenNow(b, tz);


  const [visibleCount, setVisibleCount] = useState(5);
  const scrollRef = useRef(null);

  // M1: modo de ruta y resumen de la ruta. (Los servicios gas y
  // cajeros ya no tienen píldoras ni estado aquí: desde el 30 nov
  // 2026 GMap los carga siempre, 5 más cercanos de cada tipo.)
  const [routeMode, setRouteMode] = useState("DRIVING");
  const [routeInfo, setRouteInfo] = useState(null);
  // Lista de pasos desplegable (30 nov 2026): cerrada por defecto
  // para que la tarjeta siga compacta; se cierra sola al cambiar de
  // pin o de modo, porque la ruta (y sus pasos) son otros.
  const [showRouteSteps, setShowRouteSteps] = useState(false);
  useEffect(() => { setShowRouteSteps(false); }, [mapPin?.id, routeMode]);

  // Medir la tarjeta del pin para centrar el pin en el espacio libre
  // debajo de ella (30 nov 2026): GMap necesita saber cuánto mide
  // para dejar el pin centrado en el hueco de abajo. Se mide el rect
  // de la tarjeta contra el del envoltorio del mapa: (alto de la
  // tarjeta + su distancia a la parte superior del mapa) / 2 es cuánto
  // hay que bajar el pin respecto al centro del mapa — esa fórmula
  // centra el pin en el espacio libre de abajo valga donde valga la
  // tarjeta (arriba completa a pantalla completa o centrada en
  // incrustado). Se re-mide en cada render (la tarjeta crece al
  // desplegar los pasos o al entrar a pantalla completa); el setState
  // tiene guarda para no re-renderizar por gusto.
  const mapWrapRef = useRef(null);
  const [pinCenterOffset, setPinCenterOffset] = useState(0);
  useEffect(() => {
    if (!mapPin) {
      if (pinCenterOffset !== 0) setPinCenterOffset(0);
      return;
    }
    const wrap = mapWrapRef.current;
    const card = wrap?.querySelector(`[data-pin-card="${CSS.escape(mapPin.id)}"]`);
    if (!wrap || !card) return;
    const r = card.getBoundingClientRect();
    const w = wrap.getBoundingClientRect();
    const off = (r.top - w.top + r.height) / 2;
    setPinCenterOffset((prev) => (Math.abs(prev - off) > 1 ? off : prev));
  });

  // Abrir la ruta en vivo: pide GPS si falta y pasa el mapa a pantalla
  // completa, donde GMap dibuja la ruta al pin seleccionado.
  const openRoute = () => {
    if (!userCoords) requestLocation();
    setMapFullScreen(true);
  };

  // Controles de ruta DENTRO de la tarjeta del pin (30 nov 2026):
  // el panel flotante quedaba tapado detrás de la tarjeta — la tarjeta
  // pinta con zIndex 100000 por encima del contenedor del mapa
  // (zIndex 99999), así que el panel, aunque tenía zIndex 100001, no
  // salía de su propio contexto de apilamiento. Los modos y el resumen
  // viven ahora en la propia tarjeta, solo con píldoras para no
  // hacerla grande. Solo con ruta activa (pantalla completa + pin):
  // al tocar una píldora cambia el travelMode y GMap recalcula la
  // ruta por las calles. `onImage` es para la tarjeta de evento, cuyo
  // fondo es la foto oscura.
  const routeControls = (onImage) => {
    if (!mapFullScreen) return null;
    if (!userCoords) {
      return (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12, color: onImage ? "rgba(255,255,255,0.85)" : T.sub, fontWeight: 600, flex: 1 }}>Activa tu ubicación para ver la ruta</span>
          <button className="press" onClick={(e) => { e.stopPropagation(); requestLocation(); }} style={{ background: "#0ea5e9", color: "#fff", border: "none", padding: "6px 12px", borderRadius: 9999, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", flexShrink: 0 }}>Activar GPS</button>
        </div>
      );
    }
    return (
      <>
        <div style={{ display: "flex", gap: 6 }}>
          {ROUTE_MODES.map(m => {
            const isSel = routeMode === m.id;
            return (
              <button key={m.id} className="press" aria-pressed={isSel} onClick={(e) => { e.stopPropagation(); setRouteMode(m.id); }} style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 10px", background: isSel ? (onImage ? "#FFFFFF" : (dark ? "#FFFFFF" : "#0F172A")) : (onImage ? "rgba(255,255,255,0.15)" : "transparent"), color: isSel ? (onImage ? "#18181B" : (dark ? "#18181B" : "#FFFFFF")) : (onImage ? "#FFFFFF" : T.sub), border: `1px solid ${isSel ? "transparent" : (onImage ? "rgba(255,255,255,0.35)" : T.border)}`, borderRadius: 9999, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                <span style={{ fontSize: 13 }}>{m.emoji}</span>
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
        <div style={{ fontSize: 12, color: onImage ? "rgba(255,255,255,0.85)" : T.sub, fontWeight: 600 }}>
          {routeInfo ? `${formatRouteDistance(routeInfo.distanceMeters)} • ${formatRouteDuration(routeInfo.durationSeconds)}` : "Calculando ruta…"}
        </div>
        {/* Lista de pasos (30 nov 2026): los pasos ya vienen en
            routeInfo (de `leg.steps` de DirectionsService, texto plano
            sin HTML). Desplegable para que la tarjeta siga compacta;
            con desplazamiento propio si la lista es larga. */}
        {routeInfo?.steps?.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <button className="press" aria-expanded={showRouteSteps} onClick={(e) => { e.stopPropagation(); setShowRouteSteps(v => !v); }} style={{ alignSelf: "flex-start", background: "transparent", border: "none", padding: 0, fontSize: 12, fontWeight: 700, color: onImage ? "#FFFFFF" : "#0EA5E9", cursor: "pointer", fontFamily: "inherit" }}>
              {showRouteSteps ? "Ocultar pasos" : `Ver pasos (${routeInfo.steps.length})`}
            </button>
            {showRouteSteps && (
              <ol style={{ listStyle: "none", margin: 0, padding: 6, display: "flex", flexDirection: "column", gap: 2, maxHeight: 180, overflowY: "auto", borderRadius: 10, background: onImage ? "rgba(0,0,0,0.45)" : (dark ? "rgba(255,255,255,0.06)" : "#F3F4F6") }}>
                {routeInfo.steps.map((s, i) => (
                  <li key={i} style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 12, lineHeight: 1.35, color: onImage ? "#FFFFFF" : T.text, padding: "4px 2px" }}>
                    <span style={{ flexShrink: 0, width: 16, textAlign: "center", fontWeight: 800 }}>{routeStepManeuverIcon(s.maneuver)}</span>
                    <span style={{ flex: 1 }}>{s.text}</span>
                    {Number.isFinite(s.distanceMeters) && <span style={{ flexShrink: 0, color: onImage ? "rgba(255,255,255,0.8)" : T.sub, fontWeight: 600, whiteSpace: "nowrap" }}>{formatRouteDistance(s.distanceMeters)}</span>}
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </>
    );
  };

  // La ventana de GPS se puede cerrar: queda oculta por la sesión y vuelve
  // a aparecer al cambiar de ciudad.
  const [gpsDismissed, setGpsDismissed] = useState(false);
  useEffect(() => { setGpsDismissed(false); }, [activeCity]);

  // Sin animación de entrada ni de salida si el usuario prefiere reducir
  // movimiento (la clase .scale-in-center ya se apaga sola por CSS).
  const reduceMotion = prefersReducedMotion();

  // Botón circular de vidrio (30 nov 2026, Jonathan): el botón de
  // ampliar/reducir el mapa y la X de la tarjeta son del mismo tamaño
  // (28, como la X) y el mismo círculo translúcido con desenfoque,
  // estilo iOS, como el botón «Mi ubicación» del mapa (fondo
  // translúcido + blur(12px) + borde + sombra). Nada de un botón
  // sólido y el otro distinto: solo cambia el icono (⤢ / ✕).
  const glassCircleBtn = {
    width: 28, height: 28, borderRadius: "50%",
    background: dark ? "rgba(35,35,38,0.9)" : "rgba(255,255,255,0.9)",
    backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
    border: dark ? "1px solid rgba(255,255,255,0.15)" : "1px solid rgba(0,0,0,0.08)",
    boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
    display: "flex", alignItems: "center", justifyContent: "center",
    cursor: "pointer", flexShrink: 0,
  };
  const glassCircleIcon = dark ? "#F4F4F5" : "#0F172A";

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

  const pinPool = cityPinsFull.length ? cityPinsFull : mapPins;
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
  // Radius limitation removed to show all businesses in the city
  const displayedPinIds = useMemo(() => new Set(displayedPins.map(b => b.id)), [displayedPins]);
  // «Lo más cerca de ti» por distancia real (28 nov 2026): si el loader
  // de cercanía trae filas para los filtros actuales (cualquier ciudad a
  // ≤15 km), la lista sale de ahí; si no, cae al camino viejo (allNearby
  // dentro de los pines de la ciudad activa). Así la vista no pierde
  // resultados cuando el usuario filtra por una categoría sin cercanos.
  // Solo en la ciudad activa (29 nov 2026): el loader es por GPS y sin
  // este filtro, al cambiar a Madrid, se pintaban los negocios de
  // Guadalajara; al quedar vacía entra el fallback allNearby, que sí es
  // de la ciudad activa.
  const nearbyFiltered = filterNearbyByActiveCity(nearbyBusinesses, activeCity).filter(b => (activeCat === "todas" || activeCat === "explorar" || b.category === activeCat) && (nearbyFilter !== "open" || isOpen(b)));
  const filteredNearby = nearbyFiltered.length > 0 ? nearbyFiltered : allNearby.filter(b => displayedPinIds.has(b.id));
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
              @keyframes expGradientFlow {
                0% { background-position: 0% center; }
                100% { background-position: 200% center; }
              }
              @keyframes expFadeUp {
                0% { opacity: 0; transform: translateY(10px); }
                100% { opacity: 1; transform: translateY(0); }
              }
              .exp-city-anim {
                display: inline;
                background: linear-gradient(90deg, #34D399 0%, #38BDF8 25%, #818CF8 50%, #38BDF8 75%, #34D399 100%);
                background-size: 200% auto;
                -webkit-background-clip: text;
                -webkit-text-fill-color: transparent;
                background-clip: text;
                animation: expGradientFlow 4s linear infinite;
                font-weight: 900;
              }
              .exp-subtitle-anim {
                animation: expFadeUp 0.8s cubic-bezier(0.16, 1, 0.3, 1) forwards;
              }
            `}</style>
            <div style={{ padding: "calc(env(safe-area-inset-top, 0px) + 10px) 20px 10px", background: T.white, textAlign: "center" }}>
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
            <div style={{ background: T.white, borderBottom: `1px solid ${T.border}`, padding: "0 20px 12px" }}>
              <SectionCategoryBar dark={dark} selectedKey={activeCat}>
                {[{id: "todas", label: t("todos_category", "Todos"), icon: "📍"}, ...cats].map(c => {
                   const isSel = activeCat === c.id || (c.id === "todas" && activeCat === "explorar");
                   return (
                     <button key={c.id} className="press" aria-pressed={isSel} onClick={() => setActiveCat(c.id === "todas" ? "explorar" : c.id)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 16px", background: isSel ? (dark ? "#FFFFFF" : "#0F172A") : "transparent", color: isSel ? (dark ? "#18181B" : "#FFFFFF") : (dark ? "#D4D4D8" : T.sub), border: "none", borderRadius: 9999, fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", transition: "all 0.2s", flexShrink: 0 }}>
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
            <button onClick={() => setMapFullScreen(!mapFullScreen)} className="press" style={{ ...glassCircleBtn, position: "absolute", top: mapFullScreen ? safeAreaTop(16) : 16, right: 16, zIndex: 100001 }}>
              <Icon name={mapFullScreen ? "minimize-2" : "maximize-2"} size={14} color={glassCircleIcon} />
            </button>

            <Suspense fallback={null}><GMap events={(events||[]).filter(e => e.city_slug === activeCity || e.city_slug === 'all')} businesses={displayedPins} selected={mapPin} onPin={b => { setMapPin(p => p?.id === b.id ? null : b); }} userLocation={userCoords} onRequestLocation={requestLocation} categories={cats} radiusKm={null} showRoute={mapFullScreen} routeMode={routeMode} onRouteInfo={setRouteInfo} cityCenter={cityCenter} cityKey={activeCity} pinCenterOffset={pinCenterOffset} /></Suspense>

            {/* GPS Overlay — se puede cerrar; al ocultarse deja de tapar el mapa y los pines se pueden tocar.
                La animación scale-in-center va en la tarjeta interior: si fuera
                sobre este envoltorio, el keyframe (solo scale) pisaría el
                translate(-50%, -50%) que la centra. */}
            {!userCoords && !gpsDismissed && (
              <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", zIndex: 15 }}>
              <div className="scale-in-center" style={{ background: T.white, padding: "16px 20px", borderRadius: 20, boxShadow: "0 12px 32px rgba(0,0,0,0.2)", display: "flex", flexDirection: "column", alignItems: "center", gap: 10, maxWidth: 260, textAlign: "center", border: `1px solid ${T.border}`, position: "relative" }}>
                <button type="button" aria-label={t("cerrar", "Cerrar")} onClick={() => setGpsDismissed(true)} style={{ position: "absolute", top: 8, right: 8, width: 28, height: 28, borderRadius: "50%", border: 0, background: "transparent", color: T.sub, fontSize: 16, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>✕</button>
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
          {mapPin && mapPin._isEvent && (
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
            >
              <div className="scale-in-center" style={{ background: T.white, borderRadius: mapFullScreen ? "0 0 24px 24px" : 24, boxShadow: "0 16px 40px rgba(0,0,0,0.3)", border: `1px solid ${T.border}`, borderTop: mapFullScreen ? "none" : undefined, display: "flex", flexDirection: "column", width: "100%", overflow: "hidden" }}>
              <div style={{ width: "100%", height: 260, background: "#111", position: "relative" }}>
                <button onClick={(e) => { e.stopPropagation(); setMapPin(null); }} style={{ ...glassCircleBtn, position: "absolute", top: 12, left: 12, zIndex: 5 }}>
                  <Icon name="x" size={14} color={glassCircleIcon} />
                </button>
                {/* Sin alto: con alto el servicio recorta el póster a 3:4 en el servidor (resize=cover) y se pierde arriba/abajo; solo con ancho lo escala proporcional (resize=contain) y el póster sale completo. */}
                <img src={getThumbUrl(mapPin.img_url || mapPin.img, 800)} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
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
                    <div style={{ position: "absolute", bottom: 88, left: "50%", transform: "translateX(-50%)", zIndex: 5, background: "#111111", color: "#fff", padding: "4px 10px", borderRadius: 10, fontSize: 9, fontWeight: 800, textTransform: "uppercase", lineHeight: 1.2, letterSpacing: 0.5, boxShadow: "0 2px 8px rgba(0, 0, 0, 0.5)" }}>
                      {countdownStr}
                    </div>
                  ) : null;
                })()}
                
                <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "50%", background: "linear-gradient(to top, rgba(0,0,0,0.8), transparent)", pointerEvents: "none" }} />
                <div style={{ position: "absolute", bottom: 16, left: 12, right: 12, zIndex: 2, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                  <div style={{ fontFamily: FONT_BIZ, fontWeight: 900, fontSize: 15, color: "#fff", textShadow: "0 2px 8px rgba(0,0,0,0.8)", lineHeight: 1.1 }}>{mapPin.title}</div>
                  <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                    <div style={{ display: "inline-block", background: "#FCD34D", color: "#000", padding: "3px 12px", borderRadius: 8, fontSize: 10, fontWeight: 800, lineHeight: 1.2 }}>{t("ver_detalles", "Ver detalles")}</div>
                    <button className="press" onClick={(e) => { e.stopPropagation(); openRoute(); }} style={{ display: "inline-block", background: "#fff", color: "#000", padding: "3px 12px", borderRadius: 8, fontSize: 10, fontWeight: 800, lineHeight: 1.2, border: "none", cursor: "pointer", fontFamily: "inherit" }}>Ruta</button>
                  </div>
                  {routeControls(true)}
                </div>
              </div>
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
          {mapPin && !mapPin._isEvent && !mapPin._isUtility && (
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
              <div className="scale-in-center" style={{ background: T.white, borderRadius: mapFullScreen ? "0 0 24px 24px" : 24, boxShadow: "0 16px 40px rgba(0,0,0,0.3)", border: `1px solid ${T.border}`, borderTop: mapFullScreen ? "none" : undefined, display: "flex", flexDirection: "column", width: "100%", overflow: "hidden" }}>
              {/* Imagen Banner */}
              <div style={{ width: "100%", height: 110, background: T.bg, position: "relative" }}>
                <button onClick={() => setMapPin(null)} style={{ ...glassCircleBtn, position: "absolute", top: 12, left: 12, zIndex: 5 }}>
                  <Icon name="x" size={14} color={glassCircleIcon} />
                </button>
                {/* Imagen Banner: 800×400. La caja es 320×160 CSS (2:1); a 400×300 el
                    render de Supabase servía 400×300 y en un teléfono DPR 3 se
                    estiraba 2,4× (borroso, medido con la foto real de Eduardo
                    Barber, cuya fuente es 1254×1254). 800×400 cubre DPR 2,5 y
                    calca el popup de eventos (800 de ancho), que es el que se
                    ve nítido. */}
                {(mapPin.photos?.[0]?.url || mapPin.logo_url || mapPin.banner_url)
                  ? <img src={getThumbUrl(mapPin.photos?.[0]?.url || mapPin.logo_url || mapPin.banner_url, 800, 400)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" />
                  : <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 48 }}>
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
                <div style={{ fontFamily: FONT_BIZ, fontWeight: 900, fontSize: 18, color: T.text, lineHeight: 1.1, marginBottom: 2, textAlign: "left" }}>{mapPin.name}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap", minWidth: 0 }}>
                  {!getScheduleStatus(mapPin, isOpen(mapPin)).hidden && <span style={{ fontSize: 11, color: getScheduleStatus(mapPin, isOpen(mapPin)).color, fontWeight: 700, whiteSpace: "nowrap" }}>{t(getScheduleStatus(mapPin, isOpen(mapPin)).text)}</span>}
                  {mapPin.review_count > 0 && (<>
                    <span style={{ fontSize: 11, color: T.sub, opacity: 0.4 }}>•</span>
                    <span style={{ fontSize: 11, color: T.sub, fontWeight: 600, whiteSpace: "nowrap" }}>⭐ {mapPin.rating}</span>
                  </>)}
                </div>

                {mapPin.address && (
                  <div style={{ fontSize: 11, color: T.sub, display: "flex", gap: 5, alignItems: "center", opacity: 0.8 }}>
                    <Icon name="pin" size={11} color={T.sub} />
                    <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{mapPin.address}</span>
                  </div>
                )}

                {mapPin.tagline && (
                  <div style={{ fontSize: 11, color: T.text, fontWeight: 500, lineHeight: 1.3, display: 'flex', gap: 6, alignItems: 'flex-start', background: dark ? 'rgba(255,255,255,0.04)' : '#F9FAFB', padding: '8px 10px', borderRadius: 10, border: `1px solid ${T.border}` }}>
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
                         msg = t("mapa_a_distancia", `Estás a ${d < 1 ? Math.round(d*1000) + 'm' : d.toFixed(1) + 'km'} (${driveMins} min en auto) 🚗`, {distance: d < 1 ? Math.round(d * 1000) + 'm' : d.toFixed(1) + 'km', driveMins});
                     }
                  }
                  
                  return (
                    <div style={{ fontSize: 11, color: T.sub, display: "flex", gap: 5, alignItems: "center", opacity: 0.8, marginTop: -2 }}>
                       <span>{msg}</span>
                    </div>
                  );
                })()}

                {/* Sin «Cómo llegar» (30 nov 2026, Jonathan: no quiere
                    que salgan de la app): solo Ver detalles y Ruta. */}
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="press" onClick={() => { setOpenedFromMap(true); handleCardTap(mapPin); setMapPin(null); }} style={{ flex: 1, background: T.text, border: "none", borderRadius: 10, padding: "8px 0", fontSize: 12, fontWeight: 800, color: T.bg, cursor: "pointer", fontFamily: "inherit" }}>{t("ver_detalles", "Ver detalles")}</button>
                  <button className="press" onClick={openRoute} style={{ flex: 1, background: T.bg, border: `1.5px solid ${T.border}`, borderRadius: 10, padding: "8px 0", fontSize: 12, fontWeight: 700, color: T.text, cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center", gap: 5 }}><Icon name="map" size={13} color={T.text} /> Ruta</button>
                </div>
                {routeControls()}
              </div>
              </div>
            </m.div>
          )}
          </AnimatePresence>

          {/* Map Pin Card — Servicio (M4): gasolinera o cajero de Google
              Places. Sin ficha en citymap: solo nombre, tipo, distancia
              y el botón de ruta (en vivo). Sin «Cómo llegar» (30 nov
              2026, Jonathan: no quiere que salgan de la app). */}
          <AnimatePresence>
          {mapPin && mapPin._isUtility && (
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
              <div className="scale-in-center" style={{ background: T.white, borderRadius: mapFullScreen ? "0 0 24px 24px" : 24, boxShadow: "0 16px 40px rgba(0,0,0,0.3)", border: `1px solid ${T.border}`, borderTop: mapFullScreen ? "none" : undefined, display: "flex", flexDirection: "column", width: "100%", overflow: "hidden", padding: "12px 14px 10px", gap: 6 }}>
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                    <span style={{ fontSize: 22, lineHeight: 1 }}>{mapPin._utilityType === "gas_station" ? "⛽" : "🏧"}</span>
                    <div style={{ fontFamily: FONT_BIZ, fontWeight: 900, fontSize: 17, color: T.text, lineHeight: 1.15 }}>{mapPin.name}</div>
                    <div style={{ fontSize: 12, color: T.sub, fontWeight: 600 }}>{mapPin._utilityType === "gas_station" ? "Gasolinera" : "Cajero automático"}</div>
                  </div>
                  <button onClick={() => setMapPin(null)} style={{ ...glassCircleBtn }}>
                    <Icon name="x" size={14} color={glassCircleIcon} />
                  </button>
                </div>
                {userCoords && mapPin.lat && (
                  <div style={{ fontSize: 12, color: T.sub, display: "flex", gap: 5, alignItems: "center", fontWeight: 600 }}>
                    <Icon name="pin" size={11} color={T.sub} />
                    <span>A {(() => { const d = getKm(userCoords.lat, userCoords.lng, parseFloat(mapPin.lat), parseFloat(mapPin.lng)); return d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`; })()} de ti</span>
                  </div>
                )}
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="press" onClick={openRoute} style={{ flex: 1, background: T.text, border: "none", borderRadius: 10, padding: "8px 0", fontSize: 12, fontWeight: 800, color: T.bg, cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center", gap: 5 }}><Icon name="map" size={13} color={T.bg} /> Ruta</button>
                </div>
                {routeControls()}
              </div>
            </m.div>
          )}
          </AnimatePresence>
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
                          const hasRating = b.review_count > 0 && b.rating;
                          const ratingStr = hasRating ? parseFloat(String(b.rating).replace(',', '.')).toFixed(1) : null;
                          // Foto de la tarjeta: primera foto, y si no tiene, el logo o el banner
                          // (hay negocios como Taquería el Rojo que solo tienen logo).
                          const cardImg = b.photos?.[0]?.url || b.logo_url || b.banner_url;
                          return (
                          <div key={b.id} className="press" onClick={() => setMapPin(b)}
                            style={{ minWidth: 108, maxWidth: 108, height: "max-content", flexShrink: 0, background: T.white, borderRadius: 12, overflow: "hidden", border: `2px solid ${mapPin?.id === b.id ? T.green : "transparent"}`, boxShadow: T.shadow, transition: "all .2s", cursor: "pointer" }}>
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

