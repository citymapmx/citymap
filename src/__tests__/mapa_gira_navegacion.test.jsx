import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  smoothMapHeading,
  pinOffsetForHeading,
  NAV_MAP_HEADING_STEP_DEG,
  NAV_MAP_HEADING_DEAD_ZONE_DEG,
} from '../lib/navigation.js';

const gmapSrc = readFileSync(new URL('../components/GMap.jsx', import.meta.url), 'utf8');
const compassSrc = readFileSync(new URL('../components/map/MapCompass.jsx', import.meta.url), 'utf8');

// 30 nov 2026 (Jonathan: que el mapa gire como Google Maps): en
// navegación el mapa gira con el rumbo unificado y hacia donde vas
// queda arriba; la flecha apunta arriba y la brújula marca el norte.
// Solo en mapa vectorial (mapId): en raster (sin mapId) no hay giro
// y la navegación queda con el norte arriba como antes.

describe('mapa gira en navegación: suavizado del rumbo', () => {
  it('va por el camino corto, sin dar la vuelta entera', () => {
    // De 350° a 10° son +20° por el 0, no -340°.
    expect(smoothMapHeading(350, 10)).toBe(10);
    // De 10° a 350° son -20°.
    expect(smoothMapHeading(10, 350)).toBe(350);
    // Un giro grande se da en pasos de 20° (no de golpe).
    expect(smoothMapHeading(0, 170)).toBe(20);
    expect(smoothMapHeading(170, 0)).toBe(150);
    // 180° es ambiguo: los dos sentidos son igual de cortos, así que
    // un paso de 20° en cualquier sentido es válido.
    expect([20, 340]).toContain(smoothMapHeading(0, 180));
  });

  it('zona muerta: no se mueve si ya está casi en el objetivo', () => {
    expect(smoothMapHeading(358, 0)).toBeCloseTo(358, 0);
    expect(smoothMapHeading(2, 0)).toBeCloseTo(2, 0);
    expect(smoothMapHeading(0, 3)).toBeCloseTo(0, 0);
  });

  it('llega al objetivo cuando el paso alcanza', () => {
    expect(smoothMapHeading(0, 15)).toBe(15);
    expect(smoothMapHeading(350, 0)).toBe(0);
    expect(smoothMapHeading(90, 90)).toBe(90);
  });

  it('sin objetivo válido se queda donde está', () => {
    expect(smoothMapHeading(90, null)).toBe(90);
    expect(smoothMapHeading(null, 90)).toBe(90);
    expect(smoothMapHeading(null, null)).toBe(0);
    expect(smoothMapHeading(null, undefined)).toBe(0);
  });

  it('constantes del suavizado', () => {
    expect(NAV_MAP_HEADING_STEP_DEG).toBe(20);
    expect(NAV_MAP_HEADING_DEAD_ZONE_DEG).toBe(4);
  });
});

describe('mapa gira en navegación: desplazamiento del pin rotado', () => {
  it('con rumbo 0 el pin va debajo del centro, como antes', () => {
    const { dx, dy } = pinOffsetForHeading(100, 0);
    expect(dx).toBeCloseTo(0, 6);
    expect(dy).toBeCloseTo(-100, 6);
  });

  it('con rumbo 90 (este arriba) el pin va al oeste del centro en el mundo', () => {
    const { dx, dy } = pinOffsetForHeading(100, 90);
    expect(dx).toBeCloseTo(100, 6);
    expect(dy).toBeCloseTo(0, 6);
  });

  it('con rumbo 180 el pin va encima del centro en el mundo', () => {
    const { dx, dy } = pinOffsetForHeading(100, 180);
    expect(dx).toBeCloseTo(0, 6);
    expect(dy).toBeCloseTo(100, 6);
  });

  it('con rumbo 270 el pin va al este del centro en el mundo', () => {
    const { dx, dy } = pinOffsetForHeading(100, 270);
    expect(dx).toBeCloseTo(-100, 6);
    expect(dy).toBeCloseTo(0, 6);
  });

  it('con rumbo 45 el desplazamiento es diagonal', () => {
    const { dx, dy } = pinOffsetForHeading(100, 45);
    expect(dx).toBeCloseTo(70.71, 1);
    expect(dy).toBeCloseTo(-70.71, 1);
  });

  it('sin rumbo válido es como rumbo 0', () => {
    const { dx, dy } = pinOffsetForHeading(100, null);
    expect(dx).toBeCloseTo(0, 6);
    expect(dy).toBeCloseTo(-100, 6);
  });
});

