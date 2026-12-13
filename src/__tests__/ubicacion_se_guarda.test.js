import { readFileSync } from 'node:fs';
import { describe, it, expect, vi } from 'vitest';
import {
  checkGeolocationPermission,
  getCurrentPositionOnce,
  permissionStateFromStatus,
  watchGeolocation,
} from '../lib/geolocationSource.js';
import { parseLastKnownCoords } from '../hooks/useGeolocation.js';

// Tanda C de caché (13 dic 2026): la ubicación se guarda. Plugin
// nativo cuando el binario lo trae (permiso del sistema, se
// recuerda), API web como respaldo, nada se pide al arrancar y la
// última ubicación conocida se pinta al instante sin TTL.
const geo = readFileSync(new URL('../hooks/useGeolocation.js', import.meta.url), 'utf8');
const app = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
const mapView = readFileSync(new URL('../views/MapView.jsx', import.meta.url), 'utf8');
const source = readFileSync(new URL('../lib/geolocationSource.js', import.meta.url), 'utf8');

const POS = { coords: { latitude: 20.6, longitude: -103.4, accuracy: 10 }, timestamp: 1 };

function fakePlugin(status) {
  return {
    checkPermissions: vi.fn(async () => status),
    requestPermissions: vi.fn(async () => ({ location: 'granted', coarseLocation: 'granted' })),
    getCurrentPosition: vi.fn(async () => POS),
    watchPosition: vi.fn(async () => 'watch-1'),
    clearWatch: vi.fn(async () => {}),
  };
}

describe('Ubicación se guarda: permiso nativo', () => {
  it('concedido si location o coarseLocation lo están; denegado solo si ambos', () => {
    expect(permissionStateFromStatus({ location: 'granted', coarseLocation: 'denied' })).toBe('granted');
    expect(permissionStateFromStatus({ location: 'denied', coarseLocation: 'granted' })).toBe('granted');
    expect(permissionStateFromStatus({ location: 'denied', coarseLocation: 'denied' })).toBe('denied');
    expect(permissionStateFromStatus({ location: 'prompt', coarseLocation: 'prompt' })).toBe('prompt');
    expect(permissionStateFromStatus({ location: 'prompt-with-rationale', coarseLocation: 'denied' })).toBe('prompt');
    expect(permissionStateFromStatus(null)).toBeNull();
  });

  it('consultar el permiso nunca lo pide', async () => {
    const plugin = fakePlugin({ location: 'prompt', coarseLocation: 'prompt' });
    await expect(checkGeolocationPermission({ native: true, plugin })).resolves.toBe('prompt');
    expect(plugin.requestPermissions).not.toHaveBeenCalled();
  });

  it('sin pedir permiso y en prompt, no hay posición ni aviso (arranque)', async () => {
    const plugin = fakePlugin({ location: 'prompt', coarseLocation: 'prompt' });
    await expect(getCurrentPositionOnce({}, { env: { native: true, plugin } }))
      .rejects.toMatchObject({ code: 1 });
    expect(plugin.requestPermissions).not.toHaveBeenCalled();
    expect(plugin.getCurrentPosition).not.toHaveBeenCalled();
  });

  it('en la acción explícita sí se pide una vez y luego se recuerda', async () => {
    const plugin = fakePlugin({ location: 'prompt', coarseLocation: 'prompt' });
    await expect(getCurrentPositionOnce({}, { requestPermission: true, env: { native: true, plugin } }))
      .resolves.toBe(POS);
    expect(plugin.requestPermissions).toHaveBeenCalledTimes(1);
  });

  it('con permiso concedido no se vuelve a pedir', async () => {
    const plugin = fakePlugin({ location: 'granted', coarseLocation: 'granted' });
    await expect(getCurrentPositionOnce({}, { requestPermission: true, env: { native: true, plugin } }))
      .resolves.toBe(POS);
    expect(plugin.requestPermissions).not.toHaveBeenCalled();
  });

  it('denegado falla con code 1 sin pedir de nuevo', async () => {
    const plugin = fakePlugin({ location: 'denied', coarseLocation: 'denied' });
    await expect(getCurrentPositionOnce({}, { requestPermission: true, env: { native: true, plugin } }))
      .rejects.toMatchObject({ code: 1 });
    expect(plugin.requestPermissions).not.toHaveBeenCalled();
  });
});

describe('Ubicación se guarda: respaldo web', () => {
  it('sin plugin nativo se usa navigator.geolocation', async () => {
    const nav = {
      geolocation: {
        getCurrentPosition: (ok) => ok(POS),
        watchPosition: () => 7,
        clearWatch: vi.fn(),
      },
      permissions: { query: async () => ({ state: 'granted' }) },
    };
    await expect(checkGeolocationPermission({ native: false, nav })).resolves.toBe('granted');
    await expect(getCurrentPositionOnce({}, { env: { native: false, nav } })).resolves.toBe(POS);
    const stop = watchGeolocation(() => {}, () => {}, {}, { native: false, nav });
    stop();
    expect(nav.geolocation.clearWatch).toHaveBeenCalledWith(7);
  });

  it('el watch nativo se para con clearWatch del plugin', async () => {
    const plugin = fakePlugin({ location: 'granted', coarseLocation: 'granted' });
    const stop = watchGeolocation(() => {}, () => {}, {}, { native: true, plugin });
    await vi.waitFor(() => expect(plugin.watchPosition).toHaveBeenCalled());
    stop();
    await vi.waitFor(() => expect(plugin.clearWatch).toHaveBeenCalledWith({ id: 'watch-1' }));
  });
});

