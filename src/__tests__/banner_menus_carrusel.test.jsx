import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  priceRangeByBusiness,
  menuBusinessesForCity,
  menuUrlForBusiness,
  formatMenuPrice,
  isDrinkCategoryName,
  shuffleMenuItems,
  reorderMenuItemsByIds,
  createMenuCarouselAutoplay,
  MENU_CAROUSEL_AUTOPLAY_MS,
  MENU_CAROUSEL_RESUME_MS,
} from '../lib/menuCarousel.js';

// Carrusel de menús del inicio (10 dic 2026, Jonathan, opción A2
// «Compacto dividido»): tarjeta con foto a la izquierda y texto a la
// derecha; toda la tarjeta abre el menú directo (/:city/:slug/menu).
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

const pool = [
  { id: 'a', name: 'Qin Oriental Food Punto Sur', slug: 'guadalajara-qin-punto-sur', city_slug: 'guadalajara', status: 'approved', plan: 'fideliza', category: 'restaurantes', subcategory: 'Comida oriental', photos: [{ url: 'https://x/qin.webp' }], rating: 4.5, review_count: 10 },
  { id: 'b', name: 'Tía Martina Tlaquepaque', slug: 'tlaquepaque-tia-martina-tlaquepaque', city_slug: 'tlaquepaque', status: 'approved', plan: 'pro', category: 'restaurantes', subcategory: '', photos: [], logo_url: 'https://x/tia.jpg', rating: 4.8, review_count: 6 },
  { id: 'c', name: 'Cerrado Sin Menú', slug: 'guadalajara-cerrado', city_slug: 'guadalajara', status: 'approved', plan: 'elite', category: 'restaurantes', photos: [], rating: 5, review_count: 99 },
  { id: 'd', name: 'Borrador', slug: 'guadalajara-borrador', city_slug: 'guadalajara', status: 'draft', plan: 'fideliza', category: 'restaurantes', photos: [], rating: 5, review_count: 99 },
];

describe('menuCarousel: rango de precios por negocio', () => {
  it('toma el mínimo y el máximo entre las categorías del negocio', () => {
    const map = priceRangeByBusiness([
      { business_id: 'a', cheapest: [{ price: 166 }], priciest: [{ price: 166 }] },
      { business_id: 'a', cheapest: [{ price: 255 }], priciest: [{ price: 255 }] },
      { business_id: 'a', cheapest: [{ price: 205 }], priciest: [{ price: 205 }] },
    ]);
    expect(map.get('a')).toEqual({ min: 166, max: 255 });
  });

  it('ignora precios 0, nulos y categorías sin productos', () => {
    const map = priceRangeByBusiness([
      { business_id: 'a', cheapest: [{ price: 0 }], priciest: [{ price: 0 }] },
      { business_id: 'a', cheapest: [{ price: null }], priciest: [{ price: null }] },
      { business_id: 'a', cheapest: [], priciest: [] },
      { business_id: 'b', cheapest: [{ price: 119 }], priciest: [{ price: 119 }] },
    ]);
    expect(map.has('a')).toBe(false);
    expect(map.get('b')).toEqual({ min: 119, max: 119 });
  });

  it('sin filas devuelve un Map vacío', () => {
    expect(priceRangeByBusiness([]).size).toBe(0);
    expect(priceRangeByBusiness(null).size).toBe(0);
  });
});

describe('menuCarousel: solo menús de la ciudad activa', () => {
  const prices = new Map([['a', { min: 166, max: 255 }], ['b', { min: 119, max: 178 }], ['c', { min: 50, max: 90 }], ['d', { min: 10, max: 20 }]]);

  it('solo aprobados de la ciudad activa y con rango de precios', () => {
    const items = menuBusinessesForCity(pool, prices, 'guadalajara');
    // 'a' y 'c' son de Guadalajara y aprobados; 'b' es de otra ciudad y
    // 'd' es borrador: quedan fuera.
    expect(items.map((i) => i.id)).toEqual(['c', 'a']);
    expect(items.map((i) => i.id)).not.toContain('b');
    expect(items.map((i) => i.id)).not.toContain('d');
  });

  it('sin rango de precios el negocio no entra (no hay precios que mostrar)', () => {
    const items = menuBusinessesForCity(pool, new Map([['a', { min: 166, max: 255 }]]), 'guadalajara');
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
    expect(items[0].maxPrice).toBe(178);
  });
});

