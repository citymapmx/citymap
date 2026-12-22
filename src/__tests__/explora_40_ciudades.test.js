import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { crossDomainCityUrl } from '../lib/seoRoutes.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Ciudades en los dos dominios: la parrilla del inicio global A y su
// «Ver todas» listan TODAS las ciudades activas (21 nov 2026); tocar
// una de otro dominio salta a su canónica (abajo).

describe('Ciudades del inicio global A: parrilla y Ver todas en los dos dominios', () => {
  const src = read('../views/GlobalHomeView.jsx');

  it('la lista es TODAS las ciudades activas, sin filtro por dominio', () => {
    expect(src).toContain('setAllCities(cityList)');
    expect(src).not.toContain('setAllCities(hostCities)');
    expect(src).toContain('pickFeaturedCities(allCities)');
    expect(src).toContain('sortCitiesForAll(allCities, counts)');
  });

  it('los conteos se piden primero para las 8 y para todas al abrir Ver todas', () => {
    expect(src).toContain('fetchCounts(FEATURED_CITY_SLUGS');
    expect(src).toContain('fetchCounts(allCities.map((c) => c.slug))');
    expect(src).toContain("sb.count('businesses', q.biz)");
    expect(src).toContain("sb.count('events', q.ev)");
  });

  it('el buscador en vivo sigue filtrado por dominio y sin eventos privados', () => {
    expect(src).toContain('hostIncludesCity(v.city_slug, lookupCities)');
    expect(src).toContain("ev.visibility !== 'private'");
    expect(src).toContain('hostIncludesCityList(ev.city_slug, lookupCities)');
  });

  it('la tarjeta navega con navigate(`/${slug}`) y Ver todas abre en la misma vista', () => {
    expect(src).toContain('tapFor(`ciudad-${city.slug}`, () => navigate(`/${city.slug}`))');
    expect(src).toContain('const visibleCities = showAll ? filterCities(allSorted, cityQuery) : featuredCities;');
  });
});

describe('toque en la tarjeta: salto de dominio (PR #423)', () => {
  it('una mexicana tocada en .world salta a citymap.mx', () => {
    expect(crossDomainCityUrl('/guadalajara', true)).toMatch(new RegExp('^https://citymap.mx/guadalajara([?]cg_v=.+)?$'));
    expect(crossDomainCityUrl('/tepic', true)).toMatch(new RegExp('^https://citymap.mx/tepic([?]cg_v=.+)?$'));
  });

  it('una internacional tocada en .mx salta a .world con su prefijo de país', () => {
    expect(crossDomainCityUrl('/madrid', false)).toMatch(new RegExp('^https://www.citymap.world/es/madrid([?]cg_v=.+)?$'));
    expect(crossDomainCityUrl('/tokio', false)).toMatch(new RegExp('^https://www.citymap.world/jp/tokio([?]cg_v=.+)?$'));
    expect(crossDomainCityUrl('/paris', false)).toMatch(new RegExp('^https://www.citymap.world/fr/paris([?]cg_v=.+)?$'));
  });

  it('en su propio dominio no hay salto', () => {
    expect(crossDomainCityUrl('/guadalajara', false)).toBeNull();
    expect(crossDomainCityUrl('/madrid', true)).toBeNull();
    expect(crossDomainCityUrl('/jp/tokio', true)).toBeNull();
  });

  it('Nueva York es ciudad world: en .mx salta a .world y en .world se queda', () => {
    expect(crossDomainCityUrl('/new-york', false)).toMatch(new RegExp('^https://www.citymap.world/us/new-york([?]cg_v=.+)?$'));
    expect(crossDomainCityUrl('/new-york', true)).toBeNull();
  });
});
