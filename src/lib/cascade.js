// Entrada en cascada del lote inicial (demo #2 de "15 animaciones para
// citymap", elegida por Jonathan, nov 2026): al abrir una pantalla, las
// tarjetas del lote inicial suben una tras otra con un mini retraso entre
// cada una, en vez de aparecer todas a la vez.
//
// Animación: Animista fade-in-bottom (verificado en animista.net —
// existe en /play/entrances/fade-in/fade-in-bottom): opacidad 0 +
// translateY → opacidad 1 + translateY(0), con su easing exacto
// cubic-bezier(0.390, 0.575, 0.565, 1.000). El canon de Animista usa
// translateY(50px) y 0.6 s; aquí van los valores de la demo que Jonathan
// eligió (22px, 0.55 s), más suaves para una lista. El retraso
// escalonado (~0.13 s por tarjeta, con tope de 0.6 s para no hacer
// esperar en listas largas) también es de la demo.
//
// Solo el lote inicial: lo que llega con "Ver más" entra con load-more-in
// (fade/slide hacia abajo, abajo), nunca con esta cascada. Solo
// transform/opacity: no mueve el layout ni cambia la altura que Virtuoso mide.
export const CASCADE_STEP_S = 0.13;
export const CASCADE_MAX_DELAY_S = 0.6;
export const CASCADE_DURATION_S = 0.55;

// Retraso de entrada de la tarjeta `index` del lote inicial, en segundos.
export const cascadeDelayS = (index) =>
  Math.round(Math.min(index * CASCADE_STEP_S, CASCADE_MAX_DELAY_S) * 100) / 100;

// Ventana de entrada: retraso máximo + duración, con margen. Pasado ese
// tiempo la clase se quita para que las filas no re-animen al remontarse
// (Virtuoso recicla filas al bajar y subir).
export const CASCADE_WINDOW_MS = 1300;

// Entrada del lote nuevo de "Ver más" (13 dic 2026, Jonathan: los nuevos
// aparecían bruscamente y quiere que aparezcan exactamente desde el botón
// con transición suave hacia abajo). Antes era scale-in-ver-top: las 20
// tarjetas se aplastaban con scaleY a la vez (deformación + trabajo de
// composición en gama baja). Ahora es fade + translateY(-12px -> 0), o sea
// bajan a su sitio desde donde estaba el botón, escalonadas por fila.
// Solo animan las primeras tarjetas del lote (las visibles y la fila
// siguiente); el resto ya está bajo el pliegue y animarlo solo gastaría
// GPU en un moto g54. El retraso tiene tope para que la última no espere.
export const LOAD_MORE_DURATION_S = 0.42;
export const LOAD_MORE_STEP_S = 0.055;
export const LOAD_MORE_MAX_DELAY_S = 0.22;
export const LOAD_MORE_ANIMATED_MAX = 8;

// Retraso de la tarjeta `position` dentro del lote nuevo. En rejillas de
// 2 columnas (eventos) las dos de una fila entran juntas: perRow=2.
export const loadMoreDelayS = (position, perRow = 1) => {
  const row = Math.floor(Math.max(0, position) / Math.max(1, perRow));
  return Math.round(Math.min(row * LOAD_MORE_STEP_S, LOAD_MORE_MAX_DELAY_S) * 1000) / 1000;
};

// Ventana de entrada: retraso máximo + duración, con margen. Pasado ese
// tiempo la clase se quita; si la vista queda tapada (keep-alive #732) la
// animación CSS pausa pero este temporizador JS sigue y quita la clase,
// así al volver las tarjetas están en su estado final, nunca invisibles.
export const LOAD_MORE_WINDOW_MS = 800;
