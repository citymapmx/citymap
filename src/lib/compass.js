// Absolute compass bearings only: relative gyro angles cannot identify north.
export const normalizeHeading = value => ((value % 360) + 360) % 360;
export const headingDelta = (from, to) => normalizeHeading(to - from + 180) - 180;

export function readCompassHeading(event, screenAngle = 0) {
  if (Number.isFinite(event.webkitCompassHeading)) {
    if (Number.isFinite(event.webkitCompassAccuracy) && (event.webkitCompassAccuracy < 0 || event.webkitCompassAccuracy > 45)) return null;
    return normalizeHeading(event.webkitCompassHeading + screenAngle);
  }
  if ((event.absolute === true || event.type === 'deviceorientationabsolute') && Number.isFinite(event.alpha)) {
    return normalizeHeading(360 - event.alpha + screenAngle);
  }
  return null;
}

// iOS (Safari) exige pedir el permiso de orientación del teléfono
// dentro de un gesto del usuario: se llama desde el tap en
// «Iniciar ruta» para que la brújula del dispositivo pueda orientar
// la flecha cuando se está quieto. En Android no hace falta y no
// muestra nada. Devuelve true si la orientación está disponible
// (permiso concedido o no necesario); nunca lanza.
export async function requestCompassPermission() {
  try {
    if (typeof window.DeviceOrientationEvent?.requestPermission === 'function') {
      return (await window.DeviceOrientationEvent.requestPermission()) === 'granted';
    }
    return true;
  } catch {
    return false;
  }
}

// No background sampling or network requests. Remove stale bearings and listeners.
export function watchCompass(onHeading, onStatus, win = window, doc = document) {
  let timer;
  let stopped = false;
  let listening = false;
  let absoluteSource = false;
  // Throttle (13 dic 2026, auditoría de animaciones): el sensor
  // dispara ~60/s y cada uno reescribía el cono. Máximo 10/s y zona
  // muerta de 1°: el giro se ve igual, sin repintar de más.
  let lastEmitAt = 0;
  let lastHeading = null;
  const clearBearing = () => { onHeading(null); onStatus('waiting'); };
  const armTimeout = () => {
    win.clearTimeout(timer);
    timer = win.setTimeout(clearBearing, 5000);
  };
  const receive = event => {
    if (doc.hidden || stopped) return;
    const angle = win.screen?.orientation?.angle ?? win.orientation ?? 0;
    const heading = readCompassHeading(event, Number.isFinite(angle) ? angle : 0);
    if (heading === null || (absoluteSource && event.type !== 'deviceorientationabsolute')) return;
    if (event.type === 'deviceorientationabsolute') absoluteSource = true;
    const now = Date.now();
    if (lastHeading !== null && now - lastEmitAt < 100 && Math.abs(headingDelta(heading, lastHeading)) < 1) return;
    if (now - lastEmitAt < 100) return;
    lastEmitAt = now;
    lastHeading = heading;
    onHeading(heading);
    onStatus('active');
    armTimeout();
  };
  const remove = () => {
    win.removeEventListener('deviceorientation', receive);
    win.removeEventListener('deviceorientationabsolute', receive);
    win.clearTimeout(timer);
    listening = false;
  };
  const visibility = () => {
    remove();
    absoluteSource = false;
    clearBearing();
    if (!doc.hidden && !stopped) {
      win.addEventListener('deviceorientation', receive);
      win.addEventListener('deviceorientationabsolute', receive);
      listening = true;
      armTimeout();
    }
  };
  doc.addEventListener('visibilitychange', visibility);
  visibility();
  return () => {
    stopped = true;
    if (listening) remove();
    win.clearTimeout(timer);
    doc.removeEventListener('visibilitychange', visibility);
    onHeading(null);
  };
}
