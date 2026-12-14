// Aviso de pedido nuevo para el dueño (14 dic 2026, Jonathan):
// sonido corto + aviso visual cuando entra un pedido, en la
// pantalla Pedidos/Clientes y en Mi Negocio (badge + toast).
//
// El navegador exige interacción previa para reproducir audio: el
// AudioContext se crea/reanuda solo tras un toque o clic del dueño
// (unlockNewOrderSound en el primer pointerdown) y, si aún no hubo
// interacción o el audio falla, simplemente no suena — el aviso
// visual y el badge siempre salen. Sin archivos de audio: dos tonos
// cortos con oscilador, ligeros para gama baja, sin frenar la app.

let audioCtx = null;

function getAudioContextClass(win) {
  return win?.AudioContext || win?.webkitAudioContext || null;
}

// Desbloquea el audio tras una interacción real del dueño. Se puede
// llamar en cada toque: si ya está desbloqueado no hace nada.
export function unlockNewOrderSound(win = typeof window !== 'undefined' ? window : null) {
  try {
    const Ctx = getAudioContextClass(win);
    if (!Ctx) return false;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') {
      const resumed = audioCtx.resume?.();
      if (resumed?.catch) resumed.catch(() => {});
    }
    return true;
  } catch {
    return false;
  }
}

// Dos tonos cortos (880 → 1174 Hz, ~0.35 s en total). Devuelve true
// si el sonido se programó; false si el navegador aún no permite
// audio (sin interacción previa) o no hay WebAudio: en ese caso el
// aviso visual es el que manda y nada se rompe.
export function playNewOrderSound(win = typeof window !== 'undefined' ? window : null) {
  try {
    const Ctx = getAudioContextClass(win);
    if (!Ctx) return false;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') {
      // Sin interacción previa el contexto nace suspendido y el
      // navegador no deja sonar: se intenta reanudar (si el dueño ya
      // tocó la pantalla, unlock ya lo dejó corriendo).
      const resumed = audioCtx.resume?.();
      if (resumed?.catch) resumed.catch(() => {});
      if (audioCtx.state === 'suspended') return false;
    }
    const start = audioCtx.currentTime;
    [[880, 0], [1174.66, 0.16]].forEach(([freq, offset]) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(0.18, start + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.15);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(start + offset);
      osc.stop(start + offset + 0.16);
    });
    // Vibración corta donde existe (Android); en iOS no hay API y no pasa nada.
    try { win?.navigator?.vibrate?.(120); } catch { /* sin vibración */ }
    return true;
  } catch {
    return false;
  }
}

// Pedidos que entraron desde la última lectura: ids no vistos antes
// y todavía en estado nuevo. La primera lectura (prevIds null) nunca
// avisa: esos pedidos ya estaban al abrir la pantalla.
export function findNewOrders(prevIds, orders) {
  if (!prevIds) return [];
  const seen = prevIds instanceof Set ? prevIds : new Set(prevIds);
  return (Array.isArray(orders) ? orders : [])
    .filter((o) => o?.id && o.status === 'nuevo' && !seen.has(o.id));
}

export function orderIdSet(orders) {
  return new Set((Array.isArray(orders) ? orders : []).map((o) => o?.id).filter(Boolean));
}
