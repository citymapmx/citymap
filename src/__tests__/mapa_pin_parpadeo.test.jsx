import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  easeInOutCubic,
  flyDistancePx,
  flyDurationMs,
  interpolateFlyCamera,
  sameFlyTarget,
  worldPointToLatLng,
} from '../lib/mapFly.js';
import { latLngToWorldPoint } from '../lib/mapCentering.js';

// ── Parpadeo al seleccionar un pin (14 dic 2026, Jonathan: «al
// seleccionar un pin se acerca pero en el movimiento parpadea mucho,
// también los botones blancos») ──
// Causa raíz: el vuelo era panTo() + setZoom() de 2 en 2 cada 80 ms.
// Cada setZoom es un salto de escala instantáneo (13→15 = ×4 en un
// frame), interrumpía el paneo de Google y disparaba 'idle' por
// paso: el clusterer (que re-agrupa en 'idle') quitaba y reponía
// pines DOM varias veces por vuelo, y el efecto de pines relanzaba
// el vuelo entero en cada re-corrida (datos nuevos, re-medida de la
// tarjeta). Además draw() escribía left/top subpíxel por frame en
// cada pin (sombras temblorosas + layout) con reflow forzado por
// pin al salir del grupo, y los botones blancos subían animando
// `bottom` (layout + sombra por frame sobre el canvas WebGL).
// Arreglo: un solo vuelo rAF con zoom fraccionario, efecto de
// selección propio con guarda, draw() en píxeles enteros sin
// reescribir y botones por transform. El easing de salida de los
// pines y el aspecto de botones/pines no cambian.

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('vuelo al pin: cámara continua (lib/mapFly.js)', () => {
  const start = { lat: 20.6407, lng: -103.3114 }; // Tlaquepaque
  const dest = { lat: 20.6550, lng: -103.3250 };

  it('interpola zoom fraccionario monótono entre inicio y destino', () => {
    const zooms = [0, 0.25, 0.5, 0.75, 1].map((progress) =>
      interpolateFlyCamera({ startCenter: start, destCenter: dest, startZoom: 13, targetZoom: 15, progress }).zoom);
    expect(zooms[0]).toBe(13);
    expect(zooms[4]).toBe(15);
    // Sin saltos: cada cuarto avanza menos de 1 nivel (antes: +2 de golpe).
    for (let i = 1; i < zooms.length; i += 1) {
      expect(zooms[i]).toBeGreaterThan(zooms[i - 1]);
      expect(zooms[i] - zooms[i - 1]).toBeLessThan(1);
    }
    expect(zooms[2]).toBeCloseTo(14, 5);
  });

  it('el centro se mueve continuo y llega exacto al destino', () => {
    const mid = interpolateFlyCamera({ startCenter: start, destCenter: dest, startZoom: 13, targetZoom: 15, progress: 0.5 });
    expect(mid.center.lat).toBeGreaterThan(start.lat);
    expect(mid.center.lat).toBeLessThan(dest.lat);
    const end = interpolateFlyCamera({ startCenter: start, destCenter: dest, startZoom: 13, targetZoom: 15, progress: 1 });
    expect(end.center).toEqual(dest);
    const begin = interpolateFlyCamera({ startCenter: start, destCenter: dest, startZoom: 13, targetZoom: 15, progress: 0 });
    expect(begin.center).toEqual(start);
  });

  it('worldPointToLatLng invierte latLngToWorldPoint', () => {
    const p = latLngToWorldPoint(start.lat, start.lng);
    const back = worldPointToLatLng(p);
    expect(back.lat).toBeCloseTo(start.lat, 8);
    expect(back.lng).toBeCloseTo(start.lng, 8);
  });

  it('easing suave en los extremos y duración acotada', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 8);
    expect(flyDurationMs({ zoomDelta: 0, distancePx: 0 })).toBe(420);
    expect(flyDurationMs({ zoomDelta: 2, distancePx: 600 })).toBeGreaterThan(420);
    expect(flyDurationMs({ zoomDelta: 8, distancePx: 99999 })).toBe(850);
  });

  it('distancia en pantalla y mismo-vuelo para no relanzar', () => {
    expect(flyDistancePx(start, start, 15)).toBe(0);
    expect(flyDistancePx(start, dest, 15)).toBeGreaterThan(flyDistancePx(start, dest, 13));
    const a = { lat: dest.lat, lng: dest.lng, targetZoom: 15, yOffsetPx: 170 };
    expect(sameFlyTarget(a, { ...a, yOffsetPx: 175 })).toBe(true);
    expect(sameFlyTarget(a, { ...a, yOffsetPx: 40 })).toBe(false);
    expect(sameFlyTarget(a, { ...a, targetZoom: 16 })).toBe(false);
    expect(sameFlyTarget(a, null)).toBe(false);
  });
});

