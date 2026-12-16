import React from 'react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { lazyWithTimeout } from '../lib/lazyWithTimeout.js';
import { ErrorBoundary } from '../components/ErrorBoundary.jsx';
import LoadFailureView from '../components/LoadFailureView.jsx';

vi.mock('../store/useUIStore.js', () => ({ useUIStore: selector => selector({ dark: true }) }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function setup({ online = true } = {}) {
  const sessionData = new Map();
  vi.stubGlobal('navigator', { onLine: online, serviceWorker: { getRegistrations: vi.fn(async () => []) } });
  vi.stubGlobal('window', { caches: { keys: vi.fn(async () => []), delete: vi.fn(async () => true) }, location: { reload: vi.fn() } });
  vi.stubGlobal('sessionStorage', {
    getItem: key => sessionData.get(key) ?? null,
    setItem: (key, value) => sessionData.set(key, value),
  });
  return { sessionData };
}

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('pantalla de error silenciosa (12 dic 2026, A + D)', () => {
  it('el chunk perezoso reintenta tras fallar: no guarda la promesa rechazada', async () => {
    let calls = 0;
    const Lazy = lazyWithTimeout(async () => {
      calls += 1;
      if (calls === 1) throw new TypeError('Importing a module script failed.');
      return { default: () => React.createElement('p', null, 'ok') };
    }, { retries: 0 });
    // Primer intento: suspende y la promesa rechaza.
    let thrown;
    try { Lazy({}); } catch (e) { thrown = e; }
    await expect(thrown).rejects.toThrow('Importing a module script failed.');
    // Remontar (reintento en el lugar) vuelve a importar, sin recargar.
    let thrown2;
    try { Lazy({}); } catch (e) { thrown2 = e; }
    await thrown2;
    expect(calls).toBe(2);
    expect(renderToStaticMarkup(React.createElement(Lazy))).toContain('ok');
  });

  it('preload calienta el chunk sin montarlo', async () => {
    let calls = 0;
    const Lazy = lazyWithTimeout(async () => {
      calls += 1;
      return { default: () => React.createElement('p', null, 'ok') };
    });
    Lazy.preload();
    await vi.waitFor(() => expect(calls).toBe(1));
    await new Promise(r => setTimeout(r, 10));
    expect(renderToStaticMarkup(React.createElement(Lazy))).toContain('ok');
    expect(calls).toBe(1);
  });

  it('error transitorio: reintenta en el lugar sin recargar ni mostrar tarjeta', () => {
    setup();
    vi.useFakeTimers();
    const boundary = new ErrorBoundary({ resetKey: '/eventos', children: null });
    boundary.setState = update => { boundary.state = { ...boundary.state, ...update }; };
    const error = new TypeError('Importing a module script failed.');
    boundary.state = { ...boundary.state, ...ErrorBoundary.getDerivedStateFromError(error) };
    boundary.componentDidCatch(error, {});
    // Mientras reintenta: tres puntos, sin «Algo salió mal».
    expect(boundary.state.retrying).toBe(true);
    const html = renderToStaticMarkup(boundary.renderFailure(false));
    expect(html).toContain('three-dots-dot');
    expect(html).not.toContain('Algo salió mal');
    expect(window.location.reload).not.toHaveBeenCalled();
    // Pasada la espera remonta la sección en el lugar.
    vi.advanceTimersByTime(600);
    expect(boundary.state.hasError).toBe(false);
    expect(window.location.reload).not.toHaveBeenCalled();
  });

  it('sin conexión no recarga y nunca muestra tarjeta: solo puntos', () => {
    setup({ online: false });
    const boundary = new ErrorBoundary({ resetKey: '/eventos', children: null });
    boundary.setState = update => { boundary.state = { ...boundary.state, ...update }; };
    const error = new TypeError('Importing a module script failed.');
    boundary.state = { ...boundary.state, ...ErrorBoundary.getDerivedStateFromError(error) };
    boundary.componentDidCatch(error, {});
    expect(boundary.state.retrying).toBe(true);
    expect(boundary.state.exhausted).toBe(false);
    const html = renderToStaticMarkup(
      <LoadFailureView error={error} onRetry={() => {}} />,
    );
    expect(html).toContain('three-dots-dot');
    expect(html).not.toContain('Sin conexión');
    expect(html).not.toContain('No pudimos cargar');
    expect(html).not.toContain('<button');
    expect(window.location.reload).not.toHaveBeenCalled();
  });

  it('chunk persistente tras reintentos: una recarga limpiando cachés, con guardia', async () => {
    setup();
    vi.useFakeTimers();
    const boundary = new ErrorBoundary({ resetKey: '/eventos', children: null });
    boundary.setState = update => { boundary.state = { ...boundary.state, ...update }; };
    const error = new TypeError('Importing a module script failed.');
    for (let i = 0; i < 5; i += 1) {
      boundary.state = { ...boundary.state, ...ErrorBoundary.getDerivedStateFromError(error) };
      boundary.componentDidCatch(error, {});
      vi.advanceTimersByTime(10000);
    }
    // 4 reintentos en el lugar; el quinto fallo confirma mezcla de
    // versiones y recarga una vez limpiando cachés.
    expect(boundary.state.autoReloading).toBe(true);
    vi.useRealTimers();
    await vi.waitFor(() => expect(window.location.reload).toHaveBeenCalledTimes(1));
  });

  it('cableado: precarga al tocar pestaña y timeouts de red en el SW', () => {
    const app = read('../App.jsx');
    expect(app).toContain('onPreloadTab={preloadMainTab}');
    expect(app).toContain("eventos: EventsView");
    const nav = read('../components/BottomNav.jsx');
    expect(nav).toContain('onPointerDown={() => onPreloadTab?.(n.id)}');
    const vite = read('../../vite.config.js');
    expect(vite).toContain('networkTimeoutSeconds: 5');
    expect(vite).toContain('networkTimeoutSeconds: 8');
    // La navegación en curso y citymap.world no se tocan.
    expect(vite).toContain("navigateFallback: 'index.html'");
  });
});
