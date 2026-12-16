/* global process, Buffer */
// Seguridad P1 (auditoría 15 dic 2026): Wallet con JWT + sellos de
// la base, SSRF de TikTok con allowlist+timeout, SW solo con tablas
// públicas, botón «Menú no encontrado» visible en oscuro (ES/EN) y
// rating del mapa igual que tarjeta/ficha.
import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  authorizeWalletRequest,
  createApplePassToken,
  isValidMemberId,
  loyaltyPassData,
  parseBearerToken,
  verifyApplePassToken,
} from '../lib/walletAuth.js';
// passkit-generator no está en el node_modules de este clon (por eso
// apple_wallet.test.jsx solo lee el endpoint como texto): se mockea
// para poder importar el handler y probar su auth.
vi.mock('passkit-generator', () => ({
  PKPass: class { getAsBuffer() { return Buffer.from('pkpass'); } },
}));
import tiktokHandler, { isAllowedTikTokUrl } from '../../api/tiktok-resolve.js';
import loyaltyWalletHandler from '../../api/loyalty-wallet.js';
import walletUpdateHandler from '../../api/wallet-update.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

const mockRes = () => {
  const res = { headers: {}, statusCode: null, body: null, ended: false, sent: null };
  res.setHeader = (key, value) => { res.headers[key] = value; };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (data) => { res.body = data; return res; };
  res.send = (data) => { res.sent = data; return res; };
  res.end = () => { res.ended = true; return res; };
  return res;
};

const MEMBER = { id: 'member-1', card_id: 'card-1', biz_id: 'biz-1', user_id: 'user-member', name: 'Cliente', email: 'c@example.com', stamps: 2 };
const CARD = { id: 'card-1', biz_id: 'biz-1', stamps_required: 5, reward_text: 'Café gratis', bg_color: '#111111', text_color: '#FFFFFF', primary_color: '#FF0000', logo_url: 'https://example.com/logo.png', active: true };
const BIZ = { id: 'biz-1', name: 'Café Prueba', slug: 'tepic-cafe-prueba', owner_id: 'user-owner', team_members: ['user-team'], logo_url: null };

const ENV = {
  VITE_SUPABASE_URL: 'https://dpkjxhjkzdlkvyotoeai.supabase.co',
  VITE_SUPABASE_ANON_KEY: 'anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
};

// fetch falso de Supabase: Auth devuelve el usuario según el token y
// REST devuelve las filas de la base (sellos = 2, no los del body).
function supabaseFetch(usersByToken) {
  return vi.fn(async (url, options = {}) => {
    const u = String(url);
    const json = (data, ok = true, status = 200) => ({ ok, status, json: async () => data });
    if (u.includes('/auth/v1/user')) {
      const token = (options.headers?.Authorization || '').replace('Bearer ', '');
      const user = usersByToken[token];
      return user ? json(user) : json({ message: 'invalid' }, false, 401);
    }
    if (u.includes('/rest/v1/loyalty_members')) return json([MEMBER]);
    if (u.includes('/rest/v1/loyalty_cards')) return json([CARD]);
    if (u.includes('/rest/v1/businesses')) return json([BIZ]);
    if (u.includes('/rest/v1/profiles')) return json([]);
    return json([], false, 404);
  });
}

const reqWith = (token) => ({ headers: token ? { authorization: `Bearer ${token}` } : {} });

