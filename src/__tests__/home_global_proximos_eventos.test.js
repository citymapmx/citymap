import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Carrusel del inicio global (20 Nov 2026, reporte de Jonathan): solo
// mostraba 4 eventos y dos eran el mismo LUDÕ. Causa: la consulta de
// eventos pedía `order=date.asc&limit=60` SIN filtro de fecha, así que
// traía los 60 eventos APROBADOS MÁS VIEJOS y el filtro de cliente
// dejaba solo los que seguían vigentes (7 de 60; 4 en ciudades
// mexicanas). El arreglo: el filtro de fecha va en el servidor para
// que `limit=60` traiga los 60 PRÓXIMOS, y el filtro de cliente juzga
// cada evento en la zona horaria de SU ciudad (isEventUpcoming).
// El carrusel muestra los 10 más próximos (MAX_EVENTS en
// EventPeekCarousel, igual que en la página de ciudad).
// 3 dic 2026: la rueda 3D se quitó y el carrusel B tomó su lugar; el
// tope de 10 y los filtros se mantienen.
describe('inicio global A: sin carrusel; los eventos solo cuentan vigentes y públicos', () => {
  const src = read('../views/GlobalHomeView.jsx');
  const lib = read('../lib/inicioGlobal.js');

  it('ya no descarga eventos del muro ni monta el carrusel', () => {
    expect(src).not.toContain('EventPeekCarousel');
    expect(src).not.toContain('isEventUpcoming');
    expect(src.match(/sb\.get\('events'/g)).toHaveLength(1); // solo buscador
  });

  it('el conteo de eventos filtra por fecha en el servidor (date o end_date) y sin privados', () => {
    expect(lib).toContain('visibility=neq.private');
    expect(lib).toContain('date.gte.${today}');
    expect(lib).toContain('end_date.gte.${today}');
  });

  it('el carrusel de ciudad conserva su tope de 10', () => {
    const carousel = read('../components/home/EventPeekCarousel.jsx');
    expect(carousel).toContain('MAX_EVENTS = 10');
    expect(carousel).toContain('slice(0, MAX_EVENTS)');
  });
});
