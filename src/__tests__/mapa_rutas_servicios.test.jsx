import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  ROUTE_MODES,
  getRouteMode,
  estimateRoute,
  formatRouteDistance,
  formatRouteDuration,
  parseRouteDuration,
} from '../lib/route.js';

const gmapSrc = readFileSync(new URL('../components/GMap.jsx', import.meta.url), 'utf8');
const mapSrc = readFileSync(new URL('../views/MapView.jsx', import.meta.url), 'utf8');
const preloadSrc = readFileSync(new URL('../lib/googleMapsPreload.js', import.meta.url), 'utf8');
const routeSrc = readFileSync(new URL('../lib/route.js', import.meta.url), 'utf8');

// 29 nov 2026 (Jonathan: «De momento aplica el 1 y 4 en los servicios
// solo gas y cajeros»): M1 rutas en vivo en el mapa (a pie/en auto/en
// bici) y M4 filtros de servicios solo gas y cajeros, sin farmacia.
// OJO: la Routes API NO está habilitada para la llave del sitio
// (verificado 29 nov 2026: 403 PERMISSION_DENIED en
// routes.googleapis.com, mientras la Places API (New) con la misma llave
// responde 200 con gasolineras reales). La ruta real se enciende sola
// cuando se habilite la Routes API; mientras tanto la ruta es una línea
// punteada aproximada y el panel lo dice tal cual.
describe('mapa: rutas en vivo (M1)', () => {
  it('hay tres modos: a pie, en auto y en bici', () => {
    expect(ROUTE_MODES.map((m) => m.id)).toEqual(['DRIVING', 'WALKING', 'BICYCLING']);
    expect(getRouteMode('WALKING').label).toBe('A pie');
    expect(getRouteMode('DRIVING').label).toBe('En auto');
    expect(getRouteMode('BICYCLING').label).toBe('En bici');
    expect(getRouteMode('LOCO').id).toBe('DRIVING');
  });

  it('la estimación usa la distancia en línea recta y la velocidad del modo', () => {
    // Catedral de Guadalajara -> Andares: ~8,1 km en línea recta.
    const origin = { lat: 20.6767, lng: -103.3475 };
    const dest = { lat: 20.7139, lng: -103.4146 };
    const auto = estimateRoute(origin, dest, 'DRIVING');
    expect(auto.approximate).toBe(true);
    expect(auto.distanceMeters).toBeGreaterThan(7500);
    expect(auto.distanceMeters).toBeLessThan(8700);
    // En auto ~17 min; a pie ~97 min; en bici ~32 min.
    expect(auto.durationSeconds).toBeGreaterThan(800);
    expect(auto.durationSeconds).toBeLessThan(1300);
    const pie = estimateRoute(origin, dest, 'WALKING');
    expect(pie.durationSeconds).toBeGreaterThan(5000);
    expect(pie.durationSeconds).toBeLessThan(7000);
    const bici = estimateRoute(origin, dest, 'BICYCLING');
    expect(bici.durationSeconds).toBeGreaterThan(1500);
    expect(bici.durationSeconds).toBeLessThan(2500);
    // Misma distancia en los tres modos: solo cambia el tiempo.
    expect(pie.distanceMeters).toBe(auto.distanceMeters);
    expect(bici.distanceMeters).toBe(auto.distanceMeters);
  });

  it('el resumen se formatea en español (m/km, min/h)', () => {
    expect(formatRouteDistance(850)).toBe('850 m');
    expect(formatRouteDistance(8100)).toBe('8.1 km');
    expect(formatRouteDuration(300)).toBe('5 min');
    expect(formatRouteDuration(3600)).toBe('1 h');
    expect(formatRouteDuration(5400)).toBe('1 h 30 min');
    expect(parseRouteDuration(312)).toBe(312);
    expect(parseRouteDuration('312s')).toBe(312);
  });

  it('la ruta real usa la clase Route (no DirectionsService, eliminado en v3.66)', () => {
    expect(routeSrc).toContain("importLibrary(\"routes\")");
    expect(routeSrc).toContain('Route.computeRoutes');
    expect(routeSrc).toContain('createPolylines');
    expect(routeSrc).toContain('fields: ["path", "duration", "distanceMeters"]');
    expect(gmapSrc).not.toContain('DirectionsService');
    expect(gmapSrc).not.toContain('DirectionsRenderer');
    expect(gmapSrc).not.toContain('_activeRoute');
  });

  it('si la ruta real falla, cae a línea punteada aproximada (sin inventar que es real)', () => {
    expect(routeSrc).toContain('approximate: true');
    expect(routeSrc).toContain('strokeOpacity: 0');
    expect(routeSrc).toContain("repeat: \"20px\"");
    expect(mapSrc).toContain('Ruta aproximada');
    expect(mapSrc).toContain('Calculando ruta');
  });

  it('el mapa precarga también la librería routes', () => {
    expect(preloadSrc).toContain('libraries=places,marker,routes');
  });

  it('la tarjeta del pin tiene botón Ruta y el panel de modos', () => {
    expect(mapSrc).toContain('onClick={openRoute}');
    expect(mapSrc).toContain('ROUTE_MODES.map');
    expect(mapSrc).toContain('routeMode={routeMode}');
    expect(mapSrc).toContain('onRouteInfo={setRouteInfo}');
    // El cambio de modo o de pantalla completa vuelve a dibujar la ruta.
    expect(gmapSrc).toContain('prev.showRoute === next.showRoute');
    expect(gmapSrc).toContain('prev.routeMode === next.routeMode');
  });
});

describe('mapa: servicios gas y cajeros (M4)', () => {
  it('solo hay filtros de Gas y Cajero (Jonathan: sin farmacia)', () => {
    expect(mapSrc).toContain('gas_station');
    expect(mapSrc).toContain('"atm"');
    expect(mapSrc).toContain('Gas');
    expect(mapSrc).toContain('Cajero');
    expect(mapSrc).not.toContain('farmacia');
    expect(mapSrc).not.toContain('Farmacia');
    expect(mapSrc).not.toContain('pharmacy');
    expect(gmapSrc).not.toContain('pharmacy');
    expect(gmapSrc).not.toContain('💊');
  });

  it('los servicios se buscan con la Places API (New), no con PlacesService (eliminado en v3.66)', () => {
    expect(gmapSrc).toContain('https://places.googleapis.com/v1/places:searchNearby');
    expect(gmapSrc).toContain("includedTypes: [utilityFilter]");
    expect(gmapSrc).toContain("X-Goog-Api-Key");
    expect(gmapSrc).not.toContain('PlacesService');
    expect(gmapSrc).not.toContain('nearbySearch');
  });

  it('el filtro se pasa al mapa y el pin de servicio abre su tarjeta', () => {
    expect(mapSrc).toContain('utilityFilter={utilityFilter}');
    expect(gmapSrc).toContain('_isUtility: true');
    expect(gmapSrc).toContain("_utilityType: utilityFilter");
    expect(mapSrc).toContain('mapPin._isUtility');
    expect(mapSrc).toContain('Cajero automático');
    expect(mapSrc).toContain('Gasolinera');
  });

  it('la tarjeta del servicio muestra su distancia y Cómo llegar', () => {
    expect(mapSrc).toContain('de ti');
    expect(mapSrc).toContain('getKm(userCoords.lat, userCoords.lng, parseFloat(mapPin.lat), parseFloat(mapPin.lng))');
  });
});
