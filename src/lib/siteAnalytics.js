// Analítica propia ligera (14 dic 2026, Jonathan aprobó «medir»):
// cuánta gente entra, de qué ciudad, qué busca y dónde se sale,
// sin GA4 (sin acceso) y sin datos personales.
//
// Qué se mide, exactamente (filas en la tabla `analytics` que ya
// existe, con el detalle en la columna `meta` jsonb — ver SQL en
// la PR; sin esa columna el sender cae a filas sin detalle y las
// búsquedas a `search_logs`, que ya existe):
//   - session_start: una visita por sesión de pestaña (bandera en
//     sessionStorage, sin id de sesión: no hace falta para contar).
//   - search: término del buscador principal, normalizado y
//     filtrado (sin correos, teléfonos ni URLs; ver abajo).
//   - exit: clic en un enlace que sale de citymap (WhatsApp,
//     teléfono, boletos, mapas, redes, externo…), solo el TIPO de
//     salida y la sección, nunca la URL ni el número.
//   - session_end: última sección vista al cerrar/ocultar la
//     página (pagehide), solo el nombre de la sección.
// Además el Admin suma como salidas los leads que ya se medían
// (whatsapp/phone/website/maps/menu_order de los botones que abren
// con window.open y no son enlaces <a>).
//
// Privacidad: sin IP, sin user-agent, sin id de usuario ni de
// sesión, sin ruta completa ni query string. Solo ciudad activa,
// sección de una lista cerrada, tipo de salida de una lista
// cerrada y término de búsqueda normalizado. Se respeta
// Do Not Track / Global Privacy Control y no se mide al admin.
//
// Rendimiento: nada bloquea el arranque (session_start va en
// ocioso), los eventos se juntan en una cola y se mandan en lote
// (un solo POST) cada pocos segundos o al ocultarse la página con
// fetch keepalive; todo fallo es silencioso y hay tope de eventos
// por sesión.

export const SITE_EVENT_TYPES = ["session_start", "search", "exit", "session_end"];

// Leads que ya existían en `analytics` y también son una salida.
export const LEGACY_EXIT_TYPES = {
  whatsapp: "whatsapp",
  phone: "phone",
  website: "website",
  maps: "maps",
  menu_order: "menu_order",
};

export const EXIT_KINDS = [
  "whatsapp", "phone", "tickets", "maps", "social", "email",
  "website", "menu_order", "external", "unknown",
];

export const EXIT_KIND_LABELS = {
  whatsapp: "WhatsApp",
  phone: "Teléfono",
  tickets: "Boletos / entradas",
  maps: "Mapas / cómo llegar",
  social: "Redes sociales",
  email: "Correo",
  website: "Sitio web del negocio",
  menu_order: "Pedido por menú",
  external: "Enlace externo",
  unknown: "Salida (sin detalle)",
};

export const SECTION_LABELS = {
  inicio: "Inicio",
  mapa: "Mapa",
  eventos: "Eventos",
  negocio: "Ficha de negocio",
  evento: "Ficha de evento",
  menu: "Menú",
  revista: "Revista",
  experiencias: "Experiencias / tours",
  favoritos: "Favoritos",
  cuenta: "Mi perfil / cuenta",
  planes: "Planes",
  otro: "Otra sección",
  unknown: "Sin detalle",
};

const SECTIONS = new Set(Object.keys(SECTION_LABELS));

// Término de búsqueda normalizado para agrupar («Tacos  al Pastor»
// y «tacos al pastor» son lo mismo) y filtrado de datos personales:
// si parece correo, URL o teléfono (7+ dígitos seguidos) se
// descarta entero; se quitan acentos y todo carácter que no sea
// letra/número/espacio/guion. Devuelve null si no queda nada útil.
export function normalizeSearchTerm(raw) {
  if (typeof raw !== "string") return null;
  const original = raw.trim();
  if (!original) return null;
  if (original.includes("@") || /https?:\/\//i.test(original) || /www\./i.test(original)) return null;
  if (/\d{7,}/.test(original.replace(/[\s()-]/g, ""))) return null;
  const term = original
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60)
    .trim();
  if (term.length < 3) return null;
  if (!/[a-z]/.test(term)) return null;
  return term;
}

