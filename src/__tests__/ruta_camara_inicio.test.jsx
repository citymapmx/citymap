// Cámara al iniciar la ruta (11 dic 2026, Jonathan: «ya van 2 rutas
// que inicio en el mapa y se acerca en un lugar random de la ruta no
// en el inicio»). Causa: la vista previa encuadra todo el camino
// (centro = mitad de la ruta), al iniciar se ponía zoom 18 sobre ese
// centro y el loop rAF que duerme quieta (tanda 3) dormía en el
// primer frame sin llevar la cámara al usuario: la flecha nace en su
// objetivo y la referencia de cámara ya era el centro actual, así
// que «settled» daba true aunque el destino de cámara estuviera a
// kilómetros. Quieto, iOS tarda en entregar otro fix que lo
// despertara y el mapa se quedaba zoom 18 en un punto cualquiera.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { camMoved } from '../lib/navigation.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const gmap = read('../components/GMap.jsx');
const mapView = read('../views/MapView.jsx');

describe('Inicio de ruta: la cámara va al usuario', () => {
  it('startNavigation siembra la posición mostrada con el origen', () => {
    const startAt = mapView.indexOf('const startNavigation =');
    const body = mapView.slice(startAt, mapView.indexOf('const startNavWhenReadyRef'));
    // Sin esto navPosition era null hasta el primer fix del watch y
    // el zoom 18 caía sobre el centro de la vista previa.
    expect(body).toContain('setNavPosition(origin);');
    expect(body.indexOf('setNavPosition(origin);')).toBeLessThan(body.indexOf('setNavActive(true);'));
  });

  it('al encender la navegación se centra en el usuario junto al zoom 18', () => {
    const at = gmap.indexOf('const start = navPosition || navOrigin || userLocation;');
    expect(at).toBeGreaterThan(-1);
    const effect = gmap.slice(gmap.lastIndexOf('useEffect(() => {', at), at + 400);
    expect(effect).toContain('map.current.setZoom(18);');
    expect(effect).toContain('navCameraRef.current = dest;');
    expect(effect).toContain('map.current.setCenter(dest);');
  });

  it('sin posición conocida no se acerca a un punto de la ruta', () => {
    // El centrado de arranque exige posición del usuario; sin ella
    // no hay setCenter y el loop centra con el primer fix.
    expect(gmap).toContain('if (start?.lat && start?.lng) {');
  });
});

describe('Loop que duerme: solo duerme con la cámara en su destino', () => {
  it('settled exige haber llegado a camTarget, no solo cámara quieta', () => {
    expect(gmap).toContain('!camMoved(camTarget, navCameraRef.current, 1e-6)');
    // La condición vieja (dormir si el centro ya era la referencia)
    // era la causa: al arrancar ambas eran el centro de la vista
    // previa, a kilómetros del usuario.
    expect(gmap).not.toContain('(!navFollowRef.current || !navCameraRef.current || !map.current ||');
  });

  it('el primer frame salta al usuario en vez de deslizar desde la vista previa', () => {
    expect(gmap).toContain('navCameraRef.current = camTarget;');
    expect(gmap).toContain('map.current.setCenter(camTarget);');
  });

  it('camMoved distingue «quieta lejos» de «llegó» con el épsilon de llegada', () => {
    const previewCenter = { lat: 20.62, lng: -103.32 }; // mitad de la ruta
    const user = { lat: 20.586, lng: -103.336 }; // inicio
    // Cámara quieta en la vista previa: no ha llegado al usuario.
    expect(camMoved(user, previewCenter, 1e-6)).toBe(true);
    // Cámara a ~5 cm del destino: llegó, puede dormir.
    expect(camMoved(user, { lat: user.lat + 5e-7, lng: user.lng }, 1e-6)).toBe(false);
  });

  it('recentrar y brújula intactos: el loop sigue deslizando con easing', () => {
    expect(gmap).toContain('const next = smoothNavStep(navDisplayRef.current, target, dt);');
    expect(gmap).toContain('const cam = smoothNavStep(navCameraRef.current ?? camTarget, camTarget, dt, Infinity);');
    const recenter = gmap.slice(gmap.indexOf('const recenterOnUser'));
    expect(recenter).toContain('navFollowRef.current = true; navLoopWakeRef.current?.();');
    expect(recenter).toContain('map.current.setZoom(18);');
  });
});
