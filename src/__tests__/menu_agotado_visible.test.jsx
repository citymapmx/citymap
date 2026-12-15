import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

vi.mock('../hooks/useCart.js', () => ({
  useCart: (sel) => {
    const s = {
      items: [], businessId: null, isOpen: false,
      setIsOpen: vi.fn(), addItem: vi.fn(), removeItem: vi.fn(),
      updateQuantity: vi.fn(), clearCart: vi.fn(), getCartTotal: () => 0,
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
    const s = { globalFavCounts: {}, cities: [{ slug: 'guadalajara', country_code: 'mx' }] };
    return typeof sel === 'function' ? sel(s) : s;
  },
}));
vi.mock('../store/useAuthStore.js', () => ({
  useAuthStore: (sel) => {
    const s = { user: null, setShowAuth: vi.fn() };
    return typeof sel === 'function' ? sel(s) : s;
  },
}));
vi.mock('../lib/supabase.js', () => ({ sb: { get: vi.fn() } }));

import BusinessStore from '../components/store/BusinessStore.jsx';
import {
  saveMenuCache, readMenuCache, readMenuCacheEntry,
  updateMenuCacheProductAvailability,
} from '../lib/offlineCache.js';

// Agotado visible (14 dic 2026, Jonathan, Barbarella): marcó Pasta
// Amatriciana ($220) agotada en Pedidos → Menú y el menú público la
// seguía mostrando normal, con botón +. En base sí era
// is_available=false: la píldora Menú no invalidaba la caché del
// menú (30 min SWR + copia en el teléfono) y, ya fresco, el menú
// ocultaba los agotados en vez de mostrarlos como «Agotado».

const barbarella = {
  id: 'barbarella-1',
  name: 'Barbarella',
  slug: 'guadalajara-barbarella',
  city_slug: 'guadalajara',
  plan: 'fideliza',
  whatsapp: '3333333333',
  logo_url: null,
  banner_url: null,
  photos: [],
  schedule: { type: 'always_open' },
  timezone: 'America/Mexico_City',
};
const categories = [
  {
    id: 'pastas', name: 'PASTAS', sort_order: 1, available_from: null, available_to: null,
    store_products: [
      {
        id: 'amatriciana', name: 'PASTA AMATRICIANA', description: 'Salsa de tomate',
        price: 220, image_url: null, is_available: false, sort_order: 0,
        category_id: 'pastas', promotion: {}, store_product_options: [],
      },
      {
        id: 'alfredo', name: 'PASTA ALFREDO', description: 'Crema',
        price: 240, image_url: null, is_available: true, sort_order: 1,
        category_id: 'pastas', promotion: {}, store_product_options: [],
      },
    ],
  },
];

const T = {
  bg: '#FFFFFF', border: '#E4E4E7', text: '#18181B', sub: '#71717A',
  surface: '#F4F4F5', white: '#FFFFFF', green: '#16A34A', dark: false,
};
const PLUS_SVG = 'x1="12" y1="5" x2="12" y2="19"';

const saved = new Map();
const localStorageStub = {
  getItem: (k) => (saved.has(k) ? saved.get(k) : null),
  setItem: (k, v) => saved.set(k, String(v)),
  removeItem: (k) => saved.delete(k),
  clear: () => saved.clear(),
};

describe('menú público: agotado visible, sin poder pedirlo', () => {
  beforeEach(() => {
    saved.clear();
    vi.stubGlobal('localStorage', localStorageStub);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('Pasta Amatriciana agotada sale atenuada con etiqueta y sin +, la disponible conserva su +', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <BusinessStore
          business={barbarella} T={T} isElite inline
          initialCategories={categories} initialIntent="delivery"
        />
      </MemoryRouter>,
    );
    expect(html).toContain('PASTA AMATRICIANA');
    expect(html).toContain('$220');
    expect(html).toContain('Agotado');
    expect(html).toContain('opacity:0.62');
    expect(html).toContain('PASTA ALFREDO');
    // Un solo botón + en todo el menú: el de la pasta disponible.
    expect(html.split(PLUS_SVG).length - 1).toBe(1);
  });

  it('la búsqueda y las guardas de carrito/promo/modal respetan el agotado', () => {
    const store = read('../components/store/BusinessStore.jsx');
    expect(store).not.toContain('p.is_available && searchMatches');
    expect(store).toContain("if (product?.is_available === false) return false;");
    expect(store).toContain("if (p?.is_available === false) return;");
    expect(store).toContain('if (soldOut) return;');
    const modal = read('../components/store/ProductModal.jsx');
    expect(modal).toContain('const soldOut = product.is_available === false;');
    expect(modal).toContain('if (orderingBlocked || soldOut) return;');
    expect(modal).toContain('disabled={orderingBlocked || soldOut}');
  });
});

describe('agotar desde Pedidos: caché del menú al instante', () => {
  beforeEach(() => {
    saved.clear();
    vi.stubGlobal('localStorage', localStorageStub);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('parchea solo ese producto en la copia guardada, sin rejuvenecer el sello', () => {
    const savedAt = Date.now() - 5 * 60 * 1000;
    saveMenuCache(barbarella.id, categories.map((cat) => ({
      ...cat,
      store_products: cat.store_products.map((p) => ({ ...p, is_available: true })),
    })), savedAt);

    expect(updateMenuCacheProductAvailability(barbarella.id, 'amatriciana', false)).toBe(true);

    const entry = readMenuCacheEntry(barbarella.id);
    expect(entry.savedAt).toBe(savedAt);
    const products = entry.data[0].store_products;
    expect(products.find((p) => p.id === 'amatriciana').is_available).toBe(false);
    expect(products.find((p) => p.id === 'alfredo').is_available).toBe(true);
    // Reactivar también parchea; sin cambio o sin copia, false.
    expect(updateMenuCacheProductAvailability(barbarella.id, 'amatriciana', true)).toBe(true);
    expect(readMenuCache(barbarella.id)[0].store_products[0].is_available).toBe(true);
    expect(updateMenuCacheProductAvailability(barbarella.id, 'amatriciana', true)).toBe(false);
    expect(updateMenuCacheProductAvailability('sin-copia', 'amatriciana', false)).toBe(false);
  });

  it('la píldora Menú invalida productos y promos tras guardar', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain("sb.patch('store_products', product.id, { is_available: next })");
    expect(panel).toContain('updateMenuCacheProductAvailability(bizId, product.id, next)');
    expect(panel).toContain("queryClient.invalidateQueries({ queryKey: ['store-products', bizId] })");
    expect(panel).toContain("queryClient.invalidateQueries({ queryKey: ['store-promotions', bizId] })");
    // La fila que vuelve debe traer el valor nuevo; si no, se revierte.
    expect(panel).toContain('rows[0].is_available !== next');
    // El texto ya no promete que desaparece del menú.
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    expect(es).toContain('saldrá como «Agotado»');
    expect(en).toContain('ordering disabled');
  });
});