// Sección de una lista cerrada a partir de la ruta. Nunca devuelve
// la ruta ni el slug: solo la sección, para «dónde se sale».
export function sectionFromPath(pathname) {
  const segments = String(pathname || "/").split("/").filter(Boolean);
  if (segments.length === 0) return "inicio";
  const [first, second, third] = segments;
  const known = {
    mapa: "mapa", map: "mapa",
    eventos: "eventos", explorar: "eventos", explorer: "eventos",
    revista: "revista", "mis-planes": "revista",
    experiencias: "experiencias", tours: "experiencias",
    favoritos: "favoritos",
    cuenta: "cuenta", login: "cuenta", wallet: "cuenta", lealtad: "cuenta",
    planes: "planes", precios: "planes", negocios: "planes",
  };
  if (known[first]) return known[first];
  // /:ciudad, /:ciudad/:slug, /:ciudad/:slug/menu (y con prefijo de
  // país en citymap.world: /mx/:ciudad/:slug…).
  const tail = segments[segments.length - 1];
  if (tail === "menu") return "menu";
  if (segments.length === 1) return "inicio";
  if (second === "eventos" || third === "eventos") return "eventos";
  if (segments.length >= 2) return "negocio";
  return "otro";
}

// Tipo de salida de un enlace, o null si es interno / no medible.
// Solo clasifica: la URL nunca se guarda.
export function exitKindFromUrl(href, currentOrigin = "") {
  if (!href || typeof href !== "string") return null;
  const url = href.trim();
  if (!url || url.startsWith("#") || url.startsWith("javascript:")) return null;
  if (/^tel:/i.test(url)) return "phone";
  if (/^mailto:/i.test(url)) return "email";
  let parsed;
  try {
    parsed = new URL(url, currentOrigin || "https://citymap.mx");
  } catch {
    return null;
  }
  if (!/^https?:$/.test(parsed.protocol)) return null;
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  const own = (() => {
    try { return new URL(currentOrigin || "https://citymap.mx").hostname.toLowerCase().replace(/^www\./, ""); }
    catch { return "citymap.mx"; }
  })();
  if (host === own || host === "citymap.mx" || host === "citymap.world") return null;
  if (host === "wa.me" || host.endsWith("whatsapp.com")) return "whatsapp";
  if (
    host.includes("ticketmaster") || host.includes("boletia") ||
    host.includes("boletomovil") || host.includes("superboletos") ||
    host.includes("eticket") || host.includes("ticket") ||
    host.includes("boleto")
  ) return "tickets";
  if (
    (host.includes("google.") && parsed.pathname.includes("/maps")) ||
    host === "maps.app.goo.gl" || host === "goo.gl" ||
    host.includes("waze.com") || host.includes("apple.com") && parsed.pathname.includes("maps")
  ) return "maps";
  if (
    host.includes("instagram.com") || host.includes("facebook.com") ||
    host.includes("tiktok.com") || host.includes("youtube.com") ||
    host === "x.com" || host.includes("twitter.com")
  ) return "social";
  return "external";
}

function cleanCity(city) {
  const slug = String(city || "").trim().toLowerCase();
  return /^[a-z0-9-]{2,60}$/.test(slug) ? slug : "sin-ciudad";
}

function cleanSection(section) {
  return SECTIONS.has(section) ? section : "otro";
}

