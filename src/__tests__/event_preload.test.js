import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { firstHomeEvent, firstEventImageUrl, preloadFirstEventImage, EVENT_IMG_W, EVENT_PRELOAD_SIZES } from '../lib/eventPreload.js';
import { useDataStore } from '../store/useDataStore.js';
import { sb } from '../lib/supabase.js';

// El carrusel de próximos eventos (EventPeekCarousel) es el LCP de la
// página de ciudad: su primera imagen no se descubría hasta que llegaban
// los datos, porque la consulta de eventos esperaba a refreshCities y la
// imagen solo se pedía al pintar el carrusel. Estas pruebas cubren las
// dos partes del arreglo: precargar la primera imagen en cuanto se
// conocen los datos, y disparar la consulta de eventos en paralelo con
// refreshCities. (3 dic 2026: la rueda 3D se quitó y el carrusel B tomó
// su lugar; la precarga es la misma, solo que el srcset ya es SRCSET_CARD
// [400, 800] y los sizes los de la tarjeta del carrusel.)

const IMG = 'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/poster.jpg';
const IMG2 = 'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/poster-2.jpg';
const TODAY = '2026-11-10';

function ev(id, date, city = 'tepic', img = IMG) {
  return { id, title: `Evento ${id}`, date, status: 'approved', city_slug: city, img_url: img, time: '20:00' };
}

// Documento falso (la suite no tiene jsdom): solo lo que usa el helper.
function makeDoc() {
  const links = [];
  const head = {
    querySelector: () => links[0] || null,
    appendChild: (el) => { links.push(el); return el; },
  };
  return {
    head,
    links,
    createElement: () => {
      const attrs = {};
      const el = {
        attrs,
        setAttribute: (k, v) => { attrs[k] = String(v); },
        getAttribute: (k) => (k in attrs ? attrs[k] : null),
        remove: () => { const i = links.indexOf(el); if (i >= 0) links.splice(i, 1); },
      };
      return el;
    },
  };
}

describe('eventPreload: primer evento del carrusel', () => {
  it('elige el evento próximo más cercano de la ciudad, como HomeEvents', () => {
    const events = [
      ev('pasado', '2026-11-01'),
      ev('tarde', '2026-11-20'),
      ev('pronto', '2026-11-12'),
      ev('otra-ciudad', '2026-11-11', 'guadalajara'),
    ];
    expect(firstHomeEvent(events, 'tepic', TODAY).id).toBe('pronto');
    expect(firstEventImageUrl(events, 'tepic', TODAY)).toBe(IMG);
  });

  it('no elige nada sin eventos próximos de la ciudad', () => {
    expect(firstHomeEvent([ev('pasado', '2026-11-01')], 'tepic', TODAY)).toBeNull();
    expect(firstEventImageUrl([ev('otra-ciudad', '2026-11-11', 'guadalajara')], 'tepic', TODAY)).toBeNull();
  });

  it('la primera imagen va a 400 px con los sizes de la tarjeta del carrusel', () => {
    expect(EVENT_IMG_W).toBe(400);
    expect(EVENT_PRELOAD_SIZES).toBe('(max-width: 640px) 28vw, 300px');
  });
});

describe('eventPreload: enlace de precarga', () => {
  it('inyecta un preload con el mismo srcset que usará el <img> del carrusel', () => {
    const doc = makeDoc();
    const events = [ev('pronto', '2026-11-12')];
    expect(preloadFirstEventImage(events, 'tepic', doc, TODAY)).toBe(true);
    expect(doc.links).toHaveLength(1);
    const link = doc.links[0];
    expect(link.attrs.rel).toBe('preload');
    expect(link.attrs.as).toBe('image');
    expect(link.attrs.fetchpriority).toBe('high');
    expect(link.attrs['data-event-preload']).toBe(IMG);
    // href = candidato de 400 px (igual que el src del <img>): la
    // tarjeta ahora mide ~109 px en teléfono (~330 px de dispositivo
    // a 3x), así que 400 sobra.
    expect(link.attrs.href).toContain('/render/image/public/media/cityguide/poster.jpg');
    expect(link.attrs.href).toContain('width=400');
    // imagesrcset = los mismos candidatos del srcset de la tarjeta
    // (SRCSET_CARD: 400 y 800; el 600 de la rueda ya no existe). El 800w
    // sigue ahí para la tarjeta de 300 px de escritorio.
    expect(link.attrs.imagesrcset).toContain('width=400');
    expect(link.attrs.imagesrcset).toContain('width=800');
    expect(link.attrs.imagesrcset).not.toContain('width=600');
    expect(link.attrs.imagesrcset).toContain('400w');
    expect(link.attrs.imagesrcset).toContain('800w');
    expect(link.attrs.imagesizes).toBe('(max-width: 640px) 28vw, 300px');
  });

  it('no duplica el enlace si la primera imagen es la misma', () => {
    const doc = makeDoc();
    const events = [ev('pronto', '2026-11-12')];
    preloadFirstEventImage(events, 'tepic', doc, TODAY);
    expect(preloadFirstEventImage(events, 'tepic', doc, TODAY)).toBe(true);
    expect(doc.links).toHaveLength(1);
  });

  it('reemplaza el enlace si cambia la primera imagen (cambio de ciudad)', () => {
    const doc = makeDoc();
    preloadFirstEventImage([ev('a', '2026-11-12', 'tepic', IMG)], 'tepic', doc, TODAY);
    preloadFirstEventImage([ev('b', '2026-11-12', 'tepic', IMG2)], 'tepic', doc, TODAY);
    expect(doc.links).toHaveLength(1);
    expect(doc.links[0].attrs['data-event-preload']).toBe(IMG2);
  });

  it('no inyecta nada sin imagen en el primer evento o sin documento', () => {
    const doc = makeDoc();
    expect(preloadFirstEventImage([ev('sin-foto', '2026-11-12', 'tepic', null)], 'tepic', doc, TODAY)).toBe(false);
    expect(preloadFirstEventImage([], 'tepic', doc, TODAY)).toBe(false);
    expect(preloadFirstEventImage([ev('a', '2026-11-12')], 'tepic', null, TODAY)).toBe(false);
    expect(doc.links).toHaveLength(0);
  });

  it('quita el enlace si ya no hay primera imagen', () => {
    const doc = makeDoc();
    preloadFirstEventImage([ev('a', '2026-11-12')], 'tepic', doc, TODAY);
    expect(doc.links).toHaveLength(1);
    expect(preloadFirstEventImage([], 'tepic', doc, TODAY)).toBe(false);
    expect(doc.links).toHaveLength(0);
  });
});

