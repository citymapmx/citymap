// Rapidez H11 (10 dic 2026, análisis ~/workspace/citymap-analisis-rapidez/REPORTE.md):
// la revalidación diferida vuelve a pedir lo mismo a los ~12–25 s y
// re-publica las listas aunque nada haya cambiado: cada set() re-renderiza
// la home y remezcla las listas tras el montaje («Mejor calificados»,
// rueda, «Cerca de ti»). La revalidación debe publicar SOLO lo que cambió.
// Comparar JSON completo no sirve: cityPins son ~870 filas con fotos y el
// stringify costaría más que el re-render que evita. La huella ligera es
// (id, updated_at) en orden: un cambio, un alta, una baja o un reorden la
// cambian. `updated_at` se mantiene en `businesses` y `events` (verificado
// por PostgREST 10 dic 2026: valores recientes, sin nulos) y va en los
// SELECT de pines, eventos y experiencias. Las tablas sin `updated_at`
// (banners, categorías, rifas...) usan JSON, que son pocas filas; si son
// muchas sin `updated_at` (caché vieja), la huella es null = distinto y se
// publica como hoy, sin arriesgar datos viejos.

// Huella de una lista de filas, o null si no se puede comparar barato.
export function rowsFingerprint(rows) {
  if (!Array.isArray(rows)) return null;
  if (rows.length === 0) return '';
  if (rows[0] && typeof rows[0] === 'object' && 'updated_at' in rows[0]) {
    return rows.map((r) => `${r.id}@${r.updated_at || ''}`).join('|');
  }
  // Sin updated_at (caché vieja o tabla sin la columna): JSON solo si es
  // barato; si no, null (= distinto, se publica como hoy).
  if (rows.length > 100) return null;
  try {
    return JSON.stringify(rows);
  } catch {
    return null;
  }
}

// true si dos listas de filas son el mismo contenido en el mismo orden.
export function sameRows(a, b) {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  const fa = rowsFingerprint(a);
  const fb = rowsFingerprint(b);
  return fa !== null && fb !== null && fa === fb;
}
