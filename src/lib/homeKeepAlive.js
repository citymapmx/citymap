// Inicio sin recarga (13 dic 2026, Jonathan: «cuando estoy en el
// inicio y regreso vuelve a cargar y aparece eso por un segundo»,
// captura con los tres puntos). HomeView se desmontaba al salir a
// otra sección (Mapa/Eventos/Revista/Perfil) y se remontaba al
// volver: aunque el chunk y los datos ya estaban en memoria/caché,
// el remontaje repintaba todo desde cero y el Suspense del router
// enseñaba los tres puntos. Como Revista, el inicio de ciudad queda
// montado una vez visitado y solo se oculta al salir; al regresar
// pinta lo que ya hay, sin pantalla de carga. Los tres puntos quedan
// para el arranque en frío (primera visita, chunk aún sin bajar).
//
// Esta decisión es pura para poder probarla sin montar el router:
// - shouldMount: montar si ya se visitó o si ahora es visible. En
//   enlace frío (ficha/eventos sin pasar por el inicio) NO se monta:
//   su chunk no se descarga en vano (ficha lenta S2, 2 dic 2026).
// - visible: solo en rutas de inicio de ciudad (no en el muro
//   global «/», que tiene su propia vista).
// - background: tapado por la ficha o fuera de pantalla; HomeView
//   pone .home-covered y las animaciones pausan (13 dic 2026).
export function homeKeepAliveState({ showHomeView = false, isGlobalHome = false, showDetail = false, homeMounted = false } = {}) {
  const visible = Boolean(showHomeView && !isGlobalHome);
  return {
    shouldMount: Boolean(homeMounted || visible),
    visible,
    background: Boolean(showDetail || !visible),
  };
}
