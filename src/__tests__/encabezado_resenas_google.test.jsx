// Encabezado automático con reseñas de Google (17 dic 2026, caso Qin
// Oriental Food Gran Plaza): abajo «Reseñas en Google 4.4 ★ (1291
// reseñas)» y arriba «Sin reseñas aún». Causa: el encabezado y las
// tarjetas leen el mapa google_ratings_cache guardado en el teléfono,
// que solo se re-leía cada 7 días; la fila nueva de la tanda Qin no
// estaba en ese guardado. La sección de abajo sí se veía porque pide
// los textos en vivo. Arreglo sin copiar nada a businesses: la ficha
// de pago con place_id y sin entrada re-lee la tabla una vez, y el
// dato en vivo de la sección alimenta el mismo mapa.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { displayRating, shouldShowRating, readCachedGoogleRatings, writeCachedGoogleRatings } from '../lib/googleRatings.js';
import { useDataStore as store } from '../store/useDataStore.js';
import { sb as db } from '../lib/supabase.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const H = 60 * 60 * 1000;

function makeStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    key: (i) => [...map.keys()][i] ?? null,
    get length() { return map.size; },
    clear: () => map.clear(),
  };
}

describe('caso Qin Gran Plaza: encabezado y tarjetas leen Google', () => {
  it('pro sin reseñas propias y con dato Google fresco muestra 4.4 (1291) en Google', () => {
    const qin = { id: 'qin-gran-plaza', plan: 'pro', rating: 4.5, review_count: 0 };
    const disp = displayRating(qin, { 'qin-gran-plaza': { rating: 4.4, count: 1291 } });
    expect(disp).toEqual({ rating: 4.4, count: 1291, source: 'google' });
    expect(shouldShowRating(disp)).toBe(true);
  });

  it('con reseñas propias y sin dato Google se conserva lo propio; sin nada, Sin reseñas aún', () => {
    const propio = { id: 'b1', plan: 'fideliza', rating: 5.0, review_count: 3 };
    expect(displayRating(propio, {})).toEqual({ rating: 5.0, count: 3, source: 'citymap' });
    const nada = { id: 'b2', plan: 'pro', rating: 4.5, review_count: 0 };
    expect(shouldShowRating(displayRating(nada, {}))).toBe(false);
  });
});

describe('mapa guardado en el teléfono: fila nueva no espera 7 días', () => {
  let storage;
  beforeEach(() => {
    storage = makeStorage();
    vi.stubGlobal('localStorage', storage);
    store.setState({ googleRatings: {}, googleRatingsLoaded: false });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('force re-lee la tabla aunque el guardado esté fresco y trae la fila Qin nueva', async () => {
    writeCachedGoogleRatings({ 'otro': { rating: 4.5, count: 10, expiresAt: null } }, storage, Date.now() - 24 * H);
    const getAll = vi.spyOn(db, 'getAll').mockResolvedValue([
      { business_id: 'otro', rating: 4.5, review_count: 10, expires_at: null },
      { business_id: 'qin-gran-plaza', rating: 4.4, review_count: 1291, expires_at: '2027-01-16T00:00:00Z' },
    ]);
    await store.getState().loadGoogleRatings(true);
    expect(getAll).toHaveBeenCalledTimes(1);
    expect(store.getState().googleRatings['qin-gran-plaza']).toEqual({ rating: 4.4, count: 1291, expiresAt: '2027-01-16T00:00:00Z' });
  });

  it('sin force y guardado fresco sigue sin re-leer (opción B 13 dic intacta)', async () => {
    writeCachedGoogleRatings({ 'otro': { rating: 4.5, count: 10, expiresAt: null } }, storage, Date.now() - 24 * H);
    const getAll = vi.spyOn(db, 'getAll').mockRejectedValue(new Error('no debería pedir'));
    await store.getState().loadGoogleRatings();
    expect(getAll).not.toHaveBeenCalled();
  });

  it('mergeGoogleRating: el dato en vivo entra al mapa sin extender el TTL del resto', () => {
    const savedAt = Date.now() - 24 * H;
    writeCachedGoogleRatings({ 'otro': { rating: 4.5, count: 10, expiresAt: null } }, storage, savedAt);
    store.setState({ googleRatings: { otro: { rating: 4.5, count: 10, expiresAt: null } } });
    store.getState().mergeGoogleRating('qin-gran-plaza', 4.4, 1291);
    expect(store.getState().googleRatings['qin-gran-plaza']).toEqual({ rating: 4.4, count: 1291, expiresAt: null });
    const cached = readCachedGoogleRatings(storage);
    expect(cached.savedAt).toBe(savedAt);
    expect(cached.ratings['qin-gran-plaza'].count).toBe(1291);
    // Dato inválido no escribe nada.
    store.getState().mergeGoogleRating('x', null, 0);
    expect(store.getState().googleRatings.x).toBeUndefined();
  });
});

describe('cableado en DetailView', () => {
  it('ficha elegible sin entrada re-lee una vez y el dato en vivo se fusiona', () => {
    const src = read('../views/DetailView.jsx');
    expect(src).toContain('loadGoogleRatings(true)');
    expect(src).toContain('mergeGoogleRating(bizIdForGoogle, data.rating, data.count)');
    expect(src).toContain("t('detalle_sin_resenas', 'Sin reseñas aún')");
  });
});
