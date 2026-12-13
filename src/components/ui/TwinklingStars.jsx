import React from "react";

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


// 13 dic 2026 (auditoría de animaciones, bajos): las 42 estrellas se
// quedan, pero ya no anima cada una por su cuenta (42 capas de
// opacidad repintando). Van repartidas en 7 capas que titilan como
// grupo, cada capa con su ritmo: mismo número, tamaños y reparto de
// puntitos, 7 animaciones en vez de 42. Además la capa se pausa
// fuera de pantalla y con la pestaña oculta. OJO: no se usa la señal
// global de «tapado» (animationPause.js) porque el detalle del
// evento es justamente la vista que tapa al inicio: con esa señal
// las estrellas nacerían congeladas siempre.
const TWINKLE_LAYERS = 7;
const twinkleStars = [...Array(42)].map((_, i) => ({
  size: Math.random() * 1.8 + 1,
  left: Math.random() * 100,
  top: Math.random() * 100,
  layer: i % TWINKLE_LAYERS,
}));
const twinkleLayers = [...Array(TWINKLE_LAYERS)].map(() => ({
  duration: Math.random() * 3 + 2.5,
  delay: Math.random() * 5,
}));

const TwinklingStars = () => {
  const layerRef = React.useRef(null);
  const [paused, setPaused] = React.useState(false);
  React.useEffect(() => {
    let intersecting = true;
    const sync = () => setPaused(!intersecting || document.hidden);
    const onVisibility = () => sync();
    document.addEventListener("visibilitychange", onVisibility);
    let observer = null;
    if (layerRef.current && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver((entries) => {
        intersecting = entries[0].isIntersecting;
        sync();
      });
      observer.observe(layerRef.current);
    }
    sync();
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      observer?.disconnect();
    };
  }, []);
  return (
    <div ref={layerRef} aria-hidden="true" className={paused ? "twinkle-paused" : undefined} style={{ position: "sticky", top: 0, height: "100vh", marginBottom: "-100vh", zIndex: 0, overflow: "hidden", pointerEvents: "none" }}>
      <style>{`
        @keyframes twinkleStar {
          0%, 100% { opacity: 0.12; }
          50% { opacity: 0.9; }
        }
        .twinkle-layer {
          position: absolute;
          inset: 0;
          animation: twinkleStar 3s ease-in-out infinite;
        }
        .twinkle-paused .twinkle-layer { animation-play-state: paused; }
        .twinkle-star {
          position: absolute;
          background: rgba(255, 255, 255, 0.9);
          border-radius: 50%;
        }
        @media (prefers-reduced-motion: reduce) {
          .twinkle-layer { animation: none; opacity: 0.5; }
        }
      `}</style>
      {twinkleLayers.map((layer, layerIndex) => (
        <div
          key={layerIndex}
          className="twinkle-layer"
          style={{
            animationDuration: `${layer.duration}s`,
            animationDelay: `-${layer.delay}s`,
          }}
        >
          {twinkleStars.filter((s) => s.layer === layerIndex).map((s, i) => (
            <span
              key={i}
              className="twinkle-star"
              style={{
                width: s.size,
                height: s.size,
                left: `${s.left}%`,
                top: `${s.top}%`,
              }}
            />
          ))}
        </div>
      ))}
    </div>
  );
};

export default TwinklingStars;
