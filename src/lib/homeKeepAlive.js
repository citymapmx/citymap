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

// Parpadeo al regresar a una sección (14 dic 2026, Jonathan: «¿Por
// qué hay secciones que parpadean?»). La sección keep-alive se oculta
// con display:none, y un subárbol sin caja CANCELA sus animaciones
// CSS: al volver a mostrarse, cada animación finita de entrada
// arranca de cero — el título del héroe se desenfoca otra vez
// (text-focus-in, 1 s), el nombre de la ciudad recorre su degradado
// (8 s) y en Eventos/Revista el subtítulo sube fundiéndose
// (expFadeUp). La pausa de .home-covered no lo evita: display:none
// manda sobre animation-play-state. La aurora y el cristal no son la
// causa: viven fuera del keep-alive y solo pausan.
//
// Una vez que la sección ya se ocultó una vez, su entrada ya se vio:
// queda «asentada» (settled) y el CSS de index.css apaga solo esas
// animaciones finitas de entrada dentro de .keepalive-settled, en su
// estado final (que es el estado base: opacidad 1, sin desenfoque).
// Las animaciones vivas (aurora, brillo de tarjetas, carruseles) y
// las transitorias de lote (cascade-in/load-more-in, cuya clase se
// quita sola al vencer su ventana) no se tocan.
export function keepAliveSettled(prev, { mounted = false, visible = false } = {}) {
  return Boolean(prev || (mounted && !visible));
}
