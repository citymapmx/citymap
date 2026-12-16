import React from 'react';
import LoadFailureView from './LoadFailureView.jsx';
import {
  canAutoRecover,
  claimAutoRecovery,
  inPlaceRetryDelayMs,
  isChunkError,
  isOnline,
  reloadClearingStaleAssets,
} from '../lib/loadRecovery.js';
export {isChunkError, reloadClearingStaleAssets} from '../lib/loadRecovery.js';

// Límite de error de una sección. Recuperación silenciosa y SIN
// pantalla final (16 dic 2026, Jonathan: «Nunca esa pantalla», tras
// ver la tarjeta «No pudimos cargar esta sección»): mientras algo
// falla solo se ven los tres puntos de carga y el reintento sigue
// solo, con espera creciente hasta 30 s, sin tope de intentos.
// 1. Chunk obsoleto evidente tras un despliegue: recarga inmediata
//    limpiando cachés del SW (guardia de 15 s en loadRecovery.js).
// 2. Cualquier otro fallo: reintento EN EL LUGAR (remonta la sección
//    sin recargar la página; lazyWithTimeout ya no guarda la promesa
//    rechazada), también en los boundaries de modales/admin
//    (autoRetry={false} solo significa «no recargues la página»).
// 3. Si el fallo de chunk persiste tras 4 reintentos en el lugar, es
//    mezcla de versiones: una recarga limpiando cachés, con guardia;
//    si la guardia la bloquea o no hay conexión, se sigue reintentando
//    en el lugar. Sin conexión el temporizador espera y el evento
//    'online' de LoadFailureView remonta al reconectar.
// Además se reinicia cuando cambia `resetKey` (la ruta).
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {hasError:false, error:null, autoReloading:false, retrying:false, exhausted:false};
    this.retryTimer = null;
    this.retryAttempt = 0;
    this.lastErrorAt = 0;
  }
  static getDerivedStateFromError(error) {
    return {hasError:true, error, autoReloading:canAutoRecover(error), retrying:true, exhausted:false};
  }
  scheduleRetry() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryAttempt += 1;
    const delayMs = inPlaceRetryDelayMs(this.retryAttempt);
    this.setState({autoReloading:false, retrying:true, exhausted:false});
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (!isOnline()) {
        // Sin conexión no se remonta ni se recarga: se espera, con
        // los puntos de carga, hasta que vuelva (el 'online' de
        // LoadFailureView también remonta en cuanto reconecta).
        this.scheduleRetry();
        return;
      }
      this.setState({hasError:false, error:null, retrying:false, exhausted:false});
    }, delayMs);
  }
  componentDidCatch(error, info) {
    if (claimAutoRecovery(error)) {
      this.setState({autoReloading:true, retrying:true});
      reloadClearingStaleAssets().then(reloading => {
        if (!reloading) this.scheduleRetry();
      });
      return;
    }
    console.error('ErrorBoundary caught an error', error, info);
    // Un episodio nuevo (más de un minuto sin errores) recupera la
    // espera corta: la escalera es por episodio, no de por vida.
    const now = Date.now();
    if (now - this.lastErrorAt > 60000) this.retryAttempt = 0;
    this.lastErrorAt = now;
    // Chunk persistente con conexión tras 4 reintentos en el lugar:
    // mezcla de versiones confirmada por persistencia. Una recarga
    // limpiando cachés, con guardia anti-bucle; los modales/admin
    // (autoRetry={false}) nunca recargan la página.
    if (this.props.autoRetry !== false && this.retryAttempt >= 4 && isChunkError(error)
      && claimAutoRecovery({...error, name:'ChunkLoadError', message:error?.message || 'chunk'})) {
      this.setState({autoReloading:true, retrying:true});
      reloadClearingStaleAssets().then(reloading => {
        if (!reloading) this.scheduleRetry();
      });
      return;
    }
    this.scheduleRetry();
  }
  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      if (this.retryTimer) { clearTimeout(this.retryTimer); this.retryTimer = null; }
      this.retryAttempt = 0;
      this.setState({hasError:false, error:null, autoReloading:false, retrying:false, exhausted:false});
    }
  }
  componentWillUnmount() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
  }
  retryInPlace = () => {
    if (this.retryTimer) { clearTimeout(this.retryTimer); this.retryTimer = null; }
    this.retryAttempt = 0;
    this.setState({hasError:false, error:null, autoReloading:false, retrying:false, exhausted:false});
  };
  renderFailure(fullPage = false, hasCachedContent = this.props.hasCachedContent) {
    return (
      <LoadFailureView
        error={this.state.error}
        recovering={this.state.autoReloading || this.state.retrying}
        autoRetry={false}
        hasCachedContent={Boolean(hasCachedContent)}
        onRetry={this.retryInPlace}
        fullPage={fullPage}
      />
    );
  }
  render() {
    if (this.state.hasError) return this.renderFailure(false);
    return this.props.children;
  }
}
export default ErrorBoundary;
