// Banner «Nueva versión disponible» (M16, fluidez 4ª pasada, nov 2026):
// con registerType 'autoUpdate' el cliente de vite-plugin-pwa corre la
// rama auto: ahí NO existe onNeedRefresh (solo vive en la rama `prompt`,
// listener `waiting`). La rama auto escucha `activated` y, si el SW nuevo
// se activó con isUpdate, llama a onNeedReload si existe — y si no,
// recarga la página por su cuenta. Por eso la #497 nunca encendía el
// banner Y la app se auto-recargaba en cada despliegue. Estos handlers
// cubren los dos callbacks con el mismo aviso; la recarga solo la
// dispara el usuario con el botón «Actualizar» del banner. Nada aquí
// recarga por su cuenta: el bucle de la #229 lo causaba selfDestroying
// (ya no existe) y aquí no hay ningún reload automático.
import { useUIStore } from '../store/useUIStore.js';

export function createSwUpdateHandlers() {
  return {
    onNeedRefresh() {
      // Rama `prompt` (por si el registerType cambia algún día): solo
      // dispara cuando el sw.js servido es distinto al instalado
      // (despliegue nuevo de verdad); sin versión nueva no hay evento
      // y el banner no aparece.
      console.log('[SW] Update available, showing update banner.');
      useUIStore.getState().setSwUpdateAvailable(true);
    },
    onNeedReload() {
      // Rama auto: el SW nuevo ya se activó (skipWaiting) y la página
      // sigue con el JS viejo en memoria. Sin este callback el cliente
      // recargaría solo; aquí solo se avisa.
      console.log('[SW] Update available, showing update banner.');
      useUIStore.getState().setSwUpdateAvailable(true);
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
