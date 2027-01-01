import { useState, useEffect, useCallback, useRef, Suspense } from "react";
import { sb, cloudDeleteBatch, cloudListAllFiles } from "../lib/supabase.js";
import { buildEditBizDeepLink, businessNotificationImage, changeRequestTitle, changeRequestBody, eventNotificationImage, experienceNotificationImage, isDuplicateChangeRequest } from "../lib/notifications.js";
import { PLAN_META } from "../lib/constants.js";
import { getThumbUrl, whatsappLink } from "../lib/utils.js";
import Icon from "./ui/Icon.jsx";
import Uploader from "./Uploader.jsx";
import { useGMaps } from "./GMap.jsx";
import { ANALYTICS_PERIODS, activityByBiz, analyticsBuckets, analyticsInPeriod, analyticsPeriodRange, countAnalyticsByType } from "../lib/businessAnalytics.js";
import { isAdminTabReady, missingAdminTables, fetchAnalyticsPages, resolveAdminTab } from "../lib/adminLoad.js";
import { lazyWithTimeout } from "../lib/lazyWithTimeout.js";
import ErrorBoundary from "./ErrorBoundary.jsx";

// Select ligero para la lista de experiencias del Admin (optimización
// Admin 24 nov 2026, PR #465): solo lo que lee la lista (título, galería,
// precio, estado, ciudad, tipo, tema, fecha). Medido: 666 KB con select=*
// → ~66 KB. La ficha completa se pide al abrir el formulario de edición
// (AdminExperiencesTab): el formulario guarda TODOS los campos y abrirlo
// con la fila ligera borraría descripción, FAQ e includes.
const ADMIN_EXPERIENCES_LIST_SELECT = "id,slug,title,city_slug,price,gallery,activity_type,theme,status,active,created_at";

// La actividad del Admin trae solo los últimos 90 días por defecto
// (optimización Admin 24 nov 2026, PR #465): 7.948 filas (~144 KB) →
// 3.530 filas (~26 KB). Cubre los periodos 7/30/90 días, «Este mes» y
// «Mes anterior». «Todo el tiempo» se pide aparte con load("analytics-all").
const ADMIN_ANALYTICS_DAYS = 90;

// Medianoche local de hace ADMIN_ANALYTICS_DAYS días, en ISO: el mismo
// corte que analyticsInPeriod usa en cliente para el periodo de 90 días.
function adminAnalyticsSince() {
  const d = new Date();
  d.setDate(d.getDate() - ADMIN_ANALYTICS_DAYS);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}


// ─── ANALYTICS MINI CARD ──────────────────────────────────────────────────────

