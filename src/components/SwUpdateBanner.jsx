import { useUIStore } from '../store/useUIStore.js';
import { useTranslation } from '../hooks/useTranslation.js';

// Banner «Nueva versión disponible» (M16, fluidez 3ª pasada).
// Lo muestra App.jsx cuando onNeedRefresh (main.jsx) detecta un sw.js
// distinto, es decir, solo cuando hay un despliegue nuevo de verdad.
// Píldora discreta abajo, mismo hueco que el toast (.tb): no tapa el
// contenido ni la barra inferior. Dos acciones y nada automático:
//  - «Actualizar»: recarga la página; el SW nuevo ya está activo
//    (skipWaiting + clientsClaim), así que tras la recarga llega lo nuevo
//    y el banner no vuelve hasta el siguiente despliegue.
//  - X: lo oculta en esta sesión sin recargar; onNeedRefresh no vuelve
//    a disparar para la misma versión, así que no insiste.
// La recarga NUNCA es automática: el bucle de la #229 lo causaba
// selfDestroying (ya no existe), y aun así aquí no hay ningún reload
// que no nazca de un toque del usuario.
export default function SwUpdateBanner() {
  const { t } = useTranslation();
  const setSwUpdateAvailable = useUIStore((s) => s.setSwUpdateAvailable);

  return (
    <div
      role="status"
      aria-label={t('sw_update_available')}
      style={{
        position: 'fixed',
        bottom: 72,
        left: 0,
        right: 0,
        margin: '0 auto',
        width: 'max-content',
        maxWidth: 'calc(100vw - 32px)',
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        background: 'rgba(0,0,0,0.75)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        color: '#fff',
        padding: '8px 8px 8px 16px',
        borderRadius: 20,
        fontSize: 13,
        fontFamily: "'DM Sans',system-ui,sans-serif",
        fontWeight: 600,
        zIndex: 99999,
        boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
        animation: 'fadeUp .3s ease',
      }}
    >
      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {t('sw_update_available')}
      </span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        style={{
          background: '#fff',
          color: '#18181B',
          border: 'none',
          borderRadius: 999,
          padding: '6px 12px',
          fontSize: 13,
          fontWeight: 800,
          fontFamily: "'DM Sans',system-ui,sans-serif",
          cursor: 'pointer',
          flexShrink: 0,
        }}
      >
        {t('sw_update_action')}
      </button>
      <button
        type="button"
        aria-label={t('sw_update_dismiss')}
        onClick={() => setSwUpdateAvailable(false)}
        style={{
          background: 'transparent',
          color: '#fff',
          border: 'none',
          borderRadius: '50%',
          width: 28,
          height: 28,
          fontSize: 14,
          lineHeight: 1,
          cursor: 'pointer',
          flexShrink: 0,
        }}
      >
        ✕
      </button>
    </div>
  );
}
