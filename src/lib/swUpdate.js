// Actualización sin aviso (10 dic 2026, pedido de Jonathan: quitar el
// banner «Nueva versión disponible»): cuando hay un despliegue nuevo,
// el SW nuevo ya toma el control en segundo plano (skipWaiting +
// clientsClaim en vite.config.js) y la página sigue con el JS viejo en
// memoria hasta que el usuario refresca o reabre la app — ahí ya llega
// lo nuevo, sin haber visto ningún aviso. Nada aquí recarga por su
// cuenta: una recarga a mitad de uso puede matar una navegación
// (lección de la #617/#622), y el bucle de la #229 lo causaba
// selfDestroying (ya no existe).
//
// OJO con vite-plugin-pwa (cliente 1.3.0, rama auto): en `activated`
// hace «si hay onNeedReload, lo llama; si no, recarga la página por
// su cuenta». Por eso onNeedReload DEBE existir aunque no haga nada
// visible: sin este callback, el cliente recargaría la página solo en
// cada despliegue. Lo mismo vale para onNeedRefresh en la rama `prompt`
// (por si el registerType cambia algún día): sin él, el cliente
// también recarga solo. Ambos callbacks solo registran en consola.
export function createSwUpdateHandlers() {
  return {
    onNeedRefresh() {
      // Rama `prompt` (no corre con registerType 'autoUpdate', pero se
      // mantiene como guarda): solo se anota; nada visible, nada de
      // recarga. El SW nuevo ya está activo en segundo plano.
      console.log('[SW] Update ready in background; will apply on next load.');
    },
    onNeedReload() {
      // Rama auto: el SW nuevo ya se activó (skipWaiting) y la página
      // sigue con el JS viejo en memoria. Solo se anota: sin este
      // callback el cliente recargaría solo; aquí no hay ningún reload.
      console.log('[SW] Update ready in background; will apply on next load.');
    },
    onRegistered(r) {
      // Revisar si hay versión nueva en cuanto arranca (no solo cada
      // hora): después de un despliegue, el teléfono trae la versión
      // nueva en la siguiente apertura en vez de seguir hasta una hora
      // con el JS viejo. Solo comprueba, no recarga.
      r && r.update().catch(() => {});
      r && setInterval(() => { r.update(); }, 60 * 60 * 1000);
    },
    onRegisterError(error) { console.error('SW registration error', error); },
  };
}