describe('menuCarousel: solo planes con menú activo (10 dic 2026)', () => {
  // Filas REALES de base (Tepic): El Rincón del aguachile y Humo
  // Parrilla tenían categorías cargadas pero plan `free` y salían en el
  // carrusel, pero al tocarlos abría «Menú no disponible» (MenuView
  // solo carga el menú con plan de pago). De los 32 negocios con filas
  // en store_categories, 9 son `free`, todos en Tepic.
  const rincon = { id: 'ee3d0527-52eb-4ae5-ac8d-5b56612f2afe', name: 'El Rincón del aguachile', slug: 'tepic-el-rincon-del-aguachile', city_slug: 'tepic', status: 'approved', plan: 'free', category: 'restaurantes', subcategory: 'Mariscos', photos: [{ url: 'https://x/rincon.webp' }], rating: 5.0, review_count: 1 };
  const humo = { id: '2be62012-466e-40b8-96fb-b7bdb267f5f8', name: 'Humo Parrilla', slug: 'tepic-humo-parrilla', city_slug: 'tepic', status: 'approved', plan: 'free', category: 'restaurantes', subcategory: 'Carnes y Parrilla', photos: [{ url: 'https://x/humo.webp' }], rating: 5.0, review_count: 1 };
  const akami = { id: 'akami', name: 'Akami Sushi', slug: 'tepic-akami-sushi', city_slug: 'tepic', status: 'approved', plan: 'fideliza', category: 'restaurantes', subcategory: 'Sushi', photos: [{ url: 'https://x/akami.webp' }], rating: 5.0, review_count: 10 };

  it('un `free` con categorías cargadas NO entra, aunque tenga rango de precios', () => {
    const prices = new Map([[rincon.id, { min: 30, max: 120 }], [humo.id, { min: 45, max: 200 }], [akami.id, { min: 50, max: 180 }]]);
    const items = menuBusinessesForCity([rincon, humo, akami], prices, 'tepic');
    expect(items.map((i) => i.id)).toEqual(['akami']);
  });

  it('el plan `menu` (Solo Menú QR privado) tampoco entra: MenuView no lo sirve en la ruta pública', () => {
    const soloQr = { ...akami, id: 'qr', plan: 'menu' };
    const items = menuBusinessesForCity([soloQr], new Map([['qr', { min: 50, max: 90 }]]), 'tepic');
    expect(items).toHaveLength(0);
  });

  it('los planes de pago entran, incluida la clave vieja `premium`', () => {
    const legacy = { ...akami, id: 'legacy', plan: 'premium' };
    const pro = { ...akami, id: 'pro', plan: 'pro' };
    const elite = { ...akami, id: 'elite', plan: 'elite' };
    const items = menuBusinessesForCity([legacy, pro, elite], new Map([['legacy', { min: 50, max: 90 }], ['pro', { min: 50, max: 90 }], ['elite', { min: 50, max: 90 }]]), 'tepic');
    expect(items.map((i) => i.id).sort()).toEqual(['elite', 'legacy', 'pro']);
  });

  it('sin plan (fila vieja del pool) no entra: no se puede saber si el menú está activo', () => {
    const sinPlan = { ...akami, id: 'sin-plan' };
    delete sinPlan.plan;
    const items = menuBusinessesForCity([sinPlan], new Map([['sin-plan', { min: 50, max: 90 }]]), 'tepic');
    expect(items).toHaveLength(0);
  });
});

