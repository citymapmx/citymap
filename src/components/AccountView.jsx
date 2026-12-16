import { useState, useEffect, useRef, Suspense, Fragment } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import Icon from './ui/Icon.jsx';
import ThemeToggle from './ui/ThemeToggle.jsx';
import Uploader from './Uploader.jsx';
import BizRequestCard from './BizRequestCard.jsx';
import { parseEditBizDeepLink, badgeText } from '../lib/notifications.js';
import { bizToForm } from '../lib/bizForm.js';
import { sb, cloudDelete } from '../lib/supabase.js';
import { isOpenNow } from '../lib/utils.js';
import { useUIStore } from '../store/useUIStore.js';
import { useAuthStore } from '../store/useAuthStore.js';
import { useDataStore } from '../store/useDataStore.js';
import { useAppContext } from '../context/AppContext';
import Footer from './Footer.jsx';
import LoyaltyDesigner from './loyalty/LoyaltyDesigner.jsx';
import MenuStyleDesigner from './store/MenuStyleDesigner.jsx';
import { canReceivePanelOrders, countNewOrders } from '../lib/menuOrders.js';
import { playNewOrderSound, unlockNewOrderSound } from '../lib/newOrderAlert.js';
import { lazyWithTimeout } from '../lib/lazyWithTimeout.js';
import ErrorBoundary from './ErrorBoundary.jsx';
import ThreeDots from './ui/ThreeDots.jsx';

