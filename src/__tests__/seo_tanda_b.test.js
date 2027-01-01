import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import og from '../../api/og.js';
import robots from '../../api/robots.txt.js';

const request = (path, host = 'citymap.mx') => new Request(`https://${host}${path}`, { headers: { 'user-agent': 'Googlebot' } });
const json = data => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });
const ld = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  .flatMap(m => { const v = JSON.parse(m[1]); return Array.isArray(v) ? v : [v]; });

const cityRow = { slug: 'cancun', name: 'Cancún', country_code: 'mx', state: 'Quintana Roo', bg_image: null };
const bizRow = {
  id: 'biz-1', slug: 'cancun-cafe-prueba', name: 'Café Prueba', tagline: null,
  description: '## El corazón <h2><span>de Cancún</span></h2> para desayunar con calma, café de especialidad, pan dulce recién horneado y terraza tranquila para trabajar o platicar sin prisa todos los días.',
  address: 'Av. Tulum 1', rating: 5, review_count: 1, category: 'cafe', photos: [],
  city_slug: 'cancun', schedule: null, lat: 21.16, lng: -86.85, plan: 'free', status: 'approved',
};
const evRow = {
  id: 'ev-1', slug: 'cancun-concierto-prueba', title: 'Concierto Prueba',
  description: '## Una noche <strong>inolvidable</strong> en Cancún.',
  date: '2027-05-14', time: '21:00', end_date: null, end_time: null, price: '500', price_type: 'paid',
  website: 'https://boletos.test/x', status: 'approved', venue_name: null,
  venue_address: 'Blvd. Kukulcán km 9', lat: 21.13, lng: -86.75,
  img_url: null, img: null, event_category: 'Concierto', city_slug: 'cancun', visibility: 'public', active: true,
};

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async url => {
    const u = String(url);
    if (u.includes('/rest/v1/cities?')) return json([cityRow]);
    if (u.includes('/rest/v1/businesses?')) return json(u.includes('slug=in.') ? [bizRow] : []);
    if (u.includes('/rest/v1/events?')) return json(u.includes('slug=in.') ? [evRow] : []);
    return json([]);
  }));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('SEO tanda B', () => {
  it('negocio: ciudad real con acento, descripción limpia y sin rating interno', async () => {
    const res = await og(request('/api/og?b=cafe-prueba&city=cancun&_bot=1'));
    const html = await res.text();
    expect(html).toContain('Café Prueba en Cancún');
    expect(html).not.toContain('##');
    expect(html).not.toContain('<h2><span>');
    expect(html).not.toContain('⭐ 5');
    expect(html).not.toContain('Calificación:</strong> 5/5');
    expect(res.headers.get('cache-control')).toContain('s-maxage=3600');
    const schema = ld(html).find(n => n['@type'] === 'LocalBusiness');
    expect(schema.aggregateRating).toBeUndefined();
    expect(schema.address).toMatchObject({ addressLocality: 'Cancún', addressRegion: 'Quintana Roo', addressCountry: 'MX' });
    expect(schema.description).not.toContain('##');
  });

  it('evento: location completo aunque falte venue_name', async () => {
    const html = await (await og(request('/api/og?ev=concierto-prueba&city=cancun&_bot=1'))).text();
    const schema = ld(html).find(n => n['@type'] === 'Event');
    expect(schema.location).toMatchObject({
      '@type': 'Place',
      name: 'Blvd. Kukulcán km 9',
      address: { '@type': 'PostalAddress', streetAddress: 'Blvd. Kukulcán km 9', addressLocality: 'Cancún', addressRegion: 'Quintana Roo', addressCountry: 'MX' },
      geo: { '@type': 'GeoCoordinates', latitude: 21.13, longitude: -86.75 },
    });
    expect(schema.description).toBe('Una noche inolvidable en Cancún.');
    const crumbs = ld(html).find(n => n['@type'] === 'BreadcrumbList');
    expect(crumbs.itemListElement[1].name).toBe('Cancún');
  });

  it('categoría y eventos usan el nombre real de la ciudad', async () => {
    const cat = await (await og(request('/api/og?b=restaurantes&city=cancun&_bot=1'))).text();
    expect(cat).toContain('Restaurantes en Cancún');
    expect(cat).not.toContain('en Cancun');
    const evs = await (await og(request('/api/og?vista=eventos&city=cancun&_bot=1'))).text();
    expect(evs).toContain('Eventos en Cancún');
  });

  it.each(['cuenta', 'favoritos', 'admin', 'lealtad', 'wallet', 'precios'])('vista %s: noindex privado o precios con título propio', async vista => {
    const res = await og(request(`/api/og?vista=${vista}&_bot=1`));
    const html = await res.text();
    if (vista === 'precios') {
      expect(html).toContain('Planes y precios para negocios');
      expect(res.headers.get('x-robots-tag')).toBeNull();
    } else {
      expect(html).toContain('<meta name="robots" content="noindex"/>');
      expect(res.headers.get('x-robots-tag')).toBe('noindex');
      expect(html).not.toContain('<title>CityMap México</title>');
    }
  });

  it('slug difuso no devuelve otra ficha: 404 noindex', async () => {
    vi.stubGlobal('fetch', vi.fn(async url => String(url).includes('/rest/v1/cities?') ? json([cityRow]) : json([])));
    const res = await og(request('/api/og?ev=guadalajara&city=guadalajara&_bot=1'));
    expect(res.status).toBe(404);
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
  });

  it('robots bloquea pantallas privadas y declara sitemap', async () => {
    const text = await (await robots(request('/robots.txt'))).text();
    for (const path of ['/admin', '/cuenta', '/favoritos', '/wallet', '/lealtad', '/mipanel']) {
      expect(text).toContain(`Disallow: ${path}`);
    }
    expect(text).toContain('Sitemap: https://citymap.mx/sitemap.xml');
  });
});
