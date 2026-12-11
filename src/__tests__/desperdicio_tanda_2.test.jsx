import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadAdminNotifItems } from '../lib/adminNotifs.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Tanda 2 de la auditoría de desperdicio (11 dic 2026, Jonathan eligió
// «B · Las 3 tandas»): red/batería. Los intervalos NO se alargan (el
// aviso llega igual de rápido); lo que baja es consultas por ciclo,
// filas descargadas y repintados. Aurora y cristal intactos.
describe('desperdicio tanda 2: red y batería', () => {
  it('notificaciones de usuario: una consulta por ciclo, mismo intervalo', () => {
    const hook = read('../hooks/useInAppNotifications.js');
    expect(hook).toContain('getUnreadNotificationsSnapshot');
    expect(hook).not.toContain('getUnreadNotificationCount');
    expect(hook).not.toContain('getUnreadNotifications(');
    // Total y nuevas salen de la misma foto.
    expect(hook).toContain('setUnreadNotifCount(rows.length)');
    expect(hook).toContain('rows.filter(n => n.created_at > lastNotifCheckRef.current)');
    // Intervalo intacto: no se retrasa el aviso.
    expect(hook).toContain('}, 15000);');
    // Sin solapar ciclos y revisión inmediata al volver a primer plano.
    expect(hook).toContain('if (inFlight) return;');
    expect(hook).toContain("addEventListener('visibilitychange', onVisible)");
    expect(hook).toContain("removeEventListener('visibilitychange', onVisible)");

    const db = read('../services/dbService.js');
    expect(db).toContain('export const getUnreadNotificationsSnapshot');
    expect(db).toContain('select=id,title,body,created_at');
  });

  it('punto rojo de admin: solo lo nuevo desde la marca, mismo intervalo', async () => {
    const calls = [];
    const fakeSb = {
      get: async (table, params) => { calls.push([table, params]); return []; },
    };
    await loadAdminNotifItems(fakeSb, { sinceIso: '2026-12-11T18:00:00.000Z' });
    // 3 fuentes, todas filtradas en servidor; sin pedidos no hay 4ª.
    expect(calls).toHaveLength(3);
    for (const [, params] of calls) {
      expect(params).toContain('created_at=gt.2026-12-11T18%3A00%3A00.000Z');
    }

    // Sin sinceIso (la lista) lee como antes, sin filtro.
    calls.length = 0;
    await loadAdminNotifItems(fakeSb);
    expect(calls).toHaveLength(3);
    for (const [, params] of calls) expect(params).not.toContain('created_at=gt.');

    const hook = read('../hooks/useAdminNotifUnread.js');
    expect(hook).toContain('loadAdminNotifItems(sb, { sinceIso: mark.toISOString() })');
    expect(hook).toContain('}, 30000);');
    expect(hook).toContain('if (inFlight) return;');
    expect(hook).toContain("addEventListener('visibilitychange', onVisible)");
  });

  it('chat privado: no sondea oculto ni repinta si nada cambió', () => {
    const chat = read('../components/detail/PrivateEventChat.jsx');
    expect(chat).toContain('const POLL_MS = 5000;');
    expect(chat).toContain('if (document.hidden) return;');
    expect(chat).toContain("addEventListener('visibilitychange', onVisible)");
    // Comparar antes de publicar mensajes y reacciones.
    expect(chat).toContain('if (sig !== messagesSigRef.current)');
    expect(chat).toContain('if (likesSig !== likesSigRef.current)');
  });

  it('menú del día: ciudad filtrada en servidor y consulta deduplicada', () => {
    const specials = read('../components/home/DailySpecialsSection.jsx');
    expect(specials).toContain('businesses.city_slug=eq.');
    expect(specials).toContain('businesses!inner');
    expect(specials).toContain('inFlightSpecials');
    // El filtro en cliente se queda como red de seguridad.
    expect(specials).toContain('r.business.city_slug === activeCity');
  });

  it('pollings con tope: GIS y token OAuth no corren para siempre', () => {
    const auth = read('../components/AuthModal.jsx');
    expect(auth).toContain('setTimeout(() => clearInterval(interval), 60000)');
    const sb = read('../lib/supabase.js');
    expect(sb).toContain('if (checks > 600)');
  });

  it('aurora y cristal de barras intactos', () => {
    const aurora = read('../components/ui/CosmicBackground.jsx');
    expect(aurora).toContain('blur(36px)');
    const nav = read('../components/BottomNav.jsx');
    expect(nav).toContain('backdropFilter');
  });
});
