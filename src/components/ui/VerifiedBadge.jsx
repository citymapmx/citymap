// Insignia «Verificado» como SVG en línea (velocidad H3b, 5 dic 2026).
// Antes: <img src="/verificado.png"> — un PNG de 500x500 y 107 KB que se
// pedía eager en cada tarjeta de negocio con plan (a t≈22 s en frío, junto
// al héroe) y que el SW ni siquiera precacheaba (globIgnores). Ahora: 0
// peticiones de red, ~2,5 KB de path dentro del bundle, mismo dibujo.
// Roseta de 10 lóbulos + palomita, medidas del PNG original:
//  - azul muestreado en 7 puntos del PNG: rgb(15,124,253) = #0F7CFD.
//  - palomita: 24,53 -> 43,66 -> 76,38 (bbox 114-387 x 163-365 en 500 px),
//    trazo 11 (74 px medidos en vertical a x=215, corregido por la diagonal).
//  - roseta: r = 44*(1-0,085*cos(10*theta)), lóbulos centrados arriba/abajo
//    como el original (bbox 0-500 x 4-495 en 500 px).
export const VERIFIED_BADGE_BLUE = '#0F7CFD';
export const VERIFIED_BADGE_ROSETTE_PATH = 'M 90.26 50.00 C 90.26 51.47 91.13 52.81 91.90 54.40 C 92.67 55.99 94.28 57.81 94.87 59.54 C 95.45 61.26 95.90 63.23 95.40 64.75 C 94.91 66.27 93.39 67.60 91.90 68.66 C 90.42 69.71 88.04 70.23 86.49 71.06 C 84.93 71.90 83.43 72.48 82.57 73.66 C 81.71 74.85 81.62 76.45 81.31 78.19 C 81.00 79.93 81.23 82.35 80.69 84.09 C 80.15 85.83 79.35 87.68 78.06 88.62 C 76.77 89.56 74.76 89.75 72.94 89.72 C 71.11 89.70 68.88 88.73 67.14 88.49 C 65.39 88.25 63.84 87.84 62.44 88.29 C 61.04 88.74 60.03 89.99 58.76 91.21 C 57.48 92.43 56.25 94.53 54.79 95.62 C 53.33 96.71 51.60 97.74 50.00 97.74 C 48.40 97.74 46.67 96.71 45.21 95.62 C 43.75 94.53 42.52 92.43 41.24 91.21 C 39.97 89.99 38.96 88.74 37.56 88.29 C 36.16 87.84 34.61 88.25 32.86 88.49 C 31.12 88.73 28.89 89.70 27.07 89.72 C 25.24 89.75 23.23 89.56 21.94 88.62 C 20.65 87.68 19.85 85.83 19.31 84.09 C 18.77 82.35 19.00 79.93 18.69 78.19 C 18.38 76.45 18.29 74.85 17.43 73.66 C 16.57 72.48 15.07 71.90 13.51 71.06 C 11.96 70.23 9.58 69.71 8.10 68.66 C 6.61 67.60 5.09 66.27 4.60 64.75 C 4.10 63.23 4.55 61.26 5.13 59.54 C 5.72 57.81 7.33 55.99 8.10 54.40 C 8.87 52.81 9.74 51.47 9.74 50.00 C 9.74 48.53 8.87 47.19 8.10 45.60 C 7.33 44.01 5.72 42.19 5.13 40.46 C 4.55 38.74 4.10 36.77 4.60 35.25 C 5.09 33.73 6.61 32.40 8.10 31.34 C 9.58 30.29 11.96 29.77 13.51 28.93 C 15.07 28.10 16.57 27.52 17.43 26.34 C 18.29 25.15 18.38 23.55 18.69 21.81 C 19.00 20.07 18.77 17.65 19.31 15.91 C 19.85 14.17 20.65 12.32 21.94 11.38 C 23.23 10.44 25.24 10.25 27.06 10.28 C 28.89 10.30 31.12 11.27 32.86 11.51 C 34.61 11.75 36.16 12.16 37.56 11.71 C 38.96 11.26 39.97 10.01 41.24 8.79 C 42.52 7.57 43.75 5.47 45.21 4.38 C 46.67 3.29 48.40 2.26 50.00 2.26 C 51.60 2.26 53.33 3.29 54.79 4.38 C 56.25 5.47 57.48 7.57 58.76 8.79 C 60.03 10.01 61.04 11.26 62.44 11.71 C 63.84 12.16 65.39 11.75 67.14 11.51 C 68.88 11.27 71.11 10.30 72.94 10.28 C 74.76 10.25 76.77 10.44 78.06 11.38 C 79.35 12.32 80.15 14.17 80.69 15.91 C 81.23 17.65 81.00 20.07 81.31 21.81 C 81.62 23.55 81.71 25.15 82.57 26.34 C 83.43 27.52 84.93 28.10 86.49 28.93 C 88.04 29.77 90.42 30.29 91.90 31.34 C 93.39 32.40 94.91 33.73 95.40 35.25 C 95.90 36.77 95.45 38.74 94.87 40.46 C 94.28 42.19 92.67 44.01 91.90 45.60 C 91.13 47.19 90.26 48.53 90.26 50.00 Z';
export const VERIFIED_BADGE_CHECK_POINTS = '24,53 43,66 76,38';

export default function VerifiedBadge({ size = 18, style, label = 'Verificado' }) {
  return (
    <svg
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      style={{ flexShrink: 0, display: 'block', ...style }}
    >
      <path d={VERIFIED_BADGE_ROSETTE_PATH} fill={VERIFIED_BADGE_BLUE} />
      <polyline
        points={VERIFIED_BADGE_CHECK_POINTS}
        fill="none"
        stroke="#fff"
        strokeWidth={11}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
