import React from 'react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  canAutoRetryLoadFailure,
  claimAutoRetryLoadFailure,
  hasCachedHomeContent,
  isLoadTimeoutError,
  isTransientLoadError,
  LOAD_FAILURE_AUTO_RETRY_WINDOW_MS,
} from '../lib/loadRecovery.js';
import { loadLazyModule } from '../lib/lazyWithTimeout.js';
import { ErrorBoundary } from '../components/ErrorBoundary.jsx';
import LoadFailureView from '../components/LoadFailureView.jsx';

const ui = vi.hoisted(() => ({ dark: false }));
vi.mock('../store/useUIStore.js', () => ({ useUIStore: selector => selector({ dark: ui.dark }) }));

afterEach(() => {
  vi.unstubAllGlobals();
  ui.dark = false;
});

function setup({ online = true, local = {} } = {}) {
  const sessionData = new Map();
  const localData = new Map(Object.entries(local));
  const storage = data => ({
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  });
  vi.stubGlobal('navigator', { onLine: online });
  vi.stubGlobal('window', { location: { reload: vi.fn() } });
  vi.stubGlobal('sessionStorage', storage(sessionData));
  vi.stubGlobal('localStorage', storage(localData));
  return { sessionData, localData };
}

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('pantalla de error del inicio (11 dic 2026)', () => {
  it('el chunk perezoso reintenta con espera creciente antes de rendirse', async () => {
    const delays = [];
    let calls = 0;
    const mod = await loadLazyModule(
      async () => {
        calls += 1;
        if (calls < 3) throw new TypeError('Failed to fetch dynamically imported module');
        return { default: 'ok' };
      },
      { sleep: async ms => { delays.push(ms); } },
    );
    expect(mod.default).toBe('ok');
    expect(calls).toBe(3);
    expect(delays).toEqual([700, 1800]);
  });

  it('el timeout del chunk se identifica como tal, no como falta de conexión', async () => {
    setup();
    const error = await loadLazyModule(
      () => new Promise(() => {}),
      { timeoutMs: 1, retries: 0 },
    ).catch(e => e);
    expect(isLoadTimeoutError(error)).toBe(true);
    expect(isTransientLoadError(error)).toBe(true);
    const html = renderToStaticMarkup(<LoadFailureView error={error} />);
    expect(html).toContain('La carga está tardando');
    expect(html).toContain('Tu conexión sigue activa');
    expect(html).not.toContain('Comprueba tu conexión');
  });

  it('el reintento automático tiene espera y tope anti-bucle', () => {
    setup();
    const error = new Error('boom');
    const now = Date.now();
    expect(canAutoRetryLoadFailure(error, now)).toBe(true);
    expect(claimAutoRetryLoadFailure(error, now)).toEqual({ attempt: 1, delayMs: 600 });
    expect(claimAutoRetryLoadFailure(error, now + 1000)).toEqual({ attempt: 2, delayMs: 1500 });
    expect(claimAutoRetryLoadFailure(error, now + 3000)).toEqual({ attempt: 3, delayMs: 3500 });
    expect(claimAutoRetryLoadFailure(error, now + 7000)).toEqual({ attempt: 4, delayMs: 7000 });
    expect(claimAutoRetryLoadFailure(error, now + 15000)).toBeNull();
    expect(canAutoRetryLoadFailure(error, now + 15000)).toBe(false);
    // Pasada la ventana vuelve a haber reintento: un despliegue nuevo
    // horas después no queda castigado por el fallo de la mañana.
    expect(canAutoRetryLoadFailure(error, now + LOAD_FAILURE_AUTO_RETRY_WINDOW_MS + 1)).toBe(true);
  });

  it('sin conexión no hay reintento automático', () => {
    setup({ online: false });
    expect(canAutoRetryLoadFailure(new Error('boom'))).toBe(false);
    expect(claimAutoRetryLoadFailure(new Error('boom'))).toBeNull();
  });

  it('detecta el contenido guardado del inicio en el dispositivo', () => {
    setup({ local: { cg_city_slug: 'tepic', cg_mapPins_tepic: '[]' } });
    expect(hasCachedHomeContent()).toBe(true);
    setup({ local: { cg_city_slug: 'tepic' } });
    expect(hasCachedHomeContent()).toBe(false);
    setup();
    expect(hasCachedHomeContent()).toBe(false);
  });

  it('con reintento en curso no se muestra error ni tarjeta: solo los tres puntos', () => {
    setup();
    const html = renderToStaticMarkup(
      <LoadFailureView error={new Error('boom')} autoRetry hasCachedContent />,
    );
    expect(html).toContain('three-dots-dot');
    expect(html).not.toContain('Estamos reintentando');
    expect(html).not.toContain('Algo salió mal');
    expect(html).not.toContain('Reintentar</button>');
  });

  it('agotados los reintentos sí se muestra la pantalla final, sobria y opaca', () => {
    setup();
    const error = new Error('boom');
    claimAutoRetryLoadFailure(error);
    claimAutoRetryLoadFailure(error);
    claimAutoRetryLoadFailure(error);
    claimAutoRetryLoadFailure(error);
    const html = renderToStaticMarkup(<LoadFailureView error={error} autoRetry />);
    expect(html).toContain('Algo salió mal');
    expect(html).toContain('Ocurrió un problema al mostrar esta sección');
    expect(html).not.toContain('Comprueba tu conexión');
    expect(html).toContain('Reintentar');
    // Fondo opaco del tema (sin aurora lavada detrás) y tarjeta.
    expect(html).toContain('background:#FFFFFF');
    expect(html).toContain('border-radius:24px');
  });

  it('en oscuro usa el fondo y la tarjeta del tema oscuro', () => {
    setup();
    ui.dark = true;
    const html = renderToStaticMarkup(<LoadFailureView error={new Error('boom')} fullPage />);
    expect(html).toContain('background:#18181B');
    expect(html).toContain('background:#27272A');
    expect(html).toContain('/logo-brand.png');
  });

  it('el boundary se reinicia al cambiar de ruta', () => {
    const boundary = new ErrorBoundary({ resetKey: '/tepic', children: null });
    boundary.state = { hasError: true, error: new Error('boom'), autoReloading: false };
    boundary.setState = update => { boundary.state = { ...boundary.state, ...update }; };
    boundary.props = { resetKey: '/revista', children: null };
    boundary.componentDidUpdate({ resetKey: '/tepic' });
    expect(boundary.state.hasError).toBe(false);
    expect(boundary.state.error).toBeNull();
  });

  it('el cableado: ruta y caché al boundary, modales sin recarga automática', () => {
    const router = read('../router/AppRouter.jsx');
    expect(router).toContain('resetKey={pathname}');
    expect(router).toContain('hasCachedContent={homeCacheAvailable}');
    const app = read('../App.jsx');
    expect(app).toContain('homeCacheAvailable={homeCacheAvailable}');
    const detail = read('../views/DetailView.jsx');
    expect(detail).not.toContain('<ErrorBoundary>');
    expect(detail).toContain('<ErrorBoundary autoRetry={false}>');
    const main = read('../main.jsx');
    expect(main).toContain('autoRetry hasCachedContent={hasCachedHomeContent()}');
  });
});
