import LoadFailureView from './components/LoadFailureView.jsx';
import { hasCachedHomeContent } from './lib/loadRecovery.js';
import { initializeTheme } from './lib/theme.js';
import { createSwUpdateHandlers } from './lib/swUpdate.js';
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
  createRoot(document.getElementById('root')).render(<LoadFailureView error={error} autoRetry hasCachedContent={hasCachedHomeContent()} fullPage/>);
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
      // (hallazgo #5). Los callbacks viven en src/lib/swUpdate.js
      // (createSwUpdateHandlers): con registerType 'autoUpdate' el
      // cliente del plugin corre la rama auto, donde NO existe
      // onNeedRefresh — solo onNeedReload. Desde el 10 dic 2026 ya NO
      // hay banner «Nueva versión disponible»: ambos callbacks solo
      // anotan en consola y el SW nuevo toma el control en segundo
      // plano (skipWaiting + clientsClaim), así la versión nueva llega
      // sola al refrescar o reabrir, sin aviso y sin recargar mientras
      // se usa. En citymap.world sí hay una recarga segura tras la
      // activación (la app nunca arranca en ese origen y se quedaba
      // con el diseño viejo): la decide swUpdate.js con guardias, y
      // aquí solo se le dice si hay una navegación en curso para no
      // matarla nunca (lección #617/#622). OJO: los callbacks deben existir aunque no hagan nada
      // visible — sin onNeedReload, el cliente recargaría la página
      // solo en cada despliegue (y una recarga a mitad de uso puede
      // matar una navegación, lección #617/#622). El bucle de la #229
      // no puede volver: lo causaba selfDestroying (ya no existe en
      // vite.config.js) y aquí no hay ningún reload automático.
      // (El SW de push, /firebase-messaging-sw.js, es otro registro aparte
      // y sigue intacto en useWebPush.js.)
      import('virtual:pwa-register').then(({ registerSW }) => {
        registerSW(createSwUpdateHandlers({
          isNavigationActive: () => useUIStore.getState().navActive,
        }));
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
