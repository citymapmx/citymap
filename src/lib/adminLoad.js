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
//
// Y desde el 14 dic 2026 ni siquiera se descargan las tablas que
// ninguna pestaña abierta lee (missingAdminTables): abrir el Admin
// en Inicio cuesta cero consultas; cada pestaña pide las suyas al
// abrirse, una vez por sesión del panel.

// Pestañas eliminadas que redirigen a la que las absorbió (14 dic
// 2026): «📈 Visitas» se fusionó en «📊 Actividad» (visitas arriba,
// negocios abajo). Cualquier enlace interno viejo a "site-analytics"
// sigue funcionando y cae en la sección fusionada.
export function resolveAdminTab(tab) {
  return tab === "site-analytics" ? "activity" : tab;
}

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
  // Actividad fusionada (14 dic 2026): arriba la analítica propia
  // (visitas/búsquedas/salidas, que pide sus filas al montarse y no
  // espera estas tablas) y abajo la actividad de negocios, que lee
  // businesses + analytics de `data`. Nada se descarga hasta entrar
  // a la sección.
  activity: ["businesses", "analytics"],
  analytics: ["businesses", "analytics", "reservations"],
  push: [],
};

// Tablas que faltan por pedir para una pestaña (14 dic 2026,
// rendimiento general): el Admin ya pintaba progresivo (#739),
// pero al abrir seguía DESCARGANDO las 13 tablas (277 KB en el
// cable / 1,66 MB de JSON medidos el 13 dic, más la actividad
// paginada) aunque Inicio no lee ninguna. En gama baja esa oleada
// competía con todo lo demás y dejaba el teléfono pesado un buen
// rato tras cerrar el Admin. Ahora cada pestaña pide solo las
// suyas al abrirse, una vez por sesión del panel; las ya pedidas
// no se repiten al volver a la pestaña. Panel (dashboard) lee la
// actividad COMPLETA (analytics-all): pedir además los 90 días
// era descargar la misma tabla dos veces, así que su hueco de
// "analytics" se cubre con "analytics-all".
export function missingAdminTables(tab, requestedTables) {
  const resolved = resolveAdminTab(tab);
  const needed = ADMIN_TAB_TABLES[resolved];
  if (!needed || needed.length === 0) return [];
  const requested = requestedTables instanceof Set ? requestedTables : new Set(requestedTables || []);
  return needed
    .filter((t) => !requested.has(t))
    .map((t) => (resolved === "dashboard" && t === "analytics" ? "analytics-all" : t));
}

// ¿Ya llegaron todas las tablas que lee esta pestaña? `loadedTables`
// es un Set (o arreglo) de nombres de tabla ya publicados. Una
// pestaña desconocida no se bloquea: mejor pintar que esqueleto eterno.
export function isAdminTabReady(tab, loadedTables) {
  const needed = ADMIN_TAB_TABLES[resolveAdminTab(tab)];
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
