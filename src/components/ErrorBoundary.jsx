import React from 'react';
import LoadFailureView from './LoadFailureView.jsx';
import {canAutoRecover, claimAutoRecovery, reloadClearingStaleAssets} from '../lib/loadRecovery.js';
export {isChunkError, reloadClearingStaleAssets} from '../lib/loadRecovery.js';

// Límite de error de una sección. Dos recuperaciones distintas:
// 1. Chunk obsoleto evidente tras un despliegue: recarga inmediata
//    limpiando cachés del SW (guardia de 15 s en loadRecovery.js).
// 2. Cualquier otro fallo con conexión (chunk lento, timeout, crash
//    transitorio): LoadFailureView reintenta solo con espera y tope
//    antes de rendirse, en vez de quedarse en «Algo salió mal» hasta
//    que el usuario toque Reintentar.
// Además se reinicia cuando cambia `resetKey` (la ruta): antes el
// error quedaba pegado aunque el usuario cambiara de sección con la
// barra inferior. Los boundaries de modales pasan autoRetry={false}:
// un fallo ahí no debe recargar toda la página.
export class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = {hasError:false,error:null,autoReloading:false}; }
  static getDerivedStateFromError(error) { return {hasError:true,error,autoReloading:canAutoRecover(error)}; }
  componentDidCatch(error, info) {
    if (claimAutoRecovery(error)) {
      reloadClearingStaleAssets().then(reloading => { if (!reloading) this.setState({autoReloading:false}); });
      return;
    }
    if (this.state.autoReloading) this.setState({autoReloading:false});
    console.error('ErrorBoundary caught an error',error,info);
  }
  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({hasError:false,error:null,autoReloading:false});
    }
  }
  render() {
    if (this.state.hasError) {
      return (
        <LoadFailureView
          error={this.state.error}
          recovering={this.state.autoReloading}
          autoRetry={this.props.autoRetry !== false && !this.state.autoReloading}
          hasCachedContent={Boolean(this.props.hasCachedContent)}
        />
      );
    }
    return this.props.children;
  }
}
export default ErrorBoundary;
