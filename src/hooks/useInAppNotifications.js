import { useEffect, useRef } from 'react';
import * as dbService from '../services/dbService.js';
import { useAuthStore } from '../store/useAuthStore.js';
import { useUIStore } from '../store/useUIStore.js';

// Sondeo de notificaciones en la app. Tanda 2 de la auditoría de
// desperdicio (11 dic 2026): antes cada ciclo hacía 2 consultas
// (nuevas + total) cada 15 s por usuario logueado (~480/h). Ahora es
// UNA consulta por ciclo de la que salen total y nuevas, sin solapar
// ciclos si la red va lenta, y al volver a primer plano se revisa de
// inmediato en vez de esperar al siguiente tick. El intervalo NO se
// alarga: el aviso llega igual de rápido que antes.
export function useInAppNotifications() {
  const user = useAuthStore(state => state.user);
  const lastNotifCheckRef = useRef(new Date().toISOString());

  useEffect(() => {
    if (!user) {
      useUIStore.getState().setUnreadNotifCount(0);
      return;
    }

    let cancelled = false;
    let inFlight = false;
    let firstLoad = true;

    const poll = async () => {
      if (inFlight) return; // red lenta: no apilar ciclos
      inFlight = true;
      try {
        const rows = await dbService.getUnreadNotificationsSnapshot(user.id);
        if (cancelled) return;
        // Total de sin leer (globito y punto rojo) desde la misma foto.
        useUIStore.getState().setUnreadNotifCount(rows.length);

        if (firstLoad) {
          // Al arrancar solo el conteo: el historial no suena ni avisa.
          // La marca queda en el montaje: lo que llegue después sí avisa.
          firstLoad = false;
          return;
        }

        const notifs = rows.filter(n => n.created_at > lastNotifCheckRef.current);
        if (notifs.length > 0) {
          lastNotifCheckRef.current = new Date().toISOString();

          // Play iOS-style chime using Web Audio API (no external file needed)
          try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const playNote = (freq, startTime, duration) => {
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              osc.connect(gain);
              gain.connect(ctx.destination);
              osc.type = "sine";
              osc.frequency.setValueAtTime(freq, startTime);
              gain.gain.setValueAtTime(0, startTime);
              gain.gain.linearRampToValueAtTime(0.35, startTime + 0.01);
              gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
              osc.start(startTime);
              osc.stop(startTime + duration);
            };
            // iOS "Tri-tone" style: three ascending notes
            playNote(1318.5, ctx.currentTime,        0.18); // E6
            playNote(1567.9, ctx.currentTime + 0.12, 0.18); // G6
            playNote(2093.0, ctx.currentTime + 0.24, 0.32); // C7
          } catch (e) { console.error(e); }

          // Show toast for the most recent one
          const latest = notifs[0];
          useUIStore.getState().toast$(latest.title + ': ' + latest.body);
        }
      } catch {
        // Sin red no hay aviso; el próximo sondeo lo reintenta.
      } finally {
        inFlight = false;
      }
    };

    poll();
    const interval = setInterval(() => {
      if (document.hidden) return; // Battery Optimization: Stop polling in background
      poll();
    }, 15000); // Check every 15 seconds

    // Al volver a primer plano, revisar ya (antes esperaba al tick).
    const onVisible = () => { if (!document.hidden) poll(); };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [user]);
}
