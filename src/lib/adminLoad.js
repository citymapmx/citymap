// Carga progresiva del Admin (13 dic 2026, reporte de Jonathan: «Ya
// entro pero tardó muchísimo» tras el arreglo de sesión #736).
//
// Medido en vivo el 13 dic 2026 (anon, sin la actividad que RLS
// esconde): la oleada inicial del Admin son 13 tablas, 277 KB en el
// cable y 1,66 MB de JSON —negocios 872 filas/114 KB, eventos 626
// filas/108 KB (los partidos de hoy engordaron esta tabla),
// experiencias 483/47 KB— MÁS la actividad de 90 días paginada de
// 1.000 en 1.000 EN SERIE (3.530 filas ya el 24 nov: 4 rondas
// secuenciales, hoy más). Todo eso iba en un solo Promise.all y la
// pantalla no pintaba NADA hasta que llegaba la última tabla, aunque
// la pestaña inicial (Inicio) no lee ni un dato.
//
// Ahora cada tabla se publica en cuanto llega y cada pestaña espera
// solo las suyas: Inicio y Push entran al instante, Negocios en
// cuanto llegan los negocios, y la actividad —la más lenta— solo
// frena Panel/Actividad. La paginación de actividad además pide las
// páginas en paralelo especulativo, como ya hacen los precios del
// carrusel de menús (lib/menuCarousel.js).

// Tablas que lee cada pestaña del Admin. Inicio (welcome) y Push no
// leen datos de `data`: entran sin esperar la oleada.
export const ADMIN_TAB_TABLES = {
  welcome: [],
  dashboard: ["businesses", "events", "analytics", "experiences", "promos", "banners", "cities", "categories"],
  biz: ["businesses", "cities", "categories", "city_categories"],
  pending: ["businesses", "events", "business_claims"],
  media: ["businesses"],
  events: ["events", "businesses", "cities"],
  experiences: ["experiences", "businesses", "cities"],
  promos: ["promos", "businesses"],
  coupons: ["coupons", "businesses"],
  raffles: ["raffles", "businesses"],
  banners: ["banners", "cities"],
  cities: ["cities"],
  categories: ["categories", "cities", "city_categories"],
  reservations: ["reservations", "businesses"],
  activity: ["businesses", "analytics"],
  analytics: ["businesses", "analytics", "reservations"],
  push: [],
};

// ¿Ya llegaron todas las tablas que lee esta pestaña? `loadedTables`
// es un Set (o arreglo) de nombres de tabla ya publicados. Una
// pestaña desconocida no se bloquea: mejor pintar que esqueleto eterno.
export function isAdminTabReady(tab, loadedTables) {
  const needed = ADMIN_TAB_TABLES[tab];
  if (!needed || needed.length === 0) return true;
  const loaded = loadedTables instanceof Set ? loadedTables : new Set(loadedTables || []);
  return needed.every((t) => loaded.has(t));
}

// Páginas de actividad en paralelo especulativo: se piden de a
// `parallelPages` páginas por ronda (offsets 0, 1.000, 2.000, 3.000 a
// la vez) hasta que una venga corta, que marca el final; lo que una
// especulativa posterior trajera se descarta. Pedir páginas de más
// que regresan vacías es barato (sin filas, el servidor no trabaja).
// Un fallo en cualquier página antes del final propaga el error,
// igual que la paginación en serie de antes: la actividad a medias
// no se publica como si fuera el total.
export const ANALYTICS_PARALLEL_PAGES = 4;

export async function fetchAnalyticsPages(getPage, pageSize = 1000, parallelPages = ANALYTICS_PARALLEL_PAGES) {
  const rows = [];
  for (let base = 0; ; base += parallelPages * pageSize) {
    const offsets = Array.from({ length: parallelPages }, (_, i) => base + i * pageSize);
    const pages = await Promise.all(offsets.map((offset) => getPage(offset, pageSize)));
    for (const page of pages) {
      if (!Array.isArray(page)) return rows;
      rows.push(...page);
      if (page.length < pageSize) return rows;
    }
  }
}
