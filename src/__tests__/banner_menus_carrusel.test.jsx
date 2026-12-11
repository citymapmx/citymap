import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  minPriceByBusiness,
  menuBusinessesForCity,
  menuUrlForBusiness,
  formatMenuPrice,
} from '../lib/menuCarousel.js';

// Carrusel de menús del inicio (10 dic 2026, Jonathan, opción A2
// «Compacto dividido»): tarjeta con foto a la izquierda y texto a la
// derecha; toda la tarjeta abre el menú directo (/:city/:slug/menu).
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

const pool = [
  { id: 'a', name: 'Qin Oriental Food Punto Sur', slug: 'guadalajara-qin-punto-sur', city_slug: 'guadalajara', status: 'approved', category: 'restaurantes', subcategory: 'Comida oriental', photos: [{ url: 'https://x/qin.webp' }], rating: 4.5, review_count: 10 },
  { id: 'b', name: 'Tía Martina Tlaquepaque', slug: 'tlaquepaque-tia-martina-tlaquepaque', city_slug: 'tlaquepaque', status: 'approved', category: 'restaurantes', subcategory: '', photos: [], logo_url: 'https://x/tia.jpg', rating: 4.8, review_count: 6 },
  { id: 'c', name: 'Cerrado Sin Menú', slug: 'guadalajara-cerrado', city_slug: 'guadalajara', status: 'approved', category: 'restaurantes', photos: [], rating: 5, review_count: 99 },
  { id: 'd', name: 'Borrador', slug: 'guadalajara-borrador', city_slug: 'guadalajara', status: 'draft', category: 'restaurantes', photos: [], rating: 5, review_count: 99 },
];

describe('menuCarousel: mínimo por negocio', () => {
  it('toma el mínimo entre las categorías del negocio', () => {
    const map = minPriceByBusiness([
      { business_id: 'a', store_products: [{ price: 166 }] },
      { business_id: 'a', store_products: [{ price: 255 }] },
      { business_id: 'a', store_products: [{ price: 205 }] },
    ]);
    expect(map.get('a')).toBe(166);
  });

  it('ignora precios 0, nulos y categorías sin productos', () => {
    const map = minPriceByBusiness([
      { business_id: 'a', store_products: [{ price: 0 }] },
      { business_id: 'a', store_products: [{ price: null }] },
      { business_id: 'a', store_products: [] },
      { business_id: 'b', store_products: [{ price: 119 }] },
    ]);
    expect(map.has('a')).toBe(false);
    expect(map.get('b')).toBe(119);
  });

  it('sin filas devuelve un Map vacío', () => {
    expect(minPriceByBusiness([]).size).toBe(0);
    expect(minPriceByBusiness(null).size).toBe(0);
  });
});

describe('menuCarousel: solo menús de la ciudad activa', () => {
  const prices = new Map([['a', 166], ['b', 119], ['c', 50], ['d', 10]]);

  it('solo aprobados de la ciudad activa y con precio mínimo', () => {
    const items = menuBusinessesForCity(pool, prices, 'guadalajara');
    // 'a' y 'c' son de Guadalajara y aprobados; 'b' es de otra ciudad y
    // 'd' es borrador: quedan fuera.
    expect(items.map((i) => i.id)).toEqual(['c', 'a']);
    expect(items.map((i) => i.id)).not.toContain('b');
    expect(items.map((i) => i.id)).not.toContain('d');
  });

  it('sin precio mínimo el negocio no entra (no hay «desde $X»)', () => {
    const items = menuBusinessesForCity(pool, new Map([['a', 166]]), 'guadalajara');
    expect(items.map((i) => i.id)).toEqual(['a']);
  });

  it('ordena mejor calificados primero y arma la URL del menú', () => {
    const items = menuBusinessesForCity(pool, prices, 'guadalajara');
    // 'c' tiene rating 5 y 'a' 4.5: 'c' va primero.
    expect(items[0].id).toBe('c');
    expect(items.find((i) => i.id === 'a').url).toBe('/guadalajara/qin-punto-sur/menu');
  });

  it('la foto es photos[0], si no logo_url, si no banner_url', () => {
    const items = menuBusinessesForCity(pool, prices, 'tlaquepaque');
    expect(items[0].photo).toBe('https://x/tia.jpg');
    expect(items[0].cuisine).toBe('restaurantes');
    expect(items[0].minPrice).toBe(119);
  });
});

