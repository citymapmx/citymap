// Tarjeta para compartir el negocio (PR #142 v1, PR #143): como la de
// «Qué Plan» — al presionar Compartir se genera una imagen PNG lista para
// Instagram/Facebook con los datos del negocio.
// v1: UN estilo oscuro, dos formatos (Historia IG 1080×1920, Post IG
// 1080×1080). PR #154: tres estilos (Oscura, Editorial y Ficha
// completa) que se eligen en la hoja; el oscuro sigue siendo el
// por defecto. PR #155: la Ficha completa se quita (Jonathan) y quedan
// DOS estilos (Oscura y Editorial), que se cambian con chevrones y
// puntos en vez de botones; la categoría sale de ambas versiones y el
// logo de Editorial va en oscuro (el PNG es blanco y no se veía).
// 25 nov 2026 (Jonathan, PR #469): el Post de negocios TAMBIÉN pasa
// a vertical 1080×1350 — como el de eventos (PR #468) — para que la
// foto se vea mejor. La Historia sigue 1080×1920; los tours siguen
// con su Post cuadrado (EXPERIENCE_SHARE_CARD_FORMATS.post).
//
// PR #143 — POR QUÉ YA NO SE USA html-to-image: la exportación del #142
// salía 100% transparente (0 píxeles opacos, verificado por análisis de
// píxeles en los dos formatos) aunque la vista previa se veía bien. La
// causa: el nodo de exportación vivía fuera de pantalla con
// `position: fixed; left: -10000px` y html-to-image lo clona dentro de un
// SVG <foreignObject> conservando ese estilo, así que la tarjeta quedaba
// pintada 10.000 px a la izquierda del área visible del SVG y el canvas
// capturaba solo píxeles vacíos — con el tamaño correcto, sin error y con
// el aviso «Imagen descargada». Ahora la imagen se dibuja directo en un
// canvas 2D (sin foreignObject, sin clonar el DOM): fondo, foto, logo y
// textos se pintan píxel a píxel, y antes de devolver el blob
// se comprueba que el canvas no esté en blanco (si lo estuviera, se lanza
// error en vez de descargar un PNG vacío).
//
// La vista previa (ShareCardTemplate.jsx) y el PNG comparten UNA sola
// geometría: SHARE_CARD_LAYOUT + computeShareCardLayout. La foto crece
// (flex: 1 en la plantilla, resto del alto en el canvas) y se come el
// espacio libre: nunca queda franja vacía entre el último texto y el pie.
// El logotipo oficial (/logo-brand.png, el mismo del encabezado y del
// splash) va arriba en blanco; la calificación es SOLO la de Google
// (google_ratings_cache, misma fuente que las tarjetas de negocio) con su
// conteo de reseñas; el precio ya no se muestra.
//
// PR #144: el logo circular del negocio (mismo que la ficha, solo para
// planes de pago con logo_url) va centrado a caballo sobre el borde
// inferior de la foto, con anillo blanco; si no hay logo o no carga, la
// tarjeta queda igual que en el #143.
import { Capacitor } from '@capacitor/core';
import qrcode from 'qrcode-generator';
import { CAT_EMOJI, createSlug, getThumbUrl, cleanCityPrefix } from './utils.js';
import { formatReviewCount } from './googleRatings.js';
import { getProductPriceLabel } from './menuPricing.js';
import { sb } from './supabase.js';

export const SHARE_CARD_FORMATS = {
  story: { id: 'story', label: 'Historia IG', width: 1080, height: 1920 },
  // Post VERTICAL 1080×1350 (25 nov 2026, Jonathan, PR #469): sustituye
  // al cuadrado 1080×1080 para que la foto se vea mejor — igual que el
  // Post de eventos (PR #468). La foto crece sola (computeShareCardLayout
  // la estira hasta comerse el espacio libre) en los 7 estilos; el id
  // sigue siendo 'post', así que no cambian la geometría, el sufijo
  // '-post' ni la hoja. Los tours NO usan este formato: tienen el suyo
  // propio (EXPERIENCE_SHARE_CARD_FORMATS.post, cuadrado).
  post: { id: 'post', label: 'Post IG', width: 1080, height: 1350 },
};
export const SHARE_CARD_FORMAT_LIST = [
  SHARE_CARD_FORMATS.story,
  SHARE_CARD_FORMATS.post,
];

// La pila de fuentes resuelve igual que var(--heading) en la app
// (index.css: system-ui, 'Segoe UI', Roboto, sans-serif): el canvas mide
// y dibuja con la misma fuente que la vista previa.
export const SHARE_CARD_FONT_STACK =
  "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
// La app no trae Source Serif 4 (la fuente del nombre en el Collage
// editorial de la demo): el nombre del collage usa la pila serif del
// sistema (Georgia), que es la más cercana disponible sin añadir una
// fuente nueva. Desviación documentada de la demo, no un error.
export const SHARE_CARD_SERIF_STACK = "Georgia, 'Times New Roman', serif";

// Geometría única de la tarjeta, por formato. photoMinH es la altura
// MÍNIMA de la foto: la foto crece desde ahí hasta comerse todo el
// espacio libre de la tarjeta (ver computeShareCardLayout).
// El nombre se corta a 3 líneas como máximo (antes 2, PR #158): con 2,
// un nombre largo se cortaba con «…» en el PNG y en la vista previa el
// DOM lo partía en una 3ª línea visual — el bloque crecía, la foto
// (flex: 1) se acortaba, su borde real subía y el círculo, absoluto
// sobre el borde calculado, tapaba la primera línea (Tangente
// Restaurante Tlaquepaque, Carrito La Paz Tostadas de Atún). photoMinH
// deja hueco para el peor caso (nombre de 3 líneas + línea de
// reseñas+ciudad en 2 líneas) sin comerse el hueco del pie.
export const SHARE_CARD_LAYOUT = {
  story: {
    pad: 64,
    logoH: 76,
    logoGap: 40,
    // photoMinH deja hueco para el peor caso (nombre de 3 líneas +
    // línea de reseñas+ciudad en 2 líneas + categoría, con círculo):
    // con la categoría y el Instagram de la propuesta A corregida
    // (22 nov 2026) el peor caso necesita 844 px de foto, así que el
    // mínimo baja de 900 a 840. 23 nov 2026: el círculo crece a Ø 280
    // (el hueco tras la foto crece 20 px), así que el mínimo baja 20
    // (840 → 820) para que el peor caso siga cabiendo sin comerse el pie.
    photoMinH: 820,
    photoRadius: 40,
    // Círculo del logo del negocio (PR #144; PR #145: más grande, Ø 240
    // con anillo y sombra proporcionales; 23 nov 2026: Ø 280 a petición
    // de Jonathan, «un poco más grande»): mismo estilo que la ficha
    // (DetailView) — blanco, anillo y sombra — centrado a caballo sobre
    // el borde inferior de la foto. bizLogoGap es el hueco entre el
    // círculo y el primer texto.
    bizLogoD: 280,
    bizLogoRing: 8,
    bizLogoGap: 28,
    bizLogoShadowY: 8,
    bizLogoShadowBlur: 20,
    nameSize: 88,
    nameGap: 32,
    nameLineH: 1.12,
    nameMaxLines: 3,
    // Reseñas + ciudad como UNA línea de texto limpio, sin fondo
    // (definición final, 22 nov 2026): «★ 4.2 (2,561) · París», en el
    // color secundario de la paleta. rcGap es el hueco antes de la
    // línea (el mismo que llevaban las píldoras).
    rcSize: 40,
    rcGap: 52,
    // Categoría bajo la línea de reseñas+ciudad (definición final,
    // 22 nov 2026).
    catSize: 45,
    catGap: 28,
    // Instagram del negocio (@handle) bajo la categoría.
    igSize: 30,
    igGap: 18,
    // Web como texto limpio sobre los badges: «🌐 www.citymap.mx»
    // centrada, sin fondo gris (definición final, 22 nov 2026).
    webSize: 30,
    webGap: 16,
    footSize: 44,
    footGap: 60,
    // Oscura con QR del perfil (23 nov 2026): mismo diseño que Clara —
    // hueco entre el texto y el QR, y entre el bloque de información
    // y la línea divisoria horizontal.
    qrGap: 48,
    divGap: 36,
  },
  post: {
    pad: 48,
    logoH: 76,
    logoGap: 36,
    // Peor caso en Post: la foto necesita 213 px, así que el mínimo
    // baja de 280 a 210 (propuesta A corregida, 22 nov 2026).
    photoMinH: 210,
    photoRadius: 32,
    // 23 nov 2026: Ø 220 (era 190), a petición de Jonathan.
    bizLogoD: 220,
    bizLogoRing: 6,
    bizLogoGap: 22,
    bizLogoShadowY: 8,
    bizLogoShadowBlur: 20,
    nameSize: 68,
    nameGap: 20,
    nameLineH: 1.12,
    nameMaxLines: 3,
    rcSize: 34,
    rcGap: 36,
    catSize: 34,
    catGap: 20,
    igSize: 24,
    igGap: 14,
    webSize: 24,
    webGap: 12,
    footSize: 40,
    footGap: 44,
    // Oscura con QR del perfil (23 nov 2026): igual que en Historia.
    qrGap: 36,
    divGap: 28,
  },
};

// ─── Estilos de la tarjeta (PR #154) ───
//
// La tarjeta de negocios ya no tiene un solo estilo: el oscuro «Glass»
// del #142 sigue siendo el por defecto, y se suma la versión clara
// (PR #156: antes se llamaba «Editorial», Jonathan la renombró «Clara»;
// el id interno sigue siendo 'editorial' para no romper nada), fondo
// blanco, tipografía cuidada. PR #160: la clara TAMBIÉN lleva el
// círculo del logo del negocio (misma regla que en Oscura: logo_url +
// plan de pago); antes no lo llevaba por diseño («la limpieza es el
// estilo»), pero Jonathan pidió que Clara también tuviera el logotipo
// del negocio (Vulcanos Chapalita, con logo y plan premium, salía sin
// nada en Clara). El anillo del círculo en Clara es solo blanco
// (ver la paleta: bizLogoRing; Jonathan, 10 nov 2026: el trazo gris
// se veía mal).
// La hoja (ShareCardSheet) deja elegir el estilo junto al formato
// (Historia/Post): la vista previa y el PNG comparten UNA geometría por
// estilo, igual que la tarjeta actual. Sin precio en ningún estilo.
//
// PR #155 (ajustes 6–7): la foto se acorta y la información gana
// presencia (nombre y píldoras más grandes, huecos más generosos) y el
// logotipo oficial crece (logoH mayor en ambos estilos y formatos).
// PR #156: en Post el logo era tan chico (60 px en una vista previa de
// 200 px) que en la versión clara parecía no estar (Jonathan, captura
// de Cristina en Post: el logo SÍ se pintaba, en negro, pero a ~11 px
// no se apreciaba); el logo de Post sube a 76 px, igual que en Historia,
// en ambos estilos, para que tenga presencia real en vista previa y PNG.
export const SHARE_CARD_STYLES = {
  glass: { id: 'glass', label: 'Oscura' },
  editorial: { id: 'editorial', label: 'Clara' },
  // PR #159: dos estilos más, SOLO para negocios con menú (la carta
  // para pedir y el QR del menú). No entran en la lista base: sin menú
  // la hoja sigue con solo Oscura y Clara.
  pedido: { id: 'pedido', label: 'Para pedir' },
  qr: { id: 'qr', label: 'QR del menú' },
  // Estilos con grid (demo `propuestas-de-tarjetas-con-grid`, 10 nov
  // 2026; Jonathan: «Haz las 4»): las fotos del negocio en grid, con
  // círculo de logo más grande y la categoría bajo las píldoras. No
  // entran en la lista base: la hoja los suma SOLO cuando el negocio
  // tiene fotos suficientes (ver SHARE_CARD_GRID_MIN_PHOTOS).
  grid: { id: 'grid', label: 'Grid 2×2' },
  tira: { id: 'tira', label: 'Foto + miniaturas' },
  collage: { id: 'collage', label: 'Collage' },
};
// Mínimo de fotos para ofrecer cada estilo con grid (la demo los
// diseñó así: el Grid 2×2 necesita las 4, la tira 1 grande + hasta 3
// miniaturas, el collage 1 grande + 2 chicas).
export const SHARE_CARD_GRID_MIN_PHOTOS = { grid: 4, tira: 2, collage: 3 };
export const SHARE_CARD_GRID_STYLE_LIST = [
  SHARE_CARD_STYLES.grid,
  SHARE_CARD_STYLES.tira,
  SHARE_CARD_STYLES.collage,
];
// Estilos con grid que un negocio PUEDE llenar con sus fotos, en el
// orden de la demo (Grid 2×2, tira, collage). Con 1 foto o sin fotos,
// ninguno: la hoja ofrece solo Oscura y Clara.
export function shareCardGridStyles(photoCount) {
  const n = Number(photoCount) || 0;
  return SHARE_CARD_GRID_STYLE_LIST.filter(
    (s) => n >= (SHARE_CARD_GRID_MIN_PHOTOS[s.id] || 0),
  );
}
export function shareCardGridStyleAvailable(styleId, photoCount) {
  return shareCardGridStyles(photoCount).some((s) => s.id === styleId);
}
export const SHARE_CARD_STYLE_LIST = [
  SHARE_CARD_STYLES.glass,
  SHARE_CARD_STYLES.editorial,
];
export const SHARE_CARD_MENU_STYLE_LIST = [
  SHARE_CARD_STYLES.glass,
  SHARE_CARD_STYLES.editorial,
  SHARE_CARD_STYLES.pedido,
  SHARE_CARD_STYLES.qr,
];
// PR #162: los 2 estilos de menú, SOLOS, para la hoja del menú
// (/{ciudad}/{slug}/menu): «Para pedir» y «QR del menú». En la ficha
// ya no se ofrecen (Jonathan: «esas dos deben estar en el link del
// menú no en la tarjeta del negocio»); las tarjetas no se borran del
// código, solo cambian de sitio: la ficha vuelve a 2 estilos y la
// página del menú ofrece solo estas 2.
// La hoja usa esta lista: 4 opciones con menú, 2 sin él; en la página
// del menú, solo las 2 de menú (menuOnly).
export const SHARE_CARD_MENU_ONLY_STYLE_LIST = [
  SHARE_CARD_STYLES.pedido,
  SHARE_CARD_STYLES.qr,
];
export function shareCardStyleList(hasMenu, { menuOnly = false } = {}) {
  if (menuOnly) return SHARE_CARD_MENU_ONLY_STYLE_LIST;
  return hasMenu ? SHARE_CARD_MENU_STYLE_LIST : SHARE_CARD_STYLE_LIST;
}
export const SHARE_CARD_DEFAULT_STYLE = 'glass';
export function resolveShareCardStyle(styleId) {
  return SHARE_CARD_STYLES[styleId] || SHARE_CARD_STYLES.glass;
}