// Fila lista para `analytics`, o null si el evento no es válido.
// Lista blanca estricta de claves en meta: aunque quien llama pase
// de más (url, user_id, ip…), no sale de aquí.
export function buildSiteEvent(type, { city, term, section, kind } = {}) {
  if (!SITE_EVENT_TYPES.includes(type)) return null;
  const meta = { v: 1 };
  if (type === "search") {
    const normalized = normalizeSearchTerm(term);
    if (!normalized) return null;
    meta.term = normalized;
    meta.section = cleanSection(section);
  } else if (type === "exit") {
    meta.kind = EXIT_KINDS.includes(kind) ? kind : "external";
    meta.section = cleanSection(section);
  } else if (type === "session_end") {
    meta.section = cleanSection(section);
  } else if (type === "session_start") {
    meta.section = cleanSection(section);
  }
  return { biz_id: null, event_type: type, city_slug: cleanCity(city), meta };
}

// ¿La persona pidió no ser medida? (Do Not Track / GPC / bot de
// pruebas). Sin navigator (tests) no bloquea.
export function analyticsOptedOut(nav) {
  if (!nav) return false;
  if (nav.doNotTrack === "1" || nav.doNotTrack === "yes") return true;
  if (nav.globalPrivacyControl === true) return true;
  if (nav.webdriver === true) return true;
  return false;
}

const META_MISSING_RE = /meta/i;

// Sender con respaldo: si la columna `meta` aún no existe en base
// (SQL de la PR sin correr), reintenta sin detalle —las visitas y
// salidas cuentan igual— y manda las búsquedas a `search_logs`
// (tabla que ya existe: query + city_slug). Una vez detectado, no
// vuelve a intentar con meta en esta sesión. Nunca lanza.
export function createSiteAnalyticsSender({ postAnalytics, postSearchLog }) {
  let metaUnavailable = false;
  return async function sendSiteEvents(rows) {
    const batch = (rows || []).filter(Boolean);
    if (!batch.length) return { sent: 0, metaUnavailable };
    if (!metaUnavailable) {
      try {
        await postAnalytics(batch);
        return { sent: batch.length, metaUnavailable };
      } catch (e) {
        if (!META_MISSING_RE.test(String(e?.message || e || ""))) {
          return { sent: 0, metaUnavailable };
        }
        metaUnavailable = true;
      }
    }
    // Respaldo sin meta.
    const plain = batch
      .filter((r) => r.event_type !== "search")
      .map(({ biz_id, event_type, city_slug }) => ({ biz_id, event_type, city_slug }));
    const searches = batch
      .filter((r) => r.event_type === "search" && r.meta?.term)
      .map((r) => ({ query: r.meta.term, city_slug: r.city_slug }));
    let sent = 0;
    try {
      if (plain.length) { await postAnalytics(plain); sent += plain.length; }
    } catch { /* silencioso: medir nunca rompe la página */ }
    try {
      if (searches.length && postSearchLog) { await postSearchLog(searches); sent += searches.length; }
    } catch { /* idem */ }
    return { sent, metaUnavailable };
  };
}

// Cola con lote: junta eventos y manda un solo POST cada
// `flushMs`, al llegar a `maxBatch` o cuando se pide flush()
// (página oculta / pagehide). Tope por sesión para que una pestaña
// loca no inunde la tabla. Los temporizadores se inyectan en tests.
export function createAnalyticsQueue({
  send,
  flushMs = 4000,
  maxBatch = 20,
  maxPerSession = 80,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
} = {}) {
  let queue = [];
  let timer = null;
  let total = 0;
  const flush = () => {
    if (timer !== null) { clearTimer(timer); timer = null; }
    if (!queue.length) return Promise.resolve();
    const batch = queue;
    queue = [];
    try {
      return Promise.resolve(send(batch)).catch(() => {});
    } catch {
      return Promise.resolve();
    }
  };
  const enqueue = (row) => {
    if (!row || total >= maxPerSession) return false;
    total += 1;
    queue.push(row);
    if (queue.length >= maxBatch) { flush(); return true; }
    if (timer === null) timer = setTimer(() => { timer = null; flush(); }, flushMs);
    return true;
  };
  return { enqueue, flush, pending: () => queue.length };
}

