// ─── PLAN CONFIG ──────────────────────────────────────────────────────────────
const PLAN_META = {
  free: { label: "Gratuito", color: "#71717A", bg: "#E4E4E7", max_photos: 3 },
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
// Opción B neutra «Gris suave / Grafito» (15 dic 2026, elección de
// Jonathan en la preview de colores neutros claro/oscuro): valores
// exactos de la preview — claro: fondo #F4F4F5, superficie #FFFFFF,
// texto #18181B, secundario #71717A, borde/chip #E4E4E7, barra
// rgba(255,255,255,0.94); oscuro: fondo #18181B, superficie #27272A,
// texto #FAFAFA, secundario #A1A1AA, borde/chip #3F3F46, barra
// rgba(24,24,27,0.94). La píldora activa de la preview invierte
// texto/fondo (bg = text, color = bg), y eso es lo que hacen
// `green` (primario) y los botones que pintan T.text sobre T.bg.
// Los campos derivados sin equivalente en la preview (iconBg,
// btnBg, tagBg, esqueletos) salen del mismo chip/borde/superficie.
// Rojo y dorado son semánticos (errores, estrellas/planes) y no
// forman parte del esquema neutro.
const getT = dark => dark ? {
  dark: true,
  // ── DARK MODE (grafito) ───────────────────
  green:    "#FAFAFA", // Primario = texto de la preview
  greenL:   "#3F3F46", // Chip de la preview
  greenD:   "#E4E4E7", // Light gray for hover states
  bg:       "#18181B", // Fondo grafito de la preview
  white:    "#27272A", // Superficie de la preview
  text:     "#FAFAFA",
  sub:      "#A1A1AA",
  border:   "#3F3F46",
  red:      "#F07060",
  gold:     "#C9A84C",
  card:     "#27272A",
  surface:  "#27272A",
  shadow:   "0 2px 16px rgba(0,0,0,.20)",
  shadowLg: "0 8px 40px rgba(0,0,0,.35)",
  skBase:   "#27272A",
  skShine:  "#3F3F46",
  glassBg:  "rgba(24,24,27,0.82)", // Cristal grafito: mismo alfa leve de siempre para que la aurora se siga viendo detrás; la barra inferior sí lleva el 0.94 exacto de la preview (BottomNav)
  glassBorder: "#3F3F46",
  overlay:  "rgba(0,0,0,0.8)",
  iconBg:   "#3F3F46",
  btnBg:    "#3F3F46",
  btnText:  "#FAFAFA",
  tagBg:    "#27272A",
  invert:   1, // For filters like invert(1) on dark mode
} : {
  dark: false,
  // ── LIGHT MODE (gris suave) ───────────────
  green:    "#18181B", // Primario = texto de la preview
  greenL:   "#E4E4E7", // Chip de la preview
  greenD:   "#27272A", // Grafito para hover states
  bg:       "#F4F4F5", // Fondo gris suave de la preview
  white:    "#FFFFFF", // Superficie de la preview
  text:     "#18181B",
  sub:      "#71717A",
  border:   "#E4E4E7",
  red:      "#DC2626",
  gold:     "#B8872A",
  card:     "#FFFFFF",
  surface:  "#FFFFFF",
  shadow:   "0 2px 16px rgba(0,0,0,.07)",
  shadowLg: "0 8px 40px rgba(0,0,0,.13)",
  skBase:   "#E4E4E7",
  skShine:  "#F4F4F5",
  glassBg:  "rgba(255,255,255,0.82)", // Cristal claro, alfa leve de siempre; la barra inferior lleva el 0.94 exacto de la preview (BottomNav)
  glassBorder: "#E4E4E7",
  overlay:  "rgba(0,0,0,0.5)",
  iconBg:   "#E4E4E7",
  btnBg:    "#E4E4E7",
  btnText:  "#18181B",
  tagBg:    "#FFFFFF",
  invert:   0,
};

export { PLAN_META, CITY_TZ, FONT_BIZ, EVENT_CATS, EVENT_CATEGORIES, getT };