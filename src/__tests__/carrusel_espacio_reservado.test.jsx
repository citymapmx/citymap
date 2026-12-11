import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  MENU_CAROUSEL_BLOCK_HEIGHT,
  MENU_CAROUSEL_CARD_HEIGHT,
  MENU_CAROUSEL_CITY_MEMORY_KEY,
  MENU_CAROUSEL_DOTS_HEIGHT,
  menuCarouselPlaceholder,
  readMenuCarouselCityMemory,
  rememberMenuCarouselCity,
} from '../lib/menuCarousel.js';

// Espacio reservado del carrusel de menús (11 dic 2026, Jonathan,
// capturas en Tlaquepaque: «sí aparece rápido pero primero aparece
// sin el espacio y rápido aparece»). Con precios en caché del día
// pero sin pool de negocios de la ciudad todavía, el componente
// devolvía null y al aparecer la tarjeta empujaba «Próximos
// eventos» hacia abajo; y el esqueleto sin caché solo reservaba los
// 156 px de la tarjeta, sin los 14 px de la fila de puntos. Ahora
// se reserva la altura exacta del bloque desde el primer pintado y
// se recuerda por ciudad si tuvo menús (y puntos) para no reservar
// donde no va a aparecer nada.
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const lib = read('../lib/menuCarousel.js');
const src = read('../components/home/MenuCarousel.jsx');

const fakeStorage = (initial = {}) => {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
  };
};

const ranges = new Map([['el-abajeno', { min: 45, max: 820 }]]);

describe('carrusel de menús: altura exacta del bloque', () => {
  it('tarjeta 156 + puntos 14 = bloque 170, una sola fuente', () => {
    expect(MENU_CAROUSEL_CARD_HEIGHT).toBe(156);
    expect(MENU_CAROUSEL_DOTS_HEIGHT).toBe(14);
    expect(MENU_CAROUSEL_BLOCK_HEIGHT).toBe(170);
    expect(MENU_CAROUSEL_BLOCK_HEIGHT)
      .toBe(MENU_CAROUSEL_CARD_HEIGHT + MENU_CAROUSEL_DOTS_HEIGHT);
  });

  it('esqueleto y tarjeta real usan las mismas constantes y márgenes', () => {
    expect(src).toContain('height: MENU_CAROUSEL_CARD_HEIGHT');
    expect(src).toContain('height === MENU_CAROUSEL_BLOCK_HEIGHT');
    expect(src).toContain('height: MENU_CAROUSEL_DOTS_HEIGHT');
    // Mismos márgenes exteriores en la reserva y en la sección real.
    expect(src.match(/margin: "6px 20px 8px"/g)).toHaveLength(2);
    // La fila de puntos real mide 8 de margen + 6 de punto = 14.
    expect(src).toContain('marginTop: 8, height: 6');
    expect(src).not.toContain('height: 156');
  });
});

describe('carrusel de menús: qué reservar mientras carga', () => {
  it('sin caché y cargando: esqueleto de la altura completa', () => {
    expect(menuCarouselPlaceholder({
      count: 0, priceRanges: null, poolReady: false,
    })).toEqual({ height: 170, skeleton: true });
    // Aunque el pool ya esté, sin precios se sigue reservando.
    expect(menuCarouselPlaceholder({
      count: 0, priceRanges: null, poolReady: true,
    })).toEqual({ height: 170, skeleton: true });
  });

  it('con caché del día y pool en camino: espacio reservado sin esqueleto', () => {
    // El caso de Tlaquepaque: precios al instante, negocios aún no.
    expect(menuCarouselPlaceholder({
      count: 0, priceRanges: ranges, poolReady: false, startedWithCache: true,
    })).toEqual({ height: 170, skeleton: false });
  });

  it('precios recién cargados y pool en camino: reserva en blanco', () => {
    expect(menuCarouselPlaceholder({
      count: 0, priceRanges: ranges, poolReady: false, startedWithCache: false,
    })).toEqual({ height: 170, skeleton: false });
  });

  it('con caché y pool listo ya hay tarjeta: no se reserva nada', () => {
    expect(menuCarouselPlaceholder({
      count: 3, priceRanges: ranges, poolReady: true, startedWithCache: true,
    })).toBeNull();
  });

  it('ciudad sin menús con resultado definitivo: no deja hueco', () => {
    expect(menuCarouselPlaceholder({
      count: 0, priceRanges: ranges, poolReady: true,
    })).toBeNull();
  });

  it('ciudad recordada sin menús: no reserva ni mientras carga', () => {
    const cityMemory = { hasMenus: false, hasDots: false };
    expect(menuCarouselPlaceholder({
      count: 0, priceRanges: null, poolReady: false, cityMemory,
    })).toBeNull();
    expect(menuCarouselPlaceholder({
      count: 0, priceRanges: ranges, poolReady: false, cityMemory,
      startedWithCache: true,
    })).toBeNull();
  });

  it('ciudad recordada con un solo menú: reserva solo la tarjeta', () => {
    expect(menuCarouselPlaceholder({
      count: 0,
      priceRanges: null,
      poolReady: false,
      cityMemory: { hasMenus: true, hasDots: false },
    })).toEqual({ height: 156, skeleton: true });
  });

  it('fallo de red (mapa vacío) no reserva para siempre', () => {
    expect(menuCarouselPlaceholder({
      count: 0, priceRanges: new Map(), poolReady: false,
    })).toBeNull();
  });
});

