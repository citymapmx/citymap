import CityArrivalSplash from './components/CityArrivalSplash.jsx';
import { isAdminUser } from './lib/adminAccess.js';
import { analyticsOptedOut, buildSiteEvent, createAnalyticsQueue, createSearchTermSettler, createSiteAnalyticsSender, exitKindFromUrl, sectionFromPath } from './lib/siteAnalytics.js';
import { computeReviewStats } from './lib/reviewStats.js';
const AutoSliderEv = ({ children }) => <div className="scroll-fade-x" style={{display:"flex", overflowX:"auto", gap:10}}>{children}</div>;
// setView es un no-op a propósito en el contexto (DetailView no cambia de
// vista desde App): se define una sola vez en módulo para que el
// appContextValue memoizado no se invalide en cada render.
const noopSetView = () => {};
// Secciones del menú que dependen de una ciudad (Eventos, Mapa, Revista).
// Lista estática: vive en módulo para no ser un array nuevo en cada render
// (invalidaría el useCallback de navigate y el appContextValue memoizado).
const CITY_SECTIONS = ['map', 'mapa', 'events', 'eventos', 'explorar', 'mis-planes', 'revista', 'experiencias'];
import { useState, useRef, useEffect, useCallback, Suspense, useMemo } from "react";
import { m } from "framer-motion";
import './App.css';
import { sb, cloudUpload } from './lib/supabase.js';
import { persistMapPinsCache } from './lib/safeStorage.js';
import { readBizCacheEntry, readBizCacheEntryBySlug, saveBizCache } from './lib/offlineCache.js';
import { isSavedAtFresh, BIZ_DETAIL_CACHE_TTL_MS } from './lib/cacheTtl.js';
import * as dbService from './services/dbService.js';

import BottomNav from './components/BottomNav.jsx';
import { useAuthStore } from "./store/useAuthStore.js";
import { useShallow } from 'zustand/react/shallow';
import { useDataStore } from './store/useDataStore.js';
import { useUIStore } from './store/useUIStore.js';
import { useGeolocation } from './hooks/useGeolocation.js';
import { checkGeolocationPermission, getCurrentPositionOnce } from './lib/geolocationSource.js';
import { useTranslation } from './hooks/useTranslation.js';

const AuthModal = lazyWithTimeout(() => import('./components/AuthModal.jsx'));
const GalleryModals = lazyWithTimeout(() => import('./components/GalleryModals.jsx'));
import { useFavorites } from './hooks/useFavorites.js';
import { useLocation, useNavigate } from 'react-router-dom';
import { CITY_TZ, FONT_BIZ, EVENT_CATS, getT, MAINTENANCE_MODE } from './lib/constants.js';
import { searchMatches } from './lib/utils.js';
import { prefetchLoyaltyEntries, clearPrefetchedLoyaltyEntries } from './lib/loyaltyMemberships.js';
import { SPRING_UI } from './lib/spring.js';
import { IS_WORLD, buildCityPath, buildBizUrl } from './lib/domain.js';
import { crossDomainCityUrl, cityHomeSlugFromPath } from './lib/seoRoutes.js';
import { sectionPathForCity, isSectionCityPath } from './lib/sectionRouting.js';
import { isRevistaArticlePath } from './lib/revistaRoute.js';
import { hasHomeTopBar, glassTopBarBackground } from './lib/homeTopBar.js';
import { isAuroraCovered } from './lib/auroraCovered.js';
import { setAnimationsCovered } from './lib/animationPause.js';
import { eventUrl, resolveEventSlug } from './lib/eventUrls.js';
import { isGhostSavedCity, isStayOnInitialPath, resolveHomePath } from './lib/initialRoute.js';
import { shouldReloadOnResume, claimResumeReload, shouldRefreshOnResume } from './lib/loadRecovery.js';
import { lazyWithTimeout } from './lib/lazyWithTimeout.js';
import { warmProfileChunks } from './lib/warmProfileChunks.js';
import Icon from './components/ui/Icon.jsx';
import BrandSplash from './components/ui/BrandSplash.jsx';

import { getEventStatus, CAT_EMOJI, isOpenNow, createSlug, parseMenuUrls, cleanCityPrefix, isNear, whatsappLink } from './lib/utils.js';
import { bizToForm } from './lib/bizForm.js';
const ClaimModal = lazyWithTimeout(() => import('./components/ClaimModal.jsx'));
const PlanPaymentModal = lazyWithTimeout(() => import('./components/PlanPaymentModal.jsx'));
const Uploader = lazyWithTimeout(() => import('./components/Uploader.jsx'));
const AddBizModal = lazyWithTimeout(() => import('./components/AddBizModal.jsx'));
const AccountView = lazyWithTimeout(() => import('./components/AccountView.jsx'));
const Gallery = lazyWithTimeout(() => import('./components/Gallery.jsx'));
const Privacy = lazyWithTimeout(() => import('./Privacy.jsx'));
const Terms = lazyWithTimeout(() => import('./components/Terms.jsx'));
const About = lazyWithTimeout(() => import('./components/About.jsx'));
const AdminNotifs = lazyWithTimeout(() => import('./components/AdminNotifs.jsx'));
const UserNotifs = lazyWithTimeout(() => import('./components/UserNotifs.jsx'));
const TripsView = lazyWithTimeout(() => import('./components/TripsView.jsx'));
const GMap = lazyWithTimeout(() => import('./components/GMap.jsx'));
const MapPicker = lazyWithTimeout(() => import('./components/map/MapPicker.jsx'));
const AdminPanel = lazyWithTimeout(() => import("./components/AdminPanel.jsx"));
const OwnerDashboardView = lazyWithTimeout(() => import("./views/OwnerDashboardView.jsx"));
const OwnerStatsView = lazyWithTimeout(() => import("./views/OwnerStatsView.jsx"));
const LoyaltyCardView = lazyWithTimeout(() => import("./views/LoyaltyCardView.jsx"));
const ScanView = lazyWithTimeout(() => import("./views/ScanView.jsx"));
const StoreAdminPanel = lazyWithTimeout(() => import("./components/store/StoreAdminPanel.jsx"));
const OnboardingModal = lazyWithTimeout(() => import('./components/modals/OnboardingModal.jsx'));

import CountryPickerDropdown from "./components/CountryPickerDropdown.jsx";
import CosmicBackground from "./components/ui/CosmicBackground.jsx";
import MaintenanceScreen from "./components/MaintenanceScreen.jsx";
import { resolveMaintenanceBypass, setMaintenanceBypass } from "./lib/maintenanceBypass.js";

const LoaderFallback = () => <BrandSplash />;
const PAGE_LOAD_SEED = Math.random();


// Clean base URL — strips any accidental /rest/v1 suffix



import { AppContext } from "./context/AppContext.jsx";
const HomeView = lazyWithTimeout(() => import("./views/HomeView.jsx"));
const GlobalHomeView = lazyWithTimeout(() => import("./views/GlobalHomeView.jsx"));
const DetailView = lazyWithTimeout(() => import("./views/DetailView.jsx"));
const MapView = lazyWithTimeout(() => import("./views/MapView.jsx"));
const EventsView = lazyWithTimeout(() => import("./views/EventsView.jsx"));
const ReservationsAgenda = lazyWithTimeout(() => import("./components/ReservationsAgenda.jsx"));
const CreateEventModal = lazyWithTimeout(() => import("./components/modals/CreateEventModal.jsx"));
const EventDetailModal = lazyWithTimeout(() => import("./components/modals/EventDetailModal.jsx"));
const EventNotFound = lazyWithTimeout(() => import("./components/modals/EventNotFound.jsx"));
const ScheduleModal = lazyWithTimeout(() => import("./components/modals/ScheduleModal.jsx"));

import AppRouter from './router/AppRouter.jsx';
const SideMenu = lazyWithTimeout(() => import('./components/SideMenu.jsx'));

// Precarga de pestañas principales al tocar la barra inferior (12 dic
// 2026, causa raíz de la tarjeta «Algo salió mal»): el chunk de la
// sección empieza a bajar en el pointerdown, antes del click, y queda
// en caché de módulo + caché runtime del SW. Entrar a Eventos/Revista/
// Mapa/Perfil ya no depende de un import() frío que, tras un despliegue
// o con red lenta, tardaba o llegaba mezclado. No baja nada en ocioso
// (decisión H8): solo lo que el dedo ya pidió.
const preloadMainTab = id => {
  const tabs = { home: HomeView, 'mis-planes': TripsView, map: MapView, eventos: EventsView, account: AccountView };
  tabs[id]?.preload?.();
};

// Mismo patrón para entrar al Admin desde Mi Perfil o el botón
// flotante (14 dic 2026, «Quise entrar a mi actividad y no entra»):
// el chunk del panel empieza a bajar en el pointerdown y el toque
// no espera un import() frío con la pantalla sin cambios
// (Suspense fallback null mientras baja).
const preloadAdminPanel = () => { AdminPanel.preload?.(); };


import { PushNotifications } from '@capacitor/push-notifications';
import { Capacitor } from '@capacitor/core';
import { useCapacitorHardwareBack } from './hooks/useCapacitorHardwareBack.js';
import { useCapacitorStatusBar } from './hooks/useCapacitorStatusBar.js';
import { usePushNotifications } from './hooks/usePushNotifications.js';
import { orderBusinessIds, appendBusinessIds, getBusinessQueryState } from './lib/businessListing.js';
import EventReminderPrompt from './components/EventReminderPrompt.jsx';
import EventAccountInviteCard from './components/EventAccountInviteCard.jsx';
import { INVITE_PENDING_FAVORITE_KEY } from './lib/eventChangeAlerts.js';
import { useWebPush } from './hooks/useWebPush.js';
import { useInAppNotifications } from './hooks/useInAppNotifications.js';
import { useAdminNotifUnread } from './hooks/useAdminNotifUnread.js';
import { useAppSEO } from './hooks/useAppSEO.js';
import { useAppInitialization } from './hooks/useAppInitialization.js';
import OfflineScreen from './components/OfflineScreen.jsx';
// Event listing routes already identify their screen and city; startup must preserve them.
const isEventsRoute = (pathname) => {
  const segments = pathname.split('/').filter(Boolean);
  return segments.length >= 1 && segments.length <= 2 && (segments[0] === 'eventos' || segments[0] === 'explorar');
};
import { categoryFromUrl, isDirectCategoryPath, isBusinessDetailPath } from './lib/categoryRouting.js';
import { rankTopRated } from './lib/googleRatings.js';
import { preloadCityHeroImage, preloadDetailHeroImage, preloadEventPosterImage } from './lib/heroPreload.js';
import { resolveCityHeroImage } from './lib/cityHeroImages.js';
import { shouldHoldSplashForSavedCity } from './lib/savedCityBoot.js';
import { isBootFastPathReady } from './lib/bootGate.js';
import { shouldSkipCityLoadOnRoot, shouldLoadCityOnNavigate } from './lib/arranque.js';
const NON_HOME_PREFIXES = ['/mapa', '/eventos', '/explorar', '/explorer', '/mis-planes', '/revista', '/experiencias', '/tours', '/negocios', '/planes', '/favoritos', '/cuenta', '/itinerarios', '/itinerario', '/plan', '/about', '/privacy', '/terms', '/admin_notifs', '/user_notifs', '/manage', '/stats', '/precios', '/lealtad', '/wallet', '/scan', '/login', '/reservar', '/herramientas', '/mipanel'];

function isHomePath(pathname) {
  if (pathname === '/') return true;
  if (NON_HOME_PREFIXES.some(p => pathname.startsWith(p))) return false;
  const segments = pathname.split('/').filter(Boolean);
  const maxHomeSegments = IS_WORLD ? 2 : 1;
  return segments.length <= maxHomeSegments;
}

import useGoogleMapsPreload from './hooks/useGoogleMapsPreload.js';

