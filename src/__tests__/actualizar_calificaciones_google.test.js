import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const makeRes = () => {
  const res = {
    statusCode: null,
    body: null,
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(o) { this.body = o; return this; },
    end() { return this; },
  };
  return res;
};
const ADMIN_USER = { id: 'admin-id', email: 'admin@cityguide.com', email_confirmed_at: '2025-01-01T00:00:00Z', app_metadata: { isAdmin: true } };
const PLAIN_USER = { id: 'user-id', email: 'alguien@example.com', email_confirmed_at: '2025-01-01T00:00:00Z', app_metadata: {} };
const DEFAULT_BIZ = [
  { id: 'b1', name: 'Taco Fish', plan: 'premium', social_links: { google_place_id: 'ChIJ111' } },
  { id: 'b2', name: 'Sin Place ID', plan: 'free', social_links: {} },
  { id: 'b3', name: 'Café San Pedro', plan: 'destacado', social_links: { google_place_id: 'ChIJ222' } },
];
let mockBiz = DEFAULT_BIZ;
let authUser = ADMIN_USER;

const req = ({ auth = false, jwt = false, dry = false, query = {}, body = {} } = {}) => ({
  method: Object.keys(body).length ? 'POST' : 'GET',
  query: { ...(dry ? { dry: '1' } : {}), ...query },
  headers: auth ? { authorization: 'Bearer test-cron-secret' } : jwt ? { authorization: 'Bearer test-jwt' } : {},
  body,
});

