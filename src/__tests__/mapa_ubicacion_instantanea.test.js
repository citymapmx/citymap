import { readFileSync } from 'node:fs';
import { describe, it, expect, vi } from 'vitest';
import {
  parseStoredCoords,
  shouldRefineCamera,
  runInstantLocate,
} from '../lib/locateInstant.js';

const gmap = readFileSync(new URL('../components/GMap.jsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');

const LAST = { lat: 20.6597, lng: -103.3496 };
const FRESH = { lat: 20.6617, lng: -103.3496 }; // ~222 m al norte

describe('Mi ubicación instantánea: centrado antes de que resuelva el GPS', () => {
  it('vuela a la última ubicación de inmediato y refina al llegar el fix', async () => {
    const fly = vi.fn();
    const loading = [];
    let resolveFresh;
    const requestFresh = vi.fn(() => new Promise((resolve) => { resolveFresh = resolve; }));

    const pending = runInstantLocate({
      lastKnown: LAST,
      fly,
      requestFresh,
      onLoading: (v) => loading.push(v),
    });

    // Antes de que el GPS responda, la cámara ya voló a la última
    // ubicación conocida y el fix fresco ya se pidió en paralelo.
    expect(fly).toHaveBeenCalledTimes(1);
    expect(fly).toHaveBeenCalledWith(LAST);
    expect(requestFresh).toHaveBeenCalledTimes(1);
    expect(loading).toEqual([true]);

    resolveFresh(FRESH);
    const result = await pending;
    expect(result).toMatchObject({ status: 'ok', refined: true });
    expect(fly).toHaveBeenCalledTimes(2);
    expect(fly).toHaveBeenLastCalledWith(FRESH);
    expect(loading).toEqual([true, false]);
  });

  it('sin última ubicación no vuela hasta que llega el fix (comportamiento de antes, con carga)', async () => {
    const fly = vi.fn();
    const loading = [];
    let resolveFresh;
    const pending = runInstantLocate({
      lastKnown: null,
      fly,
      requestFresh: () => new Promise((resolve) => { resolveFresh = resolve; }),
      onLoading: (v) => loading.push(v),
    });
    expect(fly).not.toHaveBeenCalled();
    expect(loading).toEqual([true]);

    resolveFresh(FRESH);
    const result = await pending;
    expect(result).toMatchObject({ status: 'ok', refined: true, instantTarget: null });
    expect(fly).toHaveBeenCalledTimes(1);
    expect(fly).toHaveBeenCalledWith(FRESH);
    expect(loading).toEqual([true, false]);
  });

  it('error o permiso denegado: se queda en la última ubicación y la carga se limpia', async () => {
    const fly = vi.fn();
    const loading = [];
    const result = await runInstantLocate({
      lastKnown: LAST,
      fly,
      requestFresh: async () => null,
      onLoading: (v) => loading.push(v),
    });
    expect(result.status).toBe('error');
    expect(fly).toHaveBeenCalledTimes(1);
    expect(fly).toHaveBeenCalledWith(LAST);
    expect(loading).toEqual([true, false]);
  });

  it('si la petición fresca rechaza, tampoco queda carga eterna ni vuelo extra', async () => {
    const fly = vi.fn();
    const loading = [];
    const result = await runInstantLocate({
      lastKnown: null,
      fly,
      requestFresh: async () => { throw Object.assign(new Error('denied'), { code: 1 }); },
      onLoading: (v) => loading.push(v),
    });
    expect(result.status).toBe('error');
    expect(fly).not.toHaveBeenCalled();
    expect(loading).toEqual([true, false]);
  });

  it('fix encima del punto ya centrado (<10 m): no re-vuela', async () => {
    const fly = vi.fn();
    const result = await runInstantLocate({
      lastKnown: LAST,
      fly,
      requestFresh: async () => ({ lat: LAST.lat + 0.00002, lng: LAST.lng }),
    });
    expect(result).toMatchObject({ status: 'ok', refined: false });
    expect(fly).toHaveBeenCalledTimes(1);
  });

  it('sin forma de pedir fix fresco, el vuelo instantáneo sigue funcionando', async () => {
    const fly = vi.fn();
    const result = await runInstantLocate({ lastKnown: LAST, fly });
    expect(result.status).toBe('instant-only');
    expect(fly).toHaveBeenCalledWith(LAST);
  });
});

describe('Mi ubicación instantánea: no robar la cámara si el usuario movió el mapa', () => {
  it('arrastró a otra zona mientras esperaba: el fix no mueve la cámara', async () => {
    const fly = vi.fn();
    const result = await runInstantLocate({
      lastKnown: LAST,
      fly,
      requestFresh: async () => FRESH,
      wasInteracted: () => true,
      getCenter: () => ({ lat: 20.70, lng: -103.40 }),
    });
    expect(result).toMatchObject({ status: 'ok', refined: false });
    expect(fly).toHaveBeenCalledTimes(1);
    expect(fly).toHaveBeenCalledWith(LAST);
  });

  it('arrastre mínimo (centro sigue cerca del punto): sí refina', () => {
    expect(shouldRefineCamera({
      interacted: true,
      center: { lat: LAST.lat + 0.0005, lng: LAST.lng },
      instantTarget: LAST,
      fresh: FRESH,
    })).toBe(true);
  });

  it('sin interacción siempre refina; sin centro conocido tras arrastrar, no', () => {
    expect(shouldRefineCamera({ interacted: false, fresh: FRESH })).toBe(true);
    expect(shouldRefineCamera({
      interacted: true, center: null, instantTarget: LAST, fresh: FRESH,
    })).toBe(false);
    expect(shouldRefineCamera({ interacted: false, fresh: null })).toBe(false);
  });
});

describe('Mi ubicación instantánea: última ubicación guardada sin TTL', () => {
  it('parsea cg_coords con y sin ts, y descarta basura', () => {
    expect(parseStoredCoords(JSON.stringify({ lat: 20.6, lng: -103.4, ts: 1 })))
      .toEqual({ lat: 20.6, lng: -103.4 });
    expect(parseStoredCoords(JSON.stringify({ lat: 20.6, lng: -103.4 })))
      .toEqual({ lat: 20.6, lng: -103.4 });
    expect(parseStoredCoords('basura')).toBeNull();
    expect(parseStoredCoords(null)).toBeNull();
    expect(parseStoredCoords(JSON.stringify({ lat: 999, lng: 0 }))).toBeNull();
  });
});

describe('Mi ubicación instantánea: cableado en GMap y App', () => {
  it('el botón vuela con la última ubicación sin esperar el callback del GPS', () => {
    expect(gmap).toContain('runInstantLocate({');
    expect(gmap).toContain('lastKnown = userLocationRef.current || parseStoredCoords(');
    expect(gmap).toContain('const fly = (coords) => {');
    // Ya no es «pedir y volar solo en el callback».
    expect(gmap).not.toContain('onRequestLocationRef.current((coords) => {');
  });

  it('el arrastre manual marca la interacción para no robar la cámara', () => {
    expect(gmap).toContain('locateAttemptRef.current.interacted = true');
    expect(gmap).toContain("map.current.addListener('dragstart', onDrag)");
  });

  it('el botón muestra estado de carga y no apila peticiones', () => {
    expect(gmap).toContain('aria-busy={locatingUser}');
    expect(gmap).toContain('locatingUser && (');
    expect(app).toContain('requestLocationInFlightRef');
  });

  it('requestLocation sigue pidiendo permiso solo en la acción explícita y avisa el error', () => {
    const idx = app.indexOf('const requestLocation');
    const block = app.slice(idx, idx + 1600);
    expect(block).toContain('{ requestPermission: true }');
    expect(block).toContain('toast$(t("ubicacion_error"');
    // La promesa devuelta nunca rechaza: quien la ignora (Activar
    // GPS, iniciar ruta) no deja un rechazo sin manejar, y el botón
    // la usa para apagar su spinner también en error.
    expect(block).toContain('return requestLocationInFlightRef.current.promise;');
  });
});
