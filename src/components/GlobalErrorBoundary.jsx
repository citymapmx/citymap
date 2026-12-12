import {ErrorBoundary} from './ErrorBoundary.jsx';
import {hasCachedHomeContent} from '../lib/loadRecovery.js';

// Boundary global: misma recuperación silenciosa en el lugar que el de
// sección (ErrorBoundary), solo que el aviso final ocupa la pantalla
// completa. hasCachedContent se lee al pintar el fallo, no al montar.
export class GlobalErrorBoundary extends ErrorBoundary {
  render() {
    if (!this.state.hasError) return this.props.children;
    return this.renderFailure(true, hasCachedHomeContent());
  }
}
