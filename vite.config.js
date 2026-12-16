import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  // Id único por despliegue: viaja como ?cg_v= en el salto entre
  // dominios (seoRoutes.crossDomainCityUrl) para que la copia guardada
  // del otro origen no sirva el HTML viejo tras un despliegue.
  define: {
    'import.meta.env.VITE_BUILD_ID': JSON.stringify(String(Date.now())),
  },
  plugins: [
    {
      // 2 dic 2026 (rendimiento gama baja): el index no precarga App y
      // la cascada index → App se pagaba en serie (cada salto ~1 s de
      // TTFB). Inyecta modulepreload del chunk de entrada para que el
      // navegador lo pida junto con el index. En dev no hay bundle: no
      // hace nada.
      // HomeView NO se precarga (2 dic 2026, ficha lenta S2): el HTML
      // es el mismo para / y para la ficha, así que cada ficha fría
      // descargaba 47 KB de home en vano; con AppRouter montando
      // HomeView detrás del detalle solo con background, la home se
      // descarga bajo demanda al volver (lazy + Suspense fallback).
      name: 'preload-app-chunks',
      transformIndexHtml(html, ctx) {
        const bundle = ctx?.bundle;
        if (!bundle) return html;
        const wanted = ['App'];
        const tags = [];
        for (const [fileName, chunk] of Object.entries(bundle)) {
          if (chunk.type !== 'chunk') continue;
          const name = chunk.name || fileName.replace(/^assets\//, '').replace(/\.[^.]+$/, '');
          if (!wanted.includes(name)) continue;
          const href = fileName.startsWith('/') ? fileName : `/${fileName}`;
          tags.push({ tag: 'link', attrs: { rel: 'modulepreload', href, crossorigin: '' } });
        }
        return tags.length ? { html, tags } : html;
      },
    },
    react({
      babel: {
        plugins: [
          ['babel-plugin-react-compiler', {
            target: '19',  // React 19 mode — enables all optimizations
          }]
        ]
      }
    }),
    VitePWA({
      registerType: 'autoUpdate',
      // SW REVIVIDO (nov 2026, parte B del «sin internet al abrir»):
      // el SW estuvo muerto a conciencia tras la #229 (hallazgo #5), y
      // sin él nada sirve el shell en un arranque en frío sin internet:
      // el WebView falla antes de que arranque la web y no llegan a
      // actuar ni la caché de localStorage (#382) ni LoadFailureView
      // (#385). La causa del bucle de la #229 era selfDestroying: el
      // script se desinstalaba y recargaba la página en cada visita
      // mientras el cliente lo volvía a registrar. Sin selfDestroying
      // no hay nada que desinstalar ni recargar: el SW es normal,
      // autoUpdate + skipWaiting + clientsClaim lo actualizan en
      // segundo plano: el SW nuevo se activa solo, pero la página ya
      // cargada sigue con el JS viejo hasta recargar. El aviso lo da
      // onNeedReload (src/lib/swUpdate.js, vía main.jsx): sin ese
      // callback el cliente del plugin recargaba solo en cada
      // despliegue (fluidez 4ª pasada) — onNeedRefresh NO existe en
      // la rama auto, solo en la de `prompt`. La espiral de caché de
      // sep 2026 (shell viejo con chunks nuevos que ya no existen)
      // queda cubierta por el guardia de recarga de loadRecovery.js
      // (solo ante error de chunk obsoleto, solo con red, una vez
      // cada 15 s) y por cleanupOutdatedCaches.
      includeAssets: ['icon-192.png'],
      workbox: {
        // navigateFallback: las rutas SPA (/, /tepic, /tepic/<negocio>)
        // sirven el index.html precacheado cuando no hay red — es lo
        // que hace posible el arranque en frío sin internet.
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/native-auth\.html/, /[?&]cg_v=/],
        // Only precache static assets, NOT JS chunks (they change every deploy)
        globPatterns: ['**/*.{css,html,ico,png,svg,webp,jpg,jpeg,otf}'],
        // Precaché solo primera pantalla (nov 2026, optimización 2):
        // antes precacheaba 4,27 MB en la primera visita, incluyendo
        // imágenes que casi nadie ve al abrir la app. Esas se descargan
        // bajo demanda cuando se ven. Se queda: index.html, CSS, logos,
        // iconos del manifest y og-image.png (portada para compartir).
        // La fuente Brunson del encabezado NO va en el precaché (el glob
        // no incluye ttf): se descarga por @font-face como antes.
        // NO tocar navigateFallback ni el registro del SW (PR #392).
        globIgnores: [
          '**/scooter-reparto.png',
          '**/plans/**',
          '**/onboarding_1.jpg',
          '**/onboarding_2.jpg',
          '**/pedido.png',
          '**/tripadvisor.png',
          '**/hoteles.com.png',
          '**/expedia.png',
          '**/getyourguide.png',
          '**/tiqets.png',
          '**/civitatis.png',
          '**/booking.png',
          '**/airbnb.svg',
          '**/google*.html',
          // Coolvetica no se usa en la app Vite (su @font-face se quitó
          // de index.css): su OTF de 67 KB se descargaba en cada visita.
          // El patrón va sin el nombre completo a propósito: el test de
          // rendimiento_telefono prohíbe esa cadena en vite.config.js.
          '**/Coolvetica*.otf',
          // Iconos viejos sin referencia (optimización 4): el favicon y
          // el icono de Apple ahora apuntan a icon-192.png. Los archivos
          // quedan en public/ para /favicon.png directo y el script de
          // icono iOS (scripts/generar-icono-ios.py).
          '**/favicon.png',
          '**/apple-icon.png',
          '**/apple-touch-icon.png',
        ],
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }
            }
          },
          {
            // H6 (velocidad, 5 dic 2026): el JS de Google Maps (431 KB) se
            // re-descargaba en CADA visita caliente — el 87 % de todo el
            // tráfico de una segunda visita (494 KB totales, 432 KB Maps).
            // Google lo sirve con max-age=1800 (30 min), así que cualquier
            // visita con más de media hora desde la anterior lo paga
            // entero, y el navegador no lo retiene entre sesiones en la
            // práctica (medido 3 visitas seguidas: cache=false las 3).
            // CacheFirst 24 h: el canal weekly cambia como mucho una vez
            // por semana, así que el build cacheado tiene como mucho un
            // día de antigüedad. Solo el endpoint /maps/api/js (el script
            // en sí); los pings gen_204 y los módulos que carga después
            // siguen por red. statuses [0, 200] porque el script llega
            // como respuesta opaca (sin CORS).
            urlPattern: /^https:\/\/maps\.googleapis\.com\/maps\/api\/js/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-maps-js-cache',
              expiration: { maxEntries: 5, maxAgeSeconds: 60 * 60 * 24 },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            // H9 (velocidad, 5 dic 2026): la regla de arriba cachea el CSS
            // de Google Fonts, pero los woff2 viven en fonts.gstatic.com y
            // se re-descargaban en cada visita caliente (56 KB: DM Sans
            // 37 KB + Montserrat 19 KB, medido 3 visitas seguidas con
            // cache=false). CacheFirst 1 año, igual que el max-age que
            // sirve el propio Google para estos archivos.
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-woff2-cache',
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            // App congelada al reanudar (dic 2026): los chunks JS de la
            // app llevan hash de contenido en el nombre
            // (assets/App-<hash>.js), así que un archivo cacheado nunca
            // queda obsoleto: el despliegue nuevo usa nombres nuevos y
            // el viejo se evapora por maxEntries/maxAge. CacheFirst: al
            // reanudar tras horas en segundo plano, si la red del
            // WebView está muerta, el SW sirve el chunk desde la caché
            // en vez de esperar a la red para siempre (el NetworkFirst
            // genérico de abajo no tiene timeout de red y se cuelga
            // igual que el import()). Va ANTES de esa regla genérica:
            // workbox usa la primera que casa. Solo /assets/*.js.
            urlPattern: /\/assets\/[^/]+\.js$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'app-js-cache',
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            // JS/CSS assets: NetworkFirst so users always get the latest
            urlPattern: /\.(?:js|css)$/,
            handler: 'NetworkFirst',
            options: {
              // Sin tope, una red muerta al reanudar colgaba la petición
              // para siempre y la vista caía en la tarjeta de error
              // (12 dic 2026): a los 5 s sirve la copia guardada.
              networkTimeoutSeconds: 5,
              cacheName: 'assets-cache',
              expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 }
            }
          },
          {
            // Supabase REST, SOLO tablas públicas (auditoría 15 dic
            // 2026, P1-3): antes se cacheaba TODA la REST 7 días con
            // clave = URL e ignorando Authorization, así que pedidos
            // del panel/perfil podían persistir y servirse tras
            // cerrar sesión o cambiar de cuenta en el mismo teléfono.
            // Allowlist de contenido público (negocios, eventos,
            // ciudades, menú, reseñas, ratings Google en caché,
            // tarjetas de lealtad): menu_orders, reservations,
            // profiles, notifications, loyalty_members, favoritos,
            // mensajes, analítica y demás tablas privadas NUNCA
            // entran a la caché del SW. Solo GET y solo 200 legible
            // (sin opacas). El nombre v2 abandona la caché vieja
            // 'supabase-api-cache', que ya no se sirve.
            urlPattern: /^https:\/\/dpkjxhjkzdlkvyotoeai\.supabase\.co\/rest\/v1\/(?:businesses|events|cities|categories|city_categories|experiences|store_categories|reviews|google_ratings_cache|loyalty_cards|banners|promos|public_profiles|mercadolibre_products)(?:\?|$)/i,
            handler: 'NetworkFirst',
            method: 'GET',
            options: {
              // Igual que arriba: datos guardados a los 8 s en vez de
              // esperar a una red que no responde.
              networkTimeoutSeconds: 8,
              cacheName: 'supabase-public-cache-v2',
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 7 }, // Cache for 7 days
              cacheableResponse: {
                statuses: [200]
              }
            }
          },
          {
            // CDN Images & photos: CacheFirst (logos, business cards, itineraries, event posters)
            // H3 (velocidad, 5 dic 2026): el patrón también casa con
            // storage/v1/render/image/public/media/ — la app sirve TODAS
            // sus imágenes por esa ruta (utils.js getThumbUrl reescribe
            // /object/public/ → /render/image/public/), así que la regla
            // anterior no casaba con ninguna imagen y cada visita
            // re-descargaba ~1,5 MB. Se mantiene object/public por si
            // alguna URL vieja lo usa, y Cloudinary.
            // 7 dic 2026 (bug hoja Compartir): statuses [200] SOLO, sin
            // el 0 — las respuestas opacas (status 0) NO se guardan. El
            // detalle del evento pide la foto en <img> plano (sin CORS)
            // y el SW la guardaba como opaca; la hoja Compartir pide LA
            // MISMA URL con CORS y el navegador rechaza la copia opaca
            // («La foto no se pudo cargar»). Con [200] solo se guardan
            // respuestas CORS legibles, y el nombre v2 abandona las
            // entradas ya envenenadas en images-cdn-cache.
            // 13 dic 2026 (opción A): los <img> CDN piden
            // crossOrigin="anonymous" (utils.js photoCrossOrigin) y
            // las respuestas 200 por fin entran aquí en vez de
            // re-descargarse cada visita; tope 150 → 400 entradas
            // (150 se llenaba en una sesión). Solo media público y
            // Cloudinary: nada privado entra.
            urlPattern: /^https:\/\/(?:dpkjxhjkzdlkvyotoeai\.supabase\.co\/storage\/v1\/(?:render\/image|object)\/public\/media\/|res\.cloudinary\.com\/).*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'images-cdn-cache-v2',
              expiration: {
                maxEntries: 400,
                maxAgeSeconds: 60 * 60 * 24 * 30 // Cache for 30 days
              },
              cacheableResponse: {
                statuses: [200]
              }
            }
          }
        ]
      },
      manifest: {
        name: 'CityMap México',
        short_name: 'CityMap',
        description: 'Descubre los mejores negocios cerca de ti',
        theme_color: '#000000',
        background_color: '#ffffff',
        display: 'standalone',
        icons: [
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      }
    })
  ],
  build: {
    target: 'esnext',
    cssCodeSplit: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Solo react y react-dom exactos. 'node_modules/react' a secas
          // también casa con react-virtuoso, react-easy-crop o
          // react-qr-code y los metía en el chunk 'react', que se precarga
          // en el inicio aunque solo se usen en el Uploader o la Wallet.
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'react'
          }
        }
      }
    }
  }
})