// ── Agregación para el Admin ─────────────────────────────────────

function ymdLocal(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const SITE_ANALYTICS_PERIODS = [
  { id: "today", label: "Hoy", days: 1 },
  { id: "7", label: "7 días", days: 7 },
  { id: "30", label: "30 días", days: 30 },
];

// Rango local del periodo: hoy, últimos 7 o últimos 30 días.
export function siteAnalyticsRange(period, now = new Date()) {
  const days = SITE_ANALYTICS_PERIODS.find((p) => p.id === period)?.days || 7;
  const start = new Date(now);
  start.setDate(start.getDate() - (days - 1));
  return { startYMD: ymdLocal(start), endYMD: ymdLocal(now), days };
}

function inPeriod(row, range) {
  if (!row?.created_at) return false;
  const t = new Date(row.created_at);
  if (!Number.isFinite(t.getTime())) return false;
  const ymd = ymdLocal(t);
  return ymd >= range.startYMD && ymd <= range.endYMD;
}

function topEntries(map, limit) {
  return [...map.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
    .slice(0, limit);
}

// Totales y desgloses del periodo. `rows` son filas de `analytics`
// (nuevas + leads legacy) y `searchLogRows` las de `search_logs`
// (histórico y respaldo sin meta). Todo se re-normaliza aquí: un
// término viejo con correo/teléfono no se muestra.
export function aggregateSiteAnalytics(rows, searchLogRows, period = "7", now = new Date()) {
  const range = siteAnalyticsRange(period, now);
  const byCity = new Map();
  const searches = new Map();
  const exits = new Map();
  const lastSections = new Map();
  const byDay = new Map();
  let visits = 0;
  let searchCount = 0;
  let exitCount = 0;
  let sessionEnds = 0;

  for (let i = range.days - 1; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    byDay.set(ymdLocal(d), 0);
  }

  const addSearch = (rawTerm) => {
    const term = normalizeSearchTerm(rawTerm);
    if (!term) return;
    searchCount += 1;
    searches.set(term, (searches.get(term) || 0) + 1);
  };

  for (const row of rows || []) {
    if (!inPeriod(row, range)) continue;
    const meta = row.meta && typeof row.meta === "object" ? row.meta : {};
    if (row.event_type === "session_start") {
      visits += 1;
      const city = cleanCity(row.city_slug);
      byCity.set(city, (byCity.get(city) || 0) + 1);
      const day = ymdLocal(new Date(row.created_at));
      if (byDay.has(day)) byDay.set(day, byDay.get(day) + 1);
    } else if (row.event_type === "search") {
      addSearch(meta.term);
    } else if (row.event_type === "exit") {
      exitCount += 1;
      const kind = EXIT_KINDS.includes(meta.kind) ? meta.kind : "unknown";
      exits.set(kind, (exits.get(kind) || 0) + 1);
    } else if (row.event_type === "session_end") {
      sessionEnds += 1;
      const section = SECTIONS.has(meta.section) ? meta.section : "unknown";
      lastSections.set(section, (lastSections.get(section) || 0) + 1);
    } else if (LEGACY_EXIT_TYPES[row.event_type]) {
      exitCount += 1;
      const kind = LEGACY_EXIT_TYPES[row.event_type];
      exits.set(kind, (exits.get(kind) || 0) + 1);
    }
  }
  for (const row of searchLogRows || []) {
    if (!inPeriod(row, range)) continue;
    addSearch(row.query);
  }

  return {
    range,
    visits,
    searches: searchCount,
    exits: exitCount,
    sessionEnds,
    byCity: topEntries(byCity, 15),
    topSearches: topEntries(searches, 15),
    exitsByKind: topEntries(exits, EXIT_KINDS.length),
    lastSections: topEntries(lastSections, 10),
    byDay: [...byDay.entries()].map(([day, count]) => ({ day, count })),
  };
}
