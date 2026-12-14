// Mini ruleta del botón «Sorpréndeme» (opción 2 de `propuestas-boton-ruleta`,
// elegida por Jonathan el 6 dic 2026): la misma rueda del modal, en miniatura,
// girando despacio junto al buscador. Solo cambia el botón; el modal y su
// ruleta interior no se tocan. Sin sombra (14 dic 2026, Jonathan: quitarle
// la sombra a la ruleta del buscador): ya no lleva la sombra de la
// maqueta; la rueda se ve plana junto al buscador.
import { ROULETTE_COLORS } from '../../lib/rouletteWheel.js';
import { useInViewport } from '../../hooks/useInViewport.js';

// Geometría de la maqueta (viewBox 0 0 100 100): 8 segmentos de 45°,
// radio 47, borde blanco de 2 px; centro blanco r=14.5 con punto azul #1D7FE3 r=4.6.
const CENTER = 50;
const RADIUS = 47;

const polar = (angleDeg, radius) => {
  const a = (angleDeg * Math.PI) / 180;
  return [CENTER + radius * Math.cos(a), CENTER + radius * Math.sin(a)];
};

const wedge = (i) => {
  const a0 = i * 45;
  const a1 = (i + 1) * 45;
  const [x0, y0] = polar(a0, RADIUS);
  const [x1, y1] = polar(a1, RADIUS);
  return `M ${CENTER} ${CENTER} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${RADIUS} ${RADIUS} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`;
};

export default function MiniRouletteWheel() {
  const [viewportRef, inView] = useInViewport();
  return (
    <>
      <style>{`
        .mini-roulette-wheel svg {
          animation: wheelspin 16s linear infinite;
          transform-origin: 50% 50%;
        }
        .mini-roulette-wheel-paused svg {
          animation-play-state: paused;
        }
        @keyframes wheelspin {
          to { transform: rotate(360deg); }
        }
        @media (prefers-reduced-motion: reduce) {
          .mini-roulette-wheel svg { animation: none; }
        }
      `}</style>
      <span ref={viewportRef} className={inView ? 'mini-roulette-wheel' : 'mini-roulette-wheel mini-roulette-wheel-paused'} aria-hidden="true" style={{ display: 'flex' }}>
        <svg width={34} height={34} viewBox="0 0 100 100">
          {ROULETTE_COLORS.map((color, i) => (
            <path key={color} d={wedge(i)} fill={color} stroke="#fff" strokeWidth={2} />
          ))}
          <circle cx={CENTER} cy={CENTER} r={14.5} fill="#fff" stroke="#fff" strokeWidth={3} />
          <circle cx={CENTER} cy={CENTER} r={4.6} fill="#1D7FE3" />
        </svg>
      </span>
    </>
  );
}