describe('loadData: eventos tras cities, una sola oleada ancha (H1, 5 dic 2026)', () => {
  const deferred = () => { let resolve; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; };
  // Una fecha futura para que selectHomeEvents no filtre el evento:
  // la fecha vieja (2026-11-20) ya pasó el 2 dic 2026 y los tests
  // dejaron de ver el evento (rendimiento gama baja).
  const eventRow = { ...ev('ev-1', '2027-06-20'), img_url: IMG, website: null };

  let get;
  let doc;
  beforeEach(() => {
    const cache = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (key) => cache.get(key) ?? null,
      setItem: (key, value) => cache.set(key, value),
      removeItem: (key) => cache.delete(key),
    });
    doc = makeDoc();
    vi.stubGlobal('document', doc);
    localStorage.setItem('cg_city_slug', 'tepic');
    useDataStore.setState({ events: [], experiences: [], mapPins: [], mapPinsCity: null, initialBizCount: null, dbReady: false, cities: [] });
    get = vi.spyOn(sb, 'get');
    vi.spyOn(sb, 'rpc').mockResolvedValue([]);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('espera a cities y dispara la consulta de eventos una sola vez, ya ancha (H1)', async () => {
    const citiesGate = deferred();
    get.mockImplementation((table) => {
      if (table === 'cities') return citiesGate.promise;
      if (table === 'events') return Promise.resolve([eventRow]);
      return Promise.resolve([]);
    });
    const loading = useDataStore.getState().loadData('tepic');
    await Promise.resolve();
    // H1 (5 dic 2026): en frío la zona no se conoce y cities se resuelve
    // primero, así que la consulta de eventos todavía NO salió.
    expect(get.mock.calls.filter(([t]) => t === 'events')).toHaveLength(0);

    citiesGate.resolve([{ id: 'c1', slug: 'tepic', name: 'Tepic' }]);
    await loading;
    await new Promise((r) => setTimeout(r, 0));
    // fetchSecondary esperó la misma promesa: no se pidió de nuevo.
    const eventCalls = get.mock.calls.filter(([t]) => t === 'events');
    expect(eventCalls).toHaveLength(1);
    expect(eventCalls[0][1]).toContain('status=eq.approved');
    expect(eventCalls[0][1]).toContain('tepic');
    expect(useDataStore.getState().events.map((e) => e.id)).toContain('ev-1');
    expect(useDataStore.getState().dbReady).toBe(true);
    // Y la primera imagen quedó precargada antes del re-render.
    expect(doc.links).toHaveLength(1);
    expect(doc.links[0].attrs['data-event-preload']).toBe(IMG);
    expect(doc.links[0].attrs.imagesrcset).toContain('width=800');
  });

  it('precarga la primera imagen desde el caché, antes de que resuelva ninguna red', async () => {
    localStorage.setItem('cg_data_tepic_v5', JSON.stringify({ e: [eventRow] }));
    const citiesGate = deferred();
    get.mockImplementation((table) => {
      if (table === 'cities') return citiesGate.promise;
      return Promise.resolve([]);
    });
    const loading = useDataStore.getState().loadData('tepic');
    // Sin esperar a la red: el caché ya restauró los eventos y el
    // preload está puesto (el carrusel lo descubriría al pintar).
    expect(doc.links).toHaveLength(1);
    expect(doc.links[0].attrs['data-event-preload']).toBe(IMG);
    expect(doc.links[0].attrs.fetchpriority).toBe('high');
    citiesGate.resolve([{ id: 'c1', slug: 'tepic', name: 'Tepic' }]);
    await loading;
    await new Promise((r) => setTimeout(r, 0));
  });

  it('sin ciudad conocida pide los eventos por el camino de siempre', async () => {
    localStorage.removeItem('cg_city_slug');
    get.mockImplementation((table) => {
      if (table === 'cities') return Promise.resolve([{ id: 'c1', slug: 'guadalajara', name: 'Guadalajara' }]);
      if (table === 'events') return Promise.resolve([eventRow]);
      return Promise.resolve([]);
    });
    await useDataStore.getState().loadData();
    expect(get.mock.calls.filter(([t]) => t === 'events')).toHaveLength(1);
    expect(useDataStore.getState().events.map((e) => e.id)).toContain('ev-1');
  });
});
