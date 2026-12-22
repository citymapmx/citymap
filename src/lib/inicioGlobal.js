// Inicio global simple «A» (21 dic 2026, Jonathan eligió la preview A):
// logotipo, «¿A dónde vas?», buscador grande y parrilla limpia de
// ciudades. Nada más: sin héroe rotando, sin Destacados y sin el muro
// de secciones. Este módulo guarda la lógica pura para poder probarla
// sin montar la vista.

// Las 8 ciudades de la parrilla, en el orden de la preview aprobada.
// Solo son slugs: foto, nombre y conteos salen de la base en vivo; si
// una ciudad deja de estar activa, simplemente no se pinta.
export const FEATURED_CITY_SLUGS = [
  'guadalajara',
  'tepic',
  'zapopan',
  'puerto-vallarta',
  'ciudad-de-mexico',
  'madrid',
  'paris',
  'new-york',
];

const norm = (s) => (s || '')
  .toLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim();

// Ciudades destacadas presentes en la lista activa, en orden de preview.
export function pickFeaturedCities(cities) {
  const bySlug = new Map((cities || []).map((c) => [c.slug, c]));
  return FEATURED_CITY_SLUGS.map((slug) => bySlug.get(slug)).filter(Boolean);
}

// «Ver todas»: todas las ciudades activas, primero las de más contenido
// (negocios + eventos) y a igualdad por nombre. Sin conteos todavía,
// orden alfabético: nunca se inventa un orden por popularidad.
export function sortCitiesForAll(cities, counts) {
  return [...(cities || [])].sort((a, b) => {
    const ta = counts?.[a.slug]?.total;
    const tb = counts?.[b.slug]?.total;
    if (typeof ta === 'number' && typeof tb === 'number' && tb !== ta) return tb - ta;
    if (typeof ta === 'number' && typeof tb !== 'number') return -1;
    if (typeof ta !== 'number' && typeof tb === 'number') return 1;
    return (a.name || '').localeCompare(b.name || '');
  });
}

// Buscador de la lista completa: nombre, estado o país, sin acentos.
export function filterCities(cities, query) {
  const q = norm(query);
  if (!q) return cities || [];
  return (cities || []).filter((c) => [c.name, c.state, c.country]
    .some((v) => norm(v).includes(q)));
}

// Consultas de conteo (HEAD con count=exact, solo devuelven un número):
// - negocios publicados de la ciudad: approved y plan distinto de menu,
//   igual que el listado de negocios de la app.
// - eventos públicos vigentes: approved + active + no privados, de hoy
//   en adelante o en curso (varios días cuentan mientras no terminen).
//   city_slug puede ser lista con comas (eventos multi-ciudad): `like`.
export function cityCountQueries(slug, today) {
  return {
    biz: `?status=eq.approved&plan=neq.menu&city_slug=eq.${slug}`,
    ev: `?status=eq.approved&active=eq.true&visibility=neq.private&city_slug=like.*${slug}*&or=(date.gte.${today},and(date.lte.${today},end_date.gte.${today}))`,
  };
}

// Un conteo solo se muestra si llegó de verdad: si una de las dos
// consultas falla, la tarjeta va sin línea de conteos, nunca con un
// número inventado o a medias.
export function mergeCityCount(biz, ev) {
  if (typeof biz !== 'number' || typeof ev !== 'number') return null;
  return { biz, ev, total: biz + ev };
}
