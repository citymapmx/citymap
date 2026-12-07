// Preview del mapa: el tap abre el mapa DIRECTO A PANTALLA COMPLETA
// con la tarjeta del negocio y la ruta (2 dic 2026, Jonathan: «Sí, a
// pantalla completa», con captura de El Tacote a pantalla completa).
//
// El tap hoy ponía el pin y navegaba al mapa incrustado. Ahora además
// prende `mapFullScreen` con el mismo `setMapFullScreen(true)` que ya
// usan el botón ⤢ y «Iniciar ruta», así que el mapa abre ampliado. Al
// ampliar, MapView pasa `showRoute={mapFullScreen}` a GMap y el efecto
// de ruta pide la ruta solo (Auto por defecto) con el GPS; sin GPS solo
// acerca al pin, como al ampliar con ⤢ hoy. No se toca la lógica de
// ruta ni el resto de aperturas del mapa.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('el tap en la preview abre el mapa a pantalla completa', () => {
  const detail = read('../views/DetailView.jsx');
  const mapView = read('../views/MapView.jsx');
  const gmap = read('../components/GMap.jsx');

  it('DetailView pone el pin, amplía y navega, en ese orden', () => {
    expect(detail).toContain(
      'onOpenMap={() => { setMapPin(business); setMapFullScreen(true); navigate("map"); }}'
    );
  });

  it('DetailView toma setMapFullScreen del mismo store que el botón ⤢', () => {
    expect(detail).toContain('const setMapFullScreen = useUIStore(s => s.setMapFullScreen);');
    expect(mapView).toContain('const setMapFullScreen = useUIStore(s => s.setMapFullScreen);');
  });

  it('solo el tap de la preview amplía: los otros navigate("map") no tocan el fullscreen', () => {
    // El único setMapFullScreen(true) de DetailView es el del tap.
    const hits = detail.split('setMapFullScreen(true)').length - 1;
    expect(hits).toBe(1);
    // Volver al mapa desde la ficha (openedFromMap) sigue como hoy.
    expect(detail).toContain('if (openedFromMap) {');
    expect(detail).toContain('navigate("map");');
  });

  it('MapView pide la ruta solo cuando está a pantalla completa', () => {
    expect(mapView).toContain('showRoute={mapFullScreen}');
    expect(gmap).toContain('showRoute = false');
    // Sin showRoute (o sin pin) el efecto de ruta no se dispara.
    expect(gmap).toContain('if (!ok || !map.current || !showRoute || !selected?.lat || !selected?.lng) {');
  });

  it('a pantalla completa, con pin y ruta, sale la barra «Iniciar ruta»', () => {
    expect(mapView).toContain('bottomBarVisible={mapFullScreen && ((!!mapPin && !!routeInfo) || navActive)}');
  });

  it('«Cómo llegar» de la ficha sigue abriendo Google Maps (goDir)', () => {
    expect(detail).toContain('goDir(business, e)');
  });
});
