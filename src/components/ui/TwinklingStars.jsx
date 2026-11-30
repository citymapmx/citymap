// Estrellas titilantes (nov 2026, Jonathan: elegidas de la página de
// opciones de fondos para el detalle del evento): puntitos blancos
// pequeños con pulso de opacidad, sutiles, sin subir. Solo se pintan en
// modo oscuro (en claro las estrellas blancas no se verían); el que las
// usa decide el gate con `dark`. CSS puro, pointer-events: none, sin
// tapar el contenido ni los botones; respeta prefers-reduced-motion
// (sin animación si el sistema lo pide), igual que la página de opciones.
//
// Variante `gold` (Navidad, 1 dic–6 ene, elección de Jonathan 29 nov
// 2026): los destellos son dorados y rojos, como luces del árbol, un poco
// más grandes. Fuera de temporada sigue el blanco de siempre
// (`variant="white"`, el valor por defecto).

const GOLD_DOT = "#FFD166";
const RED_DOT = "#F87171";

const twinkleStars = [...Array(42)].map((_, i) => ({
  size: Math.random() * 1.8 + 1,
  left: Math.random() * 100,
  top: Math.random() * 100,
  duration: Math.random() * 3 + 2.5,
  delay: Math.random() * 5,
}));

const TwinklingStars = ({ variant = "white" }) => {
  const gold = variant === "gold";
  return (
    <div aria-hidden="true" style={{ position: "fixed", inset: 0, zIndex: 0, overflow: "hidden", pointerEvents: "none" }}>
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
        .twinkle-star-gold {
          box-shadow: 0 0 8px rgba(255, 209, 102, 0.65);
        }
        .twinkle-star-red {
          box-shadow: 0 0 8px rgba(248, 113, 113, 0.65);
        }
        @media (prefers-reduced-motion: reduce) {
          .twinkle-star { animation: none; opacity: 0.5; }
        }
      `}</style>
      {twinkleStars.map((s, i) => {
        const isRed = gold && i % 3 === 2;
        return (
          <span
            key={i}
            className={"twinkle-star" + (gold ? (isRed ? " twinkle-star-red" : " twinkle-star-gold") : "")}
            style={{
              width: gold ? s.size + 1 : s.size,
              height: gold ? s.size + 1 : s.size,
              left: `${s.left}%`,
              top: `${s.top}%`,
              animationDuration: `${s.duration}s`,
              animationDelay: `-${s.delay}s`,
              ...(gold ? { background: isRed ? RED_DOT : GOLD_DOT } : {}),
            }}
          />
        );
      })}
    </div>
  );
};

export default TwinklingStars;