describe('P1-1 Wallet: JWT + sellos desde la base', () => {
  it('parseBearerToken e isValidMemberId', () => {
    expect(parseBearerToken(reqWith('abc'))).toBe('abc');
    expect(parseBearerToken({ headers: {} })).toBeNull();
    expect(isValidMemberId('member-1')).toBe(true);
    expect(isValidMemberId('a,b)or(1')).toBe(false);
    expect(isValidMemberId('')).toBe(false);
  });

  it('sin JWT devuelve 401 y con JWT inválido también', async () => {
    const fetchImpl = supabaseFetch({});
    expect((await authorizeWalletRequest(reqWith(null), 'member-1', { env: ENV, fetchImpl })).status).toBe(401);
    expect((await authorizeWalletRequest(reqWith('malo'), 'member-1', { env: ENV, fetchImpl })).status).toBe(401);
  });

  it('el propio miembro, el dueño y el equipo sí; un extraño no (403)', async () => {
    const fetchImpl = supabaseFetch({
      'tok-member': { id: 'user-member', email_confirmed_at: '2026-01-01' },
      'tok-owner': { id: 'user-owner', email_confirmed_at: '2026-01-01' },
      'tok-team': { id: 'user-team', email_confirmed_at: '2026-01-01' },
      'tok-stranger': { id: 'user-stranger', email_confirmed_at: '2026-01-01' },
    });
    for (const tok of ['tok-member', 'tok-owner', 'tok-team']) {
      const auth = await authorizeWalletRequest(reqWith(tok), 'member-1', { env: ENV, fetchImpl });
      expect(auth.error).toBeUndefined();
      // Sellos de la base (2), nunca del body del cliente.
      expect(loyaltyPassData(auth.context).stamps).toBe(2);
      expect(loyaltyPassData(auth.context).stampsRequired).toBe(5);
    }
    const denied = await authorizeWalletRequest(reqWith('tok-stranger'), 'member-1', { env: ENV, fetchImpl });
    expect(denied.status).toBe(403);
  });

  it('token corto de Apple: válido, y rechaza alterado, vencido o de otro miembro', () => {
    const env = { SUPABASE_SERVICE_ROLE_KEY: 'secreto-prueba' };
    const now = Date.now();
    const wt = createApplePassToken('member-1', { env, now });
    expect(verifyApplePassToken(wt, { env, now: now + 1000 })).toBe('member-1');
    expect(verifyApplePassToken(`${wt}x`, { env, now })).toBeNull();
    expect(verifyApplePassToken(wt, { env, now: now + 10 * 60 * 1000 })).toBeNull();
    expect(verifyApplePassToken(wt, { env: { SUPABASE_SERVICE_ROLE_KEY: 'otro' }, now })).toBeNull();
    expect(createApplePassToken('member-1', { env: {} })).toBeNull();
  });

  it('los endpoints y el cliente ya no mandan/aceptan sellos del body', () => {
    for (const api of ['../../api/loyalty-wallet.js', '../../api/wallet-update.js']) {
      const src = read(api);
      expect(src).toContain('authorizeWalletRequest');
      expect(src).toContain('loyaltyPassData');
      expect(src).not.toMatch(/const \{[^}]*stamps[^}]*\} = (req\.body|params)/);
    }
    for (const view of ['../views/LoyaltyCardView.jsx', '../views/LoyaltyCardModal.jsx', '../views/ScanView.jsx', '../components/loyalty/LoyaltyDesigner.jsx']) {
      const src = read(view);
      expect(src).toContain('walletAuthHeaders');
      expect(src).not.toContain('stamps: member.stamps');
      expect(src).not.toContain('stamps: currentMember.stamps');
      // En el body de wallet-update ya no viajan sellos (sí en el
      // PATCH a loyalty_members, que es la escritura legítima).
      expect(src).not.toMatch(/member_id: (member\.id|memberId), stamps/);
    }
  });
});

