// Velocidad H3 + H1 (5 dic 2026, PR velocidad-h3-h1):
// H3 — el patrón CacheFirst del SW no casaba con la ruta render/image
//   que usa la app: cada visita re-descargaba ~1,5 MB de imágenes.
// H1 — en frío los datos se pedían dos veces (oleada estrecha + refetch
//   de zona, ~208 KB duplicados + ~5 s secuenciales): ahora cities se
//   resuelve primero si la zona no se conoce y la única oleada ya sale
//   con el filtro ancho. La rama de refetch de eventos de fetchSecondary
//   NO se toca (red de seguridad de la #166, por si el early fetch sale
//   estrecho cuando refreshCities falla). El refetch de experiences se
//   quitó el 10 dic 2026 (H2, rapidez gama baja): la fase 2 ya pide
//   experiences con el filtro ancho, tras refreshCities, así que no
//   necesita refetch.
import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { useDataStore } from '../store/useDataStore.js';
import { sb } from '../lib/supabase.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

const SUPABASE = 'https://dpkjxhjkzdlkvyotoeai.supabase.co';
const renderUrl = `${SUPABASE}/storage/v1/render/image/public/media/cityguide/guadalajara-bg-v2.webp?width=800&quality=75`;
const objectUrl = `${SUPABASE}/storage/v1/object/public/media/cityguide/x.webp`;
const cloudinaryUrl = 'https://res.cloudinary.com/demo/image/upload/x.jpg';
const restUrl = `${SUPABASE}/rest/v1/events?select=*`;
const otherHostUrl = 'https://example.com/storage/v1/render/image/public/media/x.webp';

const imagesRule = () => {
  const config = read('../../vite.config.js');
  const start = config.indexOf('CDN Images & photos');
  expect(start).toBeGreaterThan(-1);
  return config.slice(start, start + 2000);
};

const imagesPattern = () => {
  const rule = imagesRule();
  const m = rule.match(/urlPattern:\s*\/((?:\\.|[^/])*)\/i/);
  expect(m).not.toBeNull();
  return new RegExp(m[1], 'i');
};

describe('H3: el patrón CacheFirst del SW casa con render/image', () => {
  it('casa con la URL render/image con query que usa la app', () => {
    expect(imagesPattern().test(renderUrl)).toBe(true);
  });

  it('sigue casando con object/public (URLs viejas) y con Cloudinary', () => {
    const pattern = imagesPattern();
    expect(pattern.test(objectUrl)).toBe(true);
    expect(pattern.test(cloudinaryUrl)).toBe(true);
  });

  it('NO casa con la API REST ni con otros hosts', () => {
    const pattern = imagesPattern();
    expect(pattern.test(restUrl)).toBe(false);
    expect(pattern.test(otherHostUrl)).toBe(false);
  });

  it('sigue siendo CacheFirst, 30 días, 400 entradas (no NetworkFirst por accidente)', () => {
    // 400 desde el 13 dic 2026 (opción A): con crossOrigin en los
    // <img> CDN las fotos por fin entran a la caché y 150 se llenaba
    // en una sesión.
    const rule = imagesRule();
    expect(rule).toContain("handler: 'CacheFirst'");
    expect(rule).toContain("cacheName: 'images-cdn-cache-v2'");
    expect(rule).toContain('maxEntries: 400');
    expect(rule).toContain('maxAgeSeconds: 60 * 60 * 24 * 30');
  });

  it('no guarda respuestas opacas: statuses [200] sin el 0 (bug hoja Compartir, 7 dic 2026)', () => {
    // El detalle del evento pide la foto en <img> plano y el SW la
    // guardaba como opaca (status 0); la hoja Compartir pide LA MISMA
    // URL con CORS y el navegador rechaza la copia opaca («La foto no
    // se pudo cargar»). Con [200] solo se guardan respuestas CORS
    // legibles, y el nombre v2 abandona lo ya envenenado.
    const rule = imagesRule();
    expect(rule).toContain('statuses: [200]');
    expect(rule).not.toContain('statuses: [0, 200]');
  });
});

