// Fotos de la sección «Galería» del detalle del artículo (Revista):
// la foto de portada (gallery[0], la misma del hero) NO se repite en la
// galería. Se excluye por URL: cualquier foto cuya URL sea igual a la de
// la portada queda fuera (si la portada apareciera duplicada en el arreglo,
// también se quitan las copias). El arreglo `gallery` de la base no se
// toca: solo cambia lo que se muestra.
export function galleryWithoutCover(gallery) {
  if (!Array.isArray(gallery) || gallery.length === 0) return [];
  // La galería puede traer objetos {url} además de strings (INICIO-E5):
  // se normaliza a strings aquí, como hace Gallery.jsx:42 — si no, el
  // objeto llegaba tal cual a la foto y la comparación con la portada
  // tampoco funcionaba (dos objetos nunca son === aunque tengan la
  // misma URL).
  const urls = gallery.map((u) => (typeof u === 'string' ? u : u?.url)).filter(Boolean);
  const cover = urls[0];
  return urls.filter((url) => url !== cover);
}
