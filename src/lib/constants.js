// ─── PLAN CONFIG ──────────────────────────────────────────────────────────────
const PLAN_META = {
  free: { label: "Gratuito", color: "#6B7280", bg: "#F3F4F6", max_photos: 3 },
  // Claves actuales (15 nov 2026): 'pro' = Presencia, 'elite' = Ventas,
  // 'fideliza' = Fideliza. Las claves viejas ('destacado', 'premium') se
  // quitaron: la base ya no tiene filas con esos planes (migración 15 nov
  // 2026: 109 premium -> fideliza, 14 destacado -> pro). Sin estas claves,
  // PLAN_META[plan].max_photos rompe el formulario del admin.
  pro: { label: "Presencia", color: "#3B82F6", bg: "#EFF6FF", max_photos: 7 },
  elite: { label: "Ventas", color: "#C9A84C", bg: "#FFFBEB", max_photos: 15 },
  fideliza: { label: "Fideliza", color: "#6D28D9", bg: "#F5F0FF", max_photos: 15 },
  menu: { label: "Solo Menú (QR Privado)", color: "#10B981", bg: "#ECFDF5", max_photos: 15 },
};

// ─── TIMEZONE POR CIUDAD ──────────────────────────────────────────────────────
const CITY_TZ = {
  // México
  "tepic": "America/Mazatlan",
  "guadalajara": "America/Mexico_City",
  "ciudad-de-mexico": "America/Mexico_City",
  "monterrey": "America/Monterrey",
  "cancun": "America/Cancun",
  "tijuana": "America/Tijuana",
  "hermosillo": "America/Hermosillo",
  "merida": "America/Merida",
  "chihuahua": "America/Chihuahua",
  "culiacan": "America/Mazatlan",
  "mazatlan": "America/Mazatlan",
  "puerto-vallarta": "America/Mexico_City",
  "nuevo-vallarta": "America/Mexico_City",
  "los-cabos": "America/Mazatlan",
  "playa-del-carmen": "America/Cancun",
  "tlaquepaque": "America/Mexico_City",
  "zapopan": "America/Mexico_City",
  "xalisco": "America/Mazatlan",
  "compostela": "America/Mazatlan",
  "magdalena": "America/Mazatlan",
  // Las 18 que faltaban para cubrir las 40 ciudades (hallazgo A8, 21 nov
  // 2026): sin entrada, el «hoy» de la rueda caía en la fecha del
  // dispositivo en vez de la de la ciudad.
  "bahia-de-banderas": "America/Mazatlan",
  "riviera-nayarit": "America/Mazatlan",
  "sayulita": "America/Mazatlan",
  "colima": "America/Mexico_City",
  "manzanillo": "America/Mexico_City",
  "puebla": "America/Mexico_City",
  "queretaro": "America/Mexico_City",
  "san-miguel-de-allende": "America/Mexico_City",
  "san-pedro-garza-garcia": "America/Monterrey",
  // Colombia
  "bogota": "America/Bogota",
  "medellin": "America/Bogota",
  // Argentina
  "buenos-aires": "America/Argentina/Buenos_Aires",
  // Japón
  "tokio": "Asia/Tokyo",
  "kioto": "Asia/Tokyo",
  // Reino Unido
  "londres": "Europe/London",
  // EE.UU.
  "san-antonio": "America/Chicago",
  "san-diego": "America/Los_Angeles",
  // Canadá
  "vancouver": "America/Vancouver",
  // España
  "madrid": "Europe/Madrid",
  "barcelona": "Europe/Madrid",
  "sevilla": "Europe/Madrid",
  "valencia": "Europe/Madrid",
  // Francia
  "paris": "Europe/Paris",
  "lyon": "Europe/Paris",
  // EE.UU.
  "los-angeles": "America/Los_Angeles",
  "new-york": "America/New_York",
  "miami": "America/New_York",
  "chicago": "America/Chicago",
  "houston": "America/Chicago",
};

const FONT_BIZ = "var(--heading)";

const EVENT_CATEGORIES = [
  "Concierto",
  "Comedia",
  "Festival",
  "Obra de teatro",
  "Fiesta",
  "Deportes",
  "Gastronomía",
  "Cultura",
  "Otro"
];
const EVENT_CATS = EVENT_CATEGORIES;

// ─── MANTENIMIENTO ────────────────────────────────────────────────────────────
// Supabase restringido (29 nov 2026, 402 exceed_egress_quota en PostgREST y
// Storage; la cuota se resetea el 2 dic 2026 o se paga Pro). Mientras esté en
// true, la app muestra SOLO la pantalla de mantenimiento (MaintenanceScreen)
// en lugar de todo el contenido. Para quitarla: poner en false (una línea).
// Supabase volvió el 1 dic 2026 23:23 (cuota reseteada antes de lo esperado;
// PostgREST 200: events 404, businesses 814) — se apagó.
export const MAINTENANCE_MODE = false;