describe('P1-1 Wallet: handlers sin auth no generan pase', () => {
  const savedEnv = { ...process.env };
  beforeEach(() => {
    process.env.VITE_SUPABASE_URL = ENV.VITE_SUPABASE_URL;
    process.env.VITE_SUPABASE_ANON_KEY = ENV.VITE_SUPABASE_ANON_KEY;
    process.env.SUPABASE_SERVICE_ROLE_KEY = ENV.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.GOOGLE_WALLET_ISSUER_ID;
    delete process.env.GOOGLE_WALLET_SA_EMAIL;
    delete process.env.GOOGLE_WALLET_SA_KEY;
    process.env.APPLE_PASS_CERT_PEM_BASE64 = Buffer.from('cert').toString('base64');
    process.env.APPLE_PASS_KEY_PEM_BASE64 = Buffer.from('key').toString('base64');
    vi.stubGlobal('fetch', supabaseFetch({
      'tok-member': { id: 'user-member', email_confirmed_at: '2026-01-01' },
      'tok-stranger': { id: 'user-stranger', email_confirmed_at: '2026-01-01' },
    }));
  });
  afterEach(() => {
    process.env = { ...savedEnv };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('Google Wallet sin JWT: 401 aunque el body infle los sellos', async () => {
    const res = mockRes();
    await loyaltyWalletHandler(
      { method: 'POST', headers: {}, body: { member_id: 'member-1', biz_id: 'biz-1', stamps: 99, stamps_required: 5 } },
      res,
    );
    expect(res.statusCode).toBe(401);
  });

  it('Google Wallet con JWT de extraño: 403; del miembro pasa auth (500 por falta de env de Google)', async () => {
    const denied = mockRes();
    await loyaltyWalletHandler(
      { method: 'POST', headers: { authorization: 'Bearer tok-stranger' }, body: { member_id: 'member-1', stamps: 99 } },
      denied,
    );
    expect(denied.statusCode).toBe(403);

    const ok = mockRes();
    await loyaltyWalletHandler(
      { method: 'POST', headers: { authorization: 'Bearer tok-member' }, body: { member_id: 'member-1', biz_id: 'biz-1', stamps: 99 } },
      ok,
    );
    expect(ok.statusCode).toBe(500);
    expect(ok.body.error).toContain('Google Wallet');
  });

  it('Apple GET sin token firmado: 401; con token de otro miembro: 401', async () => {
    const noToken = mockRes();
    await loyaltyWalletHandler(
      { method: 'GET', headers: {}, query: { format: 'apple', member_id: 'member-1', stamps: '99' } },
      noToken,
    );
    expect(noToken.statusCode).toBe(401);

    const wt = createApplePassToken('member-2', { env: process.env });
    const wrong = mockRes();
    await loyaltyWalletHandler(
      { method: 'GET', headers: {}, query: { format: 'apple', member_id: 'member-1', wt } },
      wrong,
    );
    expect(wrong.statusCode).toBe(401);
  });

  it('wallet-update sin JWT: 401', async () => {
    const res = mockRes();
    await walletUpdateHandler(
      { method: 'POST', headers: {}, body: { member_id: 'member-1', stamps: 99 } },
      res,
    );
    expect(res.statusCode).toBe(401);
  });
});

describe('P1-2 SSRF en tiktok-resolve: allowlist + timeout', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('solo https *.tiktok.com', () => {
    expect(isAllowedTikTokUrl('https://vm.tiktok.com/abc/')).toBe(true);
    expect(isAllowedTikTokUrl('https://www.tiktok.com/@a/video/123')).toBe(true);
    expect(isAllowedTikTokUrl('https://tiktok.com/@a/video/123')).toBe(true);
    expect(isAllowedTikTokUrl('http://vm.tiktok.com/abc/')).toBe(false);
    expect(isAllowedTikTokUrl('https://tiktok.com.evil.com/abc')).toBe(false);
    expect(isAllowedTikTokUrl('https://evil-tiktok.com/abc')).toBe(false);
    expect(isAllowedTikTokUrl('https://169.254.169.254/latest/meta-data/')).toBe(false);
    expect(isAllowedTikTokUrl('https://localhost:3000/')).toBe(false);
    expect(isAllowedTikTokUrl('no-es-url')).toBe(false);
  });

  it('una URL fuera de la allowlist se rechaza sin hacer fetch', async () => {
    const fetchMock = vi.fn(async () => ({ status: 200, url: 'https://evil.com/video/1' }));
    vi.stubGlobal('fetch', fetchMock);
    const res = mockRes();
    await tiktokHandler({ method: 'GET', query: { url: 'https://169.254.169.254/latest/meta-data/' } }, res);
    expect(res.statusCode).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('una redirección fuera de TikTok se bloquea en el siguiente salto', async () => {
    const fetchMock = vi.fn(async () => ({
      status: 302,
      url: 'https://vm.tiktok.com/abc/',
      headers: { get: () => 'https://evil.com/video/123' },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const res = mockRes();
    await tiktokHandler({ method: 'GET', query: { url: 'https://vm.tiktok.com/abc/' } }, res);
    expect(res.statusCode).toBe(400);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('redirección válida dentro de TikTok resuelve el videoId y lleva timeout', async () => {
    const fetchMock = vi.fn(async (url) => (String(url).includes('vm.tiktok.com')
      ? { status: 302, url: String(url), headers: { get: () => 'https://www.tiktok.com/@artista/video/1234567890' } }
      : { status: 200, url: String(url), headers: { get: () => null } }));
    vi.stubGlobal('fetch', fetchMock);
    const res = mockRes();
    await tiktokHandler({ method: 'GET', query: { url: 'https://vm.tiktok.com/abc/' } }, res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ videoId: '1234567890', finalUrl: 'https://www.tiktok.com/@artista/video/1234567890' });
    // Cada fetch lleva señal de timeout y redirección manual.
    for (const call of fetchMock.mock.calls) {
      expect(call[1].redirect).toBe('manual');
      expect(call[1].signal).toBeInstanceOf(AbortSignal);
    }
  });
});

describe('P1-3 SW: la caché REST solo guarda tablas públicas', () => {
  const config = read('../../vite.config.js');
  const start = config.indexOf('supabase-public-cache-v2');
  const rule = config.slice(Math.max(0, start - 1600), start + 400);
  const pattern = new RegExp(rule.match(/urlPattern:\s*\/((?:\\.|[^/])*)\/i/)[1], 'i');
  const rest = (table) => `https://dpkjxhjkzdlkvyotoeai.supabase.co/rest/v1/${table}?select=*`;

  it('casa con tablas públicas de contenido', () => {
    for (const table of ['businesses', 'events', 'cities', 'store_categories', 'reviews', 'google_ratings_cache', 'loyalty_cards']) {
      expect(pattern.test(rest(table)), table).toBe(true);
    }
  });

  it('NO casa con tablas privadas (pedidos, perfil, lealtad, mensajes…)', () => {
    for (const table of ['menu_orders', 'reservations', 'profiles', 'notifications', 'loyalty_members', 'favorites', 'event_favorites', 'event_rsvps', 'event_messages', 'analytics', 'push_tokens', 'business_claims', 'collections', 'user_itineraries']) {
      expect(pattern.test(rest(table)), table).toBe(false);
    }
    // Ni con prefijos que se parezcan a una pública.
    expect(pattern.test(rest('businesses_private'))).toBe(false);
    expect(pattern.test(rest('events_admin'))).toBe(false);
  });

  it('solo GET, solo 200 y caché nueva que abandona la vieja', () => {
    expect(rule).toContain("method: 'GET'");
    expect(rule).toContain('statuses: [200]');
    expect(config).not.toContain("cacheName: 'supabase-api-cache'");
  });
});

describe('P1 botón «Menú no encontrado» visible en oscuro, ES/EN', () => {
  it('el texto del botón va en T.bg sobre T.green (no blanco fijo)', () => {
    const menu = read('../views/MenuView.jsx');
    expect(menu).toContain("background: T.green, color: T.bg");
    expect(menu).not.toContain("background: T.green, color: '#fff'");
    expect(menu).toContain("t('menu_volver_inicio'");
    expect(menu).toContain("t('menu_no_encontrado_titulo'");
  });

  it('las claves existen en español e inglés', () => {
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    for (const key of ['menu_no_encontrado_titulo', 'menu_negocio_no_encontrado', 'menu_no_encontrado', 'menu_volver_inicio']) {
      expect(es).toContain(`"${key}"`);
      expect(en).toContain(`"${key}"`);
    }
    expect(en).toContain('"menu_volver_inicio": "Back to home"');
  });
});

describe('P1-5 rating del mapa igual que tarjeta/ficha', () => {
  it('MapView usa displayRating + shouldShowRating con googleRatings del store', () => {
    const map = read('../views/MapView.jsx');
    expect(map).toContain('displayRating(mapPin, googleRatings)');
    expect(map).toContain('shouldShowRating(disp)');
    expect(map).toContain('useDataStore(s => s.googleRatings)');
    expect(map).not.toContain('mapPin.review_count > 0');
  });
});
