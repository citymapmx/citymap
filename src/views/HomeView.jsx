import SlidingCategoryTrack from '../components/ui/SlidingCategoryTrack.jsx';
import {useLocation, useNavigate} from 'react-router-dom';
import SearchRecoveryLinks from '../components/home/SearchRecoveryLinks.jsx';
import {eventMatchesQuery} from '../lib/eventSearch.js';
import SearchSuggestions from '../components/home/SearchSuggestions.jsx';
import React from "react";
import { m } from "framer-motion";
import { useAppContext } from "../context/AppContext";
import { useUIStore } from "../store/useUIStore.js";
import { useDataStore } from "../store/useDataStore.js";
import { useAuthStore } from "../store/useAuthStore.js";
import { useTranslation } from "../hooks/useTranslation.js";
import { useShallow } from 'zustand/react/shallow';
import { getThumbUrl, getCategoryDescription, haptic, getScheduleStatus, isOpenNow, getMinutesToClose, isNear, METRO_ZONES } from "../lib/utils";
import { filterNearbyByActiveCity } from "../lib/nearby.js";
import { shouldShowCityEmptyState, shouldShowCategoryEmptyState } from "../lib/cityEmptyState.js";
import { getAvailableSubcats } from "../lib/businessSubcats.js";
import { getTimeSlot, spotForSlot, isFoodSpot, seededRand, selectTimeList } from "../lib/timeBasedLists.js";
import { deriveAntojos } from "../lib/antojos.js";
import { stabilizeByIds, stabilizeAntojoGroups, snapshotAntojoGroups } from "../lib/stableSectionList.js";
import AntojosSection from "../components/home/AntojosSection.jsx";
import Icon from "../components/ui/Icon.jsx";
import Footer from "../components/Footer.jsx";
import { PageLogo } from "../components/Brand.jsx";
import { Sk, CardSk, DuoSk, EventSk, ImperdiblesSk, TimeListSk } from "../components/ui/Skeleton.jsx";
import FeaturedCard from "../components/cards/FeaturedCard.jsx";
import DestacadoCard from "../components/cards/DestacadoCard.jsx";
import CompactCard from "../components/cards/CompactCard.jsx";
import { Virtuoso } from "react-virtuoso";
import { prefersReducedMotion } from "../lib/smoothScroll.js";
import { cascadeDelayS, CASCADE_WINDOW_MS, loadMoreDelayS, LOAD_MORE_ANIMATED_MAX, LOAD_MORE_WINDOW_MS } from "../lib/cascade.js";
import { Helmet } from "react-helmet-async";
import CouponCard from "../components/ui/CouponCard.jsx";
import HomeEvents from "../components/home/HomeEvents.jsx";
import SurpriseModal from "../components/SurpriseModal.jsx";
import HomeTopGrids from "../components/home/HomeTopGrids.jsx";
import HomeHero from "../components/home/HomeHero.jsx";
import DailySpecialsSection from "../components/home/DailySpecialsSection.jsx";

// Seed determinista que rota cada 6 horas (0-5, 6-11, 12-17, 18-23)
const CURRENT_SEED = (() => {
  const d = new Date();
  const period = Math.floor(d.getHours() / 6);
  return d.getFullYear() * 100000 + (d.getMonth() + 1) * 1000 + d.getDate() * 10 + period;
})();

// seededRand vive ahora en lib/timeBasedLists.js (lo usan también las
// listas por horario y la selección de recomendaciones del día).

import DebouncedSearchBar from "../components/home/DebouncedSearchBar.jsx";

import TopImperdibles from "../components/home/TopImperdibles.jsx";
import TopLugaresIncreibles from "../components/home/TopLugaresIncreibles.jsx";
import SquareCarousel from "../components/home/SquareCarousel.jsx";
import BannerSlider from "../components/home/BannerSlider.jsx";
import MenuCarousel from "../components/home/MenuCarousel.jsx";
import { getDailyScore, getKm, createSlug, cleanCityPrefix, CAT_EMOJI } from '../lib/utils.js';
import { FONT_BIZ } from '../lib/constants.js';
import useTimeStore from '../store/useTimeStore.js';
import { localHourKey, utcDayKey, openStatesSignature } from '../lib/timeSignature.js';
import CityEmptyState from '../components/CityEmptyState.jsx';

// Removed FloatingParticles

const placeholders = [
  "Buscar 'Restaurantes'...",
  "Buscar 'Cafeterías'...",
  "Buscar 'Bares'...",
  "Buscar 'Antros'...",
  "Buscar 'Tacos'...",
  "Buscar 'Mariscos'...",
  "Buscar 'Hamburguesas'...",
  "Buscar 'Sushi'...",
  "Buscar 'Postres'...",
  "Buscar 'Pizzas'..."
];

