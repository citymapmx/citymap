import { m } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import Icon from './ui/Icon.jsx';
import { useTranslation } from '../hooks/useTranslation.js';
import { useUIStore } from '../store/useUIStore.js';
import { useAuthStore } from '../store/useAuthStore.js';
import { useShallow } from 'zustand/react/shallow';

// Rojo-rosa del reproductor de Apple Music (Jonathan, 31 dic 2026):
// solo la casita de Inicio lo lleva, para que resalte en claro y
// oscuro sin teñir el resto de la navegación.
const HOME_BUTTON_BACKGROUND = 'linear-gradient(135deg, #FA2D48 0%, #FC3C44 100%)';

export default function BottomNav({ dark, navigate, onPreloadTab }) {
  const location = useLocation();
  // Opción B neutra «Gris suave / Grafito» (15 dic 2026, elección de
  // Jonathan en la preview de colores): barra con los valores
  // exactos de la preview — fondo rgba(24,24,27,0.94) en oscuro y
  // rgba(255,255,255,0.94) en claro, borde #3F3F46 / #E4E4E7,
  // pastilla activa chip #3F3F46 / #E4E4E7, activa #FAFAFA /
  // #18181B e inactiva muted #A1A1AA / #71717A. El blur se queda en
  // 8 px (la preview usa 14): mismo cristal leve de siempre para no
  // encarecer el repintado en teléfonos modestos.
  const { t } = useTranslation();
  const { mapFullScreen, unreadNotifCount, unreadAdminNotifCount } = useUIStore(useShallow(s => ({ mapFullScreen: s.mapFullScreen, unreadNotifCount: s.unreadNotifCount, unreadAdminNotifCount: s.unreadAdminNotifCount })));
  const { user, setShowAuth } = useAuthStore(useShallow(s => ({ user: s.user, setShowAuth: s.setShowAuth })));


  if (location.pathname.endsWith('/menu') || mapFullScreen) return null;

  const p = location.pathname;

  return (
    <nav style={{ position: "fixed", bottom: 0, left: 0, right: 0, width: "100%", height: "calc(57px + env(safe-area-inset-bottom, 8px))", boxSizing: "border-box", background: dark ? "rgba(24,24,27,0.94)" : "rgba(255,255,255,0.94)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", borderTop: dark ? "1px solid #3F3F46" : "1px solid #E4E4E7", display: "flex", alignItems: "center", justifyContent: "space-around", padding: "4px 12px", paddingBottom: "calc(4px + env(safe-area-inset-bottom, 8px))", zIndex: 50, boxShadow: "0 -4px 20px rgba(0,0,0,0.15)" }}>
      {[{ id: "home", icon: "home", label: t("inicio", "Inicio") }, { id: "mis-planes", icon: "newspaper", label: t("menu_revista", "Revista") }, { id: "map", icon: "map_svg", label: t("mapa", "Mapa") }, { id: "eventos", icon: "ticket", label: t("eventos", "Eventos") }, { id: "account", icon: "user", label: t("mi_perfil", "Mi Perfil") }].map(n => {
        let isActive = false;
        // INICIO-R11 (4 dic 2026): «Inicio» quedaba activo en /negocios,
        // /tours, /planes, /login, /scan, /lealtad, /user_notifs y
        // /admin_notifs porque la exclusión no los tenía. La lista espeja
        // NON_HOME_PREFIXES de App.jsx (más /precios, /admin y los
        // includes de /lugar/ y /evento/ propios de esta barra): si se
        // añade una ruta no-inicio ahí, hay que añadirla aquí.
        if (n.id === "home") isActive = p === "/" || (!p.startsWith("/mapa") && !p.startsWith("/eventos") && !p.startsWith("/explorar") && !p.startsWith("/explorer") && !p.startsWith("/mis-planes") && !p.startsWith("/revista") && !p.startsWith("/experiencias") && !p.startsWith("/tours") && !p.startsWith("/negocios") && !p.startsWith("/planes") && !p.startsWith("/precios") && !p.startsWith("/cuenta") && !p.startsWith("/admin") && !p.startsWith("/admin_notifs") && !p.startsWith("/user_notifs") && !p.startsWith("/favoritos") && !p.startsWith("/about") && !p.startsWith("/privacy") && !p.startsWith("/terms") && !p.startsWith("/itinerarios") && !p.startsWith("/itinerario/") && !p.startsWith("/plan/") && !p.startsWith("/manage/") && !p.startsWith("/stats/") && !p.startsWith("/wallet") && !p.startsWith("/lealtad") && !p.startsWith("/scan") && !p.startsWith("/login") && !p.startsWith("/reservar") && !p.includes("/lugar/") && !p.includes("/evento/"));
        else if (n.id === "map") isActive = p.startsWith("/mapa");
        else if (n.id === "eventos") isActive = p.startsWith("/eventos") || p.startsWith("/evento/") || p.startsWith("/explorar");
        else if (n.id === "mis-planes") isActive = p.startsWith("/revista") || p.startsWith("/mis-planes") || p.startsWith("/experiencias");
        else if (n.id === "account") isActive = p.startsWith("/cuenta");
        const isHome = n.id === "home";
        const foreground = isHome ? "#FFFFFF" : isActive ? (dark ? "#FAFAFA" : "#18181B") : (dark ? "#A1A1AA" : "#71717A");
        
        return <m.button whileTap={{ scale: 0.96 }} key={n.id} aria-label={n.label} aria-current={isActive ? 'page' : undefined} onPointerDown={() => onPreloadTab?.(n.id)} onClick={() => { if (n.id === "account" && !user) { setShowAuth(true); return; } navigate(n.id); }} style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: 2, padding: "4px 10px", background: isHome ? HOME_BUTTON_BACKGROUND : isActive ? (dark ? "#3F3F46" : "#E4E4E7") : "none", boxShadow: isHome && isActive ? (dark ? "0 0 0 2px #FAFAFA, 0 6px 16px rgba(250,45,72,0.45)" : "0 0 0 2px #18181B, 0 6px 16px rgba(250,45,72,0.35)") : isHome ? "0 4px 12px rgba(250,45,72,0.28)" : "none", borderRadius: 12, border: "none", cursor: "pointer", fontFamily: "inherit", minWidth: 48, minHeight: 48 }}>
          <div style={{ position: "relative", zIndex: 1, transform: isActive ? "scale(1.2)" : "scale(1)", transition: "transform .2s ease-out", display: 'flex', alignItems: 'center', justifyContent: 'center', height: 24 }}>
            <Icon name={n.icon} size={20} color={foreground} sw={isActive ? 2.2 : 1.8} />
            {/* Punto rojo: notificaciones personales sin leer o, para
                el admin, actividad de «Notificaciones de Admin» sin
                ver desde la última apertura (11 dic 2026). */}
            {n.id === "account" && user && (unreadNotifCount > 0 || unreadAdminNotifCount > 0) && (
              <span role="status" aria-label={unreadAdminNotifCount > 0 && unreadNotifCount === 0 ? `${unreadAdminNotifCount} notificaciones de admin sin ver` : `${unreadNotifCount} notificaciones sin leer`} style={{ position: "absolute", top: -2, right: -6, width: 8, height: 8, borderRadius: "50%", background: "#FF3B30", border: dark ? "1.5px solid #27272A" : "1.5px solid #FFFFFF", zIndex: 2 }} />
            )}
          </div>
          <span className="text-micro" style={{ position: "relative", zIndex: 1, fontWeight: isActive ? 800 : 600, color: foreground, whiteSpace: "nowrap", transition: "color .2s" }}>{n.label}</span>
        </m.button>;
      })}
    </nav>
  );
}
