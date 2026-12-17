// Secciones estables al llegar más datos (14 dic 2026, Jonathan:
// «¿Por qué hay secciones que parpadean?»).
//
// Las secciones por horario y «¿Qué se te antoja?» pintan primero con
// el pool de respaldo (los 20 pines pesados de loadMapPins) y un
// instante después llega la ciudad completa ligera (cityPins, que es
// timeBasedBiz). La lista por horario se ordena con semilla por id y
// se corta a 8: al crecer el pool, negocios nuevos con mejor
// pseudo-aleatorio entran al corte y otros salen — las tarjetas ya
// pintadas se intercambian de golpe. En antojos pasa igual con los
// lugares de cada grupo (top 6 por calificación del pool chico vs el
// completo). Eso es el parpadeo: no es la animación, es la membresía.
//
// La regla: lo ya pintado se queda (mismo orden, objetos frescos del
// pool nuevo); lo nuevo solo rellena huecos cuando algo de lo pintado
// ya no está (cerró, salió de la zona, cambió la ciudad/franja). La
// primera pintura manda durante la visita, igual que el orden del
// carrusel de menús. Sin ids previos devuelve la lista tal cual.
//
// Corrección 16 dic 2026 (Jonathan: «Para cerrar el día» puro Qin):
// la lista por horario ya no pinta ni registra lo del pool corto de
// respaldo — espera la ciudad completa con esqueleto — porque ese
// pool viene ordenado por plan (16 de 20 eran Qin) y congelarlo
// dejaba la fila dominada por una cadena. Ver HomeView.

// items con los ids previos primero (en su orden, solo los que siguen
// presentes) y el resto detrás en el orden entrante; corta a `limit`.
export function stabilizeByIds(prevIds, items, limit) {
  if (!Array.isArray(items) || items.length === 0) return items || [];
  if (!Array.isArray(prevIds) || prevIds.length === 0) {
    return limit ? items.slice(0, limit) : items;
  }
  const byId = new Map(items.map((item) => [item.id, item]));
  const kept = [];
  const keptIds = new Set();
  for (const id of prevIds) {
    const item = byId.get(id);
    if (item && !keptIds.has(id)) {
      kept.push(item);
      keptIds.add(id);
    }
  }
  if (kept.length === 0) return limit ? items.slice(0, limit) : items;
  const rest = items.filter((item) => !keptIds.has(item.id));
  const out = [...kept, ...rest];
  return limit ? out.slice(0, limit) : out;
}

// Antojos: estabiliza el orden de los grupos ya pintados y los
// lugares de cada grupo (los 6 que la sección muestra). `prev` es
// { order: [groupId], places: { [groupId]: [bizId] } } o null.
export function stabilizeAntojoGroups(prev, groups) {
  if (!Array.isArray(groups) || groups.length === 0) return groups || [];
  const ordered = stabilizeByIds(prev?.order, groups);
  return ordered.map((group) => ({
    ...group,
    places: stabilizeByIds(prev?.places?.[group.id], group.places || [], 6),
  }));
}

// Foto de lo pintado para la siguiente oleada de datos.
export function snapshotAntojoGroups(groups) {
  const places = {};
  for (const group of groups || []) {
    places[group.id] = (group.places || []).slice(0, 6).map((b) => b.id);
  }
  return { order: (groups || []).map((g) => g.id), places };
}
