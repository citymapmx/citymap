import { Suspense, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { lazyWithTimeout } from '../lib/lazyWithTimeout.js';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import ErrorBoundary from '../components/ErrorBoundary.jsx';
import RouteLoader from '../components/ui/RouteLoader.jsx';
import { IS_WORLD } from '../lib/domain.js';
import { bizToForm } from '../lib/bizForm.js';
import { parseRevistaPath } from '../lib/revistaRoute.js';
import { isDirectCategorySegments } from '../lib/categoryRouting.js';
import { isBookingPath } from '../lib/bookingLink.js';
import { isMenuPath } from '../lib/menuRoute.js';
import { isLegacyOwnerPanelPath, isOwnerPanelPath, OWNER_PANEL_PATH } from '../lib/ownerPanelLink.js';
import { homeKeepAliveState, keepAliveSettled } from '../lib/homeKeepAlive.js';
import { parseEventsPath, eventsKeepAliveState } from '../lib/eventsKeepAlive.js';

// La carga de las rutas NO es la pantalla negra de marca (BrandSplash):
// al navegar se ven los tres puntos sobre el fondo de la página, sin
// tapar la pantalla de negro. La pantalla negra queda solo para el
// arranque de la app y el cambio de ciudad (CityArrivalSplash).
const LoaderFallback = () => <RouteLoader />;

const ItinerariesList = lazyWithTimeout(() => import('../views/ItinerariesList.jsx'));
const ItineraryDetail = lazyWithTimeout(() => import('../views/ItineraryDetail.jsx'));
const DetailView = lazyWithTimeout(() => import('../views/DetailView.jsx'));
const MenuView = lazyWithTimeout(() => import('../views/MenuView.jsx'));
const WalletView = lazyWithTimeout(() => import('../views/WalletView.jsx'));
const FavsView = lazyWithTimeout(() => import('../views/FavsView.jsx'));
const NotFoundView = lazyWithTimeout(() => import('../views/NotFoundView.jsx'));
const AppLoginView = lazyWithTimeout(() => import('../views/AppLoginView.jsx'));
const ToursView = lazyWithTimeout(() => import('../components/ToursView.jsx'));
const BusinessLanding = lazyWithTimeout(() => import('../components/BusinessLanding.jsx'));
const OwnerPanelView = lazyWithTimeout(() => import('../views/OwnerPanelView.jsx'));
const HerramientasPanel = lazyWithTimeout(() => import('../components/HerramientasPanel.jsx'));

// Paths that are NOT the home/category view
// '/reservar' es solo el sufijo del link directo de reserva
// (/:ciudad/:slug/reservar): como ruta suelta no es inicio ni detalle,
// cae en el "*" y redirige a "/". No afecta al sufijo, que no empieza
// por /reservar (empieza por /:ciudad).
const NON_HOME_PREFIXES = ['/mapa', '/eventos', '/explorar', '/mis-planes', '/revista', '/experiencias', '/tours', '/negocios', '/planes', '/favoritos', '/cuenta', '/itinerarios', '/itinerario', '/plan', '/about', '/privacy', '/terms', '/admin_notifs', '/user_notifs', '/manage', '/stats', '/precios', '/lealtad', '/wallet', '/scan', '/login', '/reservar', '/herramientas', '/mipanel'];

function isCategoryPath(segments) {
  if (IS_WORLD) return (segments.length === 4 && segments[2] === 'c') || isDirectCategorySegments(segments, true);
  return (segments.length === 3 && segments[1] === 'c') || isDirectCategorySegments(segments);
}

function isHomePath(pathname) {
  if (pathname === '/') return true;
  if (NON_HOME_PREFIXES.some(p => pathname.startsWith(p))) return false;
  // El menú de un negocio no es inicio: en .world, /new-york/<slug>/menu
  // (sin prefijo de país, como navegaba el botón de la ficha) son 3
  // segmentos y caía en el tope de inicio, así que MenuView nunca se
  // montaba (Katz's, 11 dic 2026; ver lib/menuRoute.js).
  if (isMenuPath(pathname)) return false;
  // Enlace general al Panel de administración /mipanel (15 dic
  // 2026, Jonathan) y la ruta vieja /<slug>/panel que redirige ahí:
  // no son inicio ni ficha, aunque tienen 1 y 2 segmentos.
  if (isOwnerPanelPath(pathname) || isLegacyOwnerPanelPath(pathname)) return false;
  const segments = pathname.split('/').filter(Boolean);

  if (isCategoryPath(segments)) return true;
  
  // El link de reserva es la ficha con el modal abierto: HomeView se
  // queda montada detrás, igual que en el detalle normal.
  if (isBookingPath(pathname)) return true;

  // On citymap.world paths have an extra country prefix: /mx/cancun or /mx/cancun/slug
  const maxHomeSegments = IS_WORLD ? 3 : 2;
  return segments.length <= maxHomeSegments;
}

function isDetailPath(pathname) {
  if (NON_HOME_PREFIXES.some(p => pathname.startsWith(p))) return false;
  // El menú no es ficha: en .world, /new-york/<slug>/menu son 3
  // segmentos y el overlay de detalle lo casaba como
  // /:country/:city/:slug con slug «menu» (Katz's, 11 dic 2026).
  if (isMenuPath(pathname)) return false;
  if (isOwnerPanelPath(pathname) || isLegacyOwnerPanelPath(pathname)) return false;
  const segments = pathname.split('/').filter(Boolean);

  if (isCategoryPath(segments)) return false;
  
  // Link directo de reserva /:ciudad/:slug/reservar (en .world con
  // prefijo de país): es detalle, no inicio ni categoría.
  if (isBookingPath(pathname)) return true;

  // .world: /mx/cancun/slug = 3 segments | .mx: /cancun/slug = 2 segments
  return IS_WORLD ? segments.length === 3 : segments.length === 2;
}

function isEventDetailPath(pathname) {
  return pathname.startsWith('/evento/');
}

export default function AppRouter(props) {
  const {
    navigate,
    T,
    dark,
    setDark,
    mapPins,
    activeCity,
    cities,
    userCoords,
    user,
    authChecked,
    profile,
    isAdmin,
    initialPlanParam,
    initialJoinParam,
    favIds,
    reviews,
    wallet,
    coupons,
    claimedCoupons,
    myBizList,
    setShowAdmin,
    onPreloadAdmin,
    setShowAuth,
    setAuthMode,
    setEditBizId,
    setAddBizForm,
    setShowAddBiz,
    setOwnerView,
    setSelected,
    doSignOut,
    toast$,
    viewStyle,
    setUser,
    setStoreAdminBiz,
    handleCardTap,
    HomeView,
    GlobalHomeView,
    MapView,
    TripsView,
    EventsView,
    AccountView,
    About,
    Privacy,
    Terms,
    AdminNotifs,
    UserNotifs,
    OwnerDashboardView,
    OwnerStatsView,
    LoyaltyCardView,
    ScanView,
    homeCacheAvailable,
    startPaidPlan
  } = props;

  const location = useLocation();
  const pathname = location.pathname;

  // Show HomeView whenever we're on the home screen OR on a detail page
  // (detail page shows HomeView behind it). This prevents unmount on back navigation.
  const showDetail = isDetailPath(pathname) || isEventDetailPath(pathname);
  const background = showDetail ? location.state?.background : null;
  const contentLocation = background || location;
  // Keep the actual source screen mounted under a detail, rather than loading
  // an unrelated HomeView when opening an event from Plans or a business from Map.
  // 2 dic 2026 (ficha lenta S2): en enlace frío (detalle SIN background)
  // HomeView NO se monta detrás: su chunk (47 KB) no se descarga hasta
  // volver a la home, donde navigate("home") dispara el lazy() con el
  // fallback de Suspense. Con background (tap en tarjeta desde la home)
  // se monta como siempre: el atrás es instantáneo y no hay remontaje.
  // Una ficha fría ES home path y detalle a la vez (isHomePath la
  // acepta), así que sin esta guarda quitar el preload de vite.config
  // solo no ahorraría nada: el chunk se descargaría al montar igual.
  const showHomeView = (showDetail && !background)
    ? false
    : isHomePath(contentLocation.pathname) && !isEventDetailPath(contentLocation.pathname);
  // La raíz "/" es el muro global (todas las ciudades); "/:ciudad" sigue siendo el inicio de esa ciudad.
  const isGlobalHome = contentLocation.pathname === '/';

  // ── REVISTA (keep-alive) ──────────────────────────────────────────
  // TripsView se mantiene montada una vez visitada: al salir de la sección
  // y volver no se remontan las tarjetas ni se vuelven a pedir las fotos.
  // Vive fuera de <Routes> (por eso la ciudad y el artículo llegan por
  // props desde la URL), y se oculta con display:none cuando no es su ruta.
  const revistaRoute = parseRevistaPath(contentLocation.pathname);
  const isRevistaPath = Boolean(revistaRoute);
  const [revistaMounted, setRevistaMounted] = useState(isRevistaPath);
  useEffect(() => { if (isRevistaPath && !revistaMounted) setRevistaMounted(true); }, [isRevistaPath, revistaMounted]);
  // Asentada tras ocultarse una vez (14 dic 2026): display:none cancela
  // las animaciones CSS del subárbol y al volver la entrada se repetía
  // (parpadeo). .keepalive-settled apaga solo la entrada finita ya vista.
  const [revistaSettled, setRevistaSettled] = useState(false);
  useEffect(() => { setRevistaSettled((prev) => keepAliveSettled(prev, { mounted: revistaMounted, visible: isRevistaPath })); }, [revistaMounted, isRevistaPath]);

  // ── INICIO (keep-alive) ───────────────────────────────────────────
  // HomeView se mantiene montada una vez visitada: al salir a otra
  // sección y volver no se remonta ni enseña los tres puntos teniendo
  // ya chunk y datos (13 dic 2026, Jonathan). Se oculta con
  // display:none y queda como fondo (animaciones pausadas). En
  // enlace frío sin pasar por el inicio no se monta (ficha lenta S2).
  const [homeMounted, setHomeMounted] = useState(() => homeKeepAliveState({ showHomeView, isGlobalHome }).visible);
  const homeKeepAlive = homeKeepAliveState({ showHomeView, isGlobalHome, showDetail, homeMounted });
  useEffect(() => { if (homeKeepAlive.visible && !homeMounted) setHomeMounted(true); }, [homeKeepAlive.visible, homeMounted]);
  const [homeSettled, setHomeSettled] = useState(false);
  useEffect(() => { setHomeSettled((prev) => keepAliveSettled(prev, { mounted: homeMounted, visible: homeKeepAlive.visible })); }, [homeMounted, homeKeepAlive.visible]);

  // ── EVENTOS (keep-alive) ──────────────────────────────────────────
  // EventsView se mantiene montada una vez visitada, como el inicio
  // (#718): al regresar de la ficha de un evento no salen los tres
  // puntos ni se pierde la posición, y salir a otra sección y volver
  // no remonta la lista (13 dic 2026, Jonathan). La ruta se lee de
  // contentLocation: bajo la ficha abierta desde Eventos, el fondo
  // sigue siendo Eventos y la vista queda visible e inert detrás.
  // En enlace frío a una ficha sin pasar por Eventos no se monta.
  const isEventsPath = Boolean(parseEventsPath(contentLocation.pathname));
  const [eventsMounted, setEventsMounted] = useState(isEventsPath);
  const eventsKeepAlive = eventsKeepAliveState({ isEventsPath, showDetail, eventsMounted });
  useEffect(() => { if (eventsKeepAlive.visible && !eventsMounted) setEventsMounted(true); }, [eventsKeepAlive.visible, eventsMounted]);
  const [eventsSettled, setEventsSettled] = useState(false);
  useEffect(() => { setEventsSettled((prev) => keepAliveSettled(prev, { mounted: eventsMounted, visible: eventsKeepAlive.visible })); }, [eventsMounted, eventsKeepAlive.visible]);

  // ── MAPA (keep-alive) ─────────────────────────────────────────────
  // MapView se mantiene montada una vez visitada (14 dic 2026,
  // Jonathan: «El mapa y sus botones es algo que está teniendo
  // parpadeo»): era la única sección de pestaña que se remontaba en
  // cada entrada — el mapa de Google se recreaba, las teselas
  // volvían a cargar sobre el gris, los pines premium enseñaban su
  // spinner, el encabezado repetía su entrada y los botones
  // (ampliar, brújula, mi ubicación) nacían de nuevo sobre un mapa
  // a medio pintar. Montada y oculta con display:none, volver pinta
  // el mapa tal como quedó. El GPS de navegación, la brújula y la
  // voz se pausan en fondo (isBackground en MapView) y se reanudan
  // al volver; el ResizeObserver de GMap re-pide teselas al
  // reaparecer el contenedor. En enlace frío sin pasar por el mapa
  // no se monta.
  const isMapPath = contentLocation.pathname === '/mapa' || contentLocation.pathname.startsWith('/mapa/');
  const [mapMounted, setMapMounted] = useState(isMapPath);
  useEffect(() => { if (isMapPath && !mapMounted) setMapMounted(true); }, [isMapPath, mapMounted]);
  const [mapSettled, setMapSettled] = useState(false);
  useEffect(() => { setMapSettled((prev) => keepAliveSettled(prev, { mounted: mapMounted, visible: isMapPath })); }, [mapMounted, isMapPath]);

  // Posición de Eventos al abrir la ficha: con la vista montada la
  // página no se acorta y el scroll no debería moverse, pero el
  // modal bloquea el scroll del body y algún navegador lo recorta al
  // cerrar; se guarda al abrir y se repone al cerrar, antes de
  // pintar, para regresar exactamente donde estaba la tarjeta
  // aunque estuviera muy abajo. Salir a otra sección sin ficha lo
  // olvida: volver por la pestaña entra arriba, como el inicio.
  const eventsScrollYRef = useRef(null);
  useLayoutEffect(() => {
    if (eventsKeepAlive.visible && showDetail) {
      if (eventsScrollYRef.current === null && typeof window !== 'undefined') {
        eventsScrollYRef.current = window.scrollY;
      }
    } else if (eventsKeepAlive.visible && !showDetail) {
      const savedY = eventsScrollYRef.current;
      eventsScrollYRef.current = null;
      if (savedY !== null && typeof window !== 'undefined' && Math.abs(window.scrollY - savedY) > 1) {
        window.scrollTo(0, savedY);
      }
    } else if (!eventsKeepAlive.visible && !showDetail) {
      eventsScrollYRef.current = null;
    }
  }, [eventsKeepAlive.visible, showDetail]);

  // Show detail overlay on top of HomeView
  return (
    <ErrorBoundary resetKey={pathname} hasCachedContent={homeCacheAvailable}>

        {/* ── HOME VIEW (keep-alive) ───────────────────────────────────
            Montada una vez visitada y oculta al salir a otra sección:
            al regresar pinta lo que ya hay, sin remontaje ni tres
            puntos (13 dic 2026, Jonathan). Vive en su propio Suspense,
            fuera del de las demás rutas, para que la carga de otra
            sección no la tape ni la desmonte; los tres puntos solo
            salen en su primera visita (arranque en frío, chunk sin
            bajar). EXCEPCIÓN (2 dic 2026, ficha lenta S2): en enlace
            frío (detalle sin background y sin haber visitado el
            inicio) HomeView NO se monta detrás, para no descargar su
            chunk (47 KB) en vano.
        ──────────────────────────────────────────────────────────────── */}
        {homeKeepAlive.shouldMount && (
          <div className={homeSettled ? 'keepalive-settled' : undefined} style={{ display: homeKeepAlive.visible ? undefined : 'none' }} inert={homeKeepAlive.visible && showDetail ? true : undefined}>
            <Suspense fallback={<LoaderFallback/>}>
              <HomeView isBackground={homeKeepAlive.background} />
            </Suspense>
          </div>
        )}
        {showHomeView && isGlobalHome && (
          <Suspense fallback={<LoaderFallback/>}>
            <GlobalHomeView />
          </Suspense>
        )}

        {/* ── EVENTOS (keep-alive) ────────────────────────────────────
            Montada una vez visitada y oculta al salir, en su propio
            Suspense fuera del de las demás rutas: regresar de la
            ficha de un evento pinta la lista que ya hay, en la misma
            posición y sin tres puntos (13 dic 2026, Jonathan). Antes
            vivía en <Routes> bajo el Suspense compartido y la carga
            del overlay de detalle la desmontaba. En enlace frío a
            una ficha sin pasar por Eventos no se monta detrás.
        ──────────────────────────────────────────────────────────────── */}
        {eventsKeepAlive.shouldMount && (
          <div className={eventsSettled ? 'keepalive-settled' : undefined} style={{ display: eventsKeepAlive.visible ? undefined : 'none' }} inert={eventsKeepAlive.visible && showDetail ? true : undefined}>
            <Suspense fallback={<LoaderFallback/>}>
              <EventsView isBackground={eventsKeepAlive.background} />
            </Suspense>
          </div>
        )}

        {/* ── REVISTA (keep-alive) ────────────────────────────────────
            Montada una vez visitada y oculta al salir, para que las fotos
            queden en caché y no parpadeen al volver a la sección. En
            su propio Suspense (13 dic 2026): dentro del compartido,
            la carga del overlay de detalle la desmontaba igual que a
            Eventos. Tapada u oculta, .home-covered pausa su CSS.
        ──────────────────────────────────────────────────────────────── */}
        {revistaMounted && (
          <div className={[!isRevistaPath || showDetail ? 'home-covered' : null, revistaSettled ? 'keepalive-settled' : null].filter(Boolean).join(' ') || undefined} style={{ display: isRevistaPath ? undefined : 'none' }} inert={isRevistaPath && showDetail ? true : undefined}>
            <Suspense fallback={<LoaderFallback/>}>
              <TripsView T={T} dark={dark} navigate={navigate} mapPins={mapPins} activeCity={activeCity} cities={cities} user={user} userCoords={userCoords} profile={profile} routeCity={revistaRoute?.city || undefined} routeSlug={revistaRoute?.slug || undefined} initialPlanId={initialPlanParam?.current} initialJoinToken={initialJoinParam?.current} onInitialPlanOpened={() => { if(initialPlanParam) initialPlanParam.current = null; if(initialJoinParam) initialJoinParam.current = null; }} />
            </Suspense>
          </div>
        )}

        {/* ── MAPA (keep-alive) ────────────────────────────────────────
            Montado una vez visitado y oculto al salir, en su propio
            Suspense: volver al mapa pinta teselas, pines y botones tal
            como quedaron, sin recrear el mapa de Google (14 dic 2026,
            Jonathan). Oculto o tapado por una ficha, .home-covered
            pausa su CSS y MapView pausa GPS/brújula/voz.
        ──────────────────────────────────────────────────────────────── */}
        {mapMounted && (
          <div className={[!isMapPath || showDetail ? 'home-covered' : null, mapSettled ? 'keepalive-settled' : null].filter(Boolean).join(' ') || undefined} style={{ display: isMapPath ? undefined : 'none' }} inert={isMapPath && showDetail ? true : undefined}>
            <Suspense fallback={<LoaderFallback/>}>
              <MapView isBackground={!isMapPath || showDetail} />
            </Suspense>
          </div>
        )}

        {/* ── DETAIL OVERLAY ──────────────────────────────────────────
            En su propio Suspense (13 dic 2026): compartido con las
            demás rutas, la primera carga de DetailView sustituía
            todo el subárbol por los tres puntos y desmontaba la
            sección de fondo (Eventos/Revista/Perfil), perdiendo su
            estado y el scroll. Aislado, el cargador queda bajo la
            sección ya pintada y la ficha aparece encima al llegar.
        ──────────────────────────────────────────────────────────────── */}
        <Suspense fallback={<LoaderFallback/>}>
        <AnimatePresence>
          {showDetail && (
            <Routes location={location} key="detail-overlay">
              {/* citymap.mx routes */}
              <Route path="/:city/:slug" element={<DetailView />} />
              {/* Link directo de reserva: /:ciudad/:slug/reservar abre la
                  ficha con el modal de Reservar ya abierto (DetailView
                  lee el sufijo de la URL). */}
              <Route path="/:city/:slug/reservar" element={<DetailView />} />
              {/* La ficha del evento es el modal de App.jsx
                  (selectedEvent), no DetailView: montar aquí la ficha
                  de NEGOCIO sin negocio seleccionado la hacía tronar
                  en render (getSmartScheduleInfo(undefined)) y el
                  ErrorBoundary sustituía Eventos tras el modal —
                  al cerrar el evento salía «Algo salió mal /
                  Reintentar» (13 dic 2026, Android). Sin elemento,
                  abrir un evento tampoco descarga el chunk de
                  DetailView. El negocio abierto desde el evento
                  («Ofrecido por») entra por /:city/:slug, arriba. */}
              <Route path="/evento/:slug" element={null} />
              <Route path="/evento/:city/:slug" element={null} />
              {/* citymap.world routes (country prefix) */}
              <Route path="/:country/:city/:slug" element={<DetailView />} />
              <Route path="/:country/:city/:slug/reservar" element={<DetailView />} />
              <Route path="/itinerario/:id" element={<ItineraryDetail T={T} dark={dark} navigate={navigate} id={pathname.split('/itinerario/')[1]} userCoords={userCoords} />} />
              <Route path="/plan/:token" element={<ItineraryDetail T={T} dark={dark} navigate={navigate} token={pathname.split('/plan/')[1]} userCoords={userCoords} />} />
            </Routes>
          )}
        </AnimatePresence>
        </Suspense>

      <Suspense fallback={<LoaderFallback/>}>

        {/* ── ALL OTHER ROUTES (non-home, non-detail) ───────────────── */}
        {!showHomeView && (!showDetail || background) && (
          <div inert={showDetail || undefined}><Routes location={contentLocation}>
            {/* /precios ya no existe como página: redirige a /negocios, LA
                página de planes (10 nov 2026). Se mantiene la ruta para no
                romper enlaces ni marcadores viejos. La búsqueda se
                conserva: el regreso de Stripe (?canceled=true) llegaba
                aquí y se perdía antes de que App pudiera leer el aviso
                (PLAN-E3, 9 dic 2026). */}
            <Route path="/precios" element={<Navigate to={{ pathname: "/negocios", search: location.search }} replace />} />
            <Route path="/negocios" element={<BusinessLanding T={T} dark={dark} navigate={navigate} user={user} myBizList={myBizList} onBusinessTap={handleCardTap} onAddBiz={() => { if (!user) { setShowAuth(true); return; } const first = myBizList?.[0]; if (first) { setEditBizId(first.id); setAddBizForm(bizToForm(first)); setShowAddBiz(true); return; } setShowAddBiz(true); }} onStartPaidPlan={startPaidPlan} setShowAuth={setShowAuth} />} />
            
            <Route path="/:city/:slug/menu" element={<MenuView T={T} dark={dark} navigate={navigate} />} />
            <Route path="/:country/:city/:slug/menu" element={<MenuView T={T} dark={dark} navigate={navigate} />} />

            {/* Enlace general al Panel de administración (15 dic
                2026, Jonathan): citymap.mx/mipanel abre el panel del
                negocio del usuario en sesión solo si tiene negocio
                registrado (OwnerPanelView lo verifica). La ruta por
                negocio /<slug>/panel de la #773 ya no abre panel:
                redirige a /mipanel para no romper el enlace probado. */}
            <Route path="/mipanel" element={<OwnerPanelView T={T} dark={dark} user={user} authChecked={authChecked} myBizList={myBizList} setShowAuth={setShowAuth} setShowAddBiz={setShowAddBiz} toast$={toast$} navigate={navigate} />} />
            <Route path="/:slug/panel" element={<Navigate to={OWNER_PANEL_PATH} replace />} />

            {/* Herramientas directo (15 dic 2026, Jonathan):
                citymap.mx/herramientas abre Herramientas sin pasar
                por Mi Perfil; al cerrar regresa a Mi Perfil. */}
            <Route path="/herramientas" element={<HerramientasPanel T={T} dark={dark} toast$={toast$} activeCity={activeCity} cities={cities} initialTool="divisas" onClose={() => navigate('/cuenta')} />} />
            
            {/* El mapa vive fuera de <Routes> (keep-alive); estas rutas
                solo evitan que el "*" de abajo redirija a "/". */}
            <Route path="/mapa" element={null} />
            <Route path="/mapa/:city" element={null} />
            {/* Eventos vive fuera de <Routes> (keep-alive); estas rutas
                solo evitan que el "*" de abajo redirija a "/". */}
            <Route path="/eventos" element={null} />
            <Route path="/eventos/:city" element={null} />
            <Route path="/tours" element={<ToursView T={T} dark={dark} navigate={navigate} cities={cities} />} />
            <Route path="/explorar" element={null} />
            <Route path="/explorar/:city" element={null} />
            {/* The legacy "Planes" section was removed: these URLs must answer 404 (no redirect). */}
            <Route path="/planes" element={<NotFoundView />} />
            <Route path="/planes/*" element={<NotFoundView />} />

            {/* Revista vive fuera de <Routes> (keep-alive); estas rutas solo evitan que el "*" de abajo redirija a "/". */}
            <Route path="/mis-planes" element={null} />
            <Route path="/revista/*" element={null} />
            <Route path="/experiencias/*" element={null} />

            {/* El detalle de un negocio abierto desde el detalle de un
                evento lleva el evento como fondo (background): sin estas
                rutas el "*" de abajo redirigía a "/" y la ficha del
                negocio se cerraba sola (dic 2026, Posada Puerta Negra:
                al tocar «Ofrecido por» se abría el muro «¡Buen día!
                CityMap» y solo dejaba elegir ciudad). Igual que Revista:
                solo evitan la redirección; el modal del evento no se
                pinta aquí, vive en App.jsx. También cubre el enlace
                frío del evento (sin fondo): antes el "*" lo mandaba a
                "/" y se veía un flash del muro al abrirlo. */}
            <Route path="/evento/:city/:slug" element={null} />
            <Route path="/evento/:slug" element={null} />

            <Route path="/favoritos" element={<FavsView />} />
            <Route path="/login" element={<AppLoginView T={T} dark={dark} navigate={navigate} />} />
            <Route path="/cuenta" element={<AccountView
              user={user} authChecked={authChecked} profile={profile} isAdmin={isAdmin} T={T} dark={dark} setDark={setDark}
              favIds={favIds} reviews={reviews} wallet={wallet} coupons={coupons} claimedCoupons={claimedCoupons}
              biz={mapPins} myBizList={myBizList}
              setShowAdmin={setShowAdmin} onPreloadAdmin={onPreloadAdmin}
              setShowAuth={setShowAuth} setAuthMode={setAuthMode}
              setEditBizId={setEditBizId} setAddBizForm={setAddBizForm}
              setShowAddBiz={setShowAddBiz} setOwnerView={setOwnerView}
              setSelected={setSelected} navigate={navigate}
              doSignOut={doSignOut} toast$={toast$} viewStyle={viewStyle}
              setUser={setUser} setStoreAdminBiz={setStoreAdminBiz}
            />} />

            <Route path="/itinerarios" element={<ItinerariesList T={T} dark={dark} navigate={navigate} />} />
            <Route path="/itinerario/:id" element={<ItineraryDetail T={T} dark={dark} navigate={navigate} id={pathname.split('/itinerario/')[1]} userCoords={userCoords} />} />
            <Route path="/plan/:token" element={<ItineraryDetail T={T} dark={dark} navigate={navigate} token={pathname.split('/plan/')[1]} userCoords={userCoords} />} />

            <Route path="/about" element={<About T={T} onBack={() => { if (window.history.length > 1) window.history.back(); else navigate("home"); }} />} />
            <Route path="/privacy" element={<Privacy T={T} onBack={() => { if (window.history.length > 1) window.history.back(); else navigate("home"); }} />} />
            <Route path="/terms" element={<Terms T={T} onBack={() => { if (window.history.length > 1) window.history.back(); else navigate("home"); }} />} />
            <Route path="/admin_notifs" element={<AdminNotifs T={T} onBack={() => { if (window.history.length > 1) window.history.back(); else navigate("home"); }} />} />
            <Route path="/user_notifs" element={<UserNotifs T={T} user={user} onBack={() => { if (window.history.length > 1) window.history.back(); else navigate("home"); }} />} />

            <Route path="/manage/*" element={<OwnerDashboardView />} />
            <Route path="/stats/*" element={<OwnerStatsView />} />
            <Route path="/lealtad/:bizId" element={<LoyaltyCardView T={T} user={user} setShowAuth={setShowAuth} />} />
            <Route path="/wallet" element={<WalletView T={T} dark={dark} user={user} setShowAuth={setShowAuth} />} />
            <Route path="/scan/:memberId" element={<ScanView T={T} dark={dark} user={user} setShowAuth={setShowAuth} />} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes></div>
        )}

      </Suspense>
    </ErrorBoundary>
  );
}
