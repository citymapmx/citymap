import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Seguridad en base (dic 2026): el código se despliega ANTES que el SQL
// que cierra reservations/profiles/analytics a anon y el UPDATE anon en
// experiences. Por eso cada lectura nueva (RPC reservation_slots, vista
// public_profiles) cae a la consulta actual si aún no existe, y el
// importador IA deja de mandar un secreto del bundle para mandar el JWT
// de sesión, que api/ai-menu.js verifica contra Supabase.

const { sbGet } = vi.hoisted(() => ({ sbGet: vi.fn() }));

vi.mock('../lib/supabase.js', () => ({
  sb: {
    _token: null,
    get: sbGet,
    getAll: vi.fn(async () => []),
    post: vi.fn(async () => ({})),
    patch: vi.fn(async () => ({})),
    del: vi.fn(async () => ({})),
    rpc: vi.fn(async () => ({})),
  },
  cloudDelete: vi.fn(async () => {}),
}));

import { fetchReservationSlots } from '../lib/reservationSlots.js';
import { enrichReviewsWithAvatars, getPublicItineraries } from '../services/dbService.js';
import aiMenuHandler from '../../api/ai-menu.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const SECRET_ENV = 'VITE_ADMIN_' + 'SECRET';
const EXP_STATS = 'updateExperience' + 'Stats';

describe('BookingModal: capacidad por RPC reservation_slots con fallback', () => {
  it('con la RPC presente devuelve sus filas y no toca reservations', async () => {
    const rows = [{ time: '10:00', status: 'confirmed', service: 'Corte' }];
    const client = { rpc: vi.fn(async () => rows), get: vi.fn(async () => []) };
    await expect(fetchReservationSlots(client, 'biz-1', '2026-12-20')).resolves.toEqual(rows);
    expect(client.rpc).toHaveBeenCalledWith('reservation_slots', { p_biz_id: 'biz-1', p_date: '2026-12-20' });
    expect(client.get).not.toHaveBeenCalled();
  });

  it('sin la RPC (SQL aún no aplicado) cae a la consulta actual', async () => {
    const rows = [{ time: '11:00', status: 'pending', service: 'Corte' }];
    const client = {
      rpc: vi.fn(async () => { throw new Error('function reservation_slots does not exist'); }),
      get: vi.fn(async () => rows),
    };
    await expect(fetchReservationSlots(client, 'biz-1', '2026-12-20')).resolves.toEqual(rows);
    expect(client.get).toHaveBeenCalledWith(
      'reservations',
      '?select=time,status,service&biz_id=eq.biz-1&date=eq.2026-12-20',
    );
  });

  it('el modal usa el helper (no la lectura directa suelta)', () => {
    const src = read('../components/BookingModal.jsx');
    expect(src).toContain('fetchReservationSlots(sb, biz.id, date)');
    const lib = read('../lib/reservationSlots.js');
    expect(lib).toContain("sbClient.rpc('reservation_slots', { p_biz_id: bizId, p_date: date })");
  });
});

