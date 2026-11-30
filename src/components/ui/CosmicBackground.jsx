const CosmicBackground = () => {
  return (
    <div style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100%", zIndex: 0, background: "#0F172A", overflow: "hidden", pointerEvents: "none" }}>
      {/* Fondo oscuro con aurora boreal en TODO el fondo (29 nov 2026,
          elección de Jonathan: «La aurora es todo el fondo»).

          CAUSA RAÍZ de que no se viera nada (verificada 29 nov en navegador
          limpio, sin caché): la capa tenía zIndex: -1. Con zIndex negativo,
          el orden de pintado de CSS pone la capa DEBAJO del fondo opaco del
          body (index.css: html, body { background-color: var(--bg) },
          #16171d en oscuro), así que la aurora se pintaba pero quedaba
          tapada por completo por el fondo de la página. No era caché ni
          intensidad: el código estaba en el paquete en vivo y no se veía
          nada. Con zIndex: 0 la capa queda por encima del fondo de la
          página y por debajo del contenido (el contenedor de la app es
          position: relative y va después en el árbol, en App.jsx), así que
          el texto sigue legible y nada tapa los toques (pointerEvents:
          none). El hero NO se toca: su foto (que hoy no carga por
          Supabase restringido) cubre su zona cuando vuelve el 2 dic, y la
          aurora se ve en el resto del fondo; mientras la foto falta, la
          aurora se ve a través del degradado semitransparente del hero. */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 0, background: "#060B14", overflow: "hidden" }}>
        {/* Aurora en todo el fondo: 5 manchas de verde y azul repartidas
            de arriba a abajo, con flujo ondulante bien visible (29 nov
            2026, Jonathan: «Sí, que se mueva más»). */}
        <style>{`
          {/* Flujo ondulante como aurora de verdad: varias fases por ciclo
              (0% y 100% coinciden para un bucle sin salto), recorrido
              amplio de lado a lado y leve inclinación/ondulación, ciclos
              de 14-20 s con variación entre manchas para que no se muevan
              todas igual. Antes era un simple ir y venir de ±4% en 32-44 s
              y en el teléfono casi no se notaba. */}
          @keyframes auroraDrift {
            0% { transform: translateX(-11%) translateY(0) skewX(0deg) scale(1); }
            25% { transform: translateX(3%) translateY(-7%) skewX(-2deg) scale(1.05); }
            50% { transform: translateX(11%) translateY(3%) skewX(2deg) scale(0.98); }
            75% { transform: translateX(-3%) translateY(8%) skewX(1deg) scale(1.04); }
            100% { transform: translateX(-11%) translateY(0) skewX(0deg) scale(1); }
          }
          @keyframes auroraDriftAlt {
            0% { transform: translateX(9%) translateY(5%) skewX(1deg) scale(1); }
            25% { transform: translateX(-5%) translateY(-5%) skewX(-1deg) scale(1.04); }
            50% { transform: translateX(-11%) translateY(-9%) skewX(-2deg) scale(0.97); }
            75% { transform: translateX(5%) translateY(3%) skewX(2deg) scale(1.05); }
            100% { transform: translateX(9%) translateY(5%) skewX(1deg) scale(1); }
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
            position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
            overflow: "hidden",
          }}
        >
          <div
            className="aurora-blob"
            style={{
              top: "-8%", left: "-5%", width: "55%", height: "45%",
              background: "radial-gradient(ellipse, rgba(52,211,153,0.30) 0%, rgba(52,211,153,0) 70%)",
              animation: "auroraDrift 16s ease-in-out infinite",
              animationDelay: "-4s",
            }}
          />
          <div
            className="aurora-blob"
            style={{
              top: "12%", left: "32%", width: "50%", height: "45%",
              background: "radial-gradient(ellipse, rgba(56,189,248,0.26) 0%, rgba(56,189,248,0) 70%)",
              animation: "auroraDriftAlt 19s ease-in-out infinite",
              animationDelay: "-11s",
            }}
          />
          <div
            className="aurora-blob"
            style={{
              top: "32%", left: "65%", width: "45%", height: "45%",
              background: "radial-gradient(ellipse, rgba(45,212,191,0.20) 0%, rgba(45,212,191,0) 70%)",
              animation: "auroraDrift 14s ease-in-out infinite",
              animationDelay: "-7s",
            }}
          />
          <div
            className="aurora-blob"
            style={{
              top: "55%", left: "-8%", width: "55%", height: "45%",
              background: "radial-gradient(ellipse, rgba(56,189,248,0.22) 0%, rgba(56,189,248,0) 70%)",
              animation: "auroraDriftAlt 18s ease-in-out infinite",
              animationDelay: "-2s",
            }}
          />
          <div
            className="aurora-blob"
            style={{
              top: "75%", left: "38%", width: "50%", height: "45%",
              background: "radial-gradient(ellipse, rgba(52,211,153,0.20) 0%, rgba(52,211,153,0) 70%)",
              animation: "auroraDrift 15s ease-in-out infinite",
              animationDelay: "-9s",
            }}
          />
        </div>
      </div>
    </div>
  );
};

export default CosmicBackground;