describe('menuCarousel: autoplay con reanudación (10 dic 2026)', () => {
  // El controlador vive en el lib sin React para probarlo con
  // temporizadores falsos (el repo no tiene jsdom/Testing Library).
  // Bug reportado: tras deslizar, el autoplay se pausaba PARA SIEMPRE
  // en esa visita y el carrusel «no tenía movimiento automático».
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('avanza solo cada 5 s sin tocarlo', () => {
    expect(MENU_CAROUSEL_AUTOPLAY_MS).toBe(5000);
    const onTick = vi.fn();
    const ctrl = createMenuCarouselAutoplay({ onTick });
    ctrl.start();
    expect(onTick).not.toHaveBeenCalled();
    vi.advanceTimersByTime(5000);
    expect(onTick).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5000);
    expect(onTick).toHaveBeenCalledTimes(2);
    ctrl.stop();
  });

  it('al pausar deja de avanzar y reanuda solo tras 8 s sin tocarlo', () => {
    expect(MENU_CAROUSEL_RESUME_MS).toBe(8000);
    const onTick = vi.fn();
    const ctrl = createMenuCarouselAutoplay({ onTick });
    ctrl.start();
    vi.advanceTimersByTime(5000);
    expect(onTick).toHaveBeenCalledTimes(1);
    ctrl.pause();
    expect(ctrl.isPaused()).toBe(true);
    vi.advanceTimersByTime(7000);
    expect(onTick).toHaveBeenCalledTimes(1);
    expect(ctrl.isPaused()).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(ctrl.isPaused()).toBe(false);
    expect(onTick).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5000);
    expect(onTick).toHaveBeenCalledTimes(2);
    ctrl.stop();
  });

  it('si se vuelve a tocar antes de reanudar, el temporizador reinicia', () => {
    const onTick = vi.fn();
    const ctrl = createMenuCarouselAutoplay({ onTick });
    ctrl.start();
    ctrl.pause();
    vi.advanceTimersByTime(7000);
    ctrl.pause();
    vi.advanceTimersByTime(7000);
    expect(ctrl.isPaused()).toBe(true);
    expect(onTick).toHaveBeenCalledTimes(0);
    vi.advanceTimersByTime(1000);
    expect(ctrl.isPaused()).toBe(false);
    ctrl.stop();
  });

  it('stop cancela avance y reanudación; reset reanuda aunque estuviera pausado', () => {
    const onTick = vi.fn();
    const ctrl = createMenuCarouselAutoplay({ onTick });
    ctrl.start();
    ctrl.pause();
    ctrl.stop();
    vi.advanceTimersByTime(30000);
    expect(onTick).toHaveBeenCalledTimes(0);
    expect(ctrl.isPaused()).toBe(true);
    ctrl.start();
    ctrl.pause();
    ctrl.reset();
    expect(ctrl.isPaused()).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(onTick).toHaveBeenCalledTimes(1);
    ctrl.stop();
  });
});

describe('menuCarousel: nombre real del pool (bug 10 dic 2026)', () => {
  // Fila REAL de base (Campomar Punto Sur, Guadalajara): en la captura
  // de Jonathan el slide mostraba foto, «Guadalajara · Mariscos»,
  // «desde $40» y el botón, pero NO el nombre. El dato sí llegaba
  // (verificado en base y en el DOM en vivo: el texto estaba ahí con
  // scrollHeight 19 y altura 0,4 px): era el layout, no el dato.
  const campomar = { id: '02cba743-a1c6-49ea-a32b-8136e3c892b9', name: 'Campomar Punto Sur', slug: 'guadalajara-campomar-punto-sur', city_slug: 'guadalajara', status: 'approved', plan: 'fideliza', category: 'restaurantes', subcategory: 'Mariscos', photos: [{ url: 'https://x/campomar.webp' }], rating: 5.0, review_count: 1 };

  it('el nombre del pool llega al item del carrusel', () => {
    const items = menuBusinessesForCity([campomar], new Map([[campomar.id, { min: 40, max: 335 }]]), 'guadalajara');
    expect(items).toHaveLength(1);
    expect(items[0].name).toBe('Campomar Punto Sur');
    expect(items[0].cuisine).toBe('Mariscos');
    expect(items[0].minPrice).toBe(40);
    expect(items[0].maxPrice).toBe(335);
  });
});

