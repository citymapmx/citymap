import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  createSwUpdateHandlers,
  isWorldHostname,
  SW_UPDATE_RELOAD_GUARD_KEY,
} from '../lib/swUpdate.js';

// citymap.world se quedaba con el diseño viejo dentro de la app
// (11 dic 2026, Jonathan: Guadalajara con lo nuevo y Madrid viejo
// aunque cerrara y reabriera). La app Capacitor arranca en citymap.mx,
// así que ahí cada reapertura toma la versión recién activada; a
// .world se llega por salto de dominio y esa navegación la sirve el
// SW viejo de ese origen desde su precaché. El SW nuevo se activaba
// en segundo plano pero onNeedReload no hacía nada y la visita seguía
// con el JS viejo. Arreglo: solo en .world, al activarse el SW nuevo
// la página se recarga una vez con guardias (nunca navegando, nunca
// en segundo plano, nunca en bucle); chequeo también al volver a
// primer plano y registro inmediato; /sw.js sin caché HTTP.

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

function makeHandlers(overrides = {}) {
  const state = {
    reloads: 0,
    timers: [],
    intervals: [],
    listeners: [],
    now: 1_000_000,
    hidden: false,
    navActive: false,
    store: new Map(),
  };
  const handlers = createSwUpdateHandlers({
    hostname: 'www.citymap.world',
    isNavigationActive: () => state.navActive,
    reload: () => { state.reloads += 1; },
    storage: {
      getItem: (k) => state.store.get(k) ?? null,
      setItem: (k, v) => state.store.set(k, v),
    },
    isHidden: () => state.hidden,
    now: () => state.now,
    setTimeoutFn: (fn, ms) => { state.timers.push({ fn, ms }); return state.timers.length; },
    setIntervalFn: (fn, ms) => { state.intervals.push({ fn, ms }); return state.intervals.length; },
    addEventListenerFn: (target, type, fn) => { state.listeners.push({ target, type, fn }); },
    ...overrides,
  });
  return { handlers, state };
}

describe('citymap.world toma la versión nueva en la app (11 dic 2026)', () => {
  it('isWorldHostname solo reconoce el dominio extranjero', () => {
    expect(isWorldHostname('www.citymap.world')).toBe(true);
    expect(isWorldHostname('citymap.world')).toBe(true);
    expect(isWorldHostname('citymap.mx')).toBe(false);
    expect(isWorldHostname('')).toBe(false);
  });

  it('registro inmediato y chequeo al registrar, cada hora y al volver a primer plano', () => {
    const { handlers, state } = makeHandlers();
    expect(handlers.immediate).toBe(true);
    let updates = 0;
    handlers.onRegistered({ update: () => { updates += 1; return Promise.resolve(); } });
    expect(updates).toBe(1);
    expect(state.intervals).toHaveLength(1);
    expect(state.intervals[0].ms).toBe(60 * 60 * 1000);
    const types = state.listeners.map((l) => l.type);
    expect(types).toContain('visibilitychange');
    expect(types).toContain('focus');
    // Volver a primer plano al instante no repite el chequeo (tope);
    // pasado el minuto, sí.
    const onForeground = state.listeners.find((l) => l.type === 'visibilitychange').fn;
    onForeground();
    expect(updates).toBe(1);
    state.now += 61 * 1000;
    onForeground();
    expect(updates).toBe(2);
  });

  it('un SW esperando recibe SKIP_WAITING al registrar', () => {
    const { handlers } = makeHandlers();
    const messages = [];
    handlers.onRegistered({
      update: () => Promise.resolve(),
      waiting: { postMessage: (m) => messages.push(m) },
    });
    expect(messages).toEqual([{ type: 'SKIP_WAITING' }]);
  });

  it('en .world, al activarse el SW nuevo recarga una sola vez', () => {
    const { handlers, state } = makeHandlers();
    handlers.onNeedReload();
    expect(state.reloads).toBe(1);
    expect(state.store.get(SW_UPDATE_RELOAD_GUARD_KEY)).toBe(String(state.now));
    // Otra activación inmediata no recarga de nuevo: sin bucle.
    handlers.onNeedReload();
    expect(state.reloads).toBe(1);
    // Pasado el intervalo mínimo, una versión posterior sí se toma.
    state.now += 61 * 1000;
    handlers.onNeedReload();
    expect(state.reloads).toBe(2);
  });

  it('con una navegación en curso no recarga; queda pendiente y se toma al terminar', () => {
    const { handlers, state } = makeHandlers();
    state.navActive = true;
    handlers.onNeedReload();
    expect(state.reloads).toBe(0);
    expect(state.timers.length).toBeGreaterThan(0);
    // Sigue navegando cuando vence el reintento: sigue sin recargar.
    state.timers.shift().fn();
    expect(state.reloads).toBe(0);
    // Termina la navegación y vence el siguiente reintento: recarga.
    state.navActive = false;
    state.timers.shift().fn();
    expect(state.reloads).toBe(1);
  });

  it('en segundo plano no recarga; al volver a primer plano sí', () => {
    const { handlers, state } = makeHandlers();
    handlers.onRegistered({ update: () => Promise.resolve() });
    state.hidden = true;
    handlers.onNeedReload();
    expect(state.reloads).toBe(0);
    state.hidden = false;
    state.now += 61 * 1000;
    state.listeners.find((l) => l.type === 'visibilitychange').fn();
    expect(state.reloads).toBe(1);
  });

  it('en citymap.mx no recarga nunca: aplica al refrescar o reabrir', () => {
    const { handlers, state } = makeHandlers({ hostname: 'citymap.mx' });
    handlers.onNeedReload();
    handlers.onNeedRefresh();
    expect(state.reloads).toBe(0);
    expect(state.store.size).toBe(0);
  });

  it('main.jsx le dice a swUpdate si hay navegación en curso', () => {
    const src = read('../main.jsx');
    expect(src).toContain('isNavigationActive: () => useUIStore.getState().navActive');
    expect(src).not.toContain('location.reload()');
  });

  it('/sw.js se sirve sin caché HTTP para que el chequeo vea el despliegue', () => {
    const vercel = JSON.parse(read('../../vercel.json'));
    const rule = vercel.headers.find((h) => h.source === '/sw.js');
    expect(rule).toBeTruthy();
    expect(rule.headers).toContainEqual({
      key: 'Cache-Control',
      value: 'no-cache, no-store, must-revalidate',
    });
  });
});
