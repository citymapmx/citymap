import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getCityHeroBgImage, resolveCityHeroImage } from '../lib/cityHeroImages.js';

// ── Foto de ciudad borrada que seguía en el inicio (14 dic 2026,
// Jonathan borró la foto de Tepic en Admin y seguía saliendo) ──
// Capas de caché diagnosticadas:
// 1. Snapshot fijo cityHeroImages.js + `bg_image || snapshot` en App:
//    al borrar (bg_image = null) caía al snapshot y la foto volvía
//    PARA SIEMPRE, sin TTL que lo arreglara. Era la causa raíz.
// 2. Admin solo recargaba su lista (load("cities")): el store del
//    inicio quedaba viejo hasta la frescura de 5 min de
//    refreshCities.
// 3. SW CacheFirst de imágenes y caché local cg_data_* (ci): sirven
//    la foto vieja si la URL se sigue pidiendo / hasta revalidar;
//    dejan de importar cuando la URL ya no se pide.

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('foto de ciudad borrada no resucita', () => {
  it('con la fila conocida y bg_image null, no hay foto (sin snapshot)', () => {
    const cities = [{ slug: 'guadalajara', bg_image: null }];
    expect(resolveCityHeroImage(cities, 'guadalajara')).toBeNull();
    // Aunque el snapshot tenga esa ciudad:
    expect(getCityHeroBgImage('guadalajara')).not.toBeNull();
  });

  it('con la fila conocida manda su bg_image (foto nueva gana al snapshot)', () => {
    const cities = [{ slug: 'guadalajara', bg_image: 'https://example.com/nueva.webp' }];
    expect(resolveCityHeroImage(cities, 'guadalajara')).toBe('https://example.com/nueva.webp');
  });

  it('sin fila todavía (arranque en frío) el snapshot precarga como antes', () => {
    expect(resolveCityHeroImage([], 'guadalajara')).toBe(getCityHeroBgImage('guadalajara'));
    expect(resolveCityHeroImage(null, 'zapopan')).toBe(getCityHeroBgImage('zapopan'));
    expect(resolveCityHeroImage([{ slug: 'otra', bg_image: 'x' }], 'zapopan'))
      .toBe(getCityHeroBgImage('zapopan'));
  });

  it('Tepic ya no está en el snapshot (foto borrada el 14 dic 2026)', () => {
    expect(getCityHeroBgImage('tepic')).toBeNull();
    expect(resolveCityHeroImage([], 'tepic')).toBeNull();
  });

  it('App resuelve el héroe con resolveCityHeroImage, sin el || snapshot', () => {
    const app = read('../App.jsx');
    expect(app).toContain('const cityImg = resolveCityHeroImage(cities, activeCity);');
    expect(app).not.toContain('?.bg_image || getCityHeroBgImage(activeCity)');
  });

  it('Admin sincroniza el store al instante y fuerza refreshCities al subir/quitar', () => {
    const admin = read('../components/admin/AdminCitiesTab.jsx');
    expect(admin).toContain('const syncCityPhoto = async (city, bgImage) => {');
    expect(admin).toContain('store.setCities((prev) => prev.map((c) => (c.id === city.id ? { ...c, bg_image: bgImage } : c)));');
    expect(admin).toContain('await store.refreshCities(true);');
    expect(admin).toContain('await syncCityPhoto(c, url);');
    expect(admin).toContain('await syncCityPhoto(c, null);');
  });
});
