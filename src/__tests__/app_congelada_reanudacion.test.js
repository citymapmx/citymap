// App congelada en iPhone (dic 2026): dos pasos del diagnóstico.
// Paso 1 — la recarga al reanudar cubre TODAS las rutas a partir de
//   10 min oculto (antes solo fichas rotas desde 60 s).
// Paso 2 — lazyWithTimeout (tope + reintento en los import() perezosos),
//   calentamiento de los 4 chunks del perfil y caché runtime de JS en
//   el SW (app-js-cache, CacheFirst).
import fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadLazyModule, lazyWithTimeout, LAZY_IMPORT_TIMEOUT_MS, LAZY_IMPORT_RETRIES } from '../lib/lazyWithTimeout.js';
import { warmChunks, warmProfileChunks } from '../lib/warmProfileChunks.js';
import { shouldReloadOnResume, claimResumeReload, RESUME_STALE_SESSION_MS, isRecoverableChunkError, isStaleAssetError } from '../lib/loadRecovery.js';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks(); });

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

function setupSession(initial = {}) {
  const storage = new Map(Object.entries(initial));
  vi.stubGlobal('sessionStorage', {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  });
  return storage;
}

describe('lazyWithTimeout: tope y reintento', () => {
  it('resuelve un import rápido', async () => {
    await expect(loadLazyModule(async () => ({ default: 'x' }), { timeoutMs: 1000 })).resolves.toEqual({ default: 'x' });
  });

  it('convierte un import colgado en error tras el timeout', async () => {
    vi.useFakeTimers();
    const pending = loadLazyModule(() => new Promise(() => {}), { timeoutMs: 100, retries: 0 });
    const assertion = expect(pending).rejects.toThrow(/timed out after 100ms/);
    await vi.advanceTimersByTimeAsync(150);
    await assertion;
  });

  it('reintenta con espera un import colgado y luego tira el error', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const hanging = () => { calls += 1; return new Promise(() => {}); };
    const pending = loadLazyModule(hanging, { timeoutMs: 100, retries: 1 });
    const assertion = expect(pending).rejects.toThrow(/timed out/);
    await vi.advanceTimersByTimeAsync(1000); // 100 timeout + 700 espera + 100 timeout
    await assertion;
    expect(calls).toBe(2);
  });

  it('el reintento recupera si el segundo intento resuelve', async () => {
    let calls = 0;
    const flaky = () => {
      calls += 1;
      return calls === 1 ? Promise.reject(new Error('boom')) : Promise.resolve({ default: 'ok' });
    };
    await expect(loadLazyModule(flaky, { timeoutMs: 1000, retries: 1, retryDelaysMs: [0] })).resolves.toEqual({ default: 'ok' });
    expect(calls).toBe(2);
  });

  it('el error de timeout NO es error de chunk obsoleto (no auto-recarga limpiando cachés)', async () => {
    vi.useFakeTimers();
    const pending = loadLazyModule(() => new Promise(() => {}), { timeoutMs: 50, retries: 0 });
    const assertion = pending.catch((error) => error);
    await vi.advanceTimersByTimeAsync(60);
    const error = await assertion;
    expect(isRecoverableChunkError(error)).toBe(false);
    expect(isStaleAssetError(error)).toBe(false);
  });

  it('constantes: 8 s de tope, 2 reintentos con espera (11 dic 2026)', () => {
    expect(LAZY_IMPORT_TIMEOUT_MS).toBe(8000);
    expect(LAZY_IMPORT_RETRIES).toBe(2);
  });

  it('lazyWithTimeout devuelve un componente perezoso reintentable con preload', () => {
    // 12 dic 2026: ya no es React.lazy (guardaba la promesa rechazada
    // y obligaba a recargar la página); es función con preload().
    const C = lazyWithTimeout(async () => ({ default: () => null }));
    expect(typeof C).toBe('function');
    expect(typeof C.preload).toBe('function');
  });
});

