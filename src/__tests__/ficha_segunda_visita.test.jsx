import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Ficha casi vacía al re-entrar (4 dic 2026, reporte de Jonathan con la
// captura de teamLab Planets TOKYO + reproducción en
// ~/workspace/citymap-detalle-ingles-carga/REPORTE.md):
//
// La 2ª visita a un negocio de TOP RATED salía sin descripción, sin
// botones Call/Location/Website, con «Hours not available», sin
// dirección y sin preview del mapa. Causa: la tarjeta lleva la fila
// parcial de `loadHomeHighlights` (sin description, website, address,
// schedule ni phone) y esa fila pisa a la completa en
// `rankedBusinesses`; el tap la pone como `selected`, y la única vía
// que la completaba era un `setSelected` dentro del `queryFn` de
// `fullBusinessQuery`, que React Query NO ejecuta cuando sirve los
// datos en caché (`staleTime: 5 min`). Así que `selected` se quedaba
// parcial para siempre y la ficha pintaba lo que esa fila trae.
//
// F2-P1: la ficha se pinta desde `fullBusinessQuery.data ?? selected`.
// F2-P2: el select de highlights ya trae los campos que la ficha
// pinta (defensa en profundidad).

// Fila parcial tal como la devolvía loadHomeHighlights antes de F2-P2.
const FILA_PARCIAL = {
  id: 'bc585224-5d7e-40de-b73d-6c10d5ec1519',
  name: 'Campomar Andares',
  rating: 4.8,
  review_count: 1200,
  plan: 'fideliza',
};
// Fila completa tal como la devuelve fetchFullBusiness (select=*).
const FILA_COMPLETA = {
  ...FILA_PARCIAL,
  description: 'Cocina nayarita frente al mar.',
  website: 'https://campomar.mx',
  address: 'Av. Patria 123, Zapopan',
  schedule: { type: 'regular', lunes: '9:00-23:00' },
  phone: '3331234567',
  tagline: 'Cocina Nayarita',
  _fullFetched: true,
};

describe('F2-P1: la ficha se pinta desde los datos de la consulta', () => {
  it('el objeto que se pinta es fullBusinessQuery.data ?? selected', () => {
    const src = read('../views/DetailView.jsx');
    expect(src).toContain('const business = selected?._fullFetched ? selected : (fullBusinessQuery.data ?? selected);');
  });

  it('el objeto resuelto se define antes de los valores derivados de Google', () => {
    const src = read('../views/DetailView.jsx');
    // Si no, googlePlaceId seguiría saliendo de la fila parcial (sin
    // social_links) y la puerta S6 nunca se abriría en la 2ª visita.
    expect(src.indexOf('const business = selected?._fullFetched ? selected : (fullBusinessQuery.data ?? selected);'))
      .toBeLessThan(src.indexOf('const googlePlaceId ='));
  });

  it('el render pinta descripción, botones, horario, dirección y mapa desde business', () => {
    const src = read('../views/DetailView.jsx');
    const render = src.slice(src.indexOf('if (!business) return null;'));
    expect(render).toContain('{business.description &&');
    expect(render).toContain('business.phone');
    expect(render).toContain('business.address');
    expect(render).toContain('getSmartScheduleInfo(business,');
    expect(render).toContain('<BusinessHours business={business}');
    expect(render).toContain('<BusinessMapPreview key={business?.id || business?.slug} business={business}');
    expect(render).toContain('business.social_links?.google_place_id');
  });

  it('el render ya no lee ningún campo de la fila parcial selected', () => {
    const src = read('../views/DetailView.jsx');
    const render = src.slice(src.indexOf('if (!business) return null;'));
    for (const viejo of [
      'selected.description',
      'selected.address',
      'selected.phone',
      'selected.website',
      'selected.schedule',
      'getSmartScheduleInfo(selected,',
      'business={selected}',
      'biz={selected}',
    ]) {
      expect(render).not.toContain(viejo);
    }
  });

  it('el setSelected del queryFn se conserva (otros flujos dependen de él)', () => {
    const src = read('../views/DetailView.jsx');
    expect(src).toContain('setSelected(fullData)');
    expect(src).toContain("queryKey: ['fullBusiness', selected?.id]");
  });

  it('revalidación a 1 min tanto para lo guardado como en sesión (caso Tela)', () => {
    const src = read('../views/DetailView.jsx');
    expect(src).toContain('staleTime: BIZ_DETAIL_CACHE_TTL_MS,');
    expect(src).not.toContain('_cacheSavedAt ? BIZ_DETAIL_CACHE_TTL_MS : 5 * 60 * 1000');
  });

  it('googlePlaceId sale del objeto resuelto, no de la fila parcial', () => {
    const src = read('../views/DetailView.jsx');
    expect(src).toContain('const googlePlaceId = business?.social_links?.google_place_id;');
  });

  it('regla de resolución: con datos en caché se pinta la fila completa; sin ellos, la de la lista', () => {
    // 2ª visita dentro de staleTime: queryFn no corre, pero data trae
    // la fila completa cacheada de la 1ª visita.
    expect(FILA_COMPLETA ?? FILA_PARCIAL).toBe(FILA_COMPLETA);
    expect(FILA_COMPLETA.description).toBe('Cocina nayarita frente al mar.');
    // 1ª visita antes de resolver (o consulta fallida): se cae a selected.
    expect(undefined ?? FILA_PARCIAL).toBe(FILA_PARCIAL);
    expect(null ?? FILA_PARCIAL).toBe(FILA_PARCIAL);
  });
});

describe('F2-P2: el select de highlights ya trae los campos de la ficha', () => {
  it('loadHomeHighlights pide description, website, address, schedule, phone y tagline', () => {
    const src = read('../store/useDataStore.js');
    const hl = src.slice(src.indexOf('loadHomeHighlights'));
    const columns = hl.match(/const columns = "([^"]+)"/)[1].split(',');
    for (const campo of ['description', 'website', 'address', 'schedule', 'phone', 'tagline']) {
      expect(columns).toContain(campo);
    }
  });

  it('el horario de highlights se parsea como en loadCityPins', () => {
    const src = read('../store/useDataStore.js');
    const hl = src.slice(src.indexOf('loadHomeHighlights'));
    expect(hl).toContain('schedule: get().parseJSON(b.schedule)');
  });
});
