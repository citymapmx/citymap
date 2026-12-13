import { m } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import Icon from './ui/Icon.jsx';
import { useTranslation } from '../hooks/useTranslation.js';
import { useUIStore } from '../store/useUIStore.js';
import { useAuthStore } from '../store/useAuthStore.js';
import { useShallow } from 'zustand/react/shallow';

export default function BottomNav({ dark, navigate, onPreloadTab }) {
  const location = useLocation();
  // Propuesta A elegida por Jonathan (3 dic 2026): cristal oscuro en
  // modo oscuro, con los mismos valores del buscador del hero (PR #559):
  // fondo rgba(6,11,20,0.82) + blur(8px) (cristal leve; tono del recuadro de Eventos en todas las secciones, 13 dic 2026),
  // borde rgba(255,255,255,0.14),
  // texto #F4F4F5 e inactivo #A1A1AA (PR #577). Corrección de Jonathan
  // 3 dic 22:08: en modo CLARO la barra era oscura; ahí lleva el
  // cristal claro de la propuesta B (fondo rgba(255,255,255,0.82) +
  // blur 8 px, borde rgba(0,0,0,0.08)) con los iconos UN POCO MÁS
  // OSCUROS que la B para que resalten (activa #18181B, inactiva
  // #52525B) y la pastilla gris suave rgba(0,0,0,0.08). La prop `dark`
  // vuelve a decidir los colores de la barra.
  const { t } = useTranslation();
  const { mapFullScreen, unreadNotifCount, unreadAdminNotifCount } = useUIStore(useShallow(s => ({ mapFullScreen: s.mapFullScreen, unreadNotifCount: s.unreadNotifCount, unreadAdminNotifCount: s.unreadAdminNotifCount })));
  const { user, setShowAuth } = useAuthStore(useShallow(s => ({ user: s.user, setShowAuth: s.setShowAuth })));


  if (location.pathname.endsWith('/menu') || mapFullScreen) return null;

  const p = location.pathname;

  return (
    <nav style={{ position: "fixed", bottom: 0, left: 0, right: 0, width: "100%", height: "calc(57px + env(safe-area-inset-bottom, 8px))", boxSizing: "border-box", background: dark ? "rgba(6,11,20,0.82)" : "rgba(255,255,255,0.82)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", borderTop: dark ? "1px solid rgba(255,255,255,0.14)" : "1px solid rgba(0,0,0,0.08)", display: "flex", alignItems: "center", justifyContent: "space-around", padding: "4px 12px", paddingBottom: "calc(4px + env(safe-area-inset-bottom, 8px))", zIndex: 50, boxShadow: "0 -4px 20px rgba(0,0,0,0.15)" }}>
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
        
        return <m.button whileTap={{ scale: 0.96 }} key={n.id} aria-label={n.label} aria-current={isActive ? 'page' : undefined} onPointerDown={() => onPreloadTab?.(n.id)} onClick={() => { if (n.id === "account" && !user) { setShowAuth(true); return; } navigate(n.id); }} style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: 2, padding: "4px 10px", background: isActive ? (dark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.08)") : "none", borderRadius: 12, border: "none", cursor: "pointer", fontFamily: "inherit", minWidth: 48, minHeight: 48 }}>
          <div style={{ position: "relative", zIndex: 1, transform: isActive ? "scale(1.2)" : "scale(1)", transition: "transform .2s ease-out", display: 'flex', alignItems: 'center', justifyContent: 'center', height: 24 }}>
            <Icon name={n.icon} size={20} color={isActive ? (dark ? "#F4F4F5" : "#18181B") : (dark ? "#A1A1AA" : "#52525B")} sw={isActive ? 2.2 : 1.8} />
            {/* Punto rojo: notificaciones personales sin leer o, para
                el admin, actividad de «Notificaciones de Admin» sin
                ver desde la última apertura (11 dic 2026). */}
            {n.id === "account" && user && (unreadNotifCount > 0 || unreadAdminNotifCount > 0) && (
              <span role="status" aria-label={unreadAdminNotifCount > 0 && unreadNotifCount === 0 ? `${unreadAdminNotifCount} notificaciones de admin sin ver` : `${unreadNotifCount} notificaciones sin leer`} style={{ position: "absolute", top: -2, right: -6, width: 8, height: 8, borderRadius: "50%", background: "#FF3B30", border: dark ? "1.5px solid #0C1424" : "1.5px solid #FFFFFF", zIndex: 2 }} />
            )}
          </div>
          <span className="text-micro" style={{ position: "relative", zIndex: 1, fontWeight: isActive ? 800 : 600, color: isActive ? (dark ? "#F4F4F5" : "#18181B") : (dark ? "#A1A1AA" : "#52525B"), whiteSpace: "nowrap", transition: "color .2s" }}>{n.label}</span>
        </m.button>;
      })}
    </nav>
  );
}
