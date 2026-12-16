import React from 'react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  claimAutoRetryLoadFailure,
  inPlaceRetryDelayMs,
} from '../lib/loadRecovery.js';
import { ErrorBoundary } from '../components/ErrorBoundary.jsx';
import LoadFailureView from '../components/LoadFailureView.jsx';

vi.mock('../store/useUIStore.js', () => ({ useUIStore: selector => selector({ dark: false }) }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function setup({ online = true } = {}) {
  const sessionData = new Map();
  vi.stubGlobal('navigator', { onLine: online, serviceWorker: { getRegistrations: vi.fn(async () => []) } });
  vi.stubGlobal('window', {
    caches: { keys: vi.fn(async () => []), delete: vi.fn(async () => true) },
    location: { reload: vi.fn() },
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  vi.stubGlobal('sessionStorage', {
    getItem: key => sessionData.get(key) ?? null,
    setItem: (key, value) => sessionData.set(key, value),
  });
  return { sessionData };
}

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

// 16 dic 2026: Jonathan abrió la app tras el despliegue de los
// colores de ficha y vio la tarjeta «No pudimos cargar esta
// sección». Su orden: «Nunca esa pantalla».
describe('nunca la pantalla de error (16 dic 2026)', () => {
  it('la vista de fallo no tiene tarjeta en ningún caso: solo puntos', () => {
    setup();
    const chunk = new TypeError('Failed to fetch dynamically imported module');
    for (const props of [
      { error: chunk, fullPage: true, autoRetry: true },
      { error: chunk },
      { error: new Error('boom'), fullPage: true },
      {},
    ]) {
      const html = renderToStaticMarkup(<LoadFailureView {...props} />);
      expect(html).toContain('three-dots-dot');
      expect(html).not.toContain('No pudimos cargar');
      expect(html).not.toContain('Algo salió mal');
      expect(html).not.toContain('Sin conexión');
      expect(html).not.toContain('Reintentar');
      expect(html).not.toContain('<button');
    }
    setup({ online: false });
    const offline = renderToStaticMarkup(<LoadFailureView error={chunk} fullPage />);
    expect(offline).toContain('three-dots-dot');
    expect(offline).not.toContain('Sin conexión');
  });

  it('el reintento de arranque nunca se agota (antes: 4 por 5 min)', () => {
    setup();
    const error = new Error('boom');
    let claim = null;
    for (let i = 0; i < 20; i += 1) claim = claimAutoRetryLoadFailure(error);
    expect(claim).toEqual({ attempt: 20, delayMs: 30000 });
    expect(inPlaceRetryDelayMs(1)).toBe(600);
    expect(inPlaceRetryDelayMs(99)).toBe(30000);
  });

  it('el boundary de sección sigue reintentando en el lugar sin rendirse', () => {
    setup();
    vi.useFakeTimers();
    const boundary = new ErrorBoundary({ resetKey: '/eventos', children: null, autoRetry: false });
    boundary.setState = update => { boundary.state = { ...boundary.state, ...update }; };
    const error = new Error('render boom');
    for (let i = 0; i < 8; i += 1) {
      boundary.state = { ...boundary.state, ...ErrorBoundary.getDerivedStateFromError(error) };
      boundary.componentDidCatch(error, {});
      expect(boundary.state.retrying).toBe(true);
      expect(boundary.state.exhausted).toBe(false);
      const html = renderToStaticMarkup(boundary.renderFailure(false));
      expect(html).toContain('three-dots-dot');
      expect(html).not.toContain('Algo salió mal');
      vi.advanceTimersByTime(31000);
      expect(boundary.state.hasError).toBe(false);
    }
    expect(window.location.reload).not.toHaveBeenCalled();
  });

  it('cableado: la vista ya no pinta tarjeta ni botón', () => {
    const view = read('../components/LoadFailureView.jsx');
    expect(view).not.toContain('comun_no_pudimos_cargar');
    expect(view).not.toContain('<button');
    expect(view).toContain('ThreeDots');
    const main = read('../main.jsx');
    expect(main).toContain('autoRetry hasCachedContent={hasCachedHomeContent()}');
  });
});