describe('mapa gira en navegación: cableado en la app', () => {
  it('GMap gira el mapa solo en navegación y solo en mapa vectorial', () => {
    // Guarda vectorial: en raster setHeading no hace nada.
    expect(gmapSrc).toContain('getRenderingType()');
    expect(gmapSrc).toContain('RenderingType.VECTOR');
    expect(gmapSrc).toContain('isVectorMap(map.current)');
    // El giro se aplica con setHeading y suavizado.
    expect(gmapSrc).toContain('m.setHeading(next)');
    expect(gmapSrc).toContain('m.setHeading(target)');
    expect(gmapSrc).toContain('smoothMapHeading(');
    // El objetivo es el rumbo (o 0 con norte arriba / al salir).
    expect(gmapSrc).toContain('navNorthUp');
  });

  it('con el mapa girado la flecha apunta arriba; con norte arriba gira con el rumbo', () => {
    expect(gmapSrc).toContain('const mapRotated = isVectorMap(map.current) && !navNorthUp');
    expect(gmapSrc).toContain('rotate(${mapRotated ? 0 : heading}deg)');
  });

  it('el tap en la brújula recentra y vuelve al giro; el norte arriba es solo por pulsación larga (6 dic 2026)', () => {
    // Antes cada tap alternaba girado/norte arriba (2 dic 2026,
    // «como Google Maps»): Jonathan tocaba la brújula para
    // recentrarse y sin querer dejaba el mapa en norte arriba para
    // el resto del viaje — la ruta iba hacia abajo y solo la flecha
    // giraba. Ahora el tap recentra y devuelve el giro con el rumbo;
    // el norte arriba es solo por pulsación larga (600 ms).
    expect(gmapSrc).toContain('setNavNorthUp(false)');
    expect(gmapSrc).toContain('onToggleNorthUp={toggleNorthUp}');
    expect(gmapSrc).not.toContain('if (alreadyCentered) setNavNorthUp((v) => !v)');
    expect(gmapSrc).not.toContain('alreadyCentered');
    // Al iniciar la navegación vuelve a girado (por defecto), mismo
    // literal que usa el tap para volver al giro.
    // GMap le pasa a la brújula el rumbo aplicado al mapa y el modo.
    expect(gmapSrc).toContain('mapHeading={appliedMapHeading}');
    expect(gmapSrc).toContain('northUp={navNorthUp}');
  });

  it('al salir de navegación el mapa vuelve al norte (objetivo 0)', () => {
    // El mismo efecto del giro: sin navegación el objetivo es 0.
    expect(gmapSrc).toContain('(navNorthUp ? 0 : (Number.isFinite(navHeading)');
    expect(gmapSrc).toContain('m.setHeading(target)');
  });

  it('la aguja marca el norte en pantalla: -rumbo del mapa', () => {
    expect(compassSrc).toContain('mapHeading');
    expect(compassSrc).toContain('rotate(${-mapHeading}deg)');
    expect(compassSrc).toContain('rotate(-45 12 12)');
  });

  it('flyToLocation rota el desplazamiento del pin con el rumbo del mapa', () => {
    expect(gmapSrc).toContain('pinOffsetForHeading(');
    expect(gmapSrc).toContain('mapInstance.getHeading?.()');
  });
});
