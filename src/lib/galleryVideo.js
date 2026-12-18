// Visor de Instagram dentro de la galería de la ficha (17 dic 2026,
// Jonathan, capturas de Marié Restaurante): en «Galería de fotos» una
// primera celda con play y al tocarla el reel se abre y reproduce en
// el visor de pantalla completa de la galería, sin salir de CityMap
// y sin sección aparte.
//
// Dos campos en Admin (opción A, 17 dic 2026): «Video Promocional»
// (video_url) para el clip .mp4 del encabezado y YouTube/TikTok en
// «Conoce el lugar», y «Reel de Instagram (galería)» guardado en
// social_links.instagram_reel_url (JSONB existente, mismo patrón que
// google_place_id: sin migración ni paso SQL). Así clip de
// encabezado y reel de galería conviven. Compatibilidad: si el
// campo nuevo está vacío pero video_url trae un reel de Instagram
// (lo cargado con la #813), sigue mostrándose en la galería. Solo
// planes de pago, como el resto de video en la ficha. El iframe
// oficial carga solo cuando el visor llega a ese elemento (al tocar
// la celda); antes, cero peso.

const PAID_PLANS = ['pro', 'elite', 'fideliza', 'premium', 'destacado'];

// Normaliza una URL de reel/post de Instagram a su embed oficial.
// Acepta /reel/, /reels/, /p/ y /tv/ con o sin www, con query o
// fragmento. Cualquier otra cosa (perfil, otra red, texto) da null:
// la galería queda como siempre, sin romperse.
export function instagramEmbedUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const match = url.trim().match(/instagram\.com\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i);
  if (!match) return null;
  return `https://www.instagram.com/p/${match[1]}/embed/`;
}

export function galleryVideoApplies(plan, url) {
  return PAID_PLANS.includes(plan) && Boolean(instagramEmbedUrl(url));
}

// Elementos de la galería de la ficha: el video de Instagram primero
// (si aplica) y luego las fotos de galería (todas menos la portada,
// como ya se hacía). La miniatura del video es la primera foto del
// negocio; sin foto, la celda sale con fondo y play. Este mismo
// arreglo alimenta la parrilla y el visor, para que índices,
// contador y miniaturas coincidan.
export function buildGalleryItems(business) {
  const photos = Array.isArray(business?.photos) ? business.photos : [];
  const galleryPhotos = photos.length > 1 ? photos.slice(1) : photos;
  const items = galleryPhotos
    .map((photo, index) => {
      const url = typeof photo === 'string' ? photo : photo?.url;
      return url ? { type: 'photo', url, alt: photo?.alt, label: photo?.label, width: photo?.width, height: photo?.height, photoIndex: index } : null;
    })
    .filter(Boolean);
  const nuevo = business?.social_links?.instagram_reel_url;
  const reelUrl = instagramEmbedUrl(nuevo) ? nuevo : business?.video_url;
  if (galleryVideoApplies(business?.plan, reelUrl)) {
    const cover = photos.find(photo => (typeof photo === 'string' ? photo : photo?.url));
    const coverUrl = typeof cover === 'string' ? cover : cover?.url;
    items.unshift({
      type: 'instagram',
      url: coverUrl || null,
      embedUrl: instagramEmbedUrl(reelUrl),
      label: 'Video de Instagram',
    });
  }
  return items;
}
