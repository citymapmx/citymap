import { CIVITATIS_PLATFORM } from '../lib/reservationPlatforms.js';
import '../components/detail/businessTypography.css';
import {isCatalogBusiness} from '../lib/storePresentation.js';
import BusinessHours from '../components/detail/BusinessHours.jsx';
import React, { useState, useEffect, useMemo, useRef, lazy, Suspense } from "react";
import { bookingButtonState } from "../lib/bookingButtonState.js";
import { formatWheelDayPill, eventCalendarDay } from "../lib/eventListing.js";
import { eventDayKey } from "../lib/homeEventSelection.js";
import { useQuery } from "@tanstack/react-query";
import { useGMapsStatus } from "../components/map/useGMaps.js";
import { FONT_BIZ } from "../lib/constants.js";
import { isPaidPlanKey } from "../lib/crearNegocio.js";
import { isBookingPath, bookingModalApplies } from "../lib/bookingLink.js";
import { buildMenuPath } from "../lib/menuRoute.js";
import GoogleReviewItem from '../components/detail/GoogleReviewItem.jsx';
import BusinessMapPreview from '../components/detail/BusinessMapPreview.jsx';
import VerifiedBadge from '../components/ui/VerifiedBadge.jsx';
import ReviewAvatar from '../components/ReviewAvatar.jsx';
import { reviewsForBusiness } from '../lib/reviewScope.js';
import TikTokBlock from '../components/detail/TikTokBlock.jsx';
import PlaceClip from '../components/detail/PlaceClip.jsx';
import { headerClipApplies, embedSectionApplies } from '../lib/placeClip.js';
import { detailThemeFor, detailFontFor, detailThemeBackground, detailThemeNoise } from '../lib/detailThemes.js';
import GalleryLayout from '../components/detail/GalleryLayout.jsx';
import { buildGalleryItems } from '../lib/galleryVideo.js';
import TeamUpcomingGames from '../components/detail/JaguaresGames.jsx';
import { upcomingTeamGames } from '../lib/teamGames.js';
import { sb } from '../lib/supabase.js';
import { getPrefetchedLoyaltyEntries } from '../lib/loyaltyMemberships.js';

import { useNavigate, useNavigationType, useLocation } from "react-router-dom";

import { m, AnimatePresence } from "framer-motion";
import { displayRating, businessShowsGoogleRating, formatReviewCount, shouldShowRating } from '../lib/googleRatings.js';
import { fetchGooglePlaceReviews } from '../lib/googlePlaceReviews.js';
import { useAppContext } from "../context/AppContext";
import { useUIStore } from "../store/useUIStore.js";
import { useDataStore } from "../store/useDataStore.js";
import { useAuthStore } from "../store/useAuthStore.js";
import { useShallow } from 'zustand/react/shallow';
import * as dbService from '../services/dbService';
import useTimeStore from "../store/useTimeStore.js";
import Icon from "../components/ui/Icon.jsx";
import { safeAreaTop } from "../lib/safeArea.js";
import OptimizedImage from "../components/ui/OptimizedImage.jsx";
import SaveHeartButton from "../components/ui/SaveHeartButton.jsx";
import CouponCard from "../components/ui/CouponCard.jsx";
import StarRow from "../components/ui/StarRow.jsx";
import { ErrorBoundary } from "../components/ErrorBoundary.jsx";
import { haptic } from "../lib/utils.js";
import { useTranslation } from "../hooks/useTranslation.js";
import { CAT_EMOJI, createSlug, formatPriceRange, getEventStatus, isOpenNow, getThumbUrl, getThumbSrcSet, SRCSET_BANNER, getCategoryDescription, parseMenuUrls, getScheduleStatus, getSmartScheduleInfo } from "../lib/utils";

const MapPicker = lazy(() => import('../components/map/MapPicker.jsx'));
const Gallery = lazy(() => import('../components/Gallery.jsx'));
const BookingModal = lazy(() => import('../components/BookingModal.jsx'));
const LoyaltyCardModal = lazy(() => import('../views/LoyaltyCardModal.jsx'));
// lazyWithTimeout y no React.lazy (14 dic 2026, auditoría de lo de
// hoy: la #747 arregló la hoja del evento deportivo y esta, la del
// negocio, quedó con React.lazy, que guarda para siempre la promesa
// rechazada de un chunk fallido tras un despliegue). Mismo patrón
// que EventDetailModal: boundary local + preload al abrir la ficha.
const ShareCardSheet = lazyWithTimeout(() => import('../components/ShareCardSheet.jsx'));
import CartStrip from '../components/store/CartStrip.jsx';
import MercadoLibreShowcase from '../components/MercadoLibreShowcase.jsx';
import { Helmet } from 'react-helmet-async';
import { readBizCacheEntry, readCachedHasMenuEntry, mergeCachedBusiness } from '../lib/offlineCache.js';
import { BIZ_DETAIL_CACHE_TTL_MS } from '../lib/cacheTtl.js';
import { lazyWithTimeout } from '../lib/lazyWithTimeout.js';

// staleTime de las consultas de la ficha (2 dic 2026, ficha lenta
// S4.3): el default global ya es 5 min (main.jsx); estos dos se
// alargan porque casi no cambian (la tarjeta de lealtad y si el
// negocio tiene menú), como hace MenuView con MENU_STALE_TIME.
const LOYALTY_DETAIL_STALE_TIME = 15 * 60 * 1000;
const HAS_MENU_STALE_TIME = 30 * 60 * 1000;