describe('carrusel de menús: memoria por ciudad', () => {
  it('guardar y leer recuerda menús y puntos por ciudad', () => {
    const storage = fakeStorage();
    rememberMenuCarouselCity('san-pedro-tlaquepaque', { hasMenus: true, hasDots: true }, storage);
    rememberMenuCarouselCity('ciudad-sin-menus', { hasMenus: false, hasDots: false }, storage);
    const memory = readMenuCarouselCityMemory(storage);
    expect(memory['san-pedro-tlaquepaque']).toEqual({ hasMenus: true, hasDots: true });
    expect(memory['ciudad-sin-menus']).toEqual({ hasMenus: false, hasDots: false });
    expect(storage.data[MENU_CAROUSEL_CITY_MEMORY_KEY]).toContain('san-pedro-tlaquepaque');
  });

  it('la memoria se corrige cuando la ciudad cambia', () => {
    const storage = fakeStorage();
    rememberMenuCarouselCity('tepic', { hasMenus: false, hasDots: false }, storage);
    const memory = rememberMenuCarouselCity('tepic', { hasMenus: true, hasDots: false }, storage);
    expect(memory.tepic).toEqual({ hasMenus: true, hasDots: false });
    expect(readMenuCarouselCityMemory(storage).tepic)
      .toEqual({ hasMenus: true, hasDots: false });
  });

  it('memoria corrupta o storage que lanza se ignora sin romper', () => {
    const roto = fakeStorage({ [MENU_CAROUSEL_CITY_MEMORY_KEY]: '{no es json' });
    expect(readMenuCarouselCityMemory(roto)).toEqual({});
    const formaRara = fakeStorage({
      [MENU_CAROUSEL_CITY_MEMORY_KEY]: JSON.stringify({
        buena: { hasMenus: true, hasDots: true },
        mala: { hasMenus: 'sí' },
        nula: null,
      }),
    });
    expect(readMenuCarouselCityMemory(formaRara))
      .toEqual({ buena: { hasMenus: true, hasDots: true } });
    expect(readMenuCarouselCityMemory(null)).toEqual({});
    const explota = {
      getItem: () => { throw new Error('modo privado'); },
      setItem: () => { throw new Error('cuota'); },
    };
    expect(readMenuCarouselCityMemory(explota)).toEqual({});
    expect(() => rememberMenuCarouselCity(
      'tepic', { hasMenus: true, hasDots: true }, explota,
    )).not.toThrow();
  });
});

describe('carrusel de menús: cableado del componente', () => {
  it('el pool se elige por etiqueta de ciudad, no por longitud', () => {
    expect(src).toContain('timeBasedBizCity === activeCity');
    expect(src).toContain('mapPinsCity === activeCity ? mapPins : EMPTY_POOL');
    expect(src).not.toContain('timeBasedBiz.length > 0 ? timeBasedBiz : mapPins');
  });

  it('reserva desde el primer pintado y recuerda la ciudad al saber', () => {
    expect(src).toContain('readMenuCarouselCityMemory()');
    expect(src).toContain('menuCarouselPlaceholder({');
    expect(src).toContain('startedWithCache');
    expect(src).toContain('data-menu-carousel-placeholder');
    expect(src).toContain('rememberMenuCarouselCity(activeCity, nextEntry)');
    // Cero tarjetas solo se recuerda con precios y ciudad completa.
    expect(src).toContain('fullPoolReady || (poolReady && initialBizCount === 0)');
    expect(lib).toContain(MENU_CAROUSEL_CITY_MEMORY_KEY);
  });

  it('con un solo menú en el adelanto se reserva la fila de puntos', () => {
    expect(src).toContain('!fullPoolReady && rememberedCity?.hasDots !== false');
  });
});
