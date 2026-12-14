import { Capacitor } from '@capacitor/core';
import { normalizeStoreOptionsInData } from './modifierRules.js';
import { fetchWithTimeout } from './fetchWithTimeout.js';

// ─── CONFIG ───────────────────────────────────────────────────────────────────
// Credenciales leídas desde variables de entorno (.env.local / Vercel)
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://dpkjxhjkzdlkvyotoeai.supabase.co";
const SUPABASE_ANON = import.meta.env.VITE_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRwa2p4aGpremRsa3Z5b3RvZWFpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA0MzYzNTAsImV4cCI6MjA5NjAxMjM1MH0.R6ZoNQHKP-DDA4F8phgolf82AEOTII-mLUlWc3DWHyE";
const CLOUDINARY_CLOUD = import.meta.env.VITE_CLOUDINARY_CLOUD || "da6g5pt5x";
const CLOUDINARY_PRESET = import.meta.env.VITE_CLOUDINARY_PRESET || "cityguide_unsigned";
const GMAPS_KEY = import.meta.env.VITE_GMAPS_KEY || "AIzaSyD_fPxRqRJe6r9BiBsTZBj2K_KZnrhIf4M";

const _SB_BASE = SUPABASE_URL.replace(/\/rest\/v1\/?$/, "").replace(/\/$/, "");
const _REST = `${_SB_BASE}/rest/v1`;
const _AUTH = `${_SB_BASE}/auth/v1`;
  

// ── Detect key type ──────────────────────────────────────────────────────────
// sb_publishable_ keys are NOT JWTs. PostgREST requires a JWT in Authorization.
// For anon/public reads we omit the Bearer or send the key only as apikey.
// Once a user logs in, their JWT is used as Bearer.
const _KEY_IS_JWT = SUPABASE_ANON.startsWith("eyJ");


// Claims de un JWT sin verificar firma (solo para leer exp/sub en
// cliente, como ya hacía getUser). null si no parsea.
function decodeJwtClaims(tok) {
  try {
    const part = String(tok || '').split('.')[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '=')));
  } catch { return null; }
}

const userFromClaims = (p) => ({
  id: p.sub,
  email: p.email,
  user_metadata: p.user_metadata || {},
  app_metadata: p.app_metadata || {},
});

// Promesa compartida del refresco en curso (un solo vuelo).
let refreshInFlight = null;

