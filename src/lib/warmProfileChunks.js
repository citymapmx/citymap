// Calentar tras el arranque los 4 chunks alcanzables desde el perfil
// (FavsView, UserNotifs, BusinessLanding, AddBizModal): si su import()
// ya resolvió desde la caché de módulo, el tap no depende de la red al
// reanudar — que es justo cuando la red del WebView puede estar muerta.
// Se hace cuando el navegador está ocioso (requestIdleCallback con tope;
// iOS Safari no lo tiene, así que el respaldo es setTimeout) para no
// competir con la primera pantalla. Un fallo se ignora en silencio: el
// chunk se cargará bajo demanda como antes.
const PROFILE_CHUNKS = [
  () => import('../views/FavsView.jsx'),
  () => import('../components/UserNotifs.jsx'),
  () => import('../components/BusinessLanding.jsx'),
  () => import('../components/AddBizModal.jsx'),
];

export function warmChunks(importFns) {
  for (const load of importFns) {
    try {
      const result = load();
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch { /* un import() no lanza en síncrono; por si acaso */ }
  }
}

export function warmProfileChunks({ idleTimeoutMs = 10000, fallbackDelayMs = 5000 } = {}) {
  const run = () => warmChunks(PROFILE_CHUNKS);
  if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(run, { timeout: idleTimeoutMs });
  } else if (typeof window !== 'undefined') {
    setTimeout(run, fallbackDelayMs);
  }
}
