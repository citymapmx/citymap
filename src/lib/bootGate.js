// Entrada rápida con caché completa (13 dic 2026, reporte de Jonathan:
// «Ya entro pero tardó muchísimo» tras el arreglo de sesión #736).
//
// El fast-path de H2 ya restaura la ciudad guardada de forma síncrona
// dentro de loadData() y fija el gate del splash (dbReady +
// homeCoreCity + mapPinsCity + initialBizCount) ANTES de que salga la
// oleada de red, que con fast-path va diferida (idle, tope 1,5 s) y
// luego tarda lo que tarde la red. Pero el arranque de App.jsx hacía
// `await loadData()`: en "/" con ciudad guardada el splash se sostiene
// hasta authChecked, y authChecked esperaba esa promesa entera — la
// revalidación completa — aunque el contenido ya estaba pintado desde
// la caché. La caché no ahorraba la espera que debía ahorrar.
//
// Este predicado dice si, justo después de llamar a loadData(), el
// gate ya quedó satisfecho desde la caché. Solo entonces el arranque
// puede seguir sin esperar la promesa (la revalidación sigue corriendo
// por detrás y refresca igual). En frío, con caché vencida o
// incompleta, el gate no se cumple y se espera la red como siempre:
// Jonathan prefiere que cargue todo antes de soltar el splash, y eso
// no cambia.
export function isBootFastPathReady(state, citySlug) {
  if (!state || !citySlug) return false;
  return Boolean(
    state.dbReady &&
    state.homeCoreCity === citySlug &&
    state.mapPinsCity === citySlug &&
    state.initialBizCount !== null &&
    state.initialBizCount !== undefined
  );
}
