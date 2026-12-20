import { useState, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import * as dbService from '../services/dbService';
import { Helmet } from "react-helmet-async";
import { useAppContext } from "../context/AppContext";
import { useUIStore } from "../store/useUIStore";
import { useDataStore } from "../store/useDataStore.js";
import { useAuthStore } from "../store/useAuthStore.js";
import { bookingLinkFor, bookingModalApplies } from "../lib/bookingLink.js";
import { isAdminUser } from "../lib/adminAccess.js";
import {
  businessMatchesManageKey,
  findManageBusiness,
  parseManageKey,
  resolveManageBusiness,
} from "../lib/ownerDashboardLink.js";
import { useShallow } from 'zustand/react/shallow';
import Icon from "../components/ui/Icon";
import ThreeDots from "../components/ui/ThreeDots.jsx";
import { safeAreaTop } from "../lib/safeArea.js";
import ReservationsAgenda from "../components/ReservationsAgenda";

export default function OwnerDashboardView() {
  const ctx = useAppContext();
  const { T, FONT_BIZ, navigate, setShowPlans } = ctx;
  const { toast$, ownerView, setOwnerView } = useUIStore(useShallow(s => ({ toast$: s.toast$, ownerView: s.ownerView, setOwnerView: s.setOwnerView })));
  const cities = useDataStore(s => s.cities);
  const loadMyBiz = useDataStore(s => s.loadMyBiz);
  const parseJSON = useDataStore(s => s.parseJSON);
  const { user, profile, authChecked, setShowAuth, loadProfile } = useAuthStore(useShallow(s => ({
    user: s.user,
    profile: s.profile,
    authChecked: s.authChecked,
    setShowAuth: s.setShowAuth,
    loadProfile: s.loadProfile,
  })));
  const location = useLocation();
  const manageKey = parseManageKey(location.pathname);
  const isAdmin = isAdminUser(user, profile);
  const [resolveState, setResolveState] = useState('resolviendo');
  const loginAutoOpenedRef = useRef(false);

  // Link directo para reservar (solo con reserva nativa activada):
  // citymap.mx/<ciudad>/<slug>/reservar — abre la ficha con el modal
  // de Reservar ya abierto. Sin reserva no hay fila.
  const bookingLink = bookingModalApplies(ownerView?.booking_config) ? bookingLinkFor(ownerView, cities) : null;

  const [ownerRes, setOwnerRes] = useState([]);
  const [ownerStats, setOwnerStats] = useState({ views: 0, whatsapp: 0, phone: 0 });

  // Enlace frío del push de reserva (20 dic 2026, Jonathan: «las
  // reservaciones no te abre al inicio»): al tocar la notificación la
  // app recarga en /manage/<slug> sin ownerView en memoria. Antes esta
  // vista navegaba al inicio en cuanto montaba, antes de que el
  // arranque resolviera sesión y negocios. Ahora espera authChecked,
  // carga los negocios del usuario y abre el de la URL si es suyo; si
  // es admin y el negocio no es suyo, lo busca por slug/id. Sin sesión
  // pide iniciar sesión sin perder la ruta, igual que /mipanel.
  useEffect(() => {
    if (!manageKey) {
      setResolveState(ownerView ? 'listo' : 'sin_acceso');
      return undefined;
    }
    if (ownerView && businessMatchesManageKey(ownerView, manageKey)) {
      setResolveState('listo');
      return undefined;
    }
    if (!authChecked) {
      setResolveState('resolviendo');
      return undefined;
    }
    if (!user?.id) {
      setResolveState('sin_sesion');
      if (!loginAutoOpenedRef.current) {
        loginAutoOpenedRef.current = true;
        setShowAuth?.(true);
      }
      return undefined;
    }
    let alive = true;
    setResolveState('resolviendo');
    (async () => {
      const [ownedList] = await Promise.all([
        Promise.resolve(loadMyBiz(user.id)).catch(() => []),
        profile?.id === user.id ? Promise.resolve(profile) : Promise.resolve(loadProfile(user.id)).catch(() => null),
      ]);
      if (!alive) return;
      const owned = findManageBusiness(ownedList, manageKey);
      const adminNow = isAdminUser(user, useAuthStore.getState().profile);
      let fetchedBiz = null;
      if (!owned && adminNow) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(manageKey);
        const rows = await dbService.getBusinessBySlugOrId(manageKey, isUuid).catch(() => []);
        const row = Array.isArray(rows) ? rows[0] : null;
        if (row) {
          fetchedBiz = {
            ...row,
            schedule: parseJSON(row.schedule),
            social_links: parseJSON(row.social_links),
            booking_config: parseJSON(row.booking_config),
            blocked_slots: parseJSON(row.blocked_slots),
            photos: parseJSON(row.photos),
          };
        }
      }
      if (!alive) return;
      const resolved = resolveManageBusiness({
        ownedList,
        fetchedBiz,
        key: manageKey,
        userId: user.id,
        isAdmin: adminNow,
      });
      if (resolved) {
        setOwnerView(resolved);
        setResolveState('listo');
      } else {
        setResolveState('sin_acceso');
      }
    })();
    return () => { alive = false; };
  }, [manageKey, ownerView, authChecked, user, profile, isAdmin, loadMyBiz, loadProfile, parseJSON, setOwnerView, setShowAuth]);

  useEffect(() => {
    if (!ownerView) return;
    (async () => {
      const [rv, an] = await Promise.all([
        dbService.getOwnerReservations(ownerView.id),
        dbService.getOwnerAnalytics(ownerView.id),
      ]);
      setOwnerRes(Array.isArray(rv) ? rv : []);
      if (Array.isArray(an)) {
        setOwnerStats({ 
          views: an.filter(a => a.event_type === "view").length, 
          whatsapp: an.filter(a => a.event_type === "whatsapp").length, 
          phone: an.filter(a => a.event_type === "phone").length 
        });
      }
    })();
  }, [ownerView]);

  if (!ownerView || (manageKey && !businessMatchesManageKey(ownerView, manageKey))) {
    const shell = (children) => (
      <div style={{
        minHeight: '100vh', background: T.bg,
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
      }}>
        <Helmet>
          <title>Reservaciones — CityMap</title>
          <meta name="robots" content="noindex" />
        </Helmet>
        {children}
      </div>
    );
    if (resolveState === 'sin_sesion') {
      return shell(
        <div style={{ maxWidth: 360, textAlign: 'center' }}>
          <div style={{ fontSize: 22, fontWeight: 900, color: T.text, marginBottom: 8 }}>Reservaciones</div>
          <p style={{ fontSize: 15, color: T.sub, lineHeight: 1.5, margin: '0 0 20px' }}>
            Inicia sesión con la cuenta dueña del negocio para ver sus reservaciones.
          </p>
          <button
            type="button"
            onClick={() => setShowAuth?.(true)}
            style={{
              background: '#16A34A', color: '#fff', border: 'none', borderRadius: 14,
              padding: '14px 28px', fontSize: 16, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit',
            }}
          >
            Iniciar sesión
          </button>
        </div>,
      );
    }
    if (resolveState === 'sin_acceso') {
      return shell(
        <div style={{ maxWidth: 360, textAlign: 'center' }}>
          <div style={{ fontSize: 22, fontWeight: 900, color: T.text, marginBottom: 8 }}>Reservaciones</div>
          <p style={{ fontSize: 15, color: T.sub, lineHeight: 1.5, margin: '0 0 20px' }}>
            Esta cuenta no tiene acceso a las reservaciones de este negocio.
          </p>
          <button
            type="button"
            onClick={() => navigate('/cuenta')}
            style={{
              background: '#16A34A', color: '#fff', border: 'none', borderRadius: 14,
              padding: '14px 28px', fontSize: 16, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit',
            }}
          >
            Mi Perfil
          </button>
        </div>,
      );
    }
    return shell(<ThreeDots />);
  }

  const isOpen = (b) => {
    if (!b || !b.schedule) return false;
    const days = ["dom", "lun", "mar", "mie", "jue", "vie", "sab"];
    const now = new Date();
    const dStr = days[now.getDay()];
    const sch = b.schedule[dStr];
    if (!sch || sch.closed || !sch.open || !sch.close) return false;
    const parseHM = t => { const [h, m] = t.split(":"); return parseInt(h)*60 + parseInt(m); };
    const cur = now.getHours()*60 + now.getMinutes();
    const op = parseHM(sch.open);
    let cl = parseHM(sch.close);
    if (cl < op) { // Pasa la medianoche
      return cur >= op || cur <= cl;
    }
    return cur >= op && cur <= cl;
  };

  return (
    <div style={{ paddingBottom: 100, minHeight: '100vh', background: T.bg }}>
      <Helmet>
        <title>Panel de Administración - {ownerView.name}</title>
      </Helmet>

      {/* HEADER */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: `${safeAreaTop(16)} 20px 16px`, borderBottom: `1px solid ${T.border}`, background: T.white }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <button onClick={() => { setOwnerView(null); window.history.length > 1 ? window.history.back() : navigate("home"); }} style={{ background: "transparent", border: "none", color: T.text, padding: "8px 12px 8px 0", cursor: "pointer", display: "flex", alignItems: "center" }}>
            <Icon name="arrow_left" size={24} color={T.text} />
          </button>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 900, color: T.text, fontFamily: "var(--heading)", letterSpacing: "-0.5px" }}>Reservaciones</h1>
        </div>
      </div>

      <div style={{ padding: "20px" }}>
        
        {/* INFO CARD */}
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div className="text-xl" style={{ fontFamily: FONT_BIZ, fontWeight: 900, color: T.text }}>{ownerView.name}</div>
        </div>

        {/* AGENDA: «Tus Reservaciones» va PRIMERO (nov 2026,
            Jonathan): la lista de reservaciones arriba de los
            botones. */}
        {ownerView.plan !== "free" && (
          <div style={{ marginBottom: 24 }}>
            <ReservationsAgenda ownerView={ownerView} ownerRes={ownerRes} setOwnerRes={setOwnerRes} />
          </div>
        )}

        {/* QUICK LINK */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: T.white, border: `1.5px solid ${T.border}`, padding: "12px 16px", borderRadius: 16, marginBottom: 24, boxShadow: "0 4px 12px rgba(0,0,0,0.02)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, background: T.iconBg, display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="link" size={16} color={T.sub} /></div>
            <span className="text-sm" style={{ fontWeight: 700, color: T.text }}>Link directo al panel</span>
          </div>
          <button className="press text-xs" onClick={() => { navigator.clipboard.writeText(`https://citymap.mx/manage/${ownerView.slug || ownerView.id}`); toast$("¡Enlace de administración copiado!"); }} style={{ background: T.text, padding: "8px 16px", borderRadius: 10, fontWeight: 800, color: T.bg, border: "none", cursor: "pointer" }}>
            Copiar
          </button>
        </div>

        {/* LINK PARA RESERVAR (solo con reserva nativa activada): el
            cliente abre el link y cae en la ficha con el modal de
            Reservar ya abierto. Mismo patrón de copiado que el link
            del panel. */}
        {bookingLink && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: T.white, border: `1.5px solid ${T.border}`, padding: "12px 16px", borderRadius: 16, marginBottom: 24, boxShadow: "0 4px 12px rgba(0,0,0,0.02)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: T.iconBg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon name="link" size={16} color={T.sub} /></div>
              <span className="text-sm" style={{ fontWeight: 700, color: T.text }}>Link para reservar</span>
            </div>
            <button className="press text-xs" onClick={() => { navigator.clipboard.writeText(bookingLink); toast$("¡Enlace para reservar copiado!"); }} style={{ background: T.text, padding: "8px 16px", borderRadius: 10, fontWeight: 800, color: T.bg, border: "none", cursor: "pointer", flexShrink: 0 }}>
              Copiar
            </button>
          </div>
        )}

      </div>
    </div>
  );
}
