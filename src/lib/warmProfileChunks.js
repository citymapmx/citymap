// Calentar tras el arranque el chunk de Notificaciones, alcanzable desde
// el perfil: si su import() ya resolvió desde la caché de módulo, el tap
// no depende de la red al reanudar — que es justo cuando la red del
// WebView puede estar muerta.
// Se hace cuando el navegador está ocioso (requestIdleCallback con tope;
// iOS Safari no lo tiene, así que el respaldo es setTimeout) para no
// competir con la primera pantalla. Un fallo se ignora en silencio: el
// chunk se cargará bajo demanda como antes.
//
// Rapidez H8 (10 dic 2026): BusinessLanding, AddBizModal y FavsView ya NO
// se calientan: en ocioso bajaban ~68 KB (BusinessLanding 12,6 KB,
// AddBizModal 7,1 KB + Uploader 10 KB que importa, FavsView 9,8 KB +
// lottieAnimaciones 29 KB que arrastran sus estados vacíos) compitiendo
// con el contenido. Se cargan bajo demanda al abrir el modal/vista que
// los usa (cuestan ~0,5 s más la primera vez). Esto no es acortar la
// cadena de arranque (diferido 5 dic): es solo dejar de precargar lo
// que no se ha pedido.
const PROFILE_CHUNKS = [
  () => import('../components/UserNotifs.jsx'),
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
