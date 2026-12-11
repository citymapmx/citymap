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
    const check = async () => {
      // Sin marca (primera vez) se crea en «ahora» y no hay punto
      // por el historial; solo contará lo que llegue después.
      if (!ensureAdminNotifsSeenMark()) {
        if (!cancelled) useUIStore.getState().setUnreadAdminNotifCount(0);
        return;
      }
      try {
        const items = await loadAdminNotifItems(sb);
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
    };

    check();
    const interval = setInterval(() => {
      if (document.hidden) return; // no sondear en segundo plano
      check();
    }, 30000);

    return () => { cancelled = true; clearInterval(interval); };
  }, [isAdmin]);
}
