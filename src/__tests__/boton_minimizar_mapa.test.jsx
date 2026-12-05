import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const mapSrc = fs.readFileSync(path.resolve(__dirname, '../views/MapView.jsx'), 'utf8');

describe('botón de minimizar el mapa más grande y a la izquierda (4 dic 2026)', () => {
  it('el botón de ampliar/reducir es un círculo de vidrio de 44 a la izquierda arriba', () => {
    // 4 dic 2026, Jonathan (captura en claro, mapa sin ruta): el
    // círculo de vidrio de 28 arriba a la derecha era muy pequeño y
    // no se notaba. Ahora es de 44 — el objetivo táctil recomendado
    // por iOS — y va a la izquierda arriba, con el mismo vidrio
    // (fondo translúcido + blur 12 px + borde + sombra).
    expect(mapSrc).toContain('const mapToggleBtn = { ...glassCircleBtn, width: 44, height: 44 };');
    expect(mapSrc).toContain('...mapToggleBtn, position: "absolute", top: mapFullScreen ? safeAreaTop(16) : 16, left: 16, zIndex: 100001');
    // El icono crece en proporción (14 → 20).
    expect(mapSrc).toContain('name={mapFullScreen ? "minimize-2" : "maximize-2"} size={20}');
    // Ya no va a la derecha.
    expect(mapSrc).not.toContain('...mapToggleBtn, position: "absolute", top: mapFullScreen ? safeAreaTop(16) : 16, right: 16');
  });

  it('su función no cambia: alterna el mapa a pantalla completa', () => {
    expect(mapSrc).toContain('onClick={() => setMapFullScreen(!mapFullScreen)}');
    expect(mapSrc).toContain('name={mapFullScreen ? "minimize-2" : "maximize-2"}');
    // Sigue por encima de la tarjeta a pantalla completa (la tarjeta
    // va pegada hasta arriba, zIndex 100000).
    expect(mapSrc).toContain('zIndex: 100001');
  });

  it('las X de las tarjetas se quedan en 28 y se corren a la derecha solo a pantalla completa', () => {
    // Las X no crecen: siguen siendo glassCircleBtn de 28. Pero a
    // pantalla completa el botón de reducir, ahora de 44 a la
    // izquierda, caería encima de la X (x 12..40 contra botón
    // x 16..60, misma franja vertical): la X se corre a x = 68
    // (16 + 44 + 8) para que las dos se puedan tocar. En incrustado
    // nada se mueve: la tarjeta va centrada y el botón queda lejos.
    expect(mapSrc).toContain('width: 28, height: 28, borderRadius: "50%"');
    expect((mapSrc.match(/left: mapFullScreen \? 68 : 12/g) || []).length).toBe(2);
    expect(mapSrc).toContain('marginLeft: mapFullScreen ? 54 : 0');
    // Siguen siendo 4 los botones de vidrio (reducir + 3 X): el
    // spread de glassCircleBtn vive en la definición de mapToggleBtn
    // y en las tres X.
    expect((mapSrc.match(/\.\.\.glassCircleBtn/g) || []).length).toBe(4);
  });
});
