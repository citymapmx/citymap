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
// Regla de producción del clip (encabezado): 5–8 s, sin audio, sujeto
// (letrero/fachada) centrado, tope ~300 KB. El encabezado mide el
// ancho de la pantalla × 300 px (máx. 600 de ancho): en celular
// (~390 px) es ≈13:10 y en pantallas anchas llega a 2:1, con
// object-fit cover recortando lados o arriba/abajo según el caso.
// Recorte recomendado: 640×480 (4:3), que en celular casi no pierde
// nada; un 640×400 (16:10, como el de Barbarella) también sirve,
// cover le recorta los lados en celular.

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

// Embed (YouTube/TikTok/Instagram) en la sección «Conoce el lugar»:
// plan de pago + video que NO es archivo directo (el directo ya va
// en el encabezado, sin duplicarlo en la sección).
export function embedSectionApplies(plan, url) {
  return clipSectionApplies(plan, url) && !isDirectClipUrl(url);
}

// No descargar ni reproducir solo cuando la conexión es lenta, hay
// ahorro de datos o el usuario pidió menos movimiento: se queda la
// foto de respaldo y tocarla reproduce.
export function shouldAutoplayClip({ saveData = false, effectiveType = '', reducedMotion = false } = {}) {
  if (saveData || reducedMotion) return false;
  return effectiveType !== 'slow-2g' && effectiveType !== '2g';
}
