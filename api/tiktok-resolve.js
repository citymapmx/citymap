// Opción C del reproductor «Música del artista» (PR #361, nov 2026):
// el cliente pedía las canciones directo a iTunes y esa búsqueda falla
// a veces dentro del WebView de la app iOS, con lo que la tarjeta se
// escondía en silencio. Esta rama busca en iTunes DESDE EL SERVIDOR y
// cachea el resultado, así la app ya no depende de iTunes directo.
//
// CONSOLIDACIÓN — límite de funciones de Vercel (12/12): NO es un archivo
// nuevo. Vive dentro de tiktok-resolve.js (un proxy de búsqueda del
// servidor, GET sin auth, CORS abierto, 36 líneas) como rama por query
// param `?action=apple-music`, y se conserva el nombre del archivo y el
// comportamiento `?url=` de TikTok: los paquetes viejos de la app en
// caché siguen llamando a /api/tiktok-resolve y no deben romperse.
const APPLE_MUSIC_TTL_MS = 24 * 60 * 60 * 1000; // 24 h para artistas con pistas
const APPLE_MUSIC_EMPTY_TTL_MS = 60 * 60 * 1000; // 1 h para artistas sin pistas
const APPLE_MUSIC_CACHE = new Map();

export function clearAppleMusicCache() {
  APPLE_MUSIC_CACHE.clear();
}

function appleMusicCacheKey(term, limit) {
  return `${String(term).trim().toLowerCase()}|${limit}`;
}

function normalizeAppleMusicTracks(results) {
  return (results || []).filter((t) => t.previewUrl).map((t) => ({
    id: t.trackId,
    name: t.trackName,
    artist: t.artistName,
    artwork: t.artworkUrl100,
    preview: t.previewUrl,
    url: t.trackViewUrl,
  }));
}

async function fetchItunesFromServer(term, limit) {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=${limit}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`iTunes respondió ${response.status}`);
    const data = await response.json();
    return normalizeAppleMusicTracks(data.results);
  } finally {
    clearTimeout(timer);
  }
}

async function handleAppleMusic(req, res) {
  const term = String(req.query?.term || '').trim();
  if (!term) return res.status(400).json({ error: 'Missing term parameter' });
  if (term.length > 120) return res.status(400).json({ error: 'Term too long' });
  const limit = Math.min(10, Math.max(1, parseInt(req.query?.limit, 10) || 5));
  const appleMusicUrl = `https://music.apple.com/mx/search?term=${encodeURIComponent(term)}`;

  const key = appleMusicCacheKey(term, limit);
  const cached = APPLE_MUSIC_CACHE.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    res.setHeader('Cache-Control', `public, s-maxage=${cached.tracks.length > 0 ? 86400 : 3600}, stale-while-revalidate=86400`);
    return res.status(200).json({ tracks: cached.tracks, appleMusicUrl, cached: true });
  }

  try {
    const tracks = await fetchItunesFromServer(term, limit);
    APPLE_MUSIC_CACHE.set(key, {
      tracks,
      expiresAt: Date.now() + (tracks.length > 0 ? APPLE_MUSIC_TTL_MS : APPLE_MUSIC_EMPTY_TTL_MS),
    });
    res.setHeader('Cache-Control', `public, s-maxage=${tracks.length > 0 ? 86400 : 3600}, stale-while-revalidate=86400`);
    return res.status(200).json({ tracks, appleMusicUrl, cached: false });
  } catch (error) {
    console.error('Apple Music endpoint error:', error);
    return res.status(502).json({ error: 'itunes_unavailable' });
  }
}

// Seguridad (auditoría 15 dic 2026, P1-2, SSRF): antes se hacía
// fetch(url) con la URL del cliente sin allowlist ni timeout: el
// servidor pedía cualquier URL interna/externa que le mandaran.
// Ahora solo https de *.tiktok.com (vm/vt/www/m/tiktok.com), cada
// redirección se valida igual (manual, máximo 5) y todo con timeout.
export function isAllowedTikTokUrl(value) {
  let parsed;
  try { parsed = new URL(value); } catch { return false; }
  const host = parsed.hostname.toLowerCase();
  return parsed.protocol === 'https:'
    && (host === 'tiktok.com' || host.endsWith('.tiktok.com'));
}

const TIKTOK_TIMEOUT_MS = 8000;
const TIKTOK_MAX_REDIRECTS = 5;

