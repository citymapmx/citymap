import { useState, useEffect, useRef } from 'react';
import Icon from './ui/Icon.jsx';
import { sb } from '../lib/supabase.js';
import { loadAdminNotifItems, markAdminNotifsSeen, readCachedAdminNotifs, ADMIN_NOTIFS_DISMISSED_KEY } from '../lib/adminNotifs.js';
import { useUIStore } from '../store/useUIStore.js';
import { safeAreaTop } from '../lib/safeArea.js';

export default function AdminNotifs({ T, onBack }) {
  // Pintar al instante lo último conocido (14 dic 2026, Jonathan:
  // se quedaba en «Cargando actividad...»): la caché del
  // dispositivo entra en el primer render y la red refresca por
  // detrás. «Cargando» solo sale en la primera apertura sin caché,
  // y aun así cada fuente pinta en cuanto llega (onPartial).
  const cachedRef = useRef(null);
  if (cachedRef.current === null) cachedRef.current = readCachedAdminNotifs();
  const [notifs, setNotifs] = useState(cachedRef.current);
  const [loading, setLoading] = useState(cachedRef.current.length === 0);
  const [loadError, setLoadError] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try { return JSON.parse(localStorage.getItem(ADMIN_NOTIFS_DISMISSED_KEY)) || []; }
    catch { return []; }
  });

  useEffect(() => {
    window.scrollTo(0, 0);
    // Abrir la lista = verlas: se actualiza la marca de última
    // apertura y el punto rojo desaparece (11 dic 2026).
    markAdminNotifsSeen();
    useUIStore.getState().setUnreadAdminNotifCount(0);
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoadError(false);
      if (notifs.length === 0) setLoading(true);
      // Token vigente antes de leer (14 dic 2026): con la app viva
      // horas el access_token vence y profiles/analytics responden
      // 401; el Admin ya lo renueva (#736) y aquí faltaba. Si el
      // refresco falla de forma transitoria se pide igual.
      await sb.ensureFreshSession?.().catch(() => false);
      setNotifs(await loadAdminNotifItems(sb, {
        onPartial: (items) => { if (items.length) { setNotifs(items); setLoading(false); } },
      }));
      // Lo que haya llegado mientras cargaba también quedó visto.
      markAdminNotifsSeen();
      useUIStore.getState().setUnreadAdminNotifCount(0);
    } catch (e) {
      console.error("Error loading notifs", e);
      // Error visible con reintento, no «Cargando» eterno ni «No
      // hay actividad» mintiendo. Con caché pintada se queda la
      // lista y el aviso va arriba de ella.
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  const getTimeAgo = (date) => {
    const seconds = Math.floor((new Date() - date) / 1000);
    let interval = seconds / 31536000;
    if (interval > 1) return Math.floor(interval) + " años";
    interval = seconds / 2592000;
    if (interval > 1) return Math.floor(interval) + " meses";
    interval = seconds / 86400;
    if (interval > 1) return Math.floor(interval) + " d";
    interval = seconds / 3600;
    if (interval > 1) return Math.floor(interval) + " h";
    interval = seconds / 60;
    if (interval > 1) return Math.floor(interval) + " min";
    return Math.floor(seconds) + " s";
  };

  const dismissNotif = (id) => {
    setDismissed(prev => {
      const next = Array.from(new Set([...prev, id]));
      localStorage.setItem(ADMIN_NOTIFS_DISMISSED_KEY, JSON.stringify(next));
      return next;
    });
  };

  const dismissAll = () => {
    setDismissed(prev => {
      const next = Array.from(new Set([...prev, ...notifs.map(n => n.id)]));
      localStorage.setItem(ADMIN_NOTIFS_DISMISSED_KEY, JSON.stringify(next));
      return next;
    });
  };

  return (
    <div style={{ paddingBottom: 84, animation: "fadeUp .4s ease" }}>
      {/* Header */}
      <div style={{ position: "sticky", top: 0, background: T.bg, zIndex: 10, borderBottom: `1px solid ${T.border}`, padding: `${safeAreaTop(16)} 20px 16px`, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <button className="press" onClick={onBack} style={{ background: T.white, border: `1.5px solid ${T.border}`, width: 36, height: 36, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", boxShadow: "0 2px 8px rgba(0,0,0,0.05)" }}><Icon name="chevron" size={20} color={T.text} style={{ transform: "rotate(180deg)" }} /></button>
          <h2 style={{ fontFamily: "var(--heading)", fontSize: 22, color: T.text, margin: 0 }}>Notificaciones</h2>
        </div>
        {notifs.filter(n => !dismissed.includes(n.id)).length > 0 && (
          <button onClick={dismissAll} className="press" style={{ background: "transparent", border: "none", color: T.sub, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>Limpiar</button>
        )}
      </div>

      <div style={{ padding: "20px" }}>
        {loadError && (
          <div style={{ textAlign: "center", padding: "16px 0 24px", color: T.sub }}>
            <div style={{ marginBottom: 12 }}>No se pudo cargar la actividad.</div>
            <button onClick={loadData} className="press" style={{ background: T.white, border: `1.5px solid ${T.border}`, borderRadius: 999, padding: "8px 18px", color: T.text, fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>Reintentar</button>
          </div>
        )}
        {loading ? (
          <div style={{ textAlign: "center", padding: "40px 0", color: T.sub }}>Cargando actividad...</div>
        ) : notifs.filter(n => !dismissed.includes(n.id)).length === 0 ? (
          <div style={{ textAlign: "center", padding: "40px 0", color: T.sub }}>No hay actividad reciente.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {notifs.filter(n => !dismissed.includes(n.id)).map(n => (
              <div key={n.id} style={{ background: T.white, borderRadius: 16, padding: "16px", boxShadow: "0 2px 10px rgba(0,0,0,0.03)", border: `1px solid ${T.border}`, display: "flex", gap: 14, alignItems: "center", position: "relative" }}>
                
                {n.type === 'order' ? (
                  <div style={{ width: 44, height: 44, borderRadius: 12, background: "#DCFCE7", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <Icon name="whatsapp" size={20} color="#16A34A" />
                  </div>
                ) : n.type === 'user' ? (
                  <div style={{ width: 44, height: 44, borderRadius: "50%", background: "#DCFCE7", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <Icon name="user" size={20} color="#16A34A" />
                  </div>
                ) : (
                  <div style={{ width: 44, height: 44, borderRadius: 12, background: n.status === 'approved' ? "#DCFCE7" : n.status === 'rejected' ? "#FEE2E2" : "#FEF3C7", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <Icon name="store" size={20} color={n.status === 'approved' ? "#16A34A" : n.status === 'rejected' ? "#DC2626" : "#D97706"} />
                  </div>
                )}
                
                <div style={{ flex: 1, minWidth: 0, paddingRight: 24 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 4 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: n.type === 'biz' ? "#D97706" : "#16A34A" }}>
                      {n.title}
                    </div>
                    <div style={{ fontSize: 11, color: T.sub, whiteSpace: "nowrap", marginLeft: 8 }}>
                      {getTimeAgo(n.date)}
                    </div>
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: T.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {n.desc}
                  </div>
                  <div style={{ fontSize: 12, color: T.sub, marginTop: 4, display: "flex", alignItems: "center", gap: 4, textTransform: "capitalize" }}>
                    <Icon name="map-pin" size={12} color={T.sub} />
                    {n.city}
                  </div>
                </div>
                <button onClick={() => dismissNotif(n.id)} className="press" style={{ position: "absolute", top: 12, right: 8, background: "transparent", border: "none", cursor: "pointer", padding: 4, display: "flex" }}>
                  <Icon name="x" size={16} color={T.sub} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