describe('menuCarousel: rango sin bebidas (10 dic 2026)', () => {
  it('una bebida barata no fija el mínimo: manda la comida', () => {
    const map = priceRangeByBusiness([
      { business_id: 'a', name: 'BEBIDAS', cheapest: [{ price: 30 }], priciest: [{ price: 30 }] },
      { business_id: 'a', name: 'TACOS', cheapest: [{ price: 55 }], priciest: [{ price: 55 }] },
      { business_id: 'a', name: 'REFRESCOS', cheapest: [{ price: 25 }], priciest: [{ price: 25 }] },
    ]);
    expect(map.get('a')).toEqual({ min: 55, max: 55 });
  });

  it('Campomar real: el $40 era comida (OTROS: aguacate / sopa de arroz), no bebida', () => {
    const map = priceRangeByBusiness([
      { business_id: 'campomar', name: 'CAFÉ', cheapest: [{ price: 44 }], priciest: [{ price: 44 }] },
      { business_id: 'campomar', name: 'OTROS', cheapest: [{ price: 40 }], priciest: [{ price: 40 }] },
      { business_id: 'campomar', name: 'TACOS', cheapest: [{ price: 55 }], priciest: [{ price: 55 }] },
    ]);
    expect(map.get('campomar')).toEqual({ min: 40, max: 55 });
  });

  it('solo bebidas con precio: el negocio no entra al carrusel', () => {
    const map = priceRangeByBusiness([
      { business_id: 'solo-bebidas', name: 'CERVEZA', cheapest: [{ price: 25 }], priciest: [{ price: 25 }] },
      { business_id: 'solo-bebidas', name: 'VINOS', cheapest: [{ price: 90 }], priciest: [{ price: 90 }] },
    ]);
    expect(map.has('solo-bebidas')).toBe(false);
  });

  it('las mezcladas se excluyen enteras («Postres & Bebidas», «SOPAS Y COCTELES»)', () => {
    const map = priceRangeByBusiness([
      { business_id: 'a', name: 'Postres & Bebidas', cheapest: [{ price: 20 }], priciest: [{ price: 20 }] },
      { business_id: 'a', name: 'SOPAS Y COCTELES', cheapest: [{ price: 35 }], priciest: [{ price: 35 }] },
      { business_id: 'a', name: 'ENTRADAS', cheapest: [{ price: 80 }], priciest: [{ price: 80 }] },
    ]);
    expect(map.get('a')).toEqual({ min: 80, max: 80 });
  });

  it('isDrinkCategoryName: por palabra, no por subcadena', () => {
    // Bebidas (nombres reales de store_categories).
    for (const n of ['BEBIDAS', 'Bebidas sin alcohol', 'CERVEZA', 'CERVEZA - MIXOLOGÍA', 'TÉ', 'TÉ DE SELECCIÓN GOURMET', 'MÉTODOS', 'CHOCOLATES', 'PARA REFRESCARTE', 'VINO TINTO', 'VINOS DE POSTRE', 'CAFÉ', 'JUGOS SALUDABLES', 'CUBETAS', 'VAMPIROS', 'MEDIAS BOTELLAS', 'LATTES DE SABOR']) {
      expect(isDrinkCategoryName(n)).toBe(true);
    }
    // Comida: «AGUACHILE» no cae por «aguas»; «TACOS» no cae por «té».
    for (const n of ['TACOS', 'AGUACHILE', 'AGUACHILES (300 g)', 'LITROS', 'FRESH & LIGHT', 'LO FRESCO', 'ENTRADAS', 'OTROS', 'PASTAS', 'POSTRES']) {
      expect(isDrinkCategoryName(n)).toBe(false);
    }
  });
});

