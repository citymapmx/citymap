import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

const cartState = vi.hoisted(() => ({ items: [], businessId: null, isOpen: false }));
vi.mock('../hooks/useCart.js', () => ({
  useCart: (sel) => {

    const s = {    items: cartState.items,
    businessId: cartState.businessId,
    isOpen: cartState.isOpen,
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
    const s = {
      globalFavCounts: {},
      cities: [
        { slug: 'new-york', country_code: 'us' },
        { slug: 'zapopan', country_code: 'mx' },
      ],
    };
    return typeof sel === 'function' ? sel(s) : s;
  },
}));
vi.mock('../store/useAuthStore.js', () => ({
  useAuthStore: (sel) => { const s = { user: null, setShowAuth: vi.fn() }; return typeof sel === 'function' ? sel(s) : s; },
}));
vi.mock('../lib/supabase.js', () => ({ sb: { get: vi.fn() } }));

import BusinessStore from '../components/store/BusinessStore.jsx';
import CartStrip from '../components/store/CartStrip.jsx';
import { businessHasWhatsApp, saveMenuIntent } from '../lib/menuIntent.js';
import { formatMenuPriceWithCurrency, menuBusinessesForCity } from '../lib/menuCarousel.js';

// Menú visor sin WhatsApp (11 dic 2026, Jonathan): «Si no tiene
// WhatsApp oculta esa vista de hacer pedido y que abra directo el
// menú como visor». El pedido sale por WhatsApp; sin número usable
// se ven categorías, platillos y precios, pero no botones de
// agregar, carrito, drawer ni el modal previo de intención. Con
// WhatsApp, el pedido completo queda exactamente como hoy.

// Caso real extranjero sin WhatsApp: Katz's Delicatessen (Nueva
// York), menú en USD cargado el 11 dic, teléfono fijo y whatsapp
// nulo en base.
const katz = {
  id: 'katz-1',
  name: "Katz's Delicatessen",
  slug: 'new-york-katz-s-delicatessen',
  city_slug: 'new-york',
  plan: 'fideliza',
  phone: '(212) 254-2246',
  whatsapp: null,
  logo_url: null,
  banner_url: null,
  photos: [{ url: 'https://example.supabase.co/katz.webp', label: 'Foto' }],
  schedule: { lun: '8:00am - 10:00pm' },
  timezone: 'America/New_York',
};
const katzCategories = [
  {
    id: 'kc1', name: 'SANDWICHES', sort_order: 1, available_from: null, available_to: null,
    store_products: [
      {
        id: 'kp1', name: 'Pastrami Sandwich', description: 'Hot pastrami', price: 30.95,
        image_url: null, is_available: true, sort_order: 1, category_id: 'kc1',
        promotion: { enabled: true, sale_price: 27.95 },
      },
    ],
  },
];

// Caso real mexicano con WhatsApp: Campomar Andares (Zapopan), con
// el número ya copiado al campo whatsapp.
const campomar = {
  id: 'campomar-1',
  name: 'Campomar Andares',
  slug: 'zapopan-campomar-andares',
  city_slug: 'zapopan',
  plan: 'fideliza',
  phone: '33 3650 9223',
  whatsapp: '3336509223',
  logo_url: 'https://example.supabase.co/campomar.jpg',
  banner_url: null,
  photos: [{ url: 'https://example.supabase.co/campomar.webp', label: 'Foto' }],
  schedule: { lun: '1:00pm - 10:00pm' },
  timezone: 'America/Mexico_City',
};
const campomarCategories = [
  {
    id: 'cc1', name: 'AGUACHILES', sort_order: 1, available_from: null, available_to: null,
    store_products: [
      {
        id: 'cp1', name: 'Aguachile Verde', description: 'Camarón', price: 335,
        image_url: null, is_available: true, sort_order: 1, category_id: 'cc1',
        promotion: { enabled: true, sale_price: 299 },
      },
    ],
  },
];

const T = {
  bg: '#FFFFFF', border: '#E4E4E7', text: '#18181B', sub: '#71717A',
  surface: '#F4F4F5', white: '#FFFFFF', green: '#16A34A', dark: false,
};
const PLUS_SVG = 'x1="12" y1="5" x2="12" y2="19"';

const renderStore = (business, categories, props = {}) => renderToStaticMarkup(
  <MemoryRouter>
    <BusinessStore business={business} T={T} isElite inline initialCategories={categories} {...props} />
  </MemoryRouter>,
);

const saved = new Map();
const localStorageStub = {
  getItem: (k) => (saved.has(k) ? saved.get(k) : null),
  setItem: (k, v) => saved.set(k, String(v)),
  removeItem: (k) => saved.delete(k),
  clear: () => saved.clear(),
};

describe('Menú visor sin WhatsApp', () => {
  beforeEach(() => {
    saved.clear();
    cartState.items = [];
    cartState.businessId = null;
    cartState.isOpen = false;
    vi.stubGlobal('localStorage', localStorageStub);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('businessHasWhatsApp: nulo, vacío o sin dígitos es sin WhatsApp', () => {
    expect(businessHasWhatsApp({ whatsapp: null })).toBe(false);
    expect(businessHasWhatsApp({ whatsapp: '' })).toBe(false);
    expect(businessHasWhatsApp({ whatsapp: '   ' })).toBe(false);
    expect(businessHasWhatsApp({ whatsapp: 'sin número' })).toBe(false);
    expect(businessHasWhatsApp({})).toBe(false);
    expect(businessHasWhatsApp(null)).toBe(false);
    expect(businessHasWhatsApp({ whatsapp: '3336509223' })).toBe(true);
    expect(businessHasWhatsApp({ whatsapp: '+52 33 3650 9223' })).toBe(true);
  });

  it('Katz sin WhatsApp abre como visor aunque pida delivery o lo tenga guardado', () => {
    saveMenuIntent(katz.id, 'delivery');
    // Carrito viejo guardado: tampoco debe reaparecer en el visor.
    cartState.businessId = katz.id;
    cartState.items = [{ id: 'i1', quantity: 2, unitTotal: 30.95, product: { id: 'kp1', name: 'Pastrami Sandwich' } }];

    const html = renderStore(katz, katzCategories, { initialIntent: 'delivery' });
    // Se ve el menú: negocio, categoría, platillo, precio y leyenda USD.
    expect(html).toContain("Katz&#x27;s Delicatessen");
    expect(html).toContain('SANDWICHES');
    expect(html).toContain('Pastrami Sandwich');
    expect(html).toContain('$30.95'); // precio exacto, sin redondear (auditoría 12 dic)
    expect(html).toContain('Los precios están en dólares (USD) y pueden variar por el tipo de cambio.');
    // Sin UI de pedido.
    expect(html).not.toContain(PLUS_SVG);
    expect(html).not.toContain('Agregar promoción');
    expect(html).toContain('Ver promoción');
    expect(html).not.toContain('Ver carrito');
    expect(html).not.toContain('Tienes productos en tu carrito');
  });

  it('sin WhatsApp, la franja del carrito en la ficha no se pinta ni con carrito viejo', () => {
    cartState.businessId = katz.id;
    cartState.items = [{ id: 'i1', quantity: 1, unitTotal: 30.95, product: { id: 'kp1', name: 'Pastrami Sandwich' } }];
    expect(renderToStaticMarkup(<CartStrip business={katz} T={T} />)).toBe('');
    // Control: con WhatsApp la franja sigue como hoy.
    cartState.businessId = campomar.id;
    const html = renderToStaticMarkup(<CartStrip business={campomar} T={T} />);
    expect(html).toContain('Tienes productos en tu carrito');
  });

  it('la ficha entra directo al visor sin el modal de intención si no hay WhatsApp', () => {
    const detail = read('../views/DetailView.jsx');
    expect(detail).toContain("import { businessHasWhatsApp } from \"../lib/menuIntent.js\"");
    expect(detail).toContain("if (business.plan === 'pro' || !businessHasWhatsApp(business))");
    const clickBlock = detail.slice(detail.indexOf("if (business.plan === 'pro' || !businessHasWhatsApp(business))"));
    const viewerBranch = clickBlock.slice(0, clickBlock.indexOf('} else if(isCatalog)'));
    expect(viewerBranch).toContain('?intent=local');
    expect(viewerBranch).not.toContain('setShowIntentModal');
    // Con WhatsApp y sin ser pro/catálogo, el modal sigue existiendo.
    expect(detail).toContain('else setShowIntentModal(true)');
    // La fila parcial de destacados trae whatsapp: la ficha no debe
    // mandar al visor a un negocio con número por dato ausente.
    const dataStore = read('../store/useDataStore.js');
    expect(dataStore).toContain('schedule,phone,whatsapp,tagline,subcategory,price');
  });

  it('BusinessStore fuerza el visor sin WhatsApp y oculta drawer/toast de pedido', () => {
    const store = read('../components/store/BusinessStore.jsx');
    expect(store).toContain('const hasWhatsApp = businessHasWhatsApp(business)');
    expect(store).toContain("forceLocal: business?.plan === 'pro' || !hasWhatsApp");
    expect(store).toContain('const visibleCartCount = menuIntent === \'local\' ? 0 : cartCount');
    expect(store).toContain("{cartMounted && menuIntent !== 'local' && (");
    expect(store).toContain("{showToast && menuIntent !== 'local' && (");
    // El texto de compartir ya no promete pedido en el visor.
    expect(store).toContain('Consulta el ${storeLabel} digital de ${business.name}');
  });

  it('sin logotipo no se pinta el círculo vacío; con logotipo sí', () => {
    const sinLogo = renderStore(katz, katzCategories);
    expect(sinLogo).not.toContain('alt="Logo"');
    const conLogo = renderStore(campomar, campomarCategories);
    expect(conLogo).toContain('alt="Logo"');
    const store = read('../components/store/BusinessStore.jsx');
    expect(store).toContain('{(business.logo_url || business.logo) && (');
    expect(store).not.toContain('<Icon name="store" size={40}');
  });

  it('carrusel: el precio lleva USD en extranjero y MXN en mexicano', () => {
    const cities = [
      { slug: 'new-york', country_code: 'us' },
      { slug: 'guadalajara', country_code: 'mx' },
    ];
    expect(formatMenuPriceWithCurrency(3, 'new-york', cities)).toBe('$3 USD');
    expect(formatMenuPriceWithCurrency(14, 'guadalajara', cities)).toBe('$14 MXN');
    // La tarjeta conserva la ciudad del negocio para decidir la moneda.
    const items = menuBusinessesForCity([
      { id: 'boucherie', name: 'Boucherie West Village', slug: 'new-york-boucherie-west-village', city_slug: 'new-york', status: 'approved', plan: 'fideliza', subcategory: 'Francesa', photos: [], rating: 4.7, review_count: 10 },
    ], new Map([['boucherie', { min: 3, max: 42 }]]), 'new-york');
    expect(items[0].citySlug).toBe('new-york');
    expect(items[0].minPrice).toBe(3);
    expect(items[0].maxPrice).toBe(42);
    const carousel = read('../components/home/MenuCarousel.jsx');
    expect(carousel).toContain('formatMenuPriceRangeWithCurrency(item.minPrice, item.maxPrice, item.citySlug || activeCity, cities || [])');
    expect(carousel).toContain('const cities = useDataStore(s => s.cities)');
  });

  it('control: mexicano con WhatsApp conserva el pedido completo', () => {
    cartState.businessId = campomar.id;
    cartState.items = [{ id: 'i1', quantity: 1, unitTotal: 335, product: { id: 'cp1', name: 'Aguachile Verde' } }];
    const html = renderStore(campomar, campomarCategories, { initialIntent: 'delivery' });
    expect(html).toContain('Campomar Andares');
    expect(html).toContain('Aguachile Verde');
    expect(html).toContain('$335');
    expect(html).toContain(PLUS_SVG);
    expect(html).toContain('Agregar promoción');
    expect(html).toContain('Ver carrito');
    expect(html).not.toContain('Los precios están en dólares (USD)');
  });
});
