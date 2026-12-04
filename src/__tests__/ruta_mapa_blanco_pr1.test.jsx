import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { camMoved, NAV_CAM_STILL_EPS_DEG } from '../lib/navigation.js';

const gmapSrc = readFileSync(new URL('../components/GMap.jsx', import.meta.url), 'utf8');
const navSrc = readFileSync(new URL('../lib/navigation.js', import.meta.url), 'utf8');

// 4 dic 2026 (Jonathan, ruta a Pastelería Esperanza Tlaquepaque):
// al iniciar ruta el mapa quedaba con una zona grande en blanco en
// los dos modos. Causa medida en la Fase 2: la transición de zoom
// 15→18 se congelaba porque el loop rAF llamaba a setCenter en cada
// frame sin comprobar si la cámara se movió (777 llamadas en ~15 s
// con el GPS quieto). La PR-1 salta el setCenter cuando la cámara no
// se movió (épsilon ~1e-7° ≈ 1 cm): 0,0% en blanco a zoom 18 en claro
// y oscuro, probado en runtime. El refreshMapTiles() al iniciar
// navegación de la Fase 1 quedó DESCARTADO por medición (sin efecto).

describe('ruta en blanco: camMoved (épsilon de cámara quieta)', () => {
  it('el épsilon es 1e-7° (~1 cm)', () => {
    expect(NAV_CAM_STILL_EPS_DEG).toBe(1e-7);
    expect(navSrc).toContain('export const NAV_CAM_STILL_EPS_DEG = 1e-7;');
  });

  it('cámara quieta (mismo centro o delta < épsilon) → no se mueve', () => {
    const from = { lat: 20.585606, lng: -103.332214 };
    expect(camMoved(from, { lat: 20.585606, lng: -103.332214 })).toBe(false);
    // 5e-8° ≈ 5 mm: por debajo del épsilon, se considera quieta.
    expect(camMoved(from, { lat: 20.585606 + 5e-8, lng: -103.332214 })).toBe(false);
    expect(camMoved(from, { lat: 20.585606, lng: -103.332214 + 5e-8 })).toBe(false);
    expect(camMoved(from, { lat: 20.585606 + 5e-8, lng: -103.332214 - 5e-8 })).toBe(false);
  });

  it('movimiento real (delta >= épsilon) → sí se mueve', () => {
    const from = { lat: 20.585606, lng: -103.332214 };
    // Justo en el épsilon: se mueve (>=, no >). Se mide desde el
    // origen para que la resta sea exacta en coma flotante (con
    // lng ≈ -103 la resta 1e-7 pierde el último bit y da 9,99e-8).
    expect(camMoved({ lat: 0, lng: 0 }, { lat: 1e-7, lng: 0 })).toBe(true);
    expect(camMoved({ lat: 0, lng: 0 }, { lat: 0, lng: -1e-7 })).toBe(true);
    // 1e-6° ≈ 10 cm (el micro-nudge de refreshMapTiles): se mueve.
    expect(camMoved(from, { lat: 20.585606 + 1e-6, lng: -103.332214 })).toBe(true);
    // Un paso de GPS (~1 m): se mueve.
    expect(camMoved(from, { lat: 20.585615, lng: -103.332214 })).toBe(true);
  });

  it('sin datos válidos → se mueve (mejor centrar que quedarse sin centro)', () => {
    const p = { lat: 20.585606, lng: -103.332214 };
    expect(camMoved(null, p)).toBe(true);
    expect(camMoved(p, null)).toBe(true);
    expect(camMoved(null, null)).toBe(true);
    expect(camMoved({ lat: NaN, lng: -103.332214 }, p)).toBe(true);
    expect(camMoved(p, { lat: 20.585606, lng: NaN })).toBe(true);
  });

  it('el épsilon personalizado se respeta', () => {
    const from = { lat: 20.585606, lng: -103.332214 };
    expect(camMoved(from, { lat: 20.585606 + 5e-8, lng: -103.332214 }, 1e-8)).toBe(true);
    expect(camMoved(from, { lat: 20.585606 + 5e-8, lng: -103.332214 }, 1e-6)).toBe(false);
  });
});

describe('ruta en blanco: el loop rAF salta el setCenter sin movimiento', () => {
  const loopStart = gmapSrc.indexOf('Loop de deslizamiento de la flecha');
  const loopEnd = gmapSrc.indexOf('Giro del mapa con el rumbo en navegación', loopStart);
  const loop = gmapSrc.slice(loopStart, loopEnd);

  it('el setCenter del loop está guardado por camMoved', () => {
    expect(loop).toContain('if (camMoved(center && { lat: center.lat(), lng: center.lng() }, cam)) {\n            map.current.setCenter(cam);\n          }');
    // Sin centro actual no se puede comparar: el guard deja pasar
    // la llamada (camMoved(null, cam) es true).
    expect(loop).toContain('center && { lat: center.lat(), lng: center.lng() }');
  });

  it('el setCenter no se quitó: con movimiento real sigue centrando', () => {
    expect(loop).toContain('map.current.setCenter(cam);');
    // La referencia de cámara se sigue actualizando cada frame y la
    // flecha sigue deslizándose (tau 350 ms intacto).
    expect(loop).toContain('navCameraRef.current = cam;');
    expect(loop).toContain('marker.setPosition({ lat: next.lat, lng: next.lng });');
    expect(loop).toContain('smoothNavStep(navCameraRef.current ?? camTarget, camTarget, dt, Infinity)');
  });

  it('GMap importa camMoved desde navigation.js', () => {
    expect(gmapSrc).toContain('camMoved } from "../lib/navigation.js"');
  });

  it('el refreshMapTiles de la Fase 1 NO se llama al iniciar navegación (descartado por medición)', () => {
    // El efecto de navActive solo enciende el seguimiento, pone
    // norte arriba y el zoom 18 una sola vez. Llamar a
    // refreshMapTiles() ahí se midió sin efecto sobre el blanco ni
    // sobre la escala congelada, así que no se construye.
    const start = gmapSrc.indexOf('Al iniciar la navegación el seguimiento arranca');
    const end = gmapSrc.indexOf('Pausar el seguimiento al mover el mapa', start);
    const navActiveEffect = gmapSrc.slice(start, end);
    expect(navActiveEffect).not.toContain('refreshMapTiles');
    expect(navActiveEffect).toContain('map.current.setZoom(18)');
    // refreshMapTiles sigue existiendo solo para sus dos usos
    // medidos: tap en la brújula y al volver la conexión.
    expect(gmapSrc).toContain('const refreshMapTiles = () => {');
  });
});
