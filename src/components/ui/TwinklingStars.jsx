// Estrellas titilantes (nov 2026, Jonathan: elegidas de la página de
// opciones de fondos para el detalle del evento): puntitos blancos
// pequeños con pulso de opacidad, sutiles, sin subir. Solo se pintan en
// modo oscuro (en claro las estrellas blancas no se verían); el que las
// usa decide el gate con `dark`. CSS puro, pointer-events: none, sin
// tapar el contenido ni los botones; respeta prefers-reduced-motion
// (sin animación si el sistema lo pide), igual que la página de opciones.
//
// La variante dorada de Navidad se retiró el 1 dic 2026 (Jonathan:
// «quita el trineo y los destellos dorados»): siempre blancas.
//
// POSICIONAMIENTO (dic 2026, bug de la capa suelta al final): la capa
// era `position: fixed; inset: 0`, pero el modal vive bajo un ancestro
// con `transform` distinto de `none` (el viewStyle de App.jsx) y el
// propio modal anima con framer-motion; en Safari un transform en un
// ancestro convierte a ese ancestro en el containing block
// de los descendientes `fixed`, así que la capa dejaba de ser relativa
// al viewport y se repartía por toda la altura de la página: solo se
// veía en el hueco vacío del final, después de «CONSULTAR ENTRADAS».
// Por eso la capa es `position: sticky` DENTRO del contenedor con
// scroll del modal (el modal es el que hace `overflowY: auto`): con
// `top: 0` y alto de viewport se queda pegada arriba del área visible
// al hacer scroll, y con `marginBottom: -100vh` no ocupa espacio en el
// flujo, así el contenido empieza donde siempre. Un ancestro con
// transform NO rompe `sticky` como rompe `fixed`, así que el arreglo es
// local al detalle y no toca viewStyle ni la animación de entrada.

const twinkleStars = [...Array(42)].map((_, i) => ({
  size: Math.random() * 1.8 + 1,
  left: Math.random() * 100,
  top: Math.random() * 100,
  duration: Math.random() * 3 + 2.5,
  delay: Math.random() * 5,
}));

const TwinklingStars = () => {
  return (
    <div aria-hidden="true" style={{ position: "sticky", top: 0, height: "100vh", marginBottom: "-100vh", zIndex: 0, overflow: "hidden", pointerEvents: "none" }}>
      <style>{`
        @keyframes twinkleStar {
          0%, 100% { opacity: 0.12; }
          50% { opacity: 0.9; }
        }
        .twinkle-star {
          position: absolute;
          background: rgba(255, 255, 255, 0.9);
          border-radius: 50%;
          box-shadow: 0 0 6px rgba(255, 255, 255, 0.5);
          animation: twinkleStar 3s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .twinkle-star { animation: none; opacity: 0.5; }
        }
      `}</style>
      {twinkleStars.map((s, i) => {
        return (
          <span
            key={i}
            className="twinkle-star"
            style={{
              width: s.size,
              height: s.size,
              left: `${s.left}%`,
              top: `${s.top}%`,
              animationDuration: `${s.duration}s`,
              animationDelay: `-${s.delay}s`,
            }}
          />
        );
      })}
    </div>
  );
};

export default TwinklingStars;