const sb = {
  _token: null,   // set after signIn — always a real JWT

  restHeaders() {
    const base = {
      "apikey": SUPABASE_ANON,
      "Content-Type": "application/json",
      "Prefer": "return=representation",
    };
    // Use logged-in JWT when available; fall back to anon key only if it is a JWT
    const bearer = this._token || (_KEY_IS_JWT ? SUPABASE_ANON : null);
    if (bearer) base["Authorization"] = `Bearer ${bearer}`;
    return base;
  },
  authHeaders() {
    return { "apikey": SUPABASE_ANON, "Content-Type": "application/json" };
  },

  // ── Safe response parser ──
  async _json(r) {
    const text = await r.text();
    if (!text) return null;
    try { return normalizeStoreOptionsInData(JSON.parse(text)); } catch { return { message: text }; }
  },

  // `timeoutMs` opcional (14 dic 2026, rendimiento general): lecturas
  // chicas que el usuario está mirando (notificaciones de Admin) no
  // deben colgar 15 s por fuente antes de pintar algo; quien llama
  // puede pedir un tope más corto. Sin argumento, el de siempre.
  async get(table, params = "", timeoutMs = undefined) {
    const r = await fetchWithTimeout(`${_REST}/${table}${params}`, { headers: sb.restHeaders() }, timeoutMs);
    const d = await sb._json(r);
    if (!r.ok) throw new Error(d?.message || d?.hint || d?.error || `HTTP ${r.status}`);
    return d ?? [];
  },
  // Lectura completa paginando de 1.000 en 1.000 (tope de PostgREST):
  // sin esto, al pasar de 1.000 filas la respuesta se recorta en
  // silencio y faltan negocios/ciudades sin ningún error. Quien llama
  // debe traer un `order` estable en params (idealmente con id como
  // desempate) para que las páginas no se solapen ni salten filas.
  async getAll(table, params = "") {
    const sep = params.includes("?") ? "&" : "?";
    const all = [];
    let offset = 0;
    while (true) {
      const chunk = await sb.get(table, `${params}${sep}limit=1000&offset=${offset}`);
      if (!Array.isArray(chunk)) return all;
      all.push(...chunk);
      if (chunk.length < 1000) return all;
      offset += 1000;
    }
  },
  // Encabezados públicos: solo apikey/anon, sin el JWT del usuario.
  // Para operaciones que la base permite a anon pero puede rechazar
  // con sesión (p. ej. insertar un pedido en menu_orders: la política
  // pública verificada en vivo es la de anon; con JWT de cliente o
  // dueño el insert puede dar 42501 y el pedido no llegaba al panel).
  publicHeaders() {
    const headers = {
      "apikey": SUPABASE_ANON,
      "Content-Type": "application/json",
    };
    if (_KEY_IS_JWT) headers["Authorization"] = `Bearer ${SUPABASE_ANON}`;
    return headers;
  },
  // Public get — sends only apikey without user JWT (for reading shared/private plans via link)
  async getPublic(table, params = "") {
    const headers = sb.publicHeaders();
    const r = await fetchWithTimeout(`${_REST}/${table}${params}`, { headers });
    const d = await sb._json(r);
    if (!r.ok) throw new Error(d?.message || d?.hint || d?.error || `HTTP ${r.status}`);
    return d ?? [];
  },
  async count(table, params = "") {
    const headers = sb.restHeaders();
    headers["Prefer"] = "count=exact";
    const r = await fetchWithTimeout(`${_REST}/${table}${params}&limit=1`, { method: "HEAD", headers });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const range = r.headers.get("Content-Range");
    if (!range) return 0;
    return parseInt(range.split("/")[1], 10) || 0;
  },
  // `minimal`: no pedir las filas insertadas de vuelta (analítica en
  // lote: la respuesta no se lee). `keepalive`: el envío sobrevive a
  // que la página se oculte/cierre (equivalente a sendBeacon, pero
  // con los encabezados apikey/Authorization que PostgREST exige y
  // sendBeacon no puede poner). `anon`: sin JWT del usuario (ver
  // publicHeaders). `timeoutMs`: tope propio cuando quien llama no
  // puede esperar los 15 s de siempre (guardar el pedido antes de
  // abrir WhatsApp debe caber en la activación del toque).
  async post(table, body, { minimal = false, keepalive = false, anon = false, timeoutMs = undefined } = {}) {
    const headers = anon ? sb.publicHeaders() : sb.restHeaders();
    if (minimal) headers["Prefer"] = "return=minimal";
    const r = await fetchWithTimeout(`${_REST}/${table}`, {
      method: "POST", headers, body: JSON.stringify(body), keepalive,
    }, timeoutMs);
    const d = await sb._json(r);
    if (!r.ok) throw new Error(d?.message || d?.hint || d?.error || `HTTP ${r.status}`);
    return d ?? [];
  },
  async upsert(table, body, onConflict = 'id') {
    const headers = { ...sb.restHeaders(), 'Prefer': `resolution=merge-duplicates,return=representation` };
    const r = await fetchWithTimeout(`${_REST}/${table}?on_conflict=${onConflict}`, {
      method: 'POST', headers, body: JSON.stringify(body),
    });
    const d = await sb._json(r);
    if (!r.ok) throw new Error(d?.message || d?.hint || d?.error || `HTTP ${r.status}`);
    return d ?? [];
  },
  async rpc(func, body = {}, params = "") {
    const r = await fetchWithTimeout(`${_REST}/rpc/${func}${params}`, {
      method: "POST", headers: sb.restHeaders(), body: JSON.stringify(body),
    });
    const d = await sb._json(r);
    if (!r.ok) throw new Error(d?.message || d?.hint || d?.error || `HTTP ${r.status}`);
    return d ?? [];
  },
  async patch(table, id, body) {
    const r = await fetchWithTimeout(`${_REST}/${table}?id=eq.${id}`, {
      method: "PATCH", headers: sb.restHeaders(), body: JSON.stringify(body),
    });
    const d = await sb._json(r);
    if (!r.ok) throw new Error(d?.message || d?.hint || `HTTP ${r.status}`);
    // RLS puede bloquear en silencio: 200 con [] no guardó nada y
    // anunciar «Guardado» sería mentir. Se lanza para que el
    // llamador avise el error.
    if (Array.isArray(d) && d.length === 0) throw new Error("No se guardó el cambio. Inténtalo de nuevo.");
    return d ?? [];
  },
  async del(table, id) {
    const r = await fetchWithTimeout(`${_REST}/${table}?id=eq.${id}`, {
      method: "DELETE", headers: sb.restHeaders(),
    });
    const d = await sb._json(r);
    if (!r.ok) throw new Error(d?.message || `HTTP ${r.status}`);
    // Igual que patch: 200 con [] = RLS no borró nada.
    if (Array.isArray(d) && d.length === 0) throw new Error("No se borró. Inténtalo de nuevo.");
    return true;
  },
  async delWhere(table, col, val) {
    const r = await fetchWithTimeout(`${_REST}/${table}?${col}=eq.${val}`, {
      method: "DELETE", headers: sb.restHeaders(),
    });
    return r.ok;
  },
  async delWhere2(table, col1, val1, col2, val2) {
    const r = await fetchWithTimeout(`${_REST}/${table}?${col1}=eq.${val1}&${col2}=eq.${val2}`, {
      method: "DELETE", headers: sb.restHeaders(),
    });
    return r.ok;
  },
  async notify(user_id, title, body, type = 'system', deepLink = null, imageUrl = null) {
    if (!user_id) return;
    try {
      // Usa el JWT de sesión del admin como autenticación — no expone secretos en el frontend
      const headers = { 'Content-Type': 'application/json' };
      if (sb._token) headers['Authorization'] = `Bearer ${sb._token}`;
      await fetchWithTimeout('https://citymap.mx/api/send-notification', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title,
          body,
          type,
          user_id,
          deepLink,
          ...(imageUrl ? { imageUrl } : {}),
        })
      });
    } catch (err) {
      console.warn("Error enviando push notification:", err);
    }
  },


  // ── Auth ──
  async signUp(email, password, name) {
    const r = await fetchWithTimeout(`${_AUTH}/signup`, {
      method: "POST", headers: sb.authHeaders(),
      body: JSON.stringify({ email, password, data: { name } }),
    });
    const d = await sb._json(r);
    if (d?.error) throw new Error(d.error?.message || d.error || "Error al registrarse");
    const token = d?.access_token || d?.session?.access_token;
    const rt = d?.refresh_token || d?.session?.refresh_token;
    if (token) {
      sb._token = token;
      localStorage.setItem("cg_t", token);
      if (rt) localStorage.setItem("cg_r", rt);
    } else if (d?.user && !token) {
      throw new Error("Revisa tu email para confirmar la cuenta antes de entrar");
    }
    return d;
  },
  async signIn(email, password) {
    const r = await fetchWithTimeout(`${_AUTH}/token?grant_type=password`, {
      method: "POST", headers: sb.authHeaders(),
      body: JSON.stringify({ email, password }),
    });
    const d = await sb._json(r);
    if (d?.error || d?.error_description) {
      const msg = (d.error_description || d.error || "").toLowerCase();
      if (msg.includes("not confirmed") || msg.includes("email not confirmed")) throw new Error("Confirma tu email antes de iniciar sesión");
      if (msg.includes("invalid login") || msg.includes("invalid credentials")) throw new Error("Email o contraseña incorrectos");
      throw new Error(d.error_description || d.error || "Error al iniciar sesión");
    }
    if (!d?.access_token) throw new Error("No se pudo iniciar sesión, intenta de nuevo");
    sb._token = d.access_token;
    localStorage.setItem("cg_t", d.access_token);
    if (d.refresh_token) localStorage.setItem("cg_r", d.refresh_token);
    return d;
  },
  async signOut() {
    try { await fetchWithTimeout(`${_AUTH}/logout`, { method: "POST", headers: { "apikey": SUPABASE_ANON, "Authorization": `Bearer ${sb._token}` } }); } catch (e) { console.error(e); }
    sb._token = null;
    localStorage.removeItem("cg_t");
    localStorage.removeItem("cg_r");
    // La caché de notificaciones de Admin (14 dic 2026) es de la
    // sesión admin: fuera al cerrar sesión.
    try { localStorage.removeItem("admin_notifs_cache_v1"); } catch { /* sin almacenamiento */ }
  },
  // ── Recuperación de contraseña ──
  // Envía el correo de restablecimiento a `email` con el enlace de vuelta
  // a /login?recovery=1. GoTrue no revela si el email existe: devuelve 200
  // aunque no haya cuenta (por eso el éxito no confirma el registro).
  // NOTA: el enlace de vuelta debe estar permitido en Supabase (Auth →
  // URL Configuration → Redirect URLs): si el correo llega pero el enlace
  // da error, ahí falta agregar https://citymap.mx/login?recovery=1.
  async resetPasswordForEmail(email, redirectTo) {
    const r = await fetchWithTimeout(`${_AUTH}/recover`, {
      method: "POST", headers: sb.authHeaders(),
      body: JSON.stringify({ email, redirect_to: redirectTo }),
    });
    const d = await sb._json(r);
    if (!r.ok || d?.error) throw new Error(d?.error?.message || d?.error_description || d?.message || "No se pudo enviar el correo de recuperación");
    return d;
  },
  async signInWithIdToken({ provider = 'google', token, nonce }) {
    const body = { provider, id_token: token };
    if (nonce) body.nonce = nonce;
    const r = await fetchWithTimeout(`${_AUTH}/token?grant_type=id_token`, {
      method: "POST",
      headers: sb.authHeaders(),
      body: JSON.stringify(body),
    });
    const d = await sb._json(r);
    if (d?.error || d?.error_description) {
      throw new Error(d.error_description || d.error || `Error al iniciar sesión con ${provider === 'apple' ? 'Apple' : 'Google'}`);
    }
    if (!d?.access_token) throw new Error(`No se pudo iniciar sesión con ${provider === 'apple' ? 'Apple' : 'Google'}`);
    sb._token = d.access_token;
    localStorage.setItem("cg_t", d.access_token);
    if (d.refresh_token) localStorage.setItem("cg_r", d.refresh_token);
    return d;
  },
  // URL de la OAuth WEB de Apple (fallback del login nativo, que falla con
  // error 1000 por un fallo de Apple en sus servidores con equipos nuevos).
  // El retorno es /login?from=app con el token en el hash; la app lo recoge
  // por deep link (ver App.jsx). El flujo pasa por appleid.apple.com.
  appleWebOAuthUrl() {
    return `${_AUTH}/authorize?provider=apple&redirect_to=${encodeURIComponent('https://citymap.mx/login?from=app')}`;
  },
  async signInWithOAuth(provider) {
    try {
      if (!navigator.onLine) {
        alert("Necesitas conexión a internet para iniciar sesión.");
        return;
      }

      const isNative = Capacitor.isNativePlatform();

      if (isNative) {
        // En la app nativa: abrir la página de login de citymap.mx en un
        // Custom Tab. Ahí el botón oficial de Google (GIS) muestra
        // "Ir a citymap.mx" en vez de la dirección larga de Supabase, y al
        // terminar devuelve la sesión a la app por deep link
        // (mx.citymap.app://login#access_token=...).
        // Apple (fallback del login nativo): abrir directamente la OAuth
        // web de Supabase; el flujo pasa por appleid.apple.com y al
        // terminar vuelve a /login?from=app con el token en el hash, que
        // la app recoge por deep link (ver App.jsx).
        const url = provider === 'apple' ? sb.appleWebOAuthUrl() : 'https://citymap.mx/login?from=app';
        const { Browser } = await import('@capacitor/browser');
        // Listener de fallback por si el deep link no dispara
        Browser.addListener('browserFinished', async () => {
          setTimeout(() => {
            const tok = localStorage.getItem("cg_t");
            if (tok) window.location.reload();
          }, 500);
        });
        await Browser.open({ url });
      } else {
        const redirectTo = encodeURIComponent(window.location.origin);
        const url = `${_AUTH}/authorize?provider=${provider}&redirect_to=${redirectTo}`;

        // iOS PWA: usar popup para no salir del modo standalone
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
        const isIOSPWA = isIOS && (window.navigator.standalone || window.matchMedia('(display-mode: standalone)').matches);

        if (isIOSPWA) {
          const width = 500;
          const height = 600;
          const left = window.screenX + (window.outerWidth - width) / 2;
          const top = window.screenY + (window.outerHeight - height) / 2;
          const popup = window.open(url, 'oauth', `width=${width},height=${height},left=${left},top=${top}`);

          if (!popup || popup.closed || typeof popup.closed === 'undefined') {
            window.location.href = url;
            return;
          }

          // Tope (tanda 2 de la auditoría de desperdicio): si el popup
          // queda abierto sin completar el login, el sondeo de 1 s no
          // corre para siempre (10 min es de sobra para iniciar sesión).
          let checks = 0;
          const checkInterval = setInterval(() => {
            checks += 1;
            if (checks > 600) {
              clearInterval(checkInterval);
              return;
            }
            if (localStorage.getItem("cg_t")) {
              clearInterval(checkInterval);
              if (!popup.closed) popup.close();
              window.location.reload();
            }
            if (popup.closed) {
              clearInterval(checkInterval);
            }
          }, 1000);
        } else {
          // Android Chrome, desktop, etc. — redirect directo (más confiable)
          window.location.href = url;
        }
      }
    } catch (err) {
      throw new Error(err.message, { cause: err });
    }
  },
  async setSessionFromUrl(url) {
    if (!url || !url.includes("access_token=")) return false;
    const hash = url.split('#')[1];
    if (!hash) return false;
    const params = new URLSearchParams(hash);
    const token = params.get("access_token");
    const rt = params.get("refresh_token");
    if (token) {
      sb._token = token;
      localStorage.setItem("cg_t", token);
      if (rt) localStorage.setItem("cg_r", rt);
      try {
        const { Browser } = await import('@capacitor/browser');
        await Browser.close();
      } catch (e) { console.error(e); }
      return true;
    }
    return false;
  },
  parseOAuthHash() {
    if (!window.location.hash || !window.location.hash.includes("access_token=")) return false;
    const params = new URLSearchParams(window.location.hash.substring(1));
    const token = params.get("access_token");
    const rt = params.get("refresh_token");
    if (token) {
      sb._token = token;
      localStorage.setItem("cg_t", token);
      if (rt) localStorage.setItem("cg_r", rt);
      // Limpiar hash de la URL
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      
      // If we are in a popup (from PWA OAuth), close it
      if (window.opener && window.opener !== window) {
        window.close();
      }
      return true;
    }
    return false;
  },
  // Refresco de sesión de UN SOLO VUELO (13 dic 2026, reporte de
  // Jonathan: «cuando cierro la app iOS se está saliendo de la sesión»
  // y el Admin no cargaba datos). El refresh_token de Supabase rota y
  // es de un solo uso: si dos llamadas concurrentes (arranque +
  // deep link/hardware-back, o Admin + app) refrescaban a la vez con
  // el mismo token, la primera rotaba y la segunda recibía
  // invalid_grant… y el código de antes borraba cg_t/cg_r ante
  // CUALQUIER respuesta sin access_token (también un 429 o un 500),
  // cerrando la sesión. Ahora las llamadas concurrentes comparten la
  // misma promesa, y la sesión guardada solo se borra ante un rechazo
  // definitivo del servidor (400/401 invalid_grant); un fallo de red,
  // un timeout al reanudar en iOS o un 5xx conserva los tokens para
  // reintentar en el próximo arranque/reanudación.
  async refresh() {
    if (refreshInFlight) return refreshInFlight;
    const rt = localStorage.getItem("cg_r");
    if (!rt) return null;
    refreshInFlight = (async () => {
      try {
        const r = await fetchWithTimeout(`${_AUTH}/token?grant_type=refresh_token`, {
          method: "POST", headers: sb.authHeaders(), body: JSON.stringify({ refresh_token: rt }),
        });
        const d = await sb._json(r);
        if (!d?.access_token) {
          if (r.status === 400 || r.status === 401) {
            localStorage.removeItem("cg_t");
            localStorage.removeItem("cg_r");
            sb._token = null;
          } else {
            console.warn("Refresh transient failure, session kept:", r.status);
          }
          return null;
        }
        sb._token = d.access_token;
        localStorage.setItem("cg_t", d.access_token);
        if (d.refresh_token) localStorage.setItem("cg_r", d.refresh_token);
        return d;
      } catch (e) {
        // Red colgada al reanudar (iOS) u offline: no es un cierre de
        // sesión. Se conservan cg_t/cg_r y quien llama decide con el
        // usuario del JWT guardado (getUser nunca lanza).
        console.warn("Refresh failed (offline?), session kept:", e);
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();
    return refreshInFlight;
  },
  // Deja un access_token vigente antes de pedir datos que exigen
  // sesión (Admin): desde el 13 dic 2026 la app ya no recarga al
  // reanudar (#715) y las vistas keep-alive (#718/#732) mantienen
  // viva la página horas, así que el token (1 h) vence con la app
  // abierta y nada lo renovaba: el Admin pedía todo con el JWT
  // vencido, PostgREST respondía 401 y «no cargaban los datos».
  // Con margen de 60 s para no vencer a mitad de la oleada.
  async ensureFreshSession() {
    const tok = sb._token || localStorage.getItem("cg_t");
    if (!tok) return false;
    const claims = decodeJwtClaims(tok);
    if (claims?.exp && claims.exp * 1000 > Date.now() + 60000) {
      sb._token = tok;
      return true;
    }
    const d = await sb.refresh();
    return Boolean(d?.access_token);
  },
  async updateUser(data) {
    const tok = sb._token || localStorage.getItem("cg_t");
    if (!tok) throw new Error("No hay sesión activa");
    const r = await fetchWithTimeout(`${_AUTH}/user`, {
      method: "PUT", headers: { "apikey": SUPABASE_ANON, "Authorization": `Bearer ${tok}`, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const d = await sb._json(r);
    if (!r.ok) throw new Error(d?.message || d?.error_description || d?.error || "Error actualizando perfil");
    return d;
  },
  // Nunca lanza: el arranque de App.jsx espera getUser() dentro de
  // un Promise.all sin catch; cuando refresh() lanzaba por la red
  // colgada al reanudar en iOS, todo el arranque moría (sin
  // authChecked, sin usuario: «se salió de la sesión» y datos sin
  // cargar). Si el token venció y el refresco falla de forma
  // transitoria, se devuelve el usuario de los claims guardados y la
  // sesión se reintenta al reanudar/abrir el Admin; solo un rechazo
  // definitivo del refresh (que ya borró los tokens) devuelve null.
  async getUser() {
    const tok = sb._token || localStorage.getItem("cg_t");
    if (!tok) return null;
    const claims = decodeJwtClaims(tok);
    if (claims?.sub) {
      if (claims.exp && claims.exp * 1000 < Date.now()) {
        const d = await sb.refresh().catch(() => null);
        if (d?.user) return d.user;
        // Sin tokens guardados = rechazo definitivo: sesión fuera.
        if (!localStorage.getItem("cg_r")) return null;
        return userFromClaims(claims);
      }
      sb._token = tok;
      // Token vigente: usuario al instante, sin red (como antes).
      return userFromClaims(claims);
    }
    sb._token = tok;
    try {
      const r = await fetchWithTimeout(`${_AUTH}/user`, { headers: { "apikey": SUPABASE_ANON, "Authorization": `Bearer ${tok}` } });
      if (r.status === 401) {
        const d = await sb.refresh().catch(() => null);
        return d?.user || null;
      }
      if (!r.ok) return null;
      return sb._json(r);
    } catch { return null; }
  },
};

// ─── CLOUDINARY ───────────────────────────────────────────────────────────────
// Caché de las imágenes subidas a Supabase Storage: 24 h (86400 s).
// La subida es binaria directa a la API de Storage, que lee el encabezado
// `cache-control` y lo guarda como metadata cacheControl del objeto; la URL
// transformada (/render/image/, la que usa el sitio vía getThumbUrl) lo
// sirve tal cual. Sin este encabezado los objetos quedaban en
// `private, no-cache` (URL cruda) y `max-age=3600` (URL transformada).
// Verificado 10 nov 2026 con una subida de prueba: la transformada sirvió
// `Cache-Control: max-age=86400`.
// Caché de las subidas a Storage: 1 año. Las rutas son inmutables (cada
// subida tiene una ruta única), así que un max-age largo es seguro; con
// 24 h PageSpeed marcaba ~490 KiB con caché corta en cada carga.
const STORAGE_CACHE_CONTROL = "max-age=31536000";

async function cloudUpload(file, onPct = () => {}, folder = "cityguide") {
  const ext = file.name.split('.').pop();
  const path = `${folder}/${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;
  const endpoint = `${SUPABASE_URL}/storage/v1/object/media/${path}`;

  const token = sb._token || SUPABASE_ANON;

  return new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open("POST", endpoint);
    x.setRequestHeader("Authorization", `Bearer ${token}`);
    x.setRequestHeader("apikey", SUPABASE_ANON);
    x.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    x.setRequestHeader("cache-control", STORAGE_CACHE_CONTROL);
    
    x.upload.onprogress = e => e.lengthComputable && onPct(Math.round(e.loaded / e.total * 100));
    x.onload = () => {
      if (x.status >= 200 && x.status < 300) {
        // Devolvemos la URL pública
        res(`${SUPABASE_URL}/storage/v1/object/public/media/${path}`);
      } else {
        rej(new Error(`Error al subir a Supabase Storage: ${x.responseText}`));
      }
    };
    x.onerror = () => rej(new Error("Error de red al subir a Supabase"));
    x.send(file);
  });
}

async function cloudUploadPDF(file, onPct = () => {}) {
  // Los PDFs van a la misma bóveda pero en una subcarpeta
  return cloudUpload(file, onPct, "cityguide/menus");
}

async function cloudDelete(url) {
  if (!url || typeof url !== "string" || !url.includes("supabase.co") || !url.includes("/object/public/media/")) return false;
  const path = url.split("/object/public/media/")[1];
  if (!path) return false;
  
  const token = sb._token || SUPABASE_ANON;
  const endpoint = `${SUPABASE_URL}/storage/v1/object/media/${path}`;
  
  try {
    const res = await fetch(endpoint, {
      method: "DELETE",
      headers: { "Authorization": `Bearer ${token}`, "apikey": SUPABASE_ANON }
    });
    return res.ok;
  } catch (e) {
    console.error("Error deleting from Supabase", e);
    return false;
  }
}

async function cloudDeleteBatch(paths) {
  if (!paths || !Array.isArray(paths) || paths.length === 0) return true;
  
  const token = sb._token || SUPABASE_ANON;
  const endpoint = `${SUPABASE_URL}/storage/v1/object/media`;
  
  try {
    const res = await fetch(endpoint, {
      method: "DELETE",
      headers: {
        "Authorization": `Bearer ${token}`,
        "apikey": SUPABASE_ANON,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ prefixes: paths })
    });
    return res.ok;
  } catch (e) {
    console.error("Error batch deleting from Supabase", e);
    return false;
  }
}

async function cloudListAllFiles(folderPath = "") {
  const token = sb._token || SUPABASE_ANON;
  const endpoint = `${SUPABASE_URL}/storage/v1/object/list/media`;
  
  let allFiles = [];
  let limit = 1000;
  let offset = 0;
  let hasMore = true;
  
  while (hasMore) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "apikey": SUPABASE_ANON,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          prefix: folderPath,
          limit: limit,
          offset: offset,
          sortBy: { column: "name", order: "asc" }
        })
      });
      if (!res.ok) throw new Error("Error listing files");
      const data = await res.json();
      if (!data || data.length === 0) {
        hasMore = false;
      } else {
        for (const f of data) {
          if (!f.name || f.name === ".emptyFolderPlaceholder") continue;
          const fullPath = folderPath ? `${folderPath}/${f.name}` : f.name;
          if (f.id) {
            // It's a file
            allFiles.push(fullPath);
          } else {
            // It's a folder — recurse into it
            const subFiles = await cloudListAllFiles(fullPath);
            allFiles.push(...subFiles);
          }
        }
        if (data.length < limit) hasMore = false;
        else offset += limit;
      }
    } catch (e) {
      console.error("Error listing files in Supabase:", folderPath, e);
      hasMore = false;
    }
  }
  return allFiles;
}

export { sb, cloudUpload, cloudUploadPDF, cloudDelete, cloudDeleteBatch, cloudListAllFiles, SUPABASE_URL, SUPABASE_ANON, CLOUDINARY_CLOUD, CLOUDINARY_PRESET, GMAPS_KEY };