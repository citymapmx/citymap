// Clip del establecimiento en la ficha (15 dic 2026). Primero fue la
// sección «Conoce el lugar» (opción D, #782); esa misma noche
// Jonathan eligió mejor la opción A: el clip nativo ocupa el
// encabezado de la ficha (el espacio de la foto grande) con autoplay
// mudo al abrir. Es diferenciador de planes de pago; la lista de
// tarjetas sigue solo con fotos para no alentarla.
//
// Fuente: el mismo campo `video_url` que ya existe. Si es un archivo
// directo (.mp4/.webm, p. ej. Supabase Storage) va nativo en el
// encabezado; si es YouTube/TikTok/Instagram no puede ir de
// encabezado con autoplay mudo fiable, así que se queda como embed
// en la sección «Conoce el lugar» tras VER MENÚ, como en la #782.
//
// Regla de producción del clip (encabezado, afinada el 16 dic 2026
// tras comparar variantes reales): 8 s, sin audio, recorte al centro
// exacto del reel vertical sin la parte superior, 4:3. El encabezado
// mide el ancho de la pantalla × 300 px: en celular (~390 px CSS,
// ~1170 físicos) bajar la fuente a 720×540 se notaba suave, así que
// se conserva la resolución nativa del recorte, hasta 1080×810.
// Receta: descargar el mejor formato que dé Instagram, denoise ligero
// (hqdn3d=1.5:1.5:6:6, la fuente ya viene comprimida), H.264 preset
// slow, CRF 26 en 1080×810 y CRF 23 en 720×540 (con unsharp ligero
// 0.5 solo en 720), faststart. Peso típico 0.9–2.2 MB: son pocos
// negocios y solo carga en la ficha, Jonathan prefirió calidad.
// Fuente baja (<720, p. ej. Varadero: Instagram solo da 360×640):
// el techo lo pone la fuente; hqdn3d=2:2:8:8 + lanczos a 720×540 +
// unsharp 0.7 + CRF 22 se ve mejor y pesa menos que escalar sin más.
// Si se quiere más nitidez que eso, hace falta el video original.

const PAID_PLANS = ['pro', 'elite', 'fideliza', 'premium', 'destacado'];

export function isDirectClipUrl(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    const { pathname } = new URL(url);
    return /\.(mp4|webm)$/i.test(pathname);
  } catch {
    return /\.(mp4|webm)(\?|#|$)/i.test(url);
  }
}

// Diferenciador de pago: solo planes de pago con video_url muestran
// clip (encabezado nativo o embed). Un negocio gratuito con video
// (p. ej. Yamileth Ruiz Repostería, TikTok) no lo muestra, como ya
// quedó en la #782.
export function clipSectionApplies(plan, url) {
  return Boolean(url) && PAID_PLANS.includes(plan);
}

// Clip nativo en el encabezado: plan de pago + archivo directo.
export function headerClipApplies(plan, url) {
  return clipSectionApplies(plan, url) && isDirectClipUrl(url);
}

// Embed (YouTube/TikTok) en la sección «Conoce el lugar»: plan de
// pago + video que NO es archivo directo (el directo ya va en el
// encabezado, sin duplicarlo en la sección). Instagram ya no va
// aquí: desde el 17 dic 2026 el reel del campo «Video Promocional»
// se muestra dentro de la galería (galleryVideo.js), sin sección
// aparte ni duplicado.
export function embedSectionApplies(plan, url) {
  return clipSectionApplies(plan, url) && !isDirectClipUrl(url)
    && !/instagram\.com\/(?:reel|reels|p|tv)\//i.test(url || '');
}

// No descargar ni reproducir solo cuando la conexión es lenta, hay
// ahorro de datos o el usuario pidió menos movimiento: se queda la
// foto de respaldo y tocarla reproduce.
export function shouldAutoplayClip({ saveData = false, effectiveType = '', reducedMotion = false } = {}) {
  if (saveData || reducedMotion) return false;
  return effectiveType !== 'slow-2g' && effectiveType !== '2g';
}
