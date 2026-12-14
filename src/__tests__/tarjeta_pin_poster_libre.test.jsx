import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Tarjeta del pin: la imagen rellena la tarjeta (14 dic 2026,
// Jonathan: «la imagen de la tarjeta del pin no rellena la tarjeta
// y tarda en cargar»). Sustituye al póster libre con barras del
// 13 dic EN ESTA tarjeta: caja fija (evento 4:3, negocio 16:10) a
// todo el ancho, object-fit cover sin deformar, recorte de
// servidor al tamaño real de despliegue (2x: 800×600 / 800×500)
// con srcset 400/800 + sizes, eager con prioridad alta y
// crossOrigin para la caché SW. El título y las píldoras siguen
// FUERA de la imagen, en el pie de la tarjeta.
describe('tarjeta del pin: imagen que rellena y carga rápido (14 dic 2026)', () => {
  const mapSrc = read('../views/MapView.jsx');
  const evCard = mapSrc.slice(mapSrc.indexOf('Map Pin Card — Evento'), mapSrc.indexOf('Map Pin Card — Negocio'));
  const bizCard = mapSrc.slice(mapSrc.indexOf('Map Pin Card — Negocio'), mapSrc.indexOf('Map Pin Card — Servicio'));

  it('evento: caja 4:3 a todo el ancho, cover, recorte 800×600 con srcset', () => {
    expect(evCard).toContain('aspectRatio: "4 / 3"');
    expect(evCard).toContain('maxHeight: "min(46vh, 380px)", objectFit: "cover"');
    expect(evCard).not.toContain('objectFit: "contain"');
    expect(evCard).not.toContain('height: "auto"');
    expect(evCard).toContain('getThumbUrl(mapPin.img_url || mapPin.img, 800, 600)');
    expect(evCard).toContain('getThumbSrcSet(mapPin.img_url || mapPin.img, [400, 800], 600)');
    expect(evCard).toContain('sizes="(max-width: 640px) 100vw, 400px"');
    expect(evCard).toContain('loading="eager"');
    expect(evCard).toContain('fetchPriority="high"');
    expect(evCard).toContain('crossOrigin={photoCrossOrigin(mapPin.img_url || mapPin.img)}');
    expect(evCard).not.toContain('linear-gradient(to top, rgba(0,0,0,0.8), transparent)');
  });

  it('evento: título, cuenta atrás y píldoras fuera de la imagen, en el pie con el tema', () => {
    const imgAt = evCard.indexOf('<img');
    const titleAt = evCard.indexOf('{mapPin.title}');
    const pillsAt = evCard.indexOf('ver_detalles');
    expect(imgAt).toBeGreaterThan(-1);
    expect(titleAt).toBeGreaterThan(imgAt);
    expect(pillsAt).toBeGreaterThan(titleAt);
    expect(evCard).toContain('fontSize: 16, color: navT.text');
    expect(evCard).not.toContain('textShadow: "0 2px 8px rgba(0,0,0,0.8)"');
    expect(evCard).not.toContain('bottom: 88');
    expect(evCard).toContain('background: navT.text, color: navT.bg, padding: "4px 10px"');
  });

  it('evento: cierre, apertura y ruta intactos', () => {
    expect(evCard).toContain('onClick={(e) => { e.stopPropagation(); setMapPin(null); }}');
    expect(evCard).toContain('onClick={() => { setOpenedFromMap(true); setSelectedEvent(mapPin); setMapPin(null); }}');
    expect(evCard).toContain('startRouteFromCard()');
    expect(evCard).toContain('routeControls(false)');
  });

  it('negocio: caja 16:10, cover, recorte 800×500 con srcset y sin lazy', () => {
    expect(bizCard).toContain('aspectRatio: "16 / 10"');
    expect(bizCard).toContain('maxHeight: "min(34vh, 240px)", objectFit: "cover"');
    expect(bizCard).not.toContain('objectFit: "contain", background: navT.bg');
    expect(bizCard).toContain('getThumbUrl(mapPin.photos?.[0]?.url || mapPin.logo_url || mapPin.banner_url, 800, 500)');
    expect(bizCard).toContain('getThumbSrcSet(mapPin.photos?.[0]?.url || mapPin.logo_url || mapPin.banner_url, [400, 800], 500)');
    expect(bizCard).toContain('loading="eager"');
    expect(bizCard).not.toContain('loading="lazy"');
    expect(bizCard).not.toContain('height: navActive ? 64 : 110');
    // Sin foto, el emoji conserva su caja de 110.
    expect(bizCard).toContain('height: 110, display: "flex"');
    // Título y píldoras siguen debajo de la imagen.
    expect(bizCard.indexOf('{mapPin.name}')).toBeGreaterThan(bizCard.indexOf('<img'));
  });
});
