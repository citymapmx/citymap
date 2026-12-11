import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

vi.mock('../hooks/useCart.js', () => ({
  useCart: (sel) => {

    const s = {    items: [],
    isOpen: false,
    setIsOpen: vi.fn(),
    addItem: vi.fn(),
    removeItem: vi.fn(),
    updateQuantity: vi.fn(),
    clearCart: vi.fn(),
    getCartTotal: () => 0,
  };

    return typeof sel === 'function' ? sel(s) : s;

  },
  calculateItemTotal: () => 0,
}));
vi.mock('../store/useUIStore.js', () => ({
  useUIStore: (sel) => {
    const s = { dark: false };
    return typeof sel === 'function' ? sel(s) : s;
  },
}));
vi.mock('../store/useDataStore.js', () => ({
  useDataStore: (sel) => {
    const s = { globalFavCounts: {} };
    return typeof sel === 'function' ? sel(s) : s;
  },
}));
vi.mock('../store/useAuthStore.js', () => ({
  useAuthStore: (sel) => { const s = { user: null, setShowAuth: vi.fn() }; return typeof sel === 'function' ? sel(s) : s; },
}));
vi.mock('../lib/supabase.js', () => ({ sb: { get: vi.fn() } }));

import BusinessStore from '../components/store/BusinessStore.jsx';
import { saveMenuIntent, resolveMenuIntent } from '../lib/menuIntent.js';
import { MENU_PLANS } from '../lib/antojos.js';

// Menú de solo lectura para Presencia (pro, dic 2026, pedido de
// Jonathan): el plan Presencia tiene el menú para consultar, sin
// poder hacer pedidos — igual que «Estoy en el local» de Campomar
// Andares (logo, nombre con palomita, «¡Qué bueno tenerte aquí!»,
// buscador, pestañas y platillos con precio, sin carrito ni botones
// de pedido). Al darle clic a VER MENÚ en la ficha, el menú abre
// DIRECTO en solo lectura, sin preguntar «Estoy en el local» o
// «Para llevar / Domicilio». Entrar directo por la URL /menu del
// negocio pro (incluso con ?intent=delivery o con delivery guardado
// en este dispositivo) también abre en solo lectura. Ventas y
// Fideliza siguen pidiendo normal; el plan gratuito sigue sin menú.

// Negocio real con plan pro (Guadalajara): La Docena Sao Paulo.
const laDocena = {
  id: '5e740dbb-6297-4ff1-8c8b-6ed8b21ddd47',
  name: 'La Docena Sao Paulo',
  slug: 'guadalajara-la-docena-sao-paulo',
  city_slug: 'guadalajara',
  type: 'Restaurantes',
  plan: 'pro',
  menu_style: null,
  logo_url: 'https://example.supabase.co/logo.jpg',
  banner_url: null,
  schedule: {
    dom: '11:00am - 10:00pm', lun: '11:00am - 10:00pm', mar: '11:00am - 10:00pm',
    mie: '11:00am - 10:00pm', jue: '11:00am - 10:00pm', vie: '11:00am - 10:00pm',
    sab: '11:00am - 10:00pm',
  },
  timezone: 'America/Mazatlan',
};
const categories = [
  {
    id: 'c1', name: 'ENTRADAS', sort_order: 1, available_from: null, available_to: null,
    store_products: [
      {
        id: 'p1', name: 'Tostada de Atún', description: 'Atún fresco', price: 120,
        image_url: null, is_available: true, sort_order: 1, category_id: 'c1',
        promotion: { enabled: true, sale_price: 95 },
      },
    ],
  },
  {
    id: 'c2', name: 'LO FRESCO', sort_order: 2, available_from: null, available_to: null,
    store_products: [
      {
        id: 'p2', name: 'Ceviche Verde', description: 'Pesca del día', price: 180,
        image_url: null, is_available: true, sort_order: 1, category_id: 'c2',
      },
    ],
  },
];
const T = {
  bg: '#FFFFFF', border: '#E4E4E7', text: '#18181B', sub: '#71717A',
  surface: '#F4F4F5', white: '#FFFFFF', green: '#16A34A', dark: false,
};
// El + del producto es el icono «plus» (dos líneas SVG en cruz).
const PLUS_SVG = 'x1="12" y1="5" x2="12" y2="19"';

const renderStore = (business, props = {}) => renderToStaticMarkup(
  <MemoryRouter>
    <BusinessStore business={business} T={T} isElite inline initialCategories={categories} {...props} />
  </MemoryRouter>,
);

// localStorage en memoria (vitest corre en node, sin localStorage).
const saved = new Map();
const localStorageStub = {
  getItem: (k) => (saved.has(k) ? saved.get(k) : null),
  setItem: (k, v) => saved.set(k, String(v)),
  removeItem: (k) => saved.delete(k),
  clear: () => saved.clear(),
};

