// Aurora FIJA (14 dic 2026, Jonathan preguntó si como imagen fija
// mejora la fluidez y pidió medirlo): sí, y de forma apreciable en
// un teléfono modesto. Medición (viewport 412×915, DPR 2,625): las
// 5 manchas suman 1,15 pantallas de área (≈3,0 M de píxeles de
// dispositivo) con blur(36px), animando transform+opacity en ciclos
// de 8–10 s. El costo no es solo mover esas capas: todo el cristal
// con backdrop-filter que va encima (encabezado blur(8px) de la
// sección del mapa, barra superior, píldoras del héroe) tiene que
// re-muestrear y re-desenfocar su fondo EN CADA FRAME mientras la
// aurora se mueve, incluso con la página quieta leyendo — 60
// repintados/s permanentes que comparten GPU con el canvas WebGL
// del mapa. Fija, en reposo no se invalida nada (0 frames) y el
// cristal cachea su fondo; al hacer scroll o mover el mapa la GPU
// queda libre para eso.
// Aspecto: EXACTAMENTE un fotograma de la aurora de siempre. Se
// conservan colores, posiciones, tamaños, blur(36px), keyframes y
// los animation-delay negativos de cada mancha, solo que con
// animation-play-state: paused permanente: cada mancha queda en la
// fase que ya tenía al cargar, sin cambiar forma ni colores. La
// prop `paused` (aurora tapada, 11 dic) se sigue aceptando por
// compatibilidad con App, pero ya no cambia nada: siempre fija.
// SIN AURORA EN CLARO (15 dic 2026, Jonathan): App ya no monta la
// variante `light`; el modo claro queda en el gris suave neutro
// #F4F4F5 limpio. La variante clara se conserva sin montar (reversible
// volviendo a montarla en App) y la oscura no cambia en nada: mismos
// colores («Está bien así»), posiciones, blur y fase.
// Opción B neutra (15 dic 2026): la base oscura pasa del azul casi
// negro anterior al grafito #18181B de la preview; las 5 manchas
// conservan color, alfa, posición, blur y fase exacta, así que la
// aurora se sigue viendo igual de bien sobre el grafito (las manchas
// compositan incluso un poco más claras sobre #18181B). En claro la
// base sigue transparente sobre el gris suave #F4F4F5.
const CosmicBackground = ({ light = false }) => {
  const animationPlayState = "paused";
  return (
    <div style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100%", zIndex: 0, background: light ? "transparent" : "#18181B", overflow: "hidden", pointerEvents: "none" }}>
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
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 0, background: light ? "transparent" : "#18181B", overflow: "hidden" }}>
        {/* Aurora en todo el fondo: 5 manchas de verde y azul repartidas
            de arriba a abajo, con flujo ondulante bien visible (29 nov
            2026, Jonathan: «Sí, que se mueva más»). */}
        {/* VARIANTE CLARA (3 dic 2026, variante C de la página de
            propuestas `propuestas-modo-claro`, elección de Jonathan:
            aurora pastel tenue en modo claro + brillo en las tarjetas,
            SIN partículas). Con `light`, las 5 manchas son las MISMAS
            (misma posición, mismos keyframes auroraDrift/auroraDriftAlt,
            mismas duraciones 8-10 s y mismo recorrido ±20% que la
            variante B de la oscura): solo cambia el color a pastel
            (menta, celeste, lavanda, durazno) y el fondo es transparente
            para que se vea sobre el blanco del modo claro. Sin
            partículas de ningún tipo en claro (las bolitas flotantes se
            quitaron en la #510 y no vuelven).
            BUG 3 dic 2026 (Jonathan: «El modo claro no tiene aurora»):
            con alfas 0.22-0.30 el tinte MEDIDO sobre blanco era ΔRGB ≈ 5
            (p. ej. (250,249,255) frente a (255,255,255)), invisible en
            el teléfono aunque las manchas existieran y se movieran en el
            DOM. NO era una capa tapándola: la prueba con manchas
            opacas y fuertes se veía perfecta en los huecos (verde
            (14,204,14), naranja (254,169,14)) y elementsFromPoint
            mostró toda la cadena transparente hasta data-city-home.
            Por eso los alfas claros suben a 0.46-0.55 con tonos más
            saturados: el tinte medido queda en ΔRGB ≈ 40-70 en el
            centro de cada mancha (≈ 25-45 con el pulso en 0.7), pastel
            visible sin estorbar la lectura (el texto oscuro sobre
            estos tonos sigue con contraste > 10:1). El test fija un
            alfa mínimo de 0.45 para que no vuelva a quedar invisible. */}
        {/* INICIO-R10 (4 dic 2026): este comentario estaba DENTRO del
            <style> como texto literal (CSS inválido que el parser
            ignoraba). Vive aquí fuera, como comentario JSX; dentro del
            <style> solo va CSS. La aurora no se toca. */}
        {/* Flujo ondulante como aurora de verdad: varias fases por ciclo
            (0% y 100% coinciden para un bucle sin salto), recorrido
            amplio de lado a lado y leve inclinación/ondulación, ciclos
            de 8-10 s con variación entre manchas para que no se muevan
            todas igual. El PULSO DE OPACIDAD (0.7-1) es lo que hace el
            movimiento inconfundible a simple vista: 29 nov 20:09
            Jonathan reportó «no veo que tenga movimiento, se queda fijo
            los colores» — el paquete nuevo SÍ estaba en vivo (verificado
            por curl: auroraDriftAlt y skewX en el chunk servido), pero
            trasladar un degradado suave y borroso apenas se percibe; el
            brillo que sube y baja sí se nota. Ciclos más cortos y
            recorrido ±13% por lo mismo. Antes era un simple ir y venir
            de ±4% en 32-44 s y en el teléfono casi no se notaba.
            VARIANTE B (3 dic 2026, elección de Jonathan: «más
            movimiento», mismo contraste): ciclos de 11-15 s a 8-10 s y
            recorrido de ±13% a ±20% (Y hasta ±14%, inclinación ±3°,
            escala 0.95-1.08). Colores, opacidades (0.20-0.30) y
            cobertura NO cambian: solo velocidad y amplitud.
            OJO: si en su teléfono sigue fijo puede ser el paquete viejo
            en caché de la app (cerrar por completo y reabrir)
            o «Reducir movimiento» en iOS (Ajustes > Accesibilidad >
            Movimiento), que apaga la animación por diseño. */}
        <style>{`
          @keyframes auroraDrift {
            0% { transform: translateX(-20%) translateY(0) skewX(0deg) scale(1); opacity: 0.7; }
            25% { transform: translateX(5%) translateY(-12%) skewX(-3deg) scale(1.08); opacity: 1; }
            50% { transform: translateX(20%) translateY(5%) skewX(3deg) scale(0.95); opacity: 0.8; }
            75% { transform: translateX(-5%) translateY(14%) skewX(1deg) scale(1.06); opacity: 1; }
            100% { transform: translateX(-20%) translateY(0) skewX(0deg) scale(1); opacity: 0.7; }
          }
          @keyframes auroraDriftAlt {
            0% { transform: translateX(16%) translateY(8%) skewX(1deg) scale(1); opacity: 0.8; }
            25% { transform: translateX(-9%) translateY(-9%) skewX(-2deg) scale(1.07); opacity: 1; }
            50% { transform: translateX(-20%) translateY(-14%) skewX(-3deg) scale(0.95); opacity: 0.7; }
            75% { transform: translateX(9%) translateY(6%) skewX(3deg) scale(1.08); opacity: 1; }
            100% { transform: translateX(16%) translateY(8%) skewX(1deg) scale(1); opacity: 0.8; }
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
              background: light ? "radial-gradient(ellipse, rgba(134,239,172,0.55) 0%, rgba(134,239,172,0) 70%)" : "radial-gradient(ellipse, rgba(52,211,153,0.30) 0%, rgba(52,211,153,0) 70%)",
              animation: "auroraDrift 9s ease-in-out infinite",
              animationDelay: "-4s",
              animationPlayState,
            }}
          />
          <div
            className="aurora-blob"
            style={{
              top: "12%", left: "32%", width: "50%", height: "45%",
              background: light ? "radial-gradient(ellipse, rgba(125,211,252,0.52) 0%, rgba(125,211,252,0) 70%)" : "radial-gradient(ellipse, rgba(56,189,248,0.26) 0%, rgba(56,189,248,0) 70%)",
              animation: "auroraDriftAlt 10s ease-in-out infinite",
              animationDelay: "-11s",
              animationPlayState,
            }}
          />
          <div
            className="aurora-blob"
            style={{
              top: "32%", left: "65%", width: "45%", height: "45%",
              background: light ? "radial-gradient(ellipse, rgba(167,139,250,0.50) 0%, rgba(167,139,250,0) 70%)" : "radial-gradient(ellipse, rgba(45,212,191,0.20) 0%, rgba(45,212,191,0) 70%)",
              animation: "auroraDrift 8s ease-in-out infinite",
              animationDelay: "-7s",
              animationPlayState,
            }}
          />
          <div
            className="aurora-blob"
            style={{
              top: "55%", left: "-8%", width: "55%", height: "45%",
              background: light ? "radial-gradient(ellipse, rgba(253,186,116,0.48) 0%, rgba(253,186,116,0) 70%)" : "radial-gradient(ellipse, rgba(56,189,248,0.22) 0%, rgba(56,189,248,0) 70%)",
              animation: "auroraDriftAlt 10s ease-in-out infinite",
              animationDelay: "-2s",
              animationPlayState,
            }}
          />
          <div
            className="aurora-blob"
            style={{
              top: "75%", left: "38%", width: "50%", height: "45%",
              background: light ? "radial-gradient(ellipse, rgba(94,234,212,0.46) 0%, rgba(94,234,212,0) 70%)" : "radial-gradient(ellipse, rgba(52,211,153,0.20) 0%, rgba(52,211,153,0) 70%)",
              animation: "auroraDrift 9s ease-in-out infinite",
              animationDelay: "-9s",
              animationPlayState,
            }}
          />
        </div>
      </div>
    </div>
  );
};

export default CosmicBackground;