describe('warmProfileChunks: calentamiento en ocioso (rapidez H8)', () => {
  it('warmChunks llama a cada cargador una vez y traga los fallos en silencio', async () => {
    const calls = [];
    const ok = () => { calls.push('ok'); return Promise.resolve({}); };
    const bad = () => { calls.push('bad'); return Promise.reject(new Error('x')); };
    const syncThrow = () => { calls.push('sync'); throw new Error('y'); };
    expect(() => warmChunks([ok, bad, syncThrow])).not.toThrow();
    expect(calls).toEqual(['ok', 'bad', 'sync']);
    await Promise.resolve();
  });

  it('usa requestIdleCallback con tope cuando existe', () => {
    const ric = vi.fn();
    vi.stubGlobal('window', { requestIdleCallback: ric });
    warmProfileChunks();
    expect(ric).toHaveBeenCalledTimes(1);
    expect(ric.mock.calls[0][1]).toEqual({ timeout: 10000 });
  });

  it('cae a setTimeout cuando no hay requestIdleCallback (iOS Safari)', () => {
    vi.useFakeTimers();
    const setSpy = vi.spyOn(globalThis, 'setTimeout');
    vi.stubGlobal('window', {});
    warmProfileChunks();
    expect(setSpy).toHaveBeenCalledWith(expect.any(Function), 5000);
  });

  // Rapidez H8 (10 dic 2026): solo se calienta Notificaciones.
  // BusinessLanding, AddBizModal y FavsView bajaban ~68 KB en ocioso
  // (con Uploader y lottieAnimaciones que arrastran) compitiendo con el
  // contenido: van bajo demanda al abrir el modal/vista que los usa.
  it('rapidez H8: solo calienta Notificaciones; BusinessLanding, AddBizModal y FavsView van bajo demanda', () => {
    const src = read('../lib/warmProfileChunks.js');
    expect(src).toContain("import('../components/UserNotifs.jsx')");
    expect(src).not.toContain("import('../views/FavsView.jsx')");
    expect(src).not.toContain("import('../components/BusinessLanding.jsx')");
    expect(src).not.toContain("import('../components/AddBizModal.jsx')");
  });
});

describe('shouldReloadOnResume: sesión rancia a los 10 min en cualquier ruta', () => {
  it('recarga el inicio, una sección y /cuenta tras 10 min oculto', () => {
    setupSession();
    expect(shouldReloadOnResume({ hiddenMs: 10 * 60 * 1000, pathname: '/', hasSelected: false, hasSelectedEvent: false })).toBe(true);
    expect(shouldReloadOnResume({ hiddenMs: 10 * 60 * 1000, pathname: '/eventos/guadalajara', hasSelected: false, hasSelectedEvent: false })).toBe(true);
    expect(shouldReloadOnResume({ hiddenMs: 10 * 60 * 1000, pathname: '/cuenta', hasSelected: false, hasSelectedEvent: false })).toBe(true);
  });

  it('recarga hasta una ficha sana tras 10 min oculto', () => {
    setupSession();
    expect(shouldReloadOnResume({ hiddenMs: 10 * 60 * 1000, pathname: '/guadalajara/dennys-la-capilla', hasSelected: true, hasSelectedEvent: false })).toBe(true);
    expect(shouldReloadOnResume({ hiddenMs: 10 * 60 * 1000, pathname: '/evento/zapopan/zz-top', hasSelected: false, hasSelectedEvent: true })).toBe(true);
  });

  it('no recarga antes de los 10 min fuera de una ficha rota', () => {
    setupSession();
    expect(shouldReloadOnResume({ hiddenMs: 9 * 60 * 1000 + 59000, pathname: '/cuenta', hasSelected: false, hasSelectedEvent: false })).toBe(false);
    expect(shouldReloadOnResume({ hiddenMs: 5 * 60 * 1000, pathname: '/', hasSelected: false, hasSelectedEvent: false })).toBe(false);
  });

  it('la guardia del reintento sigue valiendo para la sesión rancia', () => {
    const storage = setupSession();
    expect(claimResumeReload()).toBe(true);
    expect(shouldReloadOnResume({ hiddenMs: 60 * 60 * 1000, pathname: '/cuenta', hasSelected: false, hasSelectedEvent: false })).toBe(false);
    storage.set('resume_reload_guard', String(Date.now() - 61 * 1000));
    expect(shouldReloadOnResume({ hiddenMs: 60 * 60 * 1000, pathname: '/cuenta', hasSelected: false, hasSelectedEvent: false })).toBe(true);
  });

  it('el umbral de sesión rancia es 10 min', () => {
    expect(RESUME_STALE_SESSION_MS).toBe(10 * 60 * 1000);
  });

  // MAPA-N6 (tanda 1, regresión de la #617): con una navegación en
  // curso NO se recarga nunca, ni tras 10 min ni tras una hora, ni
  // siquiera en una ficha rota — la recarga mata la navegación.
  it('con navActive no recarga tras 10 min ni tras 1 h, en ninguna ruta', () => {
    setupSession();
    expect(shouldReloadOnResume({ hiddenMs: 10 * 60 * 1000, pathname: '/', hasSelected: false, hasSelectedEvent: false, navActive: true })).toBe(false);
    expect(shouldReloadOnResume({ hiddenMs: 60 * 60 * 1000, pathname: '/cuenta', hasSelected: false, hasSelectedEvent: false, navActive: true })).toBe(false);
    expect(shouldReloadOnResume({ hiddenMs: 60 * 60 * 1000, pathname: '/guadalajara/dennys-la-capilla', hasSelected: false, hasSelectedEvent: false, navActive: true })).toBe(false);
  });

  it('sin navActive el comportamiento no cambia (la ficha rota y la sesión rancia siguen recargando)', () => {
    setupSession();
    expect(shouldReloadOnResume({ hiddenMs: 10 * 60 * 1000, pathname: '/', hasSelected: false, hasSelectedEvent: false, navActive: false })).toBe(true);
    expect(shouldReloadOnResume({ hiddenMs: 60 * 1000, pathname: '/guadalajara/dennys-la-capilla', hasSelected: false, hasSelectedEvent: false, navActive: false })).toBe(true);
  });
});