describe('Presencia: menú de solo lectura', () => {
  beforeEach(() => {
    saved.clear();
    vi.stubGlobal('localStorage', localStorageStub);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('la ficha muestra VER MENÚ para pro (portón PERFIL-M1)', () => {
    const detail = read('../views/DetailView.jsx');
    // La consulta hasMenu ya se habilita para pro…
    expect(detail).toContain('["pro", "premium", "elite", "fideliza"].includes(selected?.plan)');
    // …la fila de botones se muestra…
    expect(detail).toContain('(["pro", "premium", "elite", "fideliza"].includes(business.plan) && hasMenu)');
    // …y el botón VER MENÚ se pinta.
    expect(detail).toContain('["pro", "premium", "elite", "fideliza"].includes(business.plan) && hasMenu');
  });

  it('VER MENÚ en pro abre DIRECTO en solo lectura, sin el modal de intención', () => {
    const detail = read('../views/DetailView.jsx');
    expect(detail).toContain("if (business.plan === 'pro' || !businessHasWhatsApp(business))");
    expect(detail).toContain('navigate(`${menuUrl}?intent=local`)');
    // El modal de «¿Cómo nos visitas hoy?» ya no es el camino para pro:
    // la rama de pro navega directo, sin tocar setShowIntentModal.
    const clickBlock = detail.slice(detail.indexOf("if (business.plan === 'pro' || !businessHasWhatsApp(business))"));
    const proBranch = clickBlock.slice(0, clickBlock.indexOf('} else if(isCatalog)'));
    expect(proBranch).toContain('?intent=local');
    expect(proBranch).not.toContain('setShowIntentModal');
  });

  it('resolveMenuIntent fuerza local para pro aunque pida delivery', () => {
    // ?intent=delivery explícito…
    expect(resolveMenuIntent({ isCatalog: false, initialIntent: 'delivery', saved: null, forceLocal: true })).toBe('local');
    // …delivery guardado en este dispositivo…
    expect(resolveMenuIntent({ isCatalog: false, initialIntent: null, saved: 'delivery', forceLocal: true })).toBe('local');
    // …y sin forceLocal el delivery sigue mandando (elite/fideliza).
    expect(resolveMenuIntent({ isCatalog: false, initialIntent: 'delivery', saved: null })).toBe('delivery');
    expect(resolveMenuIntent({ isCatalog: false, initialIntent: null, saved: 'delivery' })).toBe('delivery');
    expect(resolveMenuIntent({ isCatalog: false, initialIntent: null, saved: null })).toBe('delivery');
  });

  it('BusinessStore fuerza local cuando el negocio es pro', () => {
    const store = read('../components/store/BusinessStore.jsx');
    expect(store).toContain("forceLocal: business?.plan === 'pro' || !hasWhatsApp");
  });

  it('el menú de un negocio pro se ve como «Estoy en el local» aunque pida delivery', () => {
    saveMenuIntent(laDocena.id, 'delivery');
    const html = renderStore(laDocena, { initialIntent: 'delivery' });
    expect(html).toContain('La Docena Sao Paulo');
    expect(html).toContain('¡Qué bueno tenerte aquí!');
    expect(html).toContain('Buscar en el menú');
    expect(html).toContain('Todos');
    expect(html).toContain('ENTRADAS');
    expect(html).toContain('LO FRESCO');
    expect(html).toContain('Tostada de Atún');
    expect(html).toContain('$120');
    // Sin botones de pedido: ni + en el platillo ni «Agregar promoción».
    expect(html).not.toContain(PLUS_SVG);
    expect(html).not.toContain('Agregar promoción');
    expect(html).toContain('Ver promoción');
    // Sin selector de modo dentro del menú.
    expect(html).not.toContain('En el local');
    expect(html).not.toContain('Para llevar / Domicilio');
  });

  it('el menú de un negocio pro es local también sin intención explícita ni guardada', () => {
    const html = renderStore(laDocena);
    expect(html).toContain('¡Qué bueno tenerte aquí!');
    expect(html).not.toContain(PLUS_SVG);
  });

  it('control: un negocio elite con delivery sigue pidiendo normal', () => {
    const elite = { ...laDocena, id: 'elite-1', name: 'Campomar Andares', slug: 'zapopan-campomar-andares', city_slug: 'zapopan', plan: 'elite', whatsapp: '3336509223' };
    const html = renderStore(elite, { initialIntent: 'delivery' });
    expect(html).toContain('Campomar Andares');
    expect(html).not.toContain('¡Qué bueno tenerte aquí!');
    expect(html).toContain(PLUS_SVG);
    expect(html).toContain('Agregar promoción');
  });

  it('Antojos y la ruta /menu siguen el mismo portón para pro', () => {
    expect(MENU_PLANS).toContain('pro');
    const menuView = read('../views/MenuView.jsx');
    expect(menuView).toContain("['pro', 'elite', 'fideliza', 'destacado', 'premium'].includes(biz.plan)");
  });
});
