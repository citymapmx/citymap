import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// El muro global con feed unificado se quitó el 21 dic 2026 (Jonathan
// eligió el inicio global simple A): ya no hay feed ni secciones que
// ordenar, solo la parrilla de ciudades.
describe('inicio global A: sin feed del muro', () => {
  const src = read('../views/GlobalHomeView.jsx');

  it('no hay feed, sortDate ni secciones del muro', () => {
    expect(src).not.toContain('sortDate');
    expect(src).not.toContain('const feed');
    expect(src).not.toContain('byRating');
  });

  it('la parrilla usa las 8 ciudades y Ver todas ordena por conteos', () => {
    expect(src).toContain('pickFeaturedCities(allCities)');
    expect(src).toContain('sortCitiesForAll(allCities, counts)');
  });
});