describe('menuCarousel: URL y precio', () => {
  it('la URL quita el prefijo de ciudad del slug', () => {
    expect(menuUrlForBusiness({ slug: 'guadalajara-qin-punto-sur', city_slug: 'guadalajara' }))
      .toBe('/guadalajara/qin-punto-sur/menu');
    expect(menuUrlForBusiness({ slug: 'qin-punto-sur', city_slug: 'guadalajara' }))
      .toBe('/guadalajara/qin-punto-sur/menu');
  });

  it('el precio se muestra entero sin decimales', () => {
    expect(formatMenuPrice(166)).toBe('$166');
    expect(formatMenuPrice(166.5)).toBe('$166.50');
    expect(formatMenuPrice('abc')).toBe('');
  });
});

describe('MenuCarousel: contrato del componente', () => {
  const src = read('../components/home/MenuCarousel.jsx');
  const lib = read('../lib/menuCarousel.js');

  it('rota solo cada 5 s y se pausa al interactuar', () => {
    expect(lib).toContain('MENU_CAROUSEL_AUTOPLAY_MS = 5000');
    expect(src).toContain('MENU_CAROUSEL_AUTOPLAY_MS');
    expect(src).toContain('setInterval');
    // La pausa vive en el efecto y se activa al deslizar y al tocar un punto.
    expect(src).toContain('if (count <= 1 || paused) return;');
    expect(src).toContain('setPaused(true)');
  });

  it('se desliza con el dedo y tiene puntos', () => {
    expect(src).toContain('onTouchStart');
    expect(src).toContain('onTouchEnd');
    expect(src).toContain('MENU_CAROUSEL_SWIPE_MIN_PX');
    expect(src).toContain('onDot');
    expect(src).toContain('aria-current');
  });

  it('toda la tarjeta abre el menú directo', () => {
    expect(src).toContain('navigate(item.url)');
    expect(src).toContain('role="button"');
    expect(lib).toContain('/${slug}/menu');
  });

  it('sin menús en la ciudad no se muestra nada', () => {
    expect(src).toContain('if (count === 0) return null;');
  });

  it('mientras carga reserva el hueco para que nada salte', () => {
    expect(src).toContain('minPrices === null');
    expect(src).toContain('<Sk w="100%" h={128}');
  });

  it('la consulta es UNA sola, ligera y en ocioso (no oleada nueva)', () => {
    expect(lib).toContain('store_products.limit=1');
    expect(lib).toContain('minPricesPromise');
    expect(src).toContain('requestIdleCallback');
    expect(src).not.toContain('loadData()');
  });

  it('el diseño A2: foto a la izquierda, texto a la derecha, «desde» y botón', () => {
    expect(src).toContain('width: "42%"');
    expect(src).toContain('menu_carousel_desde');
    expect(src).toContain('detalle_ver_menu_min');
    expect(src).toContain('#f59e0b');
  });
});

describe('HomeView: carrusel de menús debajo del buscador', () => {
  const src = read('../views/HomeView.jsx');

  it('monta el carrusel tras el BannerSlider y antes de Próximos eventos', () => {
    expect(src).toContain('import MenuCarousel from "../components/home/MenuCarousel.jsx";');
    expect(src).toContain('<MenuCarousel T={T}');
    const bannerAt = src.indexOf('<BannerSlider');
    const menuAt = src.indexOf('<MenuCarousel');
    const eventsAt = src.indexOf('<HomeEvents');
    expect(menuAt).toBeGreaterThan(bannerAt);
    expect(menuAt).toBeLessThan(eventsAt);
  });

  it('solo en el inicio sin búsqueda y en Explorar', () => {
    const at = src.indexOf('<MenuCarousel');
    const before = src.slice(Math.max(0, at - 200), at);
    expect(before).toContain('!search && activeCat === "explorar"');
  });
});

describe('i18n: claves del carrusel de menús', () => {
  it('«desde» y el título existen en español e inglés', () => {
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    expect(es).toContain('"menu_carousel_desde": "desde"');
    expect(en).toContain('"menu_carousel_desde": "from"');
    expect(es).toContain('"menu_carousel_titulo": "Menús para pedir"');
    expect(en).toContain('"menu_carousel_titulo": "Menus to order"');
  });
});
