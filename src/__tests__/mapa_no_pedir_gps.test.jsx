import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

// 11 dic 2026: Jonathan notó que cada vez que entraba al mapa salía
// la tarjeta «¿Qué hay cerca? [Activar GPS]» aunque ya usaba GPS
// (venía navegando una ruta). Causa: la tarjeta salía con solo
// faltar userCoords, y el watch global de la #688 solo reanudaba
// tras segundo plano si el permiso reportaba «granted» — en
// iOS/WKWebView puede reportar «prompt» aunque esté concedido, el
// watch quedaba muerto y las coords nunca llegaban tras recargar.
const geo = readFileSync(new URL('../hooks/useGeolocation.js', import.meta.url), 'utf8');
const app = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
const mapView = readFileSync(new URL('../views/MapView.jsx', import.meta.url), 'utf8');

describe('Mapa: no pedir GPS si ya está concedido', () => {
  it('con permiso concedido o posición previa la tarjeta no aparece', () => {
    expect(mapView).toContain('{!userCoords && !locationGranted && !gpsDismissed && (');
    expect(mapView).toContain('locationGranted, requestLocation');
  });

  it('sin permiso ni posición la tarjeta sigue saliendo', () => {
    // locationGranted arranca falso si nunca se guardaron coords y
    // solo se enciende con permiso concedido o una posición real.
    expect(geo).toContain('return !!localStorage.getItem("cg_coords") ||');
    expect(geo).toContain('const markGranted = useCallback');
    const idx = mapView.indexOf('{!userCoords && !locationGranted && !gpsDismissed && (');
    expect(mapView.slice(idx, idx + 2000)).toContain('que_hay_cerca');
  });

  it('al volver de segundo plano el watch reanuda aunque el permiso diga prompt', () => {
    // Tanda C: en web sigue el legado WKWebView (prompt + concedido
    // alguna vez reanuda); con plugin nativo el watch solo arranca
    // con el permiso del sistema concedido, sin pedirlo al abrir.
    expect(geo).toContain("else if (!nativeGeolocationAvailable() && everGrantedRef.current) startWatching()");
    expect(geo).toContain("document.addEventListener('visibilitychange', onVisibility)");
    expect(geo).toContain('if (document.hidden) stopWatching();');
  });

  it('si el permiso se deniega de verdad, se apaga y la tarjeta puede volver', () => {
    expect(geo).toContain("permissionState === 'denied'");
    expect(geo).toContain('setLocationGranted(false)');
  });

  it('una posición real marca el permiso como concedido', () => {
    // acceptCoords es el único camino de escritura y marca el
    // permiso; watch quieto y permiso concedido también lo marcan.
    expect(geo.match(/markGranted\(\);/g)?.length).toBeGreaterThanOrEqual(3);
    expect(geo).toContain('acceptCoords(coords)');
  });

  it('App pasa locationGranted por el contexto y guarda cg_coords con ts', () => {
    expect(app).toContain('userCoords, userCoordsFresh, locationGranted, getKm');
    // Guardar cg_coords con ts vive en acceptCoords del hook;
    // requestLocation solo acepta la posición por setUserCoords.
    expect(geo).toContain('localStorage.setItem("cg_coords", serializeCachedCoords(coords))');
    expect(app).not.toContain('localStorage.setItem("cg_coords", JSON.stringify(coords))');
  });
});