describe('Arreglo 13 dic: GPS no muere ni deja «Buscando...» eterno', () => {
  const webNav = () => ({
    geolocation: {
      getCurrentPosition: (ok) => ok(POS),
      watchPosition: () => 7,
      clearWatch: vi.fn(),
    },
    permissions: { query: async () => ({ state: 'granted' }) },
  });

  it('plugin registrado pero no implementado cae a la API web', async () => {
    const plugin = fakePlugin({ location: 'granted', coarseLocation: 'granted' });
    plugin.getCurrentPosition = vi.fn(async () => {
      throw new Error('"Geolocation.getCurrentPosition()" is not implemented on ios');
    });
    await expect(getCurrentPositionOnce({}, {
      requestPermission: true,
      env: { native: true, plugin, nav: webNav() },
    })).resolves.toBe(POS);
  });

  it('plugin que nunca responde vence por timeout y cae a web', async () => {
    vi.useFakeTimers();
    try {
      const plugin = fakePlugin({ location: 'granted', coarseLocation: 'granted' });
      plugin.getCurrentPosition = vi.fn(() => new Promise(() => {}));
      const promise = getCurrentPositionOnce({ timeout: 100 }, {
        requestPermission: true,
        env: { native: true, plugin, nav: webNav() },
      });
      await vi.advanceTimersByTimeAsync(2200);
      await expect(promise).resolves.toBe(POS);
    } finally {
      vi.useRealTimers();
    }
  });

  it('denegado no cae a web: es la decisión del usuario', async () => {
    const plugin = fakePlugin({ location: 'denied', coarseLocation: 'denied' });
    const nav = webNav();
    const spy = vi.spyOn(nav.geolocation, 'getCurrentPosition');
    await expect(getCurrentPositionOnce({}, {
      requestPermission: true,
      env: { native: true, plugin, nav },
    })).rejects.toMatchObject({ code: 1 });
    expect(spy).not.toHaveBeenCalled();
  });

  it('la API web que cuelga también vence (code 3), no promesa eterna', async () => {
    vi.useFakeTimers();
    try {
      const nav = webNav();
      nav.geolocation.getCurrentPosition = () => {};
      const promise = getCurrentPositionOnce({ timeout: 100 }, { env: { native: false, nav } });
      const assertion = expect(promise).rejects.toMatchObject({ code: 3 });
      await vi.advanceTimersByTimeAsync(2200);
      await assertion;
    } finally {
      vi.useRealTimers();
    }
  });

  it('detectCity es un solo vuelo con watchdog y la auto-detección corre una vez', () => {
    expect(geo).toContain('detectWaitersRef');
    expect(geo).toContain('const watchdog = setTimeout(() => fail("Tiempo de GPS agotado"), 18000)');
    expect(geo).toContain('detectWaitersRef.current = null');
    expect(app).toContain('autoDetectDoneRef');
    expect(app).toContain('if (autoDetectDoneRef.current || cities.length === 0) return;');
  });
});

describe('Ubicación se guarda: última conocida sin TTL', () => {
  const NOW = 1794000000000;
  it('de ayer se pinta igual, pero no es fresca para ruta', () => {
    expect(parseLastKnownCoords(
      JSON.stringify({ lat: 20.6, lng: -103.4, ts: NOW - 24 * 3600 * 1000 }), NOW,
    )).toEqual({ lat: 20.6, lng: -103.4, ts: NOW - 24 * 3600 * 1000, fresh: false });
  });

  it('de hace 5 minutos es fresca; formato viejo pinta sin ser fresco', () => {
    expect(parseLastKnownCoords(
      JSON.stringify({ lat: 20.6, lng: -103.4, ts: NOW - 5 * 60 * 1000 }), NOW,
    )?.fresh).toBe(true);
    expect(parseLastKnownCoords(JSON.stringify({ lat: 20.6, lng: -103.4 }), NOW))
      .toEqual({ lat: 20.6, lng: -103.4, ts: null, fresh: false });
    expect(parseLastKnownCoords('basura', NOW)).toBeNull();
    expect(parseLastKnownCoords(null, NOW)).toBeNull();
  });
});

describe('Ubicación se guarda: cableado', () => {
  it('el hook pinta la última conocida y el watch nativo no arranca en prompt', () => {
    expect(geo).toContain('parseLastKnownCoords(localStorage.getItem("cg_coords"))');
    expect(geo).toContain("else if (!nativeGeolocationAvailable() && everGrantedRef.current) startWatching()");
    expect(geo).toContain('checkGeolocationPermission()');
    expect(geo).not.toContain('navigator.geolocation');
  });

  it('pedir permiso solo en acciones explícitas', () => {
    expect(app).toContain('{ requestPermission: true }');
    expect(app).toContain("checkGeolocationPermission().then(state => {");
    expect(app).toContain("if (state === 'granted')");
    expect(geo).toContain('{ requestPermission: showToast }');
    expect(source).toContain("Capacitor.isPluginAvailable('Geolocation')");
  });

  it('la ruta solo sale desde un fix fresco y la tarjeta GPS recuerda su cierre', () => {
    expect(mapView).toContain('originOverride || (userCoordsFresh ? userCoords : null)');
    expect(mapView).toContain('if (!userCoords || !userCoordsFresh)');
    expect(mapView).toContain('cg_gps_card_dismissed');
    expect(mapView).not.toContain('navigator.geolocation');
  });
});
