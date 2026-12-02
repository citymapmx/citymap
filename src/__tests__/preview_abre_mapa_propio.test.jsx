// Preview del mapa: el tap abre NUESTRO mapa + «Abrir en Google Maps»
// en la tarjeta del pin (2 dic 2026, Jonathan).
//
// (a) El tap en la preview de la ficha abre la sección del mapa de
// citymap.mx centrada en el negocio con su pin abierto (setMapPin +
// navigate("map")); GMap ya vuela al pin seleccionado y ningún efecto
// borra mapPin al ir a /mapa. «Cómo llegar» de la ficha sigue abriendo
// Google Maps (goDir).
// (b) «Abrir en Google Maps» vive en la tarjeta del pin (negocio y
// servicio), como enlace de texto bajo los botones — NO un tercer
// botón, para no romper el diseño de la #550 (dos botones del mismo
// color). El panel de ruta (routeControls) vive dentro de esa misma
// tarjeta, así que un segundo enlace ahí duplicaría. La tarjeta de
// evento no lo lleva: su overlay no tiene hueco y su ficha ya tiene
// «Cómo llegar» a Google Maps.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { googleMapsDirectionsUrl } from '../lib/utils.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('googleMapsDirectionsUrl: misma URL que goDir', () => {
  it('con coordenadas usa lat,lng', () => {
    expect(googleMapsDirectionsUrl({ lat: 20.6597, lng: -103.3496 }))
      .toBe('https://www.google.com/maps/dir/?api=1&destination=20.6597,-103.3496');
  });

  it('sin coordenadas cae a dirección + nombre, nunca undefined', () => {
    const url = googleMapsDirectionsUrl({ address: 'Calle Falsa 123', name: 'Café X' });
    expect(url).toContain('https://www.google.com/maps/dir/?api=1&destination=');
    expect(url).not.toContain('undefined');
    expect(url).toContain('Caf%C3%A9%20X');
  });

  it('sin datos no hay URL', () => {
    expect(googleMapsDirectionsUrl(null)).toBe('');
    expect(googleMapsDirectionsUrl({})).toBe('');
  });
});

describe('el tap en la preview abre nuestro mapa', () => {
  const detail = read('../views/DetailView.jsx');
  const preview = read('../components/detail/BusinessMapPreview.jsx');

  it('DetailView pone el pin, amplía el mapa y navega a él', () => {
    expect(detail).toContain('onOpenMap={() => { setMapPin(selected); setMapFullScreen(true); navigate("map"); }}');
  });

  it('la preview llama onOpenMap y ya no menciona direcciones', () => {
    expect(preview).toContain('onOpenMap');
    expect(preview).toContain('onClick={(e) => onOpenMap?.(e)}');
    expect(preview).not.toContain('onOpenDirections');
    expect(preview).not.toContain('goDir');
  });

  it('«Cómo llegar» de la ficha sigue abriendo Google Maps (goDir)', () => {
    expect(detail).toContain("goDir(selected, e)");
    expect(detail).toContain("t('como_llegar', 'Cómo llegar')");
  });

  it('sin imagen guardada la preview sigue sin pintar nada (solo onError la esconde)', () => {
    expect(preview).toContain('if (!business || !url || failed) return null');
    expect(preview).toContain('onError={() => setFailed(true)}');
    // Nunca más el callejón sin salida de la #523: display:none + lazy.
    // (El comentario del componente cita el código viejo, así que el
    // lazy se verifica sobre la etiqueta <img> misma: la imagen SÍ es
    // lazy ahora (ficha lenta S1) y es seguro porque el botón siempre
    // se renderiza con su 16/9, nunca display:none.)
    expect(preview).not.toContain("display: loaded ? 'block' : 'none'");
    const imgStart = preview.lastIndexOf('<img', preview.indexOf('src={url}'));
    const imgTag = preview.slice(imgStart, preview.indexOf('/>', imgStart));
    expect(imgTag).toContain('loading="lazy"');
    expect(imgTag).toContain('decoding="async"');
  });
});

describe('«Abrir en Google Maps» en la tarjeta del pin', () => {
  const mapView = read('../views/MapView.jsx');

  it('MapView importa el helper y lo usa con el pin', () => {
    expect(mapView).toContain('googleMapsDirectionsUrl');
    expect(mapView).toContain('googleMapsDirectionsUrl(mapPin)');
  });

  it('el enlace está en la tarjeta de negocio y en la de servicio', () => {
    // Una ocurrencia por tarjeta (negocio y servicio); la de evento no
    // lo lleva (su overlay no tiene hueco).
    const uses = mapView.split('googleMapsDirectionsUrl(mapPin)').length - 1;
    expect(uses).toBe(2);
    expect(mapView).toContain('mapa_abrir_google_maps');
    expect(mapView).toContain('Abrir en Google Maps');
    expect(mapView).toContain('target="_blank"');
  });

  it('los dos botones de la tarjeta siguen intactos (diseño #550)', () => {
    expect(mapView).toContain('Sin «Cómo llegar»');
    expect(mapView).toContain('{t("ver_detalles", "Ver detalles")}');
    expect(mapView).toContain('Iniciar ruta');
    // El enlace es texto, no un tercer botón con el fondo invertido.
    expect(mapView).not.toContain('Abrir en Google Maps</button>');
  });

  it('el enlace apunta a la URL del helper, en pestaña nueva', () => {
    expect(mapView).toContain('href={gmapsUrl}');
    expect(mapView).toContain('target="_blank"');
    expect(mapView).toContain('rel="noreferrer"');
  });
});
