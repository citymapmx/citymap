import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { sb } from '../lib/supabase.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Entorno node sin localStorage: mapa en memoria (mismo patrón que
// app_initialization.test.jsx).
const storage = new Map();
globalThis.localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: (k) => storage.delete(k),
  clear: () => storage.clear(),
};

// 13 dic 2026, Jonathan: «No está cargando los datos y cuando cierro
// la app iOS se está saliendo de la sesión, no pasaba eso» (Admin
// Inicio en blanco). Cadena: desde #715 la app ya no recarga al
// reanudar y las vistas keep-alive (#718/#732) la mantienen viva
// horas; el access_token (1 h) vencía con la app abierta y nada lo
// renovaba, así que el Admin pedía todo con el JWT vencido (401) y
// no cargaban los datos. Al cerrar y reabrir, getUser() refrescaba
// sin candado: el refresh_token rota y es de un solo uso, dos
// refrescos concurrentes hacían que el perdedor recibiera
// invalid_grant y el código borraba cg_t/cg_r ante cualquier
// respuesta sin access_token (también 429/500); y si la red se
// colgaba al reanudar, refresh() lanzaba y mataba el arranque
// (Promise.all sin catch en App.jsx: sin usuario, «se salió»).
const jwt = (claims) => {
  const b64 = (o) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${b64({ alg: 'HS256' })}.${b64(claims)}.firma`;
};
const expired = () => jwt({ sub: 'user-1', email: 'a@b.mx', exp: Math.floor(Date.now() / 1000) - 3600 });
const fresh = () => jwt({ sub: 'user-1', email: 'a@b.mx', exp: Math.floor(Date.now() / 1000) + 3600 });

const jsonResponse = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => JSON.stringify(body),
  headers: { get: () => null },
});

describe('sesión que no se sale + Admin que carga (13 dic 2026)', () => {
  beforeEach(() => {
    localStorage.clear();
    sb._token = null;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('refrescos concurrentes comparten un solo vuelo (el token rota y es de un solo uso)', async () => {
    localStorage.setItem('cg_t', expired());
    localStorage.setItem('cg_r', 'rt-1');
    let calls = 0;
    vi.stubGlobal('fetch', vi.fn(async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 10));
      return jsonResponse(200, { access_token: fresh(), refresh_token: 'rt-2', user: { id: 'user-1' } });
    }));
    const [a, b] = await Promise.all([sb.refresh(), sb.refresh()]);
    expect(calls).toBe(1);
    expect(a.access_token).toBeTruthy();
    expect(b.access_token).toBe(a.access_token);
    expect(localStorage.getItem('cg_r')).toBe('rt-2');
  });

  it('un 500/429 del refresh NO borra la sesión guardada', async () => {
    localStorage.setItem('cg_t', expired());
    localStorage.setItem('cg_r', 'rt-1');
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(500, { message: 'boom' })));
    expect(await sb.refresh()).toBeNull();
    expect(localStorage.getItem('cg_t')).toBeTruthy();
    expect(localStorage.getItem('cg_r')).toBe('rt-1');
  });

  it('un fallo de red del refresh NO borra la sesión ni lanza', async () => {
    localStorage.setItem('cg_t', expired());
    localStorage.setItem('cg_r', 'rt-1');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('Load failed'); }));
    await expect(sb.refresh()).resolves.toBeNull();
    expect(localStorage.getItem('cg_r')).toBe('rt-1');
  });

  it('solo el rechazo definitivo (400 invalid_grant) borra cg_t/cg_r', async () => {
    localStorage.setItem('cg_t', expired());
    localStorage.setItem('cg_r', 'rt-muerto');
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(400, { error: 'invalid_grant' })));
    expect(await sb.refresh()).toBeNull();
    expect(localStorage.getItem('cg_t')).toBeNull();
    expect(localStorage.getItem('cg_r')).toBeNull();
  });

  it('getUser con token vencido y red caída devuelve el usuario guardado (no lanza, no cierra sesión)', async () => {
    localStorage.setItem('cg_t', expired());
    localStorage.setItem('cg_r', 'rt-1');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('Load failed'); }));
    const u = await sb.getUser();
    expect(u?.id).toBe('user-1');
    expect(localStorage.getItem('cg_r')).toBe('rt-1');
  });

  it('getUser con refresh rechazado en definitivo devuelve null', async () => {
    localStorage.setItem('cg_t', expired());
    localStorage.setItem('cg_r', 'rt-muerto');
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(400, { error: 'invalid_grant' })));
    expect(await sb.getUser()).toBeNull();
  });

  it('ensureFreshSession renueva el token vencido antes de pedir datos (Admin)', async () => {
    const nuevo = fresh();
    localStorage.setItem('cg_t', expired());
    localStorage.setItem('cg_r', 'rt-1');
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, { access_token: nuevo, refresh_token: 'rt-2', user: { id: 'user-1' } })));
    expect(await sb.ensureFreshSession()).toBe(true);
    expect(sb._token).toBe(nuevo);
    expect(localStorage.getItem('cg_t')).toBe(nuevo);
  });

  it('ensureFreshSession con token vigente no pide red', async () => {
    localStorage.setItem('cg_t', fresh());
    const fetchMock = vi.fn(async () => jsonResponse(200, {}));
    vi.stubGlobal('fetch', fetchMock);
    expect(await sb.ensureFreshSession()).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('cableado: reanudar refresca sesión, el Admin asegura token y AdminApp no borra por fallo transitorio', () => {
    const app = read('../App.jsx');
    const resume = app.slice(app.indexOf('shouldRefreshOnResume({ hiddenMs, navActive })'));
    expect(resume.slice(0, 600)).toContain('sb.getUser().catch(() => {});');
    expect(resume.slice(0, 600)).toContain('loadData();');
    const panel = read('../components/AdminPanel.jsx');
    expect(panel).toContain('await sb.ensureFreshSession().catch(() => false);');
    const adminApp = read('../AdminApp.jsx');
    expect(adminApp).not.toContain('.catch(() => { sb._token = null; localStorage.removeItem("cg_t"); setStep("login"); });');
  });
});