// Paleta de cada estilo: la plantilla y el canvas leen los mismos
// colores, así la vista previa y el PNG coinciden.
export const GRID_SHARE_CARD_COLORS = {
  bg: ['#FFFFFF', '#FFFFFF'],
  text: '#141419',
  sub: '#6D6D78',
  logoWhite: false,
  photoBg: '#F0EFEA',
  initial: 'rgba(0,0,0,0.30)',
  // Anillo del círculo del logo del negocio: solo blanco (como en
  // Clara tras el #176). Sin rectángulos grises en la tarjeta
  // (definición final, 22 nov 2026): la línea de reseñas+ciudad es
  // texto limpio en el color secundario.
  bizLogoRing: '#FFFFFF',
};
export const SHARE_CARD_STYLE_COLORS = {
  glass: {
    bg: ['#1B1B1B', '#0B0B0B'],
    text: '#FFFFFF',
    sub: '#A3A3A3',
    logoWhite: true,
    photoBg: '#262626',
    initial: 'rgba(255,255,255,0.35)',
    // Anillo del círculo del logo del negocio: fino y casi invisible
    // sobre fondo oscuro, donde el círculo blanco ya se distingue.
    bizLogoRing: 'rgba(0,0,0,0.06)',
    // Divisorias del diseño con QR del perfil: blanco tenue sobre el
    // fondo oscuro (en Clara es gris claro #E5E7EB).
    divLine: 'rgba(255,255,255,0.22)',
  },
  editorial: {
    bg: ['#FFFFFF', '#FAF9F6'],
    text: '#111111',
    sub: '#6B7280',
    logoWhite: false,
    photoBg: '#F0EFEA',
    initial: 'rgba(0,0,0,0.30)',
    // Anillo del círculo del logo del negocio: solo blanco (Jonathan,
    // 10 nov 2026: el trazo gris se veía mal en Clara). Antes era
    // gris visible #D4D4D8 (PR #160) porque el círculo blanco con su
    // anillo fino casi invisible no se distinguía del fondo.
    bizLogoRing: '#FFFFFF',
    // Divisorias del diseño con QR del perfil: gris claro sobre fondo
    // blanco (en Oscura es blanco tenue).
    divLine: '#E5E7EB',
  },
  // Paleta de los 3 estilos con grid (demo `propuestas-de-tarjetas-con-grid`):
  // fondo blanco, tinta oscura, anillo del círculo SOLO blanco, sin
  // trazo gris (como en Clara tras el #176). La comparten los 3: la
  // diferencia entre ellos es la geometría, no los colores.
  grid: GRID_SHARE_CARD_COLORS,
  tira: GRID_SHARE_CARD_COLORS,
  collage: GRID_SHARE_CARD_COLORS,
  // PR #159: «Para pedir» es oscura como Glass (mismo fondo y textos)
  // más el botón verde de WhatsApp; el QR del menú también es oscuro,
  // con el QR sobre un bloque blanco para que se lea al escanear.
  pedido: {
    bg: ['#1B1B1B', '#0B0B0B'],
    text: '#FFFFFF',
    sub: '#A3A3A3',
    logoWhite: true,
    photoBg: '#262626',
    initial: 'rgba(255,255,255,0.35)',
    orderGreen: '#25D366',
    orderText: '#FFFFFF',
    dishLine: 'rgba(255,255,255,0.22)',
  },
  qr: {
    bg: ['#1B1B1B', '#0B0B0B'],
    text: '#FFFFFF',
    sub: '#A3A3A3',
    logoWhite: true,
    photoBg: '#262626',
    initial: 'rgba(255,255,255,0.35)',
  },
};

// Geometría de la versión clara: los mismos bloques que el estilo
// oscuro (logo, foto, nombre, categoría, pie), con medidas propias y
// CON círculo de logo (PR #160: Jonathan pidió que Clara también
// llevara el logotipo del negocio, con la misma regla que en Oscura —
// logo_url + plan de pago —; antes no lo llevaba por diseño, «la
// limpieza es el estilo», pero Vulcanos Chapalita, con logo y plan
// premium, salía sin nada en Clara). El círculo es el mismo que en
// Oscura (mismo diámetro, a caballo sobre el borde inferior de la
// foto), con anillo solo blanco (ver la paleta: bizLogoRing; el gris
// se quitó a petición de Jonathan). PR #155:
// sin categoría (sale de ambas versiones), foto más corta y
// nombre/píldoras más grandes para que la información tenga más
// presencia; logo más grande (logoH 76/60). PR #156: el logo de Post
// sube a 76 (era 60 y en la vista previa de 200 px no se apreciaba).
// PR #160: photoMinH de Post baja a 300 (era 360) para que el peor
// caso (nombre de 3 líneas + línea de reseñas+ciudad en 2 líneas +
// círculo) no se coma el hueco del pie. Propuesta A corregida
// (22 nov 2026): las píldoras se quedan, la categoría va bajo las
// píldoras y el Instagram bajo la categoría en ambas versiones.
// Definición final (22 nov 2026): las píldoras salen — reseñas+ciudad
// van en una línea de texto limpio, sin fondo gris, y la web vuelve
// en texto limpio sobre los badges.
export const EDITORIAL_SHARE_CARD_LAYOUT = {
  story: {
    pad: 64,
    logoH: 76,
    logoGap: 40,
    // Peor caso en Clara Historia: la foto necesita 880 px, así que
    // el mínimo baja de 950 a 870 (propuesta A corregida, 22 nov 2026).
    // 23 nov 2026: el círculo crece a Ø 280 (el hueco tras la foto
    // crece 20 px), así que el mínimo baja 20 (870 → 850) para que el
    // peor caso siga cabiendo sin comerse el pie.
    photoMinH: 850,
    photoRadius: 32,
    showBizLogo: true,
    // 23 nov 2026: Ø 280 (era 240), a petición de Jonathan.
    bizLogoD: 280,
    bizLogoRing: 8,
    bizLogoGap: 28,
    bizLogoShadowY: 8,
    bizLogoShadowBlur: 20,
    nameSize: 80,
    nameGap: 32,
    nameLineH: 1.15,
    nameMaxLines: 3,
    rcSize: 38,
    rcGap: 52,
    catSize: 40,
    catGap: 28,
    igSize: 28,
    igGap: 18,
    webSize: 28,
    webGap: 16,
    footSize: 44,
    footGap: 60,
    // Clara con QR del perfil (diseño de referencia, 22 nov 2026):
    // hueco entre el texto y el QR, y entre el bloque de información
    // y la línea divisoria horizontal.
    qrGap: 48,
    divGap: 36,
  },
  post: {
    pad: 48,
    logoH: 76,
    logoGap: 36,
    // Peor caso en Clara Post: la foto necesita 243 px, así que el
    // mínimo baja de 300 a 240 (propuesta A corregida, 22 nov 2026).
    photoMinH: 240,
    photoRadius: 28,
    showBizLogo: true,
    // 23 nov 2026: Ø 220 (era 190), a petición de Jonathan.
    bizLogoD: 220,
    bizLogoRing: 6,
    bizLogoGap: 22,
    bizLogoShadowY: 8,
    bizLogoShadowBlur: 20,
    nameSize: 62,
    nameGap: 20,
    nameLineH: 1.15,
    nameMaxLines: 3,
    rcSize: 32,
    rcGap: 36,
    catSize: 30,
    catGap: 20,
    igSize: 22,
    igGap: 14,
    webSize: 22,
    webGap: 12,
    footSize: 40,
    footGap: 44,
    // Clara con QR del perfil (diseño de referencia, 22 nov 2026):
    // hueco entre el texto y el QR, y entre el bloque de información
    // y la línea divisoria horizontal.
    qrGap: 36,
    divGap: 28,
  },
};

// Geometría de los estilos con grid (demo `propuestas-de-tarjetas-con-grid`,
// 10 nov 2026; medidas de la demo en Historia 1080×1920, 1cqw = 10,8 px):
// fondo blanco, logotipo oficial arriba en negro, las fotos en grid, el
// círculo del logo del negocio MÁS GRANDE (Ø 292 Historia / 232 Post, 27cqw
// de la demo, frente a 240/190 de Oscura/Clara) a caballo sobre el borde
// inferior del grid, nombre, línea de reseñas+ciudad en texto limpio y
// la categoría bajo ella, pie solo con los 2 badges y la web en texto
// sobre ellos (definición final, 22 nov 2026). El
// área del grid es el bloque flexible (como la foto en los demás
// estilos): crece hasta comerse el espacio libre, así nunca queda
// franja vacía entre el último texto y el pie.
// `gridAspect` es la proporción ancho/alto de las celdas del Grid 2×2
// (1,14 en la demo); `stripAspect`, la de las miniaturas de la tira
// (cuadradas en Historia, más anchas en Post para que la foto grande
// no se vuelva una franja delgada).
export const GRID_SHARE_CARD_LAYOUT = {
  story: {
    pad: 59,
    logoH: 58,
    logoGap: 24,
    photoMinH: 300,
    photoRadius: 0,
    gridGap: 17,
    gridRadius: 26,
    gridAspect: 1.14,
    showBizLogo: true,
    bizLogoD: 292,
    bizLogoRing: 22,
    bizLogoGap: 24,
    bizLogoShadowY: 12,
    bizLogoShadowBlur: 28,
    nameSize: 99,
    nameGap: 38,
    nameLineH: 1.1,
    nameMaxLines: 3,
    rcSize: 44,
    rcGap: 28,
    catSize: 45,
    catGap: 20,
    igSize: 30,
    igGap: 16,
    webSize: 30,
    webGap: 16,
    footSize: 44,
    footGap: 24,
  },
  post: {
    pad: 48,
    logoH: 48,
    logoGap: 16,
    // Peor caso en Grid Post: la foto necesita 221 px, así que el
    // mínimo baja de 240 a 210 (propuesta A corregida, 22 nov 2026).
    photoMinH: 210,
    photoRadius: 0,
    gridGap: 14,
    gridRadius: 22,
    gridAspect: 1.14,
    showBizLogo: true,
    bizLogoD: 232,
    bizLogoRing: 18,
    bizLogoGap: 20,
    bizLogoShadowY: 10,
    bizLogoShadowBlur: 24,
    nameSize: 72,
    nameGap: 28,
    nameLineH: 1.1,
    nameMaxLines: 3,
    rcSize: 36,
    rcGap: 20,
    catSize: 34,
    catGap: 16,
    igSize: 24,
    igGap: 12,
    webSize: 24,
    webGap: 12,
    footSize: 40,
    footGap: 20,
  },
};

// Geometría de «Foto grande + tira de miniaturas»: 1 foto grande arriba
// y tira de 3 miniaturas debajo (o las que haya: 1 grande + hasta 3).
// Misma base que el Grid 2×2 (logo, círculo, nombre, categoría,
// pie); `bigRadius` es el radio de la foto grande,
// `stripRadius` y `stripAspect` los de las miniaturas. photoMinH es la
// tira completa (miniaturas + hueco + foto grande mínima).
export const TIRA_SHARE_CARD_LAYOUT = {
  story: {
    ...GRID_SHARE_CARD_LAYOUT.story,
    photoMinH: 626,
    bigRadius: 28,
    stripRadius: 24,
    stripAspect: 1,
    bigMinH: 300,
  },
  post: {
    ...GRID_SHARE_CARD_LAYOUT.post,
    photoMinH: 387,
    bigRadius: 24,
    stripRadius: 20,
    stripAspect: 1.8,
    bigMinH: 200,
  },
};

// Geometría del «Collage editorial»: foto grande a sangre arriba (el
// hero, flexible, con el logotipo oficial blanco superpuesto arriba a
// la izquierda), círculo del logo alineado a la IZQUIERDA a caballo
// sobre el borde inferior del hero, y banda blanca con kicker
// («RESTAURANTES · ZAPOPAN»), nombre en serif, calificación como texto
// plano (no pastilla) y dúo de 2 fotos chicas. Sin píldoras ni precio.
// El hero es el bloque flexible: crece hasta comerse el espacio libre.
export const COLLAGE_SHARE_CARD_LAYOUT = {
  story: {
    pad: 59,
    logoH: 56,
    logoOverlayX: 49,
    logoOverlayY: 49,
    heroMinH: 600,
    showBizLogo: true,
    bizLogoD: 292,
    bizLogoRing: 22,
    bizLogoGap: 24,
    bizLogoShadowY: 12,
    bizLogoShadowBlur: 28,
    bandPad: 43,
    kickerSize: 38,
    nameSize: 135,
    nameGap: 35,
    nameLineH: 1,
    nameMaxLines: 2,
    ratingSize: 50,
    ratingGap: 35,
    duoGap: 22,
    duoRadius: 24,
    duoAspect: 1.55,
    // Instagram del negocio (@handle) bajo la calificación, antes del dúo.
    igSize: 34,
    igGap: 20,
    // Web como texto limpio sobre los badges (definición final, 22 nov 2026).
    webSize: 34,
    webGap: 16,
    footSize: 44,
    footGap: 24,
  },
  post: {
    pad: 48,
    logoH: 48,
    logoOverlayX: 40,
    logoOverlayY: 40,
    heroMinH: 300,
    showBizLogo: true,
    bizLogoD: 232,
    bizLogoRing: 18,
    bizLogoGap: 20,
    bizLogoShadowY: 10,
    bizLogoShadowBlur: 24,
    bandPad: 35,
    kickerSize: 30,
    nameSize: 96,
    nameGap: 28,
    nameLineH: 1,
    nameMaxLines: 2,
    ratingSize: 38,
    ratingGap: 28,
    duoGap: 18,
    duoRadius: 20,
    duoAspect: 2.2,
    igSize: 28,
    igGap: 16,
    webSize: 28,
    webGap: 12,
    footSize: 40,
    footGap: 20,
  },
};

