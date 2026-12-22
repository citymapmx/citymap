import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  FEATURED_CITY_SLUGS,
  pickFeaturedCities,
  sortCitiesForAll,
  filterCities,
  cityCountQueries,
  mergeCityCount,
} from '../lib/inicioGlobal.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

const CITIES = [
  { slug: 'paris', name: 'París', country: 'Francia' },
  { slug: 'guadalajara', name: 'Guadalajara', state: 'Jalisco', country: 'México' },
  { slug: 'tepic', name: 'Tepic', state: 'Nayarit', country: 'México' },
  { slug: 'tlaquepaque', name: 'Tlaquepaque', state: 'Jalisco', country: 'México' },
  { slug: 'new-york', name: 'Nueva York', country: 'Estados Unidos' },
];

describe('inicio global A: parrilla de ciudades', () => {
  it('las 8 ciudades de la preview, en su orden', () => {
    expect(FEATURED_CITY_SLUGS).toEqual([
      'guadalajara', 'tepic', 'zapopan', 'puerto-vallarta',
      'ciudad-de-mexico', 'madrid', 'paris', 'new-york',
    ]);
  });

  it('pickFeaturedCities respeta el orden y salta las que no estén activas', () => {
    expect(pickFeaturedCities(CITIES).map((c) => c.slug))
      .toEqual(['guadalajara', 'tepic', 'paris', 'new-york']);
    expect(pickFeaturedCities([])).toEqual([]);
    expect(pickFeaturedCities(null)).toEqual([]);
  });

  it('Ver todas ordena por contenido y luego por nombre; sin conteos, alfabético', () => {
    const counts = {
      tepic: { biz: 128, ev: 10, total: 138 },
      guadalajara: { biz: 184, ev: 30, total: 214 },
    };
    expect(sortCitiesForAll(CITIES, counts).map((c) => c.slug))
      .toEqual(['guadalajara', 'tepic', 'new-york', 'paris', 'tlaquepaque']);
    expect(sortCitiesForAll(CITIES, {}).map((c) => c.name))
      .toEqual(['Guadalajara', 'Nueva York', 'París', 'Tepic', 'Tlaquepaque']);
  });

  it('el buscador de Ver todas ignora acentos y busca estado y país', () => {
    expect(filterCities(CITIES, 'paris').map((c) => c.slug)).toEqual(['paris']);
    expect(filterCities(CITIES, 'JALISCO').map((c) => c.slug)).toEqual(['guadalajara', 'tlaquepaque']);
    expect(filterCities(CITIES, 'francia').map((c) => c.slug)).toEqual(['paris']);
    expect(filterCities(CITIES, '')).toHaveLength(CITIES.length);
    expect(filterCities(CITIES, 'zzz')).toEqual([]);
  });
});

describe('inicio global A: conteos reales', () => {
  it('negocios aprobados de la ciudad y eventos públicos vigentes, sin privados', () => {
    const q = cityCountQueries('guadalajara', '2026-12-21');
    expect(q.biz).toContain('status=eq.approved');
    expect(q.biz).toContain('city_slug=eq.guadalajara');
    expect(q.ev).toContain('status=eq.approved');
    expect(q.ev).toContain('active=eq.true');
    expect(q.ev).toContain('visibility=neq.private');
    expect(q.ev).toContain('date.gte.2026-12-21');
    expect(q.ev).toContain('end_date.gte.2026-12-21');
  });

  it('si una consulta falla no hay conteo: nunca un número a medias', () => {
    expect(mergeCityCount(184, 30)).toEqual({ biz: 184, ev: 30, total: 214 });
    expect(mergeCityCount(0, 0)).toEqual({ biz: 0, ev: 0, total: 0 });
    expect(mergeCityCount(null, 30)).toBeNull();
    expect(mergeCityCount(184, null)).toBeNull();
    expect(mergeCityCount(undefined, undefined)).toBeNull();
  });
});

describe('inicio global A: la vista es la preview y nada más', () => {
  const src = read('../views/GlobalHomeView.jsx');

  it('logotipo, «¿A dónde vas?», buscador protagonista y Ciudades · Ver todas', () => {
    expect(src).toContain("t('home_a_donde_vas', '¿A dónde vas?')");
    expect(src).toContain("fixedPlaceholder={t('home_buscar_ciudad_negocio_evento', 'Ciudad, negocio o evento')}");
    expect(src).toContain("t('home_ciudades', 'Ciudades')");
    expect(src).toContain("t('detalle_ver_todas', 'Ver todas')");
    expect(src).toContain('inicio-global-grid');
    expect(src).toContain('grid-template-columns: repeat(2, 1fr)');
  });

  it('sin muro: no descarga negocios, eventos, tours ni guías del inicio', () => {
    expect(src).not.toContain('EventPeekCarousel');
    expect(src).not.toContain('StoryStrip');
    expect(src).not.toContain('TravelAffiliateRow');
    expect(src).not.toContain('home_tours_por_ciudad');
    expect(src).not.toContain('home_lugares_increibles');
    expect(src).not.toContain('home_restaurantes_conocer');
    expect(src).not.toContain('home_guias_articulos');
    expect(src).not.toContain('contextMessage');
    // Las únicas consultas de contenido son las del buscador en vivo.
    expect(src.match(/sb\.get\('businesses'/g)).toHaveLength(1);
    expect(src.match(/sb\.get\('events'/g)).toHaveLength(1);
    expect(src.match(/sb\.get\('experiences'/g)).toHaveLength(1);
  });

  it('tocar una ciudad entra directo con el toque de la app (ciudad por defecto incluida)', () => {
    expect(src).toContain('tapFor(`ciudad-${city.slug}`, () => navigate(`/${city.slug}`))');
  });

  it('conteos dinámicos con caché, primero las 8 y el resto al abrir Ver todas', () => {
    expect(src).toContain('readCachedPopCounts');
    expect(src).toContain('fetchCounts(FEATURED_CITY_SLUGS');
    expect(src).toContain('fetchCounts(allCities.map((c) => c.slug))');
    expect(src).not.toContain('184');
  });

  it('Ver todas es buscable en la misma vista y se puede volver', () => {
    expect(src).toContain('filterCities(allSorted, cityQuery)');
    expect(src).toContain("t('home_buscar_ciudad', 'Buscar ciudad')");
    expect(src).toContain('closeAll');
  });

  it('error nunca visible: reintento silencioso y vista sin conexión', () => {
    expect(src).toContain('LoadFailureView');
    expect(src).not.toContain('home_error_contenido_global');
  });

  it('el buscador compartido acepta placeholder fijo y altura grande sin tocar ciudad', () => {
    const bar = read('../components/home/DebouncedSearchBar.jsx');
    expect(bar).toContain('fixedPlaceholder = null');
    expect(bar).toContain('placeholder={fixedPlaceholder || ""}');
    expect(bar).toContain('enabled: !fixedPlaceholder');
  });
});
