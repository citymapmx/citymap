import LottieAnim from "../LottieAnim.jsx";
import { TRINEO_NAVIDAD_SRC } from "../../lib/lottieAnimaciones.js";

// Trineo de Santa cruzando el hero (Navidad, 1 dic–6 ene, elección de
// Jonathan 29 nov 2026): «Christmas Sleigh» de Manav Shakya, Lottie
// gratuita (Lottie Simple License), remota por URL de LottieFiles
// (el binario local no viaja por el flujo de PR, igual que el reloj y el
// corazón). Cruza el
// hero de lado a lado cada 45 segundos (cruce de ~8 s y espera fuera de
// pantalla el resto), pequeño, por encima de la foto sin tapar el
// buscador (vuela por la banda superior) ni los toques
// (pointer-events: none). Si la URL no carga, LottieAnim se oculta
// solo. Sin animación con prefers-reduced-motion. La temporada la decide
// quien lo monta con isChristmasSeason().

const ChristmasSleigh = () => {
  return (
    <div
      aria-hidden="true"
      className="christmas-sleigh"
      style={{ position: "absolute", top: 4, left: 0, width: 110, height: 63, zIndex: 2, pointerEvents: "none" }}
    >
      <style>{`
        @keyframes sleighFly {
          0% { transform: translateX(-140px); }
          18% { transform: translateX(105vw); }
          100% { transform: translateX(105vw); }
        }
        .christmas-sleigh {
          animation: sleighFly 45s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .christmas-sleigh { animation: none; display: none; }
        }
      `}</style>
      <LottieAnim src={TRINEO_NAVIDAD_SRC} width={110} height={63} ariaLabel="Trineo de Santa" />
    </div>
  );
};

export default ChristmasSleigh;
