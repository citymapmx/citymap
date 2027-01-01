import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import og from '../../api/og.js';
import sitemap from '../../api/sitemap.xml.js';
import { hreflangAlternates, hreflangLinksHtml } from '../lib/seoRoutes.js';

// Auditoría 12 dic 2026, opción B: hreflang entre dominios y canonical
// propio de la página de menú.
// - Las rutas compartidas (portada, mapa, eventos, revista, legales)
//   declaran el cluster recíproco es-MX (.mx) / es (.world) /
//   x-default (.world), idéntico se sirva desde el dominio que sea.
// - Las páginas de ciudad/negocio/menú tienen un solo hogar (la URL
//   cruzada redirige 308): declaran solo su región real (es-MX,
//   es-ES en /es/madrid, es-US en /us/new-york…) y x-default a sí
//   mismas. Nada de alternas que apunten a una redirección.
// - El /menu canonicaliza a sí mismo (SPA y og.js) y el sitemap lista
//   solo los /menu con menú real (plan de menú + store_categories).

const read = rel => readFileSync(new URL(rel, import.meta.url), 'utf8');
const json = data => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });

describe('hreflangAlternates: cluster entre dominios en rutas compartidas', () => {
  it('la portada declara es-MX, es y x-default, igual desde .mx que desde .world', () => {
    const expected = [
      { hreflang: 'es-MX', href: 'https://citymap.mx/' },
      { hreflang: 'es', href: 'https://www.citymap.world/' },
      { hreflang: 'x-default', href: 'https://www.citymap.world/' },
    ];
    expect(hreflangAlternates('https://citymap.mx/')).toEqual(expected);
    expect(hreflangAlternates('https://www.citymap.world/')).toEqual(expected);
    expect(hreflangAlternates('https://www.citymap.world')).toEqual(expected);
  });

  it.each(['/mapa', '/eventos', '/revista', '/about', '/privacy', '/terms'])(
    '%s tiene su alterna en el otro dominio', path => {
      expect(hreflangAlternates(`https://citymap.mx${path}`)).toEqual([
        { hreflang: 'es-MX', href: `https://citymap.mx${path}` },
        { hreflang: 'es', href: `https://www.citymap.world${path}` },
        { hreflang: 'x-default', href: `https://www.citymap.world${path}` },
      ]);
      expect(hreflangAlternates(`https://www.citymap.world${path}`))
        .toEqual(hreflangAlternates(`https://citymap.mx${path}`));
    });
});

describe('hreflangAlternates: páginas con un solo hogar', () => {
  it('ciudad mexicana sin prefijo: es-MX y x-default a sí misma, sin alterna .world', () => {
    expect(hreflangAlternates('https://citymap.mx/guadalajara')).toEqual([
      { hreflang: 'es-MX', href: 'https://citymap.mx/guadalajara' },
      { hreflang: 'x-default', href: 'https://citymap.mx/guadalajara' },
    ]);
  });

  it('ciudad internacional con prefijo de país: su región (es-ES en /es/madrid)', () => {
    expect(hreflangAlternates('https://www.citymap.world/es/madrid')).toEqual([
      { hreflang: 'es-ES', href: 'https://www.citymap.world/es/madrid' },
      { hreflang: 'x-default', href: 'https://www.citymap.world/es/madrid' },
    ]);
    expect(hreflangAlternates('https://www.citymap.world/fr/paris/restaurantes')[0].hreflang).toBe('es-FR');
    expect(hreflangAlternates('https://www.citymap.world/jp/tokio')[0].hreflang).toBe('es-JP');
  });

  it('menú internacional con prefijo: es-US y canonical de menú intacto', () => {
    expect(hreflangAlternates('https://www.citymap.world/us/new-york/katz-s-delicatessen/menu')).toEqual([
      { hreflang: 'es-US', href: 'https://www.citymap.world/us/new-york/katz-s-delicatessen/menu' },
      { hreflang: 'x-default', href: 'https://www.citymap.world/us/new-york/katz-s-delicatessen/menu' },
    ]);
  });

  it('rutas planas con ciudad: la región sale de la ciudad', () => {
    expect(hreflangAlternates('https://www.citymap.world/eventos/madrid')[0].hreflang).toBe('es-ES');
    expect(hreflangAlternates('https://www.citymap.world/revista/paris/un-tour')[0].hreflang).toBe('es-FR');
    expect(hreflangAlternates('https://citymap.mx/evento/tepic/un-concierto')[0].hreflang).toBe('es-MX');
    expect(hreflangAlternates('https://citymap.mx/revista/tepic/una-guia')[0].hreflang).toBe('es-MX');
  });

  it('/tours y /negocios son de México: alterna solo en .mx aunque llegue host .world', () => {
    expect(hreflangAlternates('https://www.citymap.world/tours')).toEqual([
      { hreflang: 'es-MX', href: 'https://citymap.mx/tours' },
      { hreflang: 'x-default', href: 'https://citymap.mx/tours' },
    ]);
    expect(hreflangAlternates('https://citymap.mx/negocios')[0])
      .toEqual({ hreflang: 'es-MX', href: 'https://citymap.mx/negocios' });
  });

  it('páginas privadas o de acceso: sin hreflang', () => {
    expect(hreflangAlternates('https://citymap.mx/login')).toEqual([]);
    expect(hreflangAlternates('https://citymap.mx/cuenta')).toEqual([]);
    expect(hreflangAlternates('https://www.citymap.world/favoritos')).toEqual([]);
    expect(hreflangAlternates('no-es-url')).toEqual([]);
  });

  it('hreflangLinksHtml emite las etiquetas listas para el head', () => {
    const html = hreflangLinksHtml('https://www.citymap.world/es/madrid');
    expect(html).toContain('<link rel="alternate" hreflang="es-ES" href="https://www.citymap.world/es/madrid"/>');
    expect(html).toContain('<link rel="alternate" hreflang="x-default" href="https://www.citymap.world/es/madrid"/>');
  });
});

