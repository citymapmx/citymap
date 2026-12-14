import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  ROUTE_LINE_COLOR,
  WALKING_DOTS_REPEAT_PX,
  WALKING_DOTS_QUIET_MS,
  routePolylineOptions,
  walkingDotsIcons,
  nextWalkingDotsOffset,
  shouldAnimateWalkingDots,
  walkingRoutePath,
} from '../lib/route.js';

const gmapSrc = readFileSync(new URL('../components/GMap.jsx', import.meta.url), 'utf8');

// 13 dic 2026 (Jonathan, capturas de la navegación al Tianguis
// Cultural: en Transporte el tramo a pie ya se ve con bolitas y al
// presionar la píldora «A pie» la ruta salía línea sólida): «Al
// presionarle a la píldora a pie quiero que la animación también
// sean bolitas, aprovechando usa un color azul más claro para las
// rutas».
describe('ruta a pie con bolitas animadas y azul más claro', () => {
  it('el color de las rutas es el azul claro #29B6F6 en todos los modos', () => {
    expect(ROUTE_LINE_COLOR).toBe('#29B6F6');
    for (const mode of ['DRIVING', 'TRANSIT', 'WALKING', 'BICYCLING']) {
      const opts = routePolylineOptions(mode);
      expect(opts.strokeColor).toBe('#29B6F6');
      // Peso 6 y opacidad 0.95: el azul claro se sigue leyendo
      // sobre el mapa claro y resalta sobre el oscuro.
      expect(opts.strokeWeight).toBe(6);
      expect(opts.strokeOpacity).toBe(0.95);
    }
    // El renderer usa esas opciones para cualquier modo (ya no hay
    // línea sólida #4285F4 en el mapa; ese azul solo queda en la
    // flecha de navegación, que no es la ruta).
    expect(gmapSrc).toContain('polylineOptions: routePolylineOptions(routeMode, walkingDots)');
    expect(gmapSrc).not.toContain('strokeColor: "#4285F4"');
    expect(gmapSrc).toContain("circle.style.background = '#4285F4'");
  });

  it('a pie la línea sólida se apaga solo si hay bolitas que la reemplacen', () => {
    expect(routePolylineOptions('WALKING', true).strokeOpacity).toBe(0);
    // Sin Polyline/SymbolPath en el mapa, la ruta a pie se queda
    // sólida en azul claro: nunca invisible.
    expect(routePolylineOptions('WALKING', false).strokeOpacity).toBe(0.95);
    expect(routePolylineOptions('DRIVING', true).strokeOpacity).toBe(0.95);
    expect(gmapSrc).toContain("const walkingDots = routeMode === 'WALKING'");
    expect(gmapSrc).toContain("typeof maps.Polyline === 'function'");
    expect(gmapSrc).toContain('maps.SymbolPath?.CIRCLE != null');
    // Sin geometría suficiente para las bolitas, vuelve la sólida.
    expect(gmapSrc).toContain('polylineOptions: routePolylineOptions(routeMode, false)');
  });

  it('las bolitas son círculos azul claro con borde blanco cada 18 px', () => {
    const icons = walkingDotsIcons(0, 'CIRCLE');
    expect(icons).toHaveLength(1);
    expect(icons[0].icon.path).toBe('CIRCLE');
    expect(icons[0].icon.fillColor).toBe('#29B6F6');
    expect(icons[0].icon.fillOpacity).toBe(1);
    expect(icons[0].icon.strokeColor).toBe('#FFFFFF');
    expect(icons[0].repeat).toBe(`${WALKING_DOTS_REPEAT_PX}px`);
    expect(icons[0].offset).toBe('0px');
    // El offset se envuelve dentro del repeat (también negativos).
    expect(walkingDotsIcons(19.5, 'CIRCLE')[0].offset).toBe('1.5px');
    expect(walkingDotsIcons(-1.5, 'CIRCLE')[0].offset).toBe('16.5px');
  });

  it('el offset avanza hacia el destino y da la vuelta sin saltos', () => {
    let offset = 0;
    const seen = [offset];
    for (let i = 0; i < 12; i += 1) {
      offset = nextWalkingDotsOffset(offset);
      seen.push(offset);
    }
    expect(seen).toEqual([0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5, 12, 13.5, 15, 16.5, 0]);
  });

  it('las bolitas se dibujan sobre la geometría real de la ruta activa', () => {
    // Geometría detallada de los pasos, NO el overview_path
    // simplificado (14 dic 2026: con el overview las bolitas
    // cruzaban entre las casas a zoom de calle).
    expect(gmapSrc).toContain('walkingRoutePath(leg, result.routes?.[0]?.overview_path)');
    expect(gmapSrc).toContain('geodesic: false,');
    expect(gmapSrc).toContain('new maps.Polyline({');
    expect(gmapSrc).toContain('icons: walkingDotsIcons(0, maps.SymbolPath.CIRCLE)');
    expect(gmapSrc).toContain('startWalkingDots(dotsLine, maps.SymbolPath.CIRCLE)');
    // Van con la ruta: al limpiar la ruta vieja se van las bolitas
    // y su intervalo; en un recálculo aguantan hasta la ruta nueva
    // (el clear del éxito va después de setDirections).
    expect(gmapSrc).toContain('clearWalkingDots();\n      lastRouteBoundsRef.current = null;');
    const setDirectionsAt = gmapSrc.indexOf('directionsRenderer.setDirections(result)');
    const clearAt = gmapSrc.indexOf('clearWalkingDots();', setDirectionsAt);
    expect(setDirectionsAt).toBeGreaterThan(-1);
    expect(clearAt).toBeGreaterThan(setDirectionsAt);
    // Y al desmontar el mapa no queda intervalo corriendo.
    expect(gmapSrc).toContain('if (walkingDotsTimerRef.current) clearInterval(walkingDotsTimerRef.current);');
  });

  it('la animación se pausa cuando no se ve o la navegación está quieta', () => {
    // En vista previa, viéndose, anima (lo que pidió Jonathan).
    expect(shouldAnimateWalkingDots()).toBe(true);
    expect(shouldAnimateWalkingDots({ navActive: false, msSinceNavMove: 999999 })).toBe(true);
    // Pestaña/app oculta, mapa fuera de pantalla o reduced-motion:
    // bolitas fijas, sin gastar batería.
    expect(shouldAnimateWalkingDots({ documentHidden: true })).toBe(false);
    expect(shouldAnimateWalkingDots({ mapVisible: false })).toBe(false);
    expect(shouldAnimateWalkingDots({ reducedMotion: true })).toBe(false);
    // Navegando: anima mientras se mueve y se pausa quieto.
    expect(shouldAnimateWalkingDots({ navActive: true, msSinceNavMove: 1000 })).toBe(true);
    expect(shouldAnimateWalkingDots({ navActive: true, msSinceNavMove: WALKING_DOTS_QUIET_MS })).toBe(true);
    expect(shouldAnimateWalkingDots({ navActive: true, msSinceNavMove: WALKING_DOTS_QUIET_MS + 1 })).toBe(false);
    // El cableado en GMap usa los patrones existentes de pausa.
    expect(gmapSrc).toContain('documentHidden: typeof document !== "undefined" && document.hidden');
    expect(gmapSrc).toContain('new IntersectionObserver((entries) => {');
    expect(gmapSrc).toContain('mapVisibleRef.current = entries.some((e) => e.isIntersecting)');
    expect(gmapSrc).toContain('window.matchMedia?.("(prefers-reduced-motion: reduce)")');
    expect(gmapSrc).toContain('haversineMeters(prev.lat, prev.lng, navPosition.lat, navPosition.lng) > 3');
    expect(gmapSrc).toContain('dots.line.set("icons", walkingDotsIcons(dots.offsetPx, dots.circlePath))');
  });
  it('la geometría sale de los pasos (calles), no del overview simplificado', () => {
    const pt = (lat, lng) => ({ lat: () => lat, lng: () => lng });
    const a = pt(20.6, -103.3); const b = pt(20.6005, -103.3);
    const c = pt(20.6005, -103.2995); const d = pt(20.601, -103.2995);
    const leg = { steps: [{ path: [a, b, c] }, { path: [c, d] }] };
    const overview = [a, d]; // el atajo que cruzaba las casas
    expect(walkingRoutePath(leg, overview)).toEqual([a, b, c, d]);
    // Sin geometría en los pasos, el overview es el respaldo.
    expect(walkingRoutePath({ steps: [] }, overview)).toEqual(overview);
    expect(walkingRoutePath(null, null)).toEqual([]);
    expect(walkingRoutePath({ steps: [{}, { path: 'x' }] }, undefined)).toEqual([]);
  });
});
