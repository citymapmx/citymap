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


// ── Captura: solo el término asentado ────────────────────────────
// Antes se anotaba tras 1,5 s de pausa: quien tecleaba despacio
// («eag… eagle… eagle point…») dejaba una fila por pausa y el
// Admin leía 15 «búsquedas» donde hubo 3. Ahora el término se
// asienta tras 4 s sin teclear; cada tecla reinicia el reloj, así
// los prefijos intermedios nunca salen. Al salir de la página
// (pagehide) se vacía el pendiente: es el término final visible,
// no un prefijo. Una vez por término y ciudad en la sesión. Si la
// persona pausa más de 4 s y luego sigue escribiendo, saldrán dos
// filas relacionadas y la agrupación del Admin las lee como una.
export const SEARCH_SETTLE_MS = 4000;

export function createSearchTermSettler({
  onSettle,
  delayMs = SEARCH_SETTLE_MS,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
} = {}) {
  const settled = new Set();
  let pending = null; // { key, term, city }
  let timer = null;
  const stopTimer = () => { if (timer !== null) { clearTimer(timer); timer = null; } };
  const flush = () => {
    stopTimer();
    if (!pending) return false;
    const { key, term, city } = pending;
    pending = null;
    if (settled.has(key)) return false;
    settled.add(key);
    if (typeof onSettle === "function") onSettle(term, city);
    return true;
  };
  const offer = (rawTerm, city) => {
    const term = normalizeSearchTerm(rawTerm);
    if (!term) { // borró la búsqueda: era un tecleo abandonado
      stopTimer();
      pending = null;
      return false;
    }
    const clean = cleanCity(city);
    const key = `${clean}:${term}`;
    if (settled.has(key)) { stopTimer(); pending = null; return false; }
    if (pending?.key === key) return true; // mismo término, no reiniciar
    pending = { key, term, city: clean };
    stopTimer();
    timer = setTimer(() => { timer = null; flush(); }, delayMs);
    return true;
  };
  const cancel = () => { stopTimer(); pending = null; };
  return { offer, flush, cancel, pendingTerm: () => pending?.term || null };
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


// ── Agrupación de cadenas de tecleo (histórico y futuro) ─────────
// Las filas viejas guardaron cada pausa del tecleo: «eag», «eagle»,
// «eagle point»… «eagle point 161 city road» es UNA búsqueda, no
// siete. Aquí se reconstruye la cadena por ciudad y cercanía
// temporal (90 s entre pasos): un término extiende la cadena si
// continúa al anterior (prefijo sin espacios), si es un retroceso
// (borró y reescribió) o si es un typo pegado al anterior
// («south bs», «southbankcentrr»). Cada cadena cuenta 1 y se lee
// con su término más completo. Salvaguardas para no fusionar
// búsquedas legítimas distintas: otra ciudad nunca entra, pasos
// separados por más de 90 s no se unen, el término exacto repetido
// cuenta otra vez (puede ser otra persona) y compartir solo la
// primera palabra («tacos al pastor» / «tacos de birria») no basta.
export const SEARCH_CHAIN_WINDOW_MS = 90000;

function compactTerm(term) {
  return term.replace(/[\s-]+/g, "");
}

function commonPrefixLen(a, b) {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) i += 1;
  return i;
}

function editDistance(a, b, cap = 2) {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > cap) return cap + 1;
    prev = cur;
  }
  return prev[b.length];
}

// ¿`next` continúa el tecleo de `prev`? Devuelve fuerza del enlace
// (prefijo común) o 0 si no hay cadena.
function chainLinkStrength(prev, next) {
  if (prev === next) return 0; // exacto repetido: cuenta aparte
  const a = compactTerm(prev);
  const b = compactTerm(next);
  if (a === b) return Math.min(a.length, b.length); // solo cambió espacios
  if (a.startsWith(b) || b.startsWith(a)) return Math.min(a.length, b.length);
  const common = commonPrefixLen(a, b);
  // Typo o fragmento que se desvía al final: «southbs» frente a
  // «southbankcentre» comparte «southb» y apenas sobresale 1 letra.
  if (common >= 6 && Math.min(a.length, b.length) - common <= 2) return common;
  if (common >= 5 && editDistance(a, b) <= 2) return common;
  return 0;
}

function mostCompleteTerm(terms) {
  return [...terms].sort((x, y) => {
    const cx = compactTerm(x).length;
    const cy = compactTerm(y).length;
    if (cy !== cx) return cy - cx;
    return y.split(" ").length - x.split(" ").length;
  })[0];
}

// events: [{ term, city, t }] ya normalizados. Devuelve Map
// término final -> conteo de cadenas.
export function groupSearchChains(events) {
  const sorted = [...(events || [])].sort((x, y) => x.t - y.t);
  const chains = []; // { city, lastTerm, lastT, terms:Set }
  for (const ev of sorted) {
    let best = null;
    let bestStrength = 0;
    for (const chain of chains) {
      if (chain.city !== ev.city) continue;
      if (ev.t - chain.lastT > SEARCH_CHAIN_WINDOW_MS) continue;
      const strength = chainLinkStrength(chain.lastTerm, ev.term);
      if (strength > bestStrength || (strength === bestStrength && strength > 0 && chain.lastT > best.lastT)) {
        best = chain;
        bestStrength = strength;
      }
    }
    if (best) {
      best.lastTerm = ev.term;
      best.lastT = ev.t;
      best.terms.add(ev.term);
    } else {
      chains.push({ city: ev.city, lastTerm: ev.term, lastT: ev.t, terms: new Set([ev.term]) });
    }
  }
  // Una cadena suelta cuyo término apareció DENTRO de una cadena
  // larga con puente de parciales es la misma búsqueda leída otra
  // vez: «southbank» suelto + la cadena que tecleó south → south
  // bank → south bank centre pasando por «southbank» se lee
  // «south bank centre» con el conteo sumado. Sin ese puente no se
  // fusiona: «tacos» suelto no se mete en «tacos al pastor».
  const labels = chains.map((chain) => ({ chain, label: mostCompleteTerm(chain.terms), count: 1, merged: false }));
  for (const entry of labels) {
    if (entry.chain.terms.size >= 3) continue;
    const host = labels.find((other) => other !== entry
      && other.chain.city === entry.chain.city
      && other.chain.terms.size >= 3
      && other.chain.terms.has(entry.label)
      && compactTerm(other.label).startsWith(compactTerm(entry.label))
      && other.label !== entry.label);
    if (host) { host.count += entry.count; entry.merged = true; }
  }
  const out = new Map();
  for (const entry of labels) {
    if (entry.merged) continue;
    out.set(entry.label, (out.get(entry.label) || 0) + entry.count);
  }
  return out;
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

  const searchEvents = [];
  const addSearch = (rawTerm, citySlug, createdAt) => {
    const term = normalizeSearchTerm(rawTerm);
    if (!term) return;
    const t = new Date(createdAt).getTime();
    searchEvents.push({ term, city: cleanCity(citySlug), t: Number.isFinite(t) ? t : 0 });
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
      addSearch(meta.term, row.city_slug, row.created_at);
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
    addSearch(row.query, row.city_slug, row.created_at);
  }

  for (const [term, count] of groupSearchChains(searchEvents)) {
    searches.set(term, count);
    searchCount += count;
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