export default function HomeView({ isBackground }) {
  const ctx = useAppContext();
  
  const dark = useUIStore(s => s.dark);
  const activeCity = useUIStore(s => s.activeCity);
  const showCityPicker = useUIStore(s => s.showCityPicker);
  const setShowCityPicker = useUIStore(s => s.setShowCityPicker);
  const toast$ = useUIStore(s => s.toast$);

  const dbReady = useDataStore(s => s.dbReady);
  const dbError = useDataStore(s => s.dbError);
  const homeCoreCity = useDataStore(s => s.homeCoreCity);
  const homeSecondaryCity = useDataStore(s => s.homeSecondaryCity);
  const cats = useDataStore(s => s.cats);
  const banners = useDataStore(s => s.banners);
  const globalFavCounts = useDataStore(s => s.globalFavCounts);
  const coupons = useDataStore(s => s.coupons);
  const events = useDataStore(s => s.events);
  const raffles = useDataStore(s => s.raffles);
  const cities = useDataStore(s => s.cities);
  const experiences = useDataStore(s => s.experiences);
  const mapPins = useDataStore(s => s.mapPins);
  const timeBasedBiz = useDataStore(s => s.timeBasedBiz);
  const timeBasedBizCity = useDataStore(s => s.timeBasedBizCity);
  const pinsLoading = useDataStore(s => s.initialBizCount === null);

  // Semilla aleatoria por carga de la app: cada visita mezcla distinto las
  // listas por horario, pero el orden no cambia mientras se navega (sin
  // parpadeo al resolver el GPS o al llegar más datos).
  const timeListSeedRef = React.useRef(null);
  if (timeListSeedRef.current === null) {
    timeListSeedRef.current = Math.floor(Math.random() * 1e9);
  }

  const user = useAuthStore(s => s.user);
  const setShowAuth = useAuthStore(s => s.setShowAuth);

  const { t, lang } = useTranslation();

  const getCategoryDesc = React.useCallback((catId, catLabel, cityLabel) => {
    const desc = getCategoryDescription(catId, catLabel, cityLabel);
    if (lang === 'en') {
      const cityClean = (cityLabel || "your city").split(',')[0];
      const id = catId.toLowerCase();
      if (id === 'salud') return `Find the best medical care in ${cityClean}. Trusted specialists, clinics, and hospitals with verified services and hours.`;
      if (id === 'educacion') return `Boost your future at the best schools and academies in ${cityClean}. Find the ideal institution for your development and learning.`;
      if (id === 'restaurantes') return `Delight in the best restaurants in ${cityClean}. Find everything from local gems to fine dining with menus, hours, and reviews.`;
      if (id === 'cafe') return `Discover the best coffee shops and bakeries in ${cityClean}. Ideal spots to work, read, or enjoy a good cup of coffee.`;
      if (id === 'belleza') return `Pamper yourself at the top salons, spas, and barbershops in ${cityClean}. Verified services, prices, and reviews for your personal care.`;
      if (id === 'fitness') return `Stay active at the best gyms, yoga studios, and sports centers in ${cityClean}. Choose the discipline that fits your lifestyle.`;
      if (id === 'compras') return `Explore the best local stores and boutiques in ${cityClean}. Support local businesses and discover unique products.`;
      if (id === 'tech') return `Solve your digital needs with local tech services in ${cityClean}. Repair shops, software, and accessories with verified quality.`;
      if (id === 'ocio') return `Find the best entertainment in ${cityClean}. Cinemas, parks, and recreational activities for the whole family.`;
      if (id === 'hoteles') return `Find the best hotels and hostels in ${cityClean}. Verified lodging options for a comfortable and safe stay.`;
      if (id === 'antros-y-bares') return `Enjoy the nightlife in ${cityClean}. Bars, clubs, and pubs with the best atmosphere, drinks, and music.`;
      if (id === 'servicios') return `Find trusted professional services in ${cityClean}. Plumbers, mechanics, and legal consultants near you.`;
      if (id === 'mascotas') return `Keep your best friend happy with the top vets, groomers, and pet stores in ${cityClean}.`;
      return `Discover the best places and experiences in ${cityClean}.`;
    }
    return desc;
  }, [lang]);

  const articleNavigate = useNavigate();
  const [showSurprise, setShowSurprise] = React.useState(false);

  
  const { businessListReady = true, businessListError = false, viewStyle, cityImg, locating, detectCity, city, isAdmin, setShowAdmin, search, setSearch, setShowAddBiz, activeCat, setActiveCat, T, displayList, businessTotalCount, userCoords, favIds, toggleFav, setSelected, navigate, trackEvent, goWhatsApp, goDir, doShare, handleCardTap, handleEventTap, loadPaginatedBiz, hasMore, loadingMore, nearbyRadius, setNearbyRadius, nearbyFilter, setNearbyFilter, requestLocation, allNearby, topFavsMemo, showMoreTopFavs, setShowMoreTopFavs, topRatedMemo, showMoreTopRated, setShowMoreTopRated, newBizMemo, biz, detectedTown, detectedState, setSelectedEvent } = ctx;

  // Reloj por firma (11 dic 2026, auditoría de desperdicio, tanda 3,
  // hallazgo 8): antes `now` cambiaba cada minuto y repintaba todo
  // el inicio e invalidaba los memos que filtran la ciudad por
  // horario. Ahora solo se repinta si cambia la hora (franja), el
  // día (banners) o el estado abierto/cerrado de algún negocio del
  // pool (listas por horario y antojos) — ninguna transición se
  // pierde, porque la firma se recalcula en cada tick.
  const timePool = timeBasedBiz.length > 0 ? timeBasedBiz : mapPins;
  const nowHour = useTimeStore(s => localHourKey(s.now));
  const todayUtc = useTimeStore(s => utcDayKey(s.now));
  const openSigSelector = React.useCallback(
    s => openStatesSignature(timePool, city?.timezone || "America/Mexico_City", s.now),
    [timePool, city?.timezone]
  );
  const openSig = useTimeStore(openSigSelector);

  const recoveryLocation = useLocation();
  const [ratedRecoveryStatus, setRatedRecoveryStatus] = React.useState(null);
  const loadHomeHighlights = useDataStore(state => state.loadHomeHighlights);
  // «Lugares increíbles» con fuente propia (27 nov 2026): la lista
  // paginada (`biz`, primeros 20) traía 1-2 lugares en la zona de
  // Guadalajara y la sección no se montaba. `topLugares` sale de su
  // propia consulta por rating (loadTopLugares, caché por ciudad).
  const topLugares = useDataStore(state => state.topLugares);
  const loadTopLugares = useDataStore(state => state.loadTopLugares);
  React.useEffect(() => {
    if (!dbReady || !activeCity) return;
    loadTopLugares(activeCity);
  }, [dbReady, activeCity, loadTopLugares]);
  // «Cerca de ti» por distancia real (28 nov 2026): con coordenadas se
  // piden los negocios a ≤15 km sin importar la ciudad activa. Se
  // reintenta cuando llegan los pines de la ciudad para que el loader
  // pueda usar el pool local en vez de la red; el caché por celda evita
  // repetir la consulta al re-renderizar. Fluidez 4ª pasada (nº 2):
  // el efecto depende de `cityPins.length` y el loader re-evalúa solo
  // si el pool mejoró (de los 20 por plan a la ciudad completa); si la
  // lista salió de la red no se re-pide.
  const nearbyBusinesses = useDataStore(state => state.nearbyBusinesses);
  const loadNearbyBusinesses = useDataStore(state => state.loadNearbyBusinesses);
  const cityPinsLength = useDataStore(state => state.cityPins.length);
  React.useEffect(() => {
    if (!userCoords) return;
    loadNearbyBusinesses(userCoords.lat, userCoords.lng);
  }, [userCoords, cityPinsLength, loadNearbyBusinesses]);
  // «Cerca de ti» solo en la ciudad activa (29 nov 2026): el loader es
  // por GPS y no conoce la ciudad activa, así que al cambiar a Madrid la
  // lista vieja de Guadalajara se pintaba bajo el encabezado de Madrid.
  // Gate por `city_slug` (ciudad activa + zona metropolitana), NO por
  // distancia al centro: Punto Sur está a ~16 km del centro de
  // Guadalajara y un gate de distancia rompería el caso #490. Al volver
  // a Guadalajara la lista reaparece desde caché, sin descarga nueva.
  // Fluidez 4ª pasada (nº 3): `cities.length` en las deps — METRO_ZONES
  // se puebla con `updateMetroZones` en el mismo flujo que `set({ cities })`,
  // así que sin esta dependencia el memo no se re-evaluaba cuando la zona
  // llegaba y los negocios de Zapopan/Tlaquepaque quedaban fuera en
  // arranque en frío hasta moverse 50 m.
  const nearbyInCity = React.useMemo(
    () => filterNearbyByActiveCity(nearbyBusinesses, activeCity),
    [nearbyBusinesses, activeCity, cities.length],
  );
  const isRatedRecovery = recoveryLocation.hash === '#mejor-calificados';
  React.useEffect(() => {
    if (!isRatedRecovery || search || activeCat !== 'explorar' || !dbReady || pinsLoading) return;
    let cancelled = false;
    setRatedRecoveryStatus('loading');
    loadHomeHighlights(activeCity).then(() => {
      if (!cancelled) setRatedRecoveryStatus(useDataStore.getState().highlightsCity === activeCity ? 'ready' : 'error');
    }).catch(() => { if (!cancelled) setRatedRecoveryStatus('error'); });
    return () => { cancelled = true; };
  }, [isRatedRecovery, search, activeCat, dbReady, pinsLoading, activeCity, loadHomeHighlights]);
  React.useEffect(() => {
    if (!isRatedRecovery || !ratedRecoveryStatus || ratedRecoveryStatus === 'loading' || search || activeCat !== 'explorar') return;
    const frame = requestAnimationFrame(() => document.getElementById('mejor-calificados')?.scrollIntoView({behavior:'smooth',block:'start'}));
    return () => cancelAnimationFrame(frame);
  }, [isRatedRecovery, ratedRecoveryStatus, search, activeCat, activeCity]);

  const [selectedSubcat, setSelectedSubcat] = React.useState("todas");
  const [showAllSearchResults, setShowAllSearchResults] = React.useState(false);
  React.useEffect(() => { setShowAllSearchResults(false); }, [search, activeCity, activeCat]);

  React.useEffect(() => {
    setSelectedSubcat("todas");
  }, [activeCat]);

  // Las píldoras salen de la MISMA lista que la vista ya filtra
  // (displayList: ciudad + categoría + aprobados, paginada). Antes salían
  // de `biz` (toda la lista) y una subcategoría podía aparecer aunque
  // ningún negocio visible la tuviera: p. ej. "Mariscos" en Restaurantes
  // de Guadalajara mostraba "0 lugares" y "Sin negocios en Mariscos".
  // Con displayList, una píldora solo aparece si al menos un negocio
  // visible la tiene; si un filtro posterior la deja en 0, desaparece.
  // Al pulsar "Ver más" la lista crece y pueden aparecer más píldoras.
  const availableSubcats = React.useMemo(() => {
    if (!activeCat || activeCat === "explorar" || !displayList) return [];
    return getAvailableSubcats(displayList);
  }, [displayList, activeCat]);

  const finalDisplayList = React.useMemo(() => {
    if (!selectedSubcat || selectedSubcat === "todas") return displayList;
    const target = selectedSubcat.toLowerCase().trim();
    return displayList.filter(b => {
      const sub = (b.subcategory || "").toLowerCase();
      const typ = (b.type || "").toLowerCase();
      const tags = Array.isArray(b.tags) ? b.tags.join(" ").toLowerCase() : (b.tags || "").toLowerCase();
      return sub.includes(target) || typ.includes(target) || tags.includes(target);
    });
  }, [biz, displayList, selectedSubcat]);

  // "Ver más" de la categoría: tras cargar la tanda nueva, la vista se
  // desliza suave hasta la primera tarjeta nueva (Virtuoso scrollToIndex);
  // sin esto la lista crecía de golpe y la pantalla no se movía (brusco).
  // El botón guarda el índice y la lista actuales; el efecto solo desplaza
  // si la lista creció para esa misma lista (ciudad/categoría/subcategoría).
  const virtuosoRef = React.useRef(null);
  const categoryLoadMoreRef = React.useRef(null);
  const categoryListKey = JSON.stringify([activeCity, activeCat, selectedSubcat]);
  // "Ver más": índice del primer negocio del lote recién cargado. Solo
  // las primeras tarjetas de ese lote entran con load-more-in (fade +
  // bajada escalonada desde donde estaba el botón); el resto no anima.
  // Se limpia LOAD_MORE_WINDOW_MS después de que el lote llega para que
  // la clase no quede puesta.
  const [newBatchFrom, setNewBatchFrom] = React.useState(null);
  // Cascada del lote inicial (demo #2 de "15 animaciones"): al entrar,
  // las primeras 20 tarjetas suben una tras otra (fade-in-bottom con
  // retraso escalonado, tope 0,6 s). Solo el lote inicial; lo que llega
  // con "Ver más" sigue con load-more-in. La ventana se abre cuando
  // aparecen los primeros negocios y se cierra 1,3 s después (retraso
  // máximo + duración), para que las filas de Virtuoso no re-animen al
  // remontarse al bajar y subir.
  const [cascadeActive, setCascadeActive] = React.useState(false);
  const cascadeStartedRef = React.useRef(false);
  React.useEffect(() => {
    if (cascadeStartedRef.current || finalDisplayList.length === 0) return;
    cascadeStartedRef.current = true;
    setCascadeActive(true);
    const t = window.setTimeout(() => setCascadeActive(false), CASCADE_WINDOW_MS);
    return () => window.clearTimeout(t);
  }, [finalDisplayList.length]);
  React.useEffect(() => {
    const pending = categoryLoadMoreRef.current;
    if (!pending) return;
    if (pending.key !== categoryListKey) { categoryLoadMoreRef.current = null; setNewBatchFrom(null); return; }
    if (finalDisplayList.length > pending.index) {
      categoryLoadMoreRef.current = null;
      virtuosoRef.current?.scrollToIndex({ index: pending.index, align: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    } else if (!loadingMore) {
      // La carga falló o no trajo nada nuevo: no desplazar.
      categoryLoadMoreRef.current = null;
      setNewBatchFrom(null);
    }
  }, [finalDisplayList.length, loadingMore, categoryListKey]);
  // La marca del lote nuevo se limpia LOAD_MORE_WINDOW_MS después de que
  // el lote llega. Cubre los dos botones "Ver más" (categoría
  // con Virtuoso y resultados de búsqueda): ambos crecen displayList.
  React.useEffect(() => {
    if (newBatchFrom === null) return;
    if (displayList.length <= newBatchFrom) return;
    const t = window.setTimeout(() => setNewBatchFrom(null), LOAD_MORE_WINDOW_MS);
    return () => window.clearTimeout(t);
  }, [displayList.length, newBatchFrom]);

  const isOpen = React.useCallback((b) => isOpenNow(b, city?.timezone || "America/Mexico_City"), [city?.timezone]);


  const nearbyList = React.useMemo(() => {
    if (!allNearby || !allNearby.length) return [];
    let list = allNearby.filter(b => b._km <= nearbyRadius);
    if (activeCat !== "todas" && activeCat !== "explorar") {
      list = list.filter(b => b.category === activeCat);
    }
    if (nearbyFilter === "open") list = list.filter(b => isOpen(b));
    return list;
  }, [allNearby, nearbyRadius, nearbyFilter, activeCat, isOpen]);

  // Lo ya pintado se queda (14 dic 2026, parpadeos): la lista por
  // horario y antojos pintan primero con el pool de respaldo (20
  // pines) y al llegar la ciudad completa la membresía del corte
  // cambiaba y las tarjetas se intercambiaban. Se recuerda lo pintado
  // por ciudad+franja (y por ciudad en antojos) y la oleada nueva solo
  // rellena huecos; ver lib/stableSectionList.js.
  const stableTimeRef = React.useRef({ key: null, ids: [] });
  const stableAntojosRef = React.useRef({ key: null, value: null });

  // Lista por horario sin la trampa del pool corto (16 dic 2026,
  // Jonathan: «Para cerrar el día» salía puro Qin). El pool de
  // respaldo (mapPins, 20 ordenados por plan) pintaba primero y
  // stabilizeByIds congelaba esos 8 aunque llegara la ciudad
  // completa. Ahora la sección espera el pool completo de la ciudad
  // activa con su esqueleto (reserva el mismo espacio, sin salto) y
  // solo pinta una vez, ya revuelta entre todos los candidatos. Si
  // el pool completo tarda demasiado (red lenta o fallo), a los 6 s
  // se pinta con el respaldo SIN registrarlo como estable: cuando
  // el completo llegue, se revuelve una sola vez entre todos.
  const timeFullPoolReady = timeBasedBizCity === activeCity;
  const [timePoolFallbackCity, setTimePoolFallbackCity] = React.useState(null);
  React.useEffect(() => {
    if (!activeCity || timeFullPoolReady) return undefined;
    const timer = setTimeout(() => setTimePoolFallbackCity(activeCity), 6000);
    return () => clearTimeout(timer);
  }, [activeCity, timeFullPoolReady]);
  const timePoolFallback = !timeFullPoolReady && timePoolFallbackCity === activeCity;
  const timeListWaiting = !timeFullPoolReady && !timePoolFallback;

  const timeBasedListsMemo = React.useMemo(() => {
    // La franja sale de la hora (nowHour) y el «abierto ahora» de la
    // firma de estados (openSig): se re-evalúan al cambiar la hora o
    // al abrir/cerrar un negocio, sin repintar cada minuto (tanda 3).
    const h = nowHour;
    const { key: slotKey, title: listTitle } = getTimeSlot(h);

    // El pool es la ciudad completa (sin ordenar por plan). Mientras
    // no llega, la sección no pinta con el respaldo corto (16 dic
    // 2026: ese pool viene ordenado por plan y congelaba puros Qin);
    // solo tras la espera larga se usa mapPins, sin estabilizar.
    if (timeListWaiting) {
      return { listTitle, slotKey, timeList: [], sportsList: [], showActiva: h >= 6 && h < 18 };
    }
    const pool = timeFullPoolReady ? timeBasedBiz : mapPins;

    // Franja según la hora + abiertos ahora (según su horario).
    let timeList = pool.filter(b => {
      if (!isNear(b, userCoords, activeCity)) return false;
      if (!spotForSlot(b, slotKey)) return false;
      return getMinutesToClose(b) > 0;
    });

    if (timeList.length === 0) {
      timeList = pool.filter(b => isNear(b, userCoords, activeCity) && isFoodSpot(b) && getMinutesToClose(b) > 0);
    }

    // Sin plan: todos compiten en igualdad; orden aleatorio con la
    // semilla de esta carga, tope de 2 tarjetas por marca y solo 8
    // en pantalla. Lo pintado desde el pool completo se queda en
    // esta ciudad+franja (parpadeos); lo del respaldo tardío no se
    // registra, para revolver una vez al llegar el pool completo.
    const stableKey = `${activeCity}|${slotKey}`;
    timeList = stabilizeByIds(
      timeFullPoolReady && stableTimeRef.current.key === stableKey ? stableTimeRef.current.ids : [],
      // 24 candidatos con tope por marca: stabilizeByIds corta a 8 y
      // si algo pintado cierra, el hueco se rellena de esta reserva.
      selectTimeList(timeList, timeListSeedRef.current, 24),
      8,
    );

    const sportsList = mapPins.filter(b => isNear(b, userCoords, activeCity) && (b.category === "fitness" || b.category === "unidad deportiva")).sort((a, b) => {
      const planDiff = (b.plan || 0) - (a.plan || 0);
      if (planDiff !== 0) return planDiff;
      return seededRand(a.id, CURRENT_SEED) - seededRand(b.id, CURRENT_SEED);
    }).slice(0, 8);

    const showActiva = h >= 6 && h < 18;

    return { listTitle, slotKey, timeList, sportsList, showActiva };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- openSig es el disparador: al abrir/cerrar un negocio se re-evalúa el «abierto ahora»
  }, [mapPins, timeBasedBiz, activeCity, nowHour, openSig, userCoords, timeFullPoolReady, timeListWaiting]);

  // «¿Qué se te antoja?» — mismo pool que las listas por horario
  // (toda la ciudad, respaldo mapPins) y mismo «abierto ahora» de la
  // ficha (`isOpen`). Solo antojos con al menos un lugar abierto ahora y
  // con foto; si no queda ninguno, la sección no se monta.
  const antojosGroups = React.useMemo(() => {
    const pool = timeBasedBiz.length > 0 ? timeBasedBiz : mapPins;
    const groups = deriveAntojos(pool.filter(b => isNear(b, userCoords, activeCity)), isOpen);
    return stabilizeAntojoGroups(
      stableAntojosRef.current.key === activeCity ? stableAntojosRef.current.value : null,
      groups,
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps -- openSig es el disparador, igual que en las listas por horario
  }, [mapPins, timeBasedBiz, activeCity, isOpen, openSig, userCoords]);

  // Registrar lo pintado para que la siguiente oleada no lo intercambie.
  // Solo desde el pool completo: lo pintado con el respaldo tardío no
  // se registra, para que al llegar la ciudad completa se revuelva
  // una sola vez entre todos los candidatos (16 dic 2026, puro Qin).
  React.useEffect(() => {
    if (timeFullPoolReady && timeBasedListsMemo.timeList.length > 0) {
      stableTimeRef.current = {
        key: `${activeCity}|${timeBasedListsMemo.slotKey}`,
        ids: timeBasedListsMemo.timeList.map((b) => b.id),
      };
    }
  }, [timeBasedListsMemo, activeCity, timeFullPoolReady]);
  React.useEffect(() => {
    if (antojosGroups.length > 0) {
      stableAntojosRef.current = { key: activeCity, value: snapshotAntojoGroups(antojosGroups) };
    }
  }, [antojosGroups, activeCity]);

  const activeBannersMemo = React.useMemo(() => {
    const today = todayUtc;
    const todayMD = today.slice(5);
    return banners.filter(bn => {
      if (!bn) return false;
      if (!bn.active) return false;
      if (!isNear(bn, userCoords, activeCity)) return false;
      if (bn.repeat_yearly) {
        const startMD = bn.start_date ? bn.start_date.slice(5) : "01-01";
        const endMD = bn.end_date ? bn.end_date.slice(5) : "12-31";
        return todayMD >= startMD && todayMD <= endMD;
      }
      if (bn.start_date && today < bn.start_date) return false;
      if (bn.end_date && today > bn.end_date) return false;
      if (!bn.img_url) return false;
      return true;
    });
  }, [banners, activeCity, todayUtc, userCoords]);

  // El SEO de la página (título, descripción, canónica) lo pone
  // useAppSEO en App.jsx — aquí NO se calcula: las variables
  // currentTitle/currentDesc/canonicalUrl existían pero nunca se usaban
  // (INICIO-E6, 4 dic 2026) y la canónica de categoría vive en
  // useAppSEO con su /c/ incluido.
  // Track already-shown IDs so 🎲 never repeats until the full pool is exhausted
  const surpriseSeenRef = React.useRef(new Set());

  const handleExperienceTap = (exp) => {
    articleNavigate(`/revista/${activeCity}/${createSlug(exp.title)}`, { state: { articleOrigin: true } });
  };

  // La ciudad solo está vacía si no tiene ningún contenido: ni negocios,
  // ni experiences (tours/artículos), ni eventos aprobados en la ciudad.
  const hasCityExperiences = experiences.some(e => isNear(e, userCoords, activeCity));
  const hasCityEvents = (events || []).some(ev => ev.status === 'approved' && isNear(ev, userCoords, activeCity));

  // Etiqueta de la categoría activa (undefined en "Explorar" / "Todas").
  const categoryLabel = (activeCat && activeCat !== 'explorar' && activeCat !== 'todas')
    ? (cats.find(c => c.id === activeCat)?.label || activeCat)
    : undefined;

  // La tarjeta genérica de "ciudad vacía" y la de categoría nunca deben
  // mostrarse a la vez: la de categoría solo sale cuando la genérica no sale.
  const showGenericEmpty = !search && dbReady && !pinsLoading && shouldShowCityEmptyState({
    hasBusinesses: mapPins.filter(b => isNear(b, userCoords, activeCity)).length > 0,
    hasExperiences: hasCityExperiences,
    hasEvents: hasCityEvents,
  });

  return (
    <div data-city-home={activeCity} className={isBackground ? "home-covered" : undefined} style={{ paddingBottom: 84, position: "relative", ...viewStyle }}>
          {/* ── HERO HEADER ── isBackground baja al hero: es la
              señal de entrada del keep-alive para que la frase de
              la píldora alterne cada vez que se vuelve al inicio
              (14 dic 2026, Jonathan), sin temporizador. */}
          <HomeHero dark={dark} T={T} t={t} search={search} setSearch={setSearch} locating={locating} detectCity={detectCity} userCoords={userCoords} dbReady={dbReady} cats={cats} activeCat={activeCat} setActiveCat={setActiveCat} activeCity={activeCity} city={city} cities={cities} haptic={haptic} detectedTown={detectedTown} onSurprise={() => { haptic("light"); setShowSurprise(true); }} navigate={navigate} cityImg={cityImg} isBackground={isBackground} />

          {/* ── DEL DÍA (8 dic 2026) ── solo el menú del día. «Lo más
              buscado hoy» se quitó el 9 dic 2026 (se veía mal: solo las
              búsquedas de prueba de Jonathan). El clima ya no vive aquí:
              opción A (8 dic 2026) lo pone mínimo (solo emoji y grados)
              en el hero, arriba del buscador. La pieza se oculta sola si
              no tiene datos (sin huecos ni errores visibles). Solo en
              «explorar» y sin búsqueda, como el resto de secciones. */}
          {!search && activeCat === "explorar" && (
            <DailySpecialsSection activeCity={activeCity} cities={cities} dark={dark} T={T} t={t} navigate={navigate} />
          )}

          {/* ── CERCA DE TI ── negocios a ≤15 km por distancia real, sin
              importar la ciudad activa (28 nov 2026). Va ANTES del aviso
              de ciudad vacía: si la ciudad detectada no tiene negocios
              pero sí hay cercanos (Punto Sur con ciudad «San Agustín»),
              los resultados no quedan tapados por el aviso. Sin GPS o
              sin cercanos no se monta nada: sin botones de reintento ni
              mensajes de error visibles. Cada tarjeta muestra su
              distancia y abre la ficha con el toque de siempre. Solo se
              monta con negocios de la ciudad activa o su zona
              metropolitana (29 nov 2026): al cambiar a otra ciudad, la
              lista vieja del GPS no se pinta bajo la ciudad nueva. */}
          {!search && activeCat === "explorar" && nearbyInCity.length > 0 && (
            <SquareCarousel title={t("home_cerca_de_ti", "Cerca de ti")} list={nearbyInCity} handleCardTap={handleCardTap} getThumbUrl={getThumbUrl} CAT_EMOJI={CAT_EMOJI} T={T} FONT_BIZ={FONT_BIZ} showDistance />
          )}

          {/* ── EMPTY CITY STATE ── */}
          {showGenericEmpty && (
            <CityEmptyState
              activeCity={activeCity}
              userCoords={userCoords}
              cities={cities}
              T={T}
              dark={dark}
              category={categoryLabel}
              onSelectCity={ctx.handleCitySelect}
            />
          )}




          {/* ── SEARCH RESULTS ── */}
          {search && (() => {
            const query = search.toLowerCase();
            const qWords = query.split(/\s+/).filter(Boolean);
            const matchingEvents = (events || []).filter(ev => {
              if (ev.status !== 'approved' || !isNear(ev, userCoords, activeCity)) return false;
              return eventMatchesQuery(search, ev);
            });
            const isEventQuery = qWords.some(w => w === "evento" || w === "eventos");
            // Total real de resultados (INICIO-E1, 4 dic 2026): el total
            // del conteo del servidor, no la página cargada (20 por
            // tanda). Mientras el conteo no llega, lo cargado.
            const totalResults = (businessTotalCount ?? displayList.length) + matchingEvents.length;
            
            const EventosBlock = () => matchingEvents.length > 0 ? (
              <div style={{ marginBottom: 10, marginTop: isEventQuery ? 0 : 20 }}>
                <h3 style={{ fontSize: 14, fontWeight: 700, color: T.text, margin: "0 0 10px 0" }}>{t("eventos", "Eventos")} ({matchingEvents.length})</h3>
                <div className="scroll-fade-x" style={{ display: "flex", overflowX: "auto", gap: 12, paddingBottom: 10, margin: "0 -20px", padding: "0 20px", scrollbarWidth: "none" }}>
                  {matchingEvents.map(ev => {
                    const posterUrl = ev.img_url || ev.img || ev.poster_url;
                    return (
                      <button type="button" aria-label={`Ver evento: ${ev.title}`} key={ev.id} className="press" onClick={() => { handleEventTap(ev); }} style={{ width: 140, height: 180, padding: 0, textAlign: "left", fontFamily: "inherit", borderRadius: 14, background: `transparent url('${getThumbUrl(posterUrl, 400, 500)}') center/cover`, border: `1px solid ${T.border}`, cursor: "pointer", flexShrink: 0, boxShadow: T.shadow, position: "relative", overflow: "hidden" }}>
                        <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, background: "linear-gradient(transparent, rgba(0,0,0,0.85))", padding: "20px 10px 10px", color: "#fff", fontSize: 12, fontWeight: 700, lineHeight: 1.2 }}>
                          {ev.title}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null;

            return (
              <div style={{ padding: "16px 20px 0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                  <span style={{ fontFamily: "var(--heading)", fontWeight: 900, letterSpacing: "-0.5px", fontSize: 20, color: T.text }}>"{search}"</span>
                  <span style={{ fontSize: 12, color: T.sub, fontWeight: 600 }}>{totalResults} {totalResults === 1 ? t("resultado", "resultado") : t("resultados", "resultados")}</span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  {(!dbReady || (!businessListReady && !businessListError)) && [1, 2].map(i => <CardSk key={i} dark={dark} />)}
                  
                  {isEventQuery && <EventosBlock />}

                  {dbReady && businessListReady && displayList.length > 0 && !showAllSearchResults && <SearchSuggestions results={displayList} cats={cats} userCoords={userCoords} T={T} onSelect={handleCardTap} onViewAll={() => setShowAllSearchResults(true)} />}
                  {dbReady && businessListReady && showAllSearchResults && displayList.length > 0 && displayList.map((b, index) => {
                    const dist = userCoords ? getKm(userCoords.lat, userCoords.lng, parseFloat(b.lat), parseFloat(b.lng)) : null;
                    const distStr = dist !== null ? (dist < 1 ? `${Math.round(dist * 1000)}m` : `${dist.toFixed(1)}km`) : null;
                    // Igual que la lista de categoría: primeras tarjetas
                    // del lote nuevo de "Ver más" con load-more-in
                    // escalonado; lote inicial (20 primeras) en cascada.
                    const isNewBatch = newBatchFrom !== null && index >= newBatchFrom && index < newBatchFrom + LOAD_MORE_ANIMATED_MAX;
                    const isInitialBatch = cascadeActive && index < 20;
                    const batchClass = isNewBatch ? 'load-more-in' : isInitialBatch ? 'cascade-in' : undefined;
                    const batchStyle = { paddingBottom: 14, ...(isNewBatch ? { animationDelay: `${loadMoreDelayS(index - newBatchFrom)}s` } : isInitialBatch ? { animationDelay: `${cascadeDelayS(index)}s` } : {}) };
                    if (["premium", "elite", "fideliza"].includes(b.plan)) {
                      return <div key={b.id} className={batchClass} style={batchStyle}><FeaturedCard b={b} T={T} dark={dark} isFav={favIds.includes(b.id)} toggleFav={toggleFav} onTap={handleCardTap} goWhatsApp={goWhatsApp} goDir={goDir} doShare={doShare} distStr={distStr} realFavs={globalFavCounts[b.id] || 0} revealInstant={isInitialBatch} /></div>;
                    } else if (["destacado", "pro"].includes(b.plan)) {
                      return <div key={b.id} className={batchClass} style={batchStyle}><DestacadoCard b={b} T={T} dark={dark} isFav={favIds.includes(b.id)} toggleFav={toggleFav} onTap={handleCardTap} distStr={distStr} realFavs={globalFavCounts[b.id] || 0} revealInstant={isInitialBatch} /></div>;
                    } else {
                      return <div key={b.id} className={batchClass} style={batchStyle}><CompactCard b={b} T={T} dark={dark} isFav={favIds.includes(b.id)} toggleFav={toggleFav} onTap={handleCardTap} distStr={distStr} realFavs={globalFavCounts[b.id] || 0} revealInstant={isInitialBatch} /></div>;
                    }
                  })}
                  {dbReady && businessListReady && showAllSearchResults && hasMore && (
                    <div style={{ display: 'flex', justifyContent: 'center', padding: '16px 0' }}>
                      <button
                        onClick={() => { setNewBatchFrom(displayList.length); loadPaginatedBiz(false); }}
                        disabled={loadingMore}
                        style={{ padding: '10px 28px', borderRadius: 20, border: `1px solid ${T.border}`, background: 'none', color: T.text, fontWeight: 700, fontSize: 14, cursor: loadingMore ? 'default' : 'pointer', opacity: loadingMore ? 0.5 : 1 }}
                      >{loadingMore ? t("cargando", "Cargando...") : t("ver_mas", "Ver más")}</button>
                    </div>
                  )}
                  
                  {dbReady && !isEventQuery && matchingEvents.length > 0 && <EventosBlock />}
                  
                  {dbReady && businessListReady && displayList.length === 0 && matchingEvents.length === 0 && (() => {


                    return (
                      <div style={{ padding: "10px 0 30px" }}>
                        <div style={{ fontSize: 15, color: T.sub, marginBottom: 20, textAlign: "center", padding: "0 10px", lineHeight: 1.4 }}>
                          {t("home_no_resultados_para", "No encontramos resultados para")} <strong style={{ color: T.text }}>"{search}"</strong>. <br/>{t("home_explora_ciudad", "Explora la ciudad:")}
                        </div>
                        
                        <SearchRecoveryLinks activeCity={activeCity} cities={cities} T={T} dark={dark} onSelect={category => { setSearch(''); setActiveCat(category); }} />

                        <div style={{ textAlign: "center", padding: "20px", background: dark ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.01)", borderRadius: 20, border: `1px dashed ${T.border}` }}>
                          <div style={{ fontSize: 14, fontWeight: 700, color: T.text, marginBottom: 6 }}>{t("home_conoces_lugar", "¿Conoces este lugar?")}</div>
                          <div style={{ fontSize: 13, color: T.sub, marginBottom: 16, opacity: 0.8 }}>{t("home_ayudanos_agregarlo", "Ayúdanos a agregarlo al mapa de la ciudad.")}</div>
                          <button 
                            className="press" 
                            onClick={() => { 
                               if (!user) { 
                                 setShowAuth(true); 
                               } else { 
                                 setShowAddBiz(true); 
                               }
                            }} 
                            style={{ background: "#0ea5e9", color: "#fff", border: "none", borderRadius: 20, padding: "12px 24px", fontSize: 14, fontWeight: 800, cursor: "pointer", boxShadow: "0 4px 12px rgba(14, 165, 233, 0.3)", display: "inline-block", fontFamily: "inherit" }}
                          >
                            + {t("sugerir_lugar", "Sugerir lugar")}
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            );
          })()}


          
          {/* ── BANNERS ── */}
          {/* Mientras la carga principal no termina, BannerSlider reserva
              el hueco del banner (loading) para que nada salte al aparecer;
              si ya cargó y no hay banners, no reserva nada. */}
          {!search && activeCat === "explorar" && (
            <BannerSlider activeBanners={activeBannersMemo} loading={homeCoreCity !== activeCity && !dbError} />
          )}

          {/* ── CARRUSEL DE MENÚS ── A2 compacto dividido (10 dic 2026):
              solo negocios con menú de la ciudad activa; abre el menú
              directo para pedir. Oculto sin menús. */}
          {!search && activeCat === "explorar" && (
            <MenuCarousel T={T} />
          )}

          {/* ── EVENTOS ── */}
          {!search && activeCat === "explorar" && <HomeEvents events={events} activeCity={activeCity} userCoords={userCoords} dbReady={dbReady} secondaryReady={homeSecondaryCity === activeCity} dark={dark} t={t} lang={lang} handleEventTap={handleEventTap} T={T} city={city} cities={cities} />}

          {/* ── EXPLORAR SECTION ── */}
          {!search && activeCat === "explorar" && <div id="explorar-section">
            {(() => {
              const { slotKey, timeList } = timeBasedListsMemo;
              if (timeList.length === 0) return (pinsLoading || !dbReady || timeListWaiting) ? <TimeListSk dark={dark} /> : null;
              // El título viene de lib/timeBasedLists.js (fuera de esta fase):
              // se traduce aquí por su clave de franja horaria.
              const timeTitle = slotKey === "night" ? t("home_para_cerrar_dia", "Para cerrar el día") : slotKey === "lunch" ? t("home_hora_comer", "Hora de comer") : t("home_para_iniciar_dia", "Para iniciar el día");
              return (
                <SquareCarousel title={timeTitle} list={timeList} handleCardTap={handleCardTap} getThumbUrl={getThumbUrl} CAT_EMOJI={CAT_EMOJI} T={T} FONT_BIZ={FONT_BIZ} />
              );
            })()}

            {(experiences?.length || 0) > 0
              ? <TopImperdibles experiences={experiences} T={T} FONT_BIZ={FONT_BIZ} city={city} />
              : ((pinsLoading || !dbReady) ? <ImperdiblesSk dark={dark} /> : null)}

            {antojosGroups.length > 0 && (
              <AntojosSection
                groups={antojosGroups}
                T={T}
                cityName={(city || activeCity || "").split(",")[0]}
                onSelect={handleCardTap}
                onSeeAll={(term) => setSearch(term)}
              />
            )}

            {/* ── LUGARES INCREÍBLES ── top 5 de `lugares` de la ciudad
                por rating, con fuente propia en el store (loadTopLugares);
                el componente no se monta con menos de 3. */}
            <TopLugaresIncreibles businesses={topLugares} T={T} city={city} cities={cities} handleCardTap={handleCardTap} />

          </div>}

          {/* ── FAVORITOS DE LA CIUDAD ── */}
          {!search && activeCat === "explorar" && <HomeTopGrids ratedStatus={isRatedRecovery ? ratedRecoveryStatus : null} topFavs={topFavsMemo} showMoreTopFavs={showMoreTopFavs} setShowMoreTopFavs={setShowMoreTopFavs} topRated={topRatedMemo} showMoreTopRated={showMoreTopRated} setShowMoreTopRated={setShowMoreTopRated} userCoords={userCoords} getKm={getKm} dark={dark} T={T} favIds={favIds} toggleFav={toggleFav} handleCardTap={handleCardTap} globalFavCounts={globalFavCounts} t={t} />}




          {/* ── TODOS LOS NEGOCIOS POR CATEGORÍA ── */}
          {!search && activeCat !== "explorar" && <div id="all-biz-section" style={{ padding: "6px 20px 0" }}>
            <div style={{ textAlign: "center", marginBottom: availableSubcats.length > 0 ? 12 : 16 }}>
              {!dbReady ? <div style={{ display: "flex", justifyContent: "center", marginBottom: 6 }}><Sk w="60%" h={26} r={6} dark={dark} /></div> : <h1 style={{ fontFamily: "var(--heading)", fontWeight: 900, letterSpacing: "-0.5px", fontSize: 26, color: T.text, margin: "0 0 6px 0", padding: 0, textAlign: "center" }}>{t(cats.find(c => c.id === activeCat)?.label || activeCat)} {lang === 'en' ? 'in' : 'en'} {(city || "").split(',')[0]}</h1>}
              {!dbReady ? <div style={{ display: "flex", justifyContent: "center" }}><Sk w="80%" h={14} r={4} dark={dark} /></div> : <h2 style={{ fontSize: 13, color: T.sub, fontWeight: 500, margin: 0, lineHeight: 1.4, textAlign: "center" }}>{getCategoryDesc(activeCat, cats.find(c => c.id === activeCat)?.label, city)}</h2>}
            </div>

            {/* ── BARRA DE SUBCATEGORÍAS ── */}
            {dbReady && businessListReady && availableSubcats.length > 0 && (
              <SlidingCategoryTrack dark={dark} selectedKey={selectedSubcat}  
                style={{
                  display: "flex",
                  gap: 6,
                  overflowX: "auto",
                  paddingBottom: 14,
                  scrollbarWidth: "none",
                  msOverflowStyle: "none",
                  WebkitOverflowScrolling: "touch",
                  justifyContent: availableSubcats.length <= 3 ? "safe center" : "flex-start",
                }}
                // "safe center": centrada solo si cabe; si las píldoras
                // desbordan (p. ej. 3 subtipos largos como en Restaurantes
                // de Tlaquepaque), cae a flex-start. Con "center" a secas
                // el desborde izquierdo queda fuera del origen de scroll
                // y la primera píldora ("Todos") salía cortada sin poder
                // deslizarse hasta ella.
                // Desvanecido solo cuando la barra puede desbordar: con
                // 3 o menos subcategorías va centrada y no hay nada que
                // deslizar (el velo taparía la última píldora).
                className={availableSubcats.length > 3 ? "no-scrollbar scroll-fade-x" : "no-scrollbar"}
              >
                <button
                  className="press"
                  aria-pressed={selectedSubcat === "todas"}
                  onClick={() => setSelectedSubcat("todas")}
                  style={{
                    padding: "5px 12px",
                    borderRadius: 20,
                    fontSize: 12,
                    fontWeight: 700,
                    whiteSpace: "nowrap",
                    border: selectedSubcat === "todas" ? "none" : `1px solid ${dark ? "#3F3F46" : "#E4E4E7"}`,
                    background: selectedSubcat === "todas" 
                      ? (dark ? "#FAFAFA" : "#18181B") 
                      : (dark ? "#27272A" : "#FFFFFF"),
                    color: selectedSubcat === "todas" 
                      ? (dark ? "#18181B" : "#F4F4F5") 
                      : (dark ? "#FAFAFA" : "#18181B"),
                    cursor: "pointer",
                    boxShadow: "none",
                    flexShrink: 0,
                    transition: "background-color 0.2s cubic-bezier(0.16, 1, 0.3, 1), color 0.2s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.2s cubic-bezier(0.16, 1, 0.3, 1), border-width 0.2s cubic-bezier(0.16, 1, 0.3, 1)"
                  }}
                >
                  {t("home_todos", "Todos")}
                </button>
                {availableSubcats.map(sub => {
                  const isSelected = selectedSubcat.toLowerCase() === sub.toLowerCase();
                  return (
                    <button
                      key={sub}
                      className="press"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedSubcat(isSelected ? "todas" : sub)}
                      style={{
                        padding: "5px 12px",
                        borderRadius: 20,
                        fontSize: 12,
                        fontWeight: 700,
                        whiteSpace: "nowrap",
                        border: isSelected ? "none" : `1px solid ${dark ? "#3F3F46" : "#E4E4E7"}`,
                        background: isSelected 
                          ? (dark ? "#FAFAFA" : "#18181B") 
                          : (dark ? "#27272A" : "#FFFFFF"),
                        color: isSelected 
                          ? (dark ? "#18181B" : "#F4F4F5") 
                          : (dark ? "#FAFAFA" : "#18181B"),
                        cursor: "pointer",
                        boxShadow: "none",
                        flexShrink: 0,
                        transition: "background-color 0.2s cubic-bezier(0.16, 1, 0.3, 1), color 0.2s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.2s cubic-bezier(0.16, 1, 0.3, 1), border-width 0.2s cubic-bezier(0.16, 1, 0.3, 1)"
                      }}
                    >
                      {sub}
                    </button>
                  );
                })}
              </SlidingCategoryTrack>
            )}

            <div style={{ flexDirection: "column", gap: 14 }}>
              {(!dbReady || (!businessListReady && !businessListError)) && <div role="status" aria-label={t("home_cargando_negocios_cat", "Cargando negocios de esta categoría")}>{[1, 2, 3].map(i => <CardSk key={i} dark={dark} />)}</div>}
              {dbReady && businessListError && <div role="status" style={{ padding: 24, textAlign: "center", color: T.sub }}><p>{t("home_error_cargar_negocios", "No se pudieron cargar los negocios.")}</p><button type="button" onClick={() => loadPaginatedBiz()} disabled={loadingMore}>{loadingMore ? t("cargando", "Cargando…") : t("home_reintentar", "Reintentar")}</button></div>}
              {dbReady && businessListReady && finalDisplayList.length > 0 && (
                // PARPADEO-CATEGORIA (4 dic 2026, Jonathan): la lista de
                // categoría NO lleva animación de contenedor. Antes la
                // envolvía el componente BusinessListTransition (opacidad
                // 0 + 8 px abajo, 240 ms) y encima cada tarjeta lleva su
                // propio fundido Reveal de 0,8 s: doble animación =
                // parpadeo al entrar. Queda solo el fundido por tarjeta.
                <Virtuoso
                  ref={virtuosoRef}
                  useWindowScroll
                  data={finalDisplayList}
                  // Las tarjetas ya vistas no se desmontan al salir de vista:
                  // sin margen, Virtuoso desmonta las filas fuera de pantalla
                  // y al volver a subir se remontan desde cero y se ven cargar
                  // de nuevo (bug reportado en /:ciudad/c/:categoría). Un
                  // viewport de margen arriba y abajo mantiene montadas las
                  // vecinas; las lejanas siguen virtualizándose.
                  increaseViewportBy={{ top: 1000, bottom: 1000 }}
                  // Sin autollenado al bajar: la paginación de la categoría es
                  // solo con el botón "Ver más". Antes, al bajar, la lista
                  // cargaba más negocios sola y el botón se desplazaba
                  // (o desaparecía) antes de poder pulsarlo.
                  computeItemKey={(index, b) => b.id}
                  itemContent={(index, b) => {
                    const dist = userCoords ? getKm(userCoords.lat, userCoords.lng, parseFloat(b.lat), parseFloat(b.lng)) : null;
                    const distStr = dist !== null ? (dist < 1 ? `${Math.round(dist * 1000)}m` : `${dist.toFixed(1)}km`) : null;
                    // Lote nuevo de "Ver más": load-more-in escalonado
                    // (solo las primeras LOAD_MORE_ANIMATED_MAX). Lote
                    // inicial (20 primeras, solo mientras la ventana de
                    // entrada está abierta): cascada. El transform no
                    // cambia la altura que Virtuoso mide (offsetHeight),
                    // así que no pelea con su medición ni con el scroll
                    // suave.
                    const isNewBatch = newBatchFrom !== null && index >= newBatchFrom && index < newBatchFrom + LOAD_MORE_ANIMATED_MAX;
                    const isInitialBatch = cascadeActive && index < 20;
                    const batchClass = isNewBatch ? 'load-more-in' : isInitialBatch ? 'cascade-in' : undefined;
                    const batchStyle = { paddingBottom: 14, ...(isNewBatch ? { animationDelay: `${loadMoreDelayS(index - newBatchFrom)}s` } : isInitialBatch ? { animationDelay: `${cascadeDelayS(index)}s` } : {}) };

                    if (["premium", "elite", "fideliza"].includes(b.plan)) {
                      return <div className={batchClass} style={batchStyle}><FeaturedCard b={b} T={T} dark={dark} isFav={favIds.includes(b.id)} toggleFav={toggleFav} onTap={handleCardTap} goWhatsApp={goWhatsApp} goDir={goDir} doShare={doShare} distStr={distStr} realFavs={globalFavCounts[b.id] || 0} revealInstant={isInitialBatch} /></div>;
                    } else if (["destacado", "pro"].includes(b.plan)) {
                      return <div className={batchClass} style={batchStyle}><DestacadoCard b={b} T={T} dark={dark} isFav={favIds.includes(b.id)} toggleFav={toggleFav} onTap={handleCardTap} distStr={distStr} realFavs={globalFavCounts[b.id] || 0} revealInstant={isInitialBatch} /></div>;
                    } else {
                      return <div className={batchClass} style={batchStyle}><CompactCard b={b} T={T} dark={dark} isFav={favIds.includes(b.id)} toggleFav={toggleFav} onTap={handleCardTap} distStr={distStr} realFavs={globalFavCounts[b.id] || 0} revealInstant={isInitialBatch} /></div>;
                    }
                  }}
                  components={{
                    Footer: () => (
                      <div style={{ paddingBottom: 20 }}>
                        {loadingMore && [1, 2].map(i => <CardSk key={`more-${i}`} dark={dark} />)}
                      </div>
                    )
                  }}
                />
              )}
              {dbReady && businessListReady && finalDisplayList.length > 0 && hasMore && (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '16px 0 20px' }}>
                  <button
                    onClick={() => { categoryLoadMoreRef.current = { index: finalDisplayList.length, key: categoryListKey }; setNewBatchFrom(finalDisplayList.length); loadPaginatedBiz(false); }}
                    disabled={loadingMore}
                    style={{ padding: '10px 28px', borderRadius: 20, border: `1px solid ${T.border}`, background: 'none', color: T.text, fontWeight: 700, fontSize: 14, cursor: loadingMore ? 'default' : 'pointer', opacity: loadingMore ? 0.5 : 1 }}
                  >{loadingMore ? t("cargando", "Cargando...") : t("ver_mas", "Ver más")}</button>
                </div>
              )}
              {dbReady && businessListReady && finalDisplayList.length === 0 && (
                shouldShowCategoryEmptyState({ selectedSubcat, categoryLabel, showGenericEmpty }) ? (
                  <CityEmptyState
                    activeCity={activeCity}
                    category={categoryLabel}
                    userCoords={userCoords}
                    cities={cities}
                    T={T}
                    dark={dark}
                    onSelectCity={ctx.handleCitySelect}
                  />
                ) : selectedSubcat !== "todas" ? (
                  <div style={{ textAlign: "center", padding: "32px 0", color: T.sub }}>
                    <Icon name="search" size={36} color={dark ? "#A1A1AA" : T.border} />
                    <p style={{ fontWeight: 700, color: T.text, marginTop: 14, marginBottom: 6 }}>
                      <>{t("home_sin_negocios_en", "Sin negocios en")} "{selectedSubcat}"</>
                    </p>
                    <button
                      onClick={() => setSelectedSubcat("todas")}
                      style={{
                        marginTop: 6,
                        padding: "8px 16px",
                        background: dark ? "rgba(255,255,255,0.1)" : "#E4E4E7",
                        borderRadius: 12,
                        border: "none",
                        color: T.text,
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: "pointer"
                      }}
                    >
                      {t("home_ver_todas_opciones", "Ver todas las opciones")}
                    </button>
                  </div>
                ) : showGenericEmpty ? null : (
                  <div style={{ textAlign: "center", padding: "32px 0", color: T.sub }}>
                    <Icon name="search" size={36} color={dark ? "#A1A1AA" : T.border} />
                    <p style={{ fontWeight: 700, color: T.text, marginTop: 14, marginBottom: 6 }}>
                      {t("sin_negocios_cat", "Sin negocios en esta categoría")}
                    </p>
                    <p style={{ fontSize: 14 }}>{t("prueba_otra_cat", "Prueba otra categoría")}</p>
                  </div>
                )
              )}
            </div>
          </div>}
          {!search && raffles && raffles.length > 0 && <div style={{ padding: "20px 20px 0" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <span style={{ fontWeight: 800, fontSize: 16, color: T.text, display: "flex", alignItems: "center", gap: 6 }}><Icon name="gift" size={18} color="#D94F3D" /> {t("sorteos_semana", "Sorteos de la semana")}</span>
            </div>
            <div className="scroll-fade-x" style={{ display: "flex", gap: 12, overflowX: "auto", paddingBottom: 4 }}>
              {raffles.map(r => {
                const b = biz.find(x => x.id === r.biz_id);
                return <div key={r.id} onClick={() => { setSelected(b); navigate("detail"); }} style={{ minWidth: 260, flexShrink: 0, background: "linear-gradient(135deg, #FFF9E6, #FFF0B3)", borderRadius: 16, padding: "16px", border: "1.5px solid #FDE047", cursor: "pointer" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                    <div style={{ width: 36, height: 36, borderRadius: 10, background: "#F59E0B", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", flexShrink: 0 }}><Icon name="gift" size={20} /></div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 900, fontSize: 14, color: "#92400E", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.title}</div>
                      <div style={{ fontSize: 11, color: "#B45309", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t("por", "Por")} {b?.name}</div>
                    </div>
                  </div>
                  <div style={{ background: "rgba(255,255,255,0.7)", borderRadius: 8, padding: "8px", textAlign: "center" }}>
                    <div style={{ fontSize: 12, fontWeight: 900, color: "#D97706" }}>{t("premio", "Premio")}: {r.prize}</div>
                  </div>
                </div>;
              })}
            </div>
          </div>}
          {!search && coupons.length > 0 && <div style={{ padding: "20px 20px 0" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <span style={{ fontWeight: 800, fontSize: 16, color: T.text }}>{t("cupones_activos", "Cupones activos")}</span>
            </div>
            <div className="scroll-fade-x" style={{ display: "flex", gap: 12, overflowX: "auto", paddingBottom: 4 }}>
              {coupons.map(c => {
                const b = biz.find(x => x.id === c.biz_id); return <div key={c.id} style={{ minWidth: 280, flexShrink: 0 }}>
                  <CouponCard 
                    coupon={c} 
                    bizName={b?.name || t("home_oferta_especial", "Oferta Especial")} 
                    dark={dark} 
                    T={T} 
                    onClick={() => { const cleanSlug = createSlug(b?.name || b?.id || ""); navigate(`/${b?.city_slug || activeCity}/${cleanSlug}`); }} 
                  />
                </div>;
              })}
            </div>
          </div>}


          {/* Footer */}
          <Footer />

          <SurpriseModal
            open={showSurprise}
            onClose={() => setShowSurprise(false)}
            mapPins={mapPins}
            events={events}
            experiences={experiences}
            activeCity={activeCity}
            userCoords={userCoords}
            isNear={isNear}
            dark={dark}
            T={T}
            handleCardTap={handleCardTap}
            handleEventTap={handleEventTap}
            handleExperienceTap={handleExperienceTap}
            city={city}
          />
        </div>
  );
}

