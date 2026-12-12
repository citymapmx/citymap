import React from 'react';
import LoadFailureView from './LoadFailureView.jsx';
import {
  canAutoRecover,
  claimAutoRecovery,
  isChunkError,
  isOnline,
  LOAD_FAILURE_IN_PLACE_RETRY_DELAYS_MS,
  reloadClearingStaleAssets,
} from '../lib/loadRecovery.js';
export {isChunkError, reloadClearingStaleAssets} from '../lib/loadRecovery.js';

// Límite de error de una sección. Recuperación silenciosa (12 dic 2026,
// Jonathan eligió A + D: «que nunca se vea» + causa raíz):
// 1. Chunk obsoleto evidente tras un despliegue: recarga inmediata
//    limpiando cachés del SW (guardia de 15 s en loadRecovery.js),
//    mostrando solo los tres puntos de carga, sin tarjeta.
// 2. Cualquier otro fallo con conexión (chunk lento, timeout, el
//    «Importing a module script failed» de iOS, crash transitorio):
//    reintento EN EL LUGAR con espera creciente — se remonta la
//    sección sin recargar la página (lazyWithTimeout ya no guarda la
//    promesa rechazada). Antes cada reintento recargaba la página
//    entera con tope global de 2 por 5 min; agotado el tope, la
//    tarjeta «Algo salió mal» salía en cualquier sección.
// 3. Si tras los reintentos en el lugar el fallo sigue siendo de chunk
//    con conexión, ya es evidencia de mezcla de versiones (el chunk
//    viejo ya no existe en el servidor): una sola recarga limpiando
//    cachés, con la misma guardia anti-bucle. Sin conexión nunca se
//    recarga: se muestra el aviso mínimo y vuelve sola al reconectar.
// Además se reinicia cuando cambia `resetKey` (la ruta). Los boundaries
// de modales pasan autoRetry={false}: un fallo ahí no debe recargar
// toda la página, pero el botón Reintentar remonta el modal en el lugar.
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {hasError:false, error:null, autoReloading:false, retrying:false, exhausted:false};
    this.retryTimer = null;
    this.retryAttempt = 0;
    this.lastErrorAt = 0;
  }
  static getDerivedStateFromError(error) {
    return {hasError:true, error, autoReloading:canAutoRecover(error), retrying:false, exhausted:false};
  }
  componentDidCatch(error, info) {
    if (claimAutoRecovery(error)) {
      reloadClearingStaleAssets().then(reloading => {
        if (!reloading) this.setState({autoReloading:false, exhausted:true});
      });
      return;
    }
    console.error('ErrorBoundary caught an error', error, info);
    if (this.props.autoRetry === false || !isOnline()) {
      this.setState({autoReloading:false, exhausted:true});
      return;
    }
    // Un episodio nuevo (más de un minuto sin errores) recupera todos
    // los reintentos: el tope es por episodio, no global por ventana.
    const now = Date.now();
    if (now - this.lastErrorAt > 60000) this.retryAttempt = 0;
    this.lastErrorAt = now;
    if (this.retryAttempt < LOAD_FAILURE_IN_PLACE_RETRY_DELAYS_MS.length) {
      const delayMs = LOAD_FAILURE_IN_PLACE_RETRY_DELAYS_MS[this.retryAttempt];
      this.retryAttempt += 1;
      this.setState({autoReloading:false, retrying:true});
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        this.setState({hasError:false, error:null, retrying:false, exhausted:false});
      }, delayMs);
      return;
    }
    // Reintentos en el lugar agotados y sigue siendo fallo de chunk con
    // conexión: mezcla de versiones confirmada por persistencia. Una
    // recarga limpiando cachés, con guardia; si la guardia la bloquea,
    // se muestra el aviso mínimo con Reintentar manual.
    if (isChunkError(error) && claimAutoRecovery({...error, name:'ChunkLoadError', message:error?.message || 'chunk'})) {
      this.setState({autoReloading:true, retrying:false});
      reloadClearingStaleAssets().then(reloading => {
        if (!reloading) this.setState({autoReloading:false, exhausted:true});
      });
      return;
    }
    this.setState({autoReloading:false, retrying:false, exhausted:true});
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
