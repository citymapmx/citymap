// Eventos sin recarga (13 dic 2026, Jonathan: «Cuando te regresas de
// la tarjeta de un evento sale así [tres puntos] tampoco se guarda la
// sección de eventos y si abres uno muy abajo y te regresas se situa
// al inicio de los eventos»).
//
// Causa raíz: EventsView vivía dentro de <Routes>, bajo el Suspense
// COMPARTIDO del router. Al abrir la ficha de un evento, el overlay
// de detalle (DetailView, chunk perezoso) suspendía dentro de ese
// mismo Suspense y React sustituía todo el subárbol por el cargador
// de tres puntos: Eventos se desmontaba, la página se acortaba y el
// navegador recortaba el scroll a cero. Al volver, la sección
// remontaba desde cero (filtros, «Ver más» y posición perdidos).
// Además, salir a otra sección y regresar remontaba igual que le
// pasaba al inicio antes de #718.
//
// Como Inicio (#718) y Revista, Eventos queda montada una vez
// visitada, fuera de <Routes> y en su propio Suspense: solo se
// oculta al salir y al regresar de la ficha pinta lo que ya hay, sin
// tres puntos y en la misma posición. Los tres puntos quedan para
// la primera visita (chunk aún sin bajar).
//
// Esta decisión es pura para poder probarla sin montar el router:
// - parseEventsPath: /eventos, /eventos/:ciudad y el alias viejo
//   /explorar(/:ciudad), que pintaba la misma vista.
// - shouldMount: montar si ya se visitó o si ahora es visible. En
//   enlace frío a la ficha de un evento (sin pasar por Eventos) NO
//   se monta detrás: su chunk no se descarga en vano, mismo criterio
//   que el inicio en ficha fría (ficha lenta S2, 2 dic 2026).
// - visible: la ruta de fondo es Eventos; bajo la ficha de un evento
//   abierto desde ahí sigue visible como fondo (inert), igual que el
//   inicio bajo la ficha de un negocio.
// - background: tapada por la ficha o fuera de pantalla; EventsView
//   pone .home-covered y las animaciones pausan (13 dic 2026).
export function parseEventsPath(pathname) {
  const m = String(pathname || '').match(/^\/(?:eventos|explorar)(?:\/([^/]+))?\/?$/);
  if (!m) return null;
  return { city: m[1] || '' };
}

export function eventsKeepAliveState({ isEventsPath = false, showDetail = false, eventsMounted = false } = {}) {
  const visible = Boolean(isEventsPath);
  return {
    shouldMount: Boolean(eventsMounted || visible),
    visible,
    background: Boolean(showDetail || !visible),
  };
}
