// Alcance de las reseñas del store global (16 dic 2026, caso Mantela):
// `reviews` en useDataStore es UNA sola lista compartida por la ficha
// de negocio y la de experiencia, y sobrevive al cerrar la ficha. Sin
// acotar por dueño pasaban dos cosas: al reabrir un negocio se pintaba
// un instante la lista guardada y luego la limpieza de useAppSEO la
// borraba («se vieron las reseñas y en un segundo se ocultaron»),
// hasta que la consulta directa volvía a traerlas; y al abrir otro
// negocio podían pintarse las reseñas del anterior. Cada fila trae su
// dueño (biz_id o experience_id): la ficha solo pinta las suyas, así
// lo guardado del mismo negocio se ve al instante y nunca desaparece,
// y lo de otro negocio nunca se pinta.
export function reviewsForBusiness(reviews, bizId) {
  if (!Array.isArray(reviews) || !bizId) return [];
  return reviews.filter((r) => r?.biz_id === bizId);
}

export function reviewsForExperience(reviews, expId) {
  if (!Array.isArray(reviews) || !expId) return [];
  return reviews.filter((r) => r?.experience_id === expId);
}
