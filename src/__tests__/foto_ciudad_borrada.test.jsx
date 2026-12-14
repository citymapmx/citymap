import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  resolveCityHeroImage,
  syncCityPhotoInLocalCaches,
  writeCitiesToLocalCaches,
} from '../lib/cityHeroImages.js';

// ── Foto de ciudad borrada que seguía en el inicio (14 dic 2026,
// Jonathan borró la foto de Tepic en Admin; salía una de la catedral
// y tras la #745 salió OTRA distinta) ──
// Base verificada por PostgREST: tepic.bg_image = null,
// xalisco.bg_image = .../xalisco-bg.webp (Palacio Municipal de
// Xalisco, no la catedral: la agrupada no era la fuente).
// Capas diagnosticadas:
// 1. Snapshot fijo slug → <slug>-bg[-v2].webp + `bg_image ||
//    snapshot`: al borrar (bg_image = null) caía al snapshot
//    (tepic-bg-v2.webp, plaza/catedral aérea) y la foto volvía para
//    siempre. La #745 quitó Tepic del mapa y resolvió null con la
//    fila conocida, pero el snapshot seguía para las demás
//    ciudades en frío / si la oleada de cities fallaba.
// 2. Caché local cg_data_<ciudad>_v5 (`ci`): loadData restaura las
//    ciudades guardadas y pinta el inicio desde ahí antes de
//    revalidar; Admin no la tocaba al borrar, así que al reabrir la
//    foto vieja reaparecía hasta la oleada (o se quedaba sin red).
// 3. SW: imágenes CacheFirst y API NetworkFirst con timeout solo
//    sirven la foto vieja si su URL se sigue pidiendo; dejan de
//    importar cuando ya no se pide.
// Arreglo: sin foto de respaldo. El héroe solo sale del bg_image de
// la propia ciudad; sin fila o bg_image null/vacío, no hay foto.

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

const TEPIC = { id: 'tepic-id', slug: 'tepic', name: 'Tepic', state: 'Nayarit;Xalisco', bg_image: null };
const XALISCO = { id: 'xalisco-id', slug: 'xalisco', name: 'Xalisco', state: 'Nayarit', bg_image: 'https://example.com/xalisco-bg.webp' };

function fakeStorage(entries) {
  const map = new Map(Object.entries(entries));
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    map,
  };
}

describe('foto de ciudad borrada no resucita (sin respaldo)', () => {
  it('bg_image null = sin foto, aunque la agrupada Xalisco tenga foto', () => {
    expect(resolveCityHeroImage([TEPIC, XALISCO], 'tepic')).toBeNull();
    expect(resolveCityHeroImage([TEPIC, XALISCO], 'xalisco')).toBe(XALISCO.bg_image);
  });

  it('bg_image vacío o de espacios = sin foto', () => {
    expect(resolveCityHeroImage([{ slug: 'tepic', bg_image: '' }], 'tepic')).toBeNull();
    expect(resolveCityHeroImage([{ slug: 'tepic', bg_image: '   ' }], 'tepic')).toBeNull();
    expect(resolveCityHeroImage([{ slug: 'tepic' }], 'tepic')).toBeNull();
  });

  it('sin fila todavía (frío, caché limpia, cities caído) no hay snapshot', () => {
    expect(resolveCityHeroImage([], 'tepic')).toBeNull();
    expect(resolveCityHeroImage([], 'guadalajara')).toBeNull();
    expect(resolveCityHeroImage(null, 'zapopan')).toBeNull();
    expect(resolveCityHeroImage(undefined, 'zapopan')).toBeNull();
    expect(resolveCityHeroImage([XALISCO], 'tepic')).toBeNull();
    expect(resolveCityHeroImage([TEPIC], null)).toBeNull();
    expect(resolveCityHeroImage([TEPIC], '')).toBeNull();
  });

  it('con foto en base manda su bg_image tal cual', () => {
    const cities = [{ slug: 'guadalajara', bg_image: 'https://example.com/nueva.webp' }];
    expect(resolveCityHeroImage(cities, 'guadalajara')).toBe('https://example.com/nueva.webp');
  });

  it('ya no existe snapshot fijo en cityHeroImages.js', () => {
    const lib = read('../lib/cityHeroImages.js');
    expect(lib).not.toContain('CITY_HERO_BG_FILE');
    expect(lib).not.toContain('getCityHeroBgImage');
    expect(lib).not.toContain('-bg-v2.webp');
    expect(lib).not.toContain('-bg.webp');
  });

  it('App resuelve el héroe con resolveCityHeroImage, sin fallback', () => {
    const app = read('../App.jsx');
    expect(app).toContain('const cityImg = resolveCityHeroImage(cities, activeCity);');
    expect(app).not.toContain('getCityHeroBgImage');
  });

  it('Admin sincroniza store, caché local y fuerza refreshCities al subir/quitar', () => {
    const admin = read('../components/admin/AdminCitiesTab.jsx');
    expect(admin).toContain('const syncCityPhoto = async (city, bgImage) => {');
    expect(admin).toContain('store.setCities((prev) => prev.map((c) => (c.id === city.id ? { ...c, bg_image: bgImage } : c)));');
    expect(admin).toContain('syncCityPhotoInLocalCaches(localStorage, city.id, bgImage)');
    expect(admin).toContain('await store.refreshCities(true);');
    expect(admin).toContain('await syncCityPhoto(c, url);');
    expect(admin).toContain('await syncCityPhoto(c, null);');
  });

  it('refreshCities deja el ci de las cachés locales como vino de base', () => {
    const store = read('../store/useDataStore.js');
    expect(store).toContain('writeCitiesToLocalCaches(localStorage, cities)');
  });
});