// Panel de pedidos/clientes del negocio (14 dic 2026): chunk lazy,
// solo se descarga cuando el dueño lo abre; no pesa en el arranque.
// lazyWithTimeout y NO React.lazy pelado (14 dic 2026 noche, Jonathan:
// «si le presiono ya no abre, solo se actualiza ahí»): tras los
// despliegues de ese día su app seguía con el JS anterior en memoria
// y el chunk viejo del panel ya no existía en el servidor (404); el
// import() rechazaba, React.lazy guardaba la promesa rechazada para
// siempre y el error subía al boundary de la ruta, que remontaba/
// recargaba Mi Perfil sin abrir nunca el panel. lazyWithTimeout pone
// tope y reintentos y no guarda el fallo (el siguiente tap reintenta
// de verdad), igual que el resto de vistas de la app.
const OwnerOrdersPanel = lazyWithTimeout(() => import('./owner/OwnerOrdersPanel.jsx'));
// «Mis pedidos» del cliente (14 dic 2026): chunk lazy igual, solo se
// descarga cuando el cliente lo abre desde Mi actividad.
const MyOrdersPanel = lazyWithTimeout(() => import('./MyOrdersPanel.jsx'));
// Herramientas (15 dic 2026, Jonathan): divisas, dividir cuenta,
// propina y frases útiles. Chunk lazy igual que los paneles: solo
// baja cuando se toca una herramienta, no pesa en el arranque.
const HerramientasPanel = lazyWithTimeout(() => import('./HerramientasPanel.jsx'));
import ProfileLoyaltyCarousel from './loyalty/ProfileLoyaltyCarousel.jsx';
import { useTranslation } from '../hooks/useTranslation.js';
import { privateEventUrl, isPrivateEventHost, deletePrivateEvent, PRIVATE_EVENT_DELETED_EVENT, PRIVATE_EVENTS_UI_ENABLED } from '../lib/privateEvents.js';
import { safeAreaTop } from '../lib/safeArea.js';
import CheckConfirmacion from './CheckConfirmacion.jsx';
import NotificationSettings from './NotificationSettings.jsx';
import MyReservations from './MyReservations.jsx';
export default function AccountView({
  user, profile, isAdmin, T, dark, favIds, reviews,
  wallet, coupons, claimedCoupons, biz, myBizList,
  setShowAuth, setAuthMode, setEditBizId, setAddBizForm,
  setShowAddBiz, setOwnerView, setSelected, navigate,
  doSignOut, toast$, viewStyle, setUser, authChecked,
  setShowAdmin, onPreloadAdmin, setStoreAdminBiz
}) {
  const { t, lang } = useTranslation();
  const isOpen = isOpenNow;
  const { installPromptEvent, setInstallPromptEvent, unreadNotifCount, unreadAdminNotifCount, themeMode, setThemeMode, activeCity } = useUIStore();
  const { events, loadMyBiz, cities } = useDataStore();
  const ctx = useAppContext();
  const { savedEventIds, setSelectedEvent } = ctx;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  const location = useLocation();
  const deepLinkHandled = useRef(false);

  // Abre el formulario de edición de un negocio (AddBizModal en modo
  // edición del dueño). Lo usan el menú, la tarjeta de Mis solicitudes y
  // el enlace profundo de la notificación «Se requieren cambios».
  const openBizEdit = (b) => {
    if (!b) return;
    setEditBizId(b.id);
    setAddBizForm(bizToForm(b));
    setShowAddBiz(true);
  };

  // Al entrar a /cuenta se recargan mis negocios: si el admin pidió
  // cambios mientras la app estaba abierta, la tarjeta ya no muestra
  // un «En revisión» viejo.
  useEffect(() => {
    if (!user) return;
    loadMyBiz(user.id)?.catch?.(() => {});
  }, [user, loadMyBiz]);

  // Enlace profundo ?editarNegocio=<id> (notificación «Se requieren
  // cambios»): abre la edición de ese negocio y limpia la URL.
  useEffect(() => {
    if (deepLinkHandled.current) return;
    const bizId = parseEditBizDeepLink(`${location.pathname}${location.search}`);
    if (!bizId) return;
    const b = myBizList.find(x => x.id === bizId);
    if (!b) return;
    deepLinkHandled.current = true;
    openBizEdit(b);
    window.history.replaceState(null, '', '/cuenta');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myBizList, location]);

  const [isEditingProfile, setIsEditingProfile] = useState(false);
  // Hoja de Ajustes (23 Nov 2026, Jonathan): el engranaje del encabezado
  // abre esta hoja; «Editar perfil» abre el modal de siempre y
  // «Eliminar mi cuenta» vive aquí dentro, ya no suelta en Mi Perfil.
  const [showSettings, setShowSettings] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhoto, setEditPhoto] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  // Check de confirmación: al guardar el perfil se reproduce una sola
  // vez en el modal y luego se cierra.
  const [showCheck, setShowCheck] = useState(false);
  const [ordersBiz, setOrdersBiz] = useState(null);
  const [ordersTab, setOrdersTab] = useState('pedidos');
  const [showMyOrders, setShowMyOrders] = useState(false);
  // Herramienta abierta (null = panel cerrado): divisas / dividir /
  // propina / frases. Se abre directo en la que se tocó.
  const [herramienta, setHerramienta] = useState(null);
  // Pedidos nuevos por negocio para el badge de «Pedidos» en Mi
  // Negocio (como el punto rojo de AdminNotifs). Sin tabla o sin
  // permiso el conteo es 0 y el badge simplemente no sale.
  const [newOrdersByBiz, setNewOrdersByBiz] = useState({});
  const orderBizIdsKey = myBizList
    .filter(b => b.status === 'approved' && canReceivePanelOrders(b))
    .map(b => b.id).join(',');
  // Aviso/sonido de pedido nuevo también en Mi Negocio (14 dic 2026,
  // Jonathan): si el conteo de nuevos sube entre lecturas, suena un
  // aviso corto y sale un toast; el badge ya marca el número. La
  // primera lectura no avisa (esos pedidos ya estaban). El sonido
  // exige interacción previa: el primer toque en Mi Perfil lo
  // desbloquea; sin toque, solo badge + toast.
  const prevNewCountsRef = useRef(null);
  const toastRef = useRef(toast$);
  toastRef.current = toast$;
  const tRef = useRef(t);
  tRef.current = t;
  useEffect(() => {
    if (!user || !orderBizIdsKey) return undefined;
    let alive = true;
    const unlock = () => unlockNewOrderSound();
    window.addEventListener('pointerdown', unlock);
    const refresh = async () => {
      const ids = orderBizIdsKey.split(',');
      const counts = await Promise.all(ids.map(id => countNewOrders(sb, id)));
      if (!alive) return;
      const next = Object.fromEntries(ids.map((id, i) => [id, counts[i]]));
      const prev = prevNewCountsRef.current;
      if (prev) {
        const fresh = ids.reduce((sum, id) => sum + Math.max(0, (next[id] || 0) - (prev[id] || 0)), 0);
        if (fresh > 0) {
          playNewOrderSound();
          toastRef.current?.(fresh === 1
            ? tRef.current('pedidos_nuevo_aviso', '¡Entró un pedido nuevo!')
            : tRef.current('pedidos_nuevos_aviso', '¡Entraron ${n} pedidos nuevos!', { n: fresh }));
        }
      }
      prevNewCountsRef.current = next;
      setNewOrdersByBiz(next);
    };
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener('pointerdown', unlock);
    };
  }, [user, orderBizIdsKey]);
  const [loyaltyDesignerBiz, setLoyaltyDesignerBiz] = useState(null);
  const [menuDesignerBiz, setMenuDesignerBiz] = useState(null);

  // Eliminar cuenta (Guideline 2.1 de Apple): la hoja va con createPortal
  // a document.body — la raíz de Mi Perfil lleva transform y atrapa el
  // fixed (misma lección que la confirmación de borrar cliente, PR #380).
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState("");

  const [myClaims, setMyClaims] = useState([]);
  useEffect(() => {
    if (authChecked && !user) {
      navigate("home");
    }
  }, [authChecked, user, navigate]);

  useEffect(() => {
    if (!user) return;
    sb.get("business_claims", `?user_id=eq.${user.id}`).then(res => {
       
      if (Array.isArray(res)) setMyClaims(res);
    });
  }, [user]);

  // Mis eventos privados (no salen en el store: se leen directo por dueño).
  // Sección oculta desde el 15 dic 2026 (PRIVATE_EVENTS_UI_ENABLED):
  // ni se lee la lista ni se pinta; los eventos existentes no se tocan.
  const [myPrivateEvents, setMyPrivateEvents] = useState([]);
  useEffect(() => {
    if (!user || !PRIVATE_EVENTS_UI_ENABLED) return;
    sb.get("events", `?user_id=eq.${user.id}&visibility=eq.private&order=date.desc&limit=20`).then(res => {
      if (Array.isArray(res)) setMyPrivateEvents(res);
    }).catch(() => {});
  }, [user]);

  const formatPrivateDate = (ev) => {
    if (!ev?.date) return "";
    try { return new Date(ev.date + "T00:00:00").toLocaleDateString(lang === 'en' ? 'en-US' : 'es-MX', { day: "numeric", month: "short", year: "numeric" }); } catch { return ev.date; }
  };

  // Borrar un evento privado para todos (solo el anfitrión lo ve: la lista
  // ya es solo de eventos propios, pero el criterio se exige explícito).
  const [deletingPrivateId, setDeletingPrivateId] = useState(null);
  // Si el evento se borra desde su detalle (modal), la tarjeta se quita
  // de esta lista sin recargar.
  useEffect(() => {
    const onDeleted = (e) => {
      const id = e?.detail?.id;
      if (id) setMyPrivateEvents(list => list.filter(item => item.id !== id));
    };
    window.addEventListener(PRIVATE_EVENT_DELETED_EVENT, onDeleted);
    return () => window.removeEventListener(PRIVATE_EVENT_DELETED_EVENT, onDeleted);
  }, []);
  const confirmDeletePrivateEvent = async (ev) => {
    if (!ev?.id || deletingPrivateId) return;
    const ok = window.confirm(t("cuenta_eliminar_evento_confirmar", "¿Eliminar «${title}» para todos? Esta acción no se puede deshacer. Se borra el evento, las confirmaciones de asistencia y el chat.", { title: ev.title || '' }));
    if (!ok) return;
    setDeletingPrivateId(ev.id);
    try {
      await deletePrivateEvent({ db: sb, deleteImage: cloudDelete, event: ev });
      setMyPrivateEvents(list => list.filter(item => item.id !== ev.id));
      toast$(t("cuenta_evento_eliminado", "Evento eliminado"));
    } catch (err) {
      toast$(t("cuenta_evento_no_eliminado", "No se pudo eliminar el evento, inténtalo de nuevo"));
    } finally {
      setDeletingPrivateId(null);
    }
  };

  // Eliminar la cuenta: el servidor borra los datos personales y luego
  // el usuario de Auth. Si algo falla, el error se muestra en la hoja y
  // la sesión sigue abierta (la cuenta queda intacta). Si va bien, se
  // cierra la sesión local y se avisa. Sin doSignOut: ese flujo intenta
  // desvincular el token push con una sesión que ya no existe.
  const confirmDeleteAccount = async () => {
    if (deletingAccount) return;
    setDeletingAccount(true);
    setDeleteAccountError("");
    try {
      const r = await fetch('/api/delete-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sb._token || ''}` },
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d?.deleted) throw new Error(d?.error || t("cuenta_no_eliminada", "No se pudo eliminar tu cuenta, inténtalo de nuevo"));
      await sb.signOut();
      setUser(null);
      try {
        localStorage.removeItem('cg_saved_ev');
        localStorage.removeItem('cg_push_token');
        localStorage.removeItem('cg_web_push_token');
      } catch { /* la limpieza local es best-effort: la cuenta ya se borró */ }
      setShowDeleteAccount(false);
      navigate("home");
      toast$(t("cuenta_eliminada", "Tu cuenta fue eliminada"));
    } catch (err) {
      setDeleteAccountError(err?.message || t("cuenta_no_eliminada", "No se pudo eliminar tu cuenta, inténtalo de nuevo"));
    } finally {
      setDeletingAccount(false);
    }
  };

  const startEditProfile = () => {
    setEditName(user?.user_metadata?.name || profile?.name || user.email?.split("@")[0] || "");
    setEditPhoto(user?.user_metadata?.avatar_url || profile?.avatar_url || "");
    setIsEditingProfile(true);
  };

  const saveProfile = async () => {
    setSavingProfile(true);
    try {
      await sb.updateUser({ data: { name: editName, avatar_url: editPhoto } });
      const refreshed = await sb.refresh();
      const updatedUser = refreshed?.user;
      if (updatedUser) {
        setUser(updatedUser);
        await sb.patch("profiles", updatedUser.id, { name: editName, avatar_url: editPhoto }).catch(() => {});
        const authSt = useAuthStore.getState();
        if (authSt.profile) authSt.setProfile({ ...authSt.profile, name: editName, avatar_url: editPhoto });
      }
      // El modal no se cierra de inmediato: primero se reproduce el
      // check de confirmación y al terminar se cierra (onDone).
      setShowCheck(true);
      toast$(t("perfil_actualizado", "Perfil actualizado ✓"));
    } catch (e) {
      toast$(e.message);
    } finally {
      setSavingProfile(false);
    }
  };

  // Orden (12 Nov 2026, propuesta C elegida por Jonathan): «Mi actividad»
  // vuelve arriba, recortada (el modo oscuro y la edición de perfil se
  // mudaron al encabezado, con botones grandes). El 14 dic 2026 se suma
  // «Mis pedidos» del cliente, primero, con el estado de cada pedido.
  // «Mi Negocio» queda después: primero Pedidos, después Clientes,
  // después Reservaciones (14 dic 2026, Jonathan) y el resto como antes.
  const menuGroups = [
    {
      title: t("cuenta_mi_actividad", "Mi actividad"),
      items: [
        { label: t("mis_pedidos", "Mis pedidos"), icon: "shopping-bag", act: "my_orders" },
        { label: t("mis_favoritos", "Mis Favoritos"), icon: "heart", act: "favs" },
        { label: t("notificaciones", "Notificaciones"), icon: "bell", act: "user_notifs" },
        ...(isAdmin ? [{ label: t("cuenta_notif_admin", "Notificaciones de Admin"), icon: "shield", act: "admin_notifs" }] : [])
      ]
    },
    {
      title: myBizList.filter(b => b.status === "approved").length === 1
        ? `${t("mi_negocio", "Mi Negocio")} (${myBizList.filter(b => b.status === "approved")[0].name})`
        : t("mi_negocio", "Mi Negocio"),
      items: [
        ...myBizList.filter(b => b.status === "approved").flatMap(b => {
          const items = [];
          const isPaidPlan = b.plan && b.plan !== "free" && b.plan !== "gratis";
          // Reservaciones y tarjetas de lealtad son de Fideliza (15 nov
          // 2026): los valores viejos ('premium') y el del webhook
          // ('elite') cuentan igual que 'fideliza'. Las reservas de los
          // 14 Destacado eran solo enlaces externos (0 reservas reales),
          // así que nadie pierde nada con el cambio.
          const isFidelizaTier = ["premium", "elite", "fideliza"].includes(b.plan);
          // Primero Pedidos, después Clientes, después Reservaciones
          // (14 dic 2026, Jonathan): lo del día a día arriba. Pedidos y
          // clientes solo con plan que recibe pedidos; esta lista ya es
          // solo de negocios propios aprobados, y la RLS limita la
          // lectura al dueño. «Pedidos» lleva badge con los nuevos.
          if (canReceivePanelOrders(b)) {
            items.push(
              { label: t("pedidos_titulo", "Pedidos"), icon: "shopping-bag", act: `owner_orders_${b.id}`, badge: newOrdersByBiz[b.id] || 0 },
              { label: t("pedidos_clientes", "Clientes"), icon: "user", act: `owner_customers_${b.id}` }
            );
          }
          if (isFidelizaTier) {
            items.push({ label: t("reservaciones", "Reservaciones"), icon: "calendar", act: `owner_res_${b.id}` });
          }
          // «Compartir mi negocio» y «Compartir mi menú» ya no van en
          // Mi Negocio (14 dic 2026, Jonathan): solo se quitan esas
          // filas; el kit/centro de compartir no se borra. Orden:
          // Pedidos, Clientes, Reservaciones primero.
          if (isPaidPlan) {
            items.push(
              { label: t("cuenta_estadisticas", "Estadísticas"), icon: "trending", act: `owner_stats_${b.id}` }
            );
          }
          if (isFidelizaTier) {
            items.push(
              { label: t("cuenta_tarjetas_lealtad", "Tarjetas de Lealtad (Wallet)"), icon: "award", act: `owner_loyalty_${b.id}` },
              { label: t("editar_menu_cat", "Editar menú o catálogo"), icon: "list", act: `owner_menu_${b.id}` }
            );
          }
          items.push(
            { label: t("diseno_menu", "Diseño de mi menú"), icon: "sliders", act: `owner_menu_style_${b.id}` },
            { label: t("editar_negocio", "Editar negocio"), icon: "edit", act: `owner_edit_${b.id}` }
          );
          return items;
        }),
        { label: t("ver_planes", "Ver planes"), icon: "award", act: "business_plans" },
        // Solo 1 negocio por cuenta: si ya tiene uno (en cualquier estado),
        // no se muestra «Agregar mi negocio».
        ...((myBizList?.length || 0) > 0 ? [] : [{ label: t("agregar_negocio", "Agregar mi negocio"), icon: "plus", act: "add_biz" }]),
      ]
    }
  ];

  const handleMenuAction = (act) => {
    if (act === "no_op") return;
    if (act === "privacy") navigate("privacy");
    if (act === "install_pwa") {
      if (installPromptEvent) { installPromptEvent.prompt(); installPromptEvent.userChoice.then(r => { if (r.outcome === 'accepted') setInstallPromptEvent(null); }); }
      else if (isIOS) toast$(t("instruccion_ios", "Toca 'Compartir' ⬆ y luego 'Agregar a Inicio' 📱"));
    } else if (act === "edit_profile") startEditProfile();
    else if (act === "my_orders") setShowMyOrders(true);
    else if (act === "favs") navigate("favs");
    else if (act === "itineraries") navigate("itineraries");
    else if (act === "business_plans") navigate("/negocios"); // «Ver planes» lleva a /negocios, la página de planes
    else if (act === "add_biz") { if (!user) { setShowAuth(true); return; } const first = myBizList?.[0]; if (first) { openBizEdit(first); return; } setShowAddBiz(true); }
    else if (act === "about") navigate("about");
    else if (act === "user_notifs") navigate("user_notifs");
    else if (act === "admin_notifs") navigate("admin_notifs");
    else if (act === "clear_cache") { if ('serviceWorker' in navigator) { caches.keys().then(n => Promise.all(n.map(c => caches.delete(c)))); } window.location.reload(true); }
    // OJO: el prefijo largo «owner_menu_style_» va ANTES que «owner_menu_»:
    // «owner_menu_style_<id>» también empieza por «owner_menu_», así que si
    // la rama corta va primero se traga el tap y el diseñador nunca abre.
    else if (act.startsWith("owner_menu_style_")) {
      const b = myBizList.find(x => x.id === act.replace("owner_menu_style_", ""));
      if (b) { setMenuDesignerBiz(b); }
    }
    else if (act.startsWith("owner_orders_")) {
      const b = myBizList.find(x => x.id === act.replace("owner_orders_", ""));
      if (b) { setOrdersTab('pedidos'); setOrdersBiz(b); }
    }
    else if (act.startsWith("owner_customers_")) {
      const b = myBizList.find(x => x.id === act.replace("owner_customers_", ""));
      if (b) { setOrdersTab('clientes'); setOrdersBiz(b); }
    }
    else if (act.startsWith("owner_menu_")) {
      const b = myBizList.find(x => x.id === act.replace("owner_menu_", ""));
      if (b) { setStoreAdminBiz(b); }
    }
    else if (act.startsWith("owner_loyalty_")) {
      const b = myBizList.find(x => x.id === act.replace("owner_loyalty_", ""));
      if (b) { setLoyaltyDesignerBiz(b); }
    }
    else if (act.startsWith("owner_edit_")) {
      const b = myBizList.find(x => x.id === act.replace("owner_edit_", ""));
      if (b) openBizEdit(b);
    }
    else if (act.startsWith("owner_res_")) {
      const b = myBizList.find(x => x.id === act.replace("owner_res_", ""));
      if (b) {
        setOwnerView(b);
        navigate("/manage/" + (b.slug || b.id));
      }
    }
    else if (act.startsWith("owner_stats_")) {
      const b = myBizList.find(x => x.id === act.replace("owner_stats_", ""));
      if (b) {
        setOwnerView(b);
        navigate("/stats/" + (b.slug || b.id));
      }
    }
  };

  // Precarga del chunk del panel al tocar la fila (pointerdown, antes
  // de que el click abra): en 4G el panel ya va bajando y al abrir no
  // se queda la pantalla igual como si el tap no hubiera hecho nada.
  const preloadPanelForAct = (act) => {
    if (act === "my_orders") MyOrdersPanel.preload?.();
    else if (act.startsWith("owner_orders_") || act.startsWith("owner_customers_")) OwnerOrdersPanel.preload?.();
  };

  // Mientras baja el chunk del panel se ve esto (antes fallback null:
  // el tap no mostraba nada y parecía que «no abre»). Mismo zIndex que
  // los paneles (9500) para que no parpadee el fondo al llegar.
  const panelLoadingFallback = (
    <div role="status" aria-label={t("cargando", "Cargando...")} style={{ position: "fixed", inset: 0, zIndex: 9500, background: T.white, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <ThreeDots size={9} gap={8} color={T.sub} />
    </div>
  );

  return (
    // Fondo transparente: en oscuro deja ver la aurora global fija de
    // App (CosmicBackground); en claro ya no hay aurora (15 dic 2026,
    // Jonathan) y se ve el gris suave neutro #F4F4F5 del body. Las
    // tarjetas y modales conservan su superficie T.white.
    <div style={{ paddingBottom: 84, background: "transparent", minHeight: "100vh", ...viewStyle }}>
      {user ? (<>

        {/* ── EDIT PROFILE MODAL ── */}
        {isEditingProfile && createPortal(
          <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 9000, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "40px 16px 20px" }} onClick={() => setIsEditingProfile(false)}>
            <div style={{ width: "100%", maxWidth: 420, background: T.white, borderRadius: 24, padding: "28px 24px 28px", animation: "fadeUp .35s cubic-bezier(.34,1.1,.64,1) both", boxShadow: "0 20px 40px rgba(0,0,0,0.2)" }} onClick={e => e.stopPropagation()}>
              <div style={{ fontWeight: 800, fontSize: 17, color: T.text, marginBottom: 20, textAlign: "center" }}>{t("editar_perfil_title", "Editar Perfil")}</div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 20 }}>
                {editPhoto ? (
                  <div style={{ position: "relative" }}>
                    <img src={editPhoto} alt={t("cuenta_alt_foto_seleccionada", "Foto de perfil seleccionada")} style={{ width: 80, height: 80, borderRadius: "50%", objectFit: "cover" }} />
                    <button onClick={() => setEditPhoto("")} style={{ position: "absolute", top: -4, right: -4, background: T.red, color: "#fff", border: "none", width: 22, height: 22, borderRadius: "50%", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="x" size={11} color="#fff" /></button>
                  </div>
                ) : (
                  <div style={{ width: 80, height: 80, borderRadius: "50%", background: T.bg, border: `1.5px dashed ${T.border}`, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                    <Uploader avatarMode={true} onDone={url => setEditPhoto(url)} label={t("foto", "Foto")} aspect={1} />
                  </div>
                )}
              </div>
              <label style={{ fontSize: 11, fontWeight: 700, color: T.sub, textTransform: "uppercase", letterSpacing: .6, marginBottom: 6, display: "block" }}>{t("nombre", "Nombre")}</label>
              <input value={editName} onChange={e => setEditName(e.target.value)} placeholder={t("tu_nombre", "Tu nombre")} style={{ width: "100%", padding: "12px 14px", border: `1.5px solid ${T.border}`, background: "transparent", borderRadius: 12, fontSize: 15, color: T.text, fontFamily: "inherit", marginBottom: 20 }} />
              <div style={{ display: "flex", gap: 10 }}>
                {showCheck ? (
                  <div style={{ flex: 1 }}>
                    <CheckConfirmacion show size={72} onDone={() => { setShowCheck(false); setIsEditingProfile(false); }} />
                  </div>
                ) : (<>
                  <button onClick={() => setIsEditingProfile(false)} style={{ flex: 1, padding: "12px 0", background: T.bg, border: `1px solid ${T.border}`, borderRadius: 12, fontWeight: 700, fontSize: 14, color: T.text, cursor: "pointer", fontFamily: "inherit" }}>{t("cancelar", "Cancelar")}</button>
                  <button onClick={saveProfile} disabled={savingProfile} style={{ flex: 1, padding: "12px 0", background: T.green, border: "none", borderRadius: 12, fontWeight: 700, fontSize: 14, color: T.dark ? "#18181B" : "#FFFFFF", cursor: "pointer", fontFamily: "inherit", opacity: savingProfile ? 0.7 : 1 }}>{savingProfile ? t("guardando", "Guardando...") : t("guardar", "Guardar")}</button>
                </>)}
              </div>
            </div>
          </div>
        , document.body)}

        {/* ── HOJA DE AJUSTES ── */}
        {/* El engranaje del encabezado abre esta hoja (23 Nov 2026):
            «Editar perfil» abre el modal de siempre, «Cerrar sesión»
            cierra la sesión (24 Nov 2026: se mudó aquí desde la sección
            SEGURIDAD) y «Eliminar mi cuenta» vive aquí dentro, en rojo
            y con su confirmación — ya no sueltos al final de Mi Perfil.
            Con createPortal a document.body por la misma razón que la
            confirmación de borrar (PR #380). */}
        {showSettings && createPortal(
          <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 9000, display: "flex", alignItems: "center", justifyContent: "center", padding: "20px" }} onClick={() => setShowSettings(false)}>
            <div style={{ width: "100%", maxWidth: 420, background: T.white, borderRadius: 24, padding: "28px 24px", animation: "scaleFadeIn .25s cubic-bezier(.34,1.1,.64,1) both", boxShadow: "0 20px 40px rgba(0,0,0,0.2)" }} onClick={e => e.stopPropagation()}>
              <div style={{ fontWeight: 800, fontSize: 17, color: T.text, marginBottom: 16, textAlign: "center" }}>{t("cuenta_ajustes", "Ajustes")}</div>
              <button onClick={() => { setShowSettings(false); startEditProfile(); }} style={{ width: "100%", padding: "13px 4px", background: "transparent", border: "none", fontSize: 15, fontWeight: 600, color: T.text, cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", gap: 12, textAlign: "left" }}>
                <Icon name="edit" size={18} color={T.text} /> {t("editar_perfil", "Editar perfil")}
              </button>
              <button onClick={() => { setShowSettings(false); doSignOut(); }} style={{ width: "100%", padding: "13px 4px", background: "transparent", border: "none", fontSize: 15, fontWeight: 600, color: T.text, cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", gap: 12, textAlign: "left" }}>
                <Icon name="log-out" size={18} color={T.text} /> {t("cerrar_sesion", "Cerrar sesión")}
              </button>
              <div style={{ height: 1, background: T.border, margin: "4px 0" }} />
              <button onClick={() => { setShowSettings(false); setDeleteAccountError(""); setShowDeleteAccount(true); }} style={{ width: "100%", padding: "13px 4px", background: "transparent", border: "none", fontSize: 15, fontWeight: 600, color: "#D94F3D", cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", gap: 12, textAlign: "left" }}>
                <Icon name="trash" size={18} color="#D94F3D" /> {t("cuenta_eliminar_cuenta", "Eliminar mi cuenta")}
              </button>
              <button onClick={() => setShowSettings(false)} style={{ width: "100%", padding: "12px 0", marginTop: 16, background: T.bg, border: `1px solid ${T.border}`, borderRadius: 12, fontWeight: 700, fontSize: 14, color: T.text, cursor: "pointer", fontFamily: "inherit" }}>{t("cancelar", "Cancelar")}</button>
            </div>
          </div>
        , document.body)}

        {/* ── MIS PEDIDOS DEL CLIENTE ── */}
        {/* Boundary de modal (autoRetry false): si el chunk falla, el
            aviso con Reintentar queda en el panel y NO remonta ni
            recarga Mi Perfil (el «solo se actualiza ahí» del 14 dic).
            Solo un chunk obsoleto evidente tras despliegue recarga
            una vez limpiando cachés, como el resto de la app. */}
        {showMyOrders && createPortal(
          <ErrorBoundary autoRetry={false}>
            <Suspense fallback={panelLoadingFallback}>
              <MyOrdersPanel T={T} dark={dark} onClose={() => setShowMyOrders(false)} />
            </Suspense>
          </ErrorBoundary>
        , document.body)}

        {/* ── HERRAMIENTAS ── */}
        {/* Mismo boundary de modal que Mis pedidos: si el chunk falla,
            el aviso queda en el panel y Mi Perfil no se remonta. */}
        {herramienta && createPortal(
          <ErrorBoundary autoRetry={false}>
            <Suspense fallback={panelLoadingFallback}>
              <HerramientasPanel
                key={herramienta}
                T={T}
                dark={dark}
                toast$={toast$}
                activeCity={activeCity}
                cities={cities}
                initialTool={herramienta}
                onClose={() => setHerramienta(null)}
              />
            </Suspense>
          </ErrorBoundary>
        , document.body)}

        {/* ── PEDIDOS Y CLIENTES DEL NEGOCIO ── */}
        {ordersBiz && createPortal(
          <ErrorBoundary autoRetry={false}>
          <Suspense fallback={panelLoadingFallback}>
            <OwnerOrdersPanel
              // Key por negocio+pestaña: «Clientes» remonta el panel
              // ya en Clientes y «Pedidos» ya en Pedidos, sin heredar
              // la pestaña de la apertura anterior.
              key={`${ordersBiz.id}-${ordersTab}`}
              biz={ordersBiz}
              T={T}
              dark={dark}
              toast$={toast$}
              initialTab={ordersTab}
              onClose={() => {
                setOrdersBiz(null);
                // Al cerrar, el badge refleja los estados que el
                // dueño acaba de mover sin esperar al refresco.
                countNewOrders(sb, ordersBiz.id).then(n => {
                  if (prevNewCountsRef.current) {
                    prevNewCountsRef.current = { ...prevNewCountsRef.current, [ordersBiz.id]: n };
                  }
                  setNewOrdersByBiz(prev => ({ ...prev, [ordersBiz.id]: n }));
                }).catch(() => {});
              }}
            />
          </Suspense>
          </ErrorBoundary>
        , document.body)}

        {/* ── HEADER USER INFO ── */}
        {/* Propuesta C (12 Nov 2026, elegida por Jonathan): avatar centrado
            con nombre y correo centrados y alineados a él; en la misma
            fila del avatar, dos botones redondos (44 px): editar
            a la izquierda (abre el mismo modal de edición de siempre) y
            tema a la derecha (el mismo ThemeToggle: setDark). La opción
            de horario automático no se pierde: queda como texto/botón
            pequeño bajo el botón de tema (igual que en ThemeToggle).
            El padding superior respeta el área segura (19 Nov 2026:
            avatar y botones quedaban pegados a la barra de estado del
            teléfono): en iOS baja por debajo de ella, en web queda en
            24 px como antes. */}
        <div style={{ padding: `${safeAreaTop(24)} 20px 24px`, background: "transparent", borderBottom: `1px solid ${T.border}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {/* Ajustes — botón redondo con engranaje (23 Nov 2026):
                antes era el lápiz que abría directo «Editar perfil»;
                ahora abre la hoja de Ajustes, donde viven Editar perfil
                y Eliminar mi cuenta. */}
            <button type="button" aria-label={t("cuenta_ajustes", "Ajustes")} title={t("cuenta_ajustes", "Ajustes")} onClick={() => setShowSettings(true)}
              style={{ width: 44, height: 44, minWidth: 44, borderRadius: "50%", background: T.bg, border: `1px solid ${T.border}`, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0, fontFamily: "inherit" }}>
              <Icon name="settings" size={20} color={T.text} />
            </button>
            {/* Avatar centrado */}
            <div style={{ flex: 1, display: "flex", justifyContent: "center" }}>
              {(() => {
                const avatarUrl = user?.user_metadata?.avatar_url || profile?.avatar_url;
                const initials = (user?.user_metadata?.name || profile?.name || user.email || "U").slice(0, 2).toUpperCase();
                return avatarUrl ? (
                  <img src={avatarUrl} alt={t("cuenta_alt_foto_usuario", "Foto de perfil del usuario")} style={{ width: 72, height: 72, borderRadius: "50%", objectFit: "cover", border: `2px solid ${T.border}` }} />
                ) : (
                  <div style={{ width: 72, height: 72, borderRadius: "50%", background: T.greenL, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26, fontWeight: 800, color: T.green, border: `2px solid ${T.border}` }}>{initials}</div>
                );
              })()}
            </div>
            {/* Tema — botón redondo (mismo ThemeToggle) + horario automático */}
            <div style={{ flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
              <div style={{ width: 44, height: 44, borderRadius: "50%", background: T.bg, border: `1px solid ${T.border}`, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                <ThemeToggle size={44} round />
              </div>
              {(!themeMode || themeMode === 'auto') ? (
                <span style={{ fontSize: 11, color: T.sub, textAlign: "center", whiteSpace: "nowrap" }}>{lang === 'en' ? 'Automatic' : 'Automático'}</span>
              ) : (
                <button type="button" onClick={() => setThemeMode('auto')} aria-label={lang === 'en' ? 'Use automatic schedule' : 'Usar horario automático'}
                  style={{ padding: 0, border: 0, background: "transparent", color: T.sub, fontFamily: "inherit", fontSize: 11, textDecoration: "underline", textUnderlineOffset: 2, cursor: "pointer", whiteSpace: "nowrap" }}>
                  {lang === 'en' ? 'Automatic' : 'Automático'}
                </button>
              )}
            </div>
          </div>
          <div style={{ textAlign: "center", marginTop: 12 }}>
            <div style={{ fontWeight: 900, fontSize: 20, color: T.text, marginBottom: 2, textAlign: "center" }}>{user?.user_metadata?.name || profile?.name || user.email?.split("@")[0]}</div>
            <div style={{ fontSize: 13, color: T.sub, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textAlign: "center" }}>{user.email}</div>
            {isAdmin && (
              <button onPointerDown={() => onPreloadAdmin?.()} onClick={() => setShowAdmin(true)} style={{ marginTop: 12, background: T.bg, border: `1px solid ${T.border}`, borderRadius: 10, padding: "6px 10px", fontSize: 11, fontWeight: 800, color: T.text, cursor: "pointer", fontFamily: "inherit", display: "inline-flex", alignItems: "center", gap: 5 }}>
                <Icon name="db" size={12} color={T.text} /> Admin
              </button>
            )}
          </div>
        </div>
        {/* ── MIS TARJETAS DE LEALTAD ── */}
        {/* Carrusel arriba del perfil (PR #242): las tarjetas activas del
            cliente aparecen aquí para tenerlas a la mano, sin ir al menú
            hamburguesa → «Recompensas». Si no tiene ninguna, el
            componente no renderiza nada y la página queda como antes. */}
        <ProfileLoyaltyCarousel user={user} T={T} dark={dark} />

        {/* ── WALLET ── */}
        {wallet.length > 0 && (
          <div style={{ padding: "16px 16px 0", marginBottom: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: T.sub, marginBottom: 12, textTransform: "uppercase", letterSpacing: 0.5 }}>{t("mi_billetera", "Mi Billetera")}</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {wallet.map(wId => {
                const c = coupons.find(x => x.id === wId);
                if (!c) return null;
                const b = biz.find(x => x.id === c.biz_id);
                const claimedAt = claimedCoupons ? claimedCoupons[wId] : null;
                let timeLeftStr = ""; let isExpired = false; let uniqueCode = c.code;
                if (claimedAt) {
                  const diff = 86400000 - (Date.now() - claimedAt);
                  if (diff <= 0) { isExpired = true; timeLeftStr = t("expirado", "Expirado"); }
                  else { const h = Math.floor(diff / 3600000); const m = Math.floor((diff % 3600000) / 60000); timeLeftStr = `${h}h ${m}m`; }
                  uniqueCode = c.code + "-" + claimedAt.toString().slice(-4);
                }
                return (
                  <div key={c.id} style={{ background: isExpired ? T.bg : "#F5F3FF", opacity: isExpired ? 0.7 : 1, borderRadius: 14, padding: "14px", border: `1.5px dashed ${isExpired ? T.border : "#7C3AED"}`, display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{ width: 42, height: 42, borderRadius: 10, background: isExpired ? T.border : "#7C3AED", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 900, fontSize: 14, flexShrink: 0 }}>{c.discount_pct}%</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: 14, color: T.text, textDecoration: isExpired ? "line-through" : "none" }}>{c.title}</div>
                      <div style={{ fontSize: 11, color: T.sub, marginTop: 2 }}>{b?.name}</div>
                      <div style={{ fontSize: 13, fontWeight: 900, color: isExpired ? T.sub : "#7C3AED", letterSpacing: 2, marginTop: 4 }}>{claimedAt ? uniqueCode : c.code}</div>
                    </div>
                    {claimedAt && <div style={{ fontSize: 10, fontWeight: 800, color: isExpired ? "#DC2626" : "#16A34A", flexShrink: 0 }}>{isExpired ? t("expirado", "Expirado") : timeLeftStr}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── NOTIFICACIONES DEL DISPOSITIVO ── */}
        {/* Botón «Activar notificaciones»: es la única forma de pedir el
            permiso en iOS (el registro automático solo corre si ya está
            concedido). Si el permiso ya está concedido no renderiza nada. */}
        <div style={{ padding: "0 16px" }}>
          <NotificationSettings T={T} />
        </div>

        {/* ── MENU GROUPS ── */}
        <div style={{ padding: "8px 16px 0", textAlign: "left" }}>
          {menuGroups.map((group, gIdx) => (
            <Fragment key={group.title}>
            <div style={{ marginBottom: 24 }}>
              <div style={{ fontSize: 20, fontWeight: 800, color: T.text, marginBottom: 16, marginLeft: 8, letterSpacing: "-0.5px", textAlign: "left" }}>{group.title}</div>
              <div style={{ background: "transparent", borderRadius: 16, overflow: "hidden" }}>
                {group.items.map(({ label, icon, act, badge }, i, arr) => {
                  return (
                    <div key={label} onPointerDown={() => preloadPanelForAct(act)} onClick={() => handleMenuAction(act)} style={{ display: "flex", alignItems: "center", gap: 14, padding: "16px 16px", borderBottom: i < arr.length - 1 ? `1px solid ${dark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)"}` : "none", cursor: "pointer", background: "transparent", transition: "background .15s" }}
                      onMouseEnter={e => e.currentTarget.style.background = dark ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.02)"}
                      onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                      <Icon name={icon} size={20} color={T.sub} sw={1.5} />
                      <span style={{ fontSize: 15, fontWeight: 500, color: T.text, flex: 1 }}>{label}</span>
                      {badge > 0 && (
                        <span role="status" aria-label={`${badge} pedidos nuevos`} style={{ minWidth: 20, height: 20, padding: "0 6px", borderRadius: 999, background: "#FF3B30", color: "#fff", fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{badgeText(badge)}</span>
                      )}
                      {act === "user_notifs" && unreadNotifCount > 0 && (
                        <span style={{ minWidth: 20, height: 20, padding: "0 6px", borderRadius: 999, background: "#FF3B30", color: "#fff", fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{badgeText(unreadNotifCount)}</span>
                      )}
                      {/* Punto rojo de admin sin ver (11 dic 2026): hay
                          actividad nueva desde la última vez que se
                          abrió «Notificaciones de Admin». */}
                      {act === "admin_notifs" && unreadAdminNotifCount > 0 && (
                        <span role="status" aria-label={`${unreadAdminNotifCount} notificaciones de admin sin ver`} style={{ width: 10, height: 10, borderRadius: "50%", background: "#FF3B30", flexShrink: 0 }} />
                      )}
                      <Icon name="chevron" size={16} color={dark ? "#71717A" : T.border} sw={2} />
                    </div>
                  );
                })}
              </div>
            </div>
            {/* ── HERRAMIENTAS ── */}
            {/* Tras «Mi actividad» y antes de «Mi Negocio» (15 dic
                2026, Jonathan eligió Mi Perfil): rejilla compacta 2×2
                para no empujar Pedidos/Clientes/Reservaciones fuera
                de la pantalla; cada botón abre el panel lazy directo
                en esa herramienta (precarga al tocar, como los demás
                paneles). */}
            {gIdx === 0 && (
              <div style={{ marginBottom: 24 }}>
                <div style={{ fontSize: 20, fontWeight: 800, color: T.text, marginBottom: 16, marginLeft: 8, letterSpacing: "-0.5px", textAlign: "left" }}>{t("herramientas_titulo", "Herramientas")}</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  {[
                    { id: "divisas", icon: "refresh", label: t("herramientas_divisas", "Divisas") },
                    { id: "dividir", icon: "user", label: t("herramientas_dividir", "Dividir cuenta") },
                    { id: "propina", icon: "wallet", label: t("herramientas_propina", "Propina") },
                    { id: "frases", icon: "book-open", label: t("herramientas_frases", "Frases útiles") },
                  ].map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onPointerDown={() => HerramientasPanel.preload?.()}
                      onClick={() => setHerramienta(h.id)}
                      style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 12px", borderRadius: 14, cursor: "pointer", fontFamily: "inherit", fontSize: 15, fontWeight: 700, textAlign: "left", border: `1px solid ${T.border}`, background: T.white, color: T.text }}
                    >
                      <Icon name={h.icon} size={20} color={T.sub} sw={1.5} />
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            </Fragment>
          ))}
        </div>

        {/* ── MIS RESERVACIONES ── */}
        {/* 29 Nov 2026 (Jonathan): las reservaciones del cliente en Mi
            Perfil, próximas arriba y cancelación con confirmación en la
            propia fila. Las canceladas pasan al historial. */}
        <MyReservations user={user} biz={biz} T={T} dark={dark} toast$={toast$} />

        {/* ── NEGOCIOS PENDIENTES ── */}
        {(myBizList.filter(b => b.status === "pending" || b.status === "needs_changes").length > 0 || myClaims.filter(c => c.status === "pending").length > 0) && (
          <div style={{ padding: "16px 16px 0" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: T.sub, marginBottom: 10, textTransform: "uppercase", letterSpacing: 0.5 }}>{t("mis_solicitudes", "Mis solicitudes")}</div>
            {myBizList.filter(b => b.status === "pending" || b.status === "needs_changes").map(b => (
              <BizRequestCard key={b.id} b={b} T={T} dark={dark} t={t} onEdit={openBizEdit} />
            ))}
            
            {myClaims.filter(c => c.status === "pending").map(claim => {
              const b = biz?.find(x => x.id === claim.business_id);
              if (!b) return null;
              return (
                <div key={claim.id} style={{ background: T.white, borderRadius: 12, padding: "12px 14px", marginBottom: 8, border: `1px solid ${T.border}` }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14, color: T.text }}>{b.name}</div>
                      <div style={{ fontSize: 11, color: T.sub, marginTop: 2 }}>{b.type || b.category}</div>
                    </div>
                    <span style={{ background: T.bg, color: T.text, border: `1px solid ${T.border}`, borderRadius: 20, padding: "3px 10px", fontSize: 10, fontWeight: 700, flexShrink: 0, marginLeft: 8 }}>{t("reclamo_revision", "Reclamo en revisión")}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}


        {/* ── MIS EVENTOS PRIVADOS ── */}
        {PRIVATE_EVENTS_UI_ENABLED && myPrivateEvents.length > 0 && (
          <div style={{ padding: "16px 16px 0" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: T.sub, marginBottom: 10, textTransform: "uppercase", letterSpacing: 0.5 }}>{t("cuenta_mis_eventos_privados", "Mis eventos privados")}</div>
            {myPrivateEvents.map(ev => (
              <div key={ev.id} style={{ background: T.white, borderRadius: 12, padding: "12px 14px", marginBottom: 8, border: `1px solid ${T.border}` }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14, color: T.text }}>🔒 {ev.title}</div>
                    <div style={{ fontSize: 11, color: T.sub, marginTop: 2 }}>{formatPrivateDate(ev)}{ev.time ? ` · ${ev.time}` : ""}{ev.venue_name ? ` · ${ev.venue_name}` : ""}</div>
                  </div>
                  <span style={{ background: T.bg, color: T.text, border: `1px solid ${T.border}`, borderRadius: 20, padding: "3px 10px", fontSize: 10, fontWeight: 700, flexShrink: 0, marginLeft: 8 }}>{t("cuenta_privado", "Privado")}</span>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={() => { navigator.clipboard?.writeText(privateEventUrl(ev)); toast$(t("cuenta_enlace_copiado", "Enlace secreto copiado")); }} style={{ flex: 1, padding: "9px 0", background: T.bg, border: `1px solid ${T.border}`, borderRadius: 10, fontSize: 13, fontWeight: 700, color: T.text, cursor: "pointer", fontFamily: "inherit" }}>{t("cuenta_copiar_enlace", "Copiar enlace")}</button>
                  <button onClick={() => setSelectedEvent(ev)} style={{ flex: 1, padding: "9px 0", background: T.text, border: "none", borderRadius: 10, fontSize: 13, fontWeight: 700, color: T.bg, cursor: "pointer", fontFamily: "inherit" }}>{t("cuenta_abrir_evento", "Abrir evento")}</button>
                </div>
                {isPrivateEventHost(ev, user?.id) && (
                  <button onClick={() => confirmDeletePrivateEvent(ev)} disabled={deletingPrivateId === ev.id} style={{ width: "100%", marginTop: 8, padding: "9px 0", background: "transparent", border: "none", fontSize: 13, fontWeight: 700, color: "#D94F3D", cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, opacity: deletingPrivateId === ev.id ? 0.6 : 1 }}>
                    <Icon name="trash" size={14} color="#D94F3D" /> {deletingPrivateId === ev.id ? t("cuenta_eliminando_evento", "Eliminando…") : t("cuenta_eliminar_evento", "Eliminar evento")}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}


        {/* ── CONFIRMACIÓN DE ELIMINAR CUENTA ── */}
        {showDeleteAccount && createPortal(
          <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 9000, display: "flex", alignItems: "center", justifyContent: "center", padding: "20px" }} onClick={() => { if (!deletingAccount) setShowDeleteAccount(false); }}>
            <div style={{ width: "100%", maxWidth: 420, background: T.white, borderRadius: 24, padding: "28px 24px", animation: "scaleFadeIn .25s cubic-bezier(.34,1.1,.64,1) both", boxShadow: "0 20px 40px rgba(0,0,0,0.2)" }} onClick={e => e.stopPropagation()}>
              <div style={{ fontWeight: 800, fontSize: 17, color: T.text, marginBottom: 12, textAlign: "center" }}>{t("cuenta_eliminar_cuenta_titulo", "¿Eliminar tu cuenta?")}</div>
              <p style={{ fontSize: 14, color: T.sub, lineHeight: 1.5, margin: "0 0 20px 0", textAlign: "center" }}>{t("cuenta_eliminar_cuenta_desc", "Se borran para siempre tus favoritos, tus tarjetas de lealtad y tus sellos, tus reservaciones y los eventos que creaste. Tus negocios siguen publicados, pero quedan sin dueño.")}</p>
              {deleteAccountError && (
                <div style={{ background: "#FEF2F2", border: "1px solid #FECACA", color: "#DC2626", borderRadius: 12, padding: "10px 12px", fontSize: 13, fontWeight: 600, marginBottom: 16 }}>{deleteAccountError}</div>
              )}
              <div style={{ display: "flex", gap: 10 }}>
                <button onClick={() => setShowDeleteAccount(false)} disabled={deletingAccount} style={{ flex: 1, padding: "12px 0", background: T.bg, border: `1px solid ${T.border}`, borderRadius: 12, fontWeight: 700, fontSize: 14, color: T.text, cursor: "pointer", fontFamily: "inherit", opacity: deletingAccount ? 0.6 : 1 }}>{t("cancelar", "Cancelar")}</button>
                <button onClick={confirmDeleteAccount} disabled={deletingAccount} style={{ flex: 1, padding: "12px 0", background: "#DC2626", border: "none", borderRadius: 12, fontWeight: 700, fontSize: 14, color: "#fff", cursor: "pointer", fontFamily: "inherit", opacity: deletingAccount ? 0.7 : 1 }}>{deletingAccount ? t("cuenta_eliminar_cuenta_eliminando", "Eliminando…") : t("cuenta_eliminar_cuenta_confirmar", "Eliminar mi cuenta")}</button>
              </div>
            </div>
          </div>
        , document.body)}

      </>) : !authChecked ? (
        <div style={{ padding: "88px 26px 0", textAlign: "center", opacity: 0.6 }}>
          <div style={{ width: 68, height: 68, borderRadius: 18, background: T.border, margin: "0 auto 18px", animation: "pulse 1.5s infinite" }} />
          <div style={{ width: 140, height: 28, borderRadius: 8, background: T.border, margin: "0 auto" }} />
        </div>
      ) : null}

      {/* ── FOOTER ── */}
      <Footer />

      {/* ── LOYALTY DESIGNER MODAL ── */}
      {loyaltyDesignerBiz && (
        <LoyaltyDesigner 
          business={loyaltyDesignerBiz} 
          onClose={() => setLoyaltyDesignerBiz(null)} 
          T={T} 
        />
      )}

      {/* ── MENU STYLE DESIGNER MODAL ── */}
      {/* Con createPortal a document.body: la raíz de esta vista lleva
          transform (viewStyle) y eso atrapa los position: fixed de sus
          hijos (el diseñador quedaba dentro de la página de Mi Perfil,
          la barra inferior pintaba por encima y no se podía bajar hasta
          Guardar). En el body, el fixed es el viewport de verdad. */}
      {menuDesignerBiz && createPortal(
        <MenuStyleDesigner
          business={menuDesignerBiz}
          onClose={() => setMenuDesignerBiz(null)}
          onSaved={() => loadMyBiz(user?.id)?.catch?.(() => {})}
          T={T}
        />,
        document.body
      )}
    </div>
  );
}