describe('dbService: public_profiles con fallback a profiles', () => {
  beforeEach(() => { sbGet.mockReset(); });

  it('avatares: vista presente, un solo fetch id,avatar_url', async () => {
    sbGet.mockImplementation(async (table) => (
      table === 'public_profiles' ? [{ id: 'u1', avatar_url: 'https://x/a.jpg' }] : []
    ));
    const out = await enrichReviewsWithAvatars([{ id: 'r1', user_id: 'u1' }]);
    expect(out[0].avatar_url).toBe('https://x/a.jpg');
    expect(sbGet.mock.calls).toEqual([['public_profiles', '?id=in.(u1)&select=id,avatar_url']]);
  });

  it('avatares: sin vista cae a profiles con el mismo select', async () => {
    sbGet.mockImplementation(async (table) => {
      if (table === 'public_profiles') throw new Error('relation public_profiles does not exist');
      return [{ id: 'u1', avatar_url: 'https://x/a.jpg' }];
    });
    const out = await enrichReviewsWithAvatars([{ id: 'r1', user_id: 'u1' }]);
    expect(out[0].avatar_url).toBe('https://x/a.jpg');
    expect(sbGet.mock.calls.map(c => c[0])).toEqual(['public_profiles', 'profiles']);
    expect(sbGet.mock.calls[1][1]).toBe('?id=in.(u1)&select=id,avatar_url');
  });

  it('itinerarios públicos: autor desde la vista pidiendo solo id,name', async () => {
    sbGet.mockImplementation(async (table) => {
      if (table === 'user_itineraries') return [{ id: 'p1', user_id: 'u1', title: 'Plan' }];
      if (table === 'public_profiles') return [{ id: 'u1', name: 'Ana' }];
      return [];
    });
    const out = await getPublicItineraries();
    expect(out[0].author_name).toBe('Ana');
    const profCall = sbGet.mock.calls.find(c => c[0] === 'public_profiles');
    expect(profCall[1]).toBe('?id=in.(u1)&select=id,name');
    expect(sbGet.mock.calls.some(c => c[0] === 'profiles')).toBe(false);
  });

  it('itinerarios públicos: sin vista cae a profiles pidiendo solo id,name', async () => {
    sbGet.mockImplementation(async (table) => {
      if (table === 'user_itineraries') return [{ id: 'p1', user_id: 'u1', title: 'Plan' }];
      if (table === 'public_profiles') throw new Error('relation public_profiles does not exist');
      if (table === 'profiles') return [{ id: 'u1', name: 'Ana' }];
      return [];
    });
    const out = await getPublicItineraries();
    expect(out[0].author_name).toBe('Ana');
    const profCall = sbGet.mock.calls.find(c => c[0] === 'profiles');
    expect(profCall[1]).toBe('?id=in.(u1)&select=id,name');
  });
});

describe('experiences: sin UPDATE desde el cliente', () => {
  it('postExperienceReview no llama al update de stats y conserva el optimista local', () => {
    const app = read('../App.jsx');
    expect(app).not.toContain(EXP_STATS);
    expect(app).toContain('setExperiences(prev => prev.map(e => e.id === expId ? { ...e, rating: avg, review_count: count } : e))');
    expect(app).toContain('setSelectedEvent(prev => prev?.id === expId ? { ...prev, rating: avg, review_count: count } : prev)');
    // El flujo de negocios no se toca.
    expect(app).toContain('if (stats) await dbService.updateBusinessStats');
  });

  it('dbService ya no exporta el update de experiences ni parchea esa tabla', () => {
    const db = read('../services/dbService.js');
    expect(db).not.toContain(EXP_STATS);
    expect(db).not.toContain('sb.patch("experiences"');
    expect(db).toContain('export const updateBusinessStats');
  });
});

describe('sin secreto admin en el bundle', () => {
  it('ningún archivo de producción de src menciona la variable del secreto', () => {
    const srcDir = fileURLToPath(new URL('..', import.meta.url));
    const offenders = [];
    const walk = (dir) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) {
          if (name !== '__tests__') walk(full);
        } else if (/\.(js|jsx)$/.test(name) && readFileSync(full, 'utf8').includes(SECRET_ENV)) {
          offenders.push(full);
        }
      }
    };
    walk(srcDir);
    expect(offenders).toEqual([]);
  });

  it('AiMenuImporter manda el JWT de sesión y StoreCategoriesTab no pasa secreto', () => {
    const importer = read('../components/AiMenuImporter.jsx');
    expect(importer).toContain('`Bearer ${sb._token}`');
    expect(importer).not.toContain('adminSecret');
    const tab = read('../components/store/StoreCategoriesTab.jsx');
    expect(tab).not.toContain('adminSecret');
    expect(tab).toContain('<AiMenuImporter');
  });
});

