import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { ensureGoogleMapsScript, loadGoogleMapsScript, scheduleGoogleMapsPreload } from '../lib/googleMapsPreload.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Documento mínimo: lo único que necesita ensureGoogleMapsScript.
// El elemento falso soporta listeners y remove(), que necesita la
// carga con promesa (S6): resuelve en `load`, rechaza y se quita en
// `error`.
function fakeDoc() {
  const appended = [];
  const doc = {
    head: { appendChild: (el) => { appended.push(el); } },
    createElement: () => {
      const listeners = {};
      const el = {
        id: '', src: '', async: false,
        addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); },
        removeEventListener: (type, fn) => { listeners[type] = (listeners[type] || []).filter((f) => f !== fn); },
        remove: () => { const i = appended.indexOf(el); if (i >= 0) appended.splice(i, 1); },
        dispatch: (type) => { [...(listeners[type] || [])].forEach((fn) => fn()); },
      };
      return el;
    },
    getElementById: (id) => appended.find((el) => el.id === id) || null,
  };
  return { doc, appended };
}

function fakeWin({ withIdle = true } = {}) {
  const timers = new Map();
  let nextId = 1;
  const win = {
    setTimeout: (fn, ms) => { const id = nextId++; timers.set(id, fn); win.delays.push(ms); return id; },
    clearTimeout: (id) => { timers.delete(id); },
    cancelIdleCallback: vi.fn(),
    runTimers: () => { [...timers.values()].forEach((fn) => fn()); timers.clear(); },
    idleFn: null,
    delays: [],
  };
  if (withIdle) win.requestIdleCallback = (fn) => { win.idleFn = fn; return 7; };
  return win;
}

describe('precarga de Google Maps (M18)', () => {
  it('crea el script #gms una sola vez, con la URL que necesita el mapa principal', () => {
    const { doc, appended } = fakeDoc();
    const first = ensureGoogleMapsScript(doc);
    expect(first.id).toBe('gms');
    expect(first.async).toBe(true);
    expect(first.src).toContain('https://maps.googleapis.com/maps/api/js?key=');
    // Sin `marker` el mapa montaría sin la librería de marcadores; sin
    // `v=weekly` no sería la versión que usa el mapa principal.
    expect(first.src).toContain('libraries=places,marker');
    expect(first.src).toContain('v=weekly');
    expect(appended).toHaveLength(1);
    // La segunda llamada (p. ej. al montar el mapa) reutiliza el mismo.
    expect(ensureGoogleMapsScript(doc)).toBe(first);
    expect(appended).toHaveLength(1);
  });

  it('sin ciudad espera 30 s y luego programa la descarga en reposo, sin bloquear el pintado', () => {
    const { doc, appended } = fakeDoc();
    const win = fakeWin();
    scheduleGoogleMapsPreload(win, doc);
    // Antes de que corra el temporizador de 30 s no hay script.
    expect(win.delays).toContain(30000);
    expect(appended).toHaveLength(0);
    win.runTimers();
    // El temporizador pidió el idle; el script sale cuando corre el idle.
    expect(win.idleFn).toBeTypeOf('function');
    expect(appended).toHaveLength(0);
    win.idleFn();
    expect(appended).toHaveLength(1);
    expect(appended[0].id).toBe('gms');
  });

  it('sin requestIdleCallback inyecta directo tras el temporizador', () => {
    const { doc, appended } = fakeDoc();
    const win = fakeWin({ withIdle: false });
    scheduleGoogleMapsPreload(win, doc);
    win.runTimers();
    expect(appended).toHaveLength(1);
  });

  it('cancelar antes del temporizador evita la descarga', () => {
    const { doc, appended } = fakeDoc();
    const win = fakeWin();
    const cancel = scheduleGoogleMapsPreload(win, doc);
    cancel();
    win.runTimers();
    expect(appended).toHaveLength(0);
  });

  it('cancelar con el idle ya pedido lo cancela y no descarga', () => {
    const { doc, appended } = fakeDoc();
    const win = fakeWin();
    const cancel = scheduleGoogleMapsPreload(win, doc);
    win.runTimers();
    cancel();
    expect(win.cancelIdleCallback).toHaveBeenCalledWith(7);
    // El idle cancelado ya no corre: sin descarga.
    expect(appended).toHaveLength(0);
  });

  it('index.html pre-conecta con los dos dominios de Google Maps', () => {
    const html = read('../../index.html');
    expect(html).toContain('href="https://maps.googleapis.com"');
    expect(html).toContain('href="https://maps.gstatic.com"');
  });

  it('los dos useGMaps usan el mismo helper: la URL vive en un solo lugar', () => {
    // S6: ya no hay dos copias. La única implementación es
    // src/components/map/useGMaps.js (carga con promesa compartida) y
    // GMap.jsx solo la re-exporta para AdminPanel/AdminBizTab.
    const useGMapsSrc = read('../components/map/useGMaps.js');
    expect(useGMapsSrc).toContain('loadGoogleMapsScript');
    expect(useGMapsSrc).not.toContain('maps/api/js?key=');
    const gmap = read('../components/GMap.jsx');
    expect(gmap).toContain('import useGMaps from "./map/useGMaps.js";');
    expect(gmap).toContain('export { useGMaps };');
    expect(gmap).not.toContain('maps/api/js?key=');
    expect(gmap).not.toContain('ensureGoogleMapsScript');
  });

  it('los dos useGMaps aceptan la opción de activación (por defecto, al montar)', () => {
    // S6: DetailView pasa { enabled: false } hasta acercarse a las
    // reseñas; los otros 8 consumidores siguen con el defecto (true).
    const src = read('../components/map/useGMaps.js');
    expect(src).toContain('export function useGMapsStatus({ enabled = true');
    expect(src).toContain('retryKey');
    expect(src).toContain('if (!enabled) return;');
    // El hook por defecto sigue devolviendo un booleano.
    expect(src).toContain('export default function useGMaps(opts)');
    expect(src).toContain('return useGMapsStatus(opts).ok;');
  });
});