describe('menuCarousel: orden aleatorio al inicio (10 dic 2026)', () => {
  // Jonathan: «quiero que siempre aparezca un menú diferente al
  // inicio, que sea aleatorio». Sin barajar, el carrusel siempre abría
  // con el mejor calificado (en Tepic, Carrito La Paz Tostadas de Atún).
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const items = ids.map((id) => ({ id, name: id }));

  it('baraja sin perder ni duplicar ningún menú y sin tocar el arreglo original', () => {
    const shuffled = shuffleMenuItems(items);
    expect([...shuffled.map((i) => i.id)].sort()).toEqual(ids);
    expect(shuffled).not.toBe(items);
    expect(items.map((i) => i.id)).toEqual(ids);
  });

  it('con un solo menú no hay nada que barajar; vacío devuelve vacío', () => {
    expect(shuffleMenuItems([{ id: 'a' }]).map((i) => i.id)).toEqual(['a']);
    expect(shuffleMenuItems([])).toEqual([]);
    expect(shuffleMenuItems(null)).toEqual([]);
  });

  it('Fisher-Yates determinista con una fuente fija: cada paso intercambia i con j', () => {
    // random = 0 siempre: j = 0 en cada paso (i = 3, 2, 1).
    // [a,b,c,d] → [d,b,c,a] → [c,b,d,a] → [b,c,d,a].
    expect(shuffleMenuItems(items.slice(0, 4), () => 0).map((i) => i.id))
      .toEqual(['b', 'c', 'd', 'a']);
  });

  it('el primer slide varía entre montajes (semillas distintas, PRNG determinista)', () => {
    // mulberry32: PRNG con semilla, para que la prueba no dependa de
    // Math.random. Con 20 semillas distintas, el primer menú no puede
    // ser siempre el mismo.
    const mulberry32 = (seed) => {
      let a = seed;
      return () => {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    };
    const firsts = new Set();
    for (let seed = 1; seed <= 20; seed++) {
      firsts.add(shuffleMenuItems(items, mulberry32(seed))[0].id);
    }
    expect(firsts.size).toBeGreaterThanOrEqual(4);
  });

  it('reorderMenuItemsByIds aplica el orden guardado; lo nuevo va al final sin reordenar', () => {
    const ordered = reorderMenuItemsByIds(items, ['h', 'c', 'a']);
    expect(ordered.map((i) => i.id)).toEqual(['h', 'c', 'a', 'b', 'd', 'e', 'f', 'g']);
  });

  it('reorderMenuItemsByIds ignora ids que ya no están y no duplica', () => {
    const ordered = reorderMenuItemsByIds(items.slice(0, 3), ['c', 'zzz', 'a']);
    expect(ordered.map((i) => i.id)).toEqual(['c', 'a', 'b']);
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

  it('rota solo cada 5 s, se pausa al interactuar y se REANUDA tras 8 s sin tocarlo', () => {
    expect(lib).toContain('MENU_CAROUSEL_AUTOPLAY_MS = 5000');
    expect(lib).toContain('MENU_CAROUSEL_RESUME_MS = 8000');
    expect(lib).toContain('createMenuCarouselAutoplay');
    expect(src).toContain('createMenuCarouselAutoplay');
    expect(src).toContain('pauseAutoplay');
    // 10 dic 2026: la pausa era para siempre en esa visita
    // («al interactuar se pausa y ya no gira solo»): el latch viejo
    // no debe existir.
    expect(src).not.toContain('setPaused(true)');
    expect(src).not.toContain('ya no gira solo');
    expect(src).toContain('autoplayRef');
    expect(src).toContain('.reset()');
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
    // Y si la ciudad se recuerda sin menús, ni siquiera se reserva.
    expect(src).toContain('cityMemory: rememberedCity');
  });

  it('mientras carga reserva el hueco exacto para que nada salte', () => {
    // 11 dic 2026: la reserva ya no depende solo de los precios —
    // con caché del día pero sin pool de la ciudad también se
    // reserva (en blanco, sin esqueleto), y la altura incluye la
    // fila de puntos. Ver carrusel_espacio_reservado.test.jsx.
    expect(src).toContain('menuCarouselPlaceholder({');
    expect(src).toContain('MenuCarouselPlaceholder');
    expect(src).toContain('MENU_CAROUSEL_BLOCK_HEIGHT');
  });

  it('la consulta es ligera, paginada y se pide al montar (sin espera a ocioso)', () => {
    expect(lib).toContain('cheapest.limit=1');
    expect(lib).toContain('priciest.limit=1');
    expect(lib).toContain('priceRangesPromise');
    // 11 dic 2026: store_categories pasó de 1.000 filas (tope de
    // PostgREST) y los negocios cargados después quedaban fuera del
    // carrusel; la consulta pagina con limit/offset (ver
    // carrusel_menus_paginacion.test.jsx).
    expect(lib).toContain('fetchAllMenuPriceRows');
    expect(src).toContain('loadMenuPriceRanges()');
    // 10 dic 2026: requestIdleCallback (hasta 3 s) dejaba el esqueleto
    // gris segundos; ahora se pide al montar.
    expect(src).not.toContain('requestIdleCallback');
    expect(src).not.toContain('loadData()');
  });

  it('precarga las fotos del slide actual Y del siguiente, en los dos anchos del srcset', () => {
    // 10 dic 2026: antes solo se precargaba la primera en 400w, pero
    // con el srcset el navegador pide el candidato de 800w en teléfonos
    // 3x y esa transformación en frío tarda ~1,4 s (medido).
    expect(src).toContain('new Image()');
    expect(src).toContain('displayItems[safeIdx]');
    expect(src).toContain('(safeIdx + 1) % count');
    expect(src).toContain('for (const w of SRCSET_CARD)');
    expect(src).toContain('getThumbUrl(it.photo, w)');
    expect(src).not.toContain('items[0]');
  });

  it('detrás de la foto hay un placeholder gris/oscuro, nunca el blanco de la tarjeta', () => {
    // 10 dic 2026, Jonathan: en Humo Parrilla el área de la foto se
    // veía en blanco mientras cargaba (el <img> es transparente hasta
    // que llega y detrás solo estaba la tarjeta). El contenedor de la
    // foto lleva fondo propio en ambos modos.
    expect(src).toContain('background: dark ? "#232326" : "#d9dee6"');
    // La foto llena el contenedor; sin foto se usa el mismo fondo.
    expect(src).toContain('width: "100%", height: "100%", objectFit: "cover"');
  });

  it('el diseño A2: foto a la izquierda (~58%), texto a la derecha, rango y botón', () => {
    expect(src).toContain('width: "58%"');
    expect(src).toContain('height: MENU_CAROUSEL_CARD_HEIGHT');
    expect(src).toContain('formatMenuPriceRangeWithCurrency(item.minPrice, item.maxPrice');
    expect(src).toContain('detalle_ver_menu_min');
    expect(src).toContain('#f59e0b');
  });

  it('el nombre no vuelve a colapsar (bug 10 dic 2026: altura 0,4 px en vivo)', () => {
    // Causa: `:root` fija `font: 16px/145%` en móvil (23,2 px heredados)
    // y la columna flex encogió 18 px; el nombre era el único hijo que
    // podía encoger (overflow hidden ⇒ min-height auto = 0).
    // Arreglo: interlineado explícito en cada fila + flexShrink 0 en el
    // nombre, y texto a la izquierda (el #root lo centra todo).
    expect(src).toContain('flexShrink: 0');
    expect(src).toContain('lineHeight: 1.3');
    expect(src).toContain('textAlign: "left"');
    expect(src).toContain('{item.name}');
  });

  it('el orden inicial es aleatorio y queda fijo durante la visita (10 dic 2026)', () => {
    // Jonathan: «siempre aparezca un menú diferente al inicio, que
    // sea aleatorio». El orden se baraja al montar y al cambiar de
    // ciudad (Fisher-Yates en el lib) y se guarda por ciudad: un
    // re-render o un refresco de datos NO reordena las tarjetas bajo
    // el dedo. El slide, los puntos y la precarga usan el orden
    // barajado (displayItems), no el canónico por rating.
    expect(lib).toContain('shuffleMenuItems');
    expect(lib).toContain('reorderMenuItemsByIds');
    expect(src).toContain('shuffleMenuItems');
    expect(src).toContain('reorderMenuItemsByIds');
    expect(src).toContain('displayItems');
    // La barajada solo ocurre al montar/cambiar de ciudad (patrón
    // «ajustar el estado durante el render»): si la ciudad no cambió,
    // el orden guardado se conserva.
    expect(src).toContain('if (shuffledCity !== activeCity && count > 0) {');
    expect(src).toContain('setShuffledIds(shuffleMenuItems(items)');
    expect(src).toContain('const item = displayItems[safeIdx];');
    expect(src).toContain('{displayItems.map((it, i) => (');
    expect(src).toContain('displayItems[safeIdx]');
    // El orden canónico por rating sigue existiendo en el lib (es la
    // entrada de la barajada), pero el componente nunca lo muestra
    // directo: no hay `items[safeIdx]` ni `items.map` en el render.
    expect(src).not.toContain('const item = items[safeIdx];');
    expect(src).not.toContain('{items.map((it, i) => (');
  });

  it('la tarjeta NO muestra el nombre de la ciudad, solo la cocina', () => {
    // 10 dic 2026, Jonathan: la línea era «Guadalajara · Mariscos»;
    // ahora es solo «Mariscos» y si no hay cocina la línea no sale.
    expect(src).not.toContain('cityName');
    expect(src).toContain('{item.cuisine}');
    expect(src).toContain('item.cuisine ? (');
  });
});

describe('HomeView: carrusel de menús debajo del buscador', () => {
  const src = read('../views/HomeView.jsx');

  it('monta el carrusel tras el BannerSlider y antes de Próximos eventos', () => {
    expect(src).toContain('import MenuCarousel from "../components/home/MenuCarousel.jsx";');
    expect(src).toContain('<MenuCarousel T={T}');
    // 10 dic 2026: la ciudad ya no se muestra en la tarjeta.
    expect(src).not.toContain('<MenuCarousel T={T} cityName');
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
  it('el título existe en español e inglés y la clave «desde» ya no se usa', () => {
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    expect(es).not.toContain('menu_carousel_desde');
    expect(en).not.toContain('menu_carousel_desde');
    expect(es).toContain('"menu_carousel_titulo": "Menús para pedir"');
    expect(en).toContain('"menu_carousel_titulo": "Menus to order"');
  });
});
