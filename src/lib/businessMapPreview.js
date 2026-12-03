// Preview del mapa en la ficha del negocio (29 nov 2026, Jonathan:
// «Imagen guardada con el emoji encima»).
//
// La preview NO se pide a Google en cada vista: es una imagen estática
// guardada UNA sola vez por negocio en Storage
// (`media/cityguide/<slug>-map.webp`), generada por el script
// `scripts/generate-business-map-previews.mjs` (en tandas de 100, a
// partir del 2 dic 2026, cuando vuelva Supabase). La ficha solo pinta la
// imagen guardada con el emoji del negocio encima; si el negocio aún no
// tiene imagen, la ficha se ve como hoy (el componente se esconde solo).
// Costo: Static Maps 10,000 gratis/mes, luego $2 por cada 1,000 — una
// imagen por negocio, guardada una vez, así que el consumo no sube con
// las vistas. La llave de Google NUNCA se usa en el cliente para esto.

export const MAP_PREVIEW_DIR = 'cityguide';
export const MAP_PREVIEW_SUFFIX = '-map.webp';
// Tamaño de la tanda de generación (decisión de Jonathan, 29 nov 2026:
// «En tandas de 100»).
export const MAP_PREVIEW_BATCH_SIZE = 100;

// Nombre del archivo en Storage para un negocio. Misma fuente en el
// componente y en el script (el `slug` de la base); sin slug, el id.
// Si no hay ni slug ni id, no hay imagen posible.
export function mapPreviewFileName(business) {
  if (!business || typeof business !== 'object') return null;
  const raw = String(business.slug || business.id || '').trim();
  if (!raw) return null;
  return `${raw}${MAP_PREVIEW_SUFFIX}`;
}

// URL pública de la imagen guardada, o null si el negocio no tiene
// slug/id. `supabaseUrl` se pasa como argumento para que la función sea
// pura y testeable (el componente pasa SUPABASE_URL).
export function mapPreviewUrl(business, supabaseUrl) {
  const file = mapPreviewFileName(business);
  if (!file || !supabaseUrl) return null;
  const base = String(supabaseUrl).replace(/\/$/, '');
  return `${base}/storage/v1/object/public/media/${MAP_PREVIEW_DIR}/${file}`;
}

// URL de la Static Maps API para generar la imagen de un negocio.
// La usa SOLO el script de generación (lado operador), nunca el cliente.
// `key` es la llave del sitio (misma que el mapa principal). Un evento
// de Static Maps por llamada. SIN marcador: la imagen se genera sin pin
// (2 dic 2026, Jonathan, captura de El Tacote — el pin rojo venía
// horneado en la imagen y se asomaba detrás del emoji que pinta la
// ficha encima); el único marcador es el emoji del componente.
export function buildStaticMapUrl({ lat, lng, key, width = 640, height = 360, zoom = 16, scale = 2 } = {}) {
  // OJO: Number(null) es 0 y Number('') es 0 — un negocio sin coordenadas
  // NO es (0, 0). Se rechazan null/undefined/'' antes de convertir.
  if (lat === null || lat === undefined || lat === '' || lng === null || lng === undefined || lng === '') return null;
  const la = Number(lat);
  const ln = Number(lng);
  if (!Number.isFinite(la) || !Number.isFinite(ln)) return null;
  if (!key) return null;
  const center = `${la},${ln}`;
  const params = new URLSearchParams({
    center,
    zoom: String(zoom),
    size: `${width}x${height}`,
    scale: String(scale),
    maptype: 'roadmap',
    key: String(key),
  });
  return `https://maps.googleapis.com/maps/api/staticmap?${params.toString()}`;
}

// ¿Tiene el negocio coordenadas válidas para generarle la imagen?
// OJO: Number(null) es 0 — null/undefined/'' NO son coordenadas.
export function hasMapCoords(business) {
  if (!business || typeof business !== 'object') return false;
  const { lat, lng } = business;
  if (lat === null || lat === undefined || lat === '' || lng === null || lng === undefined || lng === '') return false;
  return Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
}

// Manifiesto de generación: { version: 1, generated: { slug: { file, at, lat, lng } },
// failed: { slug: { at, error } } }.
export function emptyManifest() {
  return { version: 1, generated: {}, failed: {} };
}

export function isGenerated(manifest, slug) {
  if (!manifest || typeof manifest !== 'object' || !slug) return false;
  return Boolean(manifest.generated && manifest.generated[slug]);
}

export function recordGenerated(manifest, slug, entry) {
  const next = {
    version: 1,
    generated: { ...(manifest?.generated || {}) },
    failed: { ...(manifest?.failed || {}) },
  };
  next.generated[slug] = entry;
  delete next.failed[slug];
  return next;
}

export function recordFailed(manifest, slug, error) {
  const next = {
    version: 1,
    generated: { ...(manifest?.generated || {}) },
    failed: { ...(manifest?.failed || {}) },
  };
  next.failed[slug] = { at: new Date().toISOString(), error: String(error || 'error') };
  return next;
}

// Negocios pendientes de una tanda: con coordenadas, que no estén ya
// generados (salvo --force), en el orden en que vienen de la base.
export function pendingBusinesses(list, manifest, { force = false } = {}) {
  const arr = Array.isArray(list) ? list : [];
  return arr.filter((b) => {
    if (!hasMapCoords(b)) return false;
    const slug = String(b.slug || b.id || '').trim();
    if (!slug) return false;
    if (!force && isGenerated(manifest, slug)) return false;
    return true;
  });
}

// Una tanda de N (por defecto 100) a partir de un offset.
export function sliceBatch(list, offset = 0, size = MAP_PREVIEW_BATCH_SIZE) {
  const arr = Array.isArray(list) ? list : [];
  const start = Math.max(0, Math.floor(offset) || 0);
  const n = Math.max(1, Math.floor(size) || MAP_PREVIEW_BATCH_SIZE);
  return arr.slice(start, start + n);
}