// ── og.js (lo que ven los bots) ──
describe('og.js: hreflang y canonical de menú para bots', () => {
  let records;
  beforeEach(() => {
    records = { cities: [], businesses: [], events: [], experiences: [], reviews: [], google_ratings_cache: [] };
    vi.stubGlobal('fetch', vi.fn(async url => {
      const table = new URL(url).pathname.split('/').pop();
      return json(records[table] || []);
    }));
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  const ogHtml = async (path, host = 'citymap.mx') => {
    const res = await og(new Request(`https://${host}${path}`, { headers: { 'user-agent': 'Googlebot' } }));
    expect(res.status).toBe(200);
    return res.text();
  };

  it('la portada de .mx y la de .world declaran el mismo cluster recíproco', async () => {
    for (const host of ['citymap.mx', 'www.citymap.world']) {
      const html = await ogHtml('/api/og?_bot=1', host);
      expect(html).toContain('<link rel="alternate" hreflang="es-MX" href="https://citymap.mx/"/>');
      expect(html).toContain('<link rel="alternate" hreflang="es" href="https://www.citymap.world/"/>');
      expect(html).toContain('<link rel="alternate" hreflang="x-default" href="https://www.citymap.world/"/>');
    }
  });

  it('la página de ciudad internacional declara es-ES, sin alterna en .mx', async () => {
    records.cities = [{ slug: 'madrid', name: 'Madrid', country_code: 'es', bg_image: null }];
    const html = await ogHtml('/api/og?city=madrid&_bot=1', 'www.citymap.world');
    expect(html).toContain('<link rel="canonical" href="https://www.citymap.world/es/madrid"/>');
    expect(html).toContain('<link rel="alternate" hreflang="es-ES" href="https://www.citymap.world/es/madrid"/>');
    expect(html).not.toContain('hreflang="es-MX"');
  });

  it('el menú mexicano canonicaliza a sí mismo, con hasMenu y sin aggregateRating inventado', async () => {
    records.cities = [{ slug: 'tepic', name: 'Tepic', country_code: 'mx', bg_image: null }];
    records.businesses = [{
      id: 'b1', slug: 'tepic-pangea', name: 'Pangea', city_slug: 'tepic',
      status: 'approved', category: 'restaurantes', plan: 'elite', photos: [], rating: 5, review_count: 1,
    }];
    const html = await ogHtml('/api/og?b=pangea&city=tepic&menu=true&_bot=1');
    expect(html).toContain('<link rel="canonical" href="https://citymap.mx/tepic/pangea/menu"/>');
    expect(html).toContain('<meta property="og:url" content="https://citymap.mx/tepic/pangea/menu"/>');
    expect(html).toContain('<link rel="alternate" hreflang="es-MX" href="https://citymap.mx/tepic/pangea/menu"/>');
    // El LocalBusiness sigue apuntando a la ficha y enlaza su menú.
    expect(html).toContain('"url":"https://citymap.mx/tepic/pangea"');
    expect(html).toContain('"hasMenu":"https://citymap.mx/tepic/pangea/menu"');
    // Sin calificación real de Google vigente no hay aggregateRating.
    expect(html).not.toContain('aggregateRating');
  });

  it('la ficha (sin menu=true) sigue canonicalizando a la ficha', async () => {
    records.cities = [{ slug: 'tepic', name: 'Tepic', country_code: 'mx', bg_image: null }];
    records.businesses = [{
      id: 'b1', slug: 'tepic-pangea', name: 'Pangea', city_slug: 'tepic',
      status: 'approved', category: 'restaurantes', plan: 'elite', photos: [],
    }];
    const html = await ogHtml('/api/og?b=pangea&city=tepic&_bot=1');
    expect(html).toContain('<link rel="canonical" href="https://citymap.mx/tepic/pangea"/>');
    expect(html).not.toContain('hasMenu');
  });

  it('el menú internacional lleva prefijo de país en canonical y hreflang es-US', async () => {
    records.cities = [{ slug: 'new-york', name: 'Nueva York', country_code: 'us', bg_image: null }];
    records.businesses = [{
      id: 'b2', slug: 'katz-s-delicatessen', name: "Katz's Delicatessen", city_slug: 'new-york',
      status: 'approved', category: 'restaurantes', plan: 'fideliza', photos: [],
    }];
    const html = await ogHtml('/api/og?b=katz-s-delicatessen&city=new-york&menu=true&_bot=1', 'www.citymap.world');
    expect(html).toContain('<link rel="canonical" href="https://www.citymap.world/us/new-york/katz-s-delicatessen/menu"/>');
    expect(html).toContain('<link rel="alternate" hreflang="es-US" href="https://www.citymap.world/us/new-york/katz-s-delicatessen/menu"/>');
  });
});

// ── Sitemap: /menu solo con menú real ──
describe('sitemap: /menu solo con plan de menú y filas en store_categories', () => {
  const cities = [
    { id: 'c1', slug: 'tepic', name: 'Tepic', country_code: 'mx', created_at: '2026-06-03T05:13:19Z' },
    { id: 'c2', slug: 'madrid', name: 'Madrid', country_code: 'es', created_at: '2026-06-03T05:13:19Z' },
  ];
  const businesses = [
    { id: 'con-menu', slug: 'tepic-pangea', city_slug: 'tepic', status: 'approved', category: 'restaurantes', plan: 'elite', name: 'Pangea', photos: [], updated_at: '2026-12-01T08:00:00Z' },
    { id: 'free-con-filas', slug: 'tepic-gratis', city_slug: 'tepic', status: 'approved', category: 'restaurantes', plan: 'free', name: 'Gratis', photos: [], updated_at: '2026-12-01T08:00:00Z' },
    { id: 'elite-sin-filas', slug: 'tepic-sinmenu', city_slug: 'tepic', status: 'approved', category: 'restaurantes', plan: 'elite', name: 'Sin Menú', photos: [], updated_at: '2026-12-01T08:00:00Z' },
    { id: 'madrid-menu', slug: 'casa-madrid', city_slug: 'madrid', status: 'approved', category: 'restaurantes', plan: 'fideliza', name: 'Casa Madrid', photos: [], updated_at: '2026-12-01T08:00:00Z' },
  ];
  const store_categories = [
    { business_id: 'con-menu' }, { business_id: 'con-menu' },
    { business_id: 'free-con-filas' }, { business_id: 'madrid-menu' },
  ];
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async url => {
      const parsed = new URL(url);
      const table = parsed.pathname.split('/').pop();
      const all = { cities, businesses, events: [], experiences: [], store_categories }[table] || [];
      const offset = Number(parsed.searchParams.get('offset') || 0);
      const limit = Number(parsed.searchParams.get('limit') || 1000);
      return json(all.slice(offset, offset + limit));
    }));
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('en .mx lista el /menu con menú real y no los demás', async () => {
    const xml = await (await sitemap(new Request('https://citymap.mx/sitemap.xml?page=1'))).text();
    expect(xml).toContain('<loc>https://citymap.mx/tepic/pangea/menu</loc>');
    expect(xml).toContain('<loc>https://citymap.mx/tepic/pangea</loc>');
    expect(xml).not.toContain('https://citymap.mx/tepic/gratis/menu');
    expect(xml).not.toContain('https://citymap.mx/tepic/sinmenu/menu');
    expect(xml).not.toContain('madrid');
  });

  it('en .world el /menu lleva prefijo de país y no salen URLs de .mx', async () => {
    const xml = await (await sitemap(new Request('https://www.citymap.world/sitemap.xml?page=1'))).text();
    expect(xml).toContain('<loc>https://www.citymap.world/es/madrid/casa-madrid/menu</loc>');
    expect(xml).not.toContain('https://citymap.mx/');
    expect(xml).not.toContain('/tepic/');
  });
});

