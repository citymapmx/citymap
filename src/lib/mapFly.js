// Vuelo de cámara al seleccionar un pin (14 dic 2026, Jonathan:
// «al seleccionar un pin se acerca pero en el movimiento parpadea
// mucho, también los botones blancos»).
//
// Antes el vuelo era panTo() + setZoom() de 2 en 2 cada 80 ms: cada
// setZoom es un salto instantáneo (de zoom 13 a 15 la escala se
// multiplica por 4 en un frame), interrumpía el paneo animado de
// Google y disparaba 'idle' en cada paso, así que el clusterer
// re-agrupaba, quitaba y reponía pines DOM (con su easing y reflow)
// varias veces por vuelo. En un teléfono modesto eso satura el hilo
// principal y el compositor: parpadean el mapa, los pines y hasta
// los botones blancos que van encima del canvas WebGL.
//
// Ahora el vuelo es UNA sola animación rAF que interpola centro y
// zoom fraccionario (el mapa vectorial lo acepta) con easing: la
// cámara se mueve continuo, 'idle' llega una vez al final y el
// clusterer re-agrupa una sola vez, con el easing de pines intacto.
// Este módulo es puro para probarlo sin mapa.
import { latLngToWorldPoint } from './mapCentering.js';

// Inverso de latLngToWorldPoint (mundo de 256 px en zoom 0).
export function worldPointToLatLng(point) {
  const lng = (point.x / 256) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * point.y) / 256;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lng };
}

// Suave al arrancar y al llegar: sin el tirón inicial de un easeOut
// ni el frenazo seco de un lineal.
export function easeInOutCubic(t) {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

// Duración según cuánto hay que acercar y cuánto hay que desplazarse
// en pantalla: un toque cercano no debe tardar lo mismo que cruzar
// la ciudad, pero tampoco debe ser un salto. Acotada 420–850 ms.
export function flyDurationMs({ zoomDelta = 0, distancePx = 0 } = {}) {
  const ms = 420 + Math.abs(zoomDelta) * 110 + Math.min(distancePx, 1200) * 0.18;
  return Math.round(Math.min(850, Math.max(420, ms)));
}

// Distancia en píxeles de pantalla entre dos centros al zoom dado.
export function flyDistancePx(a, b, zoom) {
  if (!a || !b) return 0;
  const pa = latLngToWorldPoint(a.lat, a.lng);
  const pb = latLngToWorldPoint(b.lat, b.lng);
  const scale = Math.pow(2, zoom || 0);
  return Math.hypot((pb.x - pa.x) * scale, (pb.y - pa.y) * scale);
}

// Cámara en el instante `progress` (0–1) del vuelo: centro
// interpolado en coordenadas de mundo (la recta en pantalla, como el
// paneo de Google) y zoom fraccionario interpolado con el mismo
// easing, para que acercamiento y desplazamiento vayan a la par.
export function interpolateFlyCamera({ startCenter, destCenter, startZoom, targetZoom, progress }) {
  const eased = easeInOutCubic(progress);
  if (eased <= 0) return { center: { ...startCenter }, zoom: startZoom };
  if (eased >= 1) return { center: { ...destCenter }, zoom: targetZoom };
  const a = latLngToWorldPoint(startCenter.lat, startCenter.lng);
  const b = latLngToWorldPoint(destCenter.lat, destCenter.lng);
  return {
    center: worldPointToLatLng({
      x: a.x + (b.x - a.x) * eased,
      y: a.y + (b.y - a.y) * eased,
    }),
    zoom: startZoom + (targetZoom - startZoom) * eased,
  };
}

// ¿Es el mismo vuelo que ya está en curso? El efecto de pines se
// re-corre cuando llegan datos o se re-mide la tarjeta; relanzar el
// mismo vuelo reiniciaba el paneo y el zoom (parpadeo). Tolerancias:
// ~1 m en posición, zoom exacto y 8 px de desplazamiento del pin.
export function sameFlyTarget(a, b) {
  if (!a || !b) return false;
  return Math.abs(a.lat - b.lat) < 0.00001
    && Math.abs(a.lng - b.lng) < 0.00001
    && a.targetZoom === b.targetZoom
    && Math.abs((a.yOffsetPx || 0) - (b.yOffsetPx || 0)) <= 8;
}
