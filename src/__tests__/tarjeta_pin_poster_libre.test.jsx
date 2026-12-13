import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Tarjeta del pin estilo póster libre (13 dic 2026, Jonathan, opción A
// del Space propuestas-tarjeta-del-pin, con la captura del Andador de
// Jala en Tepic): la imagen va completa, sin recortar y en su
// proporción natural con tope de alto, y el título y las píldoras
// «Ver detalles» / «Iniciar ruta» van FUERA de la imagen, abajo.
// Antes el evento llevaba título y píldoras sobre un degradado encima
// del póster (caja fija de 260) y el negocio recortaba la foto a
// cover en una caja de 110 (y en el servidor con 800×400).
describe('tarjeta del pin estilo póster libre (13 dic 2026)', () => {
  const mapSrc = read('../views/MapView.jsx');
  const evCard = mapSrc.slice(mapSrc.indexOf('Map Pin Card — Evento'), mapSrc.indexOf('Map Pin Card — Negocio'));
  const bizCard = mapSrc.slice(mapSrc.indexOf('Map Pin Card — Negocio'), mapSrc.indexOf('Map Pin Card — Servicio'));

  it('evento: póster completo en proporción natural con tope de alto, sin caja fija ni degradado encima', () => {
    expect(evCard).toContain('maxHeight: "min(46vh, 380px)", objectFit: "contain"');
    expect(evCard).toContain('height: "auto"');
    expect(evCard).not.toContain('height: navActive ? 64 : 260');
    expect(evCard).not.toContain('linear-gradient(to top, rgba(0,0,0,0.8), transparent)');
    // Solo ancho al pedir la imagen: con alto el servidor recorta.
    expect(evCard).toContain('getThumbUrl(mapPin.img_url || mapPin.img, 800)');
  });

  it('evento: título, cuenta atrás y píldoras fuera de la imagen, en el pie con el tema', () => {
    const imgAt = evCard.indexOf('<img');
    const titleAt = evCard.indexOf('{mapPin.title}');
    const pillsAt = evCard.indexOf('ver_detalles');
    expect(imgAt).toBeGreaterThan(-1);
    expect(titleAt).toBeGreaterThan(imgAt);
    expect(pillsAt).toBeGreaterThan(titleAt);
    // El título ya no es blanco con sombra sobre la foto: usa el tema
    // (claro y oscuro) en el pie.
    expect(evCard).toContain('fontSize: 16, color: navT.text');
    expect(evCard).not.toContain('textShadow: "0 2px 8px rgba(0,0,0,0.8)"');
    // La cuenta atrás también salió de la imagen (antes bottom: 88).
    expect(evCard).not.toContain('bottom: 88');
    expect(evCard).toContain('background: navT.text, color: navT.bg, padding: "4px 10px"');
  });

  it('evento: cierre, apertura y ruta intactos', () => {
    expect(evCard).toContain('onClick={(e) => { e.stopPropagation(); setMapPin(null); }}');
    expect(evCard).toContain('onClick={() => { setOpenedFromMap(true); setSelectedEvent(mapPin); setMapPin(null); }}');
    expect(evCard).toContain('startRouteFromCard()');
    expect(evCard).toContain('routeControls(false)');
  });

  it('negocio: foto completa sin recorte del servidor ni de la caja, con tope de alto', () => {
    expect(bizCard).toContain('maxHeight: "min(34vh, 240px)", objectFit: "contain"');
    expect(bizCard).toContain('getThumbUrl(mapPin.photos?.[0]?.url || mapPin.logo_url || mapPin.banner_url, 800)');
    expect(bizCard).not.toContain('800, 400');
    expect(bizCard).not.toContain('objectFit: "cover"');
    expect(bizCard).not.toContain('height: navActive ? 64 : 110');
    // Sin foto, el emoji conserva su caja de 110.
    expect(bizCard).toContain('height: 110, display: "flex"');
    // Título y píldoras siguen debajo de la imagen.
    expect(bizCard.indexOf('{mapPin.name}')).toBeGreaterThan(bizCard.indexOf('<img'));
  });
});