// ── SPA e index.html: misma fuente que og.js ──
describe('SPA: canonical de menú y hreflang sincronizados', () => {
  it('useAppSEO usa isMenuPath y canonicaliza el menú a sí mismo', () => {
    const src = read('../hooks/useAppSEO.js');
    expect(src).toContain("import { isMenuPath } from '../lib/menuRoute.js';");
    expect(src).toContain('const isMenuPage = isMenuPath(location.pathname);');
    expect(src).toContain('canonical = isMenuPage ? bizCanonical + "/menu" : bizCanonical;');
    expect(src).toContain('"hasMenu": canonical');
  });

  it('useAppSEO reemplaza el conjunto hreflang entero en cada ruta', () => {
    const src = read('../hooks/useAppSEO.js');
    expect(src).toContain('hreflangAlternates(canonical)');
    expect(src).toContain(`document.querySelectorAll('link[rel="alternate"][hreflang]')`);
  });

  it('index.html trae el cluster de portada estático para la primera pintura', () => {
    const html = read('../../index.html');
    expect(html).toContain('<link rel="alternate" hreflang="es-MX" href="https://citymap.mx/" />');
    expect(html).toContain('<link rel="alternate" hreflang="es" href="https://www.citymap.world/" />');
    expect(html).toContain('<link rel="alternate" hreflang="x-default" href="https://www.citymap.world/" />');
  });
});
