// Estadísticas de reseñas tras publicar una nueva. Devuelve null
// cuando NO se debe tocar el rating guardado:
// - la relectura de reseñas falló (all === null): antes se escribía
//   conteo 1 y se pisaba el rating real del negocio/experiencia.
// - la relectura trajo el tope de 100: el promedio saldría parcial.
// Las reseñas guardadas no se borran ni se tocan; esto solo decide
// si se actualiza el promedio mostrado.
export function computeReviewStats(all, newReview) {
  if (!Array.isArray(all)) return null;
  if (all.length >= 100) return null;
  const allWithNew = all.find(r => r.user_id === newReview.user_id && r.text === newReview.text)
    ? all
    : [...all, newReview];
  const count = allWithNew.length;
  if (count === 0) return null;
  const avg = Math.round((allWithNew.reduce((s, r) => s + (r.stars || 0), 0) / count) * 10) / 10;
  return { avg, count };
}