async function resolveTikTokUrl(initialUrl) {
  let current = initialUrl;
  for (let hop = 0; hop <= TIKTOK_MAX_REDIRECTS; hop += 1) {
    if (!isAllowedTikTokUrl(current)) return null;
    const response = await fetch(current, {
      redirect: 'manual',
      signal: AbortSignal.timeout(TIKTOK_TIMEOUT_MS),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    });
    const status = response.status || 200;
    if (status >= 300 && status < 400) {
      const location = response.headers?.get?.('location');
      if (!location) return null;
      // Location puede ser relativa: se resuelve contra la actual y
      // el siguiente salto vuelve a pasar la allowlist.
      current = new URL(location, current).href;
      continue;
    }
    // URL final: la que reporta fetch si siguió algo por su cuenta,
    // o la actual. También debe ser de TikTok para extraer el id.
    const finalUrl = response.url || current;
    return isAllowedTikTokUrl(finalUrl) ? finalUrl : null;
  }
  return null;
}

// Portada real del reel de Instagram (18 dic 2026, elección de
// Jonathan): al guardar el reel en Admin se pide aquí la imagen de
// portada para subirla a Storage y guardarla en
// social_links.instagram_reel_thumbnail_url, en vez de repetir la
// primera foto como miniatura. La URL firmada de Instagram caduca,
// por eso NO se guarda tal cual: Admin descarga la imagen y la sube
// a Storage. Aquí solo se lee el og:image de la página embed
// pública; el código del reel se valida con regex y el host es
// fijo (sin SSRF: nunca se pide una URL del cliente). Si Instagram
// bloquea la lectura, responde 502 y Admin guarda sin portada,
// cayendo a la primera foto como antes.
export function parseInstagramThumb(html) {
  if (!html || typeof html !== 'string') return null;
  const match = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]+content=["']([^"']+)["']/i)
    || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|twitter:image)["']/i);
  if (!match) return null;
  const url = match[1].replace(/&amp;/g, '&');
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== 'https:') return null;
    if (!(host.endsWith('.cdninstagram.com') || host.endsWith('.fbcdn.net'))) return null;
    return url;
  } catch {
    return null;
  }
}

async function handleInstagramThumb(req, res) {
  const code = String(req.query?.code || '').trim();
  if (!/^[A-Za-z0-9_-]{5,30}$/.test(code)) {
    return res.status(400).json({ error: 'Invalid code parameter' });
  }
  try {
    const response = await fetch(`https://www.instagram.com/p/${code}/embed/`, {
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'es-MX,es;q=0.9',
      },
    });
    if (!response.ok) return res.status(502).json({ error: 'instagram_unavailable' });
    const thumbnailUrl = parseInstagramThumb(await response.text());
    if (!thumbnailUrl) return res.status(502).json({ error: 'thumbnail_not_found' });
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json({ thumbnailUrl });
  } catch (error) {
    console.error('Instagram thumb error:', error);
    return res.status(502).json({ error: 'instagram_unavailable' });
  }
}

export default async function handler(req, res) {
  // Configurar CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  // Opción C del reproductor: búsqueda de canciones con caché en servidor.
  if (req.query?.action === 'apple-music') {
    return handleAppleMusic(req, res);
  }

  if (req.query?.action === 'instagram-thumb') {
    return handleInstagramThumb(req, res);
  }

  const { url } = req.query;
  if (!url) return res.status(400).json({ error: 'Missing url parameter' });
  if (!isAllowedTikTokUrl(url)) {
    return res.status(400).json({ error: 'Invalid url parameter' });
  }

  try {
    // Seguimos las redirecciones de vm.tiktok.com o similares,
    // validando cada salto contra la allowlist.
    const finalUrl = await resolveTikTokUrl(url);
    if (!finalUrl) {
      return res.status(400).json({ error: 'Could not extract ID from the redirected URL' });
    }

    // Extraer el ID del video
    const match = finalUrl.match(/video\/(\d+)/);
    if (match && match[1]) {
      return res.status(200).json({ videoId: match[1], finalUrl });
    }

    return res.status(400).json({ error: 'Could not extract ID from the redirected URL' });
  } catch (error) {
    console.error("TikTok resolve error:", error);
    return res.status(500).json({ error: 'Fetch failed' });
  }
}