export default function CityGuide() {
  const location = useLocation();
  const routerNavigate = useNavigate();
  const [backgroundLocation, setBackgroundLocation] = useState(null);
  const [scrolled, setScrolled] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);

  useEffect(() => {
    // Guard (tanda 3, hallazgo 12): el listener corre en cada evento
    // de scroll, pero solo avisa a React cuando se cruza el umbral;
    // antes llamaba setScrolled en cada evento.
    let last = false;
    const handleScroll = () => {
      const next = window.scrollY > 80;
      if (next !== last) {
        last = next;
        setScrolled(next);
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Data
  const data = useDataStore(useShallow(s => ({
    events: s.events, setEvents: s.setEvents, promos: s.promos, setPromos: s.setPromos, coupons: s.coupons, setCoupons: s.setCoupons, banners: s.banners, setBanners: s.setBanners,
    reviews: s.reviews, setReviews: s.setReviews, cats: s.cats, setCats: s.setCats, cityCats: s.cityCats, cities: s.cities, setCities: s.setCities, wallet: s.wallet, setWallet: s.setWallet, claimedCoupons: s.claimedCoupons,
    dbReady: s.dbReady, setDbReady: s.setDbReady, dbError: s.dbError, setDbError: s.setDbError, mapPins: s.mapPins, setMapPins: s.setMapPins, cityPins: s.cityPins, myBizList: s.myBizList, setMyBizList: s.setMyBizList,
    globalFavCounts: s.globalFavCounts, setGlobalFavCounts: s.setGlobalFavCounts, loadData: s.loadData, loadMapPins: s.loadMapPins, loadMyBiz: s.loadMyBiz, setExperiences: s.setExperiences,
    fetchMoreBiz: s.fetchMoreBiz, countFilteredBiz: s.countFilteredBiz
  })));
  const {
    events, setEvents, promos, setPromos, coupons, setCoupons, banners, setBanners,
    reviews, setReviews, cats, setCats, cityCats, cities, setCities, wallet, setWallet, claimedCoupons,
    dbReady, setDbReady, dbError, setDbError, mapPins, setMapPins, cityPins, myBizList, setMyBizList,
    globalFavCounts, setGlobalFavCounts, loadData, loadMapPins, loadMyBiz, setExperiences, fetchMoreBiz, countFilteredBiz
  } = data;

  // Auth
  const { user, setUser, authChecked, setAuthChecked, profile, setProfile, showAuth, setShowAuth, authMode, setAuthMode, authForm, setAuthForm, authLoading, authErr, setAuthErr, handleAuth, handleSignOut } = useAuthStore(useShallow(s => ({ user: s.user, setUser: s.setUser, authChecked: s.authChecked, setAuthChecked: s.setAuthChecked, profile: s.profile, setProfile: s.setProfile, showAuth: s.showAuth, setShowAuth: s.setShowAuth, authMode: s.authMode, setAuthMode: s.setAuthMode, authForm: s.authForm, setAuthForm: s.setAuthForm, authLoading: s.authLoading, authErr: s.authErr, setAuthErr: s.setAuthErr, handleAuth: s.handleAuth, handleSignOut: s.handleSignOut })));

  // Precarga de tarjetas de lealtad al abrir la app (12 Nov 2026, Jonathan
  // eligió «Cargarla al abrir la app»): en cuanto se conoce la sesión, las
  // entradas se cargan en segundo plano (sin await: no frena el arranque ni
  // la primera pintura) para que ya estén ahí al abrir el perfil. También
  // cubre el inicio de sesión durante la sesión. Al cerrar sesión se
  // descarta la precarga. Si falla, el carrusel carga al entrar como
  // siempre.
  useEffect(() => {
    if (user) prefetchLoyaltyEntries(user);
    else clearPrefetchedLoyaltyEntries();
  }, [user]);

  // UI & Initialization
  const {
    initialView,
    deepLinkHandled,
    initialParams,
    initialBizParam,
    initialEvParam,
    initialVistaParam,
    initialManageParam,
    initialPlanParam,
    initialJoinParam,
    initialCatParam,
    initialExpSlugParam
  } = useAppInitialization();
  const { activeCat, setActiveCat, selected, setSelected, mapPin, setMapPin, mapFullScreen, navActive, ownerPanelOpen, showAdmin, setShowAdmin, showPlans, setShowPlans, claimBiz, setClaimBiz, showAddBiz, setShowAddBiz, showGallery, setShowGallery, showMenuGallery, setShowMenuGallery, showSchedule, setShowSchedule, showLocPicker, setShowLocPicker, selectedEvent, setSelectedEvent, eventNotFound, setEventNotFound, activeCity, setActiveCity, showCountryPicker, setShowCountryPicker, dark, setDark, toast, toast$, setInstallPromptEvent, ownerView, setOwnerView } = useUIStore(useShallow(s => ({ activeCat: s.activeCat, setActiveCat: s.setActiveCat, selected: s.selected, setSelected: s.setSelected, mapPin: s.mapPin, setMapPin: s.setMapPin, mapFullScreen: s.mapFullScreen, navActive: s.navActive, ownerPanelOpen: s.ownerPanelOpen, showAdmin: s.showAdmin, setShowAdmin: s.setShowAdmin, showPlans: s.showPlans, setShowPlans: s.setShowPlans, claimBiz: s.claimBiz, setClaimBiz: s.setClaimBiz, showAddBiz: s.showAddBiz, setShowAddBiz: s.setShowAddBiz, showGallery: s.showGallery, setShowGallery: s.setShowGallery, showMenuGallery: s.showMenuGallery, setShowMenuGallery: s.setShowMenuGallery, showSchedule: s.showSchedule, setShowSchedule: s.setShowSchedule, showLocPicker: s.showLocPicker, setShowLocPicker: s.setShowLocPicker, selectedEvent: s.selectedEvent, setSelectedEvent: s.setSelectedEvent, eventNotFound: s.eventNotFound, setEventNotFound: s.setEventNotFound, activeCity: s.activeCity, setActiveCity: s.setActiveCity, showCountryPicker: s.showCountryPicker, setShowCountryPicker: s.setShowCountryPicker, dark: s.dark, setDark: s.setDark, toast: s.toast, toast$: s.toast$, setInstallPromptEvent: s.setInstallPromptEvent, ownerView: s.ownerView, setOwnerView: s.setOwnerView })));
  
  const { t } = useTranslation();

  // --- NATIVE BACK BUTTON & DEEP LINKS (Capacitor) ---
  useCapacitorHardwareBack();
  useCapacitorStatusBar(dark);

  // Track view changes logic removed as it's now handled by react-router history
  // ------------------------------------

  // --- NOTIFICATIONS ---
  usePushNotifications();
  useInAppNotifications();
  // Punto rojo de «Notificaciones de Admin» sin ver (solo admin).
  useAdminNotifUnread();
  const { requestAndRegister: requestWebNotifications } = useWebPush({ citySlug: activeCity, userId: user?.id, enabled: true });


  useEffect(() => {
    // Aterrizaje del salto entre dominios con ?cg_v=<despliegue>
    // (seoRoutes): el parámetro ya cumplió (forzar HTML fresco) y se
    // quita de la URL visible sin recargar.
    if (window.location.search.includes('cg_v=')) {
      const params = new URLSearchParams(window.location.search);
      params.delete('cg_v');
      const clean = params.toString();
      window.history.replaceState(null, '', `${window.location.pathname}${clean ? `?${clean}` : ''}${window.location.hash}`);
    }
    // La ciudad de la URL vive en el otro dominio: saltar a su canónica.
    // El middleware ya redirige, pero el Service Worker sirve la
    // navegación desde caché y el 308 no llega a dispararse (21 nov 2026:
    // /us/los-angeles se quedaba en .mx con el muro vacío). El salto es a
    // otro origen, así que el SW no lo intercepta. Va primero, antes de
    // cargar datos de la ciudad equivocada.
    const canonical = crossDomainCityUrl(window.location.pathname, IS_WORLD, window.location.search);
    if (canonical) {
      window.location.href = canonical;
      return;
    }
    if (initialParams.current.citySlug && initialParams.current.citySlug !== activeCity) {
      // La ciudad por defecto no se persiste: si se guardara como
      // "guadalajara", la entrada rápida y la "Segunda entrada" del
      // arranque leerían cg_city_slug y sacarían de "/" a esa ciudad en
      // la primera visita. En memoria sigue valiendo para cargar datos.
      setActiveCity(initialParams.current.citySlug, { persist: !initialParams.current.citySlugIsDefault });
      // A9 (21 nov 2026): en "/" sin ciudad guardada (ciudad por
      // defecto) no se carga la ciudad entera: el muro global hace sus
      // propias consultas y solo necesita `cities` del store, que ya
      // cargó el efecto de arranque con refreshCities. Al elegir ciudad
      // desde el muro, handleCitySelect llama a loadData. La excepción
      // son los enlaces profundos, que sí necesitan los datos.
      const p = initialParams.current;
      const hasDeepLink = Boolean(p.b || p.ev || p.vista || p.cat || p.manage || p.planId || p.joinToken || p.expSlug);
      if (!shouldSkipCityLoadOnRoot({ citySlugIsDefault: p.citySlugIsDefault, pathname: window.location.pathname, hasDeepLink })) {
        loadData(initialParams.current.citySlug);
      }
    }
    
    if (initialParams.current.cat && initialParams.current.cat !== activeCat) {
      setActiveCat(initialParams.current.cat);
    }

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
       
      setInstallPromptEvent(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [showMoreTopRated, setShowMoreTopRated] = useState(false);
  const [showMoreTopFavs, setShowMoreTopFavs] = useState(false);

  // Texto de la reseña en ref, no en estado (11 dic 2026, tanda 3,
  // hallazgo 12): como estado en la raíz, cada tecla repintaba App y
  // todos los consumidores del contexto. El textarea es no
  // controlado (defaultValue + escritura al ref): teclear no
  // repinta nada, el texto sobrevive a cerrar/abrir el formulario
  // igual que antes y postReview lo lee del ref al publicar.
  const reviewTextRef = useRef("");
  const [reviewStar, setReviewStar] = useState(5);
  const [showReview, setShowReview] = useState(false);
  const [reviewImgFile, setReviewImgFile] = useState(null);
  const [reviewImgLoading, setReviewImgLoading] = useState(false);


  const [storeAdminBiz, setStoreAdminBiz] = useState(null);
  const [adminStoreBiz, setAdminStoreBiz] = useState(null);
  const [showCreateEvent, setShowCreateEvent] = useState(false);

  const [savedEventIds, setSavedEventIds] = useState(() => { try { return JSON.parse(localStorage.getItem("cg_saved_ev") || "[]"); } catch { return []; } });
  const [savedExpIds, setSavedExpIds] = useState(() => { try { return JSON.parse(localStorage.getItem("cg_saved_exp") || "[]"); } catch { return []; } });
  const [addBizForm, setAddBizForm] = useState({ name: "", category: "", emoji: "", description: "", address: "", phone: "", whatsapp: "", website: "", video_url: "", lat: "", lng: "", photos: [], facebook: "", instagram: "", tiktok: "", schedule: {} });
  const [editBizId, setEditBizId] = useState(null);

  // Plan de pago pendiente: cuando alguien elige Destacado/Premium sin tener
  // negocio, el plan queda guardado y el flujo sigue al login o al registro
  // del negocio; al volver, los planes se reabren con ese plan elegido.
  const [pendingPlan, setPendingPlan] = useState(null);
  const pendingPlanHandledRef = useRef(null);
  // Regreso de Stripe: ?success=true o ?canceled=true en la URL.
  const [payStatus, setPayStatus] = useState(null);
  const payReturnRef = useRef(null);
  
  const [activeTab, setActiveTab] = useState("descubrir");
  const [search, setSearch] = useState(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      return params.get("q") || "";
    }
    return "";
  });

  const [mapQ, setMapQ] = useState("");
  const [nearbyRadius, setNearbyRadius] = useState(1);
  const [nearbyFilter, setNearbyFilter] = useState("all"); // "all" | "open"
  const [fade, setFade] = useState(true);
  const [resolvingDeepLink, setResolvingDeepLink] = useState(!!initialParams.current.b || !!initialParams.current.ev);
  const [navbarVisible, setNavbarVisible] = useState(true);
  const [requireCitySelection, setRequireCitySelection] = useState(() => !initialParams.current.citySlug && !["lealtad", "wallet", "scan", "about", "privacy", "terms", "mipanel", "herramientas"].includes(initialView) && window.location.pathname !== "/");
  const [hasOnboarded, setHasOnboarded] = useState(() => localStorage.getItem('citymap_onboarded') === 'true');
  const lastScrollY = useRef(0);
  // Sección pendiente tras elegir ciudad en el muro global: cuando se toca
  // Eventos/Mapa/Revista en "/" se abre el seleccionador y, al elegir la
  // ciudad, se abre esa sección en esa ciudad (no la ciudad guardada).
  const pendingSectionRef = useRef(null);
  useEffect(() => {
    // Guard + rAF (13 dic 2026, auditoría de animaciones, bajos):
    // antes cada evento de scroll llamaba setNavbarVisible aunque el
    // valor no cambiara. Ahora los eventos se juntan en un frame y
    // solo se avisa a React cuando la barra cambia de verdad; el
    // umbral de 8 px y el comportamiento son los mismos.
    let raf = 0;
    let ticking = false;
    let visible = true;
    const update = () => {
      ticking = false;
      const currentY = window.scrollY;
      let next = visible;
      if (currentY < 10) next = true;
      else if (currentY > lastScrollY.current + 8) next = false;
      else if (currentY < lastScrollY.current - 8) next = true;
      lastScrollY.current = currentY;
      if (next !== visible) {
        visible = next;
        setNavbarVisible(next);
      }
    };
    const handleScroll = () => {
      if (ticking) return;
      ticking = true;
      raf = window.requestAnimationFrame(update);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.cancelAnimationFrame(raf);
    };
  }, []);

  // Iniciar un plan de pago: con negocio, se abre el modal de pago
  // (PlanPaymentModal);
  // sin negocio, se guarda el plan y se sigue al login o al registro.
  const startPaidPlan = (plan, billing) => {
    setPendingPlan({ key: plan.key, billing });
    if (!user) { setShowPlans(false); setShowAuth(true); return; }
    if (!myBizList?.length) { setShowPlans(false); setShowAddBiz(true); return; }
    setShowPlans(true);
  };

  // Tras el login con un plan pendiente: abrir el registro del negocio
  // (o los planes, si ya tiene uno). Se consulta la lista fresca para no
  // abrir el registro a quien ya tiene negocio.
  useEffect(() => {
    if (!pendingPlan || !user || pendingPlanHandledRef.current === pendingPlan) return;
    pendingPlanHandledRef.current = pendingPlan;
    (async () => {
      const list = await loadMyBiz(user.id);
      if (list?.length) setShowPlans(true);
      else setShowAddBiz(true);
    })();
  }, [user, pendingPlan, loadMyBiz, setShowPlans, setShowAddBiz]);

  // Tras crear el negocio, volver a los planes con el plan elegido.
  useEffect(() => {
    if (!pendingPlan || !myBizList?.length) return;
    setShowPlans(true);
  }, [pendingPlan, myBizList, setShowPlans]);

  // Solo 1 negocio por cuenta: si se abre el registro y el usuario ya
  // tiene un negocio, se abre la edición de su negocio en vez de un
  // registro nuevo. Cubre los puntos que llaman setShowAddBiz directo
  // del store (pie, mapa, muro, estado vacío); /negocios y /cuenta ya lo
  // hacen directo en su propio handler.
  useEffect(() => {
    if (!showAddBiz || editBizId || !user) return;
    const first = myBizList?.[0];
    if (!first) return;
    setEditBizId(first.id);
    setAddBizForm(bizToForm(first));
  }, [showAddBiz, editBizId, user, myBizList, setEditBizId, setAddBizForm]);

  // Regreso de Stripe: leer ?success=true una sola vez y limpiar la URL
  // para no repetir el aviso al recargar. ?canceled=true se lee DESPUÉS
  // de quitar el splash de arranque (init, junto al remove de
  // boot-splash): el toast vive 3 s y el splash (z-index 9999999) lo
  // tapa, así que dispararlo al montar no se ve en un arranque frío.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('success') === 'true') {
      payReturnRef.current = { success: true, trial: params.get('trial') === '1' };
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  // Confirmar el pago al volver: recargar los negocios y ver si el plan ya
  // quedó activo (el webhook puede tardar unos segundos).
  useEffect(() => {
    const ret = payReturnRef.current;
    if (!ret?.success || !user) return;
    payReturnRef.current = null;
    (async () => {
      setPayStatus({ state: 'confirming', trial: ret.trial });
      let plan = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const list = await loadMyBiz(user.id);
        plan = list?.[0]?.plan;
        if (plan === 'pro' || plan === 'elite' || plan === 'fideliza' || plan === 'destacado' || plan === 'premium') break;
        await new Promise(r => setTimeout(r, 4000));
      }
      if (plan === 'pro' || plan === 'destacado') setPayStatus({ state: 'active', planName: 'Presencia', trial: ret.trial });
      else if (plan === 'elite' || plan === 'premium') setPayStatus({ state: 'active', planName: 'Ventas', trial: ret.trial });
      else if (plan === 'fideliza') setPayStatus({ state: 'active', planName: 'Fideliza', trial: ret.trial });
      else setPayStatus({ state: 'pending', trial: ret.trial });
    })();
  }, [user, loadMyBiz]);
  
  const { city, setCity, locating, setLocating, userCoords, setUserCoords, userCoordsFresh, locationGranted, detectedTown, setDetectedTown, detectedState, setDetectedState, getKm, detectCity, handleCitySelect } = useGeolocation({ activeCity, cities, mapPins, toast$, setActiveCity: (s) => {
      const oldPath = buildCityPath(activeCity, cities);
      const newPath = buildCityPath(s, cities);
      const isOnHomePath = location.pathname === "/" || location.pathname === `/${activeCity}` || location.pathname === `/${s}` || location.pathname === oldPath || location.pathname === newPath || location.pathname.includes("/c/")
        // Ruta directa de categoría (/:ciudad/:categoria) y detalle de
        // negocio (/:ciudad/:slug, /:ciudad/:slug/reservar): antes no se
        // reconocían como inicio, la URL vieja se quedaba y el efecto de
        // categoría re-derivaba la categoría anterior sobre la ciudad
        // nueva (bug 29 nov 2026: cambiar de ciudad abría Tiendas en
        // vez del inicio).
        || isDirectCategoryPath(location.pathname, IS_WORLD)
        || isBusinessDetailPath(location.pathname, IS_WORLD);
      const sectionPath = sectionPathForCity(location.pathname, s);
      /* La navegación va ANTES de cambiar la ciudad en el store: así el splash «Preparando {ciudad}» se dispara al cambiar citySlug con la sección ya puesta (si fuera al revés, el efecto del splash vería el cambio de ciudad con la ruta vieja y no entraría). */
      if (isOnHomePath || requireCitySelection) {
        // Reseteo explícito de vista, mismo orden que navigate("home"):
        // scroll instantáneo con la lista aún montada, luego los reseteos,
        // luego la navegación. Sin esto la categoría, la búsqueda, el
        // detalle abierto y el scroll de la ciudad vieja sobrevivían al
        // cambio de ciudad.
        window.scrollTo(0, 0);
        setActiveCat("explorar");
        setSearch("");
        setSelected(null);
        setSelectedEvent(null);
        setEventNotFound(null);
        setMapPin(null);
        routerNavigate(newPath, { replace: true, viewTransition: true });
      } else if (sectionPath) {
        // Se conserva la sección, pero la búsqueda y el detalle abierto
        // pertenecen a la ciudad vieja y se limpian. activeCat NO se toca:
        // los chips del Mapa siguen filtrando la ciudad nueva.
        setSearch("");
        setSelected(null);
        setSelectedEvent(null);
        setEventNotFound(null);
        setMapPin(null);
        routerNavigate(sectionPath, { replace: true, viewTransition: true });
      }
      setActiveCity(s);
      loadData(s);
    } });
  const { favIds, setFavIds, collections, setCollections, movingBiz, setMovingBiz, activeCollection, setActiveCollection, newColModal, setNewColModal, newColForm, setNewColForm, loadFavs, toggleFav, createCollection, updateCollection, deleteCollection } = useFavorites({ sb, user, setShowAuth });

  // Favoritos de eventos en el servidor (tabla event_favorites, PR #213):
  // al entrar, sube los guardados locales (cg_saved_ev) que aún no estén y
  // deja el estado con la unión de ambos. Sin la tabla (aún sin migrar) o
  // sin red, falla en silencio: el guardado local sigue mandando.
  const loadSavedEvents = useCallback(async (uid) => {
    if (!uid) return;
    let localIds = [];
    try {
      const parsed = JSON.parse(localStorage.getItem('cg_saved_ev') || '[]');
      if (Array.isArray(parsed)) localIds = parsed.filter(Boolean);
    } catch { /* localStorage no disponible o corrupto: no hay locales */ }
    try {
      const rows = await sb.get('event_favorites', `?user_id=eq.${uid}&select=event_id`);
      const serverIds = (rows || []).map((r) => r.event_id).filter(Boolean);
      const missing = localIds.filter((id) => !serverIds.includes(id));
      if (missing.length > 0) {
        await sb.upsert('event_favorites', missing.map((event_id) => ({ user_id: uid, event_id })), 'user_id,event_id');
      }
      const union = [...new Set([...serverIds, ...localIds])];
      setSavedEventIds(union);
      try { localStorage.setItem('cg_saved_ev', JSON.stringify(union)); } catch { /* localStorage no disponible, se ignora */ }
    } catch { /* tabla aún sin crear o sin red: manda el guardado local */ }
  }, []);

  useEffect(() => {
    if (dbError) {
      toast$("Problema de conexión o base de datos. Mostrando info guardada.");
    }
  }, [dbError, toast$]);

  useEffect(() => {
    if (!dbReady) return;
    const valid = wallet.filter(wId => {
      const cp = coupons.find(c => c.id === wId);
      if (!cp) return false;
      if (cp.expires_at) {
        const expDate = new Date(cp.expires_at);
         
        expDate.setHours(23, 59, 59, 999);
        if (expDate < new Date()) return false;
      }
      return true;
    });
    if (valid.length !== wallet.length) {
       
      setWallet(valid);
       
      localStorage.setItem("citymap_wallet", JSON.stringify(valid));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coupons, dbReady]);

  // getT(dark) construye un objeto nuevo en cada llamada: sin memo, T
  // invalidaría el appContextValue memoizado en cada render.
  const T = useMemo(() => getT(dark), [dark]);
  // Héroe sin foto de respaldo (14 dic 2026, Jonathan borró la foto
  // de Tepic en Admin y salía otra de la catedral): manda solo el
  // bg_image de la fila de la ciudad activa; sin fila o con
  // bg_image null/vacío no hay foto. El snapshot fijo por slug de
  // la rapidez H9 se quitó entero: resucitaba fotos borradas en
  // frío y si la oleada de `cities` fallaba. La precarga de abajo
  // se dispara en cuanto `cities` llega (red o caché local).
  const cityImg = resolveCityHeroImage(cities, activeCity);
  // El encabezado de la ciudad tiene la foto de fondo. En el inicio la
  // barra superior se ve desde el primer momento: nació sólida el 11 dic
  // 2026 y desde el 13 dic 2026 lleva el mismo cristal que la barra
  // inferior (pedido de Jonathan); ver src/lib/homeTopBar.js.
  const onCityHero = hasHomeTopBar({ pathname: location.pathname, activeCity, hasCityPhoto: Boolean(cityImg) });

  // Velocidad H4 (5 dic 2026): precargar el héroe en cuanto se conoce la
  // ciudad — bg_image llega con la oleada 1 de ciudades (o de la caché) y
  // App ya está montada, mientras que el héroe solo se renderiza cuando
  // sale el splash y HomeView (lazy) monta: sin esto el héroe se pedía a
  // t≈22 s y era el LCP (26,1 s en frío). Solo en la home de ciudad, donde
  // el héroe se renderiza; fuera de ahí se quita el enlace. El splash no
  // se toca: la precarga solo adelanta la descarga, no la salida.
  useEffect(() => {
    preloadCityHeroImage(onCityHero ? cityImg : null);
  }, [cityImg, onCityHero]);

  // Rapidez H9 (10 dic 2026): la foto de la ficha y el póster del evento
  // se precargan en cuanto resuelve su propio dato (selected /
  // selectedEvent), sin esperar a que monte el chunk perezoso de la
  // vista. Mismos href/srcset/sizes que el <img> para que el navegador
  // reutilice la descarga; al cerrar se quita el enlace. heroUrl es el
  // mismo que usa DetailView (photos con url, si no banner_url, si no
  // logo_url); el póster es img_url o img del evento.
  const detailHeroUrl = selected?.photos?.find(p => p?.url)?.url || selected?.banner_url || selected?.logo_url || null;
  useEffect(() => {
    preloadDetailHeroImage(detailHeroUrl);
  }, [detailHeroUrl]);
  const eventPosterUrl = selectedEvent?.img_url || selectedEvent?.img || null;
  useEffect(() => {
    preloadEventPosterImage(eventPosterUrl);
  }, [eventPosterUrl]);
  const rawTz = cities.find(c => c.slug === activeCity)?.timezone || CITY_TZ[activeCity] || "America/Mexico_City";
  const cityTz = rawTz.includes(";") ? rawTz.split(";")[0] : rawTz;
  if (typeof window !== "undefined") {
    window.CITY_TZ = cityTz;
  }
  const isOpen = useCallback(b => isOpenNow(b, cityTz), [cityTz]);



  // eslint-disable-next-line react-hooks/exhaustive-deps
  const loadReviews = useCallback(async bizId => { if (!bizId) return; try { const r = await dbService.getBusinessReviews(bizId); setReviews(Array.isArray(r) ? r : []); } catch { setReviews([]); }; }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const loadExperienceReviews = useCallback(async expId => { if (!expId) return; try { const r = await dbService.getExperienceReviews(expId); setReviews(Array.isArray(r) ? r : []); } catch { setReviews([]); }; }, []);


  // Track analytics
  const trackEvent = useCallback(async (bizId, type) => {
      try { await dbService.trackAnalyticsEvent(bizId, type, activeCity); } catch (e) { console.error(e); }
  }, [activeCity]);

  // Visita a un evento (10 dic 2026): se registra con el id del evento
  // (columna event_id de analytics) y el negocio si lo tiene. No usar
  // trackEvent: ese manda el id como biz_id y el evento no es un negocio.
  const trackEventView = useCallback(async (ev) => {
    if (!ev?.id) return;
    try { await dbService.trackAnalyticsEvent(ev.biz_id || null, "view_event", ev.city_slug || activeCity, { event_id: ev.id }); } catch (e) { console.error(e); }
  }, [activeCity]);

  // Analítica propia (14 dic 2026, «medir»): visitas por ciudad,
  // búsquedas y salidas, sin datos personales (ver
  // lib/siteAnalytics.js). Nada bloquea el arranque: la visita se
  // anota en ocioso, los eventos van en lote con keepalive y todo
  // fallo es silencioso. No se mide al admin ni a quien pidió no
  // ser medido (DNT/GPC). El contexto vivo va en un ref para que
  // los listeners se instalen una sola vez.
  const siteAnalyticsRef = useRef(null);
  const siteAnalyticsCtxRef = useRef({});
  siteAnalyticsCtxRef.current = { city: activeCity, pathname: location.pathname, isAdmin: isAdminUser(user, profile) };
  useEffect(() => {
    if (typeof window === "undefined" || analyticsOptedOut(window.navigator)) return undefined;
    const send = createSiteAnalyticsSender({
      postAnalytics: (rows) => sb.post("analytics", rows, { minimal: true, keepalive: true }),
      postSearchLog: (rows) => sb.post("search_logs", rows, { minimal: true, keepalive: true }),
    });
    const queue = createAnalyticsQueue({ send });
    const enqueue = (type, extra = {}) => {
      const ctx = siteAnalyticsCtxRef.current;
      if (ctx.isAdmin) return;
      queue.enqueue(buildSiteEvent(type, { city: ctx.city, section: sectionFromPath(ctx.pathname), ...extra }));
    };
    siteAnalyticsRef.current = { queue, enqueue };

    // Una visita por sesión de pestaña (sin id de sesión).
    const SESSION_KEY = "cg_analytics_session_v1";
    const sessionCounted = () => { try { return sessionStorage.getItem(SESSION_KEY) === "1"; } catch { return false; } };
    let idleId = null;
    let idleTimer = null;
    if (!sessionCounted()) {
      const fire = () => {
        if (sessionCounted() || siteAnalyticsCtxRef.current.isAdmin) return;
        try { sessionStorage.setItem(SESSION_KEY, "1"); } catch { /* sin almacenamiento: cuenta igual */ }
        enqueue("session_start");
      };
      if (typeof window.requestIdleCallback === "function") idleId = window.requestIdleCallback(fire, { timeout: 3000 });
      else idleTimer = window.setTimeout(fire, 1500);
    }

    // Salidas: clic en un enlace que sale de citymap (boletos,
    // WhatsApp, teléfono, mapas, redes…). Solo el tipo, nunca la
    // URL. Los botones window.open ya se miden como leads legacy.
    const onClick = (e) => {
      const anchor = e.target?.closest?.("a[href]");
      if (!anchor || anchor.closest("[data-cg-admin]")) return;
      const kind = exitKindFromUrl(anchor.href, window.location.origin);
      if (kind) enqueue("exit", { kind });
    };
    document.addEventListener("click", onClick, true);

    // Última sección vista al salir; la cola se vacía al ocultarse
    // la página para no perder el lote en el móvil.
    let endSent = false;
    const onVisibility = () => { if (document.visibilityState === "hidden") queue.flush(); };
    const onPageHide = () => {
      if (!endSent && sessionCounted()) { endSent = true; enqueue("session_end"); }
      queue.flush();
    };
    const onPageShow = (e) => { if (e.persisted) endSent = false; };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      if (idleId !== null && typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idleId);
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      siteAnalyticsRef.current = null;
    };
  }, []);

  // Búsqueda principal: solo el término asentado (4 s sin teclear,
  // cada tecla reinicia el reloj), una vez por término y ciudad en
  // esta sesión. Antes eran 1,5 s y quien tecleaba despacio dejaba
  // una fila por pausa («eag», «eagle», «eagle point»…).
  const searchSettlerRef = useRef(null);
  if (!searchSettlerRef.current) {
    searchSettlerRef.current = createSearchTermSettler({
      onSettle: (term, city) => siteAnalyticsRef.current?.enqueue("search", { term, city }),
    });
  }
  useEffect(() => {
    searchSettlerRef.current.offer(search, activeCity);
  }, [search, activeCity]);
  useEffect(() => {
    // Al salir, el pendiente es el término final visible: se anota
    // en vez de perderse (la cola se vacía en el mismo pagehide).
    const onPageHide = () => searchSettlerRef.current.flush();
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, []);

useEffect(() => {
    (async () => {
      // Limpieza de caché por versión (Punto 9)
      const APP_VERSION = "1.1.0"; // Actualizar esta versión cuando cambien las estructuras de datos
      if (localStorage.getItem("cg_app_version") !== APP_VERSION) {
        Object.keys(localStorage).forEach(key => {
          if (key.startsWith("cg_data_") || key.startsWith("cg_mapPins_")) {
            localStorage.removeItem(key);
          }
        });
         
        localStorage.setItem("cg_app_version", APP_VERSION);
        console.log("Caché limpiado por actualización de versión.");
      }

      // Entrada rápida a la ciudad guardada: decidir ANTES de cargar datos,
      // con la lista de ciudades del caché, para no mostrar el muro segundos
      // mientras carga. Sin hash (el regreso de Google OAuth lo necesita
      // intacto) ni query (los enlaces profundos usan ?b=, ?vista=, etc.).
      // Si no hay caché válido, cae al redirect tardío de la rama final.
      if (window.location.pathname === "/" && !window.location.hash && !window.location.search) {
        const savedCity = localStorage.getItem("cg_city_slug");
        if (savedCity) {
          try {
            const cached = JSON.parse(localStorage.getItem(`cg_data_${savedCity}_v5`) || "null");
            const knownCities = Array.isArray(cached?.ci) ? cached.ci : [];
            if (knownCities.some((c) => c.slug === savedCity)) {
              routerNavigate(buildCityPath(savedCity, knownCities), { replace: true });
            }
          } catch { /* sin caché válido: lo decide la rama final tras cargar */ }
        }
      }

      // Parsear token de OAuth si viene en la URL (Google web o Apple web)
      const oauthReturned = sb.parseOAuthHash();
      // Retorno de la OAuth WEB de Apple (fallback del login nativo): la
      // Custom Tab vuelve a /login?from=app#access_token=...; pasar la
      // sesión a la app por deep link, igual que hace el callback de GIS
      // con Google (AppLoginView). Solo cuando el token acaba de llegar
      // en esta carga (oauthReturned) y la página es /login?from=app.
      if (
        oauthReturned &&
        window.location.pathname === '/login' &&
        new URLSearchParams(window.location.search).get('from') === 'app'
      ) {
        const at = localStorage.getItem('cg_t');
        const rt = localStorage.getItem('cg_r');
        if (at) {
          window.location.href = `mx.citymap.app://login#access_token=${encodeURIComponent(at)}${rt ? `&refresh_token=${encodeURIComponent(rt)}` : ''}`;
        }
      }
      // Cargar sesión y datos en paralelo
      
      // Rapidez H10 (10 dic 2026): el dato propio de la ficha/evento se
      // pide EN PARALELO con loadData, no después: en frío la ficha
      // esperaba a toda la oleada de la home (~220 KB) para pedir su fila
      // de 1,4 KB, y el contenido llegaba 3–5 s tarde. La promesa arranca
      // aquí y su continuación monta la vista en cuanto resuelve
      // (setSelected / setSelectedEvent); la rama de abajo solo la espera
      // para no caer en las ramas de vista/categoría. El resolver es el
      // mismo, solo el orden: sin cambio visual. La guarda de ruta evita
      // aplicar un enlace si el visitante ya navegó a otro lado mientras
      // resolvía; el catch vacío evita unhandledRejection si el efecto
      // retorna antes (rama de manage) — la rama de abajo lo espera y su
      // try/catch manda.
      const urlB = initialBizParam.current;
      const urlEv = resolveEventSlug(initialEvParam.current);
      const deepLinkPathname = window.location.pathname;
      const parseDeepLinkJSON = (val) => {
        if (typeof val === 'string') {
          try { return JSON.parse(val); } catch(e) { return {}; }
        }
        return val || {};
      };
      let deepLinkPromise = null;
      if (urlB) {
        deepLinkPromise = (async () => {
          const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(urlB);
          const parseBizRow = (row) => ({
            ...row,
            schedule: parseDeepLinkJSON(row.schedule),
            social_links: parseDeepLinkJSON(row.social_links),
            booking_config: parseDeepLinkJSON(row.booking_config),
            blocked_slots: parseDeepLinkJSON(row.blocked_slots),
            photos: parseDeepLinkJSON(row.photos),
            _fullFetched: true,
          });
          const fetchBizRow = async () => {
            const q = isUUID ? `?id=eq.${urlB}` : `?slug=eq.${urlB}`;
            let r = await dbService.getBusinesses(`${q}&status=eq.approved`);
            if (!r?.[0] && !isUUID) {
              const searchName = urlB.split("-").join("%25");
              r = await dbService.getBusinesses(`?name=ilike.*${searchName}*&status=eq.approved`);
            }
            return r?.[0] || null;
          };
          // Visita por enlace directo (Google, enlace compartido, QR):
          // el contador de Actividad de Negocios solo registraba el
          // toque en la tarjeta (handleCardTap), así que estas visitas
          // no aparecían. Este resolver corre una sola vez al arranque
          // (deepLinkHandled), así que no cuenta doble con el toque.
          const trackDeepLinkView = (bizId) => trackEvent(bizId, "view");
          try {
            // Opción B (13 dic 2026): si la ficha ya está guardada en
            // el teléfono, se pinta al instante sin esperar a la red
            // (sin pantalla de carga teniendo datos). Fresca (<1 min,
            // ventana anti-repetición desde el 18 dic 2026, caso
            // Tela) ni se pide; con más de 1 min se refresca por
            // detrás sin bloquear el arranque y la ficha se actualiza
            // sola si cambió foto/logo/horario, y si la red falla se
            // queda lo guardado.
            const deepCity = initialParams.current.citySlugIsDefault ? null : initialParams.current.citySlug;
            const shortSlug = deepCity && urlB.startsWith(`${deepCity}-`) ? urlB.slice(deepCity.length + 1) : null;
            const cachedEntry = isUUID
              ? readBizCacheEntry(urlB)
              : readBizCacheEntryBySlug([urlB, shortSlug], { citySlug: deepCity });
            if (cachedEntry?.data?.id) {
              setSelected(cachedEntry.data);
              navigate("detail");
              setResolvingDeepLink(false);
              if (isSavedAtFresh(cachedEntry.savedAt, Date.now(), BIZ_DETAIL_CACHE_TTL_MS)) {
                trackDeepLinkView(cachedEntry.data.id);
                return;
              }
              // Refresco silencioso desacoplado: la ficha ya se ve.
              fetchBizRow().then((row) => {
                if (window.location.pathname !== deepLinkPathname) return;
                if (row) {
                  const parsedB = parseBizRow(row);
                  saveBizCache(parsedB.id, parsedB);
                  setSelected(parsedB);
                  trackDeepLinkView(parsedB.id);
                } else {
                  // El servidor confirma que ya no existe/aprobado:
                  // lo guardado estaba viejo y se sale como antes.
                  navigate("home");
                }
              }).catch(() => {
                // Sin red se queda la ficha guardada ya pintada.
                if (window.location.pathname === deepLinkPathname) {
                  trackDeepLinkView(cachedEntry.data.id);
                }
              });
              return;
            }
            const row = await fetchBizRow();
            if (window.location.pathname !== deepLinkPathname) return;
            if (row) {
              const parsedB = parseBizRow(row);
              saveBizCache(parsedB.id, parsedB);
              setSelected(parsedB);
              navigate("detail");
              trackDeepLinkView(parsedB.id);
            }
            else navigate("home");
          } catch { if (window.location.pathname === deepLinkPathname) navigate("home"); }
          finally { setResolvingDeepLink(false); }
        })();
      } else if (urlEv) {
        deepLinkPromise = (async () => {
          try {
            const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(urlEv);
            let r = await dbService.getEvents(isUUID ? `?id=eq.${urlEv}` : `?slug=eq.${urlEv}`);
            if (!r?.[0] && !isUUID) {
              // Slug corto sin ciudad (p. ej. `?ev=alfredo-olivas-en-tepic`):
              // reintentar con la ciudad guardada antes de buscar por título.
              const citySlug = initialParams.current.citySlug;
              if (citySlug && !urlEv.startsWith(citySlug + "-")) {
                r = await dbService.getEvents(`?slug=eq.${citySlug}-${urlEv}`);
              }
            }
            if (!r?.[0] && !isUUID) {
              const searchName = urlEv.split("-").join("%25");
              r = await dbService.getEvents(`?title=ilike.*${searchName}*&status=eq.approved`);
              // La búsqueda por título es aproximada: nunca debe abrir un evento
              // privado (el privado solo se abre con su enlace exacto).
              if (Array.isArray(r)) r = r.filter((ev) => ev.visibility !== 'private');
            }
            if (window.location.pathname !== deepLinkPathname) return;
            if (r?.[0]) {
              setSelectedEvent(r[0]);
              const eventPath = eventUrl(r[0]);
              // Reloading a detail must not execute home navigation, which clears it.
              if (window.location.pathname !== eventPath) routerNavigate(eventPath, { replace:true });
              if (r[0].city_slug && r[0].city_slug !== initialParams.current.citySlug) {
                setActiveCity(r[0].city_slug);
                loadData(r[0].city_slug);
              }
            } else {
              // El enlace apunta a un evento que ya no existe (borrado o slug
              // erróneo): NO redirigir en silencio a la lista — eso es lo que
              // veía el visitante («no encontraron nada», caso Mesitas 25 nov
              // 2026). Se abre la página de «no disponible» con los próximos
              // eventos de la ciudad; la URL se queda como está.
              setEventNotFound({ slug: urlEv, city: initialParams.current.citySlug || '' });
            }
          } catch { if (window.location.pathname === deepLinkPathname) navigate("events"); }
          finally { setResolvingDeepLink(false); }
        })();
      }
      if (deepLinkPromise) deepLinkPromise.catch(() => {});
      // Entrada rápida (13 dic 2026, «Ya entro pero tardó muchísimo»):
      // loadData() restaura la caché de forma SÍNCRONA antes de
      // devolver su promesa. Si el gate del splash ya quedó satisfecho
      // desde la caché completa (fast-path H2), la promesa que queda es
      // solo la revalidación diferida (idle hasta 1,5 s + oleada de
      // red): esperarla aquí sostenía el splash en "/" hasta
      // authChecked aunque el contenido ya estaba pintado. Con
      // fast-path no se espera —la revalidación corre por detrás y
      // refresca igual—; en frío o con caché vencida/incompleta se
      // espera la red como siempre, sin soltar el splash antes.
      const savedCitySlug = localStorage.getItem("cg_city_slug");
      const cityLoadPromise = (async () => {
        if (savedCitySlug) {
          const loadPromise = loadData();
          if (!isBootFastPathReady(useDataStore.getState(), savedCitySlug)) {
            await loadPromise;
          } else {
            loadPromise.catch(() => {});
          }
        } else {
          await useDataStore.getState().refreshCities();
        }
        // Calificaciones de Google en caché (para las tarjetas); sin
        // await, no frena el arranque. Sin dato, la tarjeta usa el
        // conteo propio de CityMap.
        useDataStore.getState().loadGoogleRatings();
      })();
      const [u] = await Promise.all([
        sb.getUser(),
        cityLoadPromise
      ]);

      // La carga inicial terminó: quitar la pantalla de arranque (index.html).
      // Desde aquí cubre la pantalla React (BrandSplash / splash de ciudad).
      document.getElementById("boot-splash")?.remove();

      // Regreso de Stripe cancelado (PLAN-E3): avisar AHORA que ya se ve
      // la app. El toast vive 3 s y el boot-splash (z-index 9999999) lo
      // tapaba: dispararlo al montar no se veía en un arranque frío.
      if (new URLSearchParams(window.location.search).get('canceled') === 'true') {
        toast$('Pago cancelado. Tu plan no cambió.');
        window.history.replaceState({}, '', window.location.pathname);
      }
      
      if (u?.id) {
         
        setUser(u);
        // Arranque logueado en paralelo (auditoría de desperdicio,
        // 11 dic 2026): perfil, favoritos, eventos guardados, negocios
        // propios e itinerarios solo dependen del id del usuario, no
        // entre sí; antes cada uno esperaba al anterior. El ajuste de
        // nombre/avatar/ciudad del perfil sí depende del perfil y va
        // dentro de su rama.
        // Entrada rápida (13 dic 2026): esa oleada ya NO se espera para
        // terminar el arranque. Nada de la primera pantalla la necesita
        // (el botón de Admin aparece cuando llega el perfil, los
        // corazones cuando llegan los favoritos), pero authChecked la
        // esperaba entera y con ella el splash de "/" y la redirección
        // a la ciudad guardada: cinco consultas más en el camino
        // crítico de entrar. Solo el enlace ?manage= la sigue
        // esperando, porque necesita saber si el negocio es suyo antes
        // de decidir la ruta.
        const loadProfileWithFixes = async () => {
          let myProf = await useAuthStore.getState().loadProfile(u.id);
          if (myProf && (!myProf.name || !myProf.avatar_url) && u.user_metadata) {
            const mName = u.user_metadata.full_name || u.user_metadata.name;
            const mAv = u.user_metadata.avatar_url || u.user_metadata.picture;
            if ((!myProf.name && mName) || (!myProf.avatar_url && mAv)) {
              const updates = {};
              if (!myProf.name && mName) updates.name = mName;
              if (!myProf.avatar_url && mAv) updates.avatar_url = mAv;
              const savedCity = localStorage.getItem("cg_city_slug");
              if (!myProf.city && savedCity) updates.city = savedCity;
              if (Object.keys(updates).length > 0) {
                await dbService.updateUserProfile(u.id, updates);
                myProf = { ...myProf, ...updates };
              }
            }
          }
          setProfile(myProf);
          return myProf;
        };
        const userDataPromise = Promise.all([
          loadProfileWithFixes(),
          loadFavs(u.id),
          loadSavedEvents(u.id),
          loadMyBiz(u.id),
          dbService.getUserItineraries(u.id),
        ]).then(([, , , myBizLoaded, myItin]) => {
          // Si cerró sesión mientras cargaba, lo de este usuario ya no
          // se publica (el perfil ya se protege solo en loadProfile).
          if (useAuthStore.getState().user?.id === u.id) {
            useDataStore.getState().setMyItineraries(myItin);
          }
          return myBizLoaded;
        });
        userDataPromise.catch(() => {});
        const myBizLoaded = initialManageParam.current
          ? await userDataPromise.catch(() => [])
          : [];

        // Asociar token de push al usuario recién autenticado
        if (Capacitor.isNativePlatform()) {
          try {
            PushNotifications.register(); // Intentar registrar para obtener uno nuevo si es necesario
            
            // Si ya teníamos uno guardado, enviarlo manualmente para garantizar la sincronización
            const localToken = localStorage.getItem('cg_push_token');
            if (localToken) {
              fetch(`https://citymap.mx/api/register-token`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sb._token || ''}` },
                body: JSON.stringify({ 
                  token: localToken, 
                   
                  user_id: u.id,
                  platform: Capacitor.getPlatform(),
                  city_slug: useUIStore.getState().activeCity // Guardamos la ciudad actual del usuario
                })
              }).catch(e => console.error("Manual token sync error:", e));
            }
          } catch (_) { console.error(_); }
        }

        if (initialManageParam.current) {
          const manageKey = initialManageParam.current;
          const mBiz = myBizLoaded.find(b => b.id === manageKey || b.slug === manageKey || (b.slug && b.slug.endsWith('-' + manageKey)));
          if (mBiz) {
             
            setOwnerView(mBiz);
            navigate("manage/" + (mBiz.slug || mBiz.id));
            initialManageParam.current = null;
             
            setAuthChecked(true);
            deepLinkHandled.current = true;
            return;
          }
          initialManageParam.current = null;
        }
      }
      // Abrir negocio directo si la URL tiene ?b=
      // Rapidez H10 (10 dic 2026): la resolución ya corrió en paralelo
      // con loadData (arriba) y la vista se montó en cuanto resolvió su
      // propio dato. Aquí solo se espera a que termine para no caer en
      // las ramas de vista/categoría de abajo.
      if (urlB) {
        await deepLinkPromise;
      } else if (urlEv) {
        await deepLinkPromise;
      } else if (initialJoinParam.current) {
        navigate("mis-planes");
      } else if (initialPlanParam.current) {
        navigate("mis-planes");
      } else if (initialExpSlugParam.current) {
         
        useUIStore.setState({ selectedExpSlug: initialExpSlugParam.current });
        // Do not call navigate("mis-planes") here, because it strips the slug from the URL.
        // AppRouter now has a route for /experiencias/:city/:slug which handles it naturally.
      } else if (initialVistaParam.current) {
        const v = initialVistaParam.current;
        if (isEventsRoute(window.location.pathname)) {
          // The router already has the section and city.
        } else if (v.startsWith("plan_") || v.startsWith("itinerary_detail_")) navigate(v);
        else if (v === "eventos" || v === "events") navigate("events");
        else if (v === "mapa" || v === "map") navigate("map");
        else if (v === "admin_notifs") navigate("admin_notifs");
        else if (v === "user_notifs") navigate("user_notifs");
        else if (v === "about") navigate("about");
        else if (v === "privacy") navigate("privacy");
        else if (v === "terms") navigate("terms");
        else if (v === "admin") navigate("admin");
        else if (v === "owner_dashboard") { /* DO NOTHING: AppRouter monta /manage/<negocio> y la vista resuelve el negocio en frío; navegar aquí caía en la ciudad/inicio. */ }
        else if (v === "cuenta") navigate("account");
        else if (v === "favoritos") navigate("favs");
        else if (v === "precios") navigate("/negocios"); // /precios redirige a /negocios (la página de planes)
        else if (v === "mis-planes" || v === "experiencias" || v === "revista") navigate("mis-planes");
        else if (v === "itinerarios") navigate("itineraries");
        else if (v === "mipanel" || v === "herramientas") {
          // NO navegar (15 dic 2026, Jonathan: «citymap.mx/mipanel no
          // me abre» tras la #774): estas vistas faltaban en esta
          // lista y caían en navigate("home"), que sacaba del panel
          // al inicio (o a la ciudad fantasma guardada) en cuanto
          // terminaba el arranque. AppRouter ya monta la ruta.
          // De paso se sana la ciudad fantasma que dejó la ruta
          // vieja /<slug>/panel (cg_city_slug='barbarella'): la #774
          // solo la borraba al abrir esa ruta vieja, no /mipanel
          // directo. Con la lista de ciudades ya cargada, si la
          // guardada no existe se borra y se vuelve a la ciudad por
          // defecto en memoria (sin persistirla como elección).
          const savedCity = localStorage.getItem("cg_city_slug");
          if (isGhostSavedCity(savedCity, useDataStore.getState().cities)) {
            localStorage.removeItem("cg_city_slug");
            const defaultCity = IS_WORLD ? "paris" : "guadalajara";
            setActiveCity(defaultCity, { persist: false });
            loadData(defaultCity);
          }
        }
        else if (v === "wallet" || v === "lealtad" || v === "scan") { /* DO NOTHING, let AppRouter handle it */ }
        else if (v === "login") { /* DO NOTHING, let AppRouter handle it */ }
        else if (v === "tours") { /* DO NOTHING, let AppRouter handle it */ }
        else if (v === "negocios") { /* DO NOTHING, let AppRouter handle it */ }
        else if (v === "planes") { /* Removed section: let AppRouter render the 404 */ }
        else if (v === "menu_direct") { /* DO NOTHING, let AppRouter handle it */ }
        else navigate("home");
      } else if (initialCatParam.current) {
         
        setActiveCat(initialCatParam.current);
        // Keep the category URL on reload; navigating home clears this selection.
      } else {
        // Si ya estamos en una ruta válida (detalle, categoría, sección o
        // inicio de ciudad como /tepic), NO navegar: AppRouter ya muestra
        // lo que corresponde a la URL. Antes, una ruta de ciudad de un solo
        // segmento caía en navigate("home") y, con la ciudad activa todavía
        // vacía en este efecto (perfil limpio), la app acababa en el muro
        // global ("/"). La URL de una ciudad borrada sigue su
        // comportamiento actual (no se redirige nada aquí).
        const currentPath = window.location.pathname;
        if (!isStayOnInitialPath(currentPath) && currentPath !== "/") {
          navigate("home");
        } else if (currentPath === "/" && !window.location.hash) {
          // Segunda entrada: abrir directo la ciudad guardada en vez del muro.
          // Sin hash (el regreso de Google OAuth lo necesita intacto).
          const savedCity = localStorage.getItem("cg_city_slug");
          const knownCities = useDataStore.getState().cities;
          if (savedCity && knownCities.some((c) => c.slug === savedCity)) {
            routerNavigate(buildCityPath(savedCity, knownCities), { replace: true });
          }
        }
        // else: stay on current path — AppRouter already shows the right view
      }
       
      setAuthChecked(true);
      deepLinkHandled.current = true;
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  // SEO meta & JSON-LD structured data update
  useAppSEO({ city });

  // ── HISTORY API & NAVIGATION ──────────────────────────────────────────────
  // Abre una sección (Eventos/Mapa/Revista) en la ciudad indicada: se usa al
  // elegir ciudad en el seleccionador desde el muro global.
  const goToSectionInCity = (v, citySlug) => {
    const path = v === 'map' || v === 'mapa' ? `/mapa/${citySlug}`
      : v === 'events' || v === 'eventos' || v === 'explorar' ? `/eventos/${citySlug}`
      : `/revista/${citySlug}`;
    routerNavigate(path, { viewTransition: true });
    setFade(true);
    window.scrollTo(0, 0);
  };
  const navigate = useCallback(v => {
    // En el muro global ("/") no hay ciudad elegida en esta visita: una
    // sección que depende de ciudad pide primero el seleccionador y al
    // elegirla abre esa sección en esa ciudad, en vez de saltar a la
    // ciudad guardada en el teléfono sin preguntar.
    if (location.pathname === '/' && CITY_SECTIONS.includes(v)) {
      pendingSectionRef.current = v;
      setShowCountryPicker(true);
      return;
    }
    const city = activeCity || "";
    const cityPrefix = buildCityPath(city, cities); // e.g. "/cancun" or "/mx/cancun"
    let path = cityPrefix;
    if (v === "map" || v === "mapa") path = city ? `/mapa/${city}` : "/mapa";
    else if (v === "events" || v === "eventos" || v === "explorar") path = city ? `/eventos/${city}` : "/eventos";
    else if (v === "mis-planes" || v === "revista" || v === "experiencias") path = city ? `/revista/${city}` : "/revista";
    else if (v === "admin") path = "/admin";
    else if (v === "precios") path = "/negocios"; // /precios redirige a /negocios (la página de planes)
    else if (v === "wallet") path = "/wallet";
    else if (v === "account" || v === "cuenta") path = "/cuenta";
    else if (v === "favs" || v === "favoritos") path = "/favoritos";
    else if (v === "about") path = "/about";
    else if (v === "privacy") path = "/privacy";
    else if (v === "terms") path = "/terms";
    else if (v === "admin_notifs") path = "/admin_notifs";
    else if (v === "user_notifs") path = "/user_notifs";
    else if (v === "itineraries") path = "/itinerarios";
    else if (v.startsWith("itinerary_detail_")) path = `/itinerario/${v.replace("itinerary_detail_", "")}`;
    else if (v.startsWith("plan_")) path = `/plan/${v.replace("plan_", "")}`;
    else if (v.startsWith("manage/")) path = `/${v}`;
    else if (v.startsWith("/")) {
      // La ruta es la página de una ciudad de otro dominio: salto completo
      // a su canónica (el SW no intercepta el cambio de origen). Sin esto,
      // navegar a /los-angeles en .mx dejaba la ciudad extranjera en .mx.
      const canonical = crossDomainCityUrl(v, IS_WORLD);
      if (canonical) {
        window.location.href = canonical;
        return;
      }
      path = v;
      // Si la ruta es la página principal de una ciudad, cambiar también
      // la ciudad activa: sin esto la URL cambia pero HomeView sigue
      // mostrando la ciudad guardada del dispositivo (por eso todas las
      // tarjetas del muro abrían la misma ciudad). Se resuelve desde la
      // ruta con listas estáticas (cityHomeSlugFromPath), no con la lista
      // del store: en citymap.world buildCityPath('madrid') es
      // '/es/madrid' y nunca igualaba a '/madrid', y con el store vacío
      // el find fallaba para todas las ciudades.
      const citySlug = cityHomeSlugFromPath(v, IS_WORLD);
      // Aunque ya sea la activa hay que cargar si sus datos nunca se
      // pidieron: en "/" sin ciudad guardada la activa es la de por
      // defecto y su carga se saltó (A9); tocar esa ciudad en el muro
      // abría su ruta sin datos y el splash nunca salía (19 dic 2026).
      // setActiveCity también la persiste: ya es elección explícita.
      const { homeCoreCity, homeCoreError } = useDataStore.getState();
      if (shouldLoadCityOnNavigate({ citySlug, activeCity, homeCoreCity, homeCoreError })) {
        setActiveCity(citySlug);
        loadData(citySlug);
      }
    }
    else if (v === "home") {
      if (location.state?.background) {
        setSelected(null);
        setSelectedEvent(null);
        setEventNotFound(null);
        routerNavigate(-1, { viewTransition: true });
        setTimeout(() => setFade(true), 50);
        return;
      }
      // Ir arriba ANTES de cambiar la categoría y con salto instantáneo:
      // con el desplazamiento suave, al resetear la categoría la lista
      // larga (Virtuoso) se desmontaba, la página se acortaba y el
      // navegador dejaba el scroll clavado abajo, en el pie (bug 24 nov
      // 2026: pulsar Inicio desde Restaurantes abría el pie). El salto
      // instantáneo ocurre con la lista aún montada, así que al
      // confirmarse el cambio el scroll ya está en 0.
      window.scrollTo(0, 0);
      setActiveCat("explorar");
      setSearch("");
      setSelected(null);
      setSelectedEvent(null);
      setEventNotFound(null);
      setMapPin(null);
      // En el muro global ("/"), Inicio se queda en el muro, no salta a la ciudad.
      // La ciudad se lee del store en vivo: este navigate también se llama
      // desde el efecto de arranque, cuyo cierre capturó la ciudad inicial
      // (vacía en perfil limpio, o la ciudad anterior al abrir otro enlace),
      // y con ella la URL acababa en "/" o en la ciudad equivocada.
      path = resolveHomePath({
        pathname: location.pathname,
        activeCity: useUIStore.getState().activeCity || city,
        cities,
      });

      if (location.pathname !== path || location.search) {
        routerNavigate(path, { replace: false, viewTransition: true });
        setFade(true);
      }
      return;
    }

    if (v === "detail") {
      return;
    }

    if (location.pathname !== path) {
      routerNavigate(path, { viewTransition: true });
      setFade(true);
      window.scrollTo(0, 0);
    }
  // Los setters y loadData son estables; la identidad solo cambia con la
  // ruta, la ciudad o el catálogo (lo que la navegación lee). routerNavigate
  // NO va en dependencias: useNavigate devuelve una función estable por
  // contrato de react-router, pero el compilador no puede verificarlo y
  // su presencia en el array impediría preservar el memo (mismo patrón
  // que handleCardTap/handleEventTap en este archivo).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location, activeCity, cities, setShowCountryPicker, setActiveCity, loadData, setFade, setActiveCat, setSearch, setSelected, setSelectedEvent, setMapPin]);

  // Restore category selection on reload and browser back/forward.
  useEffect(() => {
    const category = categoryFromUrl(location.pathname, location.search, cats, IS_WORLD);
    if (category !== null) setActiveCat(category);
    else if (isHomePath(location.pathname)) setActiveCat("explorar");
  }, [location.pathname, location.search, cats, setActiveCat]);

  const isSyncingFromUrl = useRef(false);

  // Sync search state from URL query parameter (e.g. on back/forward, direct link, reload)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const urlQuery = params.get("q") || "";
    // Only a URL change can restore input; typing must not restore the old URL.
    isSyncingFromUrl.current = true;
    setSearch(urlQuery);
  }, [location.search]);

  // Sync search state to URL query parameter
  useEffect(() => {
    if (isSyncingFromUrl.current) {
      isSyncingFromUrl.current = false;
      return;
    }

    const isNonHome = NON_HOME_PREFIXES.some(prefix => location.pathname.startsWith(prefix));
    if (isNonHome) return;

    const params = new URLSearchParams(location.search);
    const currentQ = params.get("q") || "";
    const trimmed = search.trim();

    if (trimmed === currentQ) return;

    if (trimmed) {
      params.set("q", trimmed);
    } else {
      params.delete("q");
    }

    const newQueryStr = params.toString() ? `?${params.toString()}` : "";
    const target = `${location.pathname}${newQueryStr}`;

    // If current URL already had a 'q' query param, replace history to avoid creating an entry per keystroke.
    // If it didn't have 'q' yet, push a new history entry for this search session.
    const shouldReplace = !!currentQ;
    routerNavigate(target, { replace: shouldReplace });
  }, [search, location.pathname, location.search, routerNavigate]);

  // Listen to native browser back/forward gestures and clear detail state
  // so stale `selected` can't re-push the detail route after navigation
  useEffect(() => {
    const handlePopState = () => {
      // Small delay to let React Router update location first
       
      setTimeout(() => {
        const path = window.location.pathname;
        const isDetailView = path.match(/\/[^/]+\/[^/]+/) && !path.startsWith('/mapa') && !path.startsWith('/mis-planes') && !path.startsWith('/favoritos') && !path.startsWith('/cuenta') && !path.startsWith('/eventos') && !path.startsWith('/itinerario') && !path.startsWith('/plan') && !path.startsWith('/manage') && !path.startsWith('/about') && !path.startsWith('/privacy') && !path.startsWith('/terms') && !path.startsWith('/admin_notifs') && !path.startsWith('/user_notifs');
        const isEventView = path.startsWith('/evento/');
        if (!isDetailView) {
           
          setSelected(null);
        }
        if (!isEventView) {
           
          setSelectedEvent(null);
          setEventNotFound(null);
        }
        if (!isDetailView || !isEventView) {
           
          setFade(true);
        }
      }, 10);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recuperación al reanudar tras horas en segundo plano (nov 2026,
  // pantalla blanca en ficha): la ficha depende de `selected` /
  // `selectedEvent` en memoria; si al volver la ruta es de detalle
  // pero el seleccionado ya no está, la vista queda en blanco y nada
  // la restaura (el resolver del arranque solo corre una vez).
  // Recargar una vez, con guardia, vuelve a correr el arranque: la
  // ficha se restaura desde la URL o cae en la lista. Es la ÚNICA
  // recarga al reanudar que queda: la general de los 10 min en
  // cualquier ruta (dic 2026, «sesión rancia») se quitó el 13 dic
  // 2026 (opción A de Jonathan, «que se quede la información»):
  // volver era un arranque en frío con splash y scroll perdidos.
  // Ahora, tras 10 min oculto, los datos se refrescan en silencio
  // con loadData(): con la caché vigente el fast-path mantiene el
  // contenido en pantalla y lo fresco llega por detrás, sin splash
  // ni esqueletos. Invisible: sin botón ni mensaje.
  const resumeHiddenAtRef = useRef(null);
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) { resumeHiddenAtRef.current = Date.now(); return; }
      if (resumeHiddenAtRef.current == null) return;
      const hiddenMs = Date.now() - resumeHiddenAtRef.current;
      resumeHiddenAtRef.current = null;
      // MAPA-N6: navActive se lee fresco del store (getState), no del
      // cierre del efecto — el efecto solo se re-suscribe con
      // selected/selectedEvent y la navegación puede arrancar o
      // terminar entre medias.
      const navActive = useUIStore.getState().navActive;
      if (shouldReloadOnResume({ hiddenMs, pathname: window.location.pathname, hasSelected: !!selected, hasSelectedEvent: !!selectedEvent, isWorld: IS_WORLD, navActive })) {
        if (claimResumeReload()) window.location.reload();
        return;
      }
      if (shouldRefreshOnResume({ hiddenMs, navActive })) {
        // La sesión también se renueva al reanudar (13 dic 2026):
        // sin recarga (#715) el access_token (1 h) vencía con la app
        // viva y el Admin pedía datos con el JWT vencido (401, «no
        // cargaban los datos»); al cerrar y reabrir, el refresco
        // concurrente podía cerrar la sesión. getUser() refresca
        // solo si venció, de un solo vuelo y sin lanzar.
        sb.getUser().catch(() => {});
        loadData();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [selected, selectedEvent, loadData]);

  // Calentar el chunk de Notificaciones (dic 2026, app congelada): el
  // destino alcanzable desde /cuenta se descarga cuando el navegador está
  // ocioso tras el arranque, para que su primer tap no dependa de la
  // red al reanudar. Rapidez H8 (10 dic 2026): BusinessLanding,
  // AddBizModal y FavsView ya no se calientan (bajaban ~68 KB en ocioso
  // compitiendo con el contenido) y se cargan bajo demanda. Si el
  // calentamiento falla, no pasa nada: el chunk se carga bajo demanda
  // como antes (con el timeout de lazyWithTimeout).
  useEffect(() => {
    warmProfileChunks();
  }, []);

  // Nudge scroll to fix Virtuoso blank screen bug on iOS Safari when returning from detail view
  useEffect(() => {
    const isDetailView = location.pathname.includes("/lugar/") || location.pathname.includes("/evento/");
    if (!isDetailView && !location.state?.background && activeCat !== "explorar") {
      const currentY = window.scrollY;
      if (currentY > 0) {
        window.scrollBy(0, 1);
         
        setTimeout(() => window.scrollBy(0, -1), 50);
      }
    }
   
  }, [location.pathname, location.state?.background, activeCat]);

  // R17 (UX 26 nov 2026): sin coordenadas, «Cómo llegar» abría Google
  // Maps con destino `undefined,undefined`. Con coordenadas se usa el
  // pin; sin ellas, la dirección (mismo fallback que el menú,
  // BusinessStore.jsx); si tampoco hay dirección, no se abre nada.
  const goDir = useCallback((b, e) => { if (e) e.stopPropagation(); trackEvent(b.id, "maps"); const hasCoords = b && Number.isFinite(Number(b.lat)) && Number.isFinite(Number(b.lng)); const destination = hasCoords ? `${b.lat},${b.lng}` : encodeURIComponent([b?.address, b?.name].filter(Boolean).join(', ')); if (!destination) return; window.open(`https://www.google.com/maps/dir/?api=1&destination=${destination}`, "_blank"); }, [trackEvent]);
  const callPhone = useCallback((b, e) => { if (e) e.stopPropagation(); trackEvent(b.id, "phone"); window.open(`tel:${b.phone}`); }, [trackEvent]);
  // E2, auditoría de secciones (1 dic 2026): la ficha abría
  // `wa.me/3326505110` sin código de país (enlace roto). Desde el 25 nov
  // los números se guardan a 10 dígitos, así que el 52 va siempre: se usa
  // el mismo `whatsappLink` del carrito y de las tarjetas, que antepone el
  // 52 y no lo duplica si el número ya lo trajera. Sin número no se abre
  // nada (antes abría `wa.me/` vacío).
  const goWhatsApp = useCallback((b, e) => { if (e) e.stopPropagation(); trackEvent(b.id, "whatsapp"); const url = whatsappLink(b.whatsapp || b.phone); if (url) window.open(url, "_blank"); }, [trackEvent]);
  const goWeb = useCallback((b, e) => { if (e) e.stopPropagation(); trackEvent(b.id, "website"); const url = (b.website.startsWith('http://') || b.website.startsWith('https://')) ? b.website : `https://${b.website}`; window.open(url, "_blank"); }, [trackEvent]);
  const doShare = useCallback((b, e) => {
    if (e) e.stopPropagation();
    const bizCity = b.city_slug || activeCity;
    const bizSlug = cleanCityPrefix(b.slug || createSlug(b.name), bizCity);
    const url = buildBizUrl(bizCity, bizSlug, cities);
    if (navigator.share) navigator.share({ title: b.name, url });
    else { navigator.clipboard?.writeText(url); toast$("Enlace copiado"); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCity, cities]);

  const handleCardTap = useCallback((b) => {
    setSelected(b);
    const bizCity = b.city_slug || activeCity;
    const slug = cleanCityPrefix(b.slug || createSlug(b.name), bizCity);
    const cityBase = buildCityPath(bizCity, cities);
    const targetPath = `${cityBase}/${slug}`;
    routerNavigate(targetPath, { state: { background: location }, viewTransition: true });
    trackEvent(b.id, "view");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackEvent, activeCity, cities, location]);

  const handleEventTap = useCallback((ev) => {
    setSelectedEvent(ev);
    const targetPath = eventUrl(ev);
    routerNavigate(targetPath, { state: { background: location } });
    // La visita se cuenta en el efecto de selectedEvent (abajo): así
    // cuentan también los pines del mapa, los eventos relacionados y
    // los enlaces directos, que no pasan por aquí.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackEvent, activeCity, location]);

  // Contar la visita cada vez que se abre un evento, venga de donde
  // venga (toque en tarjeta, pin del mapa, evento relacionado dentro
  // del modal, enlace directo): todos desembocan en selectedEvent. El
  // ref evita contar dos veces el mismo abierto (la ficha repone
  // selectedEvent con la foto nueva sin cambiar el id) y al cerrar se
  // olvida, así reabrir el mismo evento sí cuenta de nuevo.
  const lastCountedEventIdRef = useRef(null);
  useEffect(() => {
    const ev = selectedEvent;
    if (!ev?.id) { lastCountedEventIdRef.current = null; return; }
    if (lastCountedEventIdRef.current === ev.id) return;
    lastCountedEventIdRef.current = ev.id;
    trackEventView(ev);
  }, [selectedEvent, trackEventView]);

  // Favorito pendiente de la tarjeta de invitación (opción A): al
  // crear cuenta o iniciar sesión desde la ficha, el evento queda
  // guardado solo, en local y en event_favorites (para alertas).
  const consumePendingEventFavorite = useCallback((uid) => {
    if (!uid) return;
    let pendingId = null;
    try {
      pendingId = localStorage.getItem(INVITE_PENDING_FAVORITE_KEY);
      if (pendingId) localStorage.removeItem(INVITE_PENDING_FAVORITE_KEY);
    } catch { /* sin storage */ }
    if (!pendingId) return;
    setSavedEventIds((prev) => {
      const next = [...new Set([...(prev || []), pendingId])];
      try { localStorage.setItem('cg_saved_ev', JSON.stringify(next)); } catch { /* sin storage */ }
      return next;
    });
    sb.upsert('event_favorites', { user_id: uid, event_id: pendingId }, 'user_id,event_id').catch(() => {});
    toast$('Evento guardado. Te avisaremos si cambia.');
  }, [toast$]);

  // Sesión que aparece sin pasar por doAuth (OAuth, arranque ya
  // logueado tras registrarse): consumir el pendiente igual.
  useEffect(() => {
    if (user?.id) consumePendingEventFavorite(user.id);
  }, [user?.id, consumePendingEventFavorite]);

  const doAuth = async () => {
    const uid = await handleAuth();
    if (uid) {
      await Promise.all([loadFavs(uid), loadSavedEvents(uid)]);
      consumePendingEventFavorite(uid);
      setShowAuth(false);
      toast$("Bienvenido a CityMap");
    }
  };
  const doSignOut = async () => { 
    await handleSignOut(); 
    setFavIds([]); 
    navigate("home"); 
    toast$("Sesión cerrada"); 
  };



  const postReview = useCallback(async (bizId) => {
    if (!user) {
      setShowAuth(true);
      return;
    }
    if (reviewStar === 0) return toast$("Selecciona al menos 1 estrella");
    try {
      setReviewImgLoading(true);
      let img_url = null;
      if (reviewImgFile) {
        img_url = await cloudUpload(reviewImgFile, () => {}, "cityguide/reviews");
      }
      
      const cols = ["#7C3AED", "#DB2777", "#2563EB", "#059669", "#D97706"];
      const uName = user.user_metadata?.name || profile?.name || user.email.split("@")[0];
      const newReview = { 
        biz_id: bizId, 
        user_id: user.id, 
        user_name: uName, 
        user_init: uName.slice(0, 2).toUpperCase(), 
        user_color: cols[Math.floor(Math.random() * cols.length)], 
        stars: reviewStar, 
        text: reviewTextRef.current.trim(),
        img_url
      };
      
      await dbService.createReview(newReview);
      
      // Si la relectura falla (null) o trae el tope de 100, NO se
      // toca el rating guardado: antes se pisaba a «1 reseña».
      const all = await dbService.getBusinessReviews(bizId).catch(() => null);
      const stats = computeReviewStats(all, newReview);
      const avg = stats?.avg;
      const count = stats?.count;
      if (stats) await dbService.updateBusinessStats(bizId, { rating: avg, review_count: count });

      const updateBiz = b => (stats && b.id === bizId) ? { ...b, rating: avg, review_count: count } : b;
      // La escritura a localStorage NUNCA va dentro del updater de
      // setMapPins: React evalúa el updater de forma síncrona al
      // despachar y un QuotaExceededError ahí tumbaba toda la
      // publicación aunque la reseña ya estaba guardada en la base.
      // La caché de pines es opcional: si el almacenamiento está lleno
      // se descarta en silencio (persistMapPinsCache nunca lanza) y
      // solo guarda la primera página (20), no el array entero que
      // crece con cada desplazamiento del mapa.
      const nextPins = mapPins.map(updateBiz);
      setMapPins(nextPins);
      persistMapPinsCache(activeCity, nextPins);
      setMyBizList(prev => prev.map(updateBiz));
      setBanners(prev => prev.map(b => (b.business_id === bizId && b.businesses) ? { ...b, businesses: { ...b.businesses, rating: avg, review_count: count } } : b));
      setSelected(prev => prev?.id === bizId ? { ...prev, rating: avg, review_count: count } : prev);
      
      await loadReviews(bizId);
      reviewTextRef.current = "";
      setReviewImgFile(null);
      setShowReview(false);
      toast$("Reseña publicada");
    } catch(err) {
      toast$("No se pudo publicar la reseña, inténtalo de nuevo");
    } finally {
      setReviewImgLoading(false);
    }
  // Lee el estado del formulario y del usuario en vivo: si faltara alguno
  // (reviewStar, reviewImgFile, user, profile, mapPins,
  // activeCity) el cierre vería valores viejos al publicar.
  }, [user, profile, reviewStar, reviewImgFile, mapPins, activeCity, loadReviews, toast$, setShowAuth, setReviewImgLoading, setMapPins, setMyBizList, setBanners, setSelected, setReviewImgFile, setShowReview]);
  const postExperienceReview = useCallback(async expId => {
    if (!user) {
      toast$("Inicia sesión para opinar");
      setShowAuth(true);
      return;
    }
    if (reviewStar === 0) return toast$("Selecciona al menos 1 estrella");
    try {
      setReviewImgLoading(true);
      let img_url = null;
      if (reviewImgFile) {
        img_url = await cloudUpload(reviewImgFile, () => {}, "cityguide/reviews");
      }
      
      const cols = ["#7C3AED", "#DB2777", "#2563EB", "#059669", "#D97706"];
      const uName = user.user_metadata?.name || profile?.name || user.email.split("@")[0];
      const newReview = { 
        experience_id: expId, 
        user_id: user.id, 
        user_name: uName, 
        user_init: uName.slice(0, 2).toUpperCase(), 
        user_color: cols[Math.floor(Math.random() * cols.length)], 
        stars: reviewStar, 
        text: reviewTextRef.current.trim(),
        img_url
      };
      await dbService.createReview(newReview);
      
      const all = await dbService.getExperienceReviews(expId).catch(() => null);
      const stats = computeReviewStats(all, newReview);
      const avg = stats?.avg;
      const count = stats?.count;
      // Sin UPDATE a experiences: un trigger en base recalcula
      // rating/review_count al insertar la reseña. Aquí solo queda la
      // actualización local optimista de abajo.
      
      // Sin escritura a localStorage aquí: la caché cg_experiences_* no
      // la lee nadie y su escritura sin proteger dentro del updater
      // tumbaba la publicación con QuotaExceededError igual que en
      // postReview.
      if (stats) setExperiences(prev => prev.map(e => e.id === expId ? { ...e, rating: avg, review_count: count } : e));
      if (stats) setSelectedEvent(prev => prev?.id === expId ? { ...prev, rating: avg, review_count: count } : prev);
      await loadExperienceReviews(expId);
      reviewTextRef.current = "";
      setReviewImgFile(null);
      setShowReview(false);
      toast$("Reseña publicada");
    } catch(err) {
      toast$("No se pudo publicar la reseña, inténtalo de nuevo");
    } finally {
      setReviewImgLoading(false);
    }
  }, [user, profile, reviewStar, reviewImgFile, loadExperienceReviews, toast$, setShowAuth, setReviewImgLoading, setExperiences, setSelectedEvent, setReviewImgFile, setShowReview]);

  const toggleLikeReview = useCallback(async r => {
    if (!user) return setShowAuth(true);
    const hasLiked = r.liked_by?.includes(user.id);
    const newLikedBy = hasLiked ? (r.liked_by || []).filter(id => id !== user.id) : [...(r.liked_by || []), user.id];
    setReviews(prev => prev.map(rv => rv.id === r.id ? { ...rv, liked_by: newLikedBy, likes: newLikedBy.length } : rv));
    try {
      await dbService.toggleLikeOnReview(r.id, user.id);
    } catch {
      setReviews(prev => prev.map(rv => rv.id === r.id ? { ...rv, liked_by: r.liked_by, likes: (r.liked_by || []).length } : rv));
    }
  }, [user, setReviews, setShowAuth]);

  const doClaim = async (bizId, claimForm) => { 
    if (!user) return; 
    try {
      await dbService.submitBusinessClaim({ 
        business_id: bizId, 
        user_id: user.id, 
        phone: claimForm.phone,
        email: claimForm.email,
        role: claimForm.role,
        status: 'pending'
      });
      toast$("Solicitud enviada — la revisaremos pronto"); 
    } catch (e) {
      toast$("Error al enviar solicitud: " + e.message);
    }
  };

  const isAdmin = isAdminUser(user, profile);
  // Una sola petición de GPS en vuelo (15 dic 2026, botón «Mi
  // ubicación» instantáneo): tocar el botón, «Activar GPS» o iniciar
  // ruta mientras ya se espera un fix se suma a la misma petición en
  // vez de apilar otra de alta precisión que compita por el GPS.
  const requestLocationInFlightRef = useRef(null);
  // Acción explícita («Activar GPS», «Mi ubicación», iniciar ruta):
  // aquí sí se pide el permiso si falta — en la app nativa es el del
  // sistema, que se recuerda entre arranques (tanda C, 13 dic 2026).
  // setUserCoords guarda la posición como última conocida.
  // Devuelve una promesa que resuelve las coords o null en error
  // (nunca rechaza: quien la ignora no deja rechazos sin manejar) y
  // el botón del mapa la usa para apagar su spinner también cuando
  // el permiso se deniega; el aviso sigue saliendo aquí, una vez.
  const requestLocation = useCallback((cb) => {
    if (requestLocationInFlightRef.current) {
      if (typeof cb === 'function') requestLocationInFlightRef.current.callbacks.push(cb);
      return requestLocationInFlightRef.current.promise;
    }
    const flight = { callbacks: typeof cb === 'function' ? [cb] : [], promise: null };
    flight.promise = getCurrentPositionOnce(
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 },
      { requestPermission: true },
    ).then(pos => {
      const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setUserCoords(coords);
      flight.callbacks.forEach(fn => fn(coords));
      return coords;
    }).catch(() => {
      // Antes el error se tragaba en silencio y la ventana de GPS quedaba
      // para siempre: ahora se avisa y el usuario puede reintentar o cerrar.
      toast$(t("ubicacion_error", "No pudimos obtener tu ubicación"));
      return null;
    }).finally(() => {
      if (requestLocationInFlightRef.current === flight) requestLocationInFlightRef.current = null;
    });
    requestLocationInFlightRef.current = flight;
    return requestLocationInFlightRef.current.promise;
  }, [toast$, t, setUserCoords]);
  // Auto-detección una sola vez por sesión (13 dic 2026): este efecto
  // depende de `cities` y refreshCities publica un arreglo nuevo en
  // cada loadData/apertura del selector, así que la detección se
  // relanzaba una y otra vez, dejaba el selector en «Buscando...» y
  // podía pisar la ciudad elegida a mano. Una vez basta al abrir.
  const autoDetectDoneRef = useRef(false);
  useEffect(() => {
    if (autoDetectDoneRef.current || cities.length === 0) return;
    autoDetectDoneRef.current = true;
    const cachedCity = localStorage.getItem("cg_city_slug") || activeCity;

    // Las páginas estáticas (/about, /privacy, /terms) no piden ciudad:
    // un visitante nuevo cae directo en la página (igual que /lealtad).
    if (!cachedCity && cities.length > 0 && location.pathname !== '/' && !["about", "privacy", "terms", "mipanel", "herramientas"].includes(initialView)) {
       
      setRequireCitySelection(true);
    } else if (cachedCity && cities.length > 0) {
      // Auto-update location if permission was previously granted AND user hasn't manually locked city.
      // Consultar el permiso nunca lo pide: al abrir no sale ningún aviso.
      if (!localStorage.getItem("cg_manual_city")) {
        checkGeolocationPermission().then(state => {
          if (state === 'granted') {
            detectCity({ 
              showToast: false, 
              onDone: (slug) => {
                if (slug !== cachedCity) {
                  loadData(slug);
                }
              }
            });
          }
        }).catch(() => {});
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cities]);

  // «Lo más cerca de ti» sale de la ciudad COMPLETA (pines ligeros), no
  // del subconjunto paginado: antes el conteo cambiaba al mover el mapa
  // (80 → 64) porque los pines por viewport iban sumando filas a mapPins.
  // Mientras la precarga no llega, se usa mapPins como antes. Las filas
  // pesadas ya cargadas (primera página + «Ver más») se superponen por id
  // para que la tarjeta conserve foto, horario y calificación.
  const cityPool = useMemo(() => {
    if (!cityPins.length) return mapPins;
    if (!mapPins.length) return cityPins;
    const heavy = new Map(mapPins.map(b => [b.id, b]));
    return cityPins.map(pin => heavy.get(pin.id) || pin);
  }, [cityPins, mapPins]);

  const allNearby = useMemo(() => {
    return userCoords ? cityPool.filter(b => isNear(b, userCoords, activeCity) && b.status === "approved" && b.lat && b.lng).map(b => ({ ...b, _km: getKm(userCoords.lat, userCoords.lng, parseFloat(b.lat), parseFloat(b.lng)) })).sort((a, b) => a._km - b._km) : [];
  }, [userCoords, cityPool, getKm, activeCity]);

  const isExcluded = (b) => {
    if (!b.category) return false;
    const c = b.category.toLowerCase();
    return c.includes("lugares") || c.includes("plaza") || c.includes("unidad") || c.includes("parque");
  };

  const filteredBanners = useMemo(() => {
    return banners.filter(b => {
      if (b.city_slug === "all") return true;
      const linkedBiz = b.business_id ? mapPins.find(biz => biz.id === b.business_id) : null;
      return isNear(linkedBiz || b, userCoords, activeCity);
    });
  }, [banners, activeCity, userCoords, mapPins]);

  const filteredEvents = useMemo(() => {
    return events.filter(e => {
      if (e.city_slug === "all") return true;
      const linkedBiz = e.business_id ? mapPins.find(biz => biz.id === e.business_id) : null;
      return isNear(linkedBiz || e, userCoords, activeCity);
    });
  }, [events, activeCity, userCoords, mapPins]);

  const filteredBiz = useMemo(() => {
    let filtered = mapPins.filter(b => b.status === "approved");
    
    // Si hay GPS, filtra por radio de distancia. Si no, por ciudad activa.
    filtered = filtered.filter(b => isNear(b, userCoords, activeCity));

    if (activeCat && activeCat !== "todas" && activeCat !== "explorar") {
      const catObj = cats.find(c => c.id === activeCat);
      const catLabel = catObj ? catObj.label : activeCat;
      
      filtered = filtered.filter(b => 
        b.category === activeCat || 
        b.category === catLabel || 
        (b.category && b.category.toLowerCase() === activeCat.toLowerCase()) || 
        (b.category && catLabel && b.category.toLowerCase() === catLabel.toLowerCase())
      );
    }
    
    if (search) {
      filtered = filtered.filter(b => {
        const shortText = [
          b.name,
          b.category,
          b.type,
          b.tagline,
          ...(b.tags || [])
        ].join(" ");
        // La descripción solo se busca literal: con coincidencia difusa,
        // un texto largo siempre contiene alguna palabra común a distancia
        // 2 de la consulta ("todos" ~ "tacos") y devolvía negocios ajenos.
        return searchMatches(search, shortText, b.description);
      });
    }
    
    const d = new Date();
    const seed = d.getFullYear() + d.getMonth() * 31 + d.getDate();
    
    return filtered.sort((a, b) => {
      const getPlanWeight = (plan) => {
        if (plan === "fideliza") return 4;
        if (plan === "premium" || plan === "elite") return 3;
        if (plan === "destacado" || plan === "pro") return 2;
        return 1;
      };
      
      const weightA = getPlanWeight(a.plan);
      const weightB = getPlanWeight(b.plan);
      
      if (weightA !== weightB) {
        return weightB - weightA;
      }
      
      const pseudoRandA = Math.sin(seed + (a.name || "").charCodeAt(0)) * 10000;
      const pseudoRandB = Math.sin(seed + (b.name || "").charCodeAt(0)) * 10000;
      const aVal = pseudoRandA - Math.floor(pseudoRandA);
      const bVal = pseudoRandB - Math.floor(pseudoRandB);
      
      return aVal - bVal;
    });
  }, [mapPins, activeCity, activeCat, search, cats, userCoords]);

  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [serverHasMore, setServerHasMore] = useState(true);
  const initialBizCount = useDataStore(s => s.initialBizCount);
  const homeCoreCity=useDataStore(s=>s.homeCoreCity);
  const homeCoreError=useDataStore(s=>s.homeCoreError);
  const homeCacheAvailable=useDataStore(s=>s.homeCacheAvailable);
  const homeSecondaryCity=useDataStore(s=>s.homeSecondaryCity);
  const mapPinsCity = useDataStore(s => s.mapPinsCity);
  const paginationKey = JSON.stringify([activeCity, activeCat, search]);
  const isFilteredBusinessQuery = Boolean(search || (activeCat && activeCat !== "todas" && activeCat !== "explorar"));
  const [businessQuery, setBusinessQuery] = useState({ key: null, ids: [], status: "loading", total: null });
  const businessListStatus = isFilteredBusinessQuery && (initialBizCount === null || mapPinsCity !== activeCity) ? "loading" : getBusinessQueryState(businessQuery, paginationKey, isFilteredBusinessQuery);
  const businessListReady = businessListStatus === "ready";
  const businessListError = businessListStatus === "error";
  const activeBusinessQueryRef = useRef(paginationKey);
  const paginationRequestRef = useRef(null);
  const nextOffsetRef = useRef(20);

  const loadPaginatedBiz = useCallback(async () => {
    if (paginationRequestRef.current || initialBizCount === null || mapPinsCity !== activeCity) return;
    if (!serverHasMore) {
      setPage(p => p + 1);
      return;
    }
    const request = {};
    paginationRequestRef.current = request;
    setLoadingMore(true);
    const offset = nextOffsetRef.current;
    let rows = [];
    const count = await fetchMoreBiz({ targetCity: activeCity, query: search, category: activeCat, offset, limit: 20, onBatch: batch => { rows = batch; } });
    if (activeBusinessQueryRef.current !== paginationKey || paginationRequestRef.current !== request) return;
    paginationRequestRef.current = null;
    setLoadingMore(false);
    // A failed request must keep its offset so the user can retry it.
    if (count === null) {
      if (offset === 0) setBusinessQuery({ key: paginationKey, ids: [], status: "error" });
      return;
    }
    // El total del conteo (INICIO-E1) se conserva al paginar: si se
    // reconstruyera el objeto sin `total`, el contador volvería a la
    // página cargada en cuanto se pulsara «Ver más».
    if (isFilteredBusinessQuery) setBusinessQuery(previous => ({ ...previous, key: paginationKey, status: "ready", ids: appendBusinessIds(offset === 0 || previous.key !== paginationKey ? [] : previous.ids, orderBusinessIds(rows)) }));
    nextOffsetRef.current = offset + count;
    setServerHasMore(count === 20);
    setPage(p => offset === 0 ? 1 : p + 1);
  }, [serverHasMore, initialBizCount, mapPinsCity, activeCity, search, activeCat, fetchMoreBiz, paginationKey, isFilteredBusinessQuery, setBusinessQuery]);

  useEffect(() => {
    activeBusinessQueryRef.current = paginationKey;
    paginationRequestRef.current = null;
    setPage(1);
    setLoadingMore(false);
    const filtered = Boolean(search || (activeCat && activeCat !== "todas" && activeCat !== "explorar"));
    const isCategoryFilter = !search && activeCat && activeCat !== "todas" && activeCat !== "explorar";
    const fetchLimit = isCategoryFilter ? 100 : 20;

    nextOffsetRef.current = filtered ? 0 : 20;
    setServerHasMore(filtered || initialBizCount === null || initialBizCount === 20);
    if (!filtered || initialBizCount === null || mapPinsCity !== activeCity || !dbReady) return;

    setBusinessQuery({ key: paginationKey, ids: [], status: "loading", total: null });
    const request = {};
    let rows = [];
    paginationRequestRef.current = request;
    setLoadingMore(true);
    // Total real para el contador del inicio (INICIO-E1, 4 dic 2026): el
    // conteo corre en paralelo con la primera página y con los mismos
    // filtros que fetchMoreBiz. Si falla, total queda en null y el
    // contador cae al conteo de lo cargado (como antes).
    countFilteredBiz({ targetCity: activeCity, query: search, category: activeCat }).then(total => {
      if (activeBusinessQueryRef.current !== paginationKey) return;
      if (typeof total === "number") setBusinessQuery(prev => (prev.key === paginationKey ? { ...prev, total } : prev));
    });
    fetchMoreBiz({ targetCity: activeCity, query: search, category: activeCat, offset: 0, limit: fetchLimit, onBatch: batch => { rows = batch; } }).then(count => {
      if (activeBusinessQueryRef.current !== paginationKey || paginationRequestRef.current !== request) return;
      paginationRequestRef.current = null;
      setLoadingMore(false);
      if (count === null) { setBusinessQuery({ key: paginationKey, ids: [], status: "error", total: null }); return; }
      setBusinessQuery(prev => ({ ...prev, key: paginationKey, ids: orderBusinessIds(rows), status: "ready" }));
      nextOffsetRef.current = count;
      setServerHasMore(count === fetchLimit);
      // La lista empieza paginada en 20 y se revela solo con "Ver más" (sin
      // autollenado al bajar, para que el botón no se desplace antes de poder
      // pulsarlo): antes se mostraba todo lo cargado de golpe y Virtuoso solo
      // renderiza lo visible, así que la categoría parecía tener solo los
      // 4 negocios que cabían en pantalla.
      setPage(1);
    });
  }, [paginationKey, activeCat, search, activeCity, fetchMoreBiz, countFilteredBiz, initialBizCount, mapPinsCity, dbReady]);

  const displayList = useMemo(() => {
    if (isFilteredBusinessQuery) {
      if (!businessListReady) return [];
      const byId = new Map(filteredBiz.map(b => [b.id, b]));
      return businessQuery.ids.map(id => byId.get(id)).filter(Boolean).slice(0, page * 20);
    }
    return filteredBiz.slice(0, page * 20);
  }, [filteredBiz, page, isFilteredBusinessQuery, businessListReady, businessQuery]);

  const hasMore = serverHasMore || page * 20 < (isFilteredBusinessQuery ? businessQuery.ids.length : filteredBiz.length);

  // Total real de coincidencias para el contador del inicio (INICIO-E1):
  // con búsqueda o categoría, el total del conteo del servidor; sin
  // filtro, la lista completa del cliente. null mientras el conteo no
  // llega: el llamador cae a lo cargado.
  const businessTotalCount = isFilteredBusinessQuery ? (businessQuery.total ?? null) : filteredBiz.length;
  
  // topFavsMemo is computed here without depending on time

  // Objeto literal nuevo en cada render: sin memo invalidaría el
  // appContextValue memoizado. Solo depende de fade.
  const viewStyle = useMemo(() => ({ opacity: fade ? 1 : 0, transform: fade ? "translateY(0)" : "translateY(12px)", transition: "opacity .3s ease, transform .3s cubic-bezier(.22,1,.36,1)" }), [fade]);

  const css = `
    .card{background:${T.card};border-radius:16px;overflow:hidden;box-shadow:${T.shadow};transition:box-shadow .2s,transform .2s,background .3s;cursor:pointer;}
    .card:hover{box-shadow:${T.shadowLg};transform:translateY(-2px);}
    .inp{width:100%;padding:14px 16px;background:${T.white};border:1.5px solid ${T.border};border-radius:12px;font-size:15px;color:${T.text};transition:border-color .2s,background .3s;}
    .inp:focus{border-color:${T.green};}.inp::placeholder{color:${T.sub};}
    .btn-g{background:${T.green};color:${dark ? '#18181B' : '#F4F4F5'};border:none;padding:15px;border-radius:12px;font-size:15px;font-weight:700;cursor:pointer;width:100%;transition:background .18s;}
    .btn-g:hover{background:${T.greenD};}
    .btn-s{background:${T.white};color:${T.green};border:1.5px solid ${T.green};padding:14px;border-radius:12px;font-size:15px;font-weight:700;cursor:pointer;width:100%;}
    .act{display:flex;flex-direction:column;align-items:center;gap:5px;padding:11px 6px;background:${T.white};border:1.5px solid ${T.border};border-radius:12px;cursor:pointer;transition:all .18s;flex:1;}
    .act:hover{border-color:${T.green};background:${T.greenL};}
    .tb{position:fixed;bottom:72px;left:0;right:0;margin:0 auto;width:max-content;background:rgba(0,0,0,0.75);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);color:#fff;padding:8px 16px;border-radius:20px;font-size:13px;font-family:${FONT_BIZ};font-weight:600;z-index:99999;white-space:nowrap;animation:fadeUp .3s ease;box-shadow:0 4px 12px rgba(0,0,0,0.2);}
    .ov{position:fixed;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(8px);z-index:999999;display:flex;align-items:flex-start;justify-content:center;padding:40px max(16px, env(safe-area-inset-right)) 20px max(16px, env(safe-area-inset-left));}
    .sh{background:${T.white};border-radius:24px;padding:24px 20px 32px;width:100%;max-width:480px;min-width:0;max-height:85vh;overflow-y:auto;overflow-x:hidden;animation:fadeUp .35s cubic-bezier(.34,1.1,.64,1) both;box-shadow:0 20px 40px rgba(0,0,0,0.2);}
    .ir{display:flex;align-items:flex-start;gap:12px;padding:14px 16px;border-bottom:1px solid ${T.border};cursor:pointer;transition:background .15s;}
    .ir:hover{background:${T.bg};}
    .ii{width:36px;height:36px;border-radius:10px;background:${T.greenL};display:flex;align-items:center;justify-content:center;flex-shrink:0;}
    .chip{display:inline-flex;align-items:center;gap:6px;padding:8px 16px;border-radius:40px;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap;border:none;transition:all .18s;background:transparent;color:${T.text};}
    .chip.on{background:${T.text};color:${T.bg};box-shadow:0 4px 12px rgba(0,0,0,0.18);}
    .chip:hover:not(.on){background:${T.bg};}
    .nb{display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 20px;cursor:pointer;font-size:10px;font-weight:700;letter-spacing:.4px;color:${T.sub};transition:color .18s;text-transform:uppercase;background:none;border:none;}
    .nb.on{color:${T.green};}
    .dot-c{width:6px;height:6px;border-radius:50%;background:${T.red};display:inline-block;}
    .dk{position:fixed;bottom:100px;right:16px;z-index:60;width:44px;height:44px;border-radius:50%;background:rgba(0,0,0,0.65);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,0.15);box-shadow:0 8px 32px rgba(0,0,0,0.25);display:flex;align-items:center;justify-content:center;cursor:pointer;transition:all .2s;}
    .dk:hover{transform:scale(1.1);}
    /* Brillo que recorre las tarjetas de EVENTOS, solo en modo claro
       (3 dic 2026, variante C de propuestas-modo-claro, sin partículas;
       desde el 3 dic 23:20, por pedido de Jonathan, SOLO en eventos y
       más sutil: ya no va en BusinessCard ni en ningún otro sitio).
       Barrido cada 7.5 s, pico de opacidad 0.30 (antes 5.5 s y 0.55):
       la banda cruza en la primera mitad del ciclo y descansa
       invisible el resto. Respeta prefers-reduced-motion como la aurora. */
    @keyframes cardShineSweep { 0% { transform: translateX(-140%) skewX(-14deg); opacity: 0; } 10% { opacity: 1; } 45% { transform: translateX(280%) skewX(-14deg); opacity: 1; } 55%, 100% { transform: translateX(280%) skewX(-14deg); opacity: 0; } }
    .card-shine { position: relative; overflow: hidden; }
    .card-shine::after { content: ""; position: absolute; top: -12%; bottom: -12%; left: 0; width: 32%; background: linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.30) 50%, rgba(255,255,255,0) 100%); transform: translateX(-140%) skewX(-14deg); animation: cardShineSweep 7.5s ease-in-out infinite; pointer-events: none; z-index: 3; }
    /* INICIO-R9 (4 dic 2026): el brillo se pausa cuando su carrusel no
       está visible (EventPeekCarousel pone .card-shine-paused con
       IntersectionObserver). El look no cambia: al volver a verse, el
       barrido sigue igual; solo no gasta composición fuera de vista. */
    .card-shine-paused .card-shine::after, .card-shine.card-shine-paused::after { animation-play-state: paused; }
    /* Vista keep-alive tapada o en fondo (13 dic 2026): Inicio,
       Eventos y Revista ponen .home-covered y toda animación CSS de
       adentro se congela; los autoplay JS pausan por useInViewport +
       animationPause. */
    .home-covered *, .home-covered *::before, .home-covered *::after { animation-play-state: paused !important; }
    @media (prefers-reduced-motion: reduce) { .card-shine::after { animation: none; display: none; } }
  `;

  // ── MEMOIZED COMPUTATIONS ──────────────────────────────────────────────────



  
  // Guardar/quitar evento de guardados: sin sesión pide iniciar sesión (como toggleFav).
  // Además de localStorage, sincroniza con el servidor (tabla event_favorites,
  // PR #213): el recordatorio del día del evento solo puede avisar si el
  // servidor sabe qué se guardó. Falla en silencio: el guardado local sigue
  // funcionando aunque la tabla aún no exista.
  const toggleSaveEvent = useCallback((id, e) => {
    if (e) e.stopPropagation();
    if (!user) { setShowAuth(true); return; }
    const isSaved = (savedEventIds || []).includes(id);
    const nw = isSaved ? savedEventIds.filter((x) => x !== id) : [...(savedEventIds || []), id];
    setSavedEventIds(nw);
    try { localStorage.setItem('cg_saved_ev', JSON.stringify(nw)); } catch { /* localStorage no disponible, se ignora */ }
    if (isSaved) {
      sb.delWhere2('event_favorites', 'user_id', user.id, 'event_id', id).catch(() => {});
    } else {
      sb.upsert('event_favorites', { user_id: user.id, event_id: id }, 'user_id,event_id').catch(() => {});
      // R8 (UX 26 nov 2026): al guardar un evento, abrir el prompt de
      // recordatorio («Añádelo a tu calendario…»). EventReminderPrompt
      // estaba montado en App pero nadie llamaba a setEventReminder, así
      // que ningún usuario lo había visto jamás.
      const savedEvent = useDataStore.getState().events?.find(e => e.id === id);
      if (savedEvent) useUIStore.getState().setEventReminder(savedEvent);
    }
    if (toast$) toast$(isSaved ? 'Evento eliminado de guardados' : 'Evento guardado');
  // savedEventIds y user se leen en vivo: sin ellos el cierre guardaría
  // con la lista vieja y el botón de guardar mentiría.
  }, [user, savedEventIds, toast$, setShowAuth, setSavedEventIds]);

  const homeHighlights = useDataStore(s => s.homeHighlights);
  const rankedBusinesses = useMemo(() => Array.from(new Map([...mapPins, ...homeHighlights].map(b => [b.id, b])).values()), [mapPins, homeHighlights]);

  const topFavsMemo = useMemo(() => {
    return [...rankedBusinesses].filter(b => isNear(b, userCoords, activeCity) && b.status === "approved" && globalFavCounts[b.id] > 0).sort((a, b) => (globalFavCounts[b.id] || 0) - (globalFavCounts[a.id] || 0)).slice(0, 10);
  }, [rankedBusinesses, activeCity, globalFavCounts, userCoords]);

  const googleRatings = useDataStore((s) => s.googleRatings);

  const topRatedMemo = useMemo(() => {
    return rankTopRated(
      rankedBusinesses.filter((b) => isNear(b, userCoords, activeCity) && b.status === "approved"),
      googleRatings
    );
  }, [rankedBusinesses, activeCity, userCoords, googleRatings]);

  const newBizMemo = useMemo(() => {
    return [...mapPins].filter(b => isNear(b, userCoords, activeCity) && b.status === "approved").sort((a, b) => new Date(b.created_at || 0).getTime() < new Date(a.created_at || 0).getTime() ? -1 : 1).slice(0, 8);
  }, [mapPins, activeCity, userCoords]);

  // Note: cats is already filtered by city in useDataStore.loadData

  // ── SPLASH ────────────────────────────────────────────────────────────────
  // Bypass onboarding if user arrived via a shared plan/join link
  const hasDeepLink = !!(initialPlanParam.current || initialJoinParam.current);
  // (Removed static splash screen that blocked city selection)
  // Arranque en "/" con ciudad guardada: sostener el splash hasta que la
  // ciudad esté lista y la ruta inicial ya esté decidida (ver
  // src/lib/savedCityBoot.js). Sin ciudad guardada el flujo no cambia.
  const bootingToSavedCity = shouldHoldSplashForSavedCity({
    pathname: location.pathname,
    citySlugIsDefault: initialParams.current.citySlugIsDefault,
    authChecked,
  });

  // El contexto es el objeto que consumen HomeView, MapView, DetailView y
  // el resto de vistas: como objeto literal nuevo en cada render, cada
  // setState de App (búsqueda, toasts, auth, favoritos) re-renderizaba
  // todo el árbol aunque nada de lo que usan hubiera cambiado. Se memoiza
  // con TODOS sus valores reactivos como dependencias (los setters de
  // useState/zustand son estables y nunca lo invalidan). Lo que NO va en
  // dependencias son solo constantes de módulo (CAT_EMOJI,
  // FONT_BIZ, EVENT_CATS, getEventStatus, createSlug, cleanCityPrefix,
  // parseMenuUrls, AutoSliderEv, LoaderFallback, GMap, sb, noopSetView),
  // cuya identidad no cambia nunca. Antes de este cambio, varias entradas
  // eran funciones/objetos recreados en cada render y habrían invalidado
  // el memo en vano: navigate, toggleSaveEvent, postReview,
  // postExperienceReview, toggleLikeReview y requestLocation ahora son
  // useCallback; T y viewStyle son useMemo; createCollection,
  // updateCollection y deleteCollection son useCallback en useFavorites, y
  // requestWebNotifications es useCallback en useWebPush.
  const appContextValue = useMemo(() => ({
    businessListReady, businessListError, requestWebNotifications, viewStyle, cityImg, locating, detectCity, handleCitySelect, setShowCountryPicker, city, isAdmin, setShowAdmin, search, setSearch, user, setShowAuth, toast$, setShowAddBiz, dbReady, dark, cats, activeCat, setActiveCat, T, mapPins, activeCity, banners: filteredBanners, displayList, businessTotalCount, userCoords, userCoordsFresh, locationGranted, getKm, favIds, toggleFav, setSelected, navigate, trackEvent, goWhatsApp, goDir, doShare, handleCardTap, handleEventTap, loadPaginatedBiz, hasMore, loadingMore, nearbyRadius, setNearbyRadius, nearbyFilter, setNearbyFilter, isOpen, topFavsMemo, showMoreTopFavs, setShowMoreTopFavs, globalFavCounts, topRatedMemo, showMoreTopRated, setShowMoreTopRated, newBizMemo, coupons, biz: filteredBiz, CAT_EMOJI, FONT_BIZ, detectedTown, detectedState,
    // From MapView
    mapPin, setMapPin, requestLocation, allNearby,
    // From FavsView
    collections, activeCollection, setActiveCollection, newColModal, setNewColModal, newColForm, setNewColForm, createCollection, updateCollection, deleteCollection, setMovingBiz, movingBiz, setCollections,
    // From EventsView
    events: filteredEvents, EVENT_CATS, getEventStatus, savedEventIds, toggleSaveEvent, selectedEvent, setSelectedEvent, AutoSliderEv, setShowCreateEvent, createSlug, setSavedEventIds, cleanCityPrefix, savedExpIds, setSavedExpIds,
    // From DetailView
    selected, setView: noopSetView, setFade, showGallery, setShowGallery, reviews, promos, wallet, setWallet, parseMenuUrls, setShowMenuGallery, goWeb, showReview, setShowReview, reviewStar, setReviewStar, reviewTextRef, reviewImgFile, setReviewImgFile, reviewImgLoading, postReview, postExperienceReview, loadExperienceReviews, sb, setReviews, setBiz: setMapPins, toggleLikeReview, setClaimBiz, callPhone,
    // Globals
    LoaderFallback, GMap
  }), [businessListReady, businessListError, requestWebNotifications, viewStyle, cityImg, locating, detectCity, handleCitySelect, setShowCountryPicker, city, isAdmin, setShowAdmin, search, setSearch, user, setShowAuth, toast$, setShowAddBiz, dbReady, dark, cats, activeCat, setActiveCat, T, mapPins, activeCity, filteredBanners, displayList, businessTotalCount, userCoords, userCoordsFresh, locationGranted, getKm, favIds, toggleFav, setSelected, navigate, trackEvent, goWhatsApp, goDir, doShare, handleCardTap, handleEventTap, loadPaginatedBiz, hasMore, loadingMore, nearbyRadius, setNearbyRadius, nearbyFilter, setNearbyFilter, isOpen, topFavsMemo, showMoreTopFavs, setShowMoreTopFavs, globalFavCounts, topRatedMemo, showMoreTopRated, setShowMoreTopRated, newBizMemo, coupons, filteredBiz, detectedTown, detectedState, mapPin, setMapPin, requestLocation, allNearby, collections, activeCollection, setActiveCollection, newColModal, setNewColModal, newColForm, setNewColForm, createCollection, updateCollection, deleteCollection, setMovingBiz, movingBiz, setCollections, filteredEvents, savedEventIds, toggleSaveEvent, selectedEvent, setSelectedEvent, setShowCreateEvent, setSavedEventIds, savedExpIds, setSavedExpIds, selected, setFade, showGallery, setShowGallery, reviews, promos, wallet, setWallet, setShowMenuGallery, goWeb, showReview, setShowReview, reviewStar, setReviewStar, reviewTextRef, reviewImgFile, setReviewImgFile, reviewImgLoading, postReview, postExperienceReview, loadExperienceReviews, setReviews, setMapPins, toggleLikeReview, setClaimBiz, callPhone]);

  // H1 (rapidez gama baja, 10 dic 2026): quitar el #boot-splash en cuanto
  // el fast-path haya montado contenido real — misma condición que el
  // splash de llegada — sin esperar a loadData(). En frío nada cambia: la
  // condición solo se cumple al final de la oleada. NO es soltar el splash
  // temprano: sigue esperando a que haya contenido real montado
  // (homeCoreCity + pines + dbReady). El remove del efecto de arranque y
  // el respaldo de 15 s de index.html quedan como red de seguridad.
  useEffect(() => {
    if (dbReady && mapPinsCity === activeCity && initialBizCount !== null && homeCoreCity === activeCity && !bootingToSavedCity) {
      document.getElementById("boot-splash")?.remove();
    }
  }, [dbReady, mapPinsCity, initialBizCount, homeCoreCity, activeCity, bootingToSavedCity]);
  // M18: precarga de Google Maps en segundo plano, solo cuando la ciudad
  // está cargada, nunca durante la selección de ciudad.
  // S6 (2 dic 2026, imprescindible): pausada mientras una ficha está
  // abierta (detalle de negocio o de evento). Sin esto, en enlace frío
  // la precarga disparaba el script a los 10 s y la deferencia de la
  // ficha no ahorraba nada. isBusinessDetailPath es el equivalente en
  // lib de isDetailPath del router; /evento/ cubre la ficha de evento.
  // Al cerrar la ficha la condición vuelve a cumplirse y la precarga se
  // reactiva sola (el hook cancela la espera pendiente al desactivarse).
  const isDetailOpen = isBusinessDetailPath(location.pathname, IS_WORLD) || location.pathname.startsWith('/evento/');
  // Aurora que pausa tapada (11 dic 2026, hallazgo 1 de la auditoría de
  // desperdicio): si una vista opaca la cubre por completo (mapa
  // completo, menú, ficha, detalle de evento) las manchas se quedan
  // quietas; visible, anima exactamente igual que siempre. La pausa
  // en segundo plano la pone el propio CosmicBackground.
  const auroraCovered = isAuroraCovered({ pathname: location.pathname, isWorld: IS_WORLD, mapFullScreen, hasSelectedEvent: Boolean(selectedEvent) });
  // Animaciones tapadas pausan (13 dic 2026, auditoría de animaciones):
  // la misma decisión que pausa la aurora se publica global para que
  // useInViewport y Lottie dejen de animar detrás de la ficha/menú/
  // mapa completo. Visible, todo anima igual que siempre.
  useEffect(() => { setAnimationsCovered(auroraCovered); }, [auroraCovered]);
  useGoogleMapsPreload(!isDetailOpen && !requireCitySelection && homeCoreCity===activeCity && homeSecondaryCity===activeCity, activeCity);
  const cityPicker = (
<Suspense fallback={null}>
          <CountryPickerDropdown 
            show={showCountryPicker || (requireCitySelection && hasOnboarded)}
            cities={cities} 
            activeCity={activeCity} 
            onSelectCity={(city) => { handleCitySelect(city); setRequireCitySelection(false); setShowCountryPicker(false); const pending = pendingSectionRef.current; pendingSectionRef.current = null; if (pending && city?.slug) goToSectionInCity(pending, city.slug); }} 
            onDetectCity={() => { detectCity({ showToast: true, onDone: (slug) => { const found = cities.find(c => c.slug === slug); if (found) handleCitySelect(found); setRequireCitySelection(false); const pending = pendingSectionRef.current; pendingSectionRef.current = null; if (pending && slug) goToSectionInCity(pending, slug); } }); setShowCountryPicker(false); }}
            locating={locating}
            onClose={() => { if(!requireCitySelection) { pendingSectionRef.current = null; setShowCountryPicker(false); } }} 
            dark={dark}
            isWelcome={requireCitySelection} 
          />
        </Suspense>
  );

  if (resolvingDeepLink) {
    return <LoaderFallback />;
  }

  // Mantenimiento (29 nov 2026, Supabase restringido): reemplaza TODO el
  // contenido de la app. Se quita poniendo MAINTENANCE_MODE en false
  // (src/lib/constants.js). Va antes del onboarding y del inicio para que
  // nadie vea el sitio roto.
  // Acceso de administrador: si este dispositivo tiene la marca local de
  // bypass (5 toques en el logo de la pantalla de mantenimiento, o
  // ?sin-mantenimiento=1), se muestra el sitio normal aunque el
  // mantenimiento esté activo.
  const maintenanceBypass = resolveMaintenanceBypass();
  if (MAINTENANCE_MODE && !maintenanceBypass) {
    return (
      <AppContext.Provider value={appContextValue}>
        <MaintenanceScreen dark={dark} />
      </AppContext.Provider>
    );
  }

  // Prevent background HomeView rendering before onboarding completes
  if (requireCitySelection && !hasOnboarded) {
    return (
      <AppContext.Provider value={appContextValue}>
        <div style={{ fontFamily: "'DM Sans',system-ui,sans-serif", background: "transparent", minHeight: "100vh", width: "100%", position: "relative", transition: "background .3s" }}>
          {dark && <CosmicBackground />}
          <Suspense fallback={<LoaderFallback />}>
            <OnboardingModal 
              T={T} 
              onComplete={() => {
                localStorage.setItem('citymap_onboarded', 'true');
                setHasOnboarded(true);
              }} 
            />
          </Suspense>
        </div>
      </AppContext.Provider>
    );
  }

  if(requireCitySelection && hasOnboarded){
    return <AppContext.Provider value={appContextValue}>{cityPicker}</AppContext.Provider>;
  }

  return (
    <AppContext.Provider value={appContextValue}>
      <OfflineScreen />
      {/* Acceso de administrador (bypass de mantenimiento activo en este
          dispositivo): píldora discreta para volver a ver el mantenimiento.
          Solo la ve quien tiene la marca local; los visitantes no la ven
          porque para ellos sale la pantalla de mantenimiento. */}
      {/* Píldora «Volver a mantenimiento» oculta en navegación (30 nov
          2026, Jonathan): a bottom: 84 tapaba el botón Finalizar de la
          barra inferior. Vuelve al salir de navegación. */}
      {MAINTENANCE_MODE && maintenanceBypass && !navActive && (
        <button
          type="button"
          onClick={() => { setMaintenanceBypass(false); window.location.reload(); }}
          style={{ position: 'fixed', right: 12, bottom: 84, zIndex: 9999, padding: '6px 10px', borderRadius: 999, border: 'none', background: 'rgba(0,0,0,0.6)', color: '#fff', fontSize: 11, cursor: 'pointer', opacity: 0.75 }}
        >
          Volver a mantenimiento
        </button>
      )}
      <CityArrivalSplash enabled={!requireCitySelection && (((isHomePath(location.pathname) || isSectionCityPath(location.pathname)) && location.pathname !== '/') || bootingToSavedCity)} waitingForCity={requireCitySelection} citySlug={activeCity} cityName={cities.find(c=>c.slug===activeCity)?.name || ''} ready={dbReady && mapPinsCity===activeCity && initialBizCount!==null && homeCoreCity===activeCity && !bootingToSavedCity} error={(dbError || businessListError || homeCoreError) && !homeCacheAvailable} />

      {/* Contenedores transparentes: en oscuro dejan ver la aurora
          (CosmicBackground, zIndex 0, intacta). En claro ya NO hay
          aurora (15 dic 2026, Jonathan: «quita la aurora del modo
          claro»): se ve el fondo neutro B #F4F4F5 del body, limpio.
          La variante clara de CosmicBackground ya no se monta. */}
      <div style={{ fontFamily: "'DM Sans',system-ui,sans-serif", background: "transparent", minHeight: "100vh", width: "100%", position: "relative", transition: "background .3s" }}>
        {dark && <CosmicBackground paused={auroraCovered} />}
        {/* Main app container */}
        <div style={{ width: "100%", margin: "0 auto", minHeight: "100vh", position: "relative", background: "transparent" }}>
        <style>{css}</style>

        {toast && <div className="tb">{toast}</div>}

        {/* ── GLOBAL GLASS NAVBAR (Fixed: inicio, Revista, Mapa y Eventos) ── */}
        {(!location.pathname.startsWith("/planes") && 
          !location.pathname.startsWith("/cuenta") &&
          !location.pathname.startsWith("/mipanel") &&
          !location.pathname.startsWith("/admin") && 
          !location.pathname.startsWith("/favoritos") && 
          !location.pathname.startsWith("/explorer") && 
          !location.pathname.startsWith("/about") && 
          !location.pathname.startsWith("/privacy") && 
          !location.pathname.startsWith("/terms") && 
          !location.pathname.startsWith("/itinerarios") && 
          !location.pathname.startsWith("/itinerario/") && 
          !location.pathname.startsWith("/plan/") && 
          !location.pathname.startsWith("/manage/") && 
          !location.pathname.startsWith("/stats/") && 
          !location.pathname.includes("/lugar/") && 
          !location.pathname.includes("/evento/") &&
          !isRevistaArticlePath(location.pathname) &&
          !location.pathname.endsWith("/menu") && !mapFullScreen) && (
          <div style={{ 
            position: "fixed", 
            top: 0, 
            left: "50%", 
            transform: `translateX(-50%)`, 
            width: "100%", 
            maxWidth: "1126px",
            height: "calc(50px + env(safe-area-inset-top, 0px))", 
            display: "grid",
            gridTemplateColumns: "1fr auto 1fr", 
            alignItems: "center", 
            padding: "env(safe-area-inset-top, 0px) 16px 0", 
            zIndex: 998, 
            // Barra de cristal desde el inicio en la home de ciudad con
            // foto, con el MISMO efecto que la barra inferior (13 dic
            // 2026, Jonathan: «Quiero que la barra de arriba tenga el
            // mismo efecto que la de abajo»): fondo translúcido al 82%
            // + blur(8px) + borde y sombra espejo, en claro y oscuro,
            // igual arriba y al bajar, sin salto. Sustituye a la barra
            // sólida del 11 dic. Fuera del inicio queda como estaba
            // (29 nov 2026, «la barra solo debe aparecer si bajo la
            // página»): transparente arriba y al bajar el mismo cristal
            // (antes en claro era sólida), con transición suave.
            background: (onCityHero || scrolled) ? glassTopBarBackground(dark) : "transparent",
            backdropFilter: (onCityHero || scrolled) ? "blur(8px)" : "none",
            WebkitBackdropFilter: (onCityHero || scrolled) ? "blur(8px)" : "none",
            borderBottom: (scrolled || onCityHero) ? (dark ? "1px solid rgba(255,255,255,0.14)" : "1px solid rgba(0,0,0,0.08)") : "1px solid transparent",
            boxShadow: (scrolled || onCityHero) ? "0 4px 20px rgba(0,0,0,0.15)" : "none",
            transition: "all 0.3s ease" 
          }}>
            {/* Left: Menu */}
            <div style={{ 
              display: "flex", 
              alignItems: "center", 
              justifyContent: "flex-start",
              transition: "all 0.3s ease" 
            }}>
              <button 
                className="press" 
                onClick={() => setShowSidebar(true)} 
                style={{ 
                  background: "transparent", border: "none", outline: "none", cursor: "pointer", 
                  display: "flex", alignItems: "center", justifyContent: "center", padding: "8px 0",
                  color: dark ? "#ffffff" : T.text
                }}
              >
                <Icon name="menu" size={24} color={dark ? "#ffffff" : T.text} />
              </button>
            </div>

            {/* Center: Logo. En el inicio se ve desde el primer momento
                dentro de la barra de cristal y el hero ya no
                trae el suyo duplicado; fuera del inicio aparece al bajar,
                como antes. */}
            <div style={{ 
              pointerEvents: (scrolled || onCityHero) ? "auto" : "none", 
              opacity: (scrolled || onCityHero) ? 1 : 0, 
              display: "flex", 
              alignItems: "center", 
              justifyContent: "center",
              transform: (scrolled || onCityHero) ? "translateY(0)" : "translateY(-10px)",
              transition: "all 0.3s ease" 
            }}>
              <img 
                src="/citymap.mx.png" 
                alt="CityMap" 
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                width={113}
                height={34}
                style={{ 
                  height: 34, 
                  width: 113,
                  objectFit: "contain",
                  cursor: "pointer",
                  // /citymap.mx.png es NEGRO: en oscuro hay que invertirlo a
                  // blanco (mismo patrón que el logo del hero), si no queda
                  // invisible sobre el cristal oscuro (captura 29 nov: la
                  // barra en oscuro no mostraba el logo).
                  filter: dark ? "brightness(0) invert(1) drop-shadow(0 2px 8px rgba(56, 189, 248, 0.3))" : "brightness(0)" 
                }} 
              />
            </div>

            {/* Right: Globe */}
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button 
                aria-label="Seleccionar ciudad o región"
                className="press" 
                onClick={(e) => { e.stopPropagation(); setShowCountryPicker(prev => !prev); }} 
                style={{ 
                  background: "transparent", border: "none", outline: "none", cursor: "pointer", 
                  display: "flex", alignItems: "center", justifyContent: "center", padding: "8px 0",
                  color: dark ? "#ffffff" : T.text, 
                  transition: "all 0.2s" 
                }}
              >
                <Icon name="globe" size={20} color={dark ? "#ffffff" : T.text} />
              </button>
            </div>
          </div>
        )}

        {/* Removed CityPicker */}        {showAdmin && <Suspense fallback={null}><AdminPanel onClose={() => { setShowAdmin(false); loadData(); }} onToast={toast$} T={T} onOpenStoreAdmin={(biz) => setAdminStoreBiz(biz)} /></Suspense>}
        {adminStoreBiz && <Suspense fallback={null}><StoreAdminPanel business={adminStoreBiz} onClose={() => setAdminStoreBiz(null)} T={T} /></Suspense>}
        {showPlans && <Suspense fallback={null}><PlanPaymentModal T={T} dark={dark} onClose={() => setShowPlans(false)} myBizList={myBizList} user={user} pendingPlan={pendingPlan} onConsumePendingPlan={() => setPendingPlan(null)} onStartPaidPlan={startPaidPlan} /></Suspense>}
        {payStatus && (
          <div role="dialog" aria-modal="true" aria-label="Confirmación de pago" style={{ position: 'fixed', inset: 0, zIndex: 100001, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.5)', padding: 20 }}>
            <div style={{ background: T.bg, color: T.text, width: '100%', maxWidth: 340, borderRadius: 24, padding: 24, textAlign: 'center', boxShadow: '0 24px 48px rgba(0,0,0,0.2)' }}>
              {payStatus.state === 'confirming' && (<>
                <div style={{ fontSize: 20, fontWeight: 800, marginBottom: 8 }}>Confirmando tu pago…</div>
                <p style={{ fontSize: 14, color: T.sub, margin: '0 0 20px' }}>Esto tarda unos segundos.</p>
                <button onClick={() => setPayStatus(null)} style={{ width: '100%', padding: 14, background: 'transparent', border: `1px solid ${T.border}`, borderRadius: 999, fontWeight: 700, fontSize: 15, color: T.text, cursor: 'pointer' }}>Cerrar</button>
              </>)}
              {payStatus.state === 'active' && (<>
                <div style={{ fontSize: 20, fontWeight: 800, marginBottom: 8 }}>¡Tu plan {payStatus.planName} está activo!</div>
                <p style={{ fontSize: 14, color: T.sub, margin: '0 0 20px' }}>{payStatus.trial ? 'Tienes 7 días gratis. El primer cobro es después de la prueba.' : 'Tu pago se recibió y tu negocio ya tiene el plan.'}</p>
                <button onClick={() => setPayStatus(null)} style={{ width: '100%', padding: 14, background: T.text, border: 'none', borderRadius: 999, fontWeight: 800, fontSize: 15, color: T.bg, cursor: 'pointer' }}>Entendido</button>
              </>)}
              {payStatus.state === 'pending' && (<>
                <div style={{ fontSize: 20, fontWeight: 800, marginBottom: 8 }}>Tu pago se recibió</div>
                <p style={{ fontSize: 14, color: T.sub, margin: '0 0 20px' }}>Estamos activando tu plan. Si en unos minutos no se refleja, escríbenos por WhatsApp.</p>
                <button onClick={() => window.open('https://wa.me/523223792428?text=Hola, pagué un plan y aún no se refleja en mi negocio.', '_blank')} style={{ width: '100%', padding: 14, background: T.text, border: 'none', borderRadius: 999, fontWeight: 800, fontSize: 15, color: T.bg, cursor: 'pointer', marginBottom: 10 }}>Hablar por WhatsApp</button>
                <button onClick={() => setPayStatus(null)} style={{ width: '100%', padding: 14, background: 'transparent', border: `1px solid ${T.border}`, borderRadius: 999, fontWeight: 700, fontSize: 15, color: T.text, cursor: 'pointer' }}>Entendido</button>
              </>)}
            </div>
          </div>
        )}
        {claimBiz && <Suspense fallback={null}><ClaimModal biz={claimBiz} user={user} onClaim={doClaim} onClose={() => setClaimBiz(null)} /></Suspense>}

        {/* SIDE MENU */}
        <Suspense fallback={null}>
          <SideMenu 
            isOpen={showSidebar} 
            onClose={() => setShowSidebar(false)} 
            T={T} 
            dark={dark} 
            navigate={navigate}
            routerNavigate={routerNavigate} 
            user={user} 
            isAdmin={isAdmin}
            setShowAuth={setShowAuth} 
            setShowAdmin={setShowAdmin} 
          />
        </Suspense>

        {/* AUTH */}
        <Suspense fallback={null}>
          <AuthModal T={T} dark={dark} cities={cities} doAuth={doAuth} />
        </Suspense>



        {/* ════ VIEW WRAPPER ════ */}
        <m.div animate={{ opacity: fade ? 1 : 0, y: fade ? 0 : 12 }} transition={SPRING_UI}>
          <AppRouter
            navigate={navigate}
            T={T}
            dark={dark}
            setDark={setDark}
            mapPins={mapPins}
            activeCity={activeCity}
            cities={cities}
            userCoords={userCoords}
            user={user}
            authChecked={authChecked}
            profile={profile}
            isAdmin={isAdmin}
            initialPlanParam={initialPlanParam}
            initialJoinParam={initialJoinParam}
            favIds={favIds}
            reviews={reviews}
            wallet={wallet}
            coupons={coupons}
            claimedCoupons={claimedCoupons}
            myBizList={myBizList}
            setShowAdmin={setShowAdmin}
            onPreloadAdmin={preloadAdminPanel}
            setShowPlans={setShowPlans}
            setShowAuth={setShowAuth}
            setAuthMode={setAuthMode}
            setEditBizId={setEditBizId}
            setAddBizForm={setAddBizForm}
            setShowAddBiz={setShowAddBiz}
            setOwnerView={setOwnerView}
            setSelected={setSelected}
            doSignOut={doSignOut}
            toast$={toast$}
            viewStyle={viewStyle}
            setUser={setUser}
            setStoreAdminBiz={setStoreAdminBiz}
            handleCardTap={handleCardTap}
            HomeView={HomeView}
            GlobalHomeView={GlobalHomeView}
            MapView={MapView}
            TripsView={TripsView}
            EventsView={EventsView}
            AccountView={AccountView}
            About={About}
            Privacy={Privacy}
            Terms={Terms}
            AdminNotifs={AdminNotifs}
            UserNotifs={UserNotifs}
            OwnerDashboardView={OwnerDashboardView}
            OwnerStatsView={OwnerStatsView}
            LoyaltyCardView={LoyaltyCardView}
            ScanView={ScanView}
            startPaidPlan={startPaidPlan}
            homeCacheAvailable={homeCacheAvailable}
          />

        {storeAdminBiz && <Suspense fallback={null}><StoreAdminPanel business={storeAdminBiz} onClose={() => setStoreAdminBiz(null)} T={T} /></Suspense>}

        {/* ════ CREAR EVENTO MODAL ════ */}
        {showCreateEvent && <Suspense fallback={null}>
          <CreateEventModal showCreateEvent={showCreateEvent} setShowCreateEvent={setShowCreateEvent} />
        </Suspense>}

        <EventReminderPrompt />
        <EventAccountInviteCard />

        {/* ════ DETALLE EVENTO ════ */}
        {/* Solo se monta cuando hay un evento seleccionado: el componente
            no pinta nada sin selectedEvent, y montarlo siempre descargaba
            su chunk (13,4 KB) en cada carga inicial aunque nunca se abriera. */}
        <Suspense fallback={null}>
          {selectedEvent && <EventDetailModal savedEventIds={savedEventIds} setSavedEventIds={setSavedEventIds} />}
        </Suspense>

        {/* ════ EVENTO NO DISPONIBLE ════ */}
        {/* Solo se monta cuando el enlace apunta a un evento que ya no existe:
            mismo patrón lazy que el detalle para no crecer la carga inicial. */}
        <Suspense fallback={null}>
          {eventNotFound && <EventNotFound />}
        </Suspense>

        {showLocPicker && <Suspense fallback={null}><MapPicker
          initLat={addBizForm.lat} initLng={addBizForm.lng}
          onPick={(lat, lng) => setAddBizForm(f => ({ ...f, lat, lng }))}
          onClose={() => setShowLocPicker(false)}
        /></Suspense>}

        {showAddBiz && <Suspense fallback={null}><AddBizModal
          showAddBiz={showAddBiz}
          setShowAddBiz={setShowAddBiz}
          editBizId={editBizId}
          setEditBizId={setEditBizId}
          addBizForm={addBizForm}
          setAddBizForm={setAddBizForm}
          user={user}
          activeCity={activeCity}
          cats={cats}
          biz={mapPins}
          setBiz={setMapPins}
          loadPaginatedBiz={loadPaginatedBiz}
          loadMapPins={loadMapPins}
          loadMyBiz={loadMyBiz}
          setShowPlans={setShowPlans}
          pendingPlan={pendingPlan}
          setPendingPlan={setPendingPlan}
          toast$={toast$}
          T={T}
        /></Suspense>}

        </m.div>

        {/* ════ DETAIL (Ahora en AppRouter) ════ */}
        
        
        {/* ════ ADMIN FAB (global admin; oculto dentro del panel del negocio, 21 dic 2026) ════ */}
        {isAdmin && !showAdmin && !mapFullScreen && !ownerPanelOpen && (
          <button
            aria-label="Abrir panel de administración"
            onPointerDown={preloadAdminPanel}
            onClick={() => setShowAdmin(true)}
            style={{ 
              position: "fixed", bottom: location.pathname.endsWith('/menu') ? 20 : 90, right: 20, zIndex: 9999, 
              background: "#18181B", color: "#fff", border: "none", borderRadius: "50%", 
              width: 52, height: 52, display: "flex", alignItems: "center", justifyContent: "center", 
              boxShadow: "0 4px 12px rgba(0,0,0,0.3)", cursor: "pointer", transition: "transform 0.2s" 
            }}
            onMouseOver={e => e.currentTarget.style.transform = "scale(1.05)"}
            onMouseOut={e => e.currentTarget.style.transform = "scale(1)"}
          >
            <Icon name="db" size={24} color="#fff" />
          </button>
        )}

        <BottomNav dark={dark} navigate={navigate} onPreloadTab={preloadMainTab} />


        

        {cityPicker}


        <Suspense fallback={null}>
          <GalleryModals />
        </Suspense>


        {/* Schedule Modal */}
        <Suspense fallback={null}>
          <ScheduleModal selected={selected} showSchedule={showSchedule} setShowSchedule={setShowSchedule} />
        </Suspense>

      </div>
    </div>



    </AppContext.Provider>
  );
}
