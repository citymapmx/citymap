const CosmicBackground = () => {
  return (
    <div style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100%", zIndex: -1, background: "#0F172A", overflow: "hidden", pointerEvents: "none" }}>
      {/* Fondo oscuro con aurora boreal solo arriba */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 0, background: "#060B14", overflow: "hidden" }}>
        {/* Aurora: solo la banda superior (~35%), verde y azul, con vaivén
            muy despacio. El resto del fondo queda limpio. Reemplaza a las
            bolitas que subían (29 nov 2026, elección de Jonathan: «Aurora
            tenue solo arriba»). Intensidad subida el mismo día («Que se note
            bien»): con opacidad máx. 0.14 no se veía nada en el teléfono. */}
        <style>{`
          @keyframes auroraDrift {
            0% { transform: translateX(-4%) translateY(0); }
            100% { transform: translateX(4%) translateY(-6%); }
          }
          .aurora-blob {
            position: absolute;
            border-radius: 50%;
            filter: blur(36px);
          }
          @media (prefers-reduced-motion: reduce) {
            .aurora-blob { animation: none; }
          }
        `}</style>
        <div
          aria-hidden
          style={{
            position: "absolute", top: 0, left: 0, right: 0, height: "35%",
            overflow: "hidden",
            WebkitMaskImage: "linear-gradient(to bottom, black 55%, transparent 100%)",
            maskImage: "linear-gradient(to bottom, black 55%, transparent 100%)",
          }}
        >
          <div
            className="aurora-blob"
            style={{
              top: "-30%", left: "-5%", width: "55%", height: "160%",
              background: "radial-gradient(ellipse, rgba(52,211,153,0.30) 0%, rgba(52,211,153,0) 70%)",
              animation: "auroraDrift 36s ease-in-out infinite alternate",
            }}
          />
          <div
            className="aurora-blob"
            style={{
              top: "-40%", left: "30%", width: "50%", height: "170%",
              background: "radial-gradient(ellipse, rgba(56,189,248,0.26) 0%, rgba(56,189,248,0) 70%)",
              animation: "auroraDrift 44s ease-in-out infinite alternate",
              animationDelay: "-12s",
            }}
          />
          <div
            className="aurora-blob"
            style={{
              top: "-25%", left: "65%", width: "45%", height: "150%",
              background: "radial-gradient(ellipse, rgba(45,212,191,0.20) 0%, rgba(45,212,191,0) 70%)",
              animation: "auroraDrift 32s ease-in-out infinite alternate",
              animationDelay: "-20s",
            }}
          />
        </div>
      </div>
    </div>
  );
};

export default CosmicBackground;
