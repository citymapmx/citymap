// Nieve de temporada (Navidad, 1 dic–6 ene, elección de Jonathan 29 nov
// 2026): copos cayendo con vaivén sobre toda la app — la misma nieve de
// la opción NIEVE de la página de fondos. SOLO en modo oscuro (1 dic
// 2026, Jonathan: en claro se veía como puntitos grises sucios sobre el
// fondo blanco y pidió quitarla; la nieve queda solo en oscuro). En
// claro el componente no pinta nada. CSS puro, pointer-events: none,
// sin tapar contenido ni toques; respeta prefers-reduced-motion (sin
// animación si el sistema lo pide). La temporada la decide quien la
// monta con isChristmasSeason().

const snowflakes = [...Array(42)].map((_, i) => ({
  size: Math.random() * 3.5 + 2,
  left: Math.random() * 100,
  duration: Math.random() * 7 + 9,
  delay: Math.random() * 16,
  sway: Math.random() * 14 + 6,
  opacity: Math.random() * 0.35 + 0.55,
}));

const ChristmasSnow = ({ dark }) => {
  // Solo en oscuro: en claro no hay nieve (1 dic 2026).
  if (!dark) return null;
  return (
    <div aria-hidden="true" style={{ position: "fixed", inset: 0, zIndex: 1, overflow: "hidden", pointerEvents: "none" }}>
      <style>{`
        @keyframes snowFall {
          0% { transform: translate3d(0, -8vh, 0); }
          25% { transform: translate3d(var(--sway), 27vh, 0); }
          50% { transform: translate3d(calc(var(--sway) * -1), 52vh, 0); }
          75% { transform: translate3d(var(--sway), 77vh, 0); }
          100% { transform: translate3d(0, 108vh, 0); }
        }
        .snowflake {
          position: absolute;
          top: 0;
          border-radius: 50%;
          animation: snowFall linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .snowflake { animation: none; opacity: 0; }
        }
      `}</style>
      {snowflakes.map((f, i) => (
        <span
          key={i}
          className="snowflake"
          style={{
            width: f.size,
            height: f.size,
            left: `${f.left}%`,
            "--sway": `${f.sway}px`,
            background: "rgba(255,255,255,0.9)",
            boxShadow: "0 0 4px rgba(255,255,255,0.4)",
            opacity: f.opacity,
            animationDuration: `${f.duration}s`,
            animationDelay: `-${f.delay}s`,
          }}
        />
      ))}
    </div>
  );
};

export default ChristmasSnow;
