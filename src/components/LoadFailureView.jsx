import {useEffect, useRef, useState} from 'react';
import {useTranslation} from '../hooks/useTranslation.js';
import {useUIStore} from '../store/useUIStore.js';
import {getT} from '../lib/constants.js';
import {
  canAutoRetryLoadFailure,
  claimAutoRetryLoadFailure,
  isChunkError,
  isLoadTimeoutError,
  isOnline,
  isTransientLoadError,
  retryPageLoad,
} from '../lib/loadRecovery.js';
import ThreeDots from './ui/ThreeDots.jsx';

// Vista de fallo de carga (rediseño 11 dic 2026, reporte de Jonathan:
// «me aparece mucho eso y se ve mal»). Antes era texto mínimo sobre la
// aurora pastel, con icono de wifi tachado y «Comprueba tu conexión»
// aunque hubiera conexión: parecía «sin internet» y se veía lavada.
// Ahora: fondo opaco del tema (la aurora no se cuela), tarjeta sobria
// acorde a la app en claro y oscuro, icono y mensaje según la causa
// distinguible (sin conexión / carga que tardó / sección que no llegó
// / problema al mostrar), y mientras el reintento automático con
// espera está en curso se ve «Estamos reintentando», no un error.
// Sin conexión sigue sin botón inútil: la sección vuelve sola al
// recuperar la conexión (evento 'online').
function WifiOffIcon({color}) {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M2 8.5a15 15 0 0 1 20 0" />
      <path d="M5.5 12.5a10 10 0 0 1 13 0" />
      <path d="M9 16.4a5 5 0 0 1 6 0" />
      <circle cx="12" cy="19.5" r="1.3" fill={color} stroke="none" />
      <line x1="3" y1="3" x2="21" y2="21" />
    </svg>
  );
}

function RefreshIcon({color}) {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v6h-6" />
    </svg>
  );
}

function AlertIcon({color}) {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5" />
      <circle cx="12" cy="16.5" r="1.2" fill={color} stroke="none" />
    </svg>
  );
}