let handler;
beforeEach(async () => {
  vi.resetModules();
  vi.stubEnv('CRON_SECRET', 'test-cron-secret');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-service-key');
  vi.stubEnv('VITE_SUPABASE_URL', 'https://dpkjxhjkzdlkvyotoeai.supabase.co');
  vi.stubEnv('GOOGLE_PLACES_API_KEY', 'test-google-key');
  mockBiz = DEFAULT_BIZ;
  authUser = ADMIN_USER;
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    if (String(url).includes('/auth/v1/user')) {
      return authUser ? { ok: true, json: async () => authUser } : { ok: false, json: async () => ({}) };
    }
    if (String(url).includes('/rest/v1/businesses')) {
      return {
        ok: true,
        json: async () => mockBiz,
      };
    }
    if (String(url).includes('places.googleapis.com')) {
      return { ok: true, json: async () => ({ rating: 4.8, userRatingCount: 8824 }) };
    }
    if (String(url).includes('/rest/v1/google_ratings_cache')) {
      return { ok: true, json: async () => ([]) };
    }
    throw new Error(`unexpected fetch ${url}`);
  }));
  handler = (await import('../../api/actualizar-calificaciones-google.js')).default;
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('actualizar-calificaciones-google', () => {
  it('devuelve 401 sin el secreto del cron y no llama a nada', async () => {
    const res = makeRes();
    await handler(req(), res);
    expect(res.statusCode).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('dry=1 lista lo que refrescaría sin llamar a Google ni escribir', async () => {
    const res = makeRes();
    await handler(req({ auth: true, dry: true }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.dry).toBe(true);
    expect(res.body.checked).toBe(3);
    expect(res.body.withPlaceId).toBe(2);
    expect(fetch.mock.calls.some(([u]) => String(u).includes('places.googleapis.com'))).toBe(false);
  });

  it('refresca y guarda solo rating + conteo, con vencimiento a 30 días', async () => {
    const res = makeRes();
    await handler(req({ auth: true }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.updated).toBe(2);
    const upsert = fetch.mock.calls.find(([u, o]) => String(u).includes('/rest/v1/google_ratings_cache') && o?.method === 'POST');
    expect(upsert).toBeTruthy();
    const rows = JSON.parse(upsert[1].body);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ business_id: 'b1', place_id: 'ChIJ111', rating: 4.8, review_count: 8824 });
    expect(new Date(rows[0].expires_at) - new Date(rows[0].fetched_at)).toBe(30 * 24 * 60 * 60 * 1000);
    // La llamada a Google pide solo los dos campos (nada de textos de reseñas).
    const placesCall = fetch.mock.calls.find(([u]) => String(u).includes('places.googleapis.com'));
    expect(placesCall[1].headers['X-Goog-FieldMask']).toBe('rating,userRatingCount');
  });

  it('sin llave de Google devuelve 500 sin llamar a Places', async () => {
    vi.stubEnv('GOOGLE_PLACES_API_KEY', '');
    const res = makeRes();
    await handler(req({ auth: true }), res);
    expect(res.statusCode).toBe(500);
    expect(fetch.mock.calls.some(([u]) => String(u).includes('places.googleapis.com'))).toBe(false);
  });
});

describe('refresco con JWT de admin', () => {
  it('un admin refresca sin el secreto del cron', async () => {
    const res = makeRes();
    await handler(req({ jwt: true }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.updated).toBe(2);
  });

  it('403 con JWT de usuario no admin', async () => {
    authUser = PLAIN_USER;
    const res = makeRes();
    await handler(req({ jwt: true }), res);
    expect(res.statusCode).toBe(403);
  });

  it('401 si Supabase no reconoce el JWT', async () => {
    authUser = null;
    const res = makeRes();
    await handler(req({ jwt: true }), res);
    expect(res.statusCode).toBe(401);
  });

  it('salta los place_id basura sin llamar a Google y recorta los espacios', async () => {
    mockBiz = [
      { id: 'g1', name: 'Cerro Falso', plan: 'premium', social_links: { google_place_id: 'Ei5DZXJybyBkZSBTYW4gSnVhbiwgNjM3ODI=' } },
      { id: 'g2', name: 'En Blanco', plan: 'premium', social_links: { google_place_id: '   ' } },
      { id: 'g3', name: 'Plaza Con Espacio', plan: 'premium', social_links: { google_place_id: ' ChIJ333 ' } },
      { id: 'g4', name: 'Válido', plan: 'destacado', social_links: { google_place_id: 'ChIJ444' } },
    ];
    const res = makeRes();
    await handler(req({ auth: true }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.withPlaceId).toBe(3); // el blanco no cuenta
    expect(res.body.updated).toBe(2);
    expect(res.body.failed).toHaveLength(1);
    expect(res.body.failed[0]).toMatchObject({ business_id: 'g1', name: 'Cerro Falso' });
    expect(res.body.failed[0].error).toMatch(/inválido/);
    const placesCalls = fetch.mock.calls.filter(([u]) => String(u).includes('places.googleapis.com'));
    expect(placesCalls).toHaveLength(2);
    expect(placesCalls.some(([u]) => String(u).includes('ChIJ333'))).toBe(true);
    expect(placesCalls.some(([u]) => String(u).includes('Ei5D'))).toBe(false);
    // El upsert no lleva el nombre (la tabla no tiene esa columna).
    const upsert = fetch.mock.calls.find(([u, o]) => String(u).includes('/rest/v1/google_ratings_cache') && o?.method === 'POST');
    const rows = JSON.parse(upsert[1].body);
    expect(rows.every((r) => !('name' in r))).toBe(true);
    // El reporte sí lleva los nombres.
    expect(res.body.updatedItems.map((u) => u.name)).toEqual(['Plaza Con Espacio', 'Válido']);
  });

  it('offset+limit procesan por tandas con remaining', async () => {
    const res = makeRes();
    await handler(req({ auth: true, query: { limit: '1', offset: '1' } }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.offset).toBe(1);
    expect(res.body.remaining).toBe(0);
    expect(res.body.updated).toBe(1);
    const upsert = fetch.mock.calls.find(([u, o]) => String(u).includes('/rest/v1/google_ratings_cache') && o?.method === 'POST');
    const rows = JSON.parse(upsert[1].body);
    expect(rows).toHaveLength(1);
    expect(rows[0].business_id).toBe('b3');
  });

  it('salta los negocios gratuitos con Place ID sin llamar a Google', async () => {
    mockBiz = [
      { id: 'f1', name: 'Gratis', plan: 'free', social_links: { google_place_id: 'ChIJ999' } },
      { id: 'p1', name: 'De Pago', plan: 'premium', social_links: { google_place_id: 'ChIJ111' } },
    ];
    const res = makeRes();
    await handler(req({ auth: true }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.checked).toBe(2);
    expect(res.body.withPlaceId).toBe(1);
    expect(res.body.skippedFree).toBe(1);
    expect(res.body.remaining).toBe(0);
    expect(res.body.processed).toBe(1);
    expect(res.body.updated).toBe(1);
    const placesCalls = fetch.mock.calls.filter(([u]) => String(u).includes('places.googleapis.com'));
    expect(placesCalls).toHaveLength(1);
    expect(String(placesCalls[0][0])).toContain('ChIJ111');
    expect(placesCalls.some(([u]) => String(u).includes('ChIJ999'))).toBe(false);
  });

  it('plan null se trata como gratuito y se salta', async () => {
    mockBiz = [
      { id: 'n1', name: 'Sin Plan', plan: null, social_links: { google_place_id: 'ChIJ999' } },
      { id: 'p1', name: 'De Pago', plan: 'destacado', social_links: { google_place_id: 'ChIJ111' } },
    ];
    const res = makeRes();
    await handler(req({ auth: true }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.withPlaceId).toBe(1);
    expect(res.body.skippedFree).toBe(1);
    expect(res.body.updated).toBe(1);
    const placesCalls = fetch.mock.calls.filter(([u]) => String(u).includes('places.googleapis.com'));
    expect(placesCalls).toHaveLength(1);
  });

  it('dry=1 lista solo ids de pago en wouldRefresh y reporta skippedFree', async () => {
    mockBiz = [
      { id: 'f1', name: 'Gratis', plan: 'free', social_links: { google_place_id: 'ChIJ999' } },
      { id: 'p1', name: 'De Pago', plan: 'premium', social_links: { google_place_id: 'ChIJ111' } },
    ];
    const res = makeRes();
    await handler(req({ auth: true, dry: true }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.wouldRefresh).toEqual(['p1']);
    expect(res.body.skippedFree).toBe(1);
    expect(res.body.withPlaceId).toBe(1);
    expect(res.body.remaining).toBe(0);
    expect(fetch.mock.calls.some(([u]) => String(u).includes('places.googleapis.com'))).toBe(false);
  });
});

// Modo acotado (15 dic 2026): body.business_ids (1–20) limita ambas
// acciones a esos negocios; el refresco acotado no borra el caché
// vencido global y sin business_ids el global queda intacto.
describe('modo acotado con business_ids', () => {
  const QIN = [
    { id: 'q1', name: 'Qin Centro', plan: 'pro', status: 'approved', social_links: { google_place_id: 'ChIJq1' } },
    { id: 'q2', name: 'Qin Andares', plan: 'pro', status: 'approved', social_links: { google_place_id: 'ChIJq2' } },
    { id: 'otro', name: 'Otro Negocio', plan: 'pro', status: 'approved', social_links: { google_place_id: 'ChIJotro' } },
    { id: 'gratis', name: 'Gratis', plan: 'free', status: 'approved', social_links: { google_place_id: 'ChIJgratis' } },
    { id: 'pend', name: 'Pendiente', plan: 'pro', status: 'pending', social_links: { google_place_id: 'ChIJpend' } },
  ];

  it('refresco acotado: solo los ids pedidos, sin DELETE del caché global', async () => {
    mockBiz = QIN;
    const res = makeRes();
    await handler(req({ jwt: true, body: { business_ids: ['q1', 'gratis', 'pend', 'noexiste'] } }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.scoped).toBe(true);
    expect(res.body.updated).toBe(1);
    expect(res.body.updatedItems.map((u) => u.business_id)).toEqual(['q1']);
    expect(res.body.deletedExpired).toBe(0);
    // Una sola llamada a Google, por el place_id pedido.
    const placesCalls = fetch.mock.calls.filter(([u]) => String(u).includes('places.googleapis.com'));
    expect(placesCalls).toHaveLength(1);
    expect(String(placesCalls[0][0])).toContain('ChIJq1');
    // Sin DELETE a google_ratings_cache; el upsert solo lleva q1.
    expect(fetch.mock.calls.some(([u, o]) => String(u).includes('/rest/v1/google_ratings_cache') && o?.method === 'DELETE')).toBe(false);
    const upsert = fetch.mock.calls.find(([u, o]) => String(u).includes('/rest/v1/google_ratings_cache') && o?.method === 'POST');
    expect(JSON.parse(upsert[1].body).map((r) => r.business_id)).toEqual(['q1']);
    // La consulta a businesses va por id, no global.
    const bizCall = fetch.mock.calls.find(([u]) => String(u).includes('/rest/v1/businesses'));
    expect(String(bizCall[0])).toContain('id=in.(q1,gratis,pend,noexiste)');
    // Saltados con nombre y motivo.
    expect(res.body.skipped).toEqual(expect.arrayContaining([
      { business_id: 'gratis', name: 'Gratis', reason: 'plan-gratuito' },
      { business_id: 'pend', name: 'Pendiente', reason: 'no-aprobado' },
      { business_id: 'noexiste', name: 'noexiste', reason: 'no-encontrado' },
    ]));
  });

  it('dry acotado: wouldRefresh solo con los pedidos elegibles, sin Google', async () => {
    mockBiz = QIN;
    const res = makeRes();
    await handler(req({ jwt: true, dry: true, body: { business_ids: ['q2', 'gratis'] } }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.scoped).toBe(true);
    expect(res.body.wouldRefresh).toEqual(['q2']);
    expect(res.body.remaining).toBe(0);
    expect(fetch.mock.calls.some(([u]) => String(u).includes('places.googleapis.com'))).toBe(false);
  });

  it('sin business_ids el global sigue igual: sí borra vencidos y refresca a todos los de pago', async () => {
    mockBiz = QIN.filter((b) => b.status === 'approved');
    const res = makeRes();
    await handler(req({ auth: true }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.scoped).toBeUndefined();
    expect(res.body.updated).toBe(3); // q1, q2, otro (gratis no)
    expect(fetch.mock.calls.some(([u, o]) => String(u).includes('/rest/v1/google_ratings_cache') && o?.method === 'DELETE')).toBe(true);
  });

  it('business_ids inválido devuelve 400 y nunca cae al global', async () => {
    mockBiz = QIN;
    for (const business_ids of [[], 'q1', Array.from({ length: 21 }, (_, i) => `id${i}`), ['q1', ''], [123]]) {
      const res = makeRes();
      await handler(req({ jwt: true, body: { business_ids } }), res);
      expect(res.statusCode).toBe(400);
    }
    const res = makeRes();
    await handler(req({ jwt: true, query: { action: 'completar-place-ids' }, body: { business_ids: [] } }), res);
    expect(res.statusCode).toBe(400);
    expect(fetch.mock.calls.some(([u]) => String(u).includes('places.googleapis.com'))).toBe(false);
  });

  it('completar-place-ids acotado: solo busca en Google al pedido y le guarda el place_id', async () => {
    const rows = [
      { id: 'q1', name: 'Qin Centro', plan: 'pro', status: 'approved', address: 'Av. Juárez 100, Centro', lat: 20.67, lng: -103.35, city_slug: 'guadalajara', social_links: {} },
      { id: 'q2', name: 'Qin Andares', plan: 'pro', status: 'approved', address: 'Blvd. Puerta de Hierro 1', lat: 20.71, lng: -103.41, city_slug: 'zapopan', social_links: {} },
    ];
    vi.stubGlobal('fetch', vi.fn(async (url, opts = {}) => {
      const u = String(url);
      if (u.includes('/auth/v1/user')) return { ok: true, json: async () => ADMIN_USER };
      if (u.includes('places:searchText')) {
        return { ok: true, json: async () => ({ places: [{ id: 'ChIJqin1', displayName: { text: 'Qin Centro' }, formattedAddress: 'Av. Juárez 100, Centro', location: { latitude: 20.67, longitude: -103.35 } }] }) };
      }
      if (u.includes('/rest/v1/cities')) return { ok: true, json: async () => [] };
      if (u.includes('/rest/v1/businesses') && opts.method === 'PATCH') {
        return { ok: true, json: async () => [{ social_links: { google_place_id: 'ChIJqin1' } }] };
      }
      if (u.includes('/rest/v1/businesses') && u.includes('id=eq.')) {
        return { ok: true, json: async () => [{ social_links: {} }] };
      }
      if (u.includes('/rest/v1/businesses')) return { ok: true, json: async () => rows };
      throw new Error(`unexpected fetch ${u}`);
    }));
    const res = makeRes();
    await handler(req({ jwt: true, query: { action: 'completar-place-ids' }, body: { business_ids: ['q1'] } }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.scoped).toBe(true);
    expect(res.body.processed).toBe(1);
    expect(res.body.updated).toEqual([{ business_id: 'q1', name: 'Qin Centro', place_id: 'ChIJqin1' }]);
    expect(res.body.remaining).toBe(0);
    const searchCalls = fetch.mock.calls.filter(([u]) => String(u).includes('places:searchText'));
    expect(searchCalls).toHaveLength(1);
    expect(JSON.parse(searchCalls[0][1].body).textQuery).toContain('Qin Centro');
    const bizCall = fetch.mock.calls.find(([u]) => String(u).includes('/rest/v1/businesses'));
    expect(String(bizCall[0])).toContain('id=in.(q1)');
  });

  it('completar-place-ids dry acotado: wouldProcess solo con los pedidos sin place_id', async () => {
    mockBiz = [
      { id: 'q1', name: 'Qin Centro', plan: 'pro', status: 'approved', city_slug: 'guadalajara', social_links: {} },
      { id: 'q2', name: 'Qin Andares', plan: 'pro', status: 'approved', city_slug: 'zapopan', social_links: {} },
      { id: 'gratis', name: 'Gratis', plan: 'free', status: 'approved', city_slug: 'zapopan', social_links: {} },
    ];
    const res = makeRes();
    await handler(req({ jwt: true, dry: true, query: { action: 'completar-place-ids' }, body: { business_ids: ['q2', 'gratis'] } }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.scoped).toBe(true);
    expect(res.body.wouldProcess.map((t) => t.business_id)).toEqual(['q2']);
    expect(res.body.skipped).toEqual([{ business_id: 'gratis', name: 'Gratis', reason: 'plan-gratuito' }]);
    expect(fetch.mock.calls.some(([u]) => String(u).includes('places.googleapis.com'))).toBe(false);
  });
});

describe('AdminBizTab: botón acotado a los filtrados', () => {
  const src = readFileSync(new URL('../components/admin/AdminBizTab.jsx', import.meta.url), 'utf8');

  it('el botón dice «Reseñas Google (filtrados)» y solo se habilita con 1–20', () => {
    expect(src).toContain('Reseñas Google (filtrados');
    expect(src).toContain('googleTargets.length >= 1 && googleTargets.length <= 20');
    expect(src).toContain('disabled={!googleEnabled}');
    // El conteo usa los mismos filtros de la lista con limit 21.
    expect(src).toContain('select=id,name&${bizFilterParams()}');
    expect(src).toContain('limit=21');
  });

  it('confirma cuántos y que solo se consulta Google por esos', () => {
    expect(src).toContain('Se consultará Google solo por los ${ids.length} negocios filtrados (nadie más)');
  });

  it('primero completar-place-ids acotado y luego el refresco acotado, con JWT admin', () => {
    expect(src).toContain('body: JSON.stringify({ business_ids: ids })');
    expect(src).toContain('"Authorization": `Bearer ${sb._token || ""}`');
    const completar = src.indexOf('actualizar-calificaciones-google?action=completar-place-ids');
    const refresco = src.indexOf('postGoogle("/api/actualizar-calificaciones-google")');
    expect(completar).toBeGreaterThan(-1);
    expect(refresco).toBeGreaterThan(completar);
  });

  it('el resumen nombra actualizados, ambiguos/sin coincidencia y errores', () => {
    expect(src).toContain('actualizadas · {googleSummary.placeIdsFilled.length} Place IDs llenados');
    expect(src).toContain('Ambiguos/sin coincidencia (no se escribió nada, revisar a mano)');
    expect(src).toContain('Errores: {googleSummary.failed.map');
  });
});