describe('carga bajo demanda con promesa compartida (S6)', () => {
  // La carga mira window.google: en node no hay window; los tests que
  // la simulan la restauran después para no contaminar el resto.
  const prevWindow = globalThis.window;
  afterEach(() => {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  });

  it('dos llamadores concurrentes comparten una sola descarga y resuelven en load', async () => {
    const { doc, appended } = fakeDoc();
    const first = loadGoogleMapsScript(doc);
    const second = loadGoogleMapsScript(doc);
    expect(second).toBe(first);
    expect(appended).toHaveLength(1);
    expect(appended[0].id).toBe('gms');
    let resolved = 0;
    first.then(() => { resolved++; });
    second.then(() => { resolved++; });
    appended[0].dispatch('load');
    await first;
    await second;
    expect(resolved).toBe(2);
  });

  it('si el elemento ya existe y está cargando, se reutiliza su promesa', async () => {
    const { doc, appended } = fakeDoc();
    const el = ensureGoogleMapsScript(doc);
    expect(appended).toHaveLength(1);
    const p = loadGoogleMapsScript(doc);
    expect(appended).toHaveLength(1);
    el.dispatch('load');
    await expect(p).resolves.toBeUndefined();
  });

  it('en error rechaza, quita el #gms del DOM y permite reintentar con un script nuevo', async () => {
    const { doc, appended } = fakeDoc();
    const p = loadGoogleMapsScript(doc);
    expect(appended).toHaveLength(1);
    const failed = appended[0];
    const rejection = expect(p).rejects.toThrow('failed to load');
    failed.dispatch('error');
    await rejection;
    // El elemento fallido ya no está: sin esto el reintento devolvería
    // el mismo elemento muerto (defecto preexistente, §1.2 del diseño).
    expect(doc.getElementById('gms')).toBeNull();
    expect(appended).toHaveLength(0);
    // El reintento crea un script nuevo y resuelve al cargar.
    const retry = loadGoogleMapsScript(doc);
    expect(retry).not.toBe(p);
    expect(appended).toHaveLength(1);
    expect(appended[0]).not.toBe(failed);
    appended[0].dispatch('load');
    await expect(retry).resolves.toBeUndefined();
  });

  it('con el script ya cargado resuelve al instante sin inyectar nada', async () => {
    globalThis.window = { google: { maps: {} } };
    const { doc, appended } = fakeDoc();
    await expect(loadGoogleMapsScript(doc)).resolves.toBeUndefined();
    expect(appended).toHaveLength(0);
  });
});
