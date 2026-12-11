// Ruta del menú de un negocio (11 dic 2026, Katz's Delicatessen):
// el primer menú extranjero no abría desde la ficha en citymap.world.
// La ficha vive en /us/new-york/<slug> (3 segmentos con prefijo de
// país) y el botón «Ver menú» navegaba a /new-york/<slug>/menu, SIN
// prefijo: también 3 segmentos. El router clasifica por conteo de
// segmentos, así que esa ruta caía como ficha (isDetailPath: en
// .world, 3 segmentos = detalle) y como inicio (isHomePath: hasta 3):
// la URL y el título cambiaban a menú, pero MenuView nunca se
// montaba y la pantalla se quedaba en la ficha o en el fondo pastel
// del inicio. En citymap.mx no pasaba: el menú son 3 segmentos y la
// ficha 2, sin ambigüedad. Por eso solo fallaba el primer menú de
// una ciudad extranjera.
import { buildCityPath, parseSegments } from './domain.js';

// ¿La ruta es el menú de un negocio /:ciudad/:slug/menu? Tras quitar
// el prefijo de país son 3 segmentos, con o sin prefijo en la URL
// (/new-york/katz/menu y /us/new-york/katz/menu). Un negocio cuyo
// slug sea «menu» (/tepic/menu, 2 segmentos) NO es un menú: el sufijo
// solo vale como tercer segmento, igual que /reservar.
export function isMenuPath(pathname) {
  const { segments } = parseSegments(String(pathname || '').split('/').filter(Boolean));
  return segments.length === 3 && segments[2] === 'menu';
}

// Ruta canónica del menú en el dominio actual: en citymap.world lleva
// el prefijo de país (/us/new-york/<slug>/menu, la misma que sirve el
// enlace directo) y en citymap.mx va sin prefijo
// (/tepic/<slug>/menu). cities: lista de ciudades (para el código de
// país); sin ella, buildCityPath usa 'mx' como respaldo.
export function buildMenuPath(citySlug, bizSlug, cities = []) {
  return `${buildCityPath(citySlug, cities)}/${bizSlug}/menu`;
}
