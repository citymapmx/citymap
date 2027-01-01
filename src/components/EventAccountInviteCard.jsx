import { useEffect, useRef, useState } from 'react';
import { useUIStore } from '../store/useUIStore';
import { useAuthStore } from '../store/useAuthStore';
import { getT } from '../lib/constants';
import Icon from './ui/Icon';
import {
  INVITE_DELAY_MS,
  INVITE_DISMISS_KEY,
  INVITE_PENDING_FAVORITE_KEY,
  shouldShowEventInvite,
} from '../lib/eventChangeAlerts.js';

// Tarjeta flotante central (opción A, 31 dic 2026): al entrar a un
// evento sin sesión, a los 7 s invita a crear cuenta prometiendo
// alertas de cambios y recordatorio — promesa que cumple el cron
// diario de api/send-notification.js (recordatorio la mañana del
// evento + alerta si cambia fecha, lugar o precio). Si la cierra no
// vuelve en 7 días. Al crear cuenta o iniciar sesión, el evento
// queda en favoritos automáticamente (App consume la clave pendiente
// cuando aparece la sesión). La casita en su círculo y Crear cuenta
// llevan el rojo-rosa del reproductor de Apple Music con blanco
// (Jonathan, 31 dic 2026: era en esta tarjeta, no en la barra).
export default function EventAccountInviteCard() {
  const selectedEvent = useUIStore((s) => s.selectedEvent);
  const dark = useUIStore((s) => s.dark);
  const user = useAuthStore((s) => s.user);
  const authChecked = useAuthStore((s) => s.authChecked);
  const setShowAuth = useAuthStore((s) => s.setShowAuth);
  const setAuthMode = useAuthStore((s) => s.setAuthMode);
  const [visibleFor, setVisibleFor] = useState(null);
  const timerRef = useRef(null);
  const T = getT(dark);

  const eventId = selectedEvent?.id || null;
  // La ficha puede reemplazar el objeto del mismo evento (foto, rating)
  // mientras corre el temporizador; depender del objeto reiniciaba los
  // 7 s y ocultaba la tarjeta ya visible. La clave solo cambia si
  // cambia el evento o un campo que decide si la invitación aplica.
  const inviteKey = selectedEvent
    ? [eventId, selectedEvent.status || '', selectedEvent.visibility || '', selectedEvent.is_private ? '1' : '', selectedEvent.date || '', selectedEvent.end_date || ''].join('|')
    : '';

  useEffect(() => {
    setVisibleFor(null);
    if (timerRef.current) clearTimeout(timerRef.current);
    let dismissedAt = 0;
    try { dismissedAt = Number(localStorage.getItem(INVITE_DISMISS_KEY) || 0); } catch { /* sin storage */ }
    if (!shouldShowEventInvite({ user, authChecked, event: selectedEvent, dismissedAt })) return undefined;
    timerRef.current = setTimeout(() => setVisibleFor(eventId), INVITE_DELAY_MS);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inviteKey, eventId, user, authChecked]);

  if (!eventId || visibleFor !== eventId || user) return null;

  const dismiss = () => {
    try { localStorage.setItem(INVITE_DISMISS_KEY, String(Date.now())); } catch { /* sin storage */ }
    setVisibleFor(null);
  };

  const openAuth = (mode) => {
    try { localStorage.setItem(INVITE_PENDING_FAVORITE_KEY, eventId); } catch { /* sin storage */ }
    setVisibleFor(null);
    setAuthMode(mode);
    setShowAuth(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="No te pierdas este evento"
      style={{
        // Sobre la ficha de evento (zIndex 100000), como
        // EventReminderPrompt; con 1200 la tarjeta nacía detrás de la
        // ficha y nunca se veía (reporte Jonathan 31 dic 2026,
        // incógnito). El modal de acceso (999999) sigue encima.
        position: 'fixed', inset: 0, zIndex: 100010,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 20, pointerEvents: 'none',
      }}
    >
      <div
        className="event-invite-card"
        style={{
          pointerEvents: 'auto', position: 'relative', width: '100%', maxWidth: 360,
          background: T.white, color: T.text, borderRadius: 24, padding: '26px 22px 20px',
          boxShadow: '0 24px 60px rgba(0,0,0,0.35)', textAlign: 'center',
          border: `1px solid ${T.border}`,
        }}
      >
        <button
          type="button"
          aria-label="Cerrar"
          onClick={dismiss}
          style={{
            position: 'absolute', top: 10, right: 10, width: 36, height: 36,
            border: 'none', borderRadius: '50%', background: 'transparent',
            color: T.sub, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <Icon name="x" size={18} />
        </button>
        <div style={{
          width: 56, height: 56, margin: '0 auto 14px', borderRadius: '50%',
          background: 'linear-gradient(135deg, #FA2D48 0%, #FC3C44 100%)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF',
          boxShadow: '0 8px 20px rgba(250,45,72,0.35)',
        }}>
          <Icon name="home" size={27} color="#FFFFFF" sw={2.2} />
        </div>
        <h2 style={{ margin: '0 0 8px', fontSize: 21, fontWeight: 800, lineHeight: 1.2 }}>
          No te pierdas este evento
        </h2>
        <p style={{ margin: '0 0 20px', fontSize: 14.5, lineHeight: 1.45, color: T.sub }}>
          Guarda este evento y recibe alertas si cambia la fecha, el lugar o el precio.
        </p>
        <button
          type="button"
          onClick={() => openAuth('register')}
          style={{
            width: '100%', padding: '14px 16px', border: 'none', borderRadius: 14,
            background: 'linear-gradient(135deg, #FA2D48 0%, #FC3C44 100%)', color: '#FFFFFF',
            fontSize: 15.5, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit',
          }}
        >
          Crear cuenta gratis
        </button>
        <button
          type="button"
          onClick={dismiss}
          style={{
            width: '100%', padding: '12px 16px', marginTop: 8, border: 'none', borderRadius: 14,
            background: 'transparent', color: T.sub,
            fontSize: 14.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
          }}
        >
          Ahora no
        </button>
        <button
          type="button"
          onClick={() => openAuth('login')}
          style={{
            padding: 6, border: 'none', background: 'transparent', color: T.text,
            fontSize: 13.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
            textDecoration: 'underline', textUnderlineOffset: 3,
          }}
        >
          Ya tengo cuenta
        </button>
      </div>
      <style>{`
        .event-invite-card { animation: eventInviteIn 0.45s cubic-bezier(0.22, 1, 0.36, 1) both; }
        @keyframes eventInviteIn {
          from { opacity: 0; transform: translateY(18px) scale(0.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @media (prefers-reduced-motion: reduce) {
          .event-invite-card { animation: none; }
        }
      `}</style>
    </div>
  );
}