describe('vuelo al pin: cableado en GMap', () => {
  const gmap = read('../components/GMap.jsx');
  const fly = gmap.slice(gmap.indexOf('function flyToLocation('), gmap.indexOf('// Destino de cámara en navegación'));

  it('un solo rAF con moveCamera y zoom fraccionario, sin panTo ni setZoom por pasos', () => {
    expect(fly).toContain('requestAnimationFrame(frame)');
    expect(fly).toContain('interpolateFlyCamera({');
    expect(fly).toContain('mapInstance.moveCamera(camera)');
    expect(fly).not.toContain('panTo(');
    expect(fly).not.toContain('setTimeout');
    expect(gmap).not.toContain('Math.min(currentZ + 2, targetZ)');
  });

  it('conserva heading/tilt, respeta reducir movimiento y no relanza el mismo vuelo', () => {
    expect(fly).toContain('camera.heading = mapInstance.getHeading()');
    expect(fly).toContain('camera.tilt = mapInstance.getTilt()');
    expect(fly).toContain('prefers-reduced-motion: reduce');
    expect(fly).toContain('if (sameFlyTarget(activeFlyTarget, target)) return;');
    expect(gmap).toContain('export function cancelFlyToLocation()');
    // Arrastrar cancela el vuelo: no pelea con la mano.
    // 15 dic 2026: onDrag creció (marca la interacción de «Mi
    // ubicación» instantáneo); sigue cancelando el vuelo al arrastrar.
    expect(gmap).toContain('const onDrag = () => {');
    expect(gmap).toContain('cancelFlyToLocation();');
  });

  it('el vuelo de selección tiene efecto propio con guarda (datos nuevos no lo relanzan)', () => {
    expect(gmap).toContain('lastSelectionFlyRef');
    expect(gmap).toContain('Math.abs(last.offset - pinCenterOffset) <= 24');
    // El efecto de pines ya no depende del offset ni vuela al final.
    expect(gmap).toContain('}, [ok, businesses, events, selected, containerSized]);');
  });

  it('draw() en píxeles enteros, sin reescribir ni reflow forzado; easing intacto', () => {
    expect(gmap).toContain('const x = Math.round(pos.x);');
    expect(gmap).toContain('if (this._drawnX !== x || this._drawnY !== y)');
    expect(gmap).not.toContain('void this.div.offsetWidth');
    expect(gmap).toContain('transform 0.4s cubic-bezier(0.25, 1, 0.5, 1)');
    expect(gmap).toContain('lastClusterPosition');
  });

  it('botones blancos suben por transform, no animando bottom', () => {
    expect(gmap).toContain('transform: bottomBarVisible ? "translateY(-70px)" : "translateY(0)"');
    expect(gmap).toContain('transition: "transform 0.3s ease"');
    expect(gmap).not.toContain('transition: "bottom 0.3s ease"');
    const compass = read('../components/map/MapCompass.jsx');
    expect(compass).toContain('transform: `translateY(${82 - bottom}px)`');
    expect(compass).toContain("transition: 'transform 0.3s ease'");
    expect(compass).not.toContain("transition: 'bottom 0.3s ease'");
  });
});

describe('extras 14 dic 2026: mapa claro en modo claro y sin medalla de ranking', () => {
  it('el mapa nace claro en modo claro y oscuro en oscuro (remontaje por tema)', () => {
    const gmap = read('../components/GMap.jsx');
    expect(gmap).toContain("colorScheme: dark ? 'DARK' : 'LIGHT',");
    expect(gmap).toContain('backgroundColor: dark ? "#060B14" : "#f9fafb",');
    expect(gmap).toContain("key={dark?'dark':'light'}");
    // Sin el setOptions que no hacía nada (colorScheme init-only).
    expect(gmap).not.toContain('map.current.setOptions({');
  });

  it('sin medalla ni número de ranking en las listas Top; rating intacto', () => {
    const grids = read('../components/home/HomeTopGrids.jsx');
    expect(grids).not.toContain('🥇');
    expect(grids).not.toContain('🥈');
    expect(grids).not.toContain('🥉');
    expect(grids).not.toContain('index + 1');
    // Las tarjetas siguen ahí con su rating/favoritos.
    expect(grids).toContain('<CompactCard');
    expect(grids).toContain('realFavs={globalFavCounts[b.id] || 0}');
  });
});
