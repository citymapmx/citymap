import { m } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import Icon from './ui/Icon.jsx';
import { useTranslation } from '../hooks/useTranslation.js';
import { useUIStore } from '../store/useUIStore.js';
import { useAuthStore } from '../store/useAuthStore.js';
import { useShallow } from 'zustand/react/shallow';

export default function BottomNav({ dark, navigate }) {
  const location = useLocation();
  // Propuesta A elegida por Jonathan (3 dic 2026): cristal oscuro en los
  // DOS modos, con los mismos valores del buscador del hero (PR #559):
  // fondo rgba(45,45,49,0.55) + blur(24px), borde rgba(255,255,255,0.14),
  // texto #F4F4F5 e inactivo #A1A1AA. Por eso `dark` ya no cambia ningún
  // color aquí; se conserva la prop porque App.jsx la pasa.
  const { t } = useTranslation();
  const { mapFullScreen, unreadNotifCount } = useUIStore(useShallow(s => ({ mapFullScreen: s.mapFullScreen, unreadNotifCount: s.unreadNotifCount })));
  const { user, setShowAuth } = useAuthStore(useShallow(s => ({ user: s.user, setShowAuth: s.setShowAuth })));


  if (location.pathname.endsWith('/menu') || mapFullScreen) return null;

  const p = location.pathname;

  return (
    <nav style={{ position: "fixed", bottom: 0, left: 0, right: 0, width: "100%", height: "calc(57px + env(safe-area-inset-bottom, 8px))", boxSizing: "border-box", background: "rgba(45,45,49,0.55)", backdropFilter: "blur(24px)", WebkitBackdropFilter: "blur(24px)", borderTop: "1px solid rgba(255,255,255,0.14)", display: "flex", alignItems: "center", justifyContent: "space-around", padding: "4px 12px", paddingBottom: "calc(4px + env(safe-area-inset-bottom, 8px))", zIndex: 50, boxShadow: "0 -4px 20px rgba(0,0,0,0.15)" }}>
      {[{ id: "home", icon: "home", label: t("inicio", "Inicio") }, { id: "mis-planes", icon: "newspaper", label: t("menu_revista", "Revista") }, { id: "map", icon: "map_svg", label: t("mapa", "Mapa") }, { id: "eventos", icon: "ticket", label: t("eventos", "Eventos") }, { id: "account", icon: "user", label: t("mi_perfil", "Mi Perfil") }].map(n => {
        let isActive = false;
        if (n.id === "home") isActive = p === "/" || (!p.startsWith("/mapa") && !p.startsWith("/eventos") && !p.startsWith("/explorar") && !p.startsWith("/mis-planes") && !p.startsWith("/revista") && !p.startsWith("/experiencias") && !p.startsWith("/precios") && !p.startsWith("/cuenta") && !p.startsWith("/admin") && !p.startsWith("/favoritos") && !p.startsWith("/about") && !p.startsWith("/privacy") && !p.startsWith("/terms") && !p.startsWith("/itinerarios") && !p.startsWith("/itinerario/") && !p.startsWith("/plan/") && !p.startsWith("/manage/") && !p.startsWith("/stats/") && !p.startsWith("/wallet") && !p.includes("/lugar/") && !p.includes("/evento/"));
        else if (n.id === "map") isActive = p.startsWith("/mapa");
        else if (n.id === "eventos") isActive = p.startsWith("/eventos") || p.startsWith("/evento/") || p.startsWith("/explorar");
        else if (n.id === "mis-planes") isActive = p.startsWith("/revista") || p.startsWith("/mis-planes") || p.startsWith("/experiencias");
        else if (n.id === "wallet") isActive = p.startsWith("/wallet") || p.startsWith("/lealtad");
        else if (n.id === "account") isActive = p.startsWith("/cuenta");
        
        return <m.button whileTap={{ scale: 0.96 }} key={n.id} aria-label={n.label} aria-current={isActive ? 'page' : undefined} onClick={() => { if (n.id === "account" && !user) { setShowAuth(true); return; } navigate(n.id); }} style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: 2, padding: "4px 10px", background: isActive ? "rgba(255,255,255,0.14)" : "none", borderRadius: 12, border: "none", cursor: "pointer", fontFamily: "inherit", minWidth: 48, minHeight: 48 }}>
          <div style={{ position: "relative", zIndex: 1, transform: isActive ? "scale(1.2)" : "scale(1)", transition: "transform .2s ease-out", display: 'flex', alignItems: 'center', justifyContent: 'center', height: 24 }}>
            <Icon name={n.icon} size={20} color={isActive ? "#F4F4F5" : "#A1A1AA"} sw={isActive ? 2.2 : 1.8} />
            {n.id === "account" && user && unreadNotifCount > 0 && (
              <span aria-label={`${unreadNotifCount} notificaciones sin leer`} style={{ position: "absolute", top: -2, right: -6, width: 8, height: 8, borderRadius: "50%", background: "#FF3B30", border: "1.5px solid #2D2D31", zIndex: 2 }} />
            )}
          </div>
          <span className="text-micro" style={{ position: "relative", zIndex: 1, fontWeight: isActive ? 800 : 600, color: isActive ? "#F4F4F5" : "#A1A1AA", whiteSpace: "nowrap", transition: "color .2s" }}>{n.label}</span>
        </m.button>;
      })}
    </nav>
  );
}