describe('H1: una sola oleada ancha (fuente)', () => {
  const src = () => read('../../src/store/useDataStore.js');

  it('cities se resuelve ANTES del early fetch cuando la zona no se conoce', () => {
    const s = src();
    const prefetch = s.indexOf('if (earlyCity && !METRO_ZONES[earlyCity])');
    const earlyEvents = s.indexOf('const earlyEvents = earlyCity');
    expect(prefetch).toBeGreaterThan(-1);
    expect(earlyEvents).toBeGreaterThan(prefetch);
  });

  it('refreshCities se reutiliza: no hay segunda descarga de cities', () => {
    const s = src();
    expect(s).toContain('if (!currentCities) currentCities = await get().refreshCities();');
    expect(s.match(/await get\(\)\.refreshCities\(\)/g)).toHaveLength(2);
    expect(s).not.toContain('const currentCities = await get().refreshCities();');
  });

  it('el refetch de pines solo corre si los pines salieron estrechos', () => {
    const s = src();
    expect(s).toContain('if (earlyCity && !earlyZoneReady && METRO_ZONES[targetCity]');
    expect(s).not.toContain('if (METRO_ZONES[targetCity] && METRO_ZONES[targetCity].some((s) => s !== targetCity)) {');
  });

  it('la rama de refetch de eventos de fetchSecondary NO se toca (red de seguridad #166); el refetch de experiences se quitó en H2 porque la fase 2 ya pide ancho', () => {
    const s = src();
    expect(s).toContain('if (earlyEvents && !earlyZoneReady && METRO_ZONES[targetCity] && METRO_ZONES[targetCity].length > 1)');
    expect(s).toContain('e = mergeById(e, e2);');
    // H2 (10 dic 2026): experiences se pide una sola vez, en la fase 2,
    // con el filtro ya ancho (refreshCities resolvió antes): no hay
    // refetch de experiences ni earlySecondary.
    expect(s).not.toContain('ex = mergeById(ex, ex2);');
    expect(s).not.toContain('earlySecondary');
  });
});

describe('H1: una sola oleada ancha (comportamiento)', () => {
  it('en frío, cada consulta grande se pide una sola vez y con el filtro ancho (Zapopan incluido)', async () => {
    const map = new Map();
    const storage = {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: (k) => map.delete(k),
    };
    vi.stubGlobal('localStorage', storage);
    // Fecha de hoy, para que el filtro de eventos vigentes no los descarte
    // sea cual sea el día en que corra la suite.
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const cities = [
      { slug: 'guadalajara', name: 'Guadalajara', state: 'Jalisco;zapopan', lat: 20.65, lng: -103.34 },
      { slug: 'zapopan', name: 'Zapopan', state: 'Jalisco;guadalajara', lat: 20.7, lng: -103.4 },
      { slug: 'tlaquepaque', name: 'Tlaquepaque', state: 'Jalisco;guadalajara', lat: 20.64, lng: -103.31 },
    ];
    const yuridia = { id: 1, title: 'Yuridia', city_slug: 'zapopan', date: today, status: 'approved', img_url: null, website: null };
    const gdlEvent = { id: 2, title: 'FIL Guadalajara', city_slug: 'guadalajara', date: today, status: 'approved', img_url: null, website: null };
    const calls = [];
    const getSpy = vi.spyOn(sb, 'get').mockImplementation(async (table, query) => {
      calls.push([table, query || '']);
      if (table === 'cities') return cities;
      if (table === 'events') return [yuridia, gdlEvent];
      if (table === 'experiences') return [{ id: 10, title: 'Tour Centro', city_slug: 'guadalajara', status: 'approved' }];
      if (table === 'businesses') return [{ id: 100, name: 'Café Test', city_slug: 'guadalajara', lat: 20.65, lng: -103.34, schedule: null, social_links: null, photos: null }];
      return [];
    });
    const rpcSpy = vi.spyOn(sb, 'rpc').mockResolvedValue([]);
    try {
      await useDataStore.getState().loadData('guadalajara');
      await vi.waitFor(() => expect(useDataStore.getState().homeSecondaryCity).toBe('guadalajara'));
      const count = (t) => calls.filter(([table]) => table === t).length;
      // refreshCities se reutiliza abajo: cities se descarga una sola vez.
      expect(count('cities')).toBe(1);
      // Sin segunda oleada: eventos y experiencias, una sola vez cada una.
      expect(count('events')).toBe(1);
      expect(count('experiences')).toBe(1);
      // Pines: loadMapPins + loadCityPins, sin refetch de zona.
      expect(count('businesses')).toBe(2);
      // La consulta de eventos ya salió con el filtro ancho (zona).
      const eventsQuery = calls.find(([t]) => t === 'events')[1];
      expect(eventsQuery).toContain('city_slug.ilike.*zapopan*');
      expect(eventsQuery).toContain('city_slug.ilike.*tlaquepaque*');
      // Y los eventos de Zapopan están en el resultado (lo de la #166).
      const titles = useDataStore.getState().events.map((e) => e.title);
      expect(titles).toContain('Yuridia');
      expect(titles).toContain('FIL Guadalajara');
    } finally {
      getSpy.mockRestore();
      rpcSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
