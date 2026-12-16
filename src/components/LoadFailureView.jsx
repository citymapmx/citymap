import {useEffect, useRef, useState} from 'react';
import {useUIStore} from '../store/useUIStore.js';
import {getT} from '../lib/constants.js';
import {
  claimAutoRetryLoadFailure,
  isOnline,
  isTransientLoadError,
  retryPageLoad,
} from '../lib/loadRecovery.js';
import ThreeDots from './ui/ThreeDots.jsx';

// Vista de fallo de carga. 16 dic 2026, Jonathan, tras ver la tarjeta
// «No pudimos cargar esta sección» al abrir la app justo después de un
// despliegue: «Nunca esa pantalla». Ya no existe tarjeta final de
// error en ninguna superficie (arranque, sección o sin conexión):
// solo los tres puntos de carga mientras la recuperación sigue sola.
// - Arranque (autoRetry): recarga con espera creciente sin tope
//   (loadRecovery.js); el segundo intento y cada quinto limpian las
//   cachés del SW para romper una mezcla de versiones. La caché de
//   datos de localStorage no se toca.
// - Sección (onRetry del ErrorBoundary): el boundary remonta en el
//   lugar con la misma escalera de espera, también sin tope.
// - Sin conexión: puntos de carga y, al volver la conexión (evento
//   'online'), reintento en el lugar o recarga si es el arranque.
// hasCachedContent se conserva en la API por compatibilidad; ya no
// cambia ningún texto porque no se muestra texto alguno.
export default function LoadFailureView({
  error,
  fullPage = false,
  autoRetry = false,
  onRetry = null,
}) {
  const T = getT(useUIStore(state => state.dark));
  const [online, setOnline] = useState(isOnline);
  const wasOfflineRef = useRef(!isOnline());
  const retriedRef = useRef(false);
  const autoRetryClaimRef = useRef(null);

  useEffect(() => {
    const update = () => {
      const value = isOnline();
      setOnline(value);
      if (!value) {
        wasOfflineRef.current = true;
        retriedRef.current = false;
        return;
      }
      if (wasOfflineRef.current && !retriedRef.current) {
        retriedRef.current = true;
        // Con boundary, reconectar remonta la sección en el lugar; la
        // recarga de página queda solo para el fallo de arranque.
        if (onRetry) onRetry();
        else retryPageLoad(error);
      }
    };
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, [error, onRetry]);

  // Reintento automático del arranque, sin tope: si la recarga vuelve
  // a caer, se reclama otro intento con espera mayor (hasta 30 s) y
  // se vuelve a recargar. Nunca se rinde ni muestra tarjeta.
  useEffect(() => {
    if (!autoRetry || !online || !error || wasOfflineRef.current) return undefined;
    if (!autoRetryClaimRef.current) {
      autoRetryClaimRef.current = claimAutoRetryLoadFailure(error);
    }
    const claim = autoRetryClaimRef.current;
    if (!claim) return undefined;
    const timer = setTimeout(() => {
      retryPageLoad(error, {
        clearStaleAssets: (claim.attempt === 2 || claim.attempt % 5 === 0)
          && isTransientLoadError(error),
      });
    }, claim.delayMs);
    return () => clearTimeout(timer);
  }, [autoRetry, online, error]);

  return (
    <div style={{
      minHeight: fullPage ? '100dvh' : 'calc(100dvh - 190px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20,
      boxSizing: 'border-box',
      background: T.bg,
    }}>
      <ThreeDots size={8} gap={7} color={T.sub} />
    </div>
  );
}