describe('caché local cg_data_* no repinta la foto borrada', () => {
  const cacheWith = (ci) => JSON.stringify({ ci, e: [], savedAt: 123, savedDay: '2026-12-14' });

  it('syncCityPhotoInLocalCaches borra el bg_image en todas las cachés, sin tocar savedAt', () => {
    const old = { ...TEPIC, bg_image: 'https://example.com/tepic-bg-v2.webp' };
    const storage = fakeStorage({
      cg_data_tepic_v5: cacheWith([old, XALISCO]),
      cg_data_guadalajara_v5: cacheWith([old]),
      cg_city_slug: 'tepic',
      otra_clave: cacheWith([old]),
    });
    expect(syncCityPhotoInLocalCaches(storage, 'tepic-id', null)).toBe(2);
    for (const key of ['cg_data_tepic_v5', 'cg_data_guadalajara_v5']) {
      const cache = JSON.parse(storage.map.get(key));
      expect(cache.ci.find((c) => c.slug === 'tepic').bg_image).toBeNull();
      expect(cache.savedAt).toBe(123);
    }
    // La agrupada no se toca y las claves ajenas tampoco.
    expect(JSON.parse(storage.map.get('cg_data_tepic_v5')).ci.find((c) => c.slug === 'xalisco').bg_image)
      .toBe(XALISCO.bg_image);
    expect(JSON.parse(storage.map.get('otra_clave')).ci[0].bg_image).toContain('tepic-bg-v2');
    // Segunda vez ya no hay nada que cambiar.
    expect(syncCityPhotoInLocalCaches(storage, 'tepic-id', null)).toBe(0);
  });

  it('writeCitiesToLocalCaches reemplaza ci por la lista fresca', () => {
    const old = { ...TEPIC, bg_image: 'https://example.com/vieja.webp' };
    const storage = fakeStorage({
      cg_data_tepic_v5: cacheWith([old]),
      cg_data_zapopan_v5: JSON.stringify({ e: [], savedAt: 9 }),
      cg_data_rota_v5: '{no-json',
    });
    expect(writeCitiesToLocalCaches(storage, [TEPIC, XALISCO])).toBe(1);
    const cache = JSON.parse(storage.map.get('cg_data_tepic_v5'));
    expect(cache.ci).toEqual([TEPIC, XALISCO]);
    expect(cache.savedAt).toBe(123);
    expect(writeCitiesToLocalCaches(storage, [])).toBe(0);
    expect(writeCitiesToLocalCaches(null, [TEPIC])).toBe(0);
  });
});
