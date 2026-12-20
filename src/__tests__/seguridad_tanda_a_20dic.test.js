import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import sitemap from '../../api/sitemap.xml.js';
import og from '../../api/og.js';

// Tanda A seguridad 20 dic 2026: un evento privado (approved+active,
// enlace secreto) no debe entrar al sitemap ni servirse a bots en el
// prerender; tampoco eventos/negocios/experiencias inactivos o no
// aprobados. El mock respeta la proyección `select` y los filtros
// eq/neq/in/ilike de PostgREST: si el código deja de seleccionar
// visibility/active/status, estos tests fallan (no dan falsa confianza
// como los mocks que devuelven la fila completa).
const request = path => new Request(`https://citymap.mx${path}`, { headers: { 'user-agent': 'Googlebot' } });
const json = data => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });

const utcDay = offset => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

function applyQuery(rows, params) {
  let out = rows;
  for (const [key, value] of params.entries()) {
    if (['select', 'order', 'limit', 'offset'].includes(key)) continue;
    if (value.startsWith('eq.')) {
      const wanted = value.slice(3);
      out = out.filter(r => String(r[key]) === wanted);
    } else if (value.startsWith('neq.')) {
      const wanted = value.slice(4);
      out = out.filter(r => String(r[key]) !== wanted);
    } else if (value.startsWith('in.(') && value.endsWith(')')) {
      const wanted = value.slice(4, -1).split(',');
      out = out.filter(r => wanted.includes(String(r[key])));
    } else if (value.startsWith('ilike.')) {
      const pattern = value.slice(6).replaceAll('*', '%');
      const regex = new RegExp('^' + pattern.split('%').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i');
      out = out.filter(r => regex.test(String(r[key] || '')));
    }
  }
  const select = params.get('select');
  if (select) {
    const fields = select.split(',').map(f => f.trim());
    out = out.map(r => Object.fromEntries(fields.filter(f => f in r).map(f => [f, r[f]])));
  }
  const offset = Number(params.get('offset') || 0);
  const limit = Number(params.get('limit') || 1000);
  return out.slice(offset, offset + limit);
}

const cities = [
  { id: 'c1', slug: 'guadalajara', name: 'Guadalajara', country_code: 'mx', created_at: '2026-06-03T05:13:19Z' },
];
const baseEvent = {
  city_slug: 'guadalajara', updated_at: '2026-12-01T08:00:00Z', date: utcDay(30),
  status: 'approved', active: true, visibility: 'public',
  description: 'Descripción', venue_name: 'Recinto', event_category: 'Concierto',
};
const events = [
  { ...baseEvent, id: 'e-publico', slug: 'guadalajara-publico', title: 'Evento Público' },
  { ...baseEvent, id: 'e-privado', slug: 'guadalajara-privado-secreto', title: 'Evento Privado Secreto', visibility: 'private', venue_name: 'Casa Privada' },
  { ...baseEvent, id: 'e-inactivo', slug: 'guadalajara-inactivo', title: 'Evento Inactivo', active: false },
  { ...baseEvent, id: 'e-pending', slug: 'guadalajara-pending', title: 'Evento Pending', status: 'pending' },
];
const businesses = [
  { id: 'b-ok', slug: 'guadalajara-ok', city_slug: 'guadalajara', category: 'restaurantes', name: 'Negocio OK', status: 'approved', photos: [], updated_at: '2026-12-01T08:00:00Z' },
  { id: 'b-pending', slug: 'guadalajara-pending-biz', city_slug: 'guadalajara', category: 'restaurantes', name: 'Negocio Pending', status: 'pending', photos: [], updated_at: '2026-12-01T08:00:00Z' },
];
const experiences = [
  { id: 'x-ok', slug: 'tour-ok', city_slug: 'guadalajara', title: 'Tour OK', status: 'approved', active: true, gallery: [], updated_at: '2026-12-01T08:00:00Z' },
  { id: 'x-inactiva', slug: 'tour-inactivo', city_slug: 'guadalajara', title: 'Tour Inactivo', status: 'approved', active: false, gallery: [], updated_at: '2026-12-01T08:00:00Z' },
];

beforeEach(() => {
  const records = { cities, events, businesses, experiences, store_categories: [], reviews: [] };
  vi.stubGlobal('fetch', vi.fn(async url => {
    const parsed = new URL(url);
    const table = parsed.pathname.split('/').pop();
    return json(applyQuery(records[table] || [], parsed.searchParams));
  }));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('tanda A: sitemap sin privados ni inactivos', () => {
  it('privado e inactivo fuera, público dentro', async () => {
    const xml = await (await sitemap(request('/sitemap.xml?page=1'))).text();
    expect(xml).toContain('/evento/guadalajara/publico');
    expect(xml).not.toContain('privado-secreto');
    expect(xml).not.toContain('Evento Privado Secreto');
    expect(xml).not.toContain('/evento/guadalajara/inactivo');
    expect(xml).not.toContain('/evento/guadalajara/pending');
  });
  it('experiencia inactiva fuera del sitemap', async () => {
    const xml = await (await sitemap(request('/sitemap.xml?page=1'))).text();
    expect(xml).toContain('/revista/guadalajara/tour-ok');
    expect(xml).not.toContain('tour-inactivo');
  });
});

describe('tanda A: prerender og no sirve privados a bots', () => {
  it('evento privado → 404 noindex sin título ni recinto', async () => {
    const res = await og(request('/api/og?ev=privado-secreto&city=guadalajara'));
    expect(res.status).toBe(404);
    expect(res.headers.get('x-robots-tag')).toContain('noindex');
    const html = await res.text();
    expect(html).not.toContain('Evento Privado Secreto');
    expect(html).not.toContain('Casa Privada');
  });
  it('evento público → 200 indexable', async () => {
    const res = await og(request('/api/og?ev=publico&city=guadalajara'));
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('Evento Público');
  });
  it('evento inactivo y pending → 404', async () => {
    expect((await og(request('/api/og?ev=inactivo&city=guadalajara'))).status).toBe(404);
    expect((await og(request('/api/og?ev=pending&city=guadalajara'))).status).toBe(404);
  });
  it('negocio pending → 404; aprobado → 200', async () => {
    expect((await og(request('/api/og?b=pending-biz&city=guadalajara'))).status).toBe(404);
    expect((await og(request('/api/og?b=ok&city=guadalajara'))).status).toBe(200);
  });
  it('experiencia inactiva → 404; activa → 200', async () => {
    expect((await og(request('/api/og?exp=tour-inactivo&city=guadalajara'))).status).toBe(404);
    expect((await og(request('/api/og?exp=tour-ok&city=guadalajara'))).status).toBe(200);
  });
});