function MetricCard({ label, value, icon, color, T }) {
  // Vive dentro de tarjetas blancas fijas sobre la cáscara clara del admin.
  const LT = T.dark ? { white: "#FFFFFF", sub: "#71717A", text: "#18181B", shadow: "0 2px 8px rgba(0,0,0,.05)" } : T;
  return <div style={{ background: LT.white, borderRadius: 14, padding: "14px 16px", boxShadow: LT.shadow, flex: 1, minWidth: 0 }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}><span className="text-xs" style={{ fontWeight: 700, color: LT.sub, textTransform: "uppercase", letterSpacing: .6 }}>{label}</span><div style={{ width: 30, height: 30, borderRadius: 8, background: color + "22", display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={14} color={color} /></div></div><div className="text-2xl" style={{ fontWeight: 800, color: LT.text }}>{value}</div></div>;
}




// ─────────────────────────────────────────────────────────────────────────────
//  ADMIN PANEL — TOTAL
// ─────────────────────────────────────────────────────────────────────────────
// Pestañas con lazyWithTimeout, como el resto de la app (14 dic 2026,
// Jonathan: «Quise entrar a mi actividad y no entra»): eran el único
// lazy() pelado de las secciones. Un import() colgado al reanudar iOS
// dejaba la pestaña en blanco para siempre (Suspense fallback null) y
// uno fallido tras un despliegue quedaba rechazado para siempre en
// React.lazy, así que cada toque a Actividad volvía a tirar
// el mismo error y el boundary global remontaba toda la app. Con
// timeout + reintentos el fallo se limpia y el boundary local de
// abajo muestra Reintentar sin tumbar el panel.
const AdminDashboardTab = lazyWithTimeout(() => import('./admin/AdminDashboardTab.jsx'));
const AdminBizTab = lazyWithTimeout(() => import('./admin/AdminBizTab.jsx'));
const AdminEventsTab = lazyWithTimeout(() => import('./admin/AdminEventsTab.jsx'));
const AdminExperiencesTab = lazyWithTimeout(() => import('./admin/AdminExperiencesTab.jsx'));
const AdminPromosTab = lazyWithTimeout(() => import('./admin/AdminPromosTab.jsx'));
const AdminCouponsTab = lazyWithTimeout(() => import('./admin/AdminCouponsTab.jsx'));
const AdminRafflesTab = lazyWithTimeout(() => import('./admin/AdminRafflesTab.jsx'));
const AdminBannersTab = lazyWithTimeout(() => import('./admin/AdminBannersTab.jsx'));
const AdminCitiesTab = lazyWithTimeout(() => import('./admin/AdminCitiesTab.jsx'));
const AdminCategoriesTab = lazyWithTimeout(() => import('./admin/AdminCategoriesTab.jsx'));
const AdminReservationsTab = lazyWithTimeout(() => import('./admin/AdminReservationsTab.jsx'));
const AdminActivityTab = lazyWithTimeout(() => import('./admin/AdminActivityTab.jsx'));
const AdminSiteAnalyticsTab = lazyWithTimeout(() => import('./admin/AdminSiteAnalyticsTab.jsx'));
const AdminWelcomeTab = lazyWithTimeout(() => import('./admin/AdminWelcomeTab.jsx'));

// Precarga al tocar (pointerdown), antes del click, igual que la
// barra inferior con las secciones principales: el chunk de la
// pestaña empieza a bajar con el dedo puesto y el toque ya no
// depende de un import() frío. Pendientes/Multimedia/Push viven en
// este archivo y no necesitan precarga.
const ADMIN_TAB_PRELOAD = {
  welcome: AdminWelcomeTab,
  dashboard: AdminDashboardTab,
  biz: AdminBizTab,
  events: AdminEventsTab,
  experiences: AdminExperiencesTab,
  promos: AdminPromosTab,
  coupons: AdminCouponsTab,
  raffles: AdminRafflesTab,
  banners: AdminBannersTab,
  cities: AdminCitiesTab,
  categories: AdminCategoriesTab,
  reservations: AdminReservationsTab,
  activity: AdminActivityTab,
};
// Actividad fusionada (14 dic 2026): la sección trae visitas arriba
// y negocios abajo, dos chunks lazy. Al tocar la pestaña (o el
// acceso de Inicio) se precargan AMBOS en paralelo, antes del
// click; los datos no se piden hasta entrar a la sección. El id
// viejo "site-analytics" redirige aquí (resolveAdminTab).
const preloadAdminTab = (id) => {
  if (resolveAdminTab(id) === "activity") {
    AdminSiteAnalyticsTab.preload?.();
    AdminActivityTab.preload?.();
    return;
  }
  ADMIN_TAB_PRELOAD[id]?.preload?.();
};

// Esqueleto visible mientras baja el chunk de la pestaña (antes
// fallback null: el toque a Actividad dejaba el cuerpo en
// blanco y parecía que no entraba). El mismo de la carga de tablas.
function AdminTabSkeleton() {
  return <div style={{ display: "flex", flexDirection: "column", gap: 12 }} aria-label="Cargando pestaña">{[1, 2, 3].map(i => <div key={i} style={{ background: "#fff", borderRadius: 12, height: 70, boxShadow: "0 2px 8px rgba(0,0,0,.05)" }} />)}</div>;
}

function AdminPanel({ onClose, onToast, onOpenStoreAdmin, T }) {
  // Cáscara clara fija (#F7F8F6): en oscuro esta sección se queda en paleta clara
  // local para no mezclar texto claro (T.text/T.sub) sobre fondo claro.
  const LT = T.dark ? { text: "#18181B", sub: "#71717A", border: "#E4E4E7", white: "#FFFFFF", bg: "#F4F4F5", green: "#18181B", shadow: "0 2px 8px rgba(0,0,0,.05)" } : T;
  const [tab, setTabState] = useState("welcome");
  // Todo cambio de pestaña pasa por el alias: un enlace interno
  // viejo a "site-analytics" (Visitas) cae en Actividad fusionada.
  const setTab = useCallback((id) => setTabState(resolveAdminTab(id)), []);
  const [data, setData] = useState({ biz: [], events: [], experiences: [], promos: [], coupons: [], raffles: [], banners: [], cities: [], categories: [], city_categories: [], analytics: [], reservations: [], claims: [] });
  // Carga progresiva (13 dic 2026, «tardó muchísimo» al entrar): qué
  // tablas ya llegaron y se publicaron. Cada pestaña espera solo las
  // suyas (lib/adminLoad.js); Inicio no espera ninguna.
  const [loadedTables, setLoadedTables] = useState(() => new Set());
  const [dashCityFilter, setDashCityFilter] = useState("all");
  const [dashAnalyticsPeriod, setDashAnalyticsPeriod] = useState("all"); // resumen: todo el tiempo por defecto
  const [analyticsTarget, setAnalyticsTarget] = useState(null);
  const [analyticsPeriod, setAnalyticsPeriod] = useState("7"); // detalle de actividad: 7 días por defecto
  // Al abrir el detalle de un negocio el periodo vuelve a 7 días.
  // Pestaña a la que vuelve la X del detalle (Negocios por defecto; la
  // Actividad pone "activity" al abrirlo desde una fila).
  const [analyticsBackTab, setAnalyticsBackTab] = useState("biz");
  const openAnalytics = (id, backTab = "biz") => { setAnalyticsTarget(id); setAnalyticsPeriod("7"); setAnalyticsBackTab(backTab); };
  const gok = useGMaps();

  const parseJSON = (val) => {
    if (typeof val === 'string') {
      try { return JSON.parse(val); } catch(e) { return {}; }
    }
    return val || {};
  };

  // «Todo el tiempo» ya descargado: no se vuelve a pedir.
  const analyticsFullRef = useRef(false);
  // Tablas ya pedidas en esta sesión del panel (14 dic 2026): cada
  // pestaña pide solo las suyas al abrirse y no se repiten al
  // volver. Abrir el Admin en Inicio ya no descarga las 13 tablas.
  const requestedTablesRef = useRef(new Set());
  // Tablas con descarga en vuelo (14 dic 2026, auditoría): Panel
  // disparaba analytics-all dos veces a la vez (el efecto por
  // pestaña vía missingAdminTables y el efecto de dashboard), y
  // analyticsFullRef solo se marca al TERMINAR, así que la historia
  // completa de actividad se descargaba duplicada. load() marca en
  // vuelo de forma síncrona, antes de esperar el token, y una tabla
  // en vuelo no se vuelve a pedir; la recarga tras editar sigue
  // funcionando porque al terminar se libera.
  const inFlightTablesRef = useRef(new Map()); // tabla -> promesa en vuelo

  // Actividad paginada por offset de PostgREST, 1000 por página, en
  // paralelo especulativo (13 dic 2026): en serie eran 4+ rondas
  // secuenciales solo para esta tabla y frenaban todo el Admin.
  // `since` null = toda la historia.
  const loadAnalyticsPage = async (since) => fetchAnalyticsPages((offset, limit) =>
    sb.get("analytics", `?select=event_type,city_slug,biz_id,created_at,id${since ? `&created_at=gte.${since}` : ""}&order=created_at.asc,id.asc&limit=${limit}&offset=${offset}`));

  // Carga UNA tabla y devuelve el parche para `data` (la clave es la de
  // `data`, no la de la tabla: businesses → biz, business_claims → claims).
  const loadTable = async (table) => {
    switch (table) {
      case "businesses": {
        const [allLite, pendingFull] = await Promise.all([
          sb.getAll("businesses", "?select=id,name,status,city_slug,plan,photos,menu_pdf_url,logo_url,banner_url,owner_id,slug,booking_config,social_links,schedule,blocked_slots&order=id.asc"),
          sb.getAll("businesses", "?status=in.(pending,needs_changes)&order=id.asc")
        ]);
        const pendingMap = {};
        pendingFull.forEach(b => pendingMap[b.id] = b);
        const parsedBiz = allLite.map(b => pendingMap[b.id] || b).map(biz => ({
          ...biz,
          schedule: parseJSON(biz.schedule),
          social_links: parseJSON(biz.social_links),
          booking_config: parseJSON(biz.booking_config),
          blocked_slots: parseJSON(biz.blocked_slots),
          photos: parseJSON(biz.photos)
        }));
        return { biz: parsedBiz };
      }
      case "events":
        return { events: await sb.getAll("events", "?order=created_at.desc,id.asc") };
      case "experiences":
        return { experiences: await sb.getAll("experiences", `?select=${ADMIN_EXPERIENCES_LIST_SELECT}&order=created_at.desc,id.asc`).catch(() => []) };
      case "promos":
        return { promos: await sb.getAll("promos", "?order=created_at.desc,id.asc") };
      case "coupons":
        return { coupons: await sb.getAll("coupons", "?order=created_at.desc,id.asc") };
      case "banners":
        return { banners: await sb.getAll("banners", "?order=sort_order.asc,id.asc") };
      case "cities":
        return { cities: await sb.getAll("cities", "?order=name.asc,id.asc") };
      case "categories":
        return { categories: await sb.getAll("categories", "?order=sort_order.asc,slug.asc") };
      case "city_categories":
        return { city_categories: await sb.getAll("city_categories", "?order=city_slug.asc,category_slug.asc").catch(() => []) };
      case "analytics":
        return { analytics: await loadAnalyticsPage(adminAnalyticsSince()) };
      case "analytics-all": {
        if (analyticsFullRef.current) return {};
        const all = await loadAnalyticsPage(null);
        analyticsFullRef.current = true;
        return { analytics: all };
      }
      case "reservations":
        return { reservations: await sb.get("reservations", "?order=created_at.desc&limit=200") };
      case "business_claims":
        return { claims: await sb.getAll("business_claims", "?status=eq.pending&order=id.asc") };
      case "raffles":
        return { raffles: await sb.getAll("raffles", "?order=created_at.desc,id.asc").catch(() => []) };
      default:
        return {};
    }
  };

  const load = useCallback(async (table) => {
    // Dedupe en vuelo, síncrono antes de cualquier await: dos
    // efectos que piden la misma tabla en el mismo tick (Panel:
    // missingAdminTables + efecto dashboard, ambos analytics-all)
    // comparten una sola descarga.
    const requestedNow = table
      ? (Array.isArray(table) ? table : [table])
      : ["businesses", "events", "experiences", "promos", "coupons",
        "banners", "cities", "categories", "city_categories",
        "analytics", "reservations", "business_claims", "raffles"];
    const tablesToLoad = requestedNow.filter((t) => !inFlightTablesRef.current.has(t));
    if (tablesToLoad.length === 0) {
      // Ya viene en vuelo: esperar esa misma descarga en vez de
      // duplicarla (una recarga tras editar no se queda sin datos).
      await Promise.all(requestedNow.map((t) => inFlightTablesRef.current.get(t)));
      return;
    }
    const releaseInFlight = [];
    tablesToLoad.forEach((t) => {
      let resolveInFlight;
      inFlightTablesRef.current.set(t, new Promise((resolve) => { resolveInFlight = resolve; }));
      releaseInFlight.push(() => { inFlightTablesRef.current.delete(t); resolveInFlight(); });
    });
    try {
      // Token vigente antes de la oleada (13 dic 2026): con la app
      // viva horas sin recargar (#715/#718/#732) el access_token
      // vence y PostgREST responde 401 a todo el Promise.all: el
      // Admin se quedaba en blanco sin datos. Si el refresco falla
      // de forma transitoria se pide igual (y el catch avisa).
      await sb.ensureFreshSession().catch(() => false);
      // Recarga por tabla (optimización Admin 24 nov 2026, PR #465): tras
      // editar solo se vuelve a pedir la tabla editada, no todo el Admin
      // (~1 MB por edición). Sin argumento (montaje) se pide todo como
      // antes. Acepta una tabla o un arreglo (aprobar un reclamo toca
      // businesses y business_claims).
      // Carga progresiva (13 dic 2026): cada tabla se publica en
      // cuanto llega y se marca cargada; la pestaña que solo lee esa
      // tabla ya pinta sin esperar a la más lenta (la actividad).
      // Antes un solo Promise.all dejaba el Admin en esqueleto hasta
      // la última de las 13 tablas, aunque Inicio no lee ni un dato.
      const publishTable = async (t) => {
        requestedTablesRef.current.add(t);
        requestedTablesRef.current.add(t === "analytics-all" ? "analytics" : t);
        const patch = await loadTable(t);
        if (Object.keys(patch).length) setData(prev => ({ ...prev, ...patch }));
        const loadedKey = t === "analytics-all" ? "analytics" : t;
        setLoadedTables(prev => (prev.has(loadedKey) ? prev : new Set(prev).add(loadedKey)));
      };
      if (table) {
        // Un fallo en una tabla marca esa tabla cargada (su pestaña
        // pinta con lo que haya) y avisa una vez; las demás siguen.
        // Pero NO queda como pedida (14 dic 2026): antes un fallo
        // transitorio dejaba la pestaña vacía toda la sesión del
        // panel, porque missingAdminTables ya no la volvía a pedir.
        // Al salir y volver a la pestaña se reintenta sola.
        let toasted = false;
        await Promise.all(tablesToLoad.map(async (t) => {
          try {
            await publishTable(t);
          } catch (e) {
            requestedTablesRef.current.delete(t);
            requestedTablesRef.current.delete(t === "analytics-all" ? "analytics" : t);
            const loadedKey = t === "analytics-all" ? "analytics" : t;
            setLoadedTables(prev => (prev.has(loadedKey) ? prev : new Set(prev).add(loadedKey)));
            if (!toasted) { toasted = true; onToast("Error cargando datos"); }
          }
        }));
        return;
      }
      // mercadolibre_products se pedía y se descartaba (no iba a `data`):
      // ya no se pide.
      // Un fallo en una tabla ya no tumba las demás: se avisa una vez,
      // esa tabla se marca cargada (su pestaña pinta con lo que haya,
      // como antes pintaba todo vacío) y el resto sigue llegando.
      let toasted = false;
      await Promise.all(tablesToLoad.map(async (t) => {
        try {
          await publishTable(t);
        } catch (e) {
          requestedTablesRef.current.delete(t);
          setLoadedTables(prev => (prev.has(t) ? prev : new Set(prev).add(t)));
          if (!toasted) { toasted = true; onToast("Error cargando datos"); }
        }
      }));
    } catch (e) {
      onToast("Error cargando datos");
    } finally {
      releaseInFlight.forEach((release) => release());
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Carga por pestaña (14 dic 2026): al abrir una pestaña se piden
  // solo las tablas que lee y que aún no se han pedido en esta
  // sesión del panel. Inicio/Push: cero consultas. Antes el montaje
  // descargaba las 13 tablas aunque no se abriera ninguna pestaña
  // de datos (277 KB en el cable + actividad paginada, medido el
  // 13 dic), y en gama baja eso se sentía en toda la app.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    const missing = missingAdminTables(tab, requestedTablesRef.current);
    if (missing.length) load(missing);
  }, [tab]);

  // «Todo el tiempo» (detalle de actividad) pide la historia completa una
  // sola vez; los demás periodos ya vienen con los 90 días.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (analyticsPeriod === "all") load("analytics-all");
  }, [analyticsPeriod]);

  // El Resumen general muestra todo el tiempo por defecto: la primera vez
  // que se abre el Panel se pide la historia completa (una sola vez, por
  // analyticsFullRef; missingAdminTables ya la pide como analytics-all
  // sin descargar antes los 90 días, y este efecto cubre el caso de
  // haber pasado primero por Actividad). Con los datos completos, los
  // periodos del resumen se filtran en cliente con analyticsInPeriod.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (tab === "dashboard" && !analyticsFullRef.current) load("analytics-all");
  }, [tab]);

  // ─ Dashboard stats ─
  const dashBiz = dashCityFilter === "all" ? data.biz : data.biz.filter(b => b.city_slug === "all" || (b.city_slug && b.city_slug.split(",").includes(dashCityFilter)));
  const dashEv = dashCityFilter === "all" ? data.events : data.events.filter(ev => ev.city_slug === "all" || (ev.city_slug && ev.city_slug.split(",").includes(dashCityFilter)));
  const dashAn = dashCityFilter === "all" ? data.analytics : data.analytics.filter(a => a.city_slug === "all" || (a.city_slug && a.city_slug.split(",").includes(dashCityFilter)));
  const stats = { total: dashBiz.filter(b => b.status !== "pending" && b.status !== "needs_changes").length, approved: dashBiz.filter(b => b.status === "approved").length, pending: dashBiz.filter(b => b.status === "pending" || b.status === "needs_changes").length + dashEv.filter(ev => ev.status === "pending").length, views: dashAn.filter(a => a.event_type === "view").length, whatsapp: dashAn.filter(a => a.event_type === "whatsapp").length, phone: dashAn.filter(a => a.event_type === "phone").length, website: dashAn.filter(a => a.event_type === "website").length, maps: dashAn.filter(a => a.event_type === "maps").length };

  const TABS = [["welcome", "🏠 Inicio"], ["dashboard", "Panel"], ["biz", "Negocios"], ["pending", "Pendientes"], ["media", "Multimedia"], ["events", "Eventos"], ["experiences", "Experiencias"], ["promos", "Promos"], ["coupons", "Cupones"], ["raffles", "Sorteos"], ["banners", "Banners"], ["cities", "Ciudades"], ["categories", "Categorías"], ["reservations", "Reservas"], ["activity", "📊 Actividad"], ["push", "Push"]];



  const approveBiz = async (id) => { 
    await sb.patch("businesses", id, { status: "approved" }); 
    const b = data.biz.find(x => x.id === id);
    const targetUserId = b?.owner_id || b?.user_id;
    if (targetUserId) await sb.notify(targetUserId, "¡Negocio aprobado!", `Tu negocio ${b.name} ya es público.`, "approval", null, businessNotificationImage(b));
    onToast("Negocio aprobado ✓"); 
    await load("businesses"); 
  };
  const rejectBiz = async (id) => { if (!window.confirm("¿Estás seguro de que deseas rechazar y eliminar este negocio por completo?")) return; const b = data.biz.find(x => x.id === id); if (b) { const paths = [b.logo_url, b.menu_pdf_url, ...(b.photos || []).map(p => p.url)].filter(Boolean); await cloudDeleteBatch(paths); } await sb.del("businesses", id); onToast("Negocio eliminado"); await load("businesses"); };

  // Pedir cambios al dueño: el botón se bloquea mientras se envía (sin
  // eso un doble clic creaba dos notificaciones idénticas) y no se vuelve
  // a avisar si ya hay una igual sin leer. La notificación lleva el
  // enlace profundo a la edición del negocio en /cuenta.
  const [requestingChangesId, setRequestingChangesId] = useState(null);
  const requestBizChanges = async (b) => {
    if (requestingChangesId) return;
    setRequestingChangesId(b.id);
    try {
      const note = document.getElementById(`note-${b.id}`)?.value || "";
      await sb.patch("businesses", b.id, { status: "needs_changes", admin_notes: note });
      const targetUserId = b.owner_id || b.user_id;
      if (targetUserId) {
        let dup = false;
        try {
          const existing = await sb.get("notifications", `?user_id=eq.${targetUserId}&read=eq.false&select=title,body`);
          dup = isDuplicateChangeRequest(existing, b.name);
        } catch { dup = false; /* si no se puede leer, se avisa igual */ }
        if (!dup) await sb.notify(targetUserId, changeRequestTitle(), changeRequestBody(b.name), "alert", buildEditBizDeepLink(b.id), businessNotificationImage(b));
      }
      onToast("Enviado");
      await load("businesses");
    } finally {
      setRequestingChangesId(null);
    }
  };

  // Photo management for a business
  const [mediaTarget, setMediaTarget] = useState(null);
  const addPhoto = async (url) => { const b = data.biz.find(x => x.id === mediaTarget); const photos = [...(b.photos || []), { url, label: "Foto" }]; await sb.patch("businesses", mediaTarget, { photos }); onToast("Foto añadida ✓"); await load("businesses"); };
  const removePhoto = async (bizId, idx) => { const b = data.biz.find(x => x.id === bizId); const photos = b.photos.filter((_, i) => i !== idx); await sb.patch("businesses", bizId, { photos }); onToast("Foto eliminada"); await load("businesses"); };
  const movePhoto = async (bizId, from, to) => { const b = data.biz.find(x => x.id === bizId); const photos = [...b.photos]; const [moved] = photos.splice(from, 1); photos.splice(to, 0, moved); await sb.patch("businesses", bizId, { photos }); await load("businesses"); };
  const uploadPDF = async (url, bizId) => { await sb.patch("businesses", bizId, { menu_pdf_url: url }); onToast("Menú PDF actualizado ✓"); await load("businesses"); };
  const removePDF = async (bizId) => { await sb.patch("businesses", bizId, { menu_pdf_url: null }); onToast("PDF eliminado"); await load("businesses"); };

  // Esqueleto solo si a ESTA pestaña aún le faltan tablas (carga
  // progresiva): Inicio entra al instante y una recarga tras editar
  // ya no blanquea el panel entero mientras vuelve su tabla.
  // Esqueleto mientras falten tablas de ESTA pestaña, sin depender
  // del flag global de carga: al cambiar de pestaña el primer
  // render ya sabe que faltan datos y no pinta la pestaña vacía un
  // instante antes de que el efecto dispare la petición.
  const tabLoading = !isAdminTabReady(tab, loadedTables);
  // Actividad fusionada: las visitas de arriba no esperan las tablas
  // de negocios (piden sus filas al montarse, como en su pestaña
  // vieja); solo el bloque de negocios de abajo muestra esqueleto
  // mientras llegan businesses + analytics.
  const showTabSkeleton = tabLoading && tab !== "activity";

  return <div data-cg-admin="1" style={{ position: "fixed", inset: 0, background: "#F7F8F6", zIndex: 9999, display: "flex", flexDirection: "column", fontFamily: "'DM Sans',system-ui,sans-serif", overflowY: "auto" }}>
    <div style={{ background: "linear-gradient(135deg, #111827 0%, #000000 100%)", padding: "52px 16px 0", flexShrink: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div><div className="text-xs" style={{ color: "rgba(255, 255, 255, .55)", fontWeight: 700, textTransform: "uppercase", letterSpacing: 1.2 }}>Panel Total</div><h2 className="text-xl" style={{ fontWeight: 800, color: "#fff", marginTop: 2, display: "flex", alignItems: "center", gap: 8 }}><Icon name="db" size={18} color="#fff" /> Administración</h2></div>
        <button className="text-sm" onClick={onClose} style={{ background: "rgba(255, 255, 255, .12)", border: "1px solid rgba(255, 255, 255, .2)", borderRadius: 10, padding: "8px 14px", color: "#fff", fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>✕ Salir</button>
      </div>
      {/* Scrollable tab bar */}
      <div style={{ display: "flex", gap: 0, overflowX: "auto", paddingBottom: 0 }}>
        {TABS.map(([id, lbl]) => <button key={id} onPointerDown={() => preloadAdminTab(id)} onClick={() => { setTab(id); setMediaTarget(null); }} style={{ padding: "10px 14px", border: "none", cursor: "pointer", fontWeight: 700, fontSize: 12, background: "transparent", color: tab === id ? "#fff" : "rgba(255,255,255,.5)", borderBottom: `2px solid ${tab === id ? "#fff" : "transparent"}`, whiteSpace: "nowrap", fontFamily: "inherit", flexShrink: 0 }}>{lbl}</button>)}
      </div>
    </div>

    <div style={{ flex: 1, overflowY: "auto", padding: "20px 16px 80px" }}>
      {showTabSkeleton && <AdminTabSkeleton />}
      {!showTabSkeleton && <ErrorBoundary resetKey={tab} autoRetry={false}>

        {/* ─ WELCOME ─ */}
        {tab === "welcome" && (
          <Suspense fallback={<AdminTabSkeleton />}>
            <AdminWelcomeTab setTab={setTab} onPreloadTab={preloadAdminTab} T={T} />
          </Suspense>
        )}

        {/* ─ DASHBOARD ─ */}
        {tab === "dashboard" && (
          <Suspense fallback={<AdminTabSkeleton />}>
            <AdminDashboardTab data={data} dashCityFilter={dashCityFilter} setDashCityFilter={setDashCityFilter} dashAnalyticsPeriod={dashAnalyticsPeriod} setDashAnalyticsPeriod={setDashAnalyticsPeriod} T={T} onToast={onToast} cloudListAllFiles={cloudListAllFiles} cloudDeleteBatch={cloudDeleteBatch} sb={sb} />
          </Suspense>
        )}

        {/* ─ NEGOCIOS ─ */}
        {tab === "biz" && (
          <Suspense fallback={<AdminTabSkeleton />}>
            <AdminBizTab
              data={data}
              setAnalyticsTarget={openAnalytics}
              setTab={setTab}
              setMediaTarget={setMediaTarget}
              onOpenStoreAdmin={onOpenStoreAdmin}
              onToast={onToast}
              T={T}
            />
          </Suspense>
        )}

        {/* ─ PENDIENTES ─ */}
        {tab === "pending" && <div>
          <p className="text-lg" style={{ fontFamily: "var(--heading)", color: "#18181B", marginBottom: 14 }}>Solicitudes pendientes</p>
          {(() => {
            const claims = data.claims || [];
            
            if (data.biz.filter(b => b.status === "pending" || b.status === "needs_changes").length === 0 && data.events.filter(ev => ev.status === "pending").length === 0 && claims.length === 0) {
              return <div style={{ textAlign: "center", padding: "40px 0", color: "#71717A" }}><Icon name="check_sq" size={36} color="#E4E4E7" /><p style={{ marginTop: 12, fontWeight: 600 }}>Todo al día</p></div>;
            }

            return <>
              {claims.length > 0 && <div className="text-sm" style={{ fontWeight: 800, color: "#71717A", marginBottom: 10, marginTop: 10, textTransform: "uppercase", letterSpacing: 1 }}>Reclamos Pendientes</div>}
              {claims.map(claim => {
                const b = data.biz.find(x => x.id === claim.business_id);
                const bizName = b ? b.name : "Negocio Desconocido";
                return <div key={claim.id} style={{ background: LT.white, borderRadius: 14, padding: "14px", marginBottom: 12, boxShadow: LT.shadow, border: `1px solid ${LT.border}` }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                    <div className="text-base" style={{ fontWeight: 800, color: LT.text }}>Reclamo de {bizName}</div>
                    <span className="text-micro" style={{ background: LT.bg, color: LT.text, border: `1px solid ${LT.border}`, borderRadius: 20, padding: "3px 10px", fontWeight: 800 }}>Por revisar</span>
                  </div>
                  <div className="text-sm" style={{ color: LT.sub, marginBottom: 4 }}><strong>Email:</strong> {claim.email}</div>
                  <div className="text-sm" style={{ color: LT.sub, marginBottom: 4 }}><strong>Teléfono:</strong> {claim.phone}</div>
                  <div className="text-sm" style={{ color: LT.sub, marginBottom: 12 }}><strong>Rol:</strong> {claim.role}</div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button onClick={async () => { 
                      await sb.patch("businesses", claim.business_id, { owner_id: claim.user_id }); 
                      await sb.patch("business_claims", claim.id, { status: "approved" }); 
                      const b = data.biz.find(x => x.id === claim.business_id);
                      await sb.notify(claim.user_id, "Reclamo aprobado", `Eres el administrador oficial de ${b ? b.name : 'tu negocio'}.`, "approval", null, businessNotificationImage(b));
                      onToast("Reclamo aprobado ✓"); 
                      await load(["business_claims", "businesses"]); 
                    }} style={{ flex: 1, padding: "9px 0", background: LT.text, border: "none", borderRadius: 10, fontWeight: 800, fontSize: 12, color: LT.bg, cursor: "pointer", fontFamily: "inherit" }}>Aprobar Reclamo</button>
                    <button onClick={async () => { await sb.patch("business_claims", claim.id, { status: "rejected" }); onToast("Reclamo rechazado"); await load("business_claims"); }} style={{ flex: 1, padding: "9px 0", background: "transparent", border: `1px solid ${LT.border}`, borderRadius: 10, fontWeight: 800, fontSize: 12, color: LT.sub, cursor: "pointer", fontFamily: "inherit" }}>Rechazar</button>
                  </div>
                </div>
              })}
            </>;
          })()}
          {data.biz.some(b => b.status === "pending" || b.status === "needs_changes") && <div className="text-sm" style={{ fontWeight: 800, color: "#71717A", marginBottom: 10, marginTop: 10, textTransform: "uppercase", letterSpacing: 1 }}>Negocios</div>}
          {data.biz.filter(b => b.status === "pending" || b.status === "needs_changes").map(b => <div key={b.id} style={{ background: "#fff", borderRadius: 14, padding: "14px", marginBottom: 12, boxShadow: "0 2px 8px rgba(0,0,0,.05)" }}>
            <div style={{ display: "flex", gap: 12, alignItems: "flex-start", marginBottom: 10 }}>
              <div style={{ width: 52, height: 52, borderRadius: 12, overflow: "hidden", flexShrink: 0, background: "#F7F8F6" }}>{b.photos?.[0]?.url ? <img src={getThumbUrl(b.photos[0].url, 120, 120)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" /> : <Icon name="store" size={20} color="#71717A" />}</div>
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div className="text-base" style={{ fontWeight: 700, color: "#18181B" }}>{b.name}</div>
                  <span className="text-micro" style={{ background: LT.bg, color: LT.text, border: `1px solid ${LT.border}`, borderRadius: 20, padding: "3px 10px", fontWeight: 800, flexShrink: 0, marginLeft: 6 }}>{b.status === "needs_changes" ? "Requiere cambios" : "Pendiente"}</span>
                </div>
                <div className="text-xs" style={{ color: "#71717A", marginTop: 2 }}>{b.type || b.category} · {b.address}</div>
                {b.phone && <div className="text-xs" style={{ color: "#71717A" }}>Tel: {b.phone}</div>}
                {/* WhatsApp siempre que exista, aunque no haya teléfono
                (25 nov 2026: antes solo se veía si había Tel, y las dos
                solicitudes pendientes no tenían WhatsApp). Enlace directo
                para escribirle al propietario. */}
                {b.whatsapp && <div className="text-xs" style={{ color: "#71717A" }}>WhatsApp: <a href={whatsappLink(b.whatsapp)} target="_blank" rel="noreferrer" style={{ color: "#18181B", fontWeight: 700 }}>{b.whatsapp}</a></div>}
                {b.description && <div className="text-xs" style={{ color: "#71717A", marginTop: 4, lineHeight: 1.4 }}>{b.description}</div>}
                {(b.facebook || b.instagram || b.tiktok) && <div className="text-xs" style={{ color: "#71717A", marginTop: 4 }}>{[b.facebook && "FB", b.instagram && "IG", b.tiktok && "TK"].filter(Boolean).join(" · ")}</div>}
              </div>
            </div>
            {b.admin_notes && <div className="text-xs" style={{ background: LT.bg, borderRadius: 8, padding: "8px 10px", color: LT.sub, marginBottom: 8, borderLeft: `3px solid ${LT.border}` }}>Nota anterior: {b.admin_notes}</div>}
            <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
              <button onClick={() => approveBiz(b.id)} style={{ flex: 1, padding: "9px 0", background: LT.text, border: "none", borderRadius: 10, fontWeight: 800, fontSize: 12, color: LT.bg, cursor: "pointer", fontFamily: "inherit" }}>Aprobar</button>
              <button onClick={() => rejectBiz(b.id)} style={{ flex: 1, padding: "9px 0", background: "transparent", border: `1px solid ${LT.border}`, borderRadius: 10, fontWeight: 800, fontSize: 12, color: LT.sub, cursor: "pointer", fontFamily: "inherit" }}>Rechazar</button>
              <button onClick={() => setTab("biz")} style={{ padding: "9px 12px", background: "transparent", border: `1px solid ${LT.border}`, borderRadius: 10, cursor: "pointer" }}><Icon name="edit" size={13} color={LT.text} /></button>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <input className="text-xs" placeholder="Comentario para el propietario..." style={{ flex: 1, padding: "9px 12px", border: `1px solid ${LT.border}`, borderRadius: 10, color: LT.text, background: "transparent", fontFamily: "inherit" }} id={`note-${b.id}`} defaultValue={b.admin_notes || ""} />
              <button onClick={() => requestBizChanges(b)} disabled={requestingChangesId === b.id} style={{ padding: "9px 12px", background: "transparent", border: `1px solid ${LT.border}`, borderRadius: 10, fontSize: 12, fontWeight: 800, color: LT.text, cursor: requestingChangesId === b.id ? "wait" : "pointer", fontFamily: "inherit", whiteSpace: "nowrap", opacity: requestingChangesId === b.id ? 0.5 : 1 }}>{requestingChangesId === b.id ? "Enviando..." : "Pedir cambios"}</button>
            </div>
          </div>)}

          {data.events.some(ev => ev.status === "pending") && <div className="text-sm" style={{ fontWeight: 800, color: "#71717A", marginBottom: 10, marginTop: 24, textTransform: "uppercase", letterSpacing: 1 }}>Eventos</div>}
          {data.events.filter(ev => ev.status === "pending").map(ev => {
             return <div key={ev.id} style={{ background: "#fff", borderRadius: 14, padding: "14px", marginBottom: 12, boxShadow: "0 2px 8px rgba(0,0,0,.05)" }}>
              <div style={{ display: "flex", gap: 12, alignItems: "flex-start", marginBottom: 10 }}>
                <div style={{ width: 52, height: 52, borderRadius: 12, overflow: "hidden", flexShrink: 0, background: "#F7F8F6" }}>{(ev.img_url || ev.img) ? <img src={getThumbUrl(ev.img_url || ev.img, 120, 120)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" /> : <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="calendar" size={20} color="#71717A" /></div>}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div className="text-base" style={{ fontWeight: 700, color: "#18181B" }}>{ev.title}</div>
                    <span className="text-micro" style={{ background: LT.bg, color: LT.text, border: `1px solid ${LT.border}`, borderRadius: 20, padding: "3px 10px", fontWeight: 800, flexShrink: 0, marginLeft: 6 }}>Pendiente</span>
                  </div>
                  <div className="text-xs" style={{ color: "#71717A", marginTop: 2 }}>{ev.date}{ev.time && " · " + ev.time}</div>
                  {ev.venue_name && <div className="text-xs" style={{ color: "#71717A" }}>Lugar: {ev.venue_name}</div>}
                  {ev.description && <div className="text-xs" style={{ color: "#71717A", marginTop: 4, lineHeight: 1.4 }}>{ev.description}</div>}
                  {ev.price_type === "paid" && ev.price && <div className="text-xs" style={{ color: "#71717A" }}>Precio: {ev.price}</div>}
                  {ev.price_type === "gratis" && <div className="text-xs" style={{ color: "#71717A" }}>Gratis</div>}
                  {ev.whatsapp && <div className="text-xs" style={{ color: "#71717A" }}>WhatsApp: <a href={whatsappLink(ev.whatsapp)} target="_blank" rel="noreferrer" style={{ color: "#18181B", fontWeight: 700 }}>{ev.whatsapp}</a></div>}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                <button onClick={async () => { 
                  await sb.patch("events", ev.id, { status: "approved", active: true }); 
                  if (ev.user_id) await sb.notify(ev.user_id, "Evento Aprobado", `Tu evento "${ev.title}" ya es público.`, "system", null, eventNotificationImage(ev));
                  onToast("Evento aprobado"); 
                  await load("events"); 
                }} style={{ flex: 1, padding: "9px 0", background: "#DCFCE7", border: "none", borderRadius: 10, fontWeight: 700, fontSize: 12, color: "#16A34A", cursor: "pointer", fontFamily: "inherit" }}>Aprobar</button>
                <button onClick={async () => { if (!window.confirm("¿Rechazar y eliminar este evento por completo?")) return; await sb.del("events", ev.id); onToast("Evento eliminado"); await load("events"); }} style={{ flex: 1, padding: "9px 0", background: "#FEE2E2", border: "none", borderRadius: 10, fontWeight: 700, fontSize: 12, color: "#D94F3D", cursor: "pointer", fontFamily: "inherit" }}>Rechazar</button>
                <button onClick={() => { setTab("events");  }} style={{ padding: "9px 12px", background: "#E4E4E7", border: "none", borderRadius: 10, cursor: "pointer" }}><Icon name="edit" size={13} color="#18181B" /></button>
              </div>
             </div>;
          })}
        </div>}

        {/* ─ MULTIMEDIA ─ */}
        {tab === "media" && <div>
          <p className="text-lg" style={{ fontFamily: "var(--heading)", color: "#18181B", marginBottom: 14 }}>Gestión multimedia</p>
          {!mediaTarget && <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {data.biz.filter(b => b.status === "approved").map(b => <div key={b.id} className="press" onClick={() => setMediaTarget(b.id)} style={{ background: "#fff", borderRadius: 12, padding: "12px 14px", display: "flex", alignItems: "center", gap: 12, boxShadow: "0 2px 8px rgba(0,0,0,.05)", cursor: "pointer" }}>
              <div style={{ width: 44, height: 44, borderRadius: 10, overflow: "hidden", flexShrink: 0, background: "#F7F8F6" }}>{b.photos?.[0]?.url ? <img src={getThumbUrl(b.photos[0].url, 100, 100)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" /> : <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="store" size={18} color="#71717A" /></div>}</div>
              <div style={{ flex: 1 }}><div className="text-sm" style={{ fontWeight: 700, color: "#18181B" }}>{b.name}</div><div className="text-xs" style={{ color: "#71717A", marginTop: 1 }}>{b.photos?.length || 0} fotos · {b.menu_pdf_url ? "Menú adjunto" : "Sin menú"}</div></div>
              <Icon name="chevron" size={16} color="#71717A" />
            </div>)}
          </div>}
          {mediaTarget && (() => {
            const b = data.biz.find(x => x.id === mediaTarget);
            const pm = PLAN_META[b?.plan] || PLAN_META.free;
            return <div>
              <button onClick={() => setMediaTarget(null)} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", cursor: "pointer", fontWeight: 600, fontSize: 14, color: "#18181B", fontFamily: "inherit", marginBottom: 14 }}><Icon name="arrow_left" size={14} color="#18181B" /> Volver</button>
              <div className="text-base" style={{ fontWeight: 800, color: "#18181B", marginBottom: 4 }}>{b?.name}</div>
              <div className="text-xs" style={{ color: "#71717A", marginBottom: 16 }}>Plan {pm.label} · máx. {pm.max_photos} fotos</div>
              {/* Photos grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8, marginBottom: 16 }}>
                {(b?.photos || []).map((ph, idx) => <div key={idx} style={{ position: "relative", paddingBottom: "100%" }}>
                  <div style={{ position: "absolute", inset: 0, borderRadius: 10, overflow: "hidden", background: "#F7F8F6" }}>{ph.url && <img src={ph.url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" />}</div>
                  <div style={{ position: "absolute", bottom: 4, right: 4, display: "flex", gap: 3 }}>
                    {idx > 0 && <button onClick={() => movePhoto(b.id, idx, idx - 1)} style={{ width: 22, height: 22, borderRadius: 6, background: "rgba(0,0,0,.5)", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5"><path d="M15 18l-6-6 6-6" /></svg></button>}
                    {idx < (b.photos || []).length - 1 && <button onClick={() => movePhoto(b.id, idx, idx + 1)} style={{ width: 22, height: 22, borderRadius: 6, background: "rgba(0,0,0,.5)", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5"><path d="M9 18l6-6-6-6" /></svg></button>}
                    <button onClick={() => removePhoto(b.id, idx)} style={{ width: 22, height: 22, borderRadius: 6, background: "rgba(220,80,60,.8)", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="x" size={10} color="#fff" /></button>
                  </div>
                  {idx === 0 && <div className="text-micro" style={{ position: "absolute", top: 4, left: 4, background: "#18181B", color: "#fff", fontWeight: 800, padding: "2px 6px", borderRadius: 4 }}>PORTADA</div>}
                </div>)}
              </div>
              {(b?.photos || []).length < pm.max_photos && <Uploader onDone={addPhoto} />}
              {/* PDF Menu */}
              <div style={{ marginTop: 16, background: "#fff", borderRadius: 12, padding: 14 }}>
                <div className="text-sm" style={{ fontWeight: 700, color: "#18181B", marginBottom: 10 }}>Menú PDF</div>
                {b?.menu_pdf_url ? (<div style={{ display: "flex", gap: 10, alignItems: "center", padding: "10px 12px", background: "#E4E4E7", borderRadius: 10 }}><Icon name="file" size={18} color="#18181B" /><button onClick={() => window.open(b.menu_pdf_url, '_blank')} style={{ fontSize: 13, color: "#18181B", fontWeight: 600, flex: 1, background: "none", border: "none", cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>Ver menú</button><button onClick={() => uploadPDF(null, b.id)} style={{ background: "none", border: "none", cursor: "pointer" }}><Icon name="trash" size={14} color="#D94F3D" /></button></div>) : (<>{(["destacado", "premium", "pro", "elite", "fideliza", "menu"].includes(b?.plan)) ? <Uploader label="Subir menú (PDF/Imagen)" accept="image/*,.pdf,application/pdf" onDone={url => uploadPDF(url, b.id)} /> : <div className="text-sm" style={{ padding: "12px", background: "#FEF3C7", borderRadius: 10, color: "#92400E", fontWeight: 600 }}>Requiere un plan de pago o Solo Menú</div>}</>)}
              </div>
            </div>;
          })()}
        </div>}

        {/* ─ EVENTS ─ */}
        {tab === "events" && (
          <Suspense fallback={<AdminTabSkeleton />}>
            <AdminEventsTab
              data={data}
              sb={sb}
              load={load}
              onToast={onToast}
            />
          </Suspense>
        )}

        {/* ─ EXPERIENCES ─ */}
        {tab === "experiences" && (
          <Suspense fallback={<AdminTabSkeleton />}>
            <AdminExperiencesTab
              data={data}
              sb={sb}
              load={load}
              onToast={onToast}
            />
          </Suspense>
        )}

        {/* ─ PROMOS ─ */}
        {tab === "promos" && (
          <Suspense fallback={<AdminTabSkeleton />}>
            <AdminPromosTab data={data} sb={sb} load={load} onToast={onToast} />
          </Suspense>
        )}

        {/* ─ COUPONS ─ */}
        {tab === "coupons" && (
          <Suspense fallback={<AdminTabSkeleton />}>
            <AdminCouponsTab data={data} sb={sb} load={load} onToast={onToast} />
          </Suspense>
        )}

        {/* ─ RAFFLES ─ */}
        {tab === "raffles" && (
          <Suspense fallback={<AdminTabSkeleton />}>
            <AdminRafflesTab data={data} sb={sb} load={load} onToast={onToast} />
          </Suspense>
        )}

        {/* ─ BANNERS ─ */}
        {tab === "banners" && (
          <Suspense fallback={<AdminTabSkeleton />}>
            <AdminBannersTab data={data} sb={sb} load={load} onToast={onToast} Uploader={Uploader} />
          </Suspense>
        )}

        {/* ─ CITIES ─ */}
        {tab === "cities" && (
          <Suspense fallback={<AdminTabSkeleton />}>
            <AdminCitiesTab data={data} sb={sb} load={load} onToast={onToast} />
          </Suspense>
        )}

        {/* ─ CATEGORIES ─ */}
        {tab === "categories" && (
          <Suspense fallback={<AdminTabSkeleton />}>
            <AdminCategoriesTab data={data} sb={sb} load={load} onToast={onToast} />
          </Suspense>
        )}

        {/* ─ RESERVATIONS ─ */}
        {tab === "reservations" && (
          <Suspense fallback={<AdminTabSkeleton />}>
            <AdminReservationsTab data={data} sb={sb} load={load} onToast={onToast} />
          </Suspense>
        )}

        {/* ─ ACTIVIDAD FUSIONADA: visitas arriba, negocios abajo ─
            Cada bloque conserva su chunk lazy, su esqueleto y su
            boundary local con Reintentar: si un bloque falla, el
            otro sigue usable sin salir de la sección. */}
        {tab === "activity" && (
          <div>
            <ErrorBoundary resetKey="activity-visitas" autoRetry={false}>
              <Suspense fallback={<AdminTabSkeleton />}>
                <AdminSiteAnalyticsTab sb={sb} />
              </Suspense>
            </ErrorBoundary>
            <div style={{ marginTop: 32 }}>
              <ErrorBoundary resetKey="activity-negocios" autoRetry={false}>
                {tabLoading ? <AdminTabSkeleton /> : (
                  <Suspense fallback={<AdminTabSkeleton />}>
                    <AdminActivityTab data={data} sb={sb} load={load} onToast={onToast} T={T} onOpenAnalytics={(id) => { openAnalytics(id, "activity"); setTab("analytics"); }} />
                  </Suspense>
                )}
              </ErrorBoundary>
            </div>
          </div>
        )}

        {/* ─ PUSH ─ */}
        {tab === "push" && <PushTab T={T} onToast={onToast} />}

        {tab === "analytics" && analyticsTarget && (() => {
          const b = data.biz.find(x => x.id === analyticsTarget);
          if (!b) return null;
          const bizAn = data.analytics.filter(a => a.biz_id === b.id);
          // Todo en el periodo elegido (por defecto últimos 7 días):
          // las tarjetas y la gráfica cuentan lo mismo.
          const periodAn = analyticsInPeriod(bizAn, analyticsPeriod);
          const counts = countAnalyticsByType(periodAn);
          const aViews = counts.view;
          const aWa = counts.whatsapp;
          const aMaps = counts.maps;
          const aPhone = counts.phone;
          const aWeb = counts.website;
          const aMenuOrders = counts.menu_order;
          const aReservations = analyticsInPeriod(data.reservations.filter(r => r.biz_id === b.id), analyticsPeriod).length;
          // Últimas 24 horas (ventana móvil, mismo criterio que el total
          // de la lista: los 6 tipos contados, view_event fuera).
          const aLast24h = (activityByBiz(bizAn)[b.id] || {}).last24h || 0;
          const range = analyticsPeriodRange(analyticsPeriod);
          const chartData = analyticsBuckets(bizAn, analyticsPeriod);
          const chartTotals = chartData.reduce((acc, d) => ({ vistas: acc.vistas + d.vistas, llamadas: acc.llamadas + d.llamadas, whatsapp: acc.whatsapp + d.whatsapp, pedidos: acc.pedidos + d.pedidos }), { vistas: 0, llamadas: 0, whatsapp: 0, pedidos: 0 });
          // Más de 7 cubetas (30 días, mes): una sola barra apilada por
          // día/mes, para que quepa en el teléfono.
          const stacked = chartData.length > 7;

          return <div>
            <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 20 }}>
              <button onClick={() => { setTab(analyticsBackTab); setAnalyticsTarget(null); }} style={{ background: "#E4E4E7", border: "none", borderRadius: 10, padding: 10, cursor: "pointer", display: "flex", alignItems: "center" }}><Icon name="x" size={16} color="#71717A" /></button>
              <h2 className="text-xl" style={{ fontFamily: "var(--heading)", color: "#18181B", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{b.name}</h2>
            </div>

            {/* Periodo: 7 días, 30 días, este mes, mes anterior, todo */}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 }}>
              {ANALYTICS_PERIODS.map((p) => (
                <button key={p.id} onClick={() => setAnalyticsPeriod(p.id)} style={{ padding: "7px 12px", borderRadius: 999, border: "none", cursor: "pointer", fontSize: 12, fontWeight: 700, background: analyticsPeriod === p.id ? "#18181B" : "#E4E4E7", color: analyticsPeriod === p.id ? "#FFFFFF" : "#71717A" }}>{p.short}</button>
              ))}
            </div>
            
            <div style={{ background: "#fff", borderRadius: 14, padding: "20px", marginBottom: 20, boxShadow: "0 2px 8px rgba(0,0,0,.05)" }}>
              <p className="text-sm" style={{ fontWeight: 700, color: "#18181B", marginBottom: 20 }}>Interacciones {range.chartLabel}</p>
              <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", height: 200, gap: stacked ? 2 : 8, paddingBottom: 10 }}>
                {(() => {
                  const maxVal = Math.max(1, ...chartData.map(d => Math.max(d.vistas, d.llamadas, d.whatsapp, d.pedidos)));
                  const maxTotal = Math.max(1, ...chartData.map(d => d.total));
                  if (stacked) {
                    return chartData.map((d, i) => (
                      <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%", position: "relative" }}>
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%", width: "100%", paddingBottom: 6 }}>
                          {d.total > 0 && <span style={{ fontSize: 8, fontWeight: 800, color: "#3B82F6", marginBottom: 3 }}>{d.total}</span>}
                          <div style={{ width: "100%", maxWidth: 18, height: `${(d.total / maxTotal) * 100}%`, minHeight: d.total > 0 ? 4 : 0, borderRadius: "3px 3px 0 0", overflow: "hidden", display: "flex", flexDirection: "column-reverse" }}>
                            {d.vistas > 0 && <div style={{ flex: d.vistas, background: "#3B82F6" }} />}
                            {d.llamadas > 0 && <div style={{ flex: d.llamadas, background: "#8B5CF6" }} />}
                            {d.whatsapp > 0 && <div style={{ flex: d.whatsapp, background: "#25D366" }} />}
                            {d.pedidos > 0 && <div style={{ flex: d.pedidos, background: "#F97316" }} />}
                          </div>
                        </div>
                        <div className="text-micro" style={{ color: "#71717A", whiteSpace: "nowrap", textAlign: "center", textTransform: "capitalize", borderTop: "1px solid #E4E4E7", paddingTop: 8, width: "100%" }}>{d.label}</div>
                      </div>
                    ));
                  }
                  return chartData.map((d, i) => (
                    <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%", position: "relative" }}>
                      <div style={{ display: "flex", gap: 2, alignItems: "flex-end", height: "100%", width: "100%", justifyContent: "center", paddingBottom: 6 }}>
                        {/* Vistas Bar */}
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%", width: "22%", maxWidth: 10 }}>
                          {d.vistas > 0 && <span style={{ fontSize: 8, fontWeight: 800, color: "#3B82F6", marginBottom: 3 }}>{d.vistas}</span>}
                          <div style={{ width: "100%", height: `${(d.vistas / maxVal) * 100}%`, minHeight: d.vistas > 0 ? 4 : 0, background: "#3B82F6", borderRadius: "3px 3px 0 0", transition: "height 0.3s ease" }} />
                        </div>
                        {/* Llamadas Bar */}
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%", width: "22%", maxWidth: 10 }}>
                          {d.llamadas > 0 && <span style={{ fontSize: 8, fontWeight: 800, color: "#8B5CF6", marginBottom: 3 }}>{d.llamadas}</span>}
                          <div style={{ width: "100%", height: `${(d.llamadas / maxVal) * 100}%`, minHeight: d.llamadas > 0 ? 4 : 0, background: "#8B5CF6", borderRadius: "3px 3px 0 0", transition: "height 0.3s ease" }} />
                        </div>
                        {/* Whatsapp Bar */}
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%", width: "22%", maxWidth: 10 }}>
                          {d.whatsapp > 0 && <span style={{ fontSize: 8, fontWeight: 800, color: "#25D366", marginBottom: 3 }}>{d.whatsapp}</span>}
                          <div style={{ width: "100%", height: `${(d.whatsapp / maxVal) * 100}%`, minHeight: d.whatsapp > 0 ? 4 : 0, background: "#25D366", borderRadius: "3px 3px 0 0", transition: "height 0.3s ease" }} />
                        </div>
                        {/* Pedidos Bar */}
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%", width: "22%", maxWidth: 10 }}>
                          {d.pedidos > 0 && <span style={{ fontSize: 8, fontWeight: 800, color: "#F97316", marginBottom: 3 }}>{d.pedidos}</span>}
                          <div style={{ width: "100%", height: `${(d.pedidos / maxVal) * 100}%`, minHeight: d.pedidos > 0 ? 4 : 0, background: "#F97316", borderRadius: "3px 3px 0 0", transition: "height 0.3s ease" }} />
                        </div>
                      </div>
                      <div className="text-micro" style={{ color: "#71717A", whiteSpace: "nowrap", textAlign: "center", textTransform: "capitalize", borderTop: "1px solid #E4E4E7", paddingTop: 8, width: "100%" }}>{d.label}</div>
                    </div>
                  ));
                })()}
              </div>
              <div style={{ display: "flex", justifyContent: "center", gap: 16, marginTop: 16, flexWrap: "wrap" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}><div style={{ width: 10, height: 10, borderRadius: "50%", background: "#3B82F6" }} /><span className="text-xs" style={{ color: "#71717A", fontWeight: 600 }}>Vistas</span></div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}><div style={{ width: 10, height: 10, borderRadius: "50%", background: "#8B5CF6" }} /><span className="text-xs" style={{ color: "#71717A", fontWeight: 600 }}>Llamadas</span></div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}><div style={{ width: 10, height: 10, borderRadius: "50%", background: "#25D366" }} /><span className="text-xs" style={{ color: "#71717A", fontWeight: 600 }}>WhatsApp</span></div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}><div style={{ width: 10, height: 10, borderRadius: "50%", background: "#F97316" }} /><span className="text-xs" style={{ color: "#71717A", fontWeight: 600 }}>Pedidos</span></div>
              </div>
              <p style={{ textAlign: "center", fontSize: 12, color: "#71717A", margin: "16px 0 0", fontWeight: 600 }}>Total en {range.label}: {chartTotals.vistas} vistas · {chartTotals.llamadas} llamadas · {chartTotals.whatsapp} WhatsApp · {chartTotals.pedidos} pedidos</p>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <MetricCard label="Últimas 24 horas" value={aLast24h} icon="clock" color="#18181B" T={T} />
              <MetricCard label="Vistas Perfil" value={aViews} icon="eye" color="#3B82F6" T={T} />
              <MetricCard label="WhatsApp" value={aWa} icon="whatsapp" color="#25D366" T={T} />
              <MetricCard label="Pedidos Menú" value={aMenuOrders} icon="shopping-bag" color="#F97316" T={T} />
              <MetricCard label="Reservaciones" value={aReservations} icon="calendar" color="#EAB308" T={T} />
              <MetricCard label="Llamadas" value={aPhone} icon="phone" color="#8B5CF6" T={T} />
              <MetricCard label="Mapas" value={aMaps} icon="map" color="#EA4335" T={T} />
              <MetricCard label="Sitio Web" value={aWeb} icon="globe" color="#18181B" T={T} />
            </div>
          </div>;
        })()}

      </ErrorBoundary>}
    </div>
  </div>;
}

// ─── FEATURED CARD (Chili's style) ───────────────────────────────────────────
// ─── RECORDATORIOS DE EVENTOS (probar + enviar desde el panel) ──────────────
// El disparo manual vive en /api/send-notification (modo recordatorios): el
// simulacro devuelve today/events/reminders/plan/skipped sin mandar nada y el
// envío real devuelve sent/failed/skipped. Sin función nueva ni cambios al
// endpoint (PR #220): el panel solo es la interfaz que faltaba, porque el
// fetch en consola no se puede ejecutar desde los navegadores de aquí.

// "Hoy a las 9:00 p. m. en el Teatro Diana. ¡Nos vemos ahí!" → "9:00 p. m."
// (también lee el formato viejo "… a las 9:00 p. m., no te lo pierdas").
// Sin "a las …" (evento sin hora) devuelve null.
/* eslint-disable-next-line react-refresh/only-export-components */
export function reminderTimeFromBody(body) {
  const m = String(body || "").match(/a las (\d{1,2}:\d{2} [ap]\. m\.)/);
  return m ? m[1].trim() : null;
}

// Agrupa los avisos del plan por evento para mostrar título + hora + usuarios.
/* eslint-disable-next-line react-refresh/only-export-components */
export function groupReminderPlan(plan) {
  const byEvent = new Map();
  for (const item of plan || []) {
    const key = item?.eventId || item?.deepLink || "sin-evento";
    const group = byEvent.get(key) || { eventId: item?.eventId || "", title: item?.title || "", time: reminderTimeFromBody(item?.body), users: 0 };
    group.users += 1;
    if (!group.title && item?.title) group.title = item.title;
    if (!group.time) group.time = reminderTimeFromBody(item?.body);
    byEvent.set(key, group);
  }
  return [...byEvent.values()];
}

// Resumen del escaneo de cambios en favoritos que devuelve el mismo
// endpoint en `changes` (dry y envío real): eventos revisados, eventos
// con cambio y usuarios a avisar; en envío real también enviados,
// fallidos, omitidos por duplicado y fotos guardadas. El dry ya
// calcula los cambios sin enviar nada ni actualizar fotos.
/* eslint-disable-next-line react-refresh/only-export-components */
export function summarizeChangeAlerts(changes) {
  if (!changes || typeof changes !== "object") return null;
  const changed = Array.isArray(changes.changed) ? changes.changed : [];
  return {
    scanned: Number(changes.scanned) || 0,
    snapshotsSaved: Number(changes.snapshotsSaved) || 0,
    changed,
    changedEvents: changed.length,
    users: changed.reduce((sum, item) => sum + (Number(item?.users) || 0), 0),
    sent: Array.isArray(changes.sent) ? changes.sent.length : 0,
    failed: Array.isArray(changes.failed) ? changes.failed : [],
    skipped: Number(changes.skipped) || 0,
    error: changes.error || null,
  };
}

// Llama al endpoint en modo recordatorios con el JWT de sesión del admin
// (mismo patrón que handleSend/sb.notify). dry=true solo calcula el plan.
/* eslint-disable-next-line react-refresh/only-export-components */
export async function callRecordatorios(dry) {
  const res = await fetch("https://citymap.mx/api/send-notification", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${sb._token || ""}` },
    body: JSON.stringify(dry ? { recordatorios: true, dry: true } : { recordatorios: true }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return data;
}

// Resumen que muestra la confirmación propia antes de enviar un push
// manual. La confirmación nativa del navegador puede cancelarse sola en
// algunos navegadores móviles/nube y dejar el formulario sin enviar; este
// resumen congela audiencia y texto para revisarlos en el modal de CityMap.
/* eslint-disable-next-line react-refresh/only-export-components */
export function pushConfirmationSummary({ testSelf = false, title = "", body = "", targetCity = "", cities = [], deepLinkType = "none", selectedItem = null } = {}) {
  const cityName = cities.find((city) => city.slug === targetCity)?.name || targetCity;
  return {
    audience: testSelf
      ? "Solo los dispositivos vinculados a tu cuenta de administrador"
      : targetCity
        ? `Dispositivos suscritos en ${cityName}`
        : "Todos los dispositivos suscritos, en todas las ciudades",
    title: testSelf ? title || "Prueba de CityMap" : title,
    body: testSelf ? body || "Si recibiste este aviso, tu dispositivo está recibiendo notificaciones." : body,
    destination: deepLinkType === "none"
      ? "Solo la app"
      : selectedItem?.name || selectedItem?.title || "Destino seleccionado",
  };
}

// Resumen del simulacro que muestra la confirmación propia antes de
// enviar el escaneo de recordatorios. Igual que en el push manual
// (#847), la confirmación nativa puede cancelarse sola en navegadores
// móviles/nube y el escaneo nunca sale; el modal de CityMap congela
// este resumen para revisarlo antes de confirmar.
/* eslint-disable-next-line react-refresh/only-export-components */
export function reminderScanConfirmationSummary(remPlan) {
  const changeSummary = summarizeChangeAlerts(remPlan?.changes);
  return {
    today: remPlan?.today || "",
    events: Number(remPlan?.events) || 0,
    reminders: Number(remPlan?.reminders) || 0,
    skipped: Number(remPlan?.skipped) || 0,
    changeText: changeSummary
      ? `${changeSummary.changedEvents} evento(s) favorito(s) con cambio para ${changeSummary.users} usuario(s)`
      : "el escaneo de cambios en favoritos",
    scanned: changeSummary?.scanned ?? null,
    changed: changeSummary?.changed || [],
    error: changeSummary?.error || null,
  };
}

function PushTab({ T, onToast }) {
  // Cáscara clara fija (#F7F8F6): en oscuro esta sección se queda en paleta clara
  // local para no mezclar el texto claro del tema sobre fondo claro.
  const LT = T.dark ? { text: "#18181B", sub: "#71717A", border: "#E4E4E7", white: "#FFFFFF", bg: "#F4F4F5", green: "#18181B", shadow: "0 2px 8px rgba(0,0,0,.05)" } : T;
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [imgUrl, setImgUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [deepLinkType, setDeepLinkType] = useState("none"); // "none" | "biz" | "event" | "tour"
  const [search, setSearch] = useState("");
  const [allBiz, setAllBiz] = useState([]);
  const [allEvents, setAllEvents] = useState([]);
  const [allTours, setAllTours] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const [targetCity, setTargetCity] = useState("");
  const [cities, setCities] = useState([]);
  // Recordatorios de eventos: simulacro + envío real desde el panel.
  const [remLoading, setRemLoading] = useState(false);
  const [remPlan, setRemPlan] = useState(null);
  const [remSent, setRemSent] = useState(null);
  const [remError, setRemError] = useState("");
  // Confirmación propia del push manual: guarda una foto del formulario
  // al abrirla para que el texto/audiencia confirmados sean los enviados.
  const [pendingSend, setPendingSend] = useState(null);
  const sendInFlightRef = useRef(false);
  // Confirmación propia del escaneo de recordatorios: foto del
  // simulacro confirmado, con guarda síncrona anti doble envío.
  const [pendingReminders, setPendingReminders] = useState(null);
  const remInFlightRef = useRef(false);

  // Load biz and events for search
  useEffect(() => {
    if (deepLinkType === "biz") {
      sb.get("businesses", "?select=id,name,slug,city_slug,logo_url,banner_url,photos&status=eq.approved&limit=500")
         
        .then(data => setAllBiz(data || []));
    } else if (deepLinkType === "event") {
      sb.get("events", "?select=id,title,img_url,img&limit=200")

        .then(data => setAllEvents(data || []));
    } else if (deepLinkType === "tour") {
      sb.get("experiences", "?select=id,title,slug,city_slug,gallery&status=eq.approved&active=eq.true&limit=500")

        .then(data => setAllTours(data || []));
    }
     
    setSelectedItem(null);
     
    setSearch("");
  }, [deepLinkType]);

  // Load cities for target filter
  useEffect(() => {
     
    sb.get("cities", "?select=slug,name&order=name.asc").then(data => setCities(data || []));
  }, []);

  const items = deepLinkType === "biz"
    ? allBiz.filter(b => b.name?.toLowerCase().includes(search.toLowerCase()))
    : deepLinkType === "tour"
      ? allTours.filter(e => e.title?.toLowerCase().includes(search.toLowerCase()))
      : allEvents.filter(e => e.title?.toLowerCase().includes(search.toLowerCase()));

  const handleSend = (testSelf = false) => {
    if (loading || pendingSend || sendInFlightRef.current) return;
    if (!testSelf && (!title || !body)) return onToast("Faltan campos");
    if (deepLinkType !== "none" && !selectedItem) return onToast("Selecciona un negocio, evento o tour destino");
    const summary = pushConfirmationSummary({ testSelf, title, body, targetCity, cities, deepLinkType, selectedItem });
    setPendingSend({
      testSelf,
      title: summary.title,
      body: summary.body,
      audience: summary.audience,
      destination: summary.destination,
      targetCity,
      deepLinkType,
      selectedItem: selectedItem ? { ...selectedItem } : null,
      imgUrl,
    });
  };

  const confirmSend = async () => {
    if (!pendingSend || loading || sendInFlightRef.current) return;
    const pending = pendingSend;
    sendInFlightRef.current = true;
    setLoading(true);
    try {
      // Build the deep link URL from the confirmed snapshot, not from any
      // later edits behind the modal.
      let deepLink = null;
      if (pending.deepLinkType === "biz" && pending.selectedItem) {
        deepLink = `https://citymap.mx/${pending.selectedItem.city_slug}/${pending.selectedItem.slug}`;
      } else if (pending.deepLinkType === "event" && pending.selectedItem) {
        deepLink = `https://citymap.mx/evento/${pending.selectedItem.id}`;
      } else if (pending.deepLinkType === "tour" && pending.selectedItem) {
        deepLink = `https://citymap.mx/revista/${pending.selectedItem.city_slug}/${pending.selectedItem.slug}`;
      }
      // Imagen del destino (negocio: logo/banner/foto; evento: póster) cuando
      // el admin no subió una manual: el aviso lleva la imagen del negocio
      // o del evento en vez del icono genérico.
      const destImage = pending.deepLinkType === "biz"
        ? businessNotificationImage(pending.selectedItem)
        : pending.deepLinkType === "event"
          ? eventNotificationImage(pending.selectedItem)
          : pending.deepLinkType === "tour"
            ? experienceNotificationImage(pending.selectedItem)
            : null;

      const res = await fetch("https://citymap.mx/api/send-notification", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${sb._token || ""}` },
        body: JSON.stringify({
          title: pending.title,
          body: pending.body,
          test_self: pending.testSelf,
          deepLink,
          imageUrl: pending.imgUrl || destImage,
          target_city: pending.targetCity || null
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al enviar");

      onToast(data.successCount > 0 ? `Firebase aceptó ${data.successCount} notificaciones. Fallos: ${data.failureCount || 0}. Comprueba la recepción en tu dispositivo.` : data.failureCount > 0 ? `No se pudo entregar el envío. Fallos: ${data.failureCount}.` : "No hay dispositivos registrados para este destino. Activa las notificaciones con esa cuenta.");
      if (!pending.testSelf) { setTitle(""); setBody(""); setSelectedItem(null); setSearch(""); setDeepLinkType("none"); }
    } catch (err) {
      console.error(err);
      onToast(err.message || "Error al enviar la notificación");
    } finally {
      sendInFlightRef.current = false;
      setLoading(false);
      setPendingSend(null);
    }
  };

  const handleTestReminders = async () => {
    if (remLoading || pendingReminders || remInFlightRef.current) return;
    setRemLoading(true);
    setRemError("");
    setRemSent(null);
    try {
      setRemPlan(await callRecordatorios(true));
    } catch (err) {
      console.error(err);
      setRemError(err?.message || "Error al calcular los recordatorios");
    } finally {
      setRemLoading(false);
    }
  };

  // Solo abre la confirmación propia con el resumen del simulacro;
  // el envío real ocurre en confirmSendReminders, sin window.confirm.
  const handleSendReminders = () => {
    if (!remPlan || remLoading || pendingReminders || remInFlightRef.current) return;
    setPendingReminders(reminderScanConfirmationSummary(remPlan));
  };

  const confirmSendReminders = async () => {
    if (!pendingReminders || remLoading || remInFlightRef.current) return;
    remInFlightRef.current = true;
    setRemLoading(true);
    setRemError("");
    try {
      const data = await callRecordatorios(false);
      setRemSent(data);
      setRemPlan(null);
    } catch (err) {
      console.error(err);
      setRemError(err?.message || "Error al enviar los recordatorios");
    } finally {
      remInFlightRef.current = false;
      setRemLoading(false);
      setPendingReminders(null);
    }
  };

  const renderChangeSummary = (data, sentMode) => {
    const summary = summarizeChangeAlerts(data?.changes);
    if (!summary) {
      return <div className="text-sm" style={{ color: LT.sub }}>Cambios en favoritos: el servidor no devolvió resumen de cambios.</div>;
    }
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 4, borderTop: `1px solid ${LT.border}`, paddingTop: 8 }}>
        <div className="text-sm" style={{ color: LT.text, fontWeight: 700 }}>
          Cambios en favoritos: {summary.scanned} evento(s) revisado(s) · {summary.changedEvents} con cambio · {summary.users} usuario(s)
        </div>
        {summary.error && <div className="text-sm" style={{ color: "#991B1B", fontWeight: 600 }}>⚠️ Error en cambios: {summary.error}</div>}
        {!summary.error && summary.changedEvents === 0 && (
          <div className="text-sm" style={{ color: LT.sub }}>Sin cambios de fecha, lugar o precio en eventos favoritos.</div>
        )}
        {summary.changed.map((item, i) => (
          <div key={item.eventId || i} className="text-sm" style={{ color: LT.text }}>
            <strong>{item.title || "Evento favorito"}</strong>
            {Array.isArray(item.changed) && item.changed.length > 0 ? ` · cambió ${item.changed.join(", ")}` : ""}
            {` · ${Number(item.users) || 0} usuario(s)`}
            {item.body ? <div style={{ color: LT.sub }}>{item.body}</div> : null}
          </div>
        ))}
        {sentMode && (
          <div className="text-sm" style={{ color: LT.sub }}>
            Alertas de cambio enviadas: {summary.sent} · Fallidas: {summary.failed.length} · Omitidas por duplicado: {summary.skipped} · Fotos guardadas: {summary.snapshotsSaved}
          </div>
        )}
        {sentMode && summary.failed.map((f, i) => (
          <div key={i} className="text-sm" style={{ color: "#991B1B" }}>Falló alerta de cambio {f.eventId}: {f.error}</div>
        ))}
      </div>
    );
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <h3 className="text-lg" style={{ margin: 0, color: LT.text }}>Enviar Notificación Push</h3>
      <p className="text-sm" style={{ margin: 0, color: LT.sub }}>Se enviará a los dispositivos que hayan activado las notificaciones de CityMap.</p>
      
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label className="text-xs" style={{ fontWeight: 700, color: LT.sub, textTransform: "uppercase" }}>Ciudad Destino</label>
        <select value={targetCity} onChange={e => setTargetCity(e.target.value)} style={{ padding: "12px 14px", borderRadius: 10, border: "1px solid " + LT.border, outline: "none", fontSize: 14, fontFamily: "inherit", background: LT.white, color: LT.text, appearance: "none" }}>
          <option value="">🌎 Enviar a TODAS las ciudades (Global)</option>
          {cities.map(c => <option key={c.slug} value={c.slug}>📍 Solo usuarios en: {c.name}</option>)}
        </select>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label className="text-xs" style={{ fontWeight: 700, color: LT.sub, textTransform: "uppercase" }}>Título</label>
        <input type="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="Ej: ¡Nueva Taquería!" style={{ padding: "12px 14px", borderRadius: 10, border: "1px solid " + LT.border, outline: "none", fontSize: 14, fontFamily: "inherit", background: LT.white, color: LT.text }} />
      </div>
      
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label className="text-xs" style={{ fontWeight: 700, color: LT.sub, textTransform: "uppercase" }}>Mensaje</label>
        <textarea value={body} onChange={e => setBody(e.target.value)} placeholder="Descubre los mejores tacos de pastor de la ciudad..." rows={3} style={{ padding: "12px 14px", borderRadius: 10, border: "1px solid " + LT.border, outline: "none", fontSize: 14, fontFamily: "inherit", background: LT.white, color: LT.text, resize: "none" }} />
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label className="text-xs" style={{ fontWeight: 700, color: LT.sub, textTransform: "uppercase" }}>Imagen Destacada (Opcional)</label>
        <Uploader aspect={21/9} onDone={url => setImgUrl(url)} />
        {imgUrl && <div style={{ marginTop: 8, height: 120, borderRadius: 10, overflow: "hidden" }}><img src={imgUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /></div>}
      </div>

      {/* Deep Link Selector */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <label className="text-xs" style={{ fontWeight: 700, color: LT.sub, textTransform: "uppercase" }}>Al tocar la notificación, abrir… (opcional)</label>
        <div style={{ display: "flex", gap: 8 }}>
          {[["none", "Solo la app"], ["biz", "Un negocio"], ["event", "Un evento"], ["tour", "Un tour"]].map(([val, lbl]) => (
            <button key={val} onClick={() => setDeepLinkType(val)} style={{ flex: 1, padding: "10px 8px", borderRadius: 10, border: "2px solid " + (deepLinkType === val ? LT.green : LT.border), background: deepLinkType === val ? LT.green + "18" : LT.white, color: deepLinkType === val ? LT.green : LT.sub, fontWeight: 700, fontSize: 12, cursor: "pointer", transition: "all 0.2s" }}>
              {lbl}
            </button>
          ))}
        </div>

        {deepLinkType !== "none" && (
          <div style={{ position: "relative" }}>
            <input
              type="text"
              value={selectedItem ? (selectedItem.name || selectedItem.title) : search}
              onChange={e => { setSearch(e.target.value); setSelectedItem(null); setShowDropdown(true); }}
              onFocus={() => setShowDropdown(true)}
              placeholder={deepLinkType === "biz" ? "Buscar negocio..." : deepLinkType === "tour" ? "Buscar tour..." : "Buscar evento..."}
              style={{ width: "100%", padding: "12px 14px", borderRadius: 10, border: "1px solid " + (selectedItem ? LT.green : LT.border), outline: "none", fontSize: 14, fontFamily: "inherit", background: LT.white, color: LT.text, boxSizing: "border-box" }}
            />
            {showDropdown && !selectedItem && items.length > 0 && (
              <div style={{ position: "absolute", top: "100%", left: 0, right: 0, background: LT.white, border: "1px solid " + LT.border, borderRadius: 10, boxShadow: "0 8px 24px rgba(0,0,0,.12)", zIndex: 100, maxHeight: 200, overflowY: "auto" }}>
                {items.slice(0, 20).map(item => (
                  <div key={item.id} onClick={() => { setSelectedItem(item); setShowDropdown(false); setSearch(""); }} style={{ padding: "10px 14px", cursor: "pointer", fontSize: 13, color: LT.text, borderBottom: "1px solid " + LT.border + "66" }}
                    onMouseEnter={e => e.currentTarget.style.background = LT.green + "18"}
                    onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                    {item.name || item.title}
                    {item.city_slug && <span className="text-xs" style={{ color: LT.sub, marginLeft: 6 }}>({item.city_slug})</span>}
                  </div>
                ))}
              </div>
            )}
            {selectedItem && (
              <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 8 }}>
                <span className="text-xs" style={{ color: LT.green, fontWeight: 700 }}>✅ {selectedItem.name || selectedItem.title}</span>
                <button onClick={() => { setSelectedItem(null); setSearch(""); }} style={{ background: "none", border: "none", color: LT.sub, cursor: "pointer", fontSize: 12 }}>✕ Cambiar</button>
              </div>
            )}
          </div>
        )}
      </div>

      <button type="button" onClick={() => handleSend(true)} disabled={loading || !!pendingSend} style={{ padding: "12px 16px", borderRadius: 12, border: `1px solid ${LT.border}`, background: LT.white, color: LT.text, fontWeight: 700, cursor: "pointer" }}>Enviar prueba a mi cuenta</button>
      <button className="text-base" onClick={() => handleSend(false)} disabled={loading || !!pendingSend} style={{ background: T.green, color: T.dark ? "#18181B" : "#FFFFFF", padding: "14px 20px", borderRadius: 12, border: "none", fontWeight: 700, cursor: loading ? "not-allowed" : "pointer", opacity: loading ? 0.7 : 1, transition: "all 0.2s", marginTop: 6 }}>
        {loading ? "Enviando..." : "Enviar Notificación Masiva"}
      </button>


      {pendingSend && (
        <div
          role="presentation"
          onClick={() => { if (!loading) setPendingSend(null); }}
          style={{ position: "fixed", inset: 0, zIndex: 100010, display: "flex", alignItems: "center", justifyContent: "center", padding: 20, background: "rgba(0,0,0,.55)", boxSizing: "border-box" }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-push-confirm-title"
            aria-describedby="admin-push-confirm-audience"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => { if (e.key === "Escape" && !loading) setPendingSend(null); }}
            style={{ width: "100%", maxWidth: 440, maxHeight: "calc(100dvh - 40px)", overflowY: "auto", boxSizing: "border-box", borderRadius: 20, border: `1px solid ${T.dark ? "#3F3F46" : "#E4E4E7"}`, background: T.dark ? "#18181B" : "#FFFFFF", color: T.dark ? "#FAFAFA" : "#18181B", boxShadow: "0 24px 70px rgba(0,0,0,.35)", padding: 22, fontFamily: "inherit" }}
          >
            <h3 id="admin-push-confirm-title" className="text-lg" style={{ margin: "0 0 8px", fontWeight: 800 }}>
              {pendingSend.testSelf ? "¿Enviar prueba?" : "¿Enviar notificación?"}
            </h3>
            <p id="admin-push-confirm-audience" className="text-sm" style={{ margin: "0 0 16px", color: T.dark ? "#D4D4D8" : "#52525B", lineHeight: 1.45 }}>
              Audiencia: <strong>{pendingSend.audience}</strong>
            </p>
            <div style={{ border: `1px solid ${T.dark ? "#3F3F46" : "#E4E4E7"}`, borderRadius: 14, padding: "14px 16px", background: T.dark ? "#27272A" : "#F4F4F5" }}>
              <div style={{ fontWeight: 800, lineHeight: 1.35, overflowWrap: "anywhere" }}>{pendingSend.title}</div>
              <div className="text-sm" style={{ marginTop: 6, color: T.dark ? "#E4E4E7" : "#3F3F46", lineHeight: 1.5, overflowWrap: "anywhere" }}>{pendingSend.body}</div>
              <div className="text-xs" style={{ marginTop: 12, color: T.dark ? "#A1A1AA" : "#71717A", fontWeight: 700 }}>
                Al tocar: {pendingSend.destination}
              </div>
            </div>
            <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
              <button
                type="button"
                autoFocus
                onClick={() => setPendingSend(null)}
                disabled={loading}
                style={{ flex: 1, padding: "13px 16px", borderRadius: 12, border: `1px solid ${T.dark ? "#52525B" : "#D4D4D8"}`, background: "transparent", color: T.dark ? "#FAFAFA" : "#18181B", fontWeight: 800, fontFamily: "inherit", cursor: loading ? "not-allowed" : "pointer", opacity: loading ? .55 : 1 }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmSend}
                disabled={loading}
                style={{ flex: 1, padding: "13px 16px", borderRadius: 12, border: "none", background: T.dark ? "#FAFAFA" : "#18181B", color: T.dark ? "#18181B" : "#FFFFFF", fontWeight: 800, fontFamily: "inherit", cursor: loading ? "not-allowed" : "pointer", opacity: loading ? .65 : 1 }}
              >
                {loading ? "Enviando..." : pendingSend.testSelf ? "Enviar prueba" : "Enviar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Recordatorios de eventos */}
      <div style={{ borderTop: `1px solid ${LT.border}`, paddingTop: 16, display: "flex", flexDirection: "column", gap: 10 }}>
        <h3 className="text-lg" style={{ margin: 0, color: LT.text }}>Recordatorios de eventos</h3>
        <p className="text-sm" style={{ margin: 0, color: LT.sub }}>Avisa a quienes guardaron un evento que es hoy y también escanea cambios de fecha, lugar o precio en eventos favoritos. Primero corre el simulacro para ver ambos resúmenes sin mandar nada; después siempre puedes enviar el escaneo, aunque hoy no haya recordatorios.</p>
        <button type="button" onClick={handleTestReminders} disabled={remLoading || !!pendingReminders} style={{ padding: "12px 16px", borderRadius: 12, border: `1px solid ${LT.border}`, background: LT.white, color: LT.text, fontWeight: 700, cursor: remLoading || pendingReminders ? "not-allowed" : "pointer", opacity: remLoading || pendingReminders ? 0.7 : 1 }}>
          {remLoading ? "Calculando..." : "Probar recordatorios"}
        </button>
        {remError && <div style={{ padding: "12px 14px", borderRadius: 10, background: "#FEE2E2", color: "#991B1B", fontSize: 14, fontWeight: 600 }}>⚠️ {remError}</div>}
        {remPlan && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "12px 14px", borderRadius: 10, border: `1px solid ${LT.border}`, background: LT.white }}>
            <div className="text-sm" style={{ color: LT.text, fontWeight: 700 }}>Hoy {remPlan.today} · {remPlan.events} evento(s) · {remPlan.reminders} recordatorio(s)</div>
            {remPlan.skipped > 0 && <div className="text-sm" style={{ color: LT.sub }}>{remPlan.skipped} omitido(s) por ya enviado(s) hoy.</div>}
            {remPlan.reminders === 0
              ? <div className="text-sm" style={{ color: LT.sub }}>No hay recordatorios para hoy: nadie guardó un evento de hoy o ya se avisó.</div>
              : groupReminderPlan(remPlan.plan).map((g) => (
                <div key={g.eventId || g.title} className="text-sm" style={{ color: LT.text }}>
                  <strong>{g.title || "Evento"}</strong>{g.time ? ` · ${g.time}` : ""} · {g.users} usuario(s)
                </div>
              ))}
            {renderChangeSummary(remPlan, false)}
            {!remSent && (
              <button type="button" onClick={handleSendReminders} disabled={remLoading || !!pendingReminders} style={{ background: T.green, color: T.dark ? "#18181B" : "#FFFFFF", padding: "12px 16px", borderRadius: 12, border: "none", fontWeight: 700, cursor: remLoading || pendingReminders ? "not-allowed" : "pointer", opacity: remLoading || pendingReminders ? 0.7 : 1 }}>
                {remLoading ? "Enviando..." : "Enviar escaneo ahora"}
              </button>
            )}
          </div>
        )}
        {remSent && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: "12px 14px", borderRadius: 10, border: `1px solid ${LT.border}`, background: LT.white }}>
            <div className="text-sm" style={{ color: LT.text, fontWeight: 700 }}>✅ Recordatorios enviados: {remSent.sent?.length || 0} · Fallidos: {remSent.failed?.length || 0} · Omitidos: {remSent.skipped || 0}</div>
            {(remSent.failed || []).map((f, i) => (
              <div key={i} className="text-sm" style={{ color: "#991B1B" }}>Falló {f.eventId}: {f.error}</div>
            ))}
            {renderChangeSummary(remSent, true)}
          </div>
        )}
      </div>

      {pendingReminders && (
        <div
          role="presentation"
          onClick={() => { if (!remLoading) setPendingReminders(null); }}
          style={{ position: "fixed", inset: 0, zIndex: 100010, display: "flex", alignItems: "center", justifyContent: "center", padding: 20, background: "rgba(0,0,0,.55)", boxSizing: "border-box" }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-reminders-confirm-title"
            aria-describedby="admin-reminders-confirm-summary"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => { if (e.key === "Escape" && !remLoading) setPendingReminders(null); }}
            style={{ width: "100%", maxWidth: 440, maxHeight: "calc(100dvh - 40px)", overflowY: "auto", boxSizing: "border-box", borderRadius: 20, border: `1px solid ${T.dark ? "#3F3F46" : "#E4E4E7"}`, background: T.dark ? "#18181B" : "#FFFFFF", color: T.dark ? "#FAFAFA" : "#18181B", boxShadow: "0 24px 70px rgba(0,0,0,.35)", padding: 22, fontFamily: "inherit" }}
          >
            <h3 id="admin-reminders-confirm-title" className="text-lg" style={{ margin: "0 0 8px", fontWeight: 800 }}>
              ¿Enviar el escaneo ahora?
            </h3>
            <p id="admin-reminders-confirm-summary" className="text-sm" style={{ margin: "0 0 16px", color: T.dark ? "#D4D4D8" : "#52525B", lineHeight: 1.45 }}>
              Resumen del simulacro{pendingReminders.today ? ` de hoy ${pendingReminders.today}` : ""}: se envían los recordatorios y las alertas de cambio en favoritos, y se guardan las fotos iniciales de favoritos sin foto previa, sin avisar.
            </p>
            <div style={{ border: `1px solid ${T.dark ? "#3F3F46" : "#E4E4E7"}`, borderRadius: 14, padding: "14px 16px", background: T.dark ? "#27272A" : "#F4F4F5", display: "flex", flexDirection: "column", gap: 8 }}>
              <div className="text-sm" style={{ lineHeight: 1.5 }}>
                Recordatorios de hoy: <strong>{pendingReminders.reminders}</strong>
                {pendingReminders.events ? ` · ${pendingReminders.events} evento(s)` : ""}
                {pendingReminders.skipped ? ` · ${pendingReminders.skipped} omitido(s) por ya enviado(s)` : ""}
              </div>
              <div className="text-sm" style={{ lineHeight: 1.5 }}>
                Alertas de cambio en favoritos: <strong>{pendingReminders.changeText}</strong>
                {pendingReminders.scanned !== null ? ` · ${pendingReminders.scanned} evento(s) revisado(s)` : ""}
              </div>
              {pendingReminders.changed.map((item, i) => (
                <div key={item.eventId || i} className="text-sm" style={{ color: T.dark ? "#E4E4E7" : "#3F3F46", lineHeight: 1.5, overflowWrap: "anywhere" }}>
                  <strong>{item.title || "Evento favorito"}</strong>
                  {Array.isArray(item.changed) && item.changed.length > 0 ? ` · cambió ${item.changed.join(", ")}` : ""}
                  {` · ${Number(item.users) || 0} usuario(s)`}
                  {item.body ? <div style={{ color: T.dark ? "#A1A1AA" : "#71717A" }}>{item.body}</div> : null}
                </div>
              ))}
              <div className="text-xs" style={{ color: T.dark ? "#A1A1AA" : "#71717A", fontWeight: 700, lineHeight: 1.5 }}>
                También se guardan las fotos iniciales de favoritos sin foto previa, sin avisar.
              </div>
              {pendingReminders.error && (
                <div className="text-sm" style={{ color: T.dark ? "#FCA5A5" : "#991B1B", fontWeight: 700, lineHeight: 1.5 }}>
                  ⚠️ Ojo: el simulacro reportó un error en cambios: {pendingReminders.error}
                </div>
              )}
            </div>
            <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
              <button
                type="button"
                autoFocus
                onClick={() => setPendingReminders(null)}
                disabled={remLoading}
                style={{ flex: 1, padding: "13px 16px", borderRadius: 12, border: `1px solid ${T.dark ? "#52525B" : "#D4D4D8"}`, background: "transparent", color: T.dark ? "#FAFAFA" : "#18181B", fontWeight: 800, fontFamily: "inherit", cursor: remLoading ? "not-allowed" : "pointer", opacity: remLoading ? .55 : 1 }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmSendReminders}
                disabled={remLoading}
                style={{ flex: 1, padding: "13px 16px", borderRadius: 12, border: "none", background: T.dark ? "#FAFAFA" : "#18181B", color: T.dark ? "#18181B" : "#FFFFFF", fontWeight: 800, fontFamily: "inherit", cursor: remLoading ? "not-allowed" : "pointer", opacity: remLoading ? .65 : 1 }}
              >
                {remLoading ? "Enviando..." : "Sí, enviar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminPanel;