// Geometría de «Para pedir» (PR #159, propuesta 1 «La carta» de la
// demo): tarjeta oscura con la foto, el nombre completo, 3 platillos
// del menú con su precio, la línea de horario y un botón verde de
// «Hacer pedido». SIN píldoras (nada de etiqueta de ciudad, por
// decisión de Jonathan) y SIN círculo de logo (showBizLogo: false):
// el nombre va en su propio bloque y nada lo tapa (regla tras la
// queja de Tangente). La foto es más corta que en Oscura porque los
// platillos y el botón ocupan su sitio; sigue llenando su franja.
export const PEDIDO_SHARE_CARD_LAYOUT = {
  story: {
    pad: 64,
    logoH: 76,
    logoGap: 40,
    photoMinH: 560,
    photoRadius: 40,
    showBizLogo: false,
    nameSize: 80,
    nameGap: 28,
    nameLineH: 1.12,
    nameMaxLines: 3,
    dishSize: 40,
    dishRowH: 72,
    dishGap: 18,
    dishLineH: 1,
    hoursSize: 36,
    hoursGap: 28,
    buttonH: 104,
    buttonSize: 40,
    buttonGap: 32,
    buttonRadius: 52,
    // Web como texto limpio sobre los badges (definición final, 22 nov 2026).
    webSize: 30,
    webGap: 16,
    footSize: 44,
    footGap: 48,
  },
  post: {
    pad: 48,
    logoH: 76,
    logoGap: 36,
    photoMinH: 220,
    photoRadius: 28,
    showBizLogo: false,
    nameSize: 60,
    nameGap: 20,
    nameLineH: 1.12,
    nameMaxLines: 3,
    dishSize: 30,
    dishRowH: 54,
    dishGap: 14,
    dishLineH: 1,
    hoursSize: 28,
    hoursGap: 20,
    buttonH: 78,
    buttonSize: 30,
    buttonGap: 24,
    buttonRadius: 39,
    webSize: 24,
    webGap: 12,
    footSize: 40,
    footGap: 36,
  },
};

// Geometría del QR del menú (PR #159): tarjeta oscura sin foto ni
// píldoras — el contenido es el QR grande sobre un bloque blanco
// (contraste alto + zona de silencio), el nombre completo arriba y
// «Escanea para ver el menú» debajo. El bloque del QR es flexible
// (como la foto en los demás estilos) y el cuadrado blanco va
// centrado en su franja, así nunca queda hueco vacío.
export const QR_SHARE_CARD_LAYOUT = {
  story: {
    pad: 64,
    logoH: 76,
    logoGap: 40,
    showBizLogo: false,
    nameSize: 80,
    nameGap: 32,
    nameLineH: 1.12,
    nameMaxLines: 3,
    qrPad: 48,
    qrRadius: 40,
    ctaSize: 40,
    ctaGap: 28,
    // Web como texto limpio sobre los badges (definición final, 22 nov 2026).
    webSize: 30,
    webGap: 16,
    footSize: 44,
    footGap: 48,
  },
  post: {
    pad: 48,
    logoH: 76,
    logoGap: 36,
    showBizLogo: false,
    nameSize: 60,
    nameGap: 20,
    nameLineH: 1.12,
    nameMaxLines: 3,
    qrPad: 36,
    qrRadius: 28,
    ctaSize: 30,
    ctaGap: 20,
    webSize: 24,
    webGap: 12,
    footSize: 40,
    footGap: 36,
  },
};

// Las tablas van ANTES del registro (las const no se pueden leer
// antes de su declaración: TDZ, la lección del PR #136/#137).
export const SHARE_CARD_STYLE_LAYOUTS = {
  glass: SHARE_CARD_LAYOUT,
  editorial: EDITORIAL_SHARE_CARD_LAYOUT,
  grid: GRID_SHARE_CARD_LAYOUT,
  tira: TIRA_SHARE_CARD_LAYOUT,
  collage: COLLAGE_SHARE_CARD_LAYOUT,
  pedido: PEDIDO_SHARE_CARD_LAYOUT,
  qr: QR_SHARE_CARD_LAYOUT,
};

// La tabla de medidas de un estilo y formato (la plantilla la usa para
// no duplicar números).
export function shareCardLayoutTable(styleId, formatId) {
  const style = resolveShareCardStyle(styleId);
  const table = SHARE_CARD_STYLE_LAYOUTS[style.id] || SHARE_CARD_LAYOUT;
  return table[formatId] || table.story;
}

// El círculo del logo del negocio (propuesta A, 22 nov 2026,
// Jonathan): el logo_url del negocio; sin logo, su primera foto de
// la galería recortada en círculo (bizLogoCover); sin fotos, sin
// círculo. Ya NO exige plan de pago: antes solo lo tenían
// premium/pro/destacado con logo_url (regla de la ficha, para no
// regalar un beneficio de plan); el diseño nuevo pone el círculo
// para todos los negocios con logo o foto.

// Datos que lleva la tarjeta. La calificación es SOLO la de Google: si
// Etiqueta de la categoría para la tarjeta («restaurantes» →
// «Restaurantes»): la base guarda la categoría en minúsculas y la
// demo la muestra capitalizada (y en mayúsculas en el kicker del
// collage, con toUpperCase()). Las de la familia café llevan tilde
// («cafeterias» → «Cafeterías», «cafe» → «Café»): la base las guarda
// sin acento y capitalizar la primera letra no basta. Sin entrada en
// el mapa, se capitaliza la primera letra.
const SHARE_CARD_CATEGORY_LABELS = {
  cafeterias: 'Cafeterías',
  cafeteria: 'Cafetería',
  cafe: 'Café',
};
export function formatShareCardCategory(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  return SHARE_CARD_CATEGORY_LABELS[s.toLowerCase()] || s.charAt(0).toUpperCase() + s.slice(1);
}

// Emoji de la categoría para la fila «categoría | Instagram» de la
// tarjeta Clara con QR (diseño de referencia, 22 nov 2026): el de
// CAT_EMOJI, con «cafeterias» como alias de «cafe» (la categoría real
// en base es «cafeterias», no «cafe»). Sin emoji para la categoría, la
// fila sale solo con el texto. No se toca CAT_EMOJI: el alias vive
// solo aquí, para no cambiar los pines del mapa.
const SHARE_CARD_CATEGORY_EMOJI_ALIAS = { cafeterias: 'cafe' };
export function shareCardCategoryEmoji(raw) {
  const key = String(raw || '').trim().toLowerCase();
  if (!key) return null;
  return CAT_EMOJI[key] || CAT_EMOJI[SHARE_CARD_CATEGORY_EMOJI_ALIAS[key]] || null;
}

