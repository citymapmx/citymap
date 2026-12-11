import { create } from 'zustand';

// Reloj global (11 dic 2026, auditoría de desperdicio, tanda 3,
// hallazgo 8): el tick de 60 s sigue existiendo, pero las vistas ya
// no se suscriben a `now` directo — se suscriben a firmas (cadenas)
// de lo que depende de la hora (src/lib/timeSignature.js), así que
// un minuto sin cambios visibles no repinta Inicio, Ficha ni
// Eventos. En segundo plano el intervalo se pausa y al volver a
// primer plano se actualiza de inmediato: lo visible queda igual,
// sin gastar batería con la app tapada.
const useTimeStore = create((set) => {
  let interval = null;

  const tick = () => set({ now: new Date() });
  const start = () => {
    if (interval == null) interval = setInterval(tick, 60000);
  };
  const stop = () => {
    if (interval != null) {
      clearInterval(interval);
      interval = null;
    }
  };

  if (typeof window !== 'undefined') {
    start();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stop();
      } else {
        tick();
        start();
      }
    });
  }

  return {
    now: new Date(),
  };
});

export default useTimeStore;
