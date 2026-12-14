import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const mapSrc = fs.readFileSync(path.resolve(__dirname, '../views/MapView.jsx'), 'utf8');

describe('botón de minimizar el mapa como estaba: 28 a la derecha (4 dic 2026)', () => {
  it('el botón de ampliar/reducir vuelve a ser el círculo de vidrio de 28 a la derecha arriba', () => {
    // 4 dic 2026, Jonathan («Regresa como estaba el botón para
    // minimizar», capturas Café Chai Centro y mapa incrustado): el
    // botón de 44 a la izquierda no le gustó — en navegación se
    // montaba sobre el logo del negocio y en el mapa incrustado se
    // comía la esquina de la tarjeta. Vuelve a ser el mismo círculo
    // de vidrio de 28 que la X (30 nov 2026), arriba a la derecha.
    expect(mapSrc).not.toContain('mapToggleBtn');
    // Nada del círculo de 44 (el 44×44 que queda es el logotipo de
    // la tarjeta compacta de navegación, borderRadius 12, no un
    // botón).
    expect(mapSrc).not.toContain('width: 44, height: 44, borderRadius: "50%"');
    // 14 dic 2026 (auditoría parpadeos): misma posición final
    // (arriba a la derecha, safe-area solo en fullscreen), pero el
    // desplazamiento va por transform en el envoltorio, sin animar
    // `top` (eso repintaba el mapa en cada fotograma).
    expect(mapSrc).toContain('position: "absolute", top: 16, right: 16, zIndex: 100001, transform: mapFullScreen ? `translateY(env(safe-area-inset-top, 0px))` : "translateY(0)"');
    expect(mapSrc).toContain('style={{ ...glassCircleBtn }}');
    expect(mapSrc).not.toContain('top: mapFullScreen ? safeAreaTop(16) : 16');
    // El icono vuelve a 14.
    expect(mapSrc).toContain('name={mapFullScreen ? "minimize-2" : "maximize-2"} size={14}');
    // Ya no va a la izquierda.
    expect(mapSrc).not.toContain('left: 16, zIndex: 100001');
  });

  it('su función no cambia: alterna el mapa a pantalla completa', () => {
    expect(mapSrc).toContain('onClick={() => setMapFullScreen(!mapFullScreen)}');
    expect(mapSrc).toContain('name={mapFullScreen ? "minimize-2" : "maximize-2"}');
    // Sigue por encima de la tarjeta a pantalla completa (la tarjeta
    // va pegada hasta arriba, zIndex 100000).
    expect(mapSrc).toContain('zIndex: 100001');
  });

  it('las X de las tarjetas vuelven a su sitio: ya no se corren a pantalla completa', () => {
    // Con el botón de nuevo a la derecha y en 28, la X vuelve a su
    // sitio de siempre: left 12 en evento y negocio, sin marginLeft
    // en servicio. Nada de correrla a x = 68.
    expect(mapSrc).toContain('width: 28, height: 28, borderRadius: "50%"');
    expect(mapSrc).not.toContain('mapFullScreen ? 68');
    expect(mapSrc).not.toContain('mapFullScreen ? 54');
    expect((mapSrc.match(/top: 12, left: 12/g) || []).length).toBe(2);
    // Son 5 los botones de vidrio: reducir + 3 X de las tarjetas
    // completas + la X de la compacta navegando (tanda 2, M1).
    expect((mapSrc.match(/\.\.\.glassCircleBtn/g) || []).length).toBe(5);
  });
});