// Instagram del negocio para la tarjeta («Cafebelloy»,
// «@cafebelloy» o «https://instagram.com/cafebelloy» → «cafebelloy»,
// en minúsculas como lo muestra Instagram). Vive en
// `social_links.instagram` (la columna `instagram` está vacía en
// todos los negocios); sin dato, null y la línea no sale.
export function formatShareCardInstagram(raw) {
  let s = String(raw || '').trim();
  s = s.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '');
  s = s.replace(/^@/, '').split(/[/?#]/)[0].trim().toLowerCase();
  return s || null;
}

// displayRating no trae dato vigente de google_ratings_cache (source
// 'google'), no hay línea de calificación — la interna de CityMap no
// se muestra en la tarjeta y ningún número se inventa. El precio se
// conserva como dato pero la tarjeta ya no lo muestra (PR #143).
// PR #155: sin categoría (sale de ambas versiones) y sin los datos de
// la Ficha (horario, dirección, WhatsApp), que se fue con ese estilo.
// Definición final (22 nov 2026): reseñas+ciudad van en UNA línea de
// texto limpio bajo el nombre («★ 4.2 (2,561) · París», sin fondo
// gris), la categoría bajo ella y el Instagram bajo la categoría; el
// collage lleva la categoría en el kicker y la calificación como
// texto plano.
export function buildShareCardData(biz, { disp = null, cityName = '' } = {}) {
  const photoUrl =
    biz?.photos?.find((p) => p?.url)?.url || biz?.banner_url || biz?.logo_url || null;
  // Las fotos para los estilos con grid: hasta 4, en el orden de la
  // ficha (biz.photos). Sin fotos, []: la hoja no ofrece esos estilos
  // (ver shareCardGridStyles). El banner/logo no cuentan: el grid
  // necesita fotos reales del negocio, no la portada ni el logo.
  const photoUrls = (Array.isArray(biz?.photos) ? biz.photos : [])
    .map((p) => p?.url)
    .filter((u) => typeof u === 'string' && u.trim() !== '')
    .slice(0, 4);
  const google =
    disp?.source === 'google' && typeof disp?.rating === 'number';
  const logoUrl =
    typeof biz?.logo_url === 'string' && biz.logo_url.trim() !== ''
      ? biz.logo_url.trim()
      : null;
  const firstPhotoUrl = photoUrls[0] || null;
  return {
    photoUrl,
    photoUrls,
    category: formatShareCardCategory(biz?.category || biz?.type),
    categoryEmoji: shareCardCategoryEmoji(biz?.category || biz?.type),
    bizLogoUrl: logoUrl || firstPhotoUrl,
    // Sin logo_url, el círculo lleva la primera foto recortada
    // (cover), no el logo completo (contain): ver drawShareCardCanvas.
    bizLogoCover: !logoUrl && !!firstPhotoUrl,
    name: biz?.name || '',
    rating: google ? disp.rating : null,
    reviewCount: google ? disp.count || 0 : 0,
    cityName: (cityName || '').trim(),
    instagram: formatShareCardInstagram(
      biz?.instagram || biz?.social_links?.instagram,
    ),
    price:
      typeof biz?.price === 'string' && biz.price.trim() ? biz.price.trim() : null,
  };
}

export function shareCardFileName(biz) {
  return `citymap-${createSlug(biz?.name || 'negocio')}.png`;
}

// ─── Tarjetas de menú (PR #159: «Para pedir» y QR del menú) ───
//
// Datos que llevan esas dos tarjetas, encima de los de
// buildShareCardData: los primeros 3 platillos del menú con su precio,
// la línea de horario, el enlace de WhatsApp para pedir y la URL del
// menú (para el QR). Sin menú no hay datos: la hoja ni siquiera ofrece
// estos estilos.
// El horario es el de HOY del negocio (su `schedule`, la misma fuente
// que la ficha con getSmartScheduleInfo): «Hoy 11:00 a. m. – 10:00 p.
// m.», nunca solo la hora de apertura. Sin horario no se pinta la
// línea, nunca se inventa uno.
export function buildMenuShareCardData(
  biz,
  { disp = null, cityName = '', menuItems = [], hoursLine = null, whatsappUrl = null, menuUrl = null, qrDataUrl = null, profileQrDataUrl = null } = {},
) {
  return {
    ...buildShareCardData(biz, { disp, cityName }),
    menuItems: Array.isArray(menuItems) ? menuItems.slice(0, 3) : [],
    hoursLine: hoursLine || null,
    whatsappUrl: whatsappUrl || null,
    menuUrl: menuUrl || null,
    qrDataUrl: qrDataUrl || null,
    // QR del perfil (Clara con QR, 22 nov 2026): la URL de la ficha;
    // campo aparte del QR del menú.
    profileQrDataUrl: profileQrDataUrl || null,
  };
}

// «11:00am» → «11:00 a. m.» (12 h, como las horas de los eventos).
export function formatOrderTime(s) {
  const m = String(s || '')
    .trim()
    .match(/(\d{1,2})(?:\s*:\s*(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?/i);
  if (!m) return null;
  let hh = parseInt(m[1], 10);
  const mm = parseInt(m[2] || '0', 10);
  const p = (m[3] || '').replace(/\./g, '').toLowerCase();
  if (p === 'pm' && hh !== 12) hh += 12;
  if (p === 'am' && hh === 12) hh = 0;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  const h12 = hh % 12 || 12;
  const ampm = hh >= 12 ? 'p. m.' : 'a. m.';
  return `${h12}:${String(mm).padStart(2, '0')} ${ampm}`;
}

function orderWeekdayKey(tz) {
  try {
    const wd = new Intl.DateTimeFormat('en-US', {
      timeZone: tz || 'America/Mexico_City',
      weekday: 'short',
    }).format(new Date());
    return (
      { Sun: 'dom', Mon: 'lun', Tue: 'mar', Wed: 'mie', Thu: 'jue', Fri: 'vie', Sat: 'sab' }[wd] ||
      'lun'
    );
  } catch {
    return ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'][new Date().getDay()];
  }
}

// La línea de horario de hoy para la tarjeta «Para pedir»: el rango
// completo de hoy («Hoy 11:00 a. m. – 10:00 p. m.»), «Abierto 24/7»,
// «Cerrado hoy», o null si el negocio no tiene horario.
export function orderHoursLine(biz, tz) {
  const sch = biz?.schedule;
  if (!sch || typeof sch !== 'object' || Object.keys(sch).length === 0) return null;
  if (sch.type === 'none') return null;
  if (sch.type === 'always_open') return 'Abierto 24/7';
  const raw = sch[orderWeekdayKey(tz)];
  if (!raw || /cerrado/i.test(String(raw))) return 'Cerrado hoy';
  const first = String(raw)
    .split(/,|\n/)
    .map((s) => s.trim())
    .filter(Boolean)[0];
  if (!first) return null;
  const segs = first.split(/\s*[-–]\s*|\s+a\s+/i).map((s) => s.trim());
  if (segs.length < 2) return null;
  const open = formatOrderTime(segs[0]);
  const close = formatOrderTime(segs[1]);
  if (!open || !close) return null;
  return `Hoy ${open} – ${close}`;
}

// Enlace de WhatsApp para pedir: el mismo número que usa la ficha
// (whatsapp o teléfono, como goWhatsApp en App.jsx), con el 52 de
// México si falta (como el carrito en CartDrawer) y un mensaje
// prellenado de pedido. Sin número, null: el botón lleva al menú.
export function orderWhatsappUrl(biz) {
  const digits = String(biz?.whatsapp || biz?.phone || '').replace(/\D/g, '');
  if (!digits) return null;
  const num = digits.startsWith('52') ? digits : `52${digits}`;
  const text = encodeURIComponent(`Hola ${biz?.name || ''}, quiero hacer un pedido.`.trim());
  return `https://wa.me/${num}?text=${text}`;
}

// URL del menú del negocio: la misma que abre el menú en la ficha
// (`/${ciudad}/${slug}/menu`, como el botón «VER MENÚ» de DetailView
// y el compartir de BusinessStore). Nunca se inventa: sin ciudad o
// sin slug, null.
export function buildMenuShareUrl(biz) {
  const city = biz?.city_slug || '';
  const slug = cleanCityPrefix(biz?.slug || biz?.id || '', city);
  if (!city || !slug) return null;
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://citymap.mx';
  return `${origin}/${city}/${slug}/menu`;
}

// Platillos del menú, en el orden de la ficha (categorías por
// sort_order, productos por sort_order): solo disponibles y solo con
// precio válido (el precio es el de la ficha, getProductPriceLabel:
// «$70» o «Desde: $70»). Sin precio no se muestra el platillo.
export function flattenMenuProducts(categories) {
  const out = [];
  const cats = [...(Array.isArray(categories) ? categories : [])].sort(
    (a, b) => (a?.sort_order || 0) - (b?.sort_order || 0),
  );
  for (const cat of cats) {
    const products = [...(cat?.store_products || [])].sort(
      (a, b) => (a?.sort_order || 0) - (b?.sort_order || 0),
    );
    for (const p of products) {
      if (!p?.is_available) continue;
      const label = getProductPriceLabel(p);
      if (!label) continue;
      out.push({ name: String(p?.name || '').trim(), priceLabel: label });
    }
  }
  return out;
}

// La misma consulta que BusinessStore para cargar el menú del
// negocio. Si falla o no hay platillos con precio, []: la hoja no
// ofrece las tarjetas de menú (nunca rota).
export async function loadMenuItems(bizId) {
  if (!bizId) return [];
  try {
    const cats = await sb.get(
      'store_categories',
      `?business_id=eq.${bizId}&select=id,name,sort_order,store_products(id,name,price,is_available,sort_order,store_product_options(id,name,type,is_required,store_option_values(id,label,extra_price)))&order=sort_order.asc`,
    );
    return flattenMenuProducts(cats);
  } catch {
    return [];
  }
}

// QR del menú, generado en el cliente (qrcode-generator, la misma
// librería que ya trae react-qr-code): nivel M, margen de 4 módulos
// de zona de silencio. La imagen sale a ~700–850 px, nítida para el
// bloque del QR en la tarjeta. Se cachea por URL: la misma URL da el
// mismo QR en la vista previa y en el PNG.
const _menuQrCache = new Map();
export function generateMenuQrDataUrl(url) {
  if (!url) return null;
  if (_menuQrCache.has(url)) return _menuQrCache.get(url);
  try {
    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    const dataUrl = qr.createDataURL(16, 4);
    _menuQrCache.set(url, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}

// ¿Corre dentro de la app nativa? En la WebView Android
// navigator.canShare({files}) es false y <a download> se traga en
// silencio, así que compartir va por plugins nativos.
export function isNativeApp() {
  try { return Capacitor.isNativePlatform(); } catch { return false; }
}

// ¿Puede compartir archivos con el menú del sistema? En la app nativa
// siempre: va por @capacitor/share. En web se comprueba con un archivo
// vacío; si algo falla, se asume que no y se descarga el PNG.
export function canShareImageFiles() {
  if (isNativeApp()) return true;
  try {
    if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function') return false;
    return navigator.canShare({
      files: [new File([], 'citymap.png', { type: 'image/png' })],
    });
  } catch {
    return false;
  }
}

// ¿Se puede leer la foto con CORS? Las fotos vienen de Supabase Storage
// y Cloudinary y ambas responden Access-Control-Allow-Origin: * (verificado
// con curl el 10 nov 2026), así que el fetch con CORS funciona. Si una foto
// vive en otro lado sin CORS, el fetch falla y la tarjeta se genera sin
// foto (nunca rota).
export async function isPhotoFetchable(photoUrl) {
  if (!photoUrl) return false;
  try {
    const res = await fetch(photoUrl, { mode: 'cors', cache: 'force-cache' });
    return res.ok;
  } catch {
    return false;
  }
}

// ─── Medición de texto (misma fuente en la vista previa y en canvas) ───

let _measureCtx = null;
export function measureShareCardText(text, size, weight = 700, fontStack = SHARE_CARD_FONT_STACK) {
  const font = `${weight} ${size}px ${fontStack}`;
  if (typeof document === 'undefined') {
    return String(text).length * size * 0.55;
  }
  if (!_measureCtx) {
    const c = document.createElement('canvas');
    _measureCtx = c.getContext('2d');
  }
  if (!_measureCtx) return String(text).length * size * 0.55;
  _measureCtx.font = font;
  return _measureCtx.measureText(text).width;
}

// Texto cortado a N líneas como máximo, con puntos suspensivos si sobra
// (el nombre de la tarjeta usa lo mismo). `fontStack` es la pila de
// fuentes para medir (el nombre del Collage editorial se mide en serif).
export function wrapShareCardText(text, maxW, size, maxLines, weight = 700, fontStack = SHARE_CARD_FONT_STACK) {
  const words = String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let i = 0;
  while (i < words.length && lines.length < maxLines) {
    const isLast = lines.length === maxLines - 1;
    let line = words[i];
    i += 1;
    while (i < words.length) {
      const test = `${line} ${words[i]}`;
      if (measureShareCardText(test, size, weight, fontStack) > maxW) break;
      line = test;
      i += 1;
    }
    // Una palabra sola más ancha que la tarjeta, o palabras que sobran
    // en la última línea: se recorta con puntos suspensivos, SIEMPRE en
    // límite de palabra (nunca «famos…»): se quitan palabras enteras
    // del final hasta que quepa con «…». Solo si la línea es una sola
    // palabra más ancha que la tarjeta (no hay límite de palabra
    // posible) se recorta por caracteres, como antes.
    if (
      measureShareCardText(line, size, weight, fontStack) > maxW ||
      (isLast && i < words.length)
    ) {
      const parts = line.split(' ');
      while (
        parts.length > 1 &&
        measureShareCardText(`${parts.join(' ')}…`, size, weight, fontStack) > maxW
      ) {
        parts.pop();
      }
      let t = parts.join(' ');
      while (
        t.length > 1 &&
        measureShareCardText(`${t}…`, size, weight, fontStack) > maxW
      ) {
        t = t.slice(0, -1).trimEnd();
      }
      line = `${t}…`;
    }
    lines.push(line);
  }
  return lines;
}

// Nombre cortado a 3 líneas como máximo, con puntos suspensivos si sobra.
export function wrapShareCardName(name, maxW, L) {
  return wrapShareCardText(name, maxW, L.nameSize, L.nameMaxLines, 800);
}

// ─── Geometría (vista previa y canvas dibujan lo mismo) ───

// Reseñas + ciudad como UNA línea de texto limpio, sin fondo
// (definición final, 22 nov 2026): «★ 4.2 (2,561) · París», en el
// color secundario de la paleta. Sin rating, solo la ciudad; sin
// ciudad, solo la calificación; sin ninguno, no hay línea. Se corta
// a 2 líneas como máximo: una ciudad larga cabe en 2, y con 1 línea
// se cortaría con «…» (San Pedro Garza García, Nuevo León).
function shareCardRatingCityLines(data, maxW, L) {
  const parts = [];
  if (typeof data?.rating === 'number' && data.rating > 0) {
    parts.push(`★ ${data.rating.toFixed(1)} (${formatReviewCount(data.reviewCount || 0)})`);
  }
  if (data?.cityName) parts.push(data.cityName);
  if (!parts.length) return [];
  return wrapShareCardText(parts.join(' · '), maxW, L.rcSize, 2, 700);
}

// Texto recortado a una línea con puntos suspensivos (el nombre del
// platillo en «Para pedir»: el precio va a la derecha y el nombre no
// puede invadirlo).
export function truncateShareCardText(text, maxW, size, weight = 700) {
  const t = String(text || '').trim();
  if (!t || measureShareCardText(t, size, weight) <= maxW) return t;
  let out = t;
  while (out.length > 1 && measureShareCardText(`${out}…`, size, weight) > maxW) {
    out = out.slice(0, -1).trimEnd();
  }
  return `${out}…`;
}

// Geometría del «Collage editorial» (demo `propuestas-de-tarjetas-con-grid`):
// el hero a sangre arriba es el bloque flexible; debajo, la banda blanca
// con kicker («RESTAURANTES · ZAPOPAN»), nombre en serif, calificación
// como texto plano y dúo de 2 fotos chicas. El círculo del logo va
// alineado a la IZQUIERDA (no centrado) a caballo sobre el borde inferior
// del hero, y el logotipo oficial va superpuesto sobre el hero (blanco,
// arriba a la izquierda), no en su fila centrada de arriba. Sin
// píldoras ni precio. Las `y` de kicker, nombre y calificación son el
// CENTRO vertical del texto (el canvas dibuja con textBaseline 'middle').
function computeCollageShareCardLayout(data, format, L) {
  const f = format;
  const W = f.width;
  const H = f.height;
  const maxW = W - L.pad * 2;

  const hasBizLogo = !!data?.bizLogoUrl && L.showBizLogo !== false;
  const circleD = L.bizLogoD;

  // Kicker: «RESTAURANTES · ZAPOPAN» (categoría y ciudad en mayúsculas).
  const kickerText = [data?.category, data?.cityName]
    .map((s) => String(s || '').trim().toUpperCase())
    .filter(Boolean)
    .join(' · ');
  const kickerH = kickerText ? L.kickerSize * 1.2 : 0;

  // Nombre en serif (Source Serif 4 de la demo → Georgia, ver
  // SHARE_CARD_SERIF_STACK): se mide con la pila serif, no con la de
  // siempre, para que el corte coincida con el dibujo.
  const nameLines = wrapShareCardText(
    data?.name,
    maxW,
    L.nameSize,
    L.nameMaxLines,
    900,
    SHARE_CARD_SERIF_STACK,
  );
  const nameBlockH = nameLines.length * L.nameSize * L.nameLineH;

  // Calificación como texto plano (no pastilla): «★ 4.3 (1,853 reseñas
  // en Google)». Solo si hay dato de Google.
  const hasRating = typeof data?.rating === 'number' && data.rating > 0;
  const ratingH = hasRating ? L.ratingSize * 1.2 : 0;

  // Instagram del negocio (@handle) bajo la calificación, antes del
  // dúo (propuesta A corregida, 22 nov 2026).
  const hasInstagram = !!data?.instagram;
  const igH = hasInstagram ? L.igSize * 1.2 : 0;

  // Dúo: 2 fotos chicas (la 2ª y la 3ª de la galería).
  const duoW = (maxW - L.duoGap) / 2;
  const duoH = duoW / L.duoAspect;

  // Alto de la banda bajo el hero: el hero es lo que sobra.
  let bandH = (hasBizLogo ? circleD / 2 : 0) + L.bandPad;
  if (kickerText) bandH += kickerH + L.nameGap;
  if (nameLines.length) bandH += nameBlockH + L.ratingGap;
  if (hasRating) bandH += ratingH + (hasInstagram ? L.igGap : L.duoGap);
  if (hasInstagram) bandH += igH + L.duoGap;
  // Web como texto limpio sobre los badges (definición final, 22 nov
  // 2026): tras el dúo, con el hueco del pie antes y webGap después.
  bandH += duoH + L.footGap + L.webSize * 1.2 + L.webGap + L.footSize + L.pad;
  const heroH = Math.max(L.heroMinH, H - bandH);
  const hero = { x: 0, y: 0, w: W, h: heroH, radius: 0 };
  const heroBottom = heroH;

  const logoW = Math.round(L.logoH * (400 / 120));
  const logoOverlay = { x: L.logoOverlayX, y: L.logoOverlayY, w: logoW, h: L.logoH };

  const bizLogo = hasBizLogo
    ? {
        x: L.pad,
        y: Math.round(heroBottom - circleD / 2),
        d: circleD,
        ring: L.bizLogoRing,
      }
    : null;

  const footer = { y: H - L.pad - L.footSize / 2, size: L.footSize };
  // Pie solo con los 2 badges: en negocios la web ya no va como
  // píldora en la fila, sino como línea de texto limpio sobre los
  // badges (definición final, 22 nov 2026).
  const footerRow = computeShareCardFooterRow({
    centerX: W / 2,
    maxW,
    y: footer.y,
    height: L.footSize,
    includeWeb: false,
  });

  let y = heroBottom + (hasBizLogo ? circleD / 2 : 0) + L.bandPad;
  let kicker = null;
  if (kickerText) {
    kicker = { text: kickerText, x: L.pad, y: y + kickerH / 2, size: L.kickerSize };
    y += kickerH + L.nameGap;
  }
  let nameBox = null;
  if (nameLines.length) {
    nameBox = {
      lines: nameLines,
      x: L.pad,
      y: y + (L.nameSize * L.nameLineH) / 2,
      size: L.nameSize,
      lineH: L.nameSize * L.nameLineH,
      align: 'left',
      serif: true,
    };
    y += nameBlockH + L.ratingGap;
  }
  let ratingLine = null;
  if (hasRating) {
    ratingLine = {
      rating: data.rating,
      reviewCount: data.reviewCount || 0,
      x: L.pad,
      y: y + ratingH / 2,
      size: L.ratingSize,
    };
    y += ratingH + (hasInstagram ? L.igGap : L.duoGap);
  }
  let instagramBox = null;
  if (hasInstagram) {
    instagramBox = {
      text: `@${data.instagram}`,
      x: L.pad,
      y: y + igH / 2,
      size: L.igSize,
    };
    y += igH + L.duoGap;
  }
  const urls = (data?.photoUrls || []).slice(0, 3);
  const duo = [1, 2].map((photoIndex) => ({
    x: L.pad + (photoIndex - 1) * (duoW + L.duoGap),
    y,
    w: duoW,
    h: duoH,
    radius: L.duoRadius,
    photoIndex,
    photoUrl: urls[photoIndex] || null,
  }));

  // Web como texto limpio, centrada sobre los badges (definición
  // final, 22 nov 2026).
  y += duoH + L.footGap;
  const webBox = {
    text: SHARE_CARD_FOOTER_WEB_TEXT,
    x: W / 2,
    y: y + (L.webSize * 1.2) / 2,
    size: L.webSize,
  };
  y += L.webSize * 1.2 + L.webGap;

  return {
    style: 'collage',
    format: f,
    L,
    width: W,
    height: H,
    logo: null,
    logoOverlay,
    photo: null,
    hero,
    bizLogo,
    firstGap: null,
    name: nameBox,
    kicker,
    ratingLine,
    duo,
    gridCells: null,
    category: null,
    instagram: instagramBox,
    web: webBox,
    dishes: [],
    hours: null,
    orderButton: null,
    qr: null,
    footer,
    footerRow,
  };
}

// ─── Pie con las 3 opciones en una fila (22 nov 2026, Jonathan) ───
//
// El pie de las tarjetas ya no es una línea de texto («Descúbrelo en
// www.citymap.mx»): abajo quedan las 3 opciones en una fila, en
// botones compactos — el enlace a la web + el badge de App Store +
// el badge de Google Play. Los badges son los oficiales del sitio
// (public/badges/, los mismos de AppDownloadBadges, PR #406), así que
// no se añade ningún asset nuevo. La geometría
// (computeShareCardFooterRow) la comparten la vista previa y el canvas
// de los 3 tipos de tarjeta (negocios, eventos y tours), y el dibujo
// (drawShareCardFooterRow) es el mismo para todos: lo que se ve es lo
// que se descarga. `footSize` de las tablas ya es la ALTURA de esta
// fila (44 en Historia, 40 en Post), no el tamaño de un texto.
export const SHARE_CARD_FOOTER_BADGE_ASPECTS = {
  appStore: 119.66407 / 40,
  googlePlay: 180 / 53.333,
};
export const SHARE_CARD_FOOTER_ROW_GAP = 16;
export const SHARE_CARD_FOOTER_WEB_TEXT = '🌐 www.citymap.mx';

// Geometría de la fila del pie: los botones centrados en la región
// (centerX, maxW), con altura `height` (los badges miden lo mismo de
// alto que la píldora web). Si no caben en maxW, todo se achica en
// proporción (la columna de información del Grid horizontal es
// estrecha). `pill` son los colores de la píldora web (los de la
// paleta de cada tarjeta). La `y` es el CENTRO vertical de la fila.
// Las tarjetas de NEGOCIOS llevan solo los 2 badges
// (`includeWeb: false`); la web va como línea de texto limpio sobre
// los badges, no en la fila (definición final, 22 nov 2026). Eventos
// y tours siguen con las 3 opciones.
export function computeShareCardFooterRow({ centerX, maxW, y, height, pill, includeWeb = true }) {
  const gap = SHARE_CARD_FOOTER_ROW_GAP;
  const textSize = Math.round(height * 0.55);
  const webPadX = Math.round(height * 0.55);
  const webTextW = includeWeb
    ? measureShareCardText(SHARE_CARD_FOOTER_WEB_TEXT, textSize, 800)
    : 0;
  const webW = includeWeb ? Math.round(webTextW + webPadX * 2) : 0;
  const appW = Math.round(height * SHARE_CARD_FOOTER_BADGE_ASPECTS.appStore);
  const playW = Math.round(height * SHARE_CARD_FOOTER_BADGE_ASPECTS.googlePlay);
  const total = includeWeb ? webW + gap + appW + gap + playW : appW + gap + playW;
  const scale = total > maxW ? maxW / total : 1;
  const h = Math.max(16, Math.round(height * scale));
  const wWeb = Math.round(webW * scale);
  const wApp = Math.round(appW * scale);
  const wPlay = Math.round(playW * scale);
  const size = Math.max(10, Math.round(textSize * scale));
  const padX = Math.round(webPadX * scale);
  const g = Math.round(gap * scale);
  const totalW = includeWeb ? wWeb + g + wApp + g + wPlay : wApp + g + wPlay;
  const x0 = Math.round(centerX - totalW / 2);
  const top = Math.round(y - h / 2);
  return {
    x: x0,
    y: top,
    w: totalW,
    h,
    gap: g,
    pill: includeWeb ? pill : null,
    web: includeWeb
      ? { x: x0, y: top, w: wWeb, h, text: SHARE_CARD_FOOTER_WEB_TEXT, size, padX }
      : null,
    appStore: { x: x0 + (includeWeb ? wWeb + g : 0), y: top, w: wApp, h },
    googlePlay: { x: x0 + (includeWeb ? wWeb + g : 0) + wApp + g, y: top, w: wPlay, h },
  };
}

// Dibuja la fila del pie en canvas: la píldora web (colores de la
// paleta de la tarjeta) y los 2 badges. Sin píldora web (negocios),
// solo los badges: la web va como línea de texto limpio sobre ellos
// (definición final, 22 nov 2026). Sin badge (no cargó), la píldora
// oscura con el nombre de la tienda: nunca queda un hueco vacío ni roto.
export function drawShareCardFooterRow(ctx, row, assets) {
  if (!row) return;
  if (row.web) {
    const web = row.web;
    ctx.fillStyle = row.pill?.bg || 'rgba(255,255,255,0.12)';
    roundRectPath(ctx, web.x, web.y, web.w, web.h, web.h / 2);
    ctx.fill();
    if (row.pill?.border) {
      ctx.strokeStyle = row.pill.border;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.font = `800 ${web.size}px ${SHARE_CARD_FONT_STACK}`;
    ctx.fillStyle = row.pill?.text || '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(web.text, web.x + web.w / 2, web.y + web.h / 2);
  }
  drawShareCardFooterBadge(ctx, row.appStore, assets?.appStore, 'App Store');
  drawShareCardFooterBadge(ctx, row.googlePlay, assets?.googlePlay, 'Google Play');
}

function drawShareCardFooterBadge(ctx, box, img, label) {
  if (img) {
    ctx.drawImage(img, box.x, box.y, box.w, box.h);
    return;
  }
  ctx.fillStyle = '#111111';
  roundRectPath(ctx, box.x, box.y, box.w, box.h, Math.round(box.h * 0.22));
  ctx.fill();
  ctx.font = `700 ${Math.round(box.h * 0.32)}px ${SHARE_CARD_FONT_STACK}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, box.x + box.w / 2, box.y + box.h / 2);
}

// Geometría completa de la tarjeta. La foto es el único bloque flexible:
// su alto es todo lo que sobra tras reservar logo, textos y
// pie, con photoMinH como mínimo — por eso nunca queda hueco vacío.
// Las `y` de nombre y pie son el CENTRO vertical del texto
// (el canvas dibuja con textBaseline 'middle').
// PR #154: el estilo (4º parámetro, 'glass' por defecto) elige la tabla
// de medidas. Sin estilo, la geometría es la de siempre.
// PR #155: sin categoría y sin panel de ficha; la foto es más corta y
// Definición final (22 nov 2026, Jonathan): la tarjeta de negocios
// lleva el nombre, la línea de reseñas+ciudad en texto limpio («★ 4.2
// (2,561) · París», sin fondo gris), la categoría, el Instagram y la
// web en texto limpio sobre los 2 badges; ningún rectángulo gris en
// toda la tarjeta. Solo negocios: eventos y tours no pasan por aquí.
// PR #159: «Para pedir» lleva platillos, horario y botón verde en
// vez del bloque de información; el QR cambia la foto por el área
// flexible del QR.
export function computeShareCardLayout(data, format, styleId = 'glass') {
  const f = format || SHARE_CARD_FORMATS.story;
  const style = resolveShareCardStyle(styleId);
  const L = shareCardLayoutTable(style.id, f.id);
  const W = f.width;
  const H = f.height;
  const maxW = W - L.pad * 2;

  // El Collage editorial tiene su propia geometría (hero a sangre +
  // banda blanca): no pasa por el flujo de foto + nombre + categoría.
  if (style.id === 'collage') {
    return computeCollageShareCardLayout(data, f, L);
  }

  // Grid 2×2 y tira: la foto del flujo es el ÁREA del grid (flexible,
  // como la foto en los demás estilos); las celdas se calculan de ella
  // más abajo, y la categoría va en su propio bloque tras la línea de
  // reseñas+ciudad.
  const isGrid = style.id === 'grid' || style.id === 'tira';

  // PR #159: «Para pedir» y el QR del menú tienen sus propios bloques
  // (platillos/horario/botón y área del QR) en vez del bloque de
  // información.
  const isPedido = style.id === 'pedido';
  const isQr = style.id === 'qr';

  const logoW = Math.round(L.logoH * (400 / 120));
  const logo = { x: Math.round((W - logoW) / 2), y: L.pad, w: logoW, h: L.logoH };

  // Con círculo, el primer bloque tras la foto deja el hueco del
  // círculo (la mitad que sobresale bajo la foto + bizLogoGap) en vez
  // de su margen normal; los demás bloques conservan sus márgenes.
  // firstGap es el hueco que usa ese primer bloque: la plantilla lo
  // aplica tal cual, así vista previa y canvas coinciden.
  // En Clara el círculo también se muestra (PR #160, misma regla que
  // en Oscura: showBizLogo: true en su tabla); la regla del #158 se
  // mantiene: el círculo nunca tapa el nombre (nombres hasta 3 líneas,
  // nowrap por línea calculada, la foto se acorta si hace falta).
  const hasBizLogo = !!data?.bizLogoUrl && L.showBizLogo !== false;
  const circleClear = hasBizLogo ? L.bizLogoD / 2 + L.bizLogoGap : 0;
  let firstGap = null;
  const gapAfterPhoto = (normalGap) => {
    const g = hasBizLogo && firstGap === null ? circleClear : normalGap;
    if (firstGap === null) firstGap = g;
    return g;
  };

  let nameLines = wrapShareCardName(data?.name, maxW, L);
  let nameBlockH = nameLines.length * L.nameSize * L.nameLineH;
  const nameGapU = nameLines.length ? gapAfterPhoto(L.nameGap) : L.nameGap;
  let nameBlock = nameLines.length ? nameGapU + nameBlockH : 0;

  // Reseñas + ciudad como UNA línea de texto limpio bajo el nombre
  // (definición final, 22 nov 2026): «★ 4.2 (2,561) · París», sin
  // fondo gris y sin logo G. «Para pedir» y el QR no la llevan (su
  // bloque es el menú).
  let rcLines = isPedido || isQr ? [] : shareCardRatingCityLines(data, maxW, L);
  const rcLineH = L.rcSize * 1.2;
  let rcBlockH = rcLines.length * rcLineH;
  const rcGapU = rcLines.length ? gapAfterPhoto(L.rcGap) : L.rcGap;
  let rcBlock = rcLines.length ? rcGapU + rcBlockH : 0;

  // Categoría: línea bajo la línea de reseñas+ciudad (definición
  // final, 22 nov 2026). En Oscura/Clara vuelve (la PR #155 la había
  // quitado); Grid y tira ya la llevaban, bajo las píldoras. «Para
  // pedir» y el QR no la llevan (su bloque es el menú). El collage
  // la lleva en el kicker, no aquí.
  const hasCategory =
    !isPedido && !isQr && String(data?.category || '').trim() !== '';
  const catGapU = hasCategory ? gapAfterPhoto(L.catGap) : L.catGap;
  let catBlock = hasCategory ? catGapU + L.catSize * 1.2 : 0;

  // Instagram del negocio (@handle) bajo la categoría (propuesta A
  // corregida, 22 nov 2026). «Para pedir» y el QR no lo llevan (su
  // bloque es el menú).
  const hasInstagram = !isPedido && !isQr && !!data?.instagram;
  const igGapU = hasInstagram ? gapAfterPhoto(L.igGap) : L.igGap;
  let igBlock = hasInstagram ? igGapU + L.igSize * 1.2 : 0;

  // ─── Clara y Oscura con QR del perfil (diseño de referencia, 22 nov 2026;
  // Oscura se suma el 23 nov 2026, a petición de Jonathan) ───
  //
  // Solo Clara (editorial) y Oscura (glass), y solo cuando hay QR del perfil
  // (data.profileQrDataUrl, la URL de la ficha): el QR va a la derecha
  // del bloque de información — nombre a la izquierda, reseñas+ciudad
  // con estrella dorada, y categoría + Instagram en UNA fila — con una
  // línea divisoria vertical entre el texto y el QR y otra horizontal
  // bajo el bloque. Sin al menos un dato de información, no hay rama:
  // la tarjeta queda con la geometría centrada de siempre.
  // El lado del QR es el alto del bloque de información (con un mínimo
  // de 160 px para que se lea al escanear); el texto se estrecha a lo
  // que queda. Se itera hasta 3 veces: al estrecharse, el nombre puede
  // crecer a otra línea y el bloque (y el QR) crecen con él. Si el
  // nombre (o la línea de reseñas+ciudad) no cabe en la columna
  // estrecha sin cortarse con «…», la rama no se aplica: la tarjeta
  // queda con la geometría centrada de siempre, con el nombre
  // completo y sin QR (23 nov 2026: en Historia el QR estrecha tanto
  // la columna que «Carrito La Paz Tostadas de Atún» salía truncado).
  const PROFILE_QR_MIN_SIDE = 160;
  const wantsProfileQr =
    (style.id === 'editorial' || style.id === 'glass') && !!data?.profileQrDataUrl;
  let hasProfileQr = !!(
    wantsProfileQr && (nameLines.length || rcLines.length || hasCategory || !!data?.instagram)
  );
  // Valores a ancho completo, por si la rama QR no aplica (nombre que
  // no cabe en la columna estrecha): se restauran tal cual.
  const fullNameLines = nameLines;
  const fullNameBlockH = nameBlockH;
  const fullNameBlock = nameBlock;
  const fullRcLines = rcLines;
  const fullRcBlockH = rcBlockH;
  const fullRcBlock = rcBlock;
  let textW = maxW;
  let qrSide = 0;
  let catIgBlock = 0;
  let divBlock = 0;
  let categoryRow = null;
  // Hueco antes de la fila «categoría | Instagram»: el de la
  // categoría si la hay, si no el de Instagram (es el primer bloque
  // solo cuando no hay nombre ni reseñas).
  const rowGapU = hasCategory ? catGapU : igGapU;
  if (hasProfileQr) {
    const catRowH = L.catSize * 1.2;
    for (let i = 0; i < 3; i += 1) {
      nameLines = wrapShareCardName(data?.name, textW, L);
      nameBlockH = nameLines.length * L.nameSize * L.nameLineH;
      nameBlock = nameLines.length ? nameGapU + nameBlockH : 0;
      rcLines = shareCardRatingCityLines(data, textW, L);
      rcBlockH = rcLines.length * rcLineH;
      rcBlock = rcLines.length ? rcGapU + rcBlockH : 0;
      const infoH =
        nameBlockH + rcBlock + (hasCategory || hasInstagram ? rowGapU + catRowH : 0);
      const nextSide = Math.max(infoH, PROFILE_QR_MIN_SIDE);
      if (nextSide === qrSide) break;
      qrSide = nextSide;
      textW = Math.max(0, maxW - qrSide - L.qrGap);
    }
    // El nombre no cabe en la columna estrecha: sin rama QR (ver el
    // comentario de arriba). Se restauran las líneas a ancho completo.
    if (nameLines.some((l) => l.includes('…')) || rcLines.some((l) => l.includes('…'))) {
      hasProfileQr = false;
      nameLines = fullNameLines;
      nameBlockH = fullNameBlockH;
      nameBlock = fullNameBlock;
      rcLines = fullRcLines;
      rcBlockH = fullRcBlockH;
      rcBlock = fullRcBlock;
      qrSide = 0;
      textW = maxW;
    }
    // La fila «categoría | Instagram»: emoji de la categoría (si
    // tiene) + categoría + «|» + glifo de Instagram + @handle, todo a
    // tamaño de categoría. Si no cabe en textW, se recorta el handle
    // con «…» (la categoría nunca se recorta).
    if (hasProfileQr && (hasCategory || hasInstagram)) {
      const emoji = data?.categoryEmoji || null;
      const catText = hasCategory ? String(data.category).trim() : '';
      const igText = hasInstagram ? `@${data.instagram}` : null;
      const glyphW = L.catSize;
      const gapW = 8;
      const sepW = measureShareCardText('  |  ', L.catSize, 600);
      let igW = igText ? glyphW + gapW + measureShareCardText(igText, L.catSize, 600) : 0;
      let emojiW = emoji ? measureShareCardText(emoji, L.catSize, 600) + gapW : 0;
      let catW = catText ? measureShareCardText(catText, L.catSize, 600) : 0;
      let handle = igText;
      const rowW = emojiW + catW + (igText ? sepW + igW : 0);
      if (rowW > textW && igText) {
        const avail = Math.max(0, textW - emojiW - catW - sepW - glyphW - gapW);
        handle = truncateShareCardText(igText, avail, L.catSize, 600);
        igW = glyphW + gapW + measureShareCardText(handle, L.catSize, 600);
      }
      categoryRow = {
        emoji,
        category: catText,
        instagram: handle ? handle.slice(1) : null,
        size: L.catSize,
        width: emojiW + catW + (igText ? sepW + igW : 0),
      };
      catIgBlock = rowGapU + catRowH;
    }
    // Categoría e Instagram ya no van en sus líneas centradas: van en
    // la fila. Y bajo el bloque va la divisoria horizontal. (Si la rama
    // no aplicó por el nombre, esto no se toca.)
    if (hasProfileQr) {
      catBlock = 0;
      igBlock = 0;
      divBlock = L.divGap + 2;
    }
  }

  // PR #159 — bloques de «Para pedir»: los platillos (nombre a la
  // izquierda, precio a la derecha, renglón punteado entre ellos),
  // la línea de horario y el botón verde. El precio va con su ancho
  // medido: el nombre se recorta para no invadirlo.
  const dishes = [];
  if (isPedido) {
    for (const item of (data?.menuItems || []).slice(0, 3)) {
      const name = String(item?.name || '').trim();
      const price = item?.priceLabel || '';
      if (!name || !price) continue;
      const priceW = measureShareCardText(price, L.dishSize, 800);
      const nameMaxW = Math.max(0, maxW - priceW - 24);
      dishes.push({
        name: truncateShareCardText(name, nameMaxW, L.dishSize, 700),
        price,
        priceW,
      });
    }
  }
  const dishesBlock = dishes.length
    ? L.dishGap + dishes.length * L.dishRowH + (dishes.length - 1) * L.dishGap
    : 0;
  const hoursLine = isPedido ? data?.hoursLine || null : null;
  const hoursBlock = hoursLine ? L.hoursGap + L.hoursSize * 1.2 : 0;
  const buttonBlock = isPedido ? L.buttonGap + L.buttonH : 0;

  // PR #159 — el QR no tiene foto: su área flexible es la franja del
  // QR (la CTA va debajo, con su hueco).
  const ctaBlock = isQr ? L.ctaGap + L.ctaSize * 1.2 : 0;

  // Pie: el hueco del pie va ANTES de la línea de la web («🌐
  // www.citymap.mx» en texto limpio sobre los badges, definición
  // final, 22 nov 2026); entre la web y los badges va webGap.
  const footGapU = gapAfterPhoto(L.footGap);
  const webH = L.webSize * 1.2;
  const footBlock = footGapU + webH + L.webGap + L.footSize;

  const photoH = isQr
    ? Math.max(
        0,
        H - L.pad * 2 - (L.logoH + L.logoGap) - nameBlock - ctaBlock - footBlock,
      )
    : Math.max(
        L.photoMinH,
        H -
          L.pad * 2 -
          (L.logoH + L.logoGap) -
          nameBlock -
          rcBlock -
          catBlock -
          igBlock -
          catIgBlock -
          divBlock -
          dishesBlock -
          hoursBlock -
          buttonBlock -
          footBlock,
      );

  let y = L.pad + L.logoH + L.logoGap;
  const photo = isQr
    ? null
    : { x: L.pad, y, w: maxW, h: photoH, radius: L.photoRadius };
  if (!isQr) y += photoH;

  // Celdas del grid (solo Grid 2×2 y tira): se calculan del área de la
  // foto, que es flexible. El Grid 2×2 reparte el área en 4 celdas
  // iguales; la tira, en 1 foto grande arriba (lo que sobra tras la
  // tira) y hasta 3 miniaturas cuadradas abajo. Cada celda lleva su
  // foto (photoIndex en data.photoUrls); sin foto, bloque con inicial.
  let gridCells = null;
  if (isGrid && photo) {
    const urls = (data?.photoUrls || []).slice(0, 4);
    if (style.id === 'grid') {
      const cw = (photo.w - L.gridGap) / 2;
      const ch = (photo.h - L.gridGap) / 2;
      gridCells = [0, 1, 2, 3].map((i) => ({
        x: photo.x + (i % 2) * (cw + L.gridGap),
        y: photo.y + Math.floor(i / 2) * (ch + L.gridGap),
        w: cw,
        h: ch,
        radius: L.gridRadius,
        photoIndex: i,
        photoUrl: urls[i] || null,
      }));
    } else {
      const stripCount = Math.min(3, Math.max(0, urls.length - 1));
      const stripW = (photo.w - L.gridGap * 2) / 3;
      const stripH = stripW / (L.stripAspect || 1);
      const bigH = Math.max(L.bigMinH || 0, photo.h - L.gridGap - stripH);
      const big = {
        x: photo.x,
        y: photo.y,
        w: photo.w,
        h: bigH,
        radius: L.bigRadius,
        photoIndex: 0,
        photoUrl: urls[0] || null,
      };
      const strip = [];
      for (let i = 0; i < stripCount; i += 1) {
        strip.push({
          x: photo.x + i * (stripW + L.gridGap),
          y: photo.y + bigH + L.gridGap,
          w: stripW,
          h: stripH,
          radius: L.stripRadius,
          photoIndex: i + 1,
          photoUrl: urls[i + 1] || null,
        });
      }
      gridCells = [big, ...strip];
    }
  }

  // Círculo del logo centrado a caballo sobre el borde inferior de la
  // foto: su centro queda justo en ese borde (mitad sobre la foto,
  // mitad sobre el fondo oscuro). En el QR no hay foto ni círculo.
  const photoBottom = isQr ? y : photo.y + photo.h;
  const bizLogo = hasBizLogo
    ? {
        x: Math.round((W - L.bizLogoD) / 2),
        y: Math.round(photoBottom - L.bizLogoD / 2),
        d: L.bizLogoD,
        ring: L.bizLogoRing,
      }
    : null;

  // Clara y Oscura con QR: el bloque de información va a la izquierda (el QR
  // a la derecha). infoTop/infoBottom marcan el bloque para centrar
  // el QR y la divisoria vertical en él.
  let infoTop = null;
  let infoBottom = null;

  let nameBox = null;
  if (nameLines.length) {
    y += nameGapU;
    if (infoTop === null) infoTop = y;
    nameBox = {
      lines: nameLines,
      x: hasProfileQr ? L.pad : W / 2,
      y: y + (L.nameSize * L.nameLineH) / 2,
      size: L.nameSize,
      lineH: L.nameSize * L.nameLineH,
      align: hasProfileQr ? 'left' : undefined,
    };
    y += nameBlockH;
    infoBottom = y;
  }

  // Reseñas + ciudad como texto limpio centrado, hasta 2 líneas
  // (definición final, 22 nov 2026). La `y` es el CENTRO vertical de
  // la primera línea (el canvas dibuja con textBaseline 'middle').
  // Clara y Oscura con QR: a la izquierda, con la estrella en dorado y el
  // resto en el color de texto de la paleta (diseño de referencia, 22 nov 2026).
  let ratingCityBox = null;
  if (rcLines.length) {
    y += rcGapU;
    if (infoTop === null) infoTop = y;
    ratingCityBox = {
      lines: rcLines,
      x: hasProfileQr ? L.pad : W / 2,
      y: y + rcLineH / 2,
      size: L.rcSize,
      lineH: rcLineH,
      align: hasProfileQr ? 'left' : undefined,
      goldStar: hasProfileQr || undefined,
    };
    y += rcBlockH;
    infoBottom = y;
  }

  // Categoría: línea centrada bajo la línea de reseñas+ciudad
  // (definición final, 22 nov 2026). Clara y Oscura con QR: no va aquí, va en
  // la fila «categoría | Instagram» (categoryRow, más abajo).
  let categoryBox = null;
  if (hasCategory && !hasProfileQr) {
    y += catGapU;
    categoryBox = {
      text: data.category,
      x: W / 2,
      y: y + (L.catSize * 1.2) / 2,
      size: L.catSize,
    };
    y += L.catSize * 1.2;
  }

  // Instagram: línea centrada bajo la categoría, en el color
  // secundario de la paleta. Clara y Oscura con QR: no va aquí, va en la fila
  // (categoryRow, más abajo).
  let instagramBox = null;
  if (hasInstagram && !hasProfileQr) {
    y += igGapU;
    instagramBox = {
      text: `@${data.instagram}`,
      x: W / 2,
      y: y + (L.igSize * 1.2) / 2,
      size: L.igSize,
    };
    y += L.igSize * 1.2;
  }

  // Clara y Oscura con QR — fila «categoría | Instagram» en UNA línea, y el
  // QR a la derecha del bloque con su divisoria vertical. El QR se
  // centra en el bloque (si el mínimo de 160 px lo hace más alto que
  // el texto, sobresale por arriba y por abajo por igual).
  let categoryRowBox = null;
  let qrProfileBox = null;
  let divVBox = null;
  let divHBox = null;
  if (hasProfileQr && categoryRow) {
    y += rowGapU;
    if (infoTop === null) infoTop = y;
    categoryRowBox = {
      ...categoryRow,
      x: L.pad,
      y: y + (L.catSize * 1.2) / 2,
    };
    y += L.catSize * 1.2;
    infoBottom = y;
  }
  if (hasProfileQr && infoTop !== null) {
    const infoH = infoBottom - infoTop;
    const side = Math.max(infoH, qrSide);
    const qrX = W - L.pad - side;
    const qrY = infoTop + (infoH - side) / 2;
    qrProfileBox = { x: qrX, y: qrY, size: side };
    divVBox = {
      x: Math.round(L.pad + textW + (L.qrGap - 2) / 2),
      yTop: qrY,
      yBottom: qrY + side,
    };
    // Divisoria horizontal bajo el bloque, antes del hueco del pie.
    y += L.divGap;
    divHBox = { x: L.pad, y, w: maxW };
    y += 2;
  }

  const footer = { y: H - L.pad - L.footSize / 2, size: L.footSize };
  // Pie solo con los 2 badges: en negocios la web ya no va como
  // píldora en la fila, sino como línea de texto limpio sobre los
  // badges (definición final, 22 nov 2026).
  const footerRow = computeShareCardFooterRow({
    centerX: W / 2,
    maxW,
    y: footer.y,
    height: L.footSize,
    includeWeb: false,
  });

  // PR #159 — «Para pedir»: los platillos van tras el nombre, cada
  // uno en su renglón (nombre a la izquierda, precio a la derecha),
  // luego la línea de horario y el botón verde.
  let dishesOut = [];
  if (dishes.length) {
    y += L.dishGap;
    dishesOut = dishes.map((d) => {
      const row = { ...d, x: L.pad, y, w: maxW, h: L.dishRowH };
      y += L.dishRowH + L.dishGap;
      return row;
    });
    // El bucle suma dishGap también tras la última fila; se quita
    // para que el horario quede a su hueco diseñado.
    y -= L.dishGap;
  }
  let hoursBox = null;
  if (hoursLine) {
    y += L.hoursGap;
    hoursBox = {
      text: hoursLine,
      x: W / 2,
      y: y + (L.hoursSize * 1.2) / 2,
      size: L.hoursSize,
    };
    y += L.hoursSize * 1.2;
  }
  let orderButtonBox = null;
  if (isPedido) {
    y += L.buttonGap;
    orderButtonBox = {
      label: 'Hacer pedido',
      x: L.pad,
      y,
      w: maxW,
      h: L.buttonH,
      radius: L.buttonRadius,
    };
    y += L.buttonH;
  }

  // PR #159 — el QR: su área es la franja flexible tras el nombre; el
  // cuadrado blanco va centrado en ella (lado = lo que quepa) y el QR
  // dentro, con su zona de silencio (qrPad) por todos lados.
  let qrBox = null;
  if (isQr) {
    const qrArea = { x: L.pad, y, w: maxW, h: photoH };
    const side = Math.min(qrArea.w, qrArea.h);
    const bx = Math.round(qrArea.x + (qrArea.w - side) / 2);
    const by = Math.round(qrArea.y + (qrArea.h - side) / 2);
    const inner = Math.max(0, side - L.qrPad * 2);
    qrBox = {
      area: qrArea,
      box: { x: bx, y: by, size: side, radius: L.qrRadius },
      img: { x: bx + L.qrPad, y: by + L.qrPad, size: inner },
      cta: { text: data?.qrCta || 'Escanea para ver el menú', x: W / 2, y: 0, size: L.ctaSize },
    };
    y += qrArea.h;
    y += L.ctaGap;
    qrBox.cta.y = y + (L.ctaSize * 1.2) / 2;
    y += L.ctaSize * 1.2;
  }

  // Web como texto limpio, centrada sobre los badges (definición
  // final, 22 nov 2026): tras el último bloque de contenido, con el
  // hueco del pie antes y webGap después. La `y` es el CENTRO
  // vertical de la línea.
  let webBox = null;
  y += footGapU;
  webBox = {
    text: SHARE_CARD_FOOTER_WEB_TEXT,
    x: W / 2,
    y: y + webH / 2,
    size: L.webSize,
  };
  y += webH + L.webGap;

  return {
    style: style.id,
    format: f,
    L,
    width: W,
    height: H,
    logo,
    logoOverlay: null,
    photo,
    hero: null,
    bizLogo,
    firstGap,
    name: nameBox,
    kicker: null,
    ratingLine: null,
    duo: null,
    gridCells,
    category: categoryBox,
    instagram: instagramBox,
    ratingCity: ratingCityBox,
    categoryRow: categoryRowBox,
    qrProfile: qrProfileBox,
    divV: divVBox,
    divH: divHBox,
    web: webBox,
    dishes: dishesOut,
    hours: hoursBox,
    orderButton: orderButtonBox,
    qr: qrBox,
    footer,
    footerRow,
  };
}

// ─── Carga de imágenes para el canvas ───

function loadImage(src, crossOrigin) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = crossOrigin;
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image-load-failed'));
    img.src = src;
  });
}

async function bitmapFromBlob(blob) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob);
    } catch {
      // Cae al <img> de abajo.
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    return await loadImage(url);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

// La foto se pide ancha (1200w por el bucket de getThumbUrl) para que
// salga nítida a 1080 px. Si no se puede leer con CORS, null: la tarjeta
// sale con el bloque de la inicial, nunca rota.
export async function loadShareCardPhoto(photoUrl, width = 1080) {
  if (!photoUrl) return null;
  try {
    const res = await fetch(getThumbUrl(photoUrl, width), {
      mode: 'cors',
      cache: 'force-cache',
    });
    if (!res.ok) return null;
    return await bitmapFromBlob(await res.blob());
  } catch {
    return null;
  }
}

// El logotipo oficial (/logo-brand.png) es BLANCO sobre transparente
// (verificado por píxeles el 10 nov 2026: RGB medio 254,8): en la
// tarjeta oscura va tal cual en blanco, y para la clara de Editorial se
// recolorea a oscuro (PR #155: el #154 lo cargaba tal cual y el logo
// blanco no se veía sobre fondo blanco).
export async function loadShareCardLogoWhite() {
  try {
    return await loadImage('/logo-brand.png');
  } catch {
    return null;
  }
}

// El logotipo oficial recolorado a oscuro (#111111) para la tarjeta
// clara (versión Clara): el mismo recolorado `source-in` que usa el
// blanco, pero al revés. Sin él, el PNG blanco es invisible sobre
// fondo blanco.
export async function loadShareCardLogoDark() {
  try {
    const img = await loadImage('/logo-brand.png');
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#111111';
    x.fillRect(0, 0, c.width, c.height);
    return c;
  } catch {
    return null;
  }
}

// Los badges oficiales de descarga (public/badges/, los mismos de
// AppDownloadBadges, PR #406): App Store y Google Play. Mismo origen,
// así que el canvas los dibuja sin CORS. Si uno no carga, el dibujo
// usa la píldora con el nombre de la tienda (ver
// drawShareCardFooterRow), nunca rota.
// Badges del pie en español («Descárgalo en App Store» / «DISPONIBLE
// EN Google Play», diseño de referencia, 22 nov 2026): solo las
// tarjetas de NEGOCIOS usan la variante 'es'; eventos y tours siguen
// con los badges en inglés de siempre (variante por defecto 'en').
export async function loadShareCardFooterBadges(variant = 'en') {
  const es = variant === 'es';
  const [appStore, googlePlay] = await Promise.all([
    loadImage(es ? '/badges/app-store-es.svg' : '/badges/app-store.svg').catch(() => null),
    loadImage(es ? '/badges/google-play-es.svg' : '/badges/google-play.svg').catch(() => null),
  ]);
  return { appStore, googlePlay };
}

// El logo circular del negocio (misma miniatura 300×300 que usa la
// ficha). Si no se puede leer con CORS o la imagen falla, null: la
// tarjeta sale sin círculo (nunca rota, nunca un hueco vacío).
async function loadShareCardBizLogo(bizLogoUrl) {
  if (!bizLogoUrl) return null;
  try {
    const res = await fetch(getThumbUrl(bizLogoUrl, 300, 300), {
      mode: 'cors',
      cache: 'force-cache',
    });
    if (!res.ok) return null;
    return await bitmapFromBlob(await res.blob());
  } catch {
    return null;
  }
}

// ─── Dibujo en canvas ───

export function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// Ancho de un texto con espaciado entre letras (letter-spacing manual:
// ctx.letterSpacing no existe en todos los navegadores).
export function spacedWidth(ctx, text, spacing) {
  let w = 0;
  const chars = Array.from(text);
  chars.forEach((ch, i) => {
    w += ctx.measureText(ch).width;
    if (i < chars.length - 1) w += spacing;
  });
  return w;
}

export function drawSpacedText(ctx, text, x, y, spacing) {
  let cx = x;
  for (const ch of Array.from(text)) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
}

// Desplazamiento de la foto dentro del marco (tarjetas de eventos,
// 11 nov 2026, Jonathan: arrastrar la foto en la hoja para ajustar su
// posición antes de guardar). El offset es { x, y } con cada eje en
// [-1, 1]: 0 = centrada (comportamiento actual), +1 = la ventana de
// origen llega al borde derecho/inferior (se ve el extremo derecho/
// inferior de la foto), -1 = al borde izquierdo/superior. La vista
// previa (object-position, coverObjectPosition) y el canvas (ventana de
// origen de drawCoverImage) usan la MISMA matemática, así lo que se ve
// es lo que se descarga: object-position p% alinea el punto p% de la
// foto con el punto p% del marco, y la ventana de origen sx =
// ((iw - sw) / 2) * (1 + ox) es exactamente ese mismo desplazamiento.
export function clampPhotoOffset(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-1, Math.min(1, n));
}

export function normalizePhotoOffset(offset) {
  return {
    x: clampPhotoOffset(offset?.x),
    y: clampPhotoOffset(offset?.y),
  };
}

export function coverObjectPosition(offset) {
  const o = normalizePhotoOffset(offset);
  return `${50 + 50 * o.x}% ${50 + 50 * o.y}%`;
}

// Como object-fit: cover — recorta la foto para llenar el marco.
// `offset` opcional ({ x, y } en [-1, 1], ver arriba): sin él, la foto
// queda centrada como siempre. La ventana de origen nunca se sale de
// la imagen: si un eje no tiene sobrante (la foto ya cabe justa), el
// desplazamiento de ese eje no hace nada.
export function drawCoverImage(ctx, img, dx, dy, dw, dh, offset) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.max(dw / iw, dh / ih);
  const sw = dw / scale;
  const sh = dh / scale;
  const ox = clampPhotoOffset(offset?.x);
  const oy = clampPhotoOffset(offset?.y);
  const sx = Math.min(
    Math.max(((iw - sw) / 2) * (1 + ox), 0),
    Math.max(iw - sw, 0),
  );
  const sy = Math.min(
    Math.max(((ih - sh) / 2) * (1 + oy), 0),
    Math.max(ih - sh, 0),
  );
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

// Como object-fit: contain — el logo entero dentro del marco, centrado
// (igual que la ficha: el logo no se recorta, se ve completo sobre el
// círculo blanco).
export function drawContainImage(ctx, img, dx, dy, dw, dh) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.min(dw / iw, dh / ih);
  const w = iw * scale;
  const h = ih * scale;
  ctx.drawImage(img, dx + (dw - w) / 2, dy + (dh - h) / 2, w, h);
}

// Glifo de Instagram (el mismo de Footer.jsx, estilo feather):
// rectángulo redondeado + círculo + punto, en trazo. Para la fila
// «categoría | Instagram» de la tarjeta Clara y Oscura con QR. (x, y) es la
// esquina superior izquierda; el glifo mide `size` de lado.
function drawInstagramGlyph(ctx, x, y, size, color) {
  const s = size;
  const lw = Math.max(2, Math.round((s * 2) / 24));
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  roundRectPath(ctx, x, y - s / 2, s, s, (s * 5) / 24);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + s / 2, y, (s * 4) / 24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x + (s * 17.5) / 24, y - (s * 5.5) / 24, Math.max(1.5, (s * 1.2) / 24), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawShareCardCanvas(data, format, assets, layout, styleId = 'glass') {
  const geo = layout || computeShareCardLayout(data, format, styleId);
  const { L } = geo;
  const style = resolveShareCardStyle(geo.style || styleId);
  const palette = SHARE_CARD_STYLE_COLORS[style.id] || SHARE_CARD_STYLE_COLORS.glass;
  const canvas = document.createElement('canvas');
  canvas.width = geo.width;
  canvas.height = geo.height;
  const ctx = canvas.getContext('2d');

  // Fondo degradado (claro en Editorial, oscuro en los demás).
  const bg = ctx.createLinearGradient(0, 0, 0, geo.height);
  bg.addColorStop(0, palette.bg[0]);
  bg.addColorStop(1, palette.bg[1]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, geo.width, geo.height);

  // Logotipo oficial arriba y centrado: en blanco sobre fondo oscuro,
  // tal cual (negro) sobre fondo claro. El Collage editorial no lleva
  // fila de logo: el logo va superpuesto sobre el hero (blanco).
  const logoImg = palette.logoWhite ? assets?.logoWhite : assets?.logoDark;
  if (logoImg && geo.logo) {
    ctx.drawImage(logoImg, geo.logo.x, geo.logo.y, geo.logo.w, geo.logo.h);
  }

  // Foto (o bloque con la inicial si no hay foto). El QR no tiene
  // foto: su área la pinta el bloque del QR más abajo. En los estilos
  // con grid la foto es el área del grid: se pintan las celdas, no el
  // rectángulo entero. En el collage, el hero a sangre.
  const p = geo.photo;
  if (p && !geo.gridCells) {
    ctx.save();
    roundRectPath(ctx, p.x, p.y, p.w, p.h, p.radius);
    ctx.clip();
    if (assets?.photo) {
      drawCoverImage(ctx, assets.photo, p.x, p.y, p.w, p.h);
    } else {
      ctx.fillStyle = palette.photoBg;
      ctx.fillRect(p.x, p.y, p.w, p.h);
      const initial = (data?.name || 'C').trim().charAt(0).toUpperCase() || 'C';
      ctx.fillStyle = palette.initial;
      ctx.font = `800 ${Math.round(L.photoMinH * 0.45)}px ${SHARE_CARD_FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(initial, p.x + p.w / 2, p.y + p.h / 2);
    }
    ctx.restore();
  }
  // Celdas del grid (Grid 2×2, tira y dúo del collage): cada una con su
  // foto en cover; sin foto, bloque con la inicial, nunca rota.
  const drawGridCell = (cell) => {
    ctx.save();
    roundRectPath(ctx, cell.x, cell.y, cell.w, cell.h, cell.radius);
    ctx.clip();
    const img = assets?.photos?.[cell.photoIndex];
    if (img) {
      drawCoverImage(ctx, img, cell.x, cell.y, cell.w, cell.h);
    } else {
      ctx.fillStyle = palette.photoBg;
      ctx.fillRect(cell.x, cell.y, cell.w, cell.h);
      const initial = (data?.name || 'C').trim().charAt(0).toUpperCase() || 'C';
      ctx.fillStyle = palette.initial;
      ctx.font = `800 ${Math.round(Math.min(cell.w, cell.h) * 0.45)}px ${SHARE_CARD_FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(initial, cell.x + cell.w / 2, cell.y + cell.h / 2);
    }
    ctx.restore();
  };
  for (const cell of geo.gridCells || []) drawGridCell(cell);
  for (const cell of geo.duo || []) drawGridCell(cell);
  // Hero del collage a sangre (sin radio): la foto grande de arriba.
  if (geo.hero) {
    const h = geo.hero;
    const img = assets?.photos?.[0];
    if (img) {
      drawCoverImage(ctx, img, h.x, h.y, h.w, h.h);
    } else {
      ctx.fillStyle = palette.photoBg;
      ctx.fillRect(h.x, h.y, h.w, h.h);
      const initial = (data?.name || 'C').trim().charAt(0).toUpperCase() || 'C';
      ctx.fillStyle = palette.initial;
      ctx.font = `800 ${Math.round(Math.min(h.w, h.h) * 0.3)}px ${SHARE_CARD_FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(initial, h.x + h.w / 2, h.y + h.h / 2);
    }
    // Logotipo oficial superpuesto sobre el hero (blanco, arriba a la
    // izquierda, como la demo): el PNG ya es blanco sobre transparente.
    if (assets?.logoWhite && geo.logoOverlay) {
      const lo = geo.logoOverlay;
      ctx.drawImage(assets.logoWhite, lo.x, lo.y, lo.w, lo.h);
    }
  }

  // Círculo del logo del negocio (PR #144): mismo estilo que la ficha —
  // blanco, borde fino y sombra — centrado a caballo sobre el borde
  // inferior de la foto. El logo va con contain dentro del círculo
  // interior, completo y sin recortar. Sin logo_url, el círculo lleva
  // la primera foto de la galería con cover (propuesta A, 22 nov
  // 2026): una foto rectangular en contain dejaría bandas blancas.
  if (geo.bizLogo && assets?.bizLogo) {
    const b = geo.bizLogo;
    const cx = b.x + b.d / 2;
    const cy = b.y + b.d / 2;
    const r = b.d / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.12)';
    ctx.shadowBlur = L.bizLogoShadowBlur;
    ctx.shadowOffsetY = L.bizLogoShadowY;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 1, 0, Math.PI * 2);
    // Anillo del círculo: en Clara es solo blanco (palette.bizLogoRing;
    // Jonathan, 10 nov 2026: el trazo gris se veía mal); en Oscura,
    // fino y casi invisible, donde el círculo blanco ya se distingue.
    ctx.strokeStyle = palette.bizLogoRing;
    ctx.lineWidth = 2;
    ctx.stroke();
    const innerR = r - b.ring;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.clip();
    if (data?.bizLogoCover) {
      drawCoverImage(ctx, assets.bizLogo, cx - innerR, cy - innerR, innerR * 2, innerR * 2);
    } else {
      drawContainImage(ctx, assets.bizLogo, cx - innerR, cy - innerR, innerR * 2, innerR * 2);
    }
    ctx.restore();
  }

  // Nombre, hasta 2 líneas. En el Collage editorial va alineado a la
  // izquierda y en serif (Source Serif 4 de la demo → Georgia); en los
  // demás, centrado con letter-spacing -1, como siempre.
  if (geo.name) {
    const n = geo.name;
    const fontStack = n.serif ? SHARE_CARD_SERIF_STACK : SHARE_CARD_FONT_STACK;
    ctx.font = `${n.serif ? 900 : 800} ${n.size}px ${fontStack}`;
    ctx.fillStyle = palette.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    n.lines.forEach((line, i) => {
      if (n.align === 'left') {
        ctx.fillText(line, n.x, n.y + i * n.lineH);
      } else {
        const w = spacedWidth(ctx, line, -1);
        drawSpacedText(ctx, line, n.x - w / 2, n.y + i * n.lineH, -1);
      }
    });
  }

  // Reseñas + ciudad como texto limpio centrado, hasta 2 líneas
  // (definición final, 22 nov 2026): «★ 4.2 (2,561) · París», sin
  // fondo gris y sin logo G, en el color secundario de la paleta.
  // Clara y Oscura con QR: a la izquierda, con la estrella en dorado y el
  // resto en el color de texto de la paleta (diseño de referencia, 22 nov 2026).
  if (geo.ratingCity) {
    const r = geo.ratingCity;
    ctx.font = `700 ${r.size}px ${SHARE_CARD_FONT_STACK}`;
    ctx.textBaseline = 'middle';
    r.lines.forEach((line, i) => {
      const cy = r.y + i * r.lineH;
      if (r.align === 'left') {
        ctx.textAlign = 'left';
        if (r.goldStar && line.startsWith('★ ')) {
          ctx.fillStyle = '#F59E0B';
          ctx.fillText('★', r.x, cy);
          const starW = ctx.measureText('★').width;
          ctx.fillStyle = palette.text;
          ctx.fillText(line.slice(2), r.x + starW + 8, cy);
        } else {
          ctx.fillStyle = palette.text;
          ctx.fillText(line, r.x, cy);
        }
      } else {
        ctx.fillStyle = palette.sub;
        ctx.textAlign = 'center';
        ctx.fillText(line, r.x, cy);
      }
    });
  }

  // Clara y Oscura con QR — fila «categoría | Instagram» en UNA línea:
  // emoji de la categoría (si tiene) + categoría + «|» + glifo de
  // Instagram + @handle, todo en el color de texto de la paleta salvo
  // el separador.
  if (geo.categoryRow) {
    const row = geo.categoryRow;
    const cy = row.y;
    ctx.font = `600 ${row.size}px ${SHARE_CARD_FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let rx = row.x;
    if (row.emoji) {
      ctx.fillStyle = palette.text;
      ctx.fillText(row.emoji, rx, cy);
      rx += ctx.measureText(row.emoji).width + 8;
    }
    if (row.category) {
      ctx.fillStyle = palette.text;
      ctx.fillText(row.category, rx, cy);
      rx += ctx.measureText(row.category).width;
    }
    if (row.instagram) {
      ctx.fillStyle = palette.sub;
      ctx.fillText('  |  ', rx, cy);
      rx += ctx.measureText('  |  ').width;
      drawInstagramGlyph(ctx, rx, cy, row.size, palette.text);
      rx += row.size + 8;
      ctx.fillStyle = palette.text;
      ctx.fillText(`@${row.instagram}`, rx, cy);
    }
  }

  // Clara y Oscura con QR — divisorias: vertical entre el texto y el QR,
  // y horizontal bajo el bloque, en el color de divisoria de la paleta
  // (gris claro en Clara, blanco tenue en Oscura).
  if (geo.divV) {
    ctx.fillStyle = palette.divLine || '#E5E7EB';
    ctx.fillRect(geo.divV.x, geo.divV.yTop, 2, geo.divV.yBottom - geo.divV.yTop);
  }
  if (geo.divH) {
    ctx.fillStyle = palette.divLine || '#E5E7EB';
    ctx.fillRect(geo.divH.x, geo.divH.y, geo.divH.w, 2);
  }

  // Clara y Oscura con QR — el QR del perfil, directo sobre el fondo
  // (la imagen del QR ya trae fondo blanco con su zona de silencio,
  // así que en Oscura se ve el cuadrado blanco con el QR; sin caja
  // blanca extra).
  if (geo.qrProfile && assets?.profileQr) {
    const q = geo.qrProfile;
    ctx.drawImage(assets.profileQr, q.x, q.y, q.size, q.size);
  }

  // Categoría: línea centrada bajo la línea de reseñas+ciudad
  // (definición final, 22 nov 2026).
  if (geo.category) {
    const c = geo.category;
    ctx.font = `600 ${c.size}px ${SHARE_CARD_FONT_STACK}`;
    ctx.fillStyle = palette.sub;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.text, c.x, c.y);
  }

  // Instagram del negocio («@handle»): centrado bajo la categoría en
  // los estilos de flujo; a la izquierda en el collage (su caja ya
  // lleva la x). En el color secundario de la paleta.
  if (geo.instagram) {
    const g = geo.instagram;
    ctx.font = `600 ${g.size}px ${SHARE_CARD_FONT_STACK}`;
    ctx.fillStyle = palette.sub;
    ctx.textAlign = geo.style === 'collage' ? 'left' : 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(g.text, g.x, g.y);
  }

  // Kicker del collage: «RESTAURANTES · ZAPOPAN» (mayúsculas, con
  // letter-spacing, en el color secundario).
  if (geo.kicker) {
    const k = geo.kicker;
    ctx.font = `700 ${k.size}px ${SHARE_CARD_FONT_STACK}`;
    ctx.fillStyle = palette.sub;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    drawSpacedText(ctx, k.text, k.x, k.y, Math.round(k.size * 0.32));
  }

  // Calificación del collage como texto plano: «★ 4.3 (1,853 reseñas en
  // Google)» (estrella ámbar, número en oscuro y en negrita, resto en
  // gris). Sin pastilla y sin logo G: la palabra «Google» ya va en el
  // texto, como en la demo.
  if (geo.ratingLine) {
    const r = geo.ratingLine;
    const cy = r.y;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let rx = r.x;
    ctx.font = `700 ${r.size}px ${SHARE_CARD_FONT_STACK}`;
    ctx.fillStyle = '#F59E0B';
    ctx.fillText('★', rx, cy);
    rx += ctx.measureText('★').width + 8;
    ctx.fillStyle = palette.text;
    const num = `${r.rating.toFixed(1)}`;
    ctx.fillText(num, rx, cy);
    rx += ctx.measureText(num).width + 6;
    ctx.font = `600 ${r.size}px ${SHARE_CARD_FONT_STACK}`;
    ctx.fillStyle = palette.sub;
    ctx.fillText(
      `(${formatReviewCount(r.reviewCount)} reseñas en Google)`,
      rx,
      cy,
    );
  }

  // Web como texto limpio, centrada sobre los badges (definición
  // final, 22 nov 2026): «🌐 www.citymap.mx», sin fondo gris, en el
  // color secundario de la paleta.
  if (geo.web) {
    const w = geo.web;
    ctx.font = `600 ${w.size}px ${SHARE_CARD_FONT_STACK}`;
    ctx.fillStyle = palette.sub;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(w.text, w.x, w.y);
  }

  // Pie solo con los 2 badges: badges de App Store y Google Play
  // (misma geometría que la vista previa, geo.footerRow). Sin badges,
  // la píldora con el nombre.
  drawShareCardFooterRow(ctx, geo.footerRow, assets);

  // PR #159 — «Para pedir»: platillos (nombre a la izquierda, precio
  // a la derecha, renglón punteado entre ellos), línea de horario y
  // botón verde de «Hacer pedido».
  if (geo.dishes?.length) {
    ctx.strokeStyle = palette.dishLine || 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.setLineDash([2, 8]);
    ctx.lineCap = 'round';
    geo.dishes.forEach((d, i) => {
      if (i > 0) {
        ctx.beginPath();
        ctx.moveTo(d.x, d.y - L.dishGap / 2);
        ctx.lineTo(d.x + d.w, d.y - L.dishGap / 2);
        ctx.stroke();
      }
      ctx.font = `700 ${L.dishSize}px ${SHARE_CARD_FONT_STACK}`;
      ctx.fillStyle = palette.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(d.name, d.x, d.y + d.h / 2);
      ctx.font = `800 ${L.dishSize}px ${SHARE_CARD_FONT_STACK}`;
      ctx.textAlign = 'right';
      ctx.fillText(d.price, d.x + d.w, d.y + d.h / 2);
    });
    ctx.setLineDash([]);
    ctx.lineCap = 'butt';
  }
  if (geo.hours) {
    ctx.font = `600 ${geo.hours.size}px ${SHARE_CARD_FONT_STACK}`;
    ctx.fillStyle = palette.sub;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(geo.hours.text, geo.hours.x, geo.hours.y);
  }
  if (geo.orderButton) {
    const b = geo.orderButton;
    ctx.fillStyle = palette.orderGreen || '#25D366';
    roundRectPath(ctx, b.x, b.y, b.w, b.h, b.radius);
    ctx.fill();
    ctx.font = `800 ${L.buttonSize}px ${SHARE_CARD_FONT_STACK}`;
    ctx.fillStyle = palette.orderText || '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2);
  }

  // PR #159 — QR del menú: el cuadrado blanco con el QR dentro y la
  // línea «Escanea para ver el menú» debajo. Sin imagen del QR (no
  // se pudo generar), el bloque blanco queda vacío, nunca roto.
  if (geo.qr) {
    const q = geo.qr;
    ctx.fillStyle = '#FFFFFF';
    roundRectPath(ctx, q.box.x, q.box.y, q.box.size, q.box.size, q.box.radius);
    ctx.fill();
    if (assets?.qr) {
      ctx.drawImage(assets.qr, q.img.x, q.img.y, q.img.size, q.img.size);
    }
    ctx.font = `600 ${q.cta.size}px ${SHARE_CARD_FONT_STACK}`;
    ctx.fillStyle = palette.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(q.cta.text, q.cta.x, q.cta.y);
  }

  return canvas;
}

export async function renderShareCardCanvas(data, format, styleId = 'glass', opts = {}) {
  const [photo, photos, logoWhite, logoDark, bizLogo, qr, profileQr, badges] = await Promise.all([
    loadShareCardPhoto(data?.photoUrl),
    // Las fotos del grid (hasta 4, en orden): si una no se puede leer,
    // null en su posición y la celda sale con el bloque de la inicial.
    Promise.all((data?.photoUrls || []).slice(0, 4).map((u) => loadShareCardPhoto(u))),
    loadShareCardLogoWhite(),
    loadShareCardLogoDark(),
    loadShareCardBizLogo(data?.bizLogoUrl),
    // PR #159: el QR es una data URL generada en el cliente (sin red):
    // si no se pudo generar, la tarjeta sale con el bloque blanco
    // vacío, nunca rota.
    loadShareCardQr(data?.qrDataUrl),
    // QR del perfil (Clara y Oscura con QR, diseño de referencia, 22 nov 2026):
    // data URL generada en el cliente, igual que el del menú.
    loadShareCardQr(data?.profileQrDataUrl),
    // Pie (22 nov 2026): los badges de App Store y Google Play. En
    // español solo para negocios (opts.badges 'es'); eventos y tours
    // siguen con los de siempre.
    loadShareCardFooterBadges(opts.badges || 'en'),
  ]);
  // Si el logo no cargó, la geometría es la de sin círculo: sin hueco
  // vacío y sin círculo a medias.
  let layoutData = bizLogo ? data : { ...data, bizLogoUrl: null };
  // Sin imagen del QR del perfil, la geometría es la centrada de
  // siempre: sin hueco vacío a la derecha.
  if (data?.profileQrDataUrl && !profileQr) {
    layoutData = { ...layoutData, profileQrDataUrl: null };
  }
  const layout = computeShareCardLayout(layoutData, format, styleId);
  return drawShareCardCanvas(
    layoutData,
    format,
    { photo, photos, logoWhite, logoDark, bizLogo, qr, profileQr, appStore: badges?.appStore || null, googlePlay: badges?.googlePlay || null },
    layout,
    styleId,
  );
}

// El QR del menú como imagen para el canvas: la data URL se genera en
// el cliente con qrcode-generator, así que no necesita CORS. Si no hay
// QR (estilo sin menú), null.
async function loadShareCardQr(qrDataUrl) {
  if (!qrDataUrl) return null;
  try {
    return await loadImage(qrDataUrl);
  } catch {
    return null;
  }
}

// Guarda anti-blanco: si el canvas saliera vacío (todo transparente),
// se lanza error en vez de descargar un PNG en blanco. El degradado de
// fondo cubre toda la tarjeta, así que un dibujo correcto es opaco.
export function assertCanvasNotBlank(canvas) {
  const ctx = canvas.getContext('2d');
  // Muestra chica, no el lienzo entero (14 dic 2026, iOS): leer
  // 1080×1920 con getImageData copia ~8 MB y en WKWebView suma
  // presión de memoria justo al compartir, con el canvas, el PNG y
  // la hoja del sistema vivos a la vez. El fondo degradado cubre
  // toda la tarjeta, así que una franja central basta para saber
  // si se dibujó algo.
  const sampleH = Math.min(canvas.height, 64);
  const y = Math.max(0, Math.floor((canvas.height - sampleH) / 2));
  const { data } = ctx.getImageData(0, y, canvas.width, sampleH);
  for (let i = 3; i < data.length; i += 400) {
    if (data[i] > 10) return;
  }
  throw new Error('blank-canvas');
}

// Genera el PNG de la tarjeta dibujando en canvas (nada de DOM ni de
// html-to-image): lo que se descarga es lo mismo que la vista previa.
// El estilo es el elegido en la hoja ('glass' por defecto).
export async function exportShareCardPng(data, format, styleId = 'glass', opts = {}) {
  const canvas = await renderShareCardCanvas(data, format, styleId, opts);
  assertCanvasNotBlank(canvas);
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('empty-blob'))),
      'image/png',
    );
  });
  return blob;
}

// Comparte el PNG con el menú del sistema; si el navegador no puede
// compartir archivos, descarga el PNG (el usuario lo comparte manual
// desde su galería). En web no se puede publicar directo a Instagram:
// por eso el botón dice «Compartir» o «Descargar imagen».
export async function shareOrDownloadPng(blob, filename) {
  if (isNativeApp()) {
    await shareNativePng(blob, filename);
    return 'shared';
  }
  const file = new File([blob], filename, { type: 'image/png' });
  if (canShareImageFiles()) {
    await navigator.share({ files: [file] });
    return 'shared';
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}

async function blobToBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

// PNG a Cache con Filesystem y hoja nativa con Share; temporal borrado
// después. Cancelar («Share canceled») se traduce a AbortError, como web.
async function shareNativePng(blob, filename) {
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const { Share } = await import('@capacitor/share');
  const data = await blobToBase64(blob);
  const saved = await Filesystem.writeFile({ path: filename, data, directory: Directory.Cache });
  try {
    await Share.share({ files: [saved.uri], dialogTitle: 'Compartir imagen' });
  } catch (e) {
    if (String(e?.message || '').toLowerCase().includes('cancel')) {
      const abort = new Error('Share canceled');
      abort.name = 'AbortError';
      throw abort;
    }
    throw e;
  } finally {
    try { await Filesystem.deleteFile({ path: filename, directory: Directory.Cache }); } catch { /* caché */ }
  }
}