export default function LoadFailureView({
  error,
  fullPage = false,
  recovering = false,
  autoRetry = false,
  hasCachedContent = false,
  onRetry = null,
}) {
  const { t } = useTranslation();
  const T = getT(useUIStore(state => state.dark));
  const [online, setOnline] = useState(isOnline);
  const [wasOffline, setWasOffline] = useState(() => !isOnline());
  const wasOfflineRef = useRef(!isOnline());
  const retriedRef = useRef(false);
  const autoRetryClaimRef = useRef(null);
  const [autoRetrying, setAutoRetrying] = useState(
    () => Boolean(autoRetry && !recovering && error && canAutoRetryLoadFailure(error)),
  );

  useEffect(() => {
    const update = () => {
      const value = isOnline();
      setOnline(value);
      if (!value) {
        setWasOffline(true);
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

  // Reintento automático con espera y tope (loadRecovery.js): si la
  // recarga vuelve a caer, el segundo intento de un fallo de carga
  // limpia las cachés del SW para romper una mezcla de versiones; la
  // caché de datos de localStorage queda intacta y la home repinta
  // con ella. Agotados los intentos, se muestra la pantalla final.
  useEffect(() => {
    if (!autoRetry || recovering || !online || !error || wasOfflineRef.current) return undefined;
    if (!autoRetryClaimRef.current) {
      autoRetryClaimRef.current = claimAutoRetryLoadFailure(error);
    }
    const claim = autoRetryClaimRef.current;
    if (!claim) {
      setAutoRetrying(false);
      return undefined;
    }
    setAutoRetrying(true);
    const timer = setTimeout(() => {
      const result = retryPageLoad(error, {
        clearStaleAssets: claim.attempt >= 2 && isTransientLoadError(error),
      });
      Promise.resolve(result)
        .then(ok => { if (!ok) setAutoRetrying(false); })
        .catch(() => setAutoRetrying(false));
    }, claim.delayMs);
    return () => clearTimeout(timer);
  }, [autoRetry, recovering, online, error]);

  const isRecovering = recovering || autoRetrying;
  const timedOut = isLoadTimeoutError(error);
  const chunkFailed = isChunkError(error);

  let title;
  let message;
  let Icon = AlertIcon;
  if (!online) {
    title = t('comun_sin_conexion', 'Sin conexión');
    message = t('comun_necesita_internet', 'Vuelve sola cuando tengas internet.');
    Icon = WifiOffIcon;
  } else if (isRecovering) {
    title = t('comun_estamos_reintentando', 'Estamos reintentando');
    message = hasCachedContent
      ? t('comun_reintentando_con_cache', 'Un momento: volverás a ver tu contenido guardado.')
      : t('comun_reintentando_carga', 'Un momento, estamos cargando de nuevo.');
    Icon = RefreshIcon;
  } else if (wasOffline) {
    title = t('comun_conexion_restablecida', 'Conexión restablecida');
    message = t('comun_ya_puedes_reintentar', 'Ya puedes reintentar para continuar donde estabas.');
    Icon = RefreshIcon;
  } else if (timedOut) {
    title = t('comun_carga_tardando', 'La carga está tardando');
    message = hasCachedContent
      ? t('comun_tienes_contenido_guardado', 'Tienes contenido guardado en este dispositivo. Reintenta para volver a verlo.')
      : t('comun_conexion_activa_sin_respuesta', 'Tu conexión sigue activa, pero esta sección no respondió. Inténtalo de nuevo.');
    Icon = RefreshIcon;
  } else if (chunkFailed) {
    title = t('comun_no_pudimos_cargar', 'No pudimos cargar esta sección');
    message = hasCachedContent
      ? t('comun_tienes_contenido_guardado', 'Tienes contenido guardado en este dispositivo. Reintenta para volver a verlo.')
      : t('comun_actualizacion_o_conexion_lenta', 'Puede ser una actualización reciente o una conexión lenta. Inténtalo de nuevo.');
    Icon = RefreshIcon;
  } else {
    title = t('comun_algo_salio_mal', 'Algo salió mal');
    message = hasCachedContent
      ? t('comun_tienes_contenido_guardado', 'Tienes contenido guardado en este dispositivo. Reintenta para volver a verlo.')
      : t('comun_problema_al_mostrar', 'Ocurrió un problema al mostrar esta sección. Inténtalo de nuevo.');
  }

  // Mientras se reintenta en silencio no hay tarjeta ni texto de
  // error: solo los tres puntos de carga sobre el fondo del tema,
  // igual que al navegar entre secciones (12 dic 2026, opción A).
  if (isRecovering) {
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

  return (
    <div style={{
      minHeight: fullPage ? '100dvh' : 'calc(100dvh - 190px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20,
      boxSizing: 'border-box',
      // Fondo opaco del tema siempre: en sección era transparente y la
      // aurora pastel se colaba detrás del texto (lo que se veía mal).
      background: T.bg,
    }}>
      <section
        role="status"
        aria-live="polite"
        style={{
          width: '100%',
          maxWidth: 360,
          boxSizing: 'border-box',
          textAlign: 'center',
          fontFamily: 'inherit',
          color: T.text,
          background: T.card,
          border: `1px solid ${T.border}`,
          borderRadius: 24,
          boxShadow: T.shadowLg,
          padding: '30px 24px 26px',
        }}
      >
        {fullPage ? (
          <img
            src="/logo-brand.png"
            alt="CityMap"
            width={132}
            style={{
              width: 132,
              maxWidth: '60%',
              objectFit: 'contain',
              display: 'block',
              margin: '0 auto 22px',
              filter: T.dark ? undefined : 'brightness(0)',
            }}
          />
        ) : null}
        <div style={{
          width: 56,
          height: 56,
          borderRadius: '50%',
          background: T.iconBg,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 16px',
        }}>
          <Icon color={T.sub} />
        </div>
        <h2 style={{fontSize: 19, fontWeight: 800, letterSpacing: '-0.01em', margin: '0 0 8px', color: T.text}}>
          {title}
        </h2>
        <p style={{fontSize: 14, color: T.sub, lineHeight: 1.55, margin: '0 auto', maxWidth: 300}}>
          {message}
        </p>
        {isRecovering ? (
          <div style={{display: 'flex', justifyContent: 'center', marginTop: 20}}>
            <ThreeDots size={8} gap={7} color={T.sub} />
          </div>
        ) : online ? (
          <button
            type="button"
            onClick={() => { if (onRetry) onRetry(); else retryPageLoad(error); }}
            style={{
              marginTop: 20,
              minHeight: 46,
              padding: '12px 28px',
              borderRadius: 999,
              border: 0,
              background: T.text,
              color: T.bg,
              fontSize: 14.5,
              fontWeight: 700,
              fontFamily: 'inherit',
              cursor: 'pointer',
            }}
          >
            {t('comun_reintentar', 'Reintentar')}
          </button>
        ) : null}
      </section>
    </div>
  );
}