describe('cableado: App.jsx y AppRouter.jsx usan lazyWithTimeout', () => {
  it('App.jsx no deja ningún lazy() sin timeout', () => {
    const src = read('../App.jsx');
    expect(src).toContain("import { lazyWithTimeout } from './lib/lazyWithTimeout.js'");
    expect(src).toContain("import { warmProfileChunks } from './lib/warmProfileChunks.js'");
    expect(src).toMatch(/warmProfileChunks\(\);/);
    expect(src).not.toMatch(/(?<!lazyWithTimeout\()lazy\(\(\) => import\(/);
    expect(src).not.toContain('const lazy = reactLazy');
  });

  it('AppRouter.jsx no deja ningún React.lazy() sin timeout', () => {
    const src = read('../router/AppRouter.jsx');
    expect(src).toContain("import { lazyWithTimeout } from '../lib/lazyWithTimeout.js'");
    expect(src).not.toContain('React.lazy(');
  });
});

describe('SW: app-js-cache sirve los chunks de la app desde caché', () => {
  const ruleText = (marker, len = 1400) => {
    const config = read('../../vite.config.js');
    const start = config.indexOf(marker);
    expect(start).toBeGreaterThan(-1);
    return config.slice(start, start + len);
  };

  it('la regla es CacheFirst para /assets/*.js, antes de la NetworkFirst genérica', () => {
    const config = read('../../vite.config.js');
    const rule = ruleText('App congelada al reanudar');
    expect(rule).toContain("handler: 'CacheFirst'");
    expect(rule).toContain("cacheName: 'app-js-cache'");
    expect(rule).toContain('maxEntries: 100');
    expect(rule).toContain('statuses: [0, 200]');
    expect(config.indexOf('app-js-cache')).toBeLessThan(config.indexOf('JS/CSS assets: NetworkFirst'));
  });

  it('el patrón casa con los chunks de la app y con ningún otro JS', () => {
    const rule = ruleText('App congelada al reanudar');
    // El patrón lleva `[^/]` dentro, así que el extractor de H6/H9 (que
    // corta en la primera `/`) no sirve: capturar hasta la primera coma.
    const m = rule.match(/urlPattern:\s*(\/[^,]+),/);
    expect(m).not.toBeNull();
    const pattern = new RegExp(m[1].slice(1, -1));
    expect(pattern.test('https://citymap.mx/assets/App-abc123.js')).toBe(true);
    expect(pattern.test('https://citymap.mx/assets/FavsView-x9y8z7.js')).toBe(true);
    expect(pattern.test('https://citymap.mx/assets/style-abc123.css')).toBe(false);
    expect(pattern.test('https://citymap.mx/assets/App-abc123.js.map')).toBe(false);
    expect(pattern.test('https://maps.googleapis.com/maps/api/js?key=X')).toBe(false);
    expect(pattern.test('https://citymap.mx/sw.js')).toBe(false);
  });
});
