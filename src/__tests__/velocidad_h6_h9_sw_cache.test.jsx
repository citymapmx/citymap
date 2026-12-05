// Velocidad H6 + H9 (5 dic 2026, PR velocidad-h6-h7-h9-h10):
// H6 — el JS de Google Maps (431 KB) se re-descargaba en CADA visita
//   caliente: el 87 % de todo el tráfico de una segunda visita (494 KB
//   totales, 432 KB Maps). Google lo sirve con max-age=1800, así que
//   cualquier visita con más de 30 min desde la anterior lo paga entero.
//   CacheFirst 24 h en el SW (el canal weekly cambia como mucho una vez
//   por semana).
// H9 — la regla de fuentes solo cacheaba el CSS (googleapis.com); los
//   woff2 viven en fonts.gstatic.com y se re-descargaban en cada visita
//   caliente (56 KB). CacheFirst 1 año, igual que el max-age de Google.
// H7 (preflights) y H10 (TTFB) no tienen arreglo de código: H7 quedó en
//   16 OPTIONS (uno por consulta distinta, inherente a CORS + Authorization;
//   H1 ya lo bajó de 17) y H10 es Vercel edge + proxy (TTFB 1,2 s en frío,
//   0,04–0,09 s en caliente). Tampoco se retrasa GTM ni se mueve la
//   precarga de Maps a network-idle: el efecto medido en la cola de
//   imágenes (~1 s en frío) queda dentro del ruido y empeoraría la
//   apertura del mapa.
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

const mapsUrl = 'https://maps.googleapis.com/maps/api/js?key=CLAVE&libraries=places,marker&v=weekly';
const mapsPing = 'https://maps.googleapis.com/maps/api/mapsjs/gen_204?csp_test=true';
const woff2Url = 'https://fonts.gstatic.com/s/dmsans/v17/rP2Yp2ywxg089UriI5-g4vlH9VoD8Cmcqbu0-K4.woff2';
const fontsCssUrl = 'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&display=swap';
const restUrl = 'https://dpkjxhjkzdlkvyotoeai.supabase.co/rest/v1/events?select=*';

const ruleText = (marker, len = 1600) => {
  const config = read('../../vite.config.js');
  const start = config.indexOf(marker);
  expect(start).toBeGreaterThan(-1);
  return config.slice(start, start + len);
};

const patternOf = (rule) => {
  const m = rule.match(/urlPattern:\s*\/((?:\\.|[^/])*)\/i/);
  expect(m).not.toBeNull();
  return new RegExp(m[1], 'i');
};

describe('H6: el SW cachea el JS de Google Maps', () => {
  it('casa con el endpoint /maps/api/js con query', () => {
    expect(patternOf(ruleText('H6 (velocidad, 5 dic 2026)')).test(mapsUrl)).toBe(true);
  });

  it('NO casa con el ping gen_204 ni con la API REST', () => {
    const pattern = patternOf(ruleText('H6 (velocidad, 5 dic 2026)'));
    expect(pattern.test(mapsPing)).toBe(false);
    expect(pattern.test(restUrl)).toBe(false);
  });

  it('es CacheFirst, 24 h, 5 entradas, con statuses [0, 200] (respuesta opaca)', () => {
    const rule = ruleText('H6 (velocidad, 5 dic 2026)');
    expect(rule).toContain("handler: 'CacheFirst'");
    expect(rule).toContain("cacheName: 'google-maps-js-cache'");
    expect(rule).toContain('maxEntries: 5');
    expect(rule).toContain('maxAgeSeconds: 60 * 60 * 24');
    expect(rule).toContain('statuses: [0, 200]');
  });
});

describe('H9: el SW cachea los woff2 de fonts.gstatic.com', () => {
  it('casa con los woff2 de gstatic', () => {
    expect(patternOf(ruleText('H9 (velocidad, 5 dic 2026)')).test(woff2Url)).toBe(true);
  });

  it('NO casa con el CSS de googleapis.com (esa regla ya existe aparte) ni con la API REST', () => {
    const pattern = patternOf(ruleText('H9 (velocidad, 5 dic 2026)'));
    expect(pattern.test(fontsCssUrl)).toBe(false);
    expect(pattern.test(restUrl)).toBe(false);
  });

  it('es CacheFirst, 1 año, 30 entradas, con statuses [0, 200]', () => {
    const rule = ruleText('H9 (velocidad, 5 dic 2026)');
    expect(rule).toContain("handler: 'CacheFirst'");
    expect(rule).toContain("cacheName: 'google-fonts-woff2-cache'");
    expect(rule).toContain('maxEntries: 30');
    expect(rule).toContain('maxAgeSeconds: 60 * 60 * 24 * 365');
    expect(rule).toContain('statuses: [0, 200]');
  });
});

describe('H6/H9: las reglas nuevas van antes que la NetworkFirst genérica de JS/CSS', () => {
  it('el orden en runtimeCaching pone primero las CacheFirst de terceros', () => {
    const config = read('../../vite.config.js');
    const maps = config.indexOf('google-maps-js-cache');
    const woff2 = config.indexOf('google-fonts-woff2-cache');
    const generic = config.indexOf('JS/CSS assets: NetworkFirst');
    expect(maps).toBeGreaterThan(-1);
    expect(woff2).toBeGreaterThan(-1);
    expect(generic).toBeGreaterThan(-1);
    expect(maps).toBeLessThan(generic);
    expect(woff2).toBeLessThan(generic);
  });
});
