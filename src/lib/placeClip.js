// Clip «Conoce el lugar» (15 dic 2026, Jonathan eligió la opción D):
// sección en la ficha, después de VER MENÚ y antes de la galería,
// como diferenciador de planes de pago. La lista de tarjetas sigue
// solo con fotos para no alentarla.
//
// Fuente: el mismo campo `video_url` que ya existe. Si es un archivo
// directo (.mp4/.webm, p. ej. Supabase Storage) se reproduce nativo,
// mudo y en repetición; si es YouTube/TikTok/Instagram se queda el
// embed de siempre, ahora bajo el título de la sección.
// Regla de producción del clip: 5–8 s, sin audio, recortado al
// aspecto de la sección (16:10), 640×400, tope ~300 KB.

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

export function clipSectionApplies(plan, url) {
  return Boolean(url) && PAID_PLANS.includes(plan);
}

// No descargar ni reproducir solo cuando la conexión es lenta, hay
// ahorro de datos o el usuario pidió menos movimiento: se queda la
// foto de respaldo y tocarla reproduce.
export function shouldAutoplayClip({ saveData = false, effectiveType = '', reducedMotion = false } = {}) {
  if (saveData || reducedMotion) return false;
  return effectiveType !== 'slow-2g' && effectiveType !== '2g';
}