export default function DetailView() {
  const { t, lang } = useTranslation();
  const navType = useNavigationType();
  const isPop = navType === "POP";
  const location = useLocation();
  const ctx = useAppContext();
  const isCatalog = isCatalogBusiness(ctx.selected);
  const routerNavigate = useNavigate();

  
  const dark = useUIStore(s => s.dark);
  const activeCity = useUIStore(s => s.activeCity);
  const toast$ = useUIStore(s => s.toast$);
  const openedFromMap = useUIStore(s => s.openedFromMap);
  const setOpenedFromMap = useUIStore(s => s.setOpenedFromMap);
  // Pantalla completa del mapa (2 dic 2026, Jonathan: «Sí, a pantalla
  // completa»): el tap en la preview abre el mapa directo a pantalla
  // completa con el pin y la ruta, con el mismo setter del store que ya
  // usan el botón ⤢ y «Iniciar ruta».
  const setMapFullScreen = useUIStore(s => s.setMapFullScreen);

  
  const dbReady = useDataStore(s => s.dbReady);
  const cities = useDataStore(s => s.cities);
  const promos = useDataStore(s => s.promos);
  const coupons = useDataStore(s => s.coupons);
  const events = useDataStore(s => s.events);
  const wallet = useDataStore(s => s.wallet);
  const setWallet = useDataStore(s => s.setWallet);
  const claimedCoupons = useDataStore(s => s.claimedCoupons);
  const setClaimedCoupons = useDataStore(s => s.setClaimedCoupons);
  const reviews = useDataStore(s => s.reviews);
  const setReviews = useDataStore(s => s.setReviews);
  const globalFavCounts = useDataStore(s => s.globalFavCounts);
  const googleRatings = useDataStore(s => s.googleRatings);
  const loadGoogleRatings = useDataStore(s => s.loadGoogleRatings);
  const mergeGoogleRating = useDataStore(s => s.mergeGoogleRating);
  const raffles = useDataStore(s => s.raffles);
  const setRaffles = useDataStore(s => s.setRaffles);

  
  const user = useAuthStore(s => s.user);
  const setShowAuth = useAuthStore(s => s.setShowAuth);

  
  
  const { viewStyle, selected, setView, setFade, navigate, T, favIds, toggleFav, goWhatsApp, goDir, doShare, setReviewStar, setShowReview, biz, showGallery, setShowGallery, callPhone, setMapPin, setShowMenuGallery, goWeb, trackEvent, setSelectedEvent, handleEventTap, showReview, reviewStar, reviewTextRef, postReview, isAdmin, setBiz, setSelected, toggleLikeReview, setClaimBiz, reviewImgFile, setReviewImgFile, reviewImgLoading, city, cats } = ctx;
  const isOpen = (b) => isOpenNow(b, city?.timezone || "America/Mexico_City");
  // Reseñas propias SOLO de este negocio (16 dic 2026, caso Mantela):
  // la lista del store es global y sobrevive al cerrar la ficha; sin
  // acotar se pintaba lo guardado y la limpieza de useAppSEO lo
  // borraba al instante («se vieron y se ocultaron»), o se colaban
  // las del negocio anterior. Acotadas por biz_id, lo del mismo
  // negocio se ve al instante y no desaparece.
  const bizReviews = reviewsForBusiness(reviews, selected?.id);

  // F2-P1 (4 dic 2026): la consulta completa del negocio se define
  // aquí arriba para que el objeto resuelto (`business`) esté
  // disponible antes de los valores derivados (reseñas de Google) y
  // del render. Antes vivía más abajo y nada de lo anterior podía
  // usar sus datos.
  // La ficha depende de esta consulta para saber si el negocio tiene
  // reserva (booking_config). Antes era un useQuery sin capturar: si
  // fallaba, el botón «Reservar» simplemente no existía (nov 2026,
  // Eduardo Barber: estaba a las 22:08 y ya no a las 22:09). Ahora el
  // estado se usa para mostrar el botón cargando o con reintento.
  // Opción B (13 dic 2026): la última ficha guardada en el teléfono
  // se pinta al instante (initialData fusionada con la fila de la
  // tarjeta, que manda en nombre/foto/plan) y se revalida por detrás
  // si se guardó hace más de 1 min (BIZ_DETAIL_CACHE_TTL_MS, bajado
  // de 1 h el 18 dic 2026, caso Tela: un cambio de foto/logo debe
  // verse al reabrir, no una hora después). El dato ya traído de
  // red en la sesión usa la misma ventana de 1 min: volver a la
  // ficha enseguida no repite la petición, y pasado el minuto una
  // sola fila (~1,4 KB) se refresca sin pantalla de carga ni salto
  // (si nada cambió, se pinta lo mismo; el clip conserva su src).
  // Sin ficha guardada, todo como siempre: se pinta la fila de la
  // lista y la consulta completa por detrás.
  const selectedId = selected?.id;
  const cachedBizEntry = useMemo(
    () => (selectedId ? readBizCacheEntry(selectedId) : null),
    [selectedId],
  );
  const fullBusinessQuery = useQuery({
    queryKey: ['fullBusiness', selected?.id],
    queryFn: async () => {
      const res = await dbService.fetchFullBusiness(selected.id);
      if (res && res.length > 0) {
        const fullData = { ...selected, ...res[0], _fullFetched: true };
        // Guarda: fetchFullBusiness ya no trae reviews embebidas
        // (ficha lenta S4.2), pero una copia vieja en caché sí puede
        // traerlas; se quitan para no colarlas en `selected` (la vía
        // directa es la única fuente de reseñas).
        delete fullData.reviews;
        setSelected(fullData);
        return fullData;
      }
      return null;
    },
    initialData: cachedBizEntry
      ? { ...mergeCachedBusiness(selected, cachedBizEntry.data), _cacheSavedAt: cachedBizEntry.savedAt }
      : undefined,
    initialDataUpdatedAt: cachedBizEntry ? cachedBizEntry.savedAt : undefined,
    enabled: !!selected?.id && !selected?._fullFetched,
    staleTime: BIZ_DETAIL_CACHE_TTL_MS,
  });

  // F2-P1: la ficha se pinta desde los datos de la consulta, no solo
  // de `selected`. La 2ª visita a un negocio de TOP RATED llega con
  // la fila parcial de `loadHomeHighlights` (sin descripción, web,
  // dirección, horario ni teléfono); la única vía que la completaba
  // era el `setSelected` dentro del `queryFn`, que React Query NO
  // ejecuta cuando sirve los datos en caché (`staleTime: 5 min`) —
  // así que `selected` se quedaba parcial para siempre y la ficha
  // salía casi vacía. Con los datos de la consulta en caché la 2ª
  // visita pinta completa desde el primer fotograma, y si la consulta
  // falla o aún no resuelve se cae a `selected`, como antes. El
  // `setSelected` del `queryFn` se conserva: otros flujos (reserva)
  // siguen dependiendo de que `selected` se complete. Esto cubre
  // también el remontaje de la anomalía secundaria del reporte:
  // aunque el `setSelected` se pierda, el render lee los datos.
  // Si `selected` ya es la fila completa recién traída (enlace
  // directo refrescado por App.jsx), manda ella sobre el initialData
  // guardado: pintar lo guardado tras el refresco sería retroceder.
  const business = selected?._fullFetched ? selected : (fullBusinessQuery.data ?? selected);

  
  // Tarjeta + membresía para el modal de lealtad (nov 2026): el botón
  // «Tarjeta Lealtad» ya no navega a /lealtad/:bizId, abre el modal en
  // la ficha, así que la tarjeta y la membresía se cargan al abrir la
  // ficha, igual que LoyaltyCardView. La tarjeta siempre se consulta
  // (un no-miembro también debe ver el formulario de alta); para la
  // membresía sirve de atajo la precarga del perfil, si ya la trae.
  // staleTime 15 min (2 dic 2026, ficha lenta S4.3): la tarjeta casi no
  // cambia; al volver a la ficha no se vuelve a pedir.
  const loyaltyDetailQuery = useQuery({
    queryKey: ['loyaltyDetail', selected?.id, user?.id],
    queryFn: async () => {
      const cardRes = await sb.get("loyalty_cards", `?biz_id=eq.${selected.id}&active=eq.true&limit=1`);
      const card = cardRes?.[0] || null;
      let member = null;
      if (user) {
        const prefetched = getPrefetchedLoyaltyEntries(user);
        if (prefetched) {
          const entries = await prefetched.catch(() => []);
          member = entries.find(e => e.biz?.id === selected.id)?.member || null;
        }
        if (!member) {
          const memberRes = await sb.get("loyalty_members", `?user_id=eq.${user.id}&biz_id=eq.${selected.id}&limit=1`);
          member = memberRes?.[0] || null;
        }
      }
      return { card, member };
    },
    enabled: !!selected?.id,
    staleTime: LOYALTY_DETAIL_STALE_TIME
  });

  // 2 dic 2026 (ficha lenta S4.1): la píldora «Tarjeta Lealtad» se
  // deriva de loyaltyDetailQuery en vez de pedir loyalty_cards una
  // segunda vez con otro queryKey (React Query no deduplica): 1 GET
  // menos por apertura. La píldora sale en falso hasta que resuelve
  // la consulta, igual que antes con la query propia.
  const hasLoyalty = !!loyaltyDetailQuery.data?.card;

  // Opción B: si el menú de este negocio ya se vio, el botón «VER
  // MENÚ» pinta desde lo guardado sin esperar a la red; la consulta
  // revalida por detrás pasado el staleTime de siempre.
  const cachedHasMenuEntry = useMemo(
    () => (selectedId ? readCachedHasMenuEntry(selectedId) : null),
    [selectedId],
  );
  const { data: hasMenu = false } = useQuery({
    queryKey: ['hasMenu', selected?.id],
    queryFn: async () => {
      const res = await sb.get("store_categories", `?business_id=eq.${selected.id}&limit=1&select=id`);
      return !!(res && res.length > 0);
    },
    initialData: cachedHasMenuEntry ? cachedHasMenuEntry.data : undefined,
    initialDataUpdatedAt: cachedHasMenuEntry ? cachedHasMenuEntry.savedAt : undefined,
    enabled: !!selected?.id && ["pro", "premium", "elite", "fideliza"].includes(selected?.plan),
    staleTime: HAS_MENU_STALE_TIME
  });
  // Reloj por firma (tanda 3, hallazgo 8): la ficha solo depende de
  // la hora para el estado de horario (abierto/cerrado y su texto) y
  // para el «Hoy» del horario semanal. Suscribirse a `now` repintaba
  // la ficha entera cada minuto; ahora solo repinta si cambia el
  // estado o el día en la zona de la ciudad.
  const scheduleSig = useTimeStore(s => {
    const info = getSmartScheduleInfo(business, window.CITY_TZ, s.now);
    return JSON.stringify([info.text, info.color, !!info.hidden]);
  });
  const todayKey = useTimeStore(s => eventCalendarDay(s.now, window.CITY_TZ));
  void scheduleSig; void todayKey;

  const [googleData, setGoogleData] = useState(null);
  const [googleReviewsLoading, setGoogleReviewsLoading] = useState(false);
  const [googleReviewsSettled, setGoogleReviewsSettled] = useState(false);
  // Reseñas de Google solo en negocios de pago (regla 12 nov 2026).
  const showGoogleReviews = businessShowsGoogleRating(business);
  const googlePlaceId = business?.social_links?.google_place_id;
  // S6 (2 dic 2026): el script de Google Maps (~426 KB) ya no se descarga
  // al montar la ficha. Doble puerta: (1) elegibilidad — plan de pago +
  // place_id, datos que la ficha ya tiene — y (2) proximidad: el usuario
  // se acerca a la sección de reseñas. Sin las dos, no se inyecta nada.
  const eligibleForGoogleReviews = showGoogleReviews && !!googlePlaceId;
  const [reviewsNear, setReviewsNear] = useState(false);
  const [mapsRetry, setMapsRetry] = useState(0);
  const { ok: mapsOk, loading: mapsLoading, failed: mapsFailed } = useGMapsStatus({ enabled: eligibleForGoogleReviews && reviewsNear, retryKey: mapsRetry });
  const googleReviewsSentinelRef = useRef(null);
  // Al cambiar de negocio (place_id distinto), las reseñas viejas no
  // deben quedarse bajo el nombre nuevo ni un fotograma (defecto
  // preexistente: la petición de reseñas del negocio nuevo tarda ~1 s y la
  // deferencia alarga esa ventana). Reset DURANTE el render (patrón
  // «adjusting state during render» de React): el componente vuelve a
  // renderizar antes de pintar, así que nunca se ve el texto viejo.
  const [googlePlaceIdRendered, setGooglePlaceIdRendered] = useState(googlePlaceId);
  if (googlePlaceId !== googlePlaceIdRendered) {
    setGooglePlaceIdRendered(googlePlaceId);
    setGoogleData(null);
    setGoogleReviewsLoading(false);
    setGoogleReviewsSettled(false);
  }

  // S6: observador de proximidad sobre el centinela de la sección de
  // reseñas (justo antes del bloque :1051). El scroll de la ficha es un
  // div interno con overflowY auto, pero el observador con root por
  // defecto (viewport) dispara igual porque la sección se desplaza
  // dentro del viewport al hacer scroll (verificado en render real,
  // R8). rootMargin ~700 px por abajo: los 426 KB + la petición tienen
  // tiempo de resolverse antes de que el usuario llegue a la sección.
  // Sin IntersectionObserver (navegador viejo): cargar al montar solo
  // si se cumple la puerta 1 (comportamiento actual restringido a
  // elegibles). Tras un fallo del script, volver a acercar el centinela
  // (pasar de no visible a visible) reintenta una vez: el elemento
  // #gms fallido ya se quitó del DOM, así que el reintento inyecta un
  // script nuevo en vez de devolver el muerto.
  const googleSentinelWasVisibleRef = useRef(false);
  useEffect(() => {
    if (!eligibleForGoogleReviews || mapsOk) return;
    if (typeof IntersectionObserver === "undefined") {
      setReviewsNear(true);
      return;
    }
    const sentinel = googleReviewsSentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.some((e) => e.isIntersecting);
      if (visible && !googleSentinelWasVisibleRef.current && mapsFailed) {
        setMapsRetry((k) => k + 1);
      }
      googleSentinelWasVisibleRef.current = visible;
      if (visible) {
        setReviewsNear(true);
      }
    }, { rootMargin: "0px 0px 700px 0px" });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [eligibleForGoogleReviews, mapsOk, mapsFailed]);
  const [asyncEmbedUrl, setAsyncEmbedUrl] = useState(null);
  const [showBooking, setShowBooking] = useState(false);
  const [showLoyalty, setShowLoyalty] = useState(false);
  const [showShareCard, setShowShareCard] = useState(false);
  const [showAllReviews, setShowAllReviews] = useState(false);
  // Mientras se cargan las reseñas de la ficha, el subtítulo no dice
  // «Sé el primero»: sin esto, al abrir una ficha con reseñas se veía
  // ese texto hasta que llegaban (nov 2026, Melissa Arana).
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [showIntentModal, setShowIntentModal] = useState(false);

  const getEmbedUrl = (url) => {
    if (!url) return null;
    if (url.includes("youtube.com") || url.includes("youtu.be")) {
      const shortsMatch = url.match(/shorts\/([^#&?/]+)/);
      if (shortsMatch && shortsMatch[1].length === 11) return `https://www.youtube.com/embed/${shortsMatch[1]}?autoplay=0&rel=0&modestbranding=1`;
      const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
      const match = url.match(regExp);
      if (match && match[2].length === 11) return `https://www.youtube.com/embed/${match[2]}?autoplay=0&rel=0&modestbranding=1`;
    } else if (url.includes("tiktok.com")) {
      const match = url.match(/video\/(\d+)/);
      if (match) return `https://www.tiktok.com/embed/v2/${match[1]}`;
    } else if (url.includes("instagram.com")) {
      const match = url.match(/(?:p|reel)\/([^/?#&]+)/);
      if (match) return `https://www.instagram.com/p/${match[1]}/embed/`;
    }
    return null;
  };

  // La reserva se precarga al abrir la ficha: el modal es lazy y sin esto
  // al tocar «Reservar» primero sale el fallback «Cargando
  // reservaciones...» y luego el modal con su entrada escalonada — la
  // reservación se veía cargarse en 2 partes, con las tarjetas de
  // servicios apareciendo en un segundo salto (nov 2026, Jonathan).
  useEffect(() => {
    import('../components/BookingModal.jsx').catch(() => {});
    import('../views/LoyaltyCardModal.jsx').catch(() => {});
    // Hoja Compartir caliente al abrir la ficha (14 dic 2026): al
    // tocar Compartir no hay suspensión ni «Cargando…» sobre la ficha.
    ShareCardSheet.preload();
  }, []);

  // Scroll de la ficha (16 dic 2026, Jonathan: «quiero deslizar, solo
  // se mueve la barra de la derecha pero no se mueve la tarjeta»). La
  // ficha es una capa fija sobre la lista y no bloqueaba el scroll del
  // documento: en iOS el gesto se lo quedaba la página de atrás —la
  // barra se movía— y la ficha no bajaba. Mismo bloqueo que ya usa el
  // detalle de evento (EventDetailModal): mientras la ficha está
  // abierta, html/body no hacen scroll y el único que se desplaza es
  // su contenedor interno. Al cerrarla se restaura el valor anterior,
  // sin tocar la posición guardada de la lista.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevOverscroll = body.style.overscrollBehavior;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevOverscroll;
    };
  }, []);

  // El menú se precarga al abrir la ficha (hallazgo #5, nov 2026): la ruta
  // /:ciudad/:slug/menu es lazy (MenuView en AppRouter) y sin esto al tocar
  // «VER MENÚ» primero hay que descargar su chunk. S7: BusinessStore ya
  // no viene con la ficha (solo CartStrip), así que lo que se calienta
  // aquí es MenuView (con BusinessStore dentro). Se hace en idle para no
  // competir con la carga de la ficha (reseñas, fullBusiness); el import
  // es el mismo módulo que el lazy de AppRouter, así que el navegador lo
  // descarga una sola vez.
  useEffect(() => {
    let idle = null;
    let timer = null;
    const run = () => { import('../views/MenuView.jsx').catch(() => {}); };
    if (typeof window !== 'undefined' && window.requestIdleCallback) {
      idle = window.requestIdleCallback(run, { timeout: 2500 });
    } else {
      timer = setTimeout(run, 1500);
    }
    return () => {
      if (idle !== null && typeof window !== 'undefined' && window.cancelIdleCallback) window.cancelIdleCallback(idle);
      if (timer !== null) clearTimeout(timer);
    };
  }, []);

  // Link directo de reserva /:ciudad/:slug/reservar: al cargar la ficha
  // se abre SOLO el modal de Reservar. Espera a que se sepa si hay
  // reserva: el objeto de la lista ya trae booking_config (nov 2026,
  // PR #309); si viene sin él (caché vieja), la consulta fullBusiness
  // lo completa (al resolver, selected cambia y el efecto reevalúa).
  // Sin reserva, la ficha queda normal, sin modal ni error.
  // El ref evita reabrirlo si el visitante lo cierra y sigue en la ficha.
  const bookingAutoOpened = useRef(false);
  useEffect(() => {
    if (!isBookingPath(location.pathname)) return;
    if (bookingAutoOpened.current) return;
    if (!selected?.id) return;
    if (selected.booking_config === undefined && !selected._fullFetched) return;
    if (!bookingModalApplies(selected.booking_config)) return;
    bookingAutoOpened.current = true;
    setShowBooking(true);
  }, [location.pathname, selected]);

  // Al cerrar el modal del link de reserva, la URL vuelve al detalle
  // normal (sin /reservar): recargar no reabre el modal y el historial
  // no guarda el sufijo. replace: no agrega entrada. Cerrar deja la
  // ficha, no saca de la página.
  const closeBooking = () => {
    setShowBooking(false);
    if (isBookingPath(location.pathname)) {
      routerNavigate(location.pathname.replace(/\/reservar$/, ''), { replace: true });
    }
  };

  // Encabezado automático (17 dic 2026, caso Qin Gran Plaza): negocio
  // de pago con place_id y sin entrada en el mapa de Google guardado
  // en el teléfono (fila nueva tras una tanda de reseñas) → re-leer
  // google_ratings_cache una vez por negocio, sin esperar el TTL de
  // 7 días. Así arriba sale «4.4 en Google · 1,291 reseñas» igual que
  // abajo, sin copiar el dato a businesses.rating/review_count.
  const googleRatingMissingRef = useRef(null);
  const hasGoogleRatingEntry = !!(business?.id && googleRatings?.[business.id]);
  useEffect(() => {
    if (!eligibleForGoogleReviews || !business?.id || hasGoogleRatingEntry) return;
    if (googleRatingMissingRef.current === business.id) return;
    googleRatingMissingRef.current = business.id;
    loadGoogleRatings(true);
  }, [eligibleForGoogleReviews, business?.id, hasGoogleRatingEntry, loadGoogleRatings]);

  useEffect(() => {
    // Reseñas de Google (textos) solo en negocios de pago (regla 12 nov
    // 2026): en gratuitos ni se piden a la API de Maps (también gastan
    // cuota) ni se muestra la sección. Con la S6, además, solo se piden
    // cuando el script ya cargó (puerta 2: el usuario se acercó).
    // `googleData` ya se reseteó durante el render al cambiar el
    // place_id; aquí solo se marca el vuelo para el skeleton y el
    // colapso silencioso (sin reseñas o con fallo, la sección no se
    // pinta, como hoy). Sin reintento en bucle.
    setGoogleReviewsLoading(false);
    setGoogleReviewsSettled(false);
    if (!mapsOk || !googlePlaceId || !showGoogleReviews) return;
    setGoogleReviewsLoading(true);
    // Clase Place nueva (17 dic 2026, caso Donatella): PlacesService
    // ya no existe en el canal weekly y la sección nunca aparecía.
    // fetchGooglePlaceReviews nunca lanza; si devuelve null (fallo de
    // red/cuota o sin datos) la sección colapsa en silencio como hoy.
    // La guarda `alive` evita pintar reseñas del negocio anterior si
    // la ficha cambió mientras la petición estaba en vuelo.
    let alive = true;
    const bizIdForGoogle = business?.id;
    fetchGooglePlaceReviews(googlePlaceId)
      .then((data) => {
        if (!alive || !data) return;
        setGoogleData(data);
        // El rating/conteo en vivo alimenta encabezado y tarjetas en
        // la misma visita (ver mergeGoogleRating en el store).
        mergeGoogleRating(bizIdForGoogle, data.rating, data.count);
      })
      .finally(() => {
        if (!alive) return;
        setGoogleReviewsLoading(false);
        setGoogleReviewsSettled(true);
      });
    return () => { alive = false; };
  }, [mapsOk, googlePlaceId, showGoogleReviews, business?.id, mergeGoogleRating]);

  // Reseñas por vía directa al abrir la ficha (única fuente): la
  // consulta embebida fullBusiness a veces falla, tarda o no se
  // dispara, y antes nada más volvía a cargarlas — la sección quedaba
  // en «Sé el primero» hasta refrescar (nov 2026, Melissa Arana).
  // getBusinessReviews ya trae el avatar del perfil. Un reintento
  // cubre un fallo transitorio de red. La dependencia es el id (no el
  // objeto selected) para no recargar cuando fullBusiness reemplaza
  // el objeto con los mismos datos.
  const bizId = selected?.id;
  useEffect(() => {
    if (!bizId) return;
    let alive = true;
    let retryTimer = null;
    setReviewsLoading(true);
    const load = (attempt) => {
      dbService.getBusinessReviews(bizId)
        .then(r => { if (alive) { setReviews(Array.isArray(r) ? r : []); setReviewsLoading(false); } })
        .catch(() => {
          if (!alive) return;
          if (attempt === 0) retryTimer = setTimeout(() => load(1), 2000);
          else setReviewsLoading(false);
        });
    };
    load(0);
    return () => { alive = false; if (retryTimer) clearTimeout(retryTimer); };
    // setReviews es el setter estable del store; se lista para el linter.
  }, [bizId, setReviews]);

  // Si el usuario tocó «Reservar» cuando la reserva aún era desconocida
  // y la consulta falló, el reintento abre el modal solo cuando la
  // consulta ya trajo booking_config.enabled.
  const bookingRetryOpen = useRef(false);
  useEffect(() => {
    if (bookingRetryOpen.current && selected?.booking_config?.enabled) {
      bookingRetryOpen.current = false;
      setShowBooking(true);
    }
  }, [selected?.booking_config?.enabled]);

  // El botón «Reservar» nunca se esconde por no saber aún si hay
  // reserva: mientras la consulta fullBusiness no resuelve sale cargando
  // y si falló sale con reintento (ver bookingButtonState.js).
  const bookingBtn = bookingButtonState({
    // Desde el objeto que se pinta: con la ficha guardada (opción B)
    // booking_config ya se conoce aunque `selected` sea la fila
    // parcial de la lista. Mientras revalida por detrás sin saber
    // aún si hay reserva, el botón sale cargando, no escondido.
    bookingConfig: business?.booking_config,
    fullPending: fullBusinessQuery.isPending || fullBusinessQuery.isFetching,
    fullError: fullBusinessQuery.isError || fullBusinessQuery.isRefetchError,
  });

  useEffect(() => {
    setAsyncEmbedUrl(null);
    if (!selected?.video_url) return;

    const syncUrl = getEmbedUrl(selected.video_url);
    if (syncUrl) {
      setAsyncEmbedUrl(syncUrl);
      return;
    }

    if (selected.video_url.includes("tiktok.com")) {
      fetch(`/api/tiktok-resolve?url=${encodeURIComponent(selected.video_url)}`)
        .then(r => r.json())
        .then(data => {
          if (data.videoId && data.finalUrl) {
            setAsyncEmbedUrl(JSON.stringify({ type: 'tiktok', url: data.finalUrl, id: data.videoId }));
          }
        })
        .catch(e => console.error("TikTok resolve error:", e));
    }
  }, [selected?.video_url]);

  if (!business) return null;
  // Hero de la ficha (2 dic 2026, ficha lenta S3): la URL se extrae una
  // sola vez para el src (fallback 1200×900, sin tocar) y el srcset
  // 400/800/1200. Sin `loading` (eager: es la imagen LCP).
  const heroUrl = business.photos?.find(photo => photo?.url)?.url || business.banner_url || business.logo_url;
  // Clip nativo en el encabezado (opción A, 15 dic 2026): plan de
  // pago con video_url directo (.mp4/.webm) ocupa el espacio de la
  // foto grande con autoplay mudo al abrir; la foto queda de
  // respaldo/poster. Sin foto pero con clip, el encabezado igual
  // sale a su alto completo.
  const headerClip = headerClipApplies(business.plan, business.video_url);
  const hasHero = Boolean(business.banner_url || business.photos?.[0]?.url || business.logo_url || headerClip);
  const isElite = false; // Desactivado por petición del usuario
          // Color y fuente de la ficha (16 dic 2026): solo el admin
          // los asigna por negocio (detail_theme/detail_font). Con
          // color, la hoja se pinta mate con textura sutil y texto
          // acorde en claro y oscuro por igual, como la preview de
          // los 16 colores; sin color, todo exacto como hoy.
          const detailTheme = detailThemeFor(business.detail_theme);
          const detailFont = detailFontFor(business.detail_font);
          const sheetDark = detailTheme ? detailTheme.dark : dark;
          const dT = detailTheme ? { ...T, bg: detailTheme.solid, white: detailTheme.card, card: detailTheme.card, text: detailTheme.color, sub: detailTheme.sub, border: detailTheme.border, green: detailTheme.color, iconBg: detailTheme.card } : T;
          const dText = dT.text;
          const dSub = dT.sub;
          const dBg = dT.bg;
          const dCard = dT.white;
          const dIconBg = dT.iconBg;
          
  return (
    <m.div className="business-detail"
      initial={isPop ? false : { scale: 0.96, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ scale: 0.96, opacity: 0 }}
      transition={{ type: "spring", damping: 25, stiffness: 350 }}
      style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 9999, background: dBg, display: "flex", flexDirection: "column", alignItems: "center", ...(detailFont ? { "--heading": detailFont.stack } : {}) }}
      onClick={(e) => {
                  // Solo se cierra al tocar el fondo del detalle: los clics
                  // de los modales renderizados con portal (p. ej. la
                  // tarjeta de lealtad) burbujean por el árbol de React
                  // hasta este div y antes lo cerraban por error.
                  if (e.target !== e.currentTarget) return;
                  if (openedFromMap) {
                    setOpenedFromMap(false);
                    navigate("map");
                  } else {
                    navigate("home");
                  }
                }}
    >
      <div 
        onClick={e => e.stopPropagation()}
        // Con color de ficha, el grano sigue aquí sobre el sólido:
        // la tarjeta superior trae degradado+grano y termina en ese
        // mismo sólido, así no se marca costura tras «VER MENÚ»
        // (16 dic 2026, Donatella). Sin color, fondo como hoy.
        style={{ width: "100%", maxWidth: 600, flex: 1, minHeight: 0, overflowY: "auto", overflowX: "hidden", overscrollBehavior: "contain", WebkitOverflowScrolling: "touch", touchAction: "pan-y", background: detailTheme ? detailThemeNoise(detailTheme) : dBg, backgroundColor: dBg, backgroundBlendMode: detailTheme ? "overlay" : undefined, position: "relative", boxShadow: "0 0 40px rgba(0,0,0,0.1)" }}
      >
        {/* Header Image Full Bleed */}
            <div style={{ height: hasHero ? (isElite ? "40vh" : 300) : 64, position: "relative", background: dark ? "#27272A" : "#E4E4E7", overflow: "hidden", flexShrink: 0 }}>
              {headerClip ? (
                <PlaceClip
                  src={business.video_url}
                  poster={heroUrl ? getThumbUrl(heroUrl, 1200, 900) : undefined}
                  posterSrcSet={heroUrl ? getThumbSrcSet(heroUrl, SRCSET_BANNER, 900) : undefined}
                  posterSizes="(max-width: 600px) 100vw, 600px"
                  playLabel={t('detalle_clip_reproducir', 'Reproducir clip de {nombre}').replace('{nombre}', business.name)}
                  pauseLabel={t('detalle_clip_pausar', 'Pausar clip de {nombre}').replace('{nombre}', business.name)}
                />
              ) : hasHero && <img src={getThumbUrl(heroUrl, 1200, 900)} srcSet={getThumbSrcSet(heroUrl, SRCSET_BANNER, 900)} sizes="(max-width: 600px) 100vw, 600px" decoding="async" alt={t('detalle_foto_de', 'Foto de {nombre}').replace('{nombre}', business.name)} style={{ width: "100%", height: "100%", objectFit: "cover", backgroundColor: "transparent" }} />}
              {isElite && <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "50%", background: "linear-gradient(to top, #111111 0%, rgba(17,17,17,0) 100%)" }} />}
              <div style={{ position: "absolute", top: safeAreaTop(12), left: 16, right: 16, display: "flex", justifyContent: "space-between", alignItems: "center", zIndex: 20 }}>
                <button aria-label={t('comun_volver', 'Volver')} className="press" onClick={() => {
                  if (openedFromMap) {
                    setOpenedFromMap(false);
                    navigate("map");
                  } else {
                    navigate("home");
                  }
                }} style={{ padding: 12, background: "transparent", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Icon name="chevron" size={26} color="#fff" style={{ transform: "rotate(180deg)", filter: "drop-shadow(0px 2px 4px rgba(0,0,0,0.6))" }} />
                </button>
                <div style={{ display: "flex", gap: 0, alignItems: "center" }}>
                  {/* Corazón de guardar con el diseño actual intacto (misma
                      posición, tamaño y colores): SaveHeartButton añade el
                      pop único + chispas + confeti solo al guardar. El
                      resorte anterior también saltaba al quitar; ahora el
                      pop es solo al guardar, como en el resto de la app. */}
                  <SaveHeartButton
                    isFav={favIds.includes(business.id)}
                    onToggle={e => { haptic("light"); toggleFav(business.id, e); }}
                    size={26}
                    overlay
                    title={t('detalle_mis_favoritos', 'Mis favoritos')}
                    ariaLabel={favIds.includes(business.id) ? t('quitar_fav', 'Quitar de favoritos') : t('anadir_fav', 'Añadir a favoritos')}
                    className="press"
                    whileTapScale={0.85}
                    iconStyle={{ filter: "drop-shadow(0px 2px 4px rgba(0,0,0,0.6))" }}
                    buttonStyle={{ width: 'auto', height: 'auto', padding: 12, filter: 'none' }}
                  />
                  {/* Compartir como imagen (PR #142): abre la hoja de la
                      tarjeta para Instagram/Facebook. El «Compartir enlace»
                      de antes sigue dentro de la hoja. */}
                  <m.button whileTap={{ scale: 0.85 }} aria-label={t('compartir', 'Compartir')} className="press" onClick={e => { e.stopPropagation(); setShowShareCard(true); }} style={{ padding: 12, background: "transparent", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <Icon name="share" size={26} color="#fff" style={{ filter: "drop-shadow(0px 2px 4px rgba(0,0,0,0.6))" }} />
                  </m.button>
                </div>
              </div>
            </div>

            {/* White Card Overlapping */}
            <div style={{ background: detailTheme ? detailThemeBackground(detailTheme) : dBg, backgroundBlendMode: detailTheme ? "overlay" : undefined, borderRadius: hasHero ? (isElite ? "0" : "20px 20px 0 0") : 0, marginTop: hasHero ? (isElite ? -40 : -20) : 0, position: "relative", padding: "16px 16px 0", zIndex: 30 }}>
              
              {business.logo_url && (["premium", "elite", "fideliza", "pro", "destacado"].includes(business.plan)) && (
                <div style={{ position: "absolute", top: -48, left: 16, width: 96, height: 96, borderRadius: "50%", background: "#fff", border: "1px solid rgba(0,0,0,0.06)", boxShadow: "0 6px 16px rgba(0,0,0,0.12)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 40, padding: 3, boxSizing: "border-box", overflow: "hidden" }}>
                  <img src={getThumbUrl(business.logo_url, 300, 300)} width={90} height={90} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "contain", borderRadius: "50%" }} alt={t('detalle_logo_de', 'Logo de {nombre}').replace('{nombre}', business.name)} />
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8, marginTop: business.logo_url && (["premium", "elite", "fideliza", "pro", "destacado"].includes(business.plan)) ? 38 : 0 }}>
                <div style={{ flex: 1, textAlign: "left" }}>
                  <h1 className="text-2xl" style={{ fontFamily: FONT_BIZ, color: dText, lineHeight: 1.15, fontWeight: 800, margin: "0", display: "flex", alignItems: "center" }}>
                    {business.name}
                    {/* Sin medalla de nivel/ranking junto al nombre
                        (14 dic 2026, Jonathan: la medalla de plata de Denny's en la
                        ficha; la #744 ya la quitó de las listas Top).
                        El verificado y el rating quedan intactos. */}

                    {(["destacado", "premium", "elite", "fideliza", "pro"].includes(business.plan)) && (
                      <VerifiedBadge size={22} label={t('detalle_verificado', 'Verificado')} style={{ marginLeft: 6 }} />
                    )}
                  </h1>
                  {business.type?.trim() && (
                    <p className="text-sm" style={{ color: dSub, fontWeight: 500, margin: "2px 0 0 0" }}>
                      {business.type.trim()}
                    </p>
                  )}
                  
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px 16px", marginTop: 8 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      {!business.is_place && (() => {
                        const smartSt = getSmartScheduleInfo(business, window.CITY_TZ, new Date()); // scheduleSig/todayKey fuerzan el repintado al cambiar
                        if (smartSt.hidden) return null;
                        return (
                          <>
                            <span style={{ width: 6, height: 6, borderRadius: "50%", background: smartSt.color, display: "inline-block" }} />
                            <span className="text-sm" style={{ color: smartSt.color, fontWeight: 700 }}>{t(smartSt.text)}</span>
                            
                          </>
                        );
                      })()}
                    </div>

                    <div className="press" onClick={() => { if (!user) { setShowAuth(true); return; } setShowReview(true); }} style={{ display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
                      {(() => {
                        // Prioridad a Google; si no hay dato Google, el
                        // promedio CityMap sale de las reseñas reales ya
                        // cargadas o del agregado guardado, sin sumar
                        // ambos. Una sola reseña sí se muestra arriba.
                        const disp = displayRating(business, googleRatings, bizReviews);
                        const rCount = shouldShowRating(disp) ? disp.count : 0;
                        const rRating = shouldShowRating(disp) ? disp.rating.toFixed(1) : 0;

                        if (rCount > 0) {
                          // Rango de precios (28 nov 2026): «★ 4.7 (1,234) · $$».
                          // Solo si la ficha trae un rango válido; sin price
                          // no se pinta nada.
                          const priceLabel = formatPriceRange(business?.price);
                          return (
                            <>
                              <Icon name="star_f" size={16} color={dText} style={{ marginTop: -2 }} />
                              <span className="text-sm" style={{ fontWeight: 800, color: dText }}>{rRating > 0 ? rRating : t('detalle_nuevo', 'Nuevo')}</span>
                              {disp.source === "google" ? (
                                // Dato de Google (caché en base), etiquetado
                                // como tal: «4.5 ★ en Google · 4,569 reseñas»,
                                // nunca como reseñas propias de CityMap.
                                <span className="text-xs" style={{ color: dSub }}>{t(rCount === 1 ? 'detalle_google_conteo_uno' : 'detalle_google_conteo', rCount === 1 ? 'en Google · {n} reseña' : 'en Google · {n} reseñas').replace('{n}', formatReviewCount(rCount))}</span>
                              ) : (
                                // Respaldo CityMap también etiquetado:
                                // «5.0 ★ en CityMap · 1 reseña».
                                <span className="text-xs" style={{ color: dSub }}>{t(rCount === 1 ? 'detalle_citymap_conteo_uno' : 'detalle_citymap_conteo', rCount === 1 ? 'en CityMap · {n} reseña' : 'en CityMap · {n} reseñas').replace('{n}', formatReviewCount(rCount))}</span>
                              )}
                              {priceLabel && (
                                <>
                                  <span className="text-xs" style={{ color: dSub }}>·</span>
                                  <span className="text-sm" style={{ fontWeight: 800, color: dText }}>{priceLabel}</span>
                                </>
                              )}
                            </>
                          );
                        } else {
                          // R10 (UX 26 nov 2026): sin reseñas, texto «Sin
                          // reseñas aún» en vez de 5 estrellas vacías,
                          // que se leían como una calificación de 0.
                          const priceLabel = formatPriceRange(business?.price);
                          return (
                            <>
                              <span className="text-xs" style={{ color: dSub }}>{t('detalle_sin_resenas', 'Sin reseñas aún')}</span>
                              {priceLabel && (
                                <>
                                  <span className="text-xs" style={{ color: dSub }}>·</span>
                                  <span className="text-sm" style={{ fontWeight: 800, color: dText }}>{priceLabel}</span>
                                </>
                              )}
                            </>
                          );
                        }
                      })()}
                    </div>
                  </div>
                </div>
              </div>

              {/* Full Width Description */}
            {business.description && (
              <p className="text-sm" style={{ color: dSub, fontWeight: 400, lineHeight: 1.6, margin: "0 0 16px 0", whiteSpace: "pre-wrap", textAlign: isElite ? "center" : "left" }}>{business.description}</p>
            )}

            {/* Quick Actions Pills */}
            <div style={{ display: (business.phone || (business.whatsapp && isPaidPlanKey(business.plan)) || (!business.hide_location && business.address && business.address.trim() !== '')) ? "flex" : "none", gap: 8, padding: "0" }}>
              {(business.phone) && <m.button whileTap={{ scale: 0.95 }} className="press" onClick={() => callPhone(business, null)} style={{ flex: "1 1 0", minWidth: 0, minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "8px 0", background: "transparent", border: "none", cursor: "pointer", fontFamily: "inherit" }}>
                <Icon name="phone" size={20} color={dText} />
                <span style={{ fontSize: 13, fontWeight: 600, color: sheetDark ? "#E4E4E7" : "#3F3F46" }}>{t('detalle_llamar', 'Llamar')}</span>
              </m.button>}
              
              {(business.whatsapp && isPaidPlanKey(business.plan)) && <m.button whileTap={{ scale: 0.95 }} className="press" onClick={() => goWhatsApp(business, null)} style={{ flex: "1 1 0", minWidth: 0, minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "8px 0", background: "transparent", border: "none", cursor: "pointer", fontFamily: "inherit" }}>
                <Icon name="whatsapp" size={20} color={dText} />
                <span style={{ fontSize: 13, fontWeight: 600, color: sheetDark ? "#E4E4E7" : "#3F3F46" }}>WhatsApp</span>
              </m.button>}
              {(!business.hide_location && business.address && business.address.trim() !== '') && <m.button whileTap={{ scale: 0.95 }} className="press" onClick={() => goDir(business, null)} style={{ flex: "1 1 0", minWidth: 0, minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "8px 0", background: "transparent", border: "none", cursor: "pointer", fontFamily: "inherit" }}>
                <Icon name="map-pin" size={20} color={dText} />
                <span style={{ fontSize: 13, fontWeight: 600, color: sheetDark ? "#E4E4E7" : "#3F3F46" }}>{t('detalle_ubicacion', 'Ubicación')}</span>
              </m.button>}
            </div>


            {/* R15 (UX 26 nov 2026): la fila ya no se bloquea mientras
                carga la lealtad — antes opacity 0 + pointerEvents none
                dejaban VER MENÚ y Reservar muertos sin indicador con red
                lenta. La píldora de Lealtad aparece sola cuando su
                consulta resuelve. */}
            <div style={{ display: (hasLoyalty || bookingBtn.mode !== 'hidden' || (["pro", "premium", "elite", "fideliza"].includes(business.plan) && hasMenu)) ? "flex" : "none", flexWrap: "wrap", gap: 8, padding: "0 20px", marginTop: 12 }}>
              {/* LOYALTY PILL */}
              {hasLoyalty && (
                <button 
                  className="press" 
                  onClick={() => setShowLoyalty(true)} 
                  style={{ 
                    flex: "1 1 140px", minWidth: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                    padding: "12px 10px", borderRadius: 14, 
                    background: sheetDark ? "#000000" : "#111827", 
                    color: "#FACC15", border: "none", cursor: "pointer", fontFamily: "inherit",
                    boxShadow: "0 4px 12px rgba(0,0,0,0.15)"
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
                  <span style={{ fontSize: 13, fontWeight: 800, letterSpacing: -0.2 }}>{t('detalle_tarjeta_lealtad', 'Tarjeta Lealtad')}</span>
                </button>
              )}

              {/* Booking and menu remain independent when both are available. */}
              {/* El botón «Reservar» nunca desaparece por no saber aún si
                  hay reserva (nov 2026, Eduardo Barber): mientras la
                  consulta fullBusiness no resuelve sale cargando y si
                  falló sale con reintento — tocarlo vuelve a pedir el
                  negocio y abre el modal solo cuando ya trae la reserva.
                  Solo se esconde cuando se SABE que no hay reserva. */}
              {bookingBtn.mode === 'ready' && (
                <button className="press" onClick={() => { 
                  if (business.booking_config?.type === "external" && business.booking_config?.externalUrl) {
                    let url = business.booking_config.externalUrl;
                    if (!url.startsWith('http') && !url.startsWith('wa.me')) url = 'https://' + url;
                    window.open(url, '_blank', 'noopener,noreferrer');
                    return;
                  }
                  setShowBooking(true); 
                }} style={{ flex: "1 1 140px", minWidth: 0, background: "#FACC15", border: "none", borderRadius: 14, padding: "12px 10px", color: "#111827", fontSize: 13, fontWeight: 800, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, transition: "all 0.2s", letterSpacing: -0.2, boxShadow: "0 4px 12px rgba(0,0,0,0.08)" }}>
                  <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{business.booking_config.label || t('detalle_reservar', 'Reservar')}</span>
                </button>
              )}
              {bookingBtn.mode === 'loading' && (
                <button className="press" disabled aria-busy="true" style={{ flex: "1 1 140px", minWidth: 0, background: "#FACC15", border: "none", borderRadius: 14, padding: "12px 10px", color: "#111827", fontSize: 13, fontWeight: 800, cursor: "wait", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, transition: "all 0.2s", letterSpacing: -0.2, boxShadow: "0 4px 12px rgba(0,0,0,0.08)", opacity: 0.65 }}>
                  <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{t('detalle_reservar', 'Reservar')}…</span>
                </button>
              )}
              {bookingBtn.mode === 'retry' && (
                <button className="press" onClick={() => {
                  // La consulta fullBusiness falló (red floja): volver a
                  // pedir el negocio; al llegar con booking_config
                  // activado el modal se abre solo (bookingRetryOpen).
                  bookingRetryOpen.current = true;
                  fullBusinessQuery.refetch();
                }} style={{ flex: "1 1 140px", minWidth: 0, background: "#FACC15", border: "none", borderRadius: 14, padding: "12px 10px", color: "#111827", fontSize: 13, fontWeight: 800, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, transition: "all 0.2s", letterSpacing: -0.2, boxShadow: "0 4px 12px rgba(0,0,0,0.08)" }}>
                  <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>↻ {t('detalle_reservar', 'Reservar')}</span>
                </button>
              )}
              {["pro", "premium", "elite", "fideliza"].includes(business.plan) && hasMenu && (
                <m.button whileTap={{ scale: 0.95 }} className="press" onClick={() => {
                    const cleanSlug=ctx.cleanCityPrefix?ctx.cleanCityPrefix(business.slug||business.id,business.city_slug||activeCity):(business.slug||business.id);
                    const menuUrl=buildMenuPath(business.city_slug||activeCity, cleanSlug, cities);
                    if (business.plan === 'pro') {
                      // Presencia: el menú abre DIRECTO en solo
                      // lectura/visor, como «Estoy en el local» — sin
                      // preguntar «Estoy en el local» o «Para llevar /
                      // Domicilio» y sin ofrecer el pedido. Sin WhatsApp
                      // ya no es visor (14 dic 2026): el pedido llega al
                      // panel del negocio. El modo local también queda
                      // guardado para este negocio.
                      localStorage.setItem(`intent_${business.id}`, 'local');
                      navigate(`${menuUrl}?intent=local`);
                    } else if(isCatalog) {
                      navigate(`${menuUrl}?intent=delivery`);
                    } else setShowIntentModal(true);
                  }} style={{ flex: "1 1 140px", minWidth: 0, background: detailTheme ? detailTheme.btn : (sheetDark ? "#FAFAFA" : "#18181B"), border: "none", borderRadius: 14, padding: "12px 10px", color: detailTheme ? detailTheme.btnColor : (sheetDark ? "#18181B" : "#F4F4F5"), fontSize: 13, fontWeight: 800, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, transition: "all 0.2s", letterSpacing: -0.2 }}>
                  {isCatalog?<Icon name="grid" size={16} color="currentColor" />:(<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"></path><path d="M7 2v20"></path><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"></path></svg>)}
                  <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{isCatalog ? t('detalle_ver_catalogo', 'VER CATÁLOGO') : t('detalle_ver_menu', 'VER MENÚ')}</span>
                </m.button>
              )}
            </div>

            {/* EXTERNAL LINKS LIST (IF ANY) */}
            {business.booking_config?.enabled && business.booking_config.type === "external" && business.booking_config.externalLinks?.length > 0 && (
              <div style={{ marginTop: 16, marginBottom: 16 }}>
                {(() => {
                  const links = business.booking_config.externalLinks;
                  const PLATFORM_STYLES = {
                    civitatis: CIVITATIS_PLATFORM,
                    airbnb: { color: "#FF5A5F", label: "Airbnb", img: "/airbnb.svg" },
                    booking: { color: "#003580", label: "Booking.com", img: "/booking.png" },
                    tiqets: { color: "#4bc2c5", label: t('detalle_comprar_entradas', 'Comprar entradas'), img: "/tiqets.png" },
                    tripadvisor: { color: "#000000", label: "TripAdvisor", img: "/tripadvisor.png" },
                    expedia: { color: "#00005C", label: "Expedia.com", img: "/expedia.png" },
                    hoteles: { color: "#D11013", label: "Hoteles.com", img: "/hoteles.com.png" },
                    getyourguide: { color: "#FF5B00", label: "GetYourGuide", img: "/getyourguide.png" },
                    renta_auto: { color: "#E11D48", label: t('detalle_rentar_auto', 'Rentar Auto'), icon: "🚗" },
                    opentable: { color: "#DA3743", label: "OpenTable", icon: "🍽️" },
                    ubereats: { color: "#06C167", label: "Uber Eats", icon: "🍔" },
                    rappi: { color: "#FF4500", label: "Rappi", icon: "🛵" },
                    didifood: { color: "#F76B1C", label: "DiDi Food", icon: "🥡" },
                    whatsapp: { color: "#25D366", label: "WhatsApp", icon: "💬" },
                    comprar_entradas: { color: "#111827", label: t('detalle_comprar_entradas_titulo', 'Comprar Entradas'), icon: "🎟️" },
                    otro: { color: "#1877F2", label: t('detalle_sitio_web_plataforma', 'Sitio Web'), icon: "🔗" }
                  };
                  
                  const renderIcon = (s, size = 16) => {
                    if (s.img) return <img src={s.img} alt={s.label} style={{ height: size * 1.4, width: "auto", display: "block", filter: s.invertImg ? "invert(1) brightness(2)" : "none" }} />;
                    return <span style={{ fontSize: size }}>{s.icon}</span>;
                  };

                  const openLink = (url) => {
                    let finalUrl = url;
                    if (!finalUrl.startsWith('http') && !finalUrl.startsWith('wa.me')) finalUrl = 'https://' + finalUrl;
                    window.open(finalUrl, '_blank', 'noopener,noreferrer');
                  };

                  const getPrefix = (platform) => {
                    if (platform === 'tiqets') return '';
                    if (['ubereats', 'rappi', 'didifood'].includes(platform)) return t('detalle_haz_pedido_en', 'Haz tu pedido en');
                    if (['whatsapp', 'otro'].includes(platform)) return t('detalle_ir_a', 'Ir a');
                    return t('detalle_reservar_en', 'Reservar en');
                  };

                  if (links.length === 1) {
                    const l = links[0];
                    const s = PLATFORM_STYLES[l.platform] || PLATFORM_STYLES.otro;
                    const prefix = getPrefix(l.platform);
                    return (
                      <div style={{ display: "flex", justifyContent: "center", padding: "0 20px" }}>
                        <button className="press" onClick={() => openLink(l.url)} style={{ width: "100%", background: sheetDark ? "#27272A" : "#FFFFFF", border: `1px solid ${sheetDark ? "#3F3F46" : "#E4E4E7"}`, borderRadius: 16, padding: "14px", color: sheetDark ? "#FAFAFA" : "#18181B", fontSize: 15, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, boxShadow: sheetDark ? "none" : "0 2px 12px rgba(0,0,0,0.04)" }}>
                          {renderIcon(s, 22)} {prefix ? prefix + ' ' : ''}{s.label}
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div style={{ padding: "0 20px" }}>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                        {links.map((link, i) => {
                          const platformStyle = PLATFORM_STYLES[link.platform] || PLATFORM_STYLES.otro;
                          const s = { ...platformStyle, label: link.custom_title || platformStyle.label };
                          let url = link.url;
                          if (url && !url.startsWith('http') && !url.startsWith('wa.me')) url = 'https://' + url;
                          
                          return (
                            <button key={i} className="press" onClick={() => window.open(url, '_blank', 'noopener,noreferrer')} style={{ background: sheetDark ? "#27272A" : "#FFFFFF", border: `1px solid ${sheetDark ? "#3F3F46" : "#E4E4E7"}`, borderRadius: 14, padding: "12px 10px", color: sheetDark ? "#FAFAFA" : "#18181B", fontSize: 13, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, boxShadow: sheetDark ? "none" : "0 2px 8px rgba(0,0,0,0.03)" }}>
                              {renderIcon(s, 18)} 
                              <span style={{ lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          {/* «Conoce el lugar»: solo embeds YouTube/TikTok/Instagram,
              que no pueden ir de encabezado con autoplay mudo fiable;
              quedan tras VER MENÚ y antes de la galería, solo planes
              de pago, como en la #782. El clip nativo (.mp4/.webm)
              ya va en el encabezado (opción A) y no se duplica aquí.
              La lista sigue solo con fotos. */}
          {embedSectionApplies(business.plan, business.video_url) && asyncEmbedUrl && (() => {
            let embedData = { type: 'iframe', url: asyncEmbedUrl };
            if (asyncEmbedUrl?.startsWith("{")) {
              try { embedData = JSON.parse(asyncEmbedUrl); } catch(e){ /* ignore */ }
            }
            return (
              <div style={{ padding: "20px 20px 0" }}>
                <div className="text-base" style={{ fontWeight: 800, color: dText, marginBottom: 12 }}>{t('detalle_conoce_lugar', 'Conoce el lugar')}</div>
                {embedData.type === 'tiktok' ? (
                  <TikTokBlock url={embedData.url} videoId={embedData.id} />
                ) : (
                  <div style={{ position: "relative", paddingBottom: "56.25%", height: 0, overflow: "hidden", borderRadius: 16, background: isElite ? "rgba(255,255,255,0.05)" : "#E4E4E7" }}>
                    <iframe
                      src={embedData.url}
                      title={t('detalle_conoce_lugar', 'Conoce el lugar')}
                      loading="lazy"
                      style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", border: "none", borderRadius: 16 }}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                )}
              </div>
            );
          })()}

          {/* Próximos partidos del equipo (13 dic 2026, Jonathan:
              A · con pósters): solo si el negocio es un equipo del
              registro con partidos de local futuros. */}
          <TeamUpcomingGames business={business} T={dT} events={events} onEventTap={handleEventTap} />

          {/* Galería: fotos y, si el negocio de pago tiene reel de
              Instagram guardado, su video como primera celda con play
              que se reproduce en el visor (17 dic 2026). La portada
              no se repite abajo (18 dic 2026, caso Tela): con una
              sola foto y sin video no hay elementos y la sección
              «Galería de fotos» no se muestra. */}
          {(() => {
            const galleryItems = buildGalleryItems(business);
            return galleryItems.length > 0 ? (
              <GalleryLayout
                photos={galleryItems}
                T={dT}
                setShowGallery={setShowGallery}
                bizName={business.name}
              />
            ) : null;
          })()}

                    {/* Franja del carrito (Sólo Premium, S7): lo único que
                        dejaba el BusinessStore incrustado — el menú en la
                        ficha nunca se veía y pedía ~272 KB al montar.
                        CartStrip lee useCart sin pedir categorías. */}
          {["premium", "elite", "fideliza"].includes(business.plan) && <CartStrip business={business} T={dT} /> }

          {/* PRODUCTOS AFILIADOS */}
          {Array.isArray(business.affiliate_products) && business.affiliate_products.length > 0 && (
            <div style={{ padding: "20px 0 0" }}>
              <div className="text-base" style={{ fontWeight: 800, color: dText, marginBottom: 12, padding: "0 20px" }}>{t('detalle_productos_recomendados', 'Productos Recomendados')}</div>
              <div style={{ display: "flex", gap: 12, overflowX: "auto", padding: "0 20px 10px", scrollSnapType: "x mandatory" }} className="no-scrollbar scroll-fade-x">
                {business.affiliate_products.map((ap, i) => (
                  <a key={i} href={ap.url} target="_blank" rel="noreferrer" style={{ flexShrink: 0, width: 140, background: dT.white, borderRadius: 12, overflow: "hidden", textDecoration: "none", border: `1px solid ${dT.border}`, scrollSnapAlign: "start", display: "flex", flexDirection: "column", boxShadow: "0 2px 10px rgba(0,0,0,0.05)" }}>
                    <div style={{ width: "100%", height: 140, background: dT.bg, position: "relative" }}>
                      {ap.image ? <img src={ap.image} alt={ap.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>...</div>}
                      <div style={{ position: "absolute", bottom: 6, left: 6, background: "rgba(0,0,0,0.7)", color: "#fff", padding: "2px 6px", borderRadius: 6, fontSize: 11, fontWeight: 800, backdropFilter: "blur(4px)" }}>{ap.price}</div>
                    </div>
                    <div style={{ padding: "8px 10px", flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: dT.text, lineHeight: 1.2, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", textAlign: "center" }}>{ap.title}</div>
                      <div style={{ fontSize: 10, color: dT.green, fontWeight: 800, marginTop: 4, display: "flex", alignItems: "center", justifyContent: "center", gap: 2 }}>
                         {t('detalle_ver_producto', 'Ver producto')}
                      </div>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* BANNER MERCADO LIBRE */}
          {business.mercado_libre_url && (
            <MercadoLibreShowcase nickname={business.mercado_libre_url} bizName={business.name} />
          )}

          {/* Promociones / Cupones / Menú originales preservados */}
          {promos.filter(p => p?.biz_id === business.id && p?.img_url).length > 0 && <div style={{ padding: "20px 20px 0" }}>
            <div className="text-base" style={{ fontWeight: 800, color: dText, marginBottom: 16 }}>{t('detalle_promociones_destacadas', 'Promociones destacadas')}</div>
            {promos.filter(p => p?.biz_id === business.id && p?.img_url).slice(0, 3).map(p => <div key={p.id} style={{ borderRadius: 16, overflow: "hidden", marginBottom: 10 }}><img src={getThumbUrl(p?.img_url, 1200, 600)} alt={t('detalle_promocion_de', 'Promoción de {nombre}').replace('{nombre}', business.name)} style={{ width: "100%", display: "block", borderRadius: 16 }} loading="lazy" /></div>)}
          </div>}
          {coupons.filter(c => c.biz_id === business.id).length > 0 && <div style={{ padding: "20px 20px 0" }}>
            <div className="text-base" style={{ fontWeight: 800, color: dText, marginBottom: 16, display: "flex", alignItems: "center", gap: 6 }}><Icon name="coupon" size={18} color={dText} />{t('detalle_cupones_descuento', 'Cupones de descuento')}</div>
            {coupons.filter(c => c.biz_id === business.id).map(c => {
              const saved = wallet.includes(c.id);
              const claimedAt = claimedCoupons[c.id];
              let timeLeftStr = "";
              let isExpired = false;
              let uniqueCode = c.code;
              
              if (claimedAt) {
                 const diff = 86400000 - (Date.now() - claimedAt);
                 if (diff <= 0) { isExpired = true; timeLeftStr = t('detalle_expirado', 'Expirado'); }
                 else {
                    const h = Math.floor(diff / 3600000);
                    const m = Math.floor((diff % 3600000) / 60000);
                    timeLeftStr = t('detalle_tiempo_restante', '{h}h {m}m restantes').replace('{h}', h).replace('{m}', m);
                 }
                 uniqueCode = c.code + "-" + claimedAt.toString().slice(-4);
              }

              let rewardTitle;
              if (c.discount_type === "fixed") rewardTitle = `-$${c.discount_amount}`;
              else if (c.discount_type === "promo") rewardTitle = t('detalle_promocion', 'Promoción');
              else rewardTitle = `-${c.discount_pct}%`;

              return (
                <div key={c.id} style={{ marginBottom: 16 }}>
                  <CouponCard 
                    coupon={c} 
                    bizName={business.name} 
                    isClaimed={!!claimedAt}
                    uniqueCode={uniqueCode}
                    dark={sheetDark} 
                    T={dT}
                    onClaimClick={(e) => {
                      if (!user) { setShowAuth(true); toast$(t('detalle_inicia_reclamar', 'Inicia sesión para reclamar')); return; }
                      if (!claimedAt) {
                        const newClaimed = { ...claimedCoupons, [c.id]: Date.now() };
                        setClaimedCoupons(newClaimed);
                        localStorage.setItem("citymap_claims", JSON.stringify(newClaimed));
                        if (!saved) {
                           const valid = [...wallet, c.id];
                           setWallet(valid);
                           localStorage.setItem("citymap_wallet", JSON.stringify(valid));
                        }
                        toast$(t('detalle_cupon_activado', '¡Cupón activado por 24 horas!'));
                      }
                    }}
                  />
                </div>
              );
            })}
          </div>}
          {raffles && raffles.filter(r => r.biz_id === business.id).length > 0 && <div style={{ padding: "20px 20px 0" }}>
            <div className="text-base" style={{ fontWeight: 800, color: dText, marginBottom: 16, display: "flex", alignItems: "center", gap: 6 }}><Icon name="gift" size={18} color="#D94F3D" />{t('detalle_sorteos_activos', 'Sorteos Activos')}</div>
            {raffles.filter(r => r.biz_id === business.id).map(r => {
              const participated = (r.participants || []).some(p => p.user_id === user?.id);
              const isEnded = new Date(r.ends_at).getTime() < Date.now();
              return <div key={r.id} style={{ background: "linear-gradient(135deg, #FFF9E6, #FFF0B3)", borderRadius: 16, padding: "16px", marginBottom: 10, border: "1.5px solid #FDE047" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 12 }}>
                  <div style={{ width: 44, height: 44, borderRadius: 12, background: "#F59E0B", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff" }}><Icon name="gift" size={24} /></div>
                  <div style={{ flex: 1 }}>
                    <div className="text-base" style={{ fontWeight: 900, color: "#92400E" }}>{r.title}</div>
                    <div className="text-xs" style={{ color: "#B45309", marginTop: 2, fontWeight: 600 }}>{r.description}</div>
                  </div>
                </div>
                <div style={{ background: "rgba(255,255,255,0.6)", borderRadius: 10, padding: "10px", marginBottom: 12, textAlign: "center" }}>
                  <div className="text-xs" style={{ fontWeight: 800, color: "#92400E", letterSpacing: 1, textTransform: "uppercase" }}>{t('premio', 'Premio')}</div>
                  <div className="text-sm" style={{ fontWeight: 900, color: "#D97706" }}>{r.prize}</div>
                </div>
                <button onClick={async (e) => {
                  e.stopPropagation();
                  if (!user) { setShowAuth(true); toast$(t('detalle_inicia_participar', 'Inicia sesión para participar')); return; }
                  try {
                    await dbService.joinRaffle(r.id, user.id);
                    setRaffles(prev => prev.map(x => x.id === r.id ? { ...x, participants: [...(x.participants || []), { user_id: user.id }] } : x));
                    toast$(t('detalle_participando_sorteo', '¡Estás participando en el sorteo!'));
                  } catch (e) { console.log(e); }
                }} disabled={participated || isEnded} style={{ width: "100%", padding: "12px", borderRadius: 12, border: "none", background: participated ? "#16A34A" : (isEnded ? "#D1D5DB" : "#F59E0B"), color: "#fff", fontWeight: 800, fontSize: 14, cursor: (participated || isEnded) ? "default" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, boxShadow: participated || isEnded ? "none" : "0 4px 14px rgba(245, 158, 11, 0.4)" }}>
                  {isEnded ? t('detalle_sorteo_finalizado', 'Sorteo finalizado') : (participated ? <><Icon name="check" size={16} color="#fff" /> {t('detalle_estas_participando', '¡Estás participando!')}</> : <><Icon name="star" size={16} color="#fff" /> {t('detalle_participar_gratis', 'Participar Gratis')}</>)}
                </button>
              </div>;
            })}
          </div>}
          {/* Menú en PDF/imágenes (15 nov 2026): el gate pedía solo
          'destacado' y tras la migración (#364) ningún negocio actual
          lo cumplía; ahora vale para cualquier plan de pago, como el
          resto de funciones de pago. */}
          {['pro', 'elite', 'fideliza', 'destacado', 'premium'].includes(business.plan) && business.menu_pdf_url && (() => {
            const menuUrls = parseMenuUrls(business.menu_pdf_url);
            const isSinglePdf = menuUrls.length === 1 && menuUrls[0].toLowerCase().includes(".pdf");
            return (
              <div style={{ padding: "24px 20px 0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <div className="text-base" style={{ fontWeight: 800, color: dText, letterSpacing: "-0.5px" }}>{isCatalog ? t('detalle_catalogo', 'Catálogo') : t('detalle_menu', 'Menú')}</div>
                  {!isSinglePdf && menuUrls.length > 2 && (
                    <div onClick={() => setShowMenuGallery(true)} style={{ fontSize: 13, fontWeight: 700, color: dT.green, cursor: "pointer" }}>{t('detalle_ver_todo', 'Ver todo')}</div>
                  )}
                </div>

                {!isSinglePdf && (
                  <div style={{ display: "flex", gap: 12, overflowX: "auto", paddingBottom: 10, scrollSnapType: "x mandatory" }} className="no-scrollbar scroll-fade-x">
                    {menuUrls.slice(0, 3).map((url, i) => (
                      <div key={i} onClick={() => setShowMenuGallery(true)} style={{ flexShrink: 0, width: 140, height: 180, borderRadius: 12, overflow: "hidden", background: "transparent", scrollSnapAlign: "start", cursor: "pointer", border: `1px solid ${isElite ? "rgba(255,255,255,0.1)" : dT.border}`, position: "relative" }}>
                        <img src={getThumbUrl(url, 400, 600)} style={{ width: "100%", height: "100%", objectFit: "cover" }} alt={isCatalog ? t('detalle_catalogo', 'Catálogo') : t('detalle_menu', 'Menú')} />
                        {i === 2 && menuUrls.length > 3 && (
                          <div className="text-base" style={{ position: "absolute", inset: 0, background: "rgba(0, 0, 0, 0.5)", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 800 }}>
                            +{t('detalle_mas_hojas', '{n} hojas').replace('{n}', menuUrls.length - 3)}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <button aria-label={isCatalog ? t('detalle_ver_catalogo_min', 'Ver catálogo') : t('detalle_ver_menu_min', 'Ver menú')} onClick={() => isSinglePdf ? window.open(menuUrls[0], '_blank') : setShowMenuGallery(true)} style={{ width: '100%', padding: '12px 16px', borderRadius: 14, background: sheetDark ? '#27272A' : '#18181B', border: 'none', color: '#FFFFFF', fontSize: 14, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', marginTop: isSinglePdf ? 0 : 8, boxShadow: '0 4px 12px rgba(0,0,0,0.1)', fontFamily: "inherit" }}>
                  <div style={{ width: 32, height: 32, borderRadius: '50%', background: sheetDark ? '#FAFAFA' : '#111111', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon name="file" size={16} color={sheetDark ? '#111111' : '#ffffff'} />
                  </div>
                  <span className="text-sm" style={{ fontWeight: 800, color: "#ffffff" }}>
                    {isSinglePdf ? t('detalle_abrir_pdf', 'Abrir {tipo} en PDF').replace('{tipo}', isCatalog ? t('detalle_catalogo_min', 'catálogo') : t('detalle_menu_min', 'menú')) : t('detalle_ver_completo', 'Ver {tipo} completo ({n} hojas)').replace('{tipo}', isCatalog ? t('detalle_catalogo_min', 'catálogo') : t('detalle_menu_min', 'menú')).replace('{n}', menuUrls.length)}
                  </span>
                </button>
              </div>
            );
          })()}

          {/* Mercado Libre */}
          <MercadoLibreShowcase nickname={business.mercado_libre_nickname} bizName={business.name} dText={dText} dSub={dSub} T={dT} />

          {/* Redes Sociales */}
          {((business.instagram || business.social_links?.instagram) || (business.facebook || business.social_links?.facebook) || (business.tiktok || business.social_links?.tiktok) || (business.social_links?.youtube) || (business.website || business.social_links?.website)) && <div style={{ padding: "12px 20px 0", textAlign: "center" }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", columnGap: 20, rowGap: 4, paddingBottom: 4 }}>
              {(business.instagram || business.social_links?.instagram) && <div onClick={() => window.open(`https://instagram.com/${(business.instagram || business.social_links?.instagram)?.replace("@","")}`, "_blank")} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", flexShrink: 0 }}>
                <div style={{ width: 22, height: 36, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <img src="/instagram.svg" alt="Instagram" style={{ width: "20px", height: "20px", objectFit: "contain" }} />
                </div>
                <span className="text-sm" style={{ fontWeight: 600, color: dSub }}>Instagram</span>
              </div>}
              {(business.facebook || business.social_links?.facebook) && <div onClick={() => window.open(`https://facebook.com/${(business.facebook || business.social_links?.facebook)?.replace("@","")}`, "_blank")} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", flexShrink: 0 }}>
                <div style={{ width: 22, height: 36, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <img src="/facebook.svg" alt="Facebook" style={{ width: "20px", height: "20px", objectFit: "contain" }} />
                </div>
                <span className="text-sm" style={{ fontWeight: 600, color: dSub }}>Facebook</span>
              </div>}
              {(business.tiktok || business.social_links?.tiktok) && <div onClick={() => window.open(`https://tiktok.com/${business.tiktok || business.social_links?.tiktok}`, "_blank")} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", flexShrink: 0 }}>
                <div style={{ width: 22, height: 36, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <img src="/tiktok.svg" alt="TikTok" style={{ width: "20px", height: "20px", objectFit: "contain" }} />
                </div>
                <span className="text-sm" style={{ fontWeight: 600, color: dSub }}>TikTok</span>
              </div>}
              {business.social_links?.youtube && <div onClick={() => window.open(`https://youtube.com/${business.social_links?.youtube.startsWith('@') ? '' : '@'}${business.social_links?.youtube}`, "_blank")} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", flexShrink: 0 }}>
                <div style={{ width: 22, height: 36, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <img src="/youtube.svg" alt="YouTube" style={{ width: "20px", height: "20px", objectFit: "contain" }} />
                </div>
                <span className="text-sm" style={{ fontWeight: 600, color: dSub }}>YouTube</span>
              </div>}
              {(business.website || business.social_links?.website) && <div onClick={() => goWeb(business, null)} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", flexShrink: 0 }}>
                 <Icon name="globe" size={22} color="#0EA5E9" />
                <span className="text-sm" style={{ fontWeight: 600, color: dSub }}>{t('detalle_sitio_web', 'Sitio web')}</span>
              </div>}
            </div>
          </div>}

          {/* Eventos del Negocio */}
          {(() => {
            const teamGameIds = new Set(upcomingTeamGames(events, business).map(e => e.id));
            const bizEvents = events.filter(e => e.biz_id === business.id && e.status === "approved" && e.active !== false && !teamGameIds.has(e.id));
            if (bizEvents.length === 0) return null;
            return <div style={{ paddingTop: 24 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, paddingLeft: 20, paddingRight: 20 }}>
                <div className="text-base" style={{ fontWeight: 800, color: dText }}>{t('detalle_agenda', 'Agenda')}</div>
                <div className="text-xs" style={{ color: dSub, fontWeight: 600 }}>{bizEvents.length} {bizEvents.length === 1 ? t('detalle_evento', 'evento') : t('detalle_eventos', 'eventos')}</div>
              </div>
              {/* Con UN solo evento la tarjeta quedaba pegada a la izquierda
                  (10 dic 2026, Jonathan: «un poquito más grande centrada»):
                  mismo criterio que el carrusel del inicio
                  (EventPeekCarousel): centrar solo con n === 1, con 2 o más
                  el centrado rompería el scroll. */}
              <div className="scroll-fade-x" style={{ display: "flex", gap: 12, overflowX: "auto", paddingLeft: 20, paddingRight: 20, paddingBottom: 8, scrollbarWidth: "none", WebkitOverflowScrolling: "touch", justifyContent: bizEvents.length === 1 ? "center" : undefined }}>
                {bizEvents.map(ev => {
                  // Píldora de fecha como la del inicio (10 dic 2026,
                  // Jonathan): «Hoy» / «Mañana» / día de semana + número
                  // («Viernes 18»), mismo texto y estilo que
                  // EventPeekCarousel. Sin título ni fecha encima del
                  // póster: el póster ya los trae y tapaban la imagen.
                  const pill = formatWheelDayPill(ev, { today: eventDayKey(new Date(), window.CITY_TZ), lang });
                  return (
                    <div key={ev.id} className="press" onClick={() => handleEventTap(ev)}
                      style={{ position: "relative", flexShrink: 0, width: 160, height: 240, borderRadius: 16, overflow: "hidden", cursor: "pointer", background: dBg, boxShadow: "0 8px 24px rgba(0,0,0,0.18)" }}>
                      {(ev.img_url || ev.img)
                        ? <img src={getThumbUrl(ev.img_url || ev.img || "", 300, 420)} alt={ev.title} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }} />
                        : <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 48 }}>🎭</div>
                      }
                      {pill && <span aria-hidden="true" style={{ position: "absolute", top: 6, left: "50%", transform: "translateX(-50%)", zIndex: 5, background: "#111111", color: "#fff", padding: "3px 8px", borderRadius: 8, fontSize: 8, fontWeight: 800, lineHeight: 1.2, letterSpacing: 0.5, boxShadow: "0 2px 8px rgba(0, 0, 0, 0.5)", whiteSpace: "nowrap", pointerEvents: "none" }}>{pill}</span>}
                    </div>
                  );
                })}
              </div>
            </div>;
          })()}


          {/* Location & Schedule Native Style */}
          <div style={{ display: "flex", flexDirection: "column", padding: "0 20px" }}>
            
            <BusinessHours business={business} T={dT} text={dText} sub={dSub} border={isElite ? "rgba(255,255,255,0.1)" : dT.border} timeZone={window.CITY_TZ} />

            {/* Ubicación Row */}
            {(!business.hide_location && business.address && business.address.trim() !== '') && <div style={{ padding: "20px 0", borderBottom: `1px solid ${isElite ? "rgba(255,255,255,0.1)" : dT.border}`, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1, minWidth: 0, textAlign: "left" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <Icon name="map-pin" size={22} color={dText} />
                  <span className="business-section-title" style={{ color: dText }}>{t('detalle_ubicacion', 'Ubicación')}</span>
                </div>
                <div className="business-address" style={{ color: dSub, paddingLeft: 34 }}>{business.address}</div>
                <button onClick={e => goDir(business, e)} style={{alignSelf:"flex-start",marginLeft:34,minHeight:36,padding:0,background:"transparent",border:0,color:dText,fontSize:13,fontWeight:600,fontFamily:"inherit",cursor:"pointer",textDecoration:"underline",textUnderlineOffset:3}}>{t('como_llegar', 'Cómo llegar')} ↗</button>
                {/* Preview del mapa (29 nov 2026): imagen guardada en
                    Storage con el emoji del negocio encima; si el negocio
                    aún no tiene imagen, el componente no pinta nada y la
                    ficha queda como hoy. Al tocarla abre nuestro mapa
                    (2 dic 2026, Jonathan). */}
                <div style={{ marginLeft: 34 }}>
                  {/* El tap abre NUESTRO mapa a PANTALLA COMPLETA con el
                      negocio centrado y su pin abierto (2 dic 2026,
                      Jonathan: «Sí, a pantalla completa»): GMap ya vuela
                      al pin seleccionado y ningún efecto borra `mapPin`
                      al ir a /mapa, así que basta con poner el pin,
                      ampliar y navegar. Al ampliar, `showRoute` pasa a
                      true y la ruta (Auto por defecto) se pide sola con
                      el GPS; sin GPS solo se acerca al pin, como al
                      ampliar con ⤢ hoy. «Cómo llegar» de abajo sigue
                      siendo el que abre Google Maps. */}
                  {/* MAPA-N-R1 (tanda 3): sin key, si el negocio A no tenía
                      preview guardada (failed → null), al navegar a B la
                      preview seguía sin mostrarse porque el estado no se
                      reseteaba. La key por negocio remonta el componente
                      al cambiar de ficha y resetea loaded/failed/logo. */}
                  <BusinessMapPreview key={business?.id || business?.slug} business={business} cats={cats} T={dT} onOpenMap={() => { setMapPin(business); setMapFullScreen(true); navigate("map"); }} />
                </div>
              </div>

            </div>}
          </div>

          {/* Centinela S6: el IntersectionObserver lo vigila y dispara la
              carga del script de Google Maps cuando el usuario se acerca
              a las reseñas (~700 px antes). Solo existe en negocios
              elegibles (pago + place_id); en el resto, cero peticiones. */}
          {showGoogleReviews && business.social_links?.google_place_id && (
            <div ref={googleReviewsSentinelRef} aria-hidden="true" style={{ height: 1 }} />
          )}

          {/* Skeleton S6: mientras el script + la petición de reseñas están en vuelo
              tras el disparo del centinela, la cáscara reserva la altura
              de la sección (cabecera + 3 reseñas + botón) para que al
              llegar el contenido no empuje las reseñas internas. Si el
              script falla o no hay reseñas, colapso silencioso como hoy. */}
          {showGoogleReviews && business.social_links?.google_place_id && reviewsNear && !mapsFailed && (mapsLoading || googleReviewsLoading || (mapsOk && !googleReviewsSettled)) && (
            <div style={{ padding: "32px 20px 0" }} aria-hidden="true">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <img src="/googlelogo.svg" alt="" style={{ width: 20, height: 20, objectFit: "contain" }} />
                  <span className="business-section-title" style={{ color: dText }}>{t('detalle_resenas_google', 'Reseñas en Google')}</span>
                </div>
                <div style={{ width: 72, height: 14, borderRadius: 7, background: dT.border }} />
              </div>
              <div style={{ background: isElite ? dCard : dT.card, borderRadius: 16, padding: "16px", border: "none", display: "flex", flexDirection: "column", gap: 16 }}>
                {/* Fila esqueleto con la MISMA geometría que GoogleReviewItem
                    (medido a 390 px: fila real 148 px): cabecera 41 px
                    (avatar 32 + nombre/fecha) + texto 4 líneas a 15 px
                    lh 1.65 (~99 px, el tope de 140 caracteres). Si la
                    reseña real es más corta, queda un pequeño salto
                    residual; si es larga, la altura ya está reservada. */}
                {[0, 1, 2].map((i) => (
                  <React.Fragment key={i}>
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", height: 41, marginBottom: 8 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
                          <div style={{ width: 32, height: 32, borderRadius: "50%", background: dT.border, flexShrink: 0 }} />
                          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                            <div style={{ width: 110, height: 14, borderRadius: 6, background: dT.border }} />
                            <div style={{ width: 70, height: 12, borderRadius: 6, background: dT.border }} />
                          </div>
                        </div>
                        <div style={{ width: 60, height: 12, borderRadius: 6, background: dT.border }} />
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 13 }}>
                        <div style={{ width: "100%", height: 14, borderRadius: 6, background: dT.border }} />
                        <div style={{ width: "96%", height: 14, borderRadius: 6, background: dT.border }} />
                        <div style={{ width: "88%", height: 14, borderRadius: 6, background: dT.border }} />
                        <div style={{ width: "60%", height: 14, borderRadius: 6, background: dT.border }} />
                      </div>
                    </div>
                    {i < 2 && <div style={{ height: 1, background: dT.border }} />}
                  </React.Fragment>
                ))}
                <div style={{ width: "100%", height: 44, borderRadius: 12, background: dT.border, opacity: 0.6 }} />
              </div>
            </div>
          )}

          {/* Reseñas de Google Maps (solo en negocios de pago, regla 12 nov 2026) */}
          {showGoogleReviews && business.social_links?.google_place_id && googleData && googleData.reviews && googleData.reviews.length > 0 && (
            <div style={{ padding: "32px 20px 0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <img src="/googlelogo.svg" alt="Google" style={{ width: 20, height: 20, objectFit: "contain" }} />
                  <span className="business-section-title" style={{ color: dText }}>{t('detalle_resenas_google', 'Reseñas en Google')}</span>
                </div>
                <div className="text-sm" style={{ fontWeight: 700, color: dSub }}>{googleData.rating} ★ {t('detalle_num_resenas', '({n} reseñas)').replace('{n}', googleData.count)}</div>
              </div>
              <div style={{ background: isElite ? dCard : dT.card, borderRadius: 16, padding: "16px", border: "none", display: "flex", flexDirection: "column", gap: 16 }}>
                {googleData.reviews.slice(0, 3).map((r, i) => (
                  <GoogleReviewItem 
                    key={i} 
                    r={r} 
                    isElite={isElite} 
                    dText={dText} 
                    dSub={dSub} 
                    T={dT} 
                    isLast={i === Math.min(googleData.reviews.length, 3) - 1} 
                  />
                ))}
                
                <a href={`https://search.google.com/local/reviews?placeid=${business.social_links.google_place_id}`} target="_blank" rel="noreferrer" style={{ width: "100%", padding: "12px", background: "transparent", border: `1.5px solid ${isElite ? "rgba(255,255,255,0.1)" : dT.border}`, borderRadius: 12, fontSize: 13, fontWeight: 700, color: dText, cursor: "pointer", marginTop: 4, display: "block", textAlign: "center", textDecoration: "none", boxSizing: "border-box" }}>
                  {t('detalle_leer_todas_google', 'Leer todas en Google Maps')}
                </a>
              </div>
            </div>
          )}

          {/* Reseñas Internas */}
          <div style={{ padding: "12px 20px 84px", marginBottom: 20 }}>
            <div style={{ padding: "20px 0", borderBottom: `1px solid ${isElite ? "rgba(255,255,255,0.1)" : dT.border}`, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, marginBottom: 20 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, color: dText }}>
                  <Icon name="star_f" size={22} color={dText} />
                  <span className="text-base" style={{ fontWeight: 700 }}>{t('detalle_resenas', 'Reseñas')}</span>
                </div>
                <div className="text-sm" style={{ color: dSub, lineHeight: 1.5, paddingLeft: 34 }}>{bizReviews.length > 0 || reviewsLoading ? t('detalle_comparte_experiencia', 'Comparte tu experiencia') : t('detalle_primero_resena', 'Sé el primero en dejar reseña')}</div>
              </div>
              <button aria-label={t('detalle_escribir_resena', 'Escribir reseña')} className="press" onClick={() => { if (!user) { setShowAuth(true); return; } setShowReview(v => !v); }} style={{ width: 44, height: 44, borderRadius: "50%", background: "transparent", border: "none", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, cursor: "pointer" }}>
                <Icon name="edit" size={20} color={dText} />
              </button>
            </div>

            {showReview && <div style={{ background: dBg, borderRadius: 12, padding: 14, marginBottom: 16, border: `1px solid ${isElite ? "rgba(255,255,255,0.1)" : dT.border}` }}>
              <div style={{ display: "flex", gap: 4, marginBottom: 10 }}>{[1, 2, 3, 4, 5].map(s => <button key={s} onClick={() => setReviewStar(s)} style={{ background: "none", border: "none", cursor: "pointer", padding: 2 }}><Icon name={s <= reviewStar ? "star_f" : "star"} size={24} color={s <= reviewStar ? dT.text : dT.sub} style={{ marginTop: -2 }} /></button>)}</div>
              <textarea className="inp" rows={3} style={{ resize: "none", marginBottom: 10 }} placeholder={t('detalle_placeholder_experiencia', 'Comparte tu experiencia…')} defaultValue={reviewTextRef.current} onChange={e => { reviewTextRef.current = e.target.value; }} />
              
              {reviewImgFile && (
                <div style={{ position: "relative", width: 80, height: 80, marginBottom: 10, borderRadius: 8, overflow: "hidden", border: `1px solid ${dT.border}` }}>
                  <img src={URL.createObjectURL(reviewImgFile)} alt="Preview" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  <button aria-label={t('detalle_quitar_foto', 'Quitar foto')} onClick={() => setReviewImgFile(null)} style={{ position: "absolute", top: 4, right: 4, background: "rgba(0,0,0,0.6)", color: "#fff", border: "none", borderRadius: "50%", width: 20, height: 20, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}><Icon name="x" size={10} color="#fff" /></button>
                </div>
              )}
              
              <div style={{ display: "flex", gap: 10 }}>
                <label style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 44, height: 44, borderRadius: 12, background: isElite ? "rgba(255,255,255,0.1)" : dT.bg, border: `1px dashed ${dT.border}`, cursor: "pointer", flexShrink: 0 }}>
                  <input type="file" accept="image/*" hidden onChange={e => { if(e.target.files[0]) setReviewImgFile(e.target.files[0]); }} />
                  <Icon name="camera" size={20} color={dSub} />
                </label>
                <button className="btn-g press" style={{ flex: 1, padding: 12, opacity: reviewImgLoading ? 0.7 : 1 }} onClick={() => postReview(business.id)} disabled={reviewImgLoading}>
                  {reviewImgLoading ? t('detalle_publicando', 'Publicando...') : t('detalle_publicar_resena', 'Publicar reseña')}
                </button>
              </div>
            </div>}
            {bizReviews.slice(0, showAllReviews ? bizReviews.length : 3).map((r, i) => <div key={i} style={{ padding: "16px 0", borderBottom: `1px solid ${isElite ? "rgba(255,255,255,0.1)" : dT.border}` }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <ReviewAvatar avatarUrl={r.avatar_url} userInit={r.user_init} userColor={r.user_color} />
                  <div>
                    <div className="text-sm" style={{ fontWeight: 800, color: dText }}>{r.user_name}</div>
                    <div className="text-xs" style={{ color: dSub, marginTop: 2 }}>{new Date(r.created_at).toLocaleDateString(lang === 'en' ? 'en-US' : 'es-MX', { day: "numeric", month: "long" })}</div>
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
                  <StarRow n={r.stars} size={14} color={dText} emptyColor={dSub} />
                  {(isAdmin || user?.id === r.user_id) && <button onClick={async () => { 
                      if (window.confirm(t('detalle_confirmar_eliminar_resena', '¿Seguro que deseas eliminar esta reseña?'))) {
                        try {
                          await dbService.deleteReview(r.id); 
                          // Update cache
                          const rem = bizReviews.filter(x => x.id !== r.id);
                          setReviews(rem);
                          const count = rem.length;
                          const avg = count > 0 ? Math.round((rem.reduce((s, x) => s + (x.stars || 0), 0) / count) * 10) / 10 : 0;
                          if (business && business.id) {
                            dbService.updateBusinessStats(business.id, { rating: avg, review_count: count });
                          }
                          toast$(t('detalle_resena_eliminada', 'Reseña eliminada')); 
                        } catch (err) {
                          alert(t('detalle_error_eliminar_resena', 'Error al eliminar la reseña. Puede ser un problema de permisos en la base de datos (RLS).'));
                          console.error(err);
                        }
                      } 
                    }} style={{ background: "none", border: "none", color: dT.red, fontSize: 11, fontWeight: 700, cursor: "pointer", padding: 0 }}>{t('detalle_eliminar', 'Eliminar')}</button>}
                </div>
              </div>
              <p className="text-sm" style={{ color: dText, lineHeight: 1.6, marginTop: 10, marginBottom: r.img_url ? 10 : 12 }}>{r.text}</p>
              {r.img_url && (
                <div style={{ marginBottom: 12, borderRadius: 12, overflow: "hidden", border: `1px solid ${isElite ? "rgba(255,255,255,0.1)" : dT.border}`, width: "100%", maxWidth: 300, background: isElite ? "transparent" : "#f5f5f5" }}>
                  <img src={getThumbUrl(r.img_url, 800, 800)} alt={t('detalle_foto_resena', 'Foto de la reseña')} loading="lazy" style={{ width: "100%", height: "auto", display: "block", maxHeight: 300, objectFit: "cover" }} />
                </div>
              )}
              <div style={{ display: "flex", gap: 10 }}>
                <button className="press" onClick={() => toggleLikeReview(r)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", border: `1px solid ${r.liked_by?.includes(user?.id) ? "#000" : (isElite ? "rgba(255,255,255,0.1)" : dT.border)}`, borderRadius: 20, background: r.liked_by?.includes(user?.id) ? "#000" : dCard, color: r.liked_by?.includes(user?.id) ? "#fff" : dSub, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill={r.liked_by?.includes(user?.id) ? "#fff" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"></path></svg> {t('detalle_util', 'Útil ({n})').replace('{n}', r.liked_by?.length || 0)}
                </button>
              </div>
            </div>)}
            
            {bizReviews.length > 3 && (
              <button 
                className="press" 
                onClick={() => setShowAllReviews(!showAllReviews)} 
                style={{ width: "100%", padding: "14px", background: isElite ? "rgba(255,255,255,0.05)" : dT.bg, border: `1px solid ${isElite ? "rgba(255,255,255,0.1)" : dT.border}`, borderRadius: 12, fontSize: 14, fontWeight: 700, color: dText, cursor: "pointer", marginTop: 16, fontFamily: "inherit" }}
              >
                {showAllReviews ? t('detalle_mostrar_menos', 'Mostrar menos') : t('detalle_ver_todas_resenas', 'Ver todas las reseñas ({n})').replace('{n}', bizReviews.length)}
              </button>
            )}
            
            {!business.user_id && (
              <div style={{ marginTop: 24, paddingTop: 24, borderTop: `1px solid ${isElite ? "rgba(255,255,255,0.1)" : dT.border}`, textAlign: "center" }}>
                <div className="text-sm" style={{ color: dSub, marginBottom: 12 }}>{t('detalle_dueno_pregunta', '¿Eres el dueño o administrador de {nombre}?').replace('{nombre}', business.name)}</div>
                <m.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="press" onClick={() => { if(!user){ setShowAuth(true); toast$(t('detalle_inicia_reclamar_negocio', 'Inicia sesión para reclamar este negocio')); return; } setClaimBiz(business); }} style={{ padding: "10px 20px", background: isElite ? dCard : dT.white, border: `1.5px solid ${isElite ? "rgba(255,255,255,0.2)" : dT.border}`, borderRadius: 20, fontSize: 13, fontWeight: 700, color: dText, cursor: "pointer", fontFamily: "inherit", boxShadow: isElite ? "none" : dT.shadow, outline: 'none' }}>{t('detalle_reclamar_negocio', 'Reclamar este negocio')}</m.button>
              </div>
            )}
          </div>
        </div>
        
        {showBooking && (
          <ErrorBoundary autoRetry={false}>
            <Suspense fallback={
              <div style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
                <div style={{ textAlign: "center", padding: "40px", background: T.white, color: T.text, borderRadius: 24, width: "100%", maxWidth: 440, boxShadow: "0 10px 40px rgba(0,0,0,0.2)" }}>{t('detalle_cargando_reservaciones', 'Cargando reservaciones...')}</div>
              </div>
            }>
              <BookingModal biz={business} onClose={closeBooking} />
            </Suspense>
          </ErrorBoundary>
        )}

        {showLoyalty && (
          <ErrorBoundary autoRetry={false}>
            <Suspense fallback={
              <div style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
                <div style={{ textAlign: "center", padding: "40px", background: T.white, color: T.text, borderRadius: 24, width: "100%", maxWidth: 440, boxShadow: "0 10px 40px rgba(0,0,0,0.2)" }}>{t('detalle_cargando_tarjeta', 'Cargando tarjeta...')}</div>
              </div>
            }>
              {/* La ficha ya no navega a /lealtad/:bizId (nov 2026): el
                  botón «Tarjeta Lealtad» abre este modal en la ficha.
                  La ruta /lealtad/:bizId se conserva para enlaces
                  directos. */}
              <LoyaltyCardModal open={showLoyalty} onClose={() => setShowLoyalty(false)} member={loyaltyDetailQuery.data?.member || null} card={loyaltyDetailQuery.data?.card || null} biz={business} user={user} setShowAuth={setShowAuth} loading={loyaltyDetailQuery.isPending} onEnrolled={() => loyaltyDetailQuery.refetch()} T={T} />
            </Suspense>
          </ErrorBoundary>
        )}

        {showShareCard && (
          <ErrorBoundary autoRetry={false}>
            <Suspense fallback={
              <div style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
                <div style={{ textAlign: "center", padding: "40px", background: T.white, color: T.text, borderRadius: 24, width: "100%", maxWidth: 440, boxShadow: "0 10px 40px rgba(0,0,0,0.2)" }}>{t('detalle_cargando', 'Cargando…')}</div>
              </div>
            }>
              {/* PR #162: la ficha ya no pasa hasMenu: «Para pedir» y
                  «QR del menú» salen de la tarjeta del negocio y viven
                  en la página del menú (BusinessStore, menuOnly). La
                  hoja vuelve a 2 estilos (Oscura y Clara) para todos
                  los negocios, tengan menú o no. El hasMenu de arriba
                  se queda: lo usa el botón «VER MENÚ» de la ficha. */}
              <ShareCardSheet biz={business} onClose={() => setShowShareCard(false)} onShareLink={(b) => doShare(b)} />
            </Suspense>
          </ErrorBoundary>
        )}
        
        {showIntentModal && (
          <div onClick={(e) => { e.stopPropagation(); setShowIntentModal(false); }} style={{ position: 'fixed', inset: 0, zIndex: 100000, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <m.div 
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              style={{ background: dark ? '#27272A' : '#FFFFFF', width: '100%', maxWidth: 320, borderRadius: 24, padding: '32px 24px', textAlign: 'center', boxShadow: '0 24px 48px rgba(0,0,0,0.2)', boxSizing: 'border-box' }}
            >
              {/* Logo en círculo BLANCO con cover + zoom 1.12 (nov 2026,
                  Jonathan: debe verse como en el perfil, donde el
                  emblema llena el círculo). Verificado con los logos
                  REALES de Carrito La Paz y KAVA: con contain + padding
                  8 el emblema quedaba al ~62% y se veían los textos
                  diagonales de las esquinas (+52 311 300 76 20,
                  @carrito.la.paz) y las esquinas negras de KAVA; con
                  cover sin padding el emblema llega al 86–92% y el
                  zoom 1.12 lo lleva al borde sin recortar el texto
                  («TOSTADAS DE ATÚN», «KAVA», «BAKERY COFFEE &
                  BRUNCH» intactos). Zoom mayor (1.25+) sí recorta. */}
              <div style={{ width: 80, height: 80, borderRadius: '50%', background: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px', boxShadow: '0 4px 12px rgba(0,0,0,0.08)', overflow: 'hidden', border: `3px solid ${dark ? '#27272A' : '#FFFFFF'}`, boxSizing: 'border-box' }}>
                {(business.logo_url || business.logo) ? (
                  // Logo con prioridad (hallazgo #7): antes era un <img>
                  // plano con el original entero (132 KB en Carrito La
                  // Paz); ahora se pide el render 200×200 (~10 KB) con
                  // eager + fetchpriority high, sin fundido tardío.
                  <OptimizedImage
                    src={business.logo_url || business.logo}
                    widthRequest={200}
                    heightRequest={200}
                    priority
                    style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'translateZ(0) scale(1.12)' }}
                    alt={business.name}
                  />
                ) : (
                  <img src="/pedido.png" alt="Pedido" style={{ width: 40, height: 40, objectFit: 'contain' }} />
                )}
              </div>
              {/* Título a 20 px y tarjeta con border-box: a 22 px el
                  título (~281 px en fuentes anchas) no cabe en una
                  línea en 360 px (contenido 272 px) y se veía cortado
                  a los lados; con border-box la tarjeta nunca supera
                  los 320 px con su padding. */}
              <h2 style={{ margin: '0 0 12px 0', fontSize: 20, fontWeight: 800, color: dark ? '#FFF' : '#111', fontFamily: 'system-ui, -apple-system, sans-serif', letterSpacing: '-0.3px' }}>
                {t('detalle_como_visitas', '¿Cómo nos visitas hoy?')}
              </h2>
              <p style={{ margin: '0 0 28px 0', fontSize: 14, color: dark ? '#A1A1AA' : '#71717A', lineHeight: 1.5 }}>
                {t('detalle_elige_opcion', 'Elige una opción para mostrarte el menú adecuado.')}
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <button 
                  onClick={() => {
                    setShowIntentModal(false);
                    const cleanSlug = ctx.cleanCityPrefix ? ctx.cleanCityPrefix(business.slug || business.id, business.city_slug || activeCity) : (business.slug || business.id);
                    localStorage.setItem(`intent_${business.id}`, 'local'); navigate(buildMenuPath(business.city_slug || activeCity, cleanSlug, cities));
                  }}
                  className="press"
                  style={{ width: '100%', padding: '16px', background: dark ? '#18181B' : '#FAFAFA', border: `1px solid ${dark ? '#3F3F46' : '#E4E4E7'}`, borderRadius: 16, color: dark ? '#FAFAFA' : '#18181B', fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}
                >
                  <span style={{ fontSize: 24 }}>🍽️</span>
                  {t('detalle_estoy_local', 'Estoy en el local')}
                </button>
                
                <button 
                  onClick={() => {
                    setShowIntentModal(false);
                    const cleanSlug = ctx.cleanCityPrefix ? ctx.cleanCityPrefix(business.slug || business.id, business.city_slug || activeCity) : (business.slug || business.id);
                    localStorage.setItem(`intent_${business.id}`, 'delivery'); navigate(buildMenuPath(business.city_slug || activeCity, cleanSlug, cities));
                  }}
                  className="press"
                  style={{ width: '100%', padding: '16px', background: dark ? '#18181B' : '#FAFAFA', border: `1px solid ${dark ? '#3F3F46' : '#E4E4E7'}`, borderRadius: 16, color: dark ? '#FAFAFA' : '#18181B', fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}
                >
                  <img src="/pedido.png" alt={t('detalle_para_llevar_corto', 'Para llevar')} style={{ width: 24, height: 24, objectFit: 'contain' }} />
                  {t('detalle_para_llevar', 'Para llevar / Domicilio')}
                </button>
              </div>
            </m.div>
          </div>
        )}


    </m.div>
  );
}