// ─── NAVIDAD ────────────────────────────────────────────────────────────────
// Temporada navideña (1 dic – 6 ene, elección de Jonathan 29 nov 2026):
// nieve en toda la app, trineo de Santa en el hero y destellos dorados en
// el detalle del evento. Una sola bandera + fecha, estilo MAINTENANCE_MODE:
// en temporada se enciende solo y el 7 de enero se apaga solo, sin tocar
// código. Fuera de temporada todo queda exactamente como hoy. Para
// apagarlo antes de tiempo: CHRISTMAS_SEASON_ENABLED = false.
export const CHRISTMAS_SEASON_ENABLED = true;
// Override de vista previa (29 nov 2026, Jonathan: «Sí, préndelo ya
// para verlo»): abrir `?navidad=1` guarda `christmasPreview=1` en
// localStorage y la Navidad se prende aunque no sea diciembre;
// `?navidad=0` la quita. La temporada normal (1 dic–6 ene, apagado
// automático el 7 ene) queda exactamente igual y se prende sola el
// 1 dic. El override vale para los tres efectos (nieve, trineo y
// destellos dorados) porque todos preguntan a isChristmasSeason().
export const CHRISTMAS_PREVIEW_KEY = 'christmasPreview';
function syncChristmasPreviewParam() {
  if (typeof window === 'undefined' || !window.location || !window.localStorage) return;
  let navidad = null;
  try {
    navidad = new URLSearchParams(window.location.search).get('navidad');
  } catch {
    return;
  }
  try {
    if (navidad === '1') window.localStorage.setItem(CHRISTMAS_PREVIEW_KEY, '1');
    else if (navidad === '0') window.localStorage.removeItem(CHRISTMAS_PREVIEW_KEY);
  } catch {
    // Almacenamiento no disponible: se ignora sin romper nada.
  }
}
export function isChristmasSeason(fecha = new Date()) {
  if (!CHRISTMAS_SEASON_ENABLED) return false;
  syncChristmasPreviewParam();
  try {
    if (typeof window !== 'undefined' && window.localStorage?.getItem(CHRISTMAS_PREVIEW_KEY) === '1') return true;
  } catch {
    // Sin acceso a storage: se sigue con la fecha.
  }
  const mes = fecha.getMonth(); // 0 = enero, 11 = diciembre
  const dia = fecha.getDate();
  if (mes === 11) return true; // diciembre entero
  if (mes === 0 && dia <= 6) return true; // hasta el Día de Reyes
  return false;
}

// ─── THEME ────────────────────────────────────────────────────────────────────
const getT = dark => dark ? {
  dark: true,
  // ── DARK MODE ──────────────────────────────
  green:    "#F4F4F5", // White primary
  greenL:   "#12203A", // Azul oscuro para tags/chips activos
  greenD:   "#E4E4E7", // Light gray for hover states
  bg:       "#060B14", // Tono del recuadro del buscador de Eventos (13 dic 2026, Jonathan: todas las secciones)
  white:    "#0C1424",
  text:     "#F4F4F5",
  sub:      "#A8B6C8",
  border:   "#22314D",
  red:      "#F07060",
  gold:     "#C9A84C",
  card:     "#0C1424",
  surface:  "#0C1424",
  shadow:   "0 2px 16px rgba(0,0,0,.20)",
  shadowLg: "0 8px 40px rgba(0,0,0,.35)",
  skBase:   "#0C1424",
  skShine:  "#1B2A44",
  glassBg:  "rgba(6,11,20,0.82)", // Cristal leve con el tono del recuadro
  glassBorder: "rgba(255,255,255,0.12)",
  overlay:  "rgba(0,0,0,0.8)",
  iconBg:   "#16233A",
  btnBg:    "#16233A",
  btnText:  "#F4F4F5",
  tagBg:    "#0C1424",
  invert:   1, // For filters like invert(1) on dark mode
} : {
  dark: false,
  // ── LIGHT MODE (predeterminado) ────────────
  green:    "#000000", // Black primary
  greenL:   "#F3F4F6", // Light gray for active tags/chips
  greenD:   "#222222", // Very dark gray for hover states
  bg:       "#FFFFFF",
  white:    "#FFFFFF",
  text:     "#0F1A14",
  sub:      "#6B7280",
  border:   "#E5E7EB",
  red:      "#DC2626",
  gold:     "#B8872A",
  card:     "#FFFFFF",
  surface:  "#FFFFFF",
  shadow:   "0 2px 16px rgba(0,0,0,.07)",
  shadowLg: "0 8px 40px rgba(0,0,0,.13)",
  skBase:   "#EAECEB",
  skShine:  "#F4F5F4",
  glassBg:  "rgba(255,255,255,0.82)",
  glassBorder: "rgba(255,255,255,0.7)",
  overlay:  "rgba(0,0,0,0.5)",
  iconBg:   "#F1F5F9",
  btnBg:    "#F5F3FF",
  btnText:  "#4B5563",
  tagBg:    "#FFFFFF",
  invert:   0,
};

export { PLAN_META, CITY_TZ, FONT_BIZ, EVENT_CATS, EVENT_CATEGORIES, getT };