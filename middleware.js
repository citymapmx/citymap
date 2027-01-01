import sitemap from './api/sitemap.xml.js';
import robots from './api/robots.txt.js';
import { seoSite, seoSegments, CATEGORY_SLUGS, SYSTEM_FIRST_SEGMENTS, SEO_COUNTRIES, normalizeCitySlug, isWorldCitySlug, worldCityCountry } from './src/lib/seoRoutes.js';

// Bots sociales que necesitan OG tags pre-renderizados
const SOCIAL_BOTS = [
  "facebookexternalhit","whatsapp","twitterbot","linkedinbot",
  "telegrambot","applebot","discordbot","slackbot","pinterest",
  "vkshare","viber","skype","w3c_validator",
  "googlebot","bingbot","yandexbot","duckduckbot","slurp",
  "curl","python-requests","bot","spider","crawler"
];

function isSocialBot(ua) {
  const l = (ua || "").toLowerCase();
  return SOCIAL_BOTS.some(b => l.includes(b));
}

export default async function middleware(request) {
  const url = new URL(request.url);
  const { pathname, searchParams } = url;
  const ua = request.headers.get("user-agent") || "";
  const { isWorld, origin } = seoSite(url.hostname);
  // Excepción: /.well-known/assetlinks.json, /.well-known/apple-app-site-association
  // y /sw.js NO se redirigen.
  // Android verifica los App Links pidiendo el archivo en cada host exacto
  // y no sigue redirecciones: si citymap.world o www.citymap.mx devolvieran
  // 308 aquí, la verificación fallaría para ese host y sus enlaces no
  // abrirían la app (verificado en vivo 14 nov 2026: los dos daban 308).
  // Lo mismo vale para /sw.js: la actualización del Service Worker debe
  // pedirse en el mismo origen; un 308 a otro host rompería el chequeo y
  // el SW viejo nunca se enteraría del script autodestructivo. Sin
  // redirigir, el middleware pasa de largo y Vercel sirve el archivo
  // estático con 200.
  // Y para iOS: Apple pide apple-app-site-association en cada host exacto
  // y tampoco sigue redirecciones (Universal Links). Sin esta excepción,
  // www.citymap.mx y citymap.world devolverían 308 y los enlaces no
  // abrirían la app en iPhone.
  if (
    (url.hostname === 'www.citymap.mx' || url.hostname === 'citymap.world') &&
    pathname !== '/.well-known/assetlinks.json' &&
    pathname !== '/.well-known/apple-app-site-association' &&
    pathname !== '/sw.js'
  ) {
    return Response.redirect(new URL(url.pathname + url.search, origin), 308);
  }
  // Run before static-file handling so build artifacts cannot shadow SEO endpoints.
  if (pathname === '/sitemap.xml') return sitemap(request);
  if (pathname === '/robots.txt') return robots(request);

  // ── SPLIT POR DOMINIO (citymap.mx = México; citymap.world = internacional)
  // Cada página tiene un solo hogar: las URLs cruzadas redirigen 308 al
  // dominio que les toca, con la forma de ruta de ese dominio, y la ciudad
  // sale ya normalizada (un solo salto: /mx/San-Pedro-Garza-García en
  // .world va directo a /san-pedro-garza-garcia en .mx, sin pasar por la
  // normalización de la Fase 3). En .world las páginas de
  // ciudad/negocio/categoría llevan prefijo de país (p. ej. /fr/paris,
  // /fr/paris/restaurantes); las de eventos, revista, /eventos/:ciudad y
  // /mapa/:ciudad son planas en los dos dominios
  // (/evento/:ciudad/:slug, /revista/:ciudad/:slug, /eventos/:ciudad).
  // /tours y /negocios son de México: en .world redirigen a .mx.
  // /login y las páginas de cuenta se quedan en los dos dominios.
  // Solo rutas de página: nunca API, assets ni archivos.
  if (!pathname.startsWith('/api/') && !pathname.startsWith('/assets/') &&
      !pathname.startsWith('/_next/') && !pathname.startsWith('/web-next/') &&
      !pathname.includes('.')) {
    const decodePart = part => { try { return decodeURIComponent(part); } catch { return part; } };
    // Segmentos decodificados para comparar (la í de García llega como %C3%AD).
    const rawParts = pathname.split('/').filter(Boolean);
    const parts = rawParts.map(decodePart);
    const seg1 = parts[0] || '';
    const seg2 = parts[1] || '';
    const lower1 = seg1.toLowerCase();
    const lower2 = seg2.toLowerCase();
    const normCity = seg => normalizeCitySlug(decodePart(seg));
    // Reconstruye la ruta con la ciudad normalizada en la posición dada
    // (el resto de segmentos se deja tal cual).
    const withCity = (cityIndex, city) => '/' + rawParts.map((p, i) => (i === cityIndex ? city : p)).join('/');
    const to = (hostOrigin, path) => Response.redirect(new URL(path + url.search, hostOrigin), 308);
    // Ciudad en el segundo segmento de una ruta plana
    // (/evento/:ciudad/:slug, /revista/:ciudad/:slug,
    // /experiencias/:ciudad/:slug, /eventos/:ciudad, /mapa/:ciudad).
    // El /evento/:slug viejo (2 segmentos) no trae ciudad: no se toca.
    const flatCitySeg = (['evento', 'revista', 'experiencias'].includes(lower1) && parts.length >= 3)
      || (['eventos', 'mapa'].includes(lower1) && parts.length >= 2)
      ? lower2 : null;
    const flatCityIsCountry = flatCitySeg ? SEO_COUNTRIES.has(flatCitySeg) : false;
    if (isWorld) {
      if (lower1 === 'tours' || lower1 === 'negocios') return to('https://citymap.mx', pathname);
      if (SEO_COUNTRIES.has(lower1)) {
        // /mx/<ciudad>[/...] es una ciudad mexicana: a .mx sin el prefijo.
        // /fr/<ciudad>[/...] ya está en su dominio con su forma canónica.
        if (lower1 === 'mx' && seg2) return to('https://citymap.mx', '/' + [normCity(seg2), ...rawParts.slice(2)].join('/'));
      } else if (flatCitySeg && !flatCityIsCountry && !isWorldCitySlug(flatCitySeg)) {
        // Ruta plana de una ciudad mexicana: misma ruta en .mx.
        return to('https://citymap.mx', withCity(1, normCity(seg2)));
      } else if (seg1 && !SYSTEM_FIRST_SEGMENTS.has(lower1)) {
        // /<ciudad>[/...]: ciudad internacional sin prefijo → su forma
        // canónica en este dominio; ciudad mexicana (o desconocida) → .mx.
        if (isWorldCitySlug(seg1)) return to('https://www.citymap.world', `/${worldCityCountry(normCity(seg1))}${withCity(0, normCity(seg1))}`);
        return to('https://citymap.mx', withCity(0, normCity(seg1)));
      }
    } else if (flatCitySeg && !flatCityIsCountry && isWorldCitySlug(flatCitySeg)) {
      // Ruta plana de una ciudad internacional: misma ruta en .world.
      return to('https://www.citymap.world', withCity(1, normCity(seg2)));
    } else if (SEO_COUNTRIES.has(lower1) && seg2 && !SEO_COUNTRIES.has(lower2)) {
      // /<cc>/<ciudad>[/...] en .mx (20 nov 2026, ciudades fantasma «us»/«es»):
      // el prefijo de país no pertenece a este dominio y la SPA lo tomaba
      // como ciudad (/us/los-angeles → ciudad «us», vacía). Ciudad
      // internacional → su canónica en .world con su prefijo; mexicana →
      // misma ruta sin prefijo en .mx.
      const rest = [normCity(seg2), ...rawParts.slice(2)].join('/');
      if (isWorldCitySlug(normCity(seg2))) return to('https://www.citymap.world', `/${lower1}/${rest}`);
      return to('https://citymap.mx', `/${rest}`);
    } else if (seg1 && !SYSTEM_FIRST_SEGMENTS.has(lower1) && isWorldCitySlug(seg1)) {
      // /<ciudad>[/...] internacional: a .world con su prefijo de país.
      return to('https://www.citymap.world', `/${worldCityCountry(normCity(seg1))}${withCity(0, normCity(seg1))}`);
    }
  }

  const routeParts = seoSegments(pathname, isWorld);
  // The legacy "Planes" section was removed: /planes and /planes/* answer a real 404 (no redirect).
  if (routeParts[0] === 'planes') {
    return new Response(
      '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>404 — Página no encontrada | CityMap</title></head><body style="font-family:system-ui,sans-serif;text-align:center;padding:20vh 24px"><h1>404</h1><p>Página no encontrada</p><p><a href="/">Ir al inicio</a></p></body></html>',
      { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex' } }
    );
  }
  // /:ciudad/c/:categoria (p. ej. /guadalajara/c/restaurantes) es la forma
  // legada de la categoría: se normaliza a /:ciudad/:categoria (308).
  // Pero /:ciudad/c/:subcategoria (p. ej. /guadalajara/c/unidad-deportiva)
  // es una vista real de la app y NO se redirige: la SPA la resuelve como
  // categoría y los bots la reciben por la rama de subcategoría de abajo.
  if (routeParts.length === 3 && routeParts[1] === 'c' && CATEGORY_SLUGS.includes(routeParts[2].toLowerCase())) {
    const destination = new URL(request.url);
    destination.pathname = pathname.replace('/c/', '/');
    return Response.redirect(destination, 308);
  }

  // Slugs de ciudad viejos (mayúsculas/tildes, p. ej.
  // /San-Pedro-Garza-García) → canónicos en minúsculas sin tildes (308).
  // Cubre la ciudad en cualquier posición: /:ciudad, /:ciudad/...,
  // /eventos/:ciudad, /revista/:ciudad/..., /evento/:ciudad/:slug,
  // /mapa/:ciudad y /explorar/:ciudad. En citymap.world el prefijo de
  // país no se toca. Es para todos los visitantes (no solo bots): sin
  // él, la URL vieja dejaría de resolver en cuanto el SQL de la Fase 3
  // corrija cities.slug. El pathname llega codificado (la í de García
  // es %C3%AD), así que se decodifica antes de comparar.
  const decodePart = part => { try { return decodeURIComponent(part); } catch { return part; } };
  const decodedParts = routeParts.map(decodePart);
  const citySegIndex = (() => {
    if (!decodedParts.length) return -1;
    const first = decodedParts[0].toLowerCase();
    if (!SYSTEM_FIRST_SEGMENTS.has(first)) return 0;
    if (['eventos', 'explorar', 'mapa', 'revista', 'experiencias', 'mis-planes'].includes(first)) {
      return decodedParts.length >= 2 ? 1 : -1;
    }
    if (first === 'evento') return decodedParts.length === 3 ? 1 : -1;
    return -1;
  })();
  if (citySegIndex >= 0) {
    const rawCity = decodedParts[citySegIndex];
    const normalizedCity = normalizeCitySlug(rawCity);
    if (normalizedCity !== rawCity) {
      const rawParts = decodePart(pathname).split('/').filter(Boolean);
      const offset = rawParts.length - decodedParts.length;
      rawParts[citySegIndex + offset] = normalizedCity;
      const destination = new URL(request.url);
      destination.pathname = '/' + rawParts.join('/') + (pathname.endsWith('/') ? '/' : '');
      return Response.redirect(destination, 308);
    }
  }

  // ── 0. /sw.js: servir el Service Worker real (revivido nov 2026) ──
  // Antes (hallazgo #5, nov 2026) /sw.js servía el script autodestructivo
  // de VitePWA (selfDestroying) para desinstalar el SW viejo. Con el SW
  // revivido se pasa de largo igual que antes (sección 1) y Vercel sirve
  // el dist/sw.js real: los navegadores con el SW autodestructivo lo
  // actualizan solos con su chequeo automático de /sw.js y el SW nuevo
  // toma el control (skipWaiting + clientsClaim); el resto lo instala
  // en la primera visita con internet. El cliente sí vuelve a registrar
  // /sw.js (main.jsx): sin selfDestroying ya no hay bucle de recarga.

  // ── 1. Archivos estáticos y API: pasar de largo siempre ──────────────────
  if (pathname.startsWith('/api/') || pathname.startsWith('/assets/') ||
      pathname.startsWith('/_next/') || pathname.startsWith('/web-next/') ||
      pathname.includes('.')) {
    return;
  }

  // ── 2. Legado: redirecciones de query params (old deep links) ─────────────
  const bParam = searchParams.get('b');
  const evParam = searchParams.get('ev');
  const lugarParam = searchParams.get('lugar');
  const eventoParam = searchParams.get('evento');
  const vistaParam = searchParams.get('vista');

  if (vistaParam) return Response.redirect(new URL('/api/og?vista=' + vistaParam, request.url), 302);
  if (bParam || lugarParam) {
    const finalId = bParam || lugarParam.split('_').pop();
    return Response.redirect(new URL('/api/og?b=' + finalId, request.url), 302);
  }
  if (evParam || eventoParam) {
    const finalId = evParam || eventoParam.split('_').pop();
    return Response.redirect(new URL('/api/og?ev=' + finalId, request.url), 302);
  }

  // ── 3. Solo actuar si es bot social ──────────────────────────────────────
  if (!isSocialBot(ua)) return;

  // ── 4. Parsear ruta ───────────────────────────────────────────────────────
  const parts = routeParts;
  const seg1 = parts[0] || '';
  const seg2 = parts[1] || '';
  const seg3 = parts[2] || '';

  let ogUrl = null;

  // Rutas reservadas del sistema que no deben interpretarse como /:city/:slug.
  // /tours y /negocios son secciones de nivel superior (están en el
  // sitemap): sin ellas aquí el middleware las trataba como ciudades y
  // devolvía 404 a los bots. /login es página de acceso (noindex).
  const RESERVED_FIRST_SEGS = new Set([
    'experiencias', 'evento', 'mapa', 'planes', 'explorar', 'eventos',
    'mis-planes', 'revista', 'favoritos', 'explorer', 'cuenta', 'itinerarios',
    'itinerario', 'plan', 'about', 'privacy', 'terms', 'admin_notifs',
    'user_notifs', 'manage', 'stats', 'precios', 'lealtad', 'wallet', 'scan', 'admin',
    'tours', 'negocios', 'login', 'reservar', 'herramientas', 'mipanel'
  ]);

  // /explorar o /explorar/:city → og?vista=eventos&city=:city
  if (seg1 === 'explorar') {
    ogUrl = new URL('/api/og', request.url);
    ogUrl.searchParams.set('vista', 'eventos');
    if (seg2) ogUrl.searchParams.set('city', seg2);
  }
  // /eventos o /eventos/:city → og?vista=eventos&city=:city
  else if (seg1 === 'eventos') {
    ogUrl = new URL('/api/og', request.url);
    ogUrl.searchParams.set('vista', 'eventos');
    if (seg2) ogUrl.searchParams.set('city', seg2);
  }
  // /mapa o /mapa/:city → og?vista=mapa&city=:city
  else if (seg1 === 'mapa') {
    ogUrl = new URL('/api/og', request.url);
    ogUrl.searchParams.set('vista', 'mapa');
    if (seg2) ogUrl.searchParams.set('city', seg2);
  }
  // /mis-planes → og?vista=mis-planes&city=:city
  else if (seg1 === 'mis-planes') {
    ogUrl = new URL('/api/og', request.url);
    ogUrl.searchParams.set('vista', 'mis-planes');
    if (seg2) ogUrl.searchParams.set('city', seg2);
  }
  // /evento/:slug (viejo) → og?ev=slug
  // /evento/:ciudad/:slug (nuevo) → og?ev=slug&city=ciudad
  else if (seg1 === 'evento' && seg2) {
    ogUrl = new URL('/api/og', request.url);
    if (seg3) {
      ogUrl.searchParams.set('ev', seg3);
      ogUrl.searchParams.set('city', seg2);
    } else {
      ogUrl.searchParams.set('ev', seg2);
    }
  }
  // /revista/:city/:slug o /experiencias/:city/:slug → og?exp=slug&city=city
  else if ((seg1 === 'revista' || seg1 === 'experiencias') && seg2 && seg3) {
    ogUrl = new URL('/api/og', request.url);
    ogUrl.searchParams.set('exp', seg3);
    ogUrl.searchParams.set('city', seg2);
  }
  // /revista o /revista/:city o /experiencias o /experiencias/:city
  else if (seg1 === 'revista' || seg1 === 'experiencias') {
    ogUrl = new URL('/api/og', request.url);
    ogUrl.searchParams.set('vista', 'revista');
    if (seg2) ogUrl.searchParams.set('city', seg2);
  }
  // /:ciudad/:slug/menu → og?b=slug&city=ciudad&menu=true
  else if (parts.length === 3 && seg3 === 'menu' && !RESERVED_FIRST_SEGS.has(seg1)) {
    ogUrl = new URL('/api/og', request.url);
    ogUrl.searchParams.set('b', seg2);
    ogUrl.searchParams.set('city', seg1);
    ogUrl.searchParams.set('menu', 'true');
  }
  // /:ciudad/:slug/reservar → og?b=slug&city=ciudad (misma vista previa
  // que la ficha; la canónica sigue siendo el detalle, sin /reservar).
  else if (parts.length === 3 && seg3 === 'reservar' && !RESERVED_FIRST_SEGS.has(seg1)) {
    ogUrl = new URL('/api/og', request.url);
    ogUrl.searchParams.set('b', seg2);
    ogUrl.searchParams.set('city', seg1);
  }
  // /:ciudad/c/:subcategoria → og?b=subcat&city=ciudad&subcat=1
  // (la subcategoría es un valor de businesses.category; og la valida)
  else if (parts.length === 3 && seg2 === 'c' && !RESERVED_FIRST_SEGS.has(seg1)) {
    ogUrl = new URL('/api/og', request.url);
    ogUrl.searchParams.set('b', seg3);
    ogUrl.searchParams.set('city', seg1);
    ogUrl.searchParams.set('subcat', '1');
  }
  // Ruta vieja /<slug>/panel (redirige a /mipanel en la SPA): para
  // bots es la vista privada del panel, no ciudad+ficha.
  else if (parts.length === 2 && seg2 === 'panel' && !RESERVED_FIRST_SEGS.has(seg1)) {
    ogUrl = new URL('/api/og', request.url);
    ogUrl.searchParams.set('vista', 'mipanel');
  }
  // /:city/:slug → og?b=slug&city=city
  else if (parts.length === 2 && !RESERVED_FIRST_SEGS.has(seg1)) {
    ogUrl = new URL('/api/og', request.url);
    ogUrl.searchParams.set('b', seg2);
    ogUrl.searchParams.set('city', seg1);
  }
  // /:city → og?city=city
  else if (parts.length === 1 && seg1 && !RESERVED_FIRST_SEGS.has(seg1)) {
    ogUrl = new URL('/api/og', request.url);
    ogUrl.searchParams.set('city', seg1);
  }
  // Otras secciones del sistema con 1 segmento (cuenta, favoritos, etc.)
  else if (parts.length === 1 && RESERVED_FIRST_SEGS.has(seg1)) {
    ogUrl = new URL('/api/og', request.url);
    ogUrl.searchParams.set('vista', seg1);
  }
  // / → la rama de home de og.js: canónica y contenido según el host
  // (en .world la canónica es citymap.world, no citymap.mx).
  else if (parts.length === 0) {
    ogUrl = new URL('/api/og', request.url);
  }

  if (ogUrl) {
    // Add _bot=1 escape hatch to force og.js to return HTML instead of a 302 redirect
    ogUrl.searchParams.set('_bot', '1');
    // Llamar internamente a /api/og y devolver su HTML directo al bot
    // (sin redirect para evitar loops con la detección de bots en og.js)
    const ogRes = await fetch(ogUrl.toString(), {
      headers: {
        'user-agent': ua, // Pasar el UA del bot para que og.js sirva HTML
        'accept': 'text/html'
      }
    });
    if (ogRes.ok || ogRes.status === 404) {
      const html = await ogRes.text();
      // /login es página de acceso: se sirve con 200 pero no se indexa.
      const robotsTag = ogRes.status === 404 || ['cuenta','favoritos','admin','admin_notifs','user_notifs','lealtad','wallet','scan','manage','stats','mipanel','login'].includes(ogUrl.searchParams.get('vista'))
        ? 'noindex'
        : 'index, follow, max-image-preview:large';
      return new Response(html, {
        status: ogRes.status,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'public, s-maxage=3600, stale-while-revalidate=86400',
          'x-og-served': '1',
          'x-robots-tag': robotsTag
        }
      });
    }
  }

  return;
}

export const config = {
  // El middleware solo corre donde hace falta: rutas de página (sin
  // extensión) más /sitemap.xml y /robots.txt, que sirve él mismo.
  // Antes corría en CADA request (244.693 invocaciones en 30 días, el
  // 93,4% del total; 2 h 52 min de CPU, el 77,9%): también en /assets/*,
  // /api/*, /sw.js, iconos y demás archivos, donde solo pasaba de largo.
  // Con este matcher Vercel ni lo invoca para esos paths, así que el
  // gasto de CPU cae en proporción. Las redirecciones de dominio, los
  // slugs canónicos y el OG de bots solo existen en rutas de página,
  // así que nada de eso se pierde; /sitemap.xml y /robots.txt van
  // explícitos porque sí tienen extensión y el middleware los sirve.
  matcher: [
    '/sitemap.xml',
    '/robots.txt',
    '/((?!api|assets|_next|web-next|.*\\..*).*)',
  ],
};
