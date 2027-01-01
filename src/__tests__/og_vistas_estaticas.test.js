import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import og from '../../api/og.js';

// Soft 404 (nov 2026): Googlebot pedía /about y el middleware lo desviaba
// a /api/og?vista=about, pero og.js no tenía caso para "about" (ni
// "privacy" ni "terms"): caía en los valores por defecto — título genérico
// "CityMap México", descripción "Descubre tu ciudad." y canónica
// https://citymap.mx/?vista=about — un 200 casi vacío que Google marcó
// como Soft 404 (1 página afectada, rastreada el 12 nov 2026).

const request = (path, host = 'citymap.mx', agent = 'Googlebot') => new Request(`https://${host}${path}`, { headers: { 'user-agent': agent } });
const json = data => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => json([])));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('og vista=about: contenido real, no HTML genérico vacío', () => {
  it('devuelve 200 con el título y la canónica de /about', async () => {
    const response = await og(request('/api/og?vista=about'));
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('<title>Acerca de Nosotros — CityMap</title>');
    expect(html).toContain('<link rel="canonical" href="https://citymap.mx/about"/>');
    expect(html).not.toContain('?vista=');
  });

  it('el cuerpo trae el contenido real de Acerca de (Misión, Visión, valores)', async () => {
    const html = await (await og(request('/api/og?vista=about'))).text();
    expect(html).toContain('Tu guía local inteligente para descubrir lo mejor de la ciudad, en un solo lugar.');
    expect(html).toContain('<h2>Misión</h2>');
    expect(html).toContain('<h2>Visión</h2>');
    expect(html).toContain('Comunidad Primero');
    expect(html).toContain('Innovación Continua');
    expect(html).toContain('Transparencia');
    expect(html).toContain('Calidad');
  });
});

describe('og vista=privacy y vista=terms: mismo arreglo', () => {
  it('privacy: título, canónica /privacy y secciones del Aviso', async () => {
    const response = await og(request('/api/og?vista=privacy'));
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('<title>Política de Privacidad — CityMap</title>');
    expect(html).toContain('<link rel="canonical" href="https://citymap.mx/privacy"/>');
    expect(html).not.toContain('?vista=');
    expect(html).toContain('Aviso de Privacidad');
    expect(html).toContain('Información que recopilamos');
    expect(html).toContain('Derechos del usuario');
    expect(html).toContain('Menores de edad');
  });

  it('terms: título, canónica /terms y secciones de los Términos', async () => {
    const response = await og(request('/api/og?vista=terms'));
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('<title>Términos y Condiciones — CityMap</title>');
    expect(html).toContain('<link rel="canonical" href="https://citymap.mx/terms"/>');
    expect(html).not.toContain('?vista=');
    expect(html).toContain('Términos de Uso');
    expect(html).toContain('Aceptación de los Términos');
    expect(html).toContain('Limitación de Responsabilidad');
    expect(html).toContain('soporte@citymap.mx');
  });
});

describe('og vista sin caso: la canónica nunca es una URL con ?vista=', () => {
  it('vista=lealtad (sin caso propio) canoniza a /lealtad, no a /?vista=lealtad', async () => {
    const response = await og(request('/api/og?vista=lealtad'));
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('<link rel="canonical" href="https://citymap.mx/lealtad"/>');
    expect(html).not.toContain('?vista=');
  });
});

describe('puerta de ciudad: las páginas estáticas no piden elegir ciudad', () => {
  const app = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');

  it('el estado inicial excluye about, privacy y terms (junto a lealtad, wallet, scan)', () => {
    // /mipanel y /herramientas (15 dic 2026) tampoco piden ciudad:
    // son enlaces directos que deben abrir su pantalla en frío.
    expect(app).toContain('["lealtad", "wallet", "scan", "about", "privacy", "terms", "mipanel", "herramientas"].includes(initialView)');
  });

  it('el efecto que reactiva la puerta al cargar las ciudades también las excluye', () => {
    expect(app).toContain('!["about", "privacy", "terms", "mipanel", "herramientas"].includes(initialView)');
  });
});

