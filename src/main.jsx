import LoadFailureView from './components/LoadFailureView.jsx';
import { initializeTheme } from './lib/theme.js';
import { useUIStore } from './store/useUIStore.js';
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import { HelmetProvider } from 'react-helmet-async'
import { LazyMotion, domAnimation } from 'framer-motion'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const stopTheme = initializeTheme(useUIStore);
if (import.meta.hot) import.meta.hot.dispose(stopTheme);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes
      gcTime: 30 * 60 * 1000, // 30 minutes (cache time)
      refetchOnWindowFocus: false, // Prevents refetching when switching tabs for speed
      retry: 1, // Only retry once on failure
    },
  },
});

// Import failures propagate to a boundary or the startup fallback; they do not
// trigger a cache purge/reload merely because the connection failed.
const renderStartupFailure = error => {
  document.getElementById('boot-splash')?.remove();
  createRoot(document.getElementById('root')).render(<LoadFailureView error={error} fullPage/>);
};

// ─── Ruta /admin — carga sólo el panel sin la app completa ───────────────────
const isAdminRoute = window.location.pathname === '/admin' || window.location.pathname === '/admin/';

if (isAdminRoute) {
  // Importación dinámica: el bundle de la app principal NO se carga
  import('./AdminApp.jsx').then(({ default: AdminApp }) => {
    createRoot(document.getElementById('root')).render(
      <StrictMode>
        <HelmetProvider>
          <QueryClientProvider client={queryClient}>
            <AdminApp />
          </QueryClientProvider>
        </HelmetProvider>
      </StrictMode>
    );
  }).catch(renderStartupFailure);
} else {
  // App normal
  import('./App.jsx').then(({ default: App }) => {
    return import('./components/GlobalErrorBoundary.jsx').then(({ GlobalErrorBoundary }) => {

      // Service Worker REVIVIDO (nov 2026, parte B del «sin internet
      // al abrir»): sin registro, un arranque en frío sin internet no
      // tiene quién sirva el shell y el WebView muestra el error del
      // sistema. El registro es el mismo de antes de la muerte
      // (hallazgo #5). onNeedRefresh SOLO avisa: pone el banner
      // «Nueva versión disponible» (M16) y NUNCA recarga aquí — la
      // recarga la dispara el usuario con el botón del banner
      // (SwUpdateBanner.jsx). Forzar una recarga en el callback
      // causaba el bucle infinito de la #229; ese bucle no puede
      // volver: lo causaba selfDestroying (el SW se desinstalaba y
      // recargaba en cada visita) y ya no existe en vite.config.js,
      // y aquí no hay ningún reload automático.
      // (El SW de push, /firebase-messaging-sw.js, es otro registro aparte
      // y sigue intacto en useWebPush.js.)
      import('virtual:pwa-register').then(({ registerSW }) => {
        registerSW({
          onNeedRefresh() {
            // Solo dispara cuando el sw.js servido es distinto al
            // instalado (despliegue nuevo de verdad); sin versión
            // nueva no hay evento y el banner no aparece.
            console.log('[SW] Update available, showing update banner.');
            useUIStore.getState().setSwUpdateAvailable(true);
          },
          onRegistered(r) {
            // Revisar si hay versión nueva en cuanto arranca (no solo cada
            // hora): después de un despliegue, el teléfono trae la versión
            // nueva en la siguiente apertura en vez de seguir hasta una
            // hora con el JS viejo. Solo comprueba, no recarga: la
            // actualización se aplica sola en la siguiente visita
            // (skipWaiting + clientsClaim) y forzar una recarga aquí
            // causaría el bucle de la #229.
            r && r.update().catch(() => {});
            r && setInterval(() => { r.update(); }, 60 * 60 * 1000);
          },
          onRegisterError(error) { console.error('SW registration error', error); }
        });
      }).catch(() => {});

      // chunk_reload_guard now uses timestamps

      createRoot(document.getElementById('root')).render(
        <StrictMode>
          <GlobalErrorBoundary>
            <HelmetProvider>
              <QueryClientProvider client={queryClient}>
                <BrowserRouter>
                  <LazyMotion features={domAnimation}>
                    <App />
                  </LazyMotion>
                </BrowserRouter>
              </QueryClientProvider>
            </HelmetProvider>
          </GlobalErrorBoundary>
        </StrictMode>
      );
    });
  }).catch(renderStartupFailure);
}
