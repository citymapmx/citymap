import { useEffect } from 'react';
import { sb } from '../lib/supabase.js';
import { isAdminUser } from '../lib/adminAccess.js';
import {
  loadAdminNotifItems,
  ensureAdminNotifsSeenMark,
  getAdminNotifsLastSeen,
  getDismissedAdminNotifIds,
  countUnreadAdminNotifs,
} from '../lib/adminNotifs.js';
import { useAuthStore } from '../store/useAuthStore.js';
import { useUIStore } from '../store/useUIStore.js';

// Punto rojo de «Notificaciones de Admin» sin ver (11 dic 2026,
// Jonathan: la notificación de pedido llegó «pero no se puso el
// punto rojo en las notificaciones y no me doy cuenta hasta que me
// meto»).
//
// Solo corre para el admin: lee las mismas tres fuentes que la
// lista (usuarios, negocios, pedidos) y cuenta los ítems más
// recientes que la marca de última apertura guardada en el
// dispositivo. La primera vez la marca arranca en «ahora», así el
// historial viejo no enciende el punto. Al abrir la lista,
// AdminNotifs actualiza la marca y limpia el conteo.
export function useAdminNotifUnread() {
  const user = useAuthStore(state => state.user);
  const profile = useAuthStore(state => state.profile);
  const isAdmin = isAdminUser(user, profile);

  useEffect(() => {
    if (!isAdmin) {
      useUIStore.getState().setUnreadAdminNotifCount(0);
      return;
    }

    let cancelled = false;
    let inFlight = false;
    const check = async () => {
      if (inFlight) return; // red lenta: no apilar chequeos
      // Sin marca (primera vez) se crea en «ahora» y no hay punto
      // por el historial; solo contará lo que llegue después.
      const mark = ensureAdminNotifsSeenMark();
      if (!mark) {
        if (!cancelled) useUIStore.getState().setUnreadAdminNotifCount(0);
        return;
      }
      inFlight = true;
      try {
        // Token vigente (14 dic 2026): con la app viva horas el JWT
        // vence y el chequeo leía 401 en silencio cada 30 s. Con el
        // token fresco esto no toca la red (solo lee el exp).
        await sb.ensureFreshSession?.().catch(() => false);
        // Solo lo posterior a la marca, filtrado en servidor (tanda 2
        // de la auditoría de desperdicio): el ciclo normal ya no
        // descarga 90 filas cada 30 s. El intervalo no se alarga.
        const items = await loadAdminNotifItems(sb, { sinceIso: mark.toISOString() });
        if (cancelled) return;
        // La marca se re-lee DESPUÉS de la consulta: si la lista se
        // abrió mientras esta lectura iba en vuelo, el punto no
        // reaparece por ítems que ya se vieron.
        const lastSeen = getAdminNotifsLastSeen();
        const dismissed = getDismissedAdminNotifIds();
        useUIStore.getState().setUnreadAdminNotifCount(
          countUnreadAdminNotifs(items, lastSeen, dismissed)
        );
      } catch { /* sin red no hay aviso; el próximo chequeo lo reintenta */ }
      finally { inFlight = false; }
    };

    check();
    const interval = setInterval(() => {
      if (document.hidden) return; // no sondear en segundo plano
      // Con la lista abierta no hace falta sondear: ella misma está
      // leyendo las tres fuentes y marca visto al cargar.
      if (window.location.pathname.endsWith('/admin_notifs')) return;
      check();
    }, 30000);

    // Al volver a primer plano, revisar ya (antes esperaba al tick).
    const onVisible = () => { if (!document.hidden) check(); };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [isAdmin]);
}