describe('api/ai-menu: JWT de admin verificado (ADMIN_SECRET solo respaldo)', () => {
  const invoke = async (headers, body = {}) => {
    const res = {
      statusCode: 200,
      setHeader: vi.fn(),
      status(code) { this.statusCode = code; return this; },
      json(data) { this.data = data; return this; },
      end() { return this; },
    };
    await aiMenuHandler({ method: 'POST', headers, body }, res);
    return { status: res.statusCode, body: res.data };
  };

  // Sin imagen en el cuerpo, una petición autorizada llega a la
  // validación (400) sin llamar a Gemini; una no autorizada es 401.
  const mockAuth = (user, profile) => {
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (String(url).includes('/auth/v1/user')) {
        return user
          ? { ok: true, json: async () => user }
          : { ok: false, json: async () => ({}) };
      }
      if (String(url).includes('/rest/v1/profiles')) {
        return { ok: true, json: async () => (profile ? [profile] : []) };
      }
      throw new Error(`fetch inesperado: ${url}`);
    }));
  };

  beforeEach(() => {
    vi.stubEnv('ADMIN_SECRET', 'test-server-secret');
    vi.stubEnv('ADMIN_EMAILS', '');
    vi.stubEnv('VITE_SUPABASE_URL', 'https://auth.example.test');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-service-key');
    vi.stubEnv('GEMINI_API_KEY', 'test-gemini-key');
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('sin credenciales o con JWT inválido: 401', async () => {
    mockAuth(null, null);
    expect((await invoke({})).status).toBe(401);
    expect((await invoke({ authorization: 'Bearer ' + 'test-jwt' })).status).toBe(401);
  });

  it('ADMIN_SECRET server-side sigue aceptándose como respaldo temporal', async () => {
    mockAuth(null, null);
    expect((await invoke({ authorization: 'Bearer ' + 'test-server-' + 'secret' })).status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('JWT con profiles.role=admin autoriza', async () => {
    mockAuth(
      { id: 'u-admin', email: 'admin@cityguide.com', email_confirmed_at: '2026-01-01T00:00:00Z' },
      { id: 'u-admin', role: 'admin' },
    );
    expect((await invoke({ authorization: 'Bearer ' + 'test-jwt' })).status).toBe(400);
    const profUrl = fetch.mock.calls.map(c => String(c[0])).find(u => u.includes('/rest/v1/profiles'));
    expect(profUrl).toContain('select=id,role');
    expect(profUrl).toContain('id=eq.u-admin');
  });

  it('JWT con correo admin de adminAccess.js confirmado autoriza; sin confirmar no', async () => {
    mockAuth(
      { id: 'u1', email: 'soporte@citymap.mx', email_confirmed_at: '2026-01-01T00:00:00Z' },
      { id: 'u1', role: 'user' },
    );
    expect((await invoke({ authorization: 'Bearer ' + 'test-jwt' })).status).toBe(400);
    mockAuth(
      { id: 'u1', email: 'soporte@citymap.mx', email_confirmed_at: null },
      { id: 'u1', role: 'user' },
    );
    expect((await invoke({ authorization: 'Bearer ' + 'test-jwt' })).status).toBe(401);
  });

  it('JWT con correo en ADMIN_EMAILS confirmado autoriza', async () => {
    vi.stubEnv('ADMIN_EMAILS', 'jefe@example.test');
    mockAuth(
      { id: 'u2', email: 'Jefe@example.test', email_confirmed_at: '2026-01-01T00:00:00Z' },
      { id: 'u2', role: 'user' },
    );
    expect((await invoke({ authorization: 'Bearer ' + 'test-jwt' })).status).toBe(400);
  });

  it('usuario normal y user_metadata.isAdmin no autorizan', async () => {
    mockAuth(
      { id: 'u3', email: 'persona@example.test', email_confirmed_at: '2026-01-01T00:00:00Z', user_metadata: { isAdmin: true } },
      { id: 'u3', role: 'user' },
    );
    expect((await invoke({ authorization: 'Bearer ' + 'test-jwt' })).status).toBe(401);
  });

  it('app_metadata.isAdmin (gestionado por el servidor) autoriza', async () => {
    mockAuth(
      { id: 'u4', email: 'persona@example.test', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: { isAdmin: true } },
      { id: 'u4', role: 'user' },
    );
    expect((await invoke({ authorization: 'Bearer ' + 'test-jwt' })).status).toBe(400);
  });
});