// Descripción OG de la ficha de negocio (10 dic 2026): al compartir un
// negocio por WhatsApp la vista previa decía «⭐ 5 · 1 reseñas» (conteo
// interno de CityMap) mientras la ficha muestra 4.8 (6) de Google. La
// descripción debe mostrar la calificación real de Google cuando hay
// una fila vigente en caché y el negocio es de pago (misma regla que la
// ficha); si no, el conteo propio. Las reseñas guardadas no se tocan.
describe('og ficha de negocio: la descripción compartida muestra la calificación real de Google', () => {
  const bizRow = (over = {}) => ({
    id: '8f07056c-19d1-480f-9fa7-1a22f060be03',
    slug: 'tepic-puerta-negra-cantina',
    name: 'Puerta Negra Cantina',
    tagline: null,
    description: 'Cantina mexicana en Tepic.',
    address: 'Av. Insurgentes 542, Cd del Valle, 63150 Tepic, Nayarit',
    rating: 5.0,
    review_count: 1,
    category: 'antros-y-bares',
    photos: [],
    city_slug: 'tepic',
    schedule: null,
    lat: null,
    lng: null,
    plan: 'fideliza', status: 'approved',
    ...over,
  });
  const cacheRow = { rating: 4.8, review_count: 6 };

  const stubFetch = (biz, cache) => vi.fn(async (url) => {
    const u = String(url);
    if (u.includes('google_ratings_cache')) return json(cache ? [cache] : []);
    if (u.includes('/rest/v1/businesses?')) return json([biz]);
    if (u.includes('/rest/v1/reviews?')) return json([]);
    return json([]);
  });

  const getOgDescription = async () => {
    const html = await (await og(request('/api/og?b=puerta-negra-cantina&city=tepic'))).text();
    const m = html.match(/<meta property="og:description" content="([^"]*)"/);
    return m ? m[1] : '';
  };

  const getBizSchema = async () => {
    const html = await (await og(request('/api/og?b=puerta-negra-cantina&city=tepic&_bot=1'))).text();
    const scripts = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .map((m) => JSON.parse(m[1]));
    const nodes = scripts.flatMap((s) => (Array.isArray(s) ? s : [s]));
    return nodes.find((n) => n['@type'] === 'LocalBusiness');
  };

  it('con caché vigente de Google muestra 4.8 · 6 reseñas en Google, no el 5 · 1 interno', async () => {
    vi.stubGlobal('fetch', stubFetch(bizRow(), cacheRow));
    const desc = await getOgDescription();
    expect(desc).toContain('⭐ 4.8 · 6 reseñas en Google');
    expect(desc).not.toContain('⭐ 5 · 1 reseñas');
  });

  it('sin caché vigente omite el rating interno 5 · 1 (SEO-02)', async () => {
    vi.stubGlobal('fetch', stubFetch(bizRow(), null));
    const desc = await getOgDescription();
    expect(desc).not.toContain('⭐');
    expect(desc).not.toContain('1 reseña');
  });

  it('en plan gratuito no usa el caché ni promete el rating interno', async () => {
    vi.stubGlobal('fetch', stubFetch(bizRow({ plan: 'free' }), cacheRow));
    const desc = await getOgDescription();
    expect(desc).not.toContain('⭐');
    expect(desc).not.toContain('en Google');
  });

  it('la consulta del caché pide solo filas vigentes (expires_at mayor que ahora)', async () => {
    const f = stubFetch(bizRow(), cacheRow);
    vi.stubGlobal('fetch', f);
    await getOgDescription();
    const cacheCall = f.mock.calls.map((c) => String(c[0])).find((u) => u.includes('google_ratings_cache'));
    expect(cacheCall).toContain('expires_at=gt.');
  });

  // JSON-LD (11 dic 2026): aggregateRating declara la calificación real
  // de Google; sin caché vigente o en plan gratuito se omite, nunca el
  // 5.0 · 1 interno.
  it('JSON-LD con caché vigente y plan de pago declara 4.8 · 6 de Google', async () => {
    vi.stubGlobal('fetch', stubFetch(bizRow(), cacheRow));
    const schema = await getBizSchema();
    expect(schema.aggregateRating).toEqual({
      '@type': 'AggregateRating',
      ratingValue: 4.8,
      reviewCount: 6,
      bestRating: 5,
      worstRating: 1,
    });
  });

  it('JSON-LD sin caché vigente omite aggregateRating (no declara el 5.0 interno)', async () => {
    vi.stubGlobal('fetch', stubFetch(bizRow(), null));
    const schema = await getBizSchema();
    expect(schema.aggregateRating).toBeUndefined();
  });

  it('JSON-LD en plan gratuito omite aggregateRating aunque haya caché vigente', async () => {
    vi.stubGlobal('fetch', stubFetch(bizRow({ plan: 'free' }), cacheRow));
    const schema = await getBizSchema();
    expect(schema.aggregateRating).toBeUndefined();
  });
});
