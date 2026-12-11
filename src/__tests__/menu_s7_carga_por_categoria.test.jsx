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
vi.mock('../context/AppContext.jsx', async () => {
  const React = await import('react');
  const AppContext = React.createContext({ favIds: [], toggleFav: undefined, handleEventTap: () => {} });
  return {
    AppContext,
    useAppContext: () => React.useContext(AppContext),
  };
});
vi.mock('../store/useDataStore.js', () => ({
  useDataStore: (sel) => {
    const s = { globalFavCounts: {}, cities: [] };
    return typeof sel === 'function' ? sel(s) : s;
  },
}));
vi.mock('../store/useAuthStore.js', () => ({
  useAuthStore: (sel) => { const s = { user: null, setShowAuth: vi.fn() }; return typeof sel === 'function' ? sel(s) : s; },
}));
vi.mock('../lib/supabase.js', () => ({ sb: { get: vi.fn() } }));

import BusinessStore from '../components/store/BusinessStore.jsx';
import { fetchStoreCategoryNames, fetchStoreProductsByCategory, fetchStorePromotions } from '../lib/storeCategories.js';
import { sb } from '../lib/supabase.js';

// S7, ficha lenta (2 dic 2026): la ficha ya no descarga el menú y el
// menú carga por categoría — nombres primero (~5 KB en Barbarella),
// productos al acercarse la sección o tocar su pestaña, promos con su
// propia consulta ligera. La búsqueda carga todas las categorías y
// filtra en memoria, como antes.

const carrito = {
  id: '82c9af20-ef42-4a43-87c4-1831a020aace',
  name: 'Carrito La Paz',
  slug: 'tepic-carrito-la-paz-tostadas-de-atun',
  city_slug: 'tepic',
  type: 'Restaurantes',
  plan: 'premium',
  whatsapp: '3113007620',
  menu_style: 'atardecer',
  logo_url: 'https://example.supabase.co/logo.jpg',
  banner_url: null,
  schedule: {
    dom: '11:00am - 10:00pm', lun: '11:00am - 10:00pm', mar: '11:00am - 10:00pm',
    mie: '11:00am - 10:00pm', jue: '11:00am - 10:00pm', vie: '11:00am - 10:00pm',
    sab: '11:00am - 10:00pm',
  },
  timezone: 'America/Mazatlan',
};
const T = {
  bg: '#FFFFFF', border: '#E4E4E7', text: '#18181B', sub: '#71717A',
  surface: '#F4F4F5', white: '#FFFFFF', green: '#16A34A', dark: false,
};
const tostada = {
  id: 'p1', name: 'Tostada Adobada', description: 'Atún adobado', price: 70,
  image_url: null, is_available: true, sort_order: 1, category_id: 'c1',
  promotion: { enabled: true, sale_price: 50 },
};
const namesOnly = [
  { id: 'c1', name: 'TOSTADAS', sort_order: 1, image_url: null, available_from: null, available_to: null },
  { id: 'c2', name: 'BEBIDAS', sort_order: 2, image_url: null, available_from: null, available_to: null },
];

const renderStore = (props = {}) => renderToStaticMarkup(
  <MemoryRouter>
    <BusinessStore business={carrito} T={T} isElite inline initialCategories={namesOnly} {...props} />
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

describe('S7: carga del menú por categoría', () => {
  beforeEach(() => {
    saved.clear();
    vi.stubGlobal('localStorage', localStorageStub);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  describe('fetchStoreCategoryNames', () => {
    it('pide solo nombres, sin productos embebidos', async () => {
      sb.get.mockResolvedValueOnce(namesOnly);
      const data = await fetchStoreCategoryNames(carrito.id);
      expect(data).toEqual(namesOnly);
      expect(sb.get).toHaveBeenCalledTimes(1);
      expect(sb.get.mock.calls[0][0]).toBe('store_categories');
      expect(sb.get.mock.calls[0][1]).toContain('select=id,name,sort_order,image_url,available_from,available_to');
      expect(sb.get.mock.calls[0][1]).not.toContain('store_products');
    });

    it('si todo falla y no hay caché, lanza para que react-query reintente (EVENTOS-R1, tanda 3)', async () => {
      sb.get.mockRejectedValue(new Error('red caída'));
      await expect(fetchStoreCategoryNames(carrito.id)).rejects.toThrow('red caída');
      await expect(fetchStoreCategoryNames(null)).resolves.toEqual([]);
    });
  });

  describe('fetchStoreProductsByCategory', () => {
    it('pide los productos de UNA categoría y los ordena por sort_order', async () => {
      sb.get.mockResolvedValueOnce([
        { id: 'c1', store_products: [
          { id: 'p2', name: 'Segunda', sort_order: 2 },
          { id: 'p1', name: 'Primera', sort_order: 1 },
        ] },
      ]);
      const data = await fetchStoreProductsByCategory(carrito.id, 'c1');
      expect(data.map((p) => p.id)).toEqual(['p1', 'p2']);
      expect(sb.get).toHaveBeenCalledTimes(1);
      expect(sb.get.mock.calls[0][0]).toBe('store_categories');
      expect(sb.get.mock.calls[0][1]).toContain('id=eq.c1');
      expect(sb.get.mock.calls[0][1]).toContain('store_products(');
    });

    it('si todo falla y no hay caché, lanza para que react-query reintente (EVENTOS-R1, tanda 3)', async () => {
      sb.get.mockRejectedValue(new Error('red caída'));
      await expect(fetchStoreProductsByCategory(carrito.id, 'c1')).rejects.toThrow('red caída');
      await expect(fetchStoreProductsByCategory(null, 'c1')).resolves.toEqual([]);
      await expect(fetchStoreProductsByCategory(carrito.id, null)).resolves.toEqual([]);
    });
  });

  describe('fetchStorePromotions', () => {
    it('devuelve solo los productos con promoción activada, con su categoría', async () => {
      sb.get.mockResolvedValueOnce([
        { id: 'c1', name: 'TOSTADAS', store_products: [tostada] },
        { id: 'c2', name: 'BEBIDAS', store_products: [] },
      ]);
      const data = await fetchStorePromotions(carrito.id);
      expect(data).toHaveLength(1);
      expect(data[0].name).toBe('Tostada Adobada');
      expect(data[0].cat_name).toBe('TOSTADAS');
      expect(sb.get).toHaveBeenCalledTimes(1);
      // Sin promoción el campo es {} (no null): el filtro es sobre la
      // clave `enabled` del JSON, no `is.null`.
      expect(sb.get.mock.calls[0][1]).toContain('store_products.promotion->>enabled=eq.true');
    });

    it('si todo falla devuelve [] (nunca lanza: las promos llegan igual al cargar su categoría)', async () => {
      sb.get.mockRejectedValue(new Error('red caída'));
      await expect(fetchStorePromotions(carrito.id)).resolves.toEqual([]);
      await expect(fetchStorePromotions(null)).resolves.toEqual([]);
    });
  });

  describe('BusinessStore: skeleton por sección y menú completo al cargar', () => {
    it('con categorías pendientes pinta skeleton con el nombre (sin productos todavía)', () => {
      const pending = namesOnly.map((c) => ({ ...c, store_products: [], _productsState: 'pending' }));
      const html = renderStore({ initialCategories: pending });
      expect(html).toContain('Cargando TOSTADAS');
      expect(html).toContain('Cargando BEBIDAS');
      expect(html).not.toContain('Tostada Adobada');
      // Las pestañas ya existen con solo los nombres.
      expect(html).toContain('TOSTADAS');
      expect(html).toContain('BEBIDAS');
    });

    it('con categorías listas el menú aparece completo (las dos secciones)', () => {
      const ready = [
        { ...namesOnly[0], store_products: [tostada], _productsState: 'ready' },
        { ...namesOnly[1], store_products: [{ ...tostada, id: 'p2', name: 'Agua Fresca', price: 30, category_id: 'c2', promotion: { enabled: false } }], _productsState: 'ready' },
      ];
      const html = renderStore({ initialCategories: ready });
      expect(html).toContain('Tostada Adobada');
      expect(html).toContain('Agua Fresca');
      expect(html).not.toContain('Cargando TOSTADAS');
    });

    it('la promo llega con su consulta propia aunque su categoría siga pendiente', () => {
      const pending = namesOnly.map((c) => ({ ...c, store_products: [], _productsState: 'pending' }));
      const html = renderStore({ initialCategories: pending, initialPromotions: [{ ...tostada, cat_name: 'TOSTADAS' }] });
      expect(html).toContain('Promociones');
      expect(html).toContain('Agregar promoción');
      expect(html).not.toContain('Tostada Adobada</div>');
    });

    it('sin categorías (negocio sin menú) sigue igual: landing de sin menú', () => {
      const html = renderStore({ initialCategories: [] });
      expect(html).not.toContain('Tostada Adobada');
      expect(html).toContain('Menú no disponible');
    });

    it('avisa al padre cuando una sección se acerca o se toca su pestaña, y al buscar pide todas', () => {
      const store = read('../components/store/BusinessStore.jsx');
      expect(store).toContain('onCategoryNear');
      expect(store).toContain('onNeedAllProducts');
      expect(store).toContain("rootMargin: '0px 0px 700px 0px'");
      expect(store).toContain('MenuSectionSkeleton');
    });
  });

  describe('MenuView: el menú aparece con nombres + skeleton, no con la descarga completa', () => {
    it('la primera carga es de nombres; los productos van por categoría con prefetch', () => {
      const src = read('../views/MenuView.jsx');
      expect(src).not.toContain('fetchStoreCategories(biz.id)');
      expect(src).not.toContain("queryKey: ['store-categories', biz?.id]");
      expect(src).toContain('fetchStoreCategoryNames');
      expect(src).toContain('fetchStoreProductsByCategory');
      expect(src).toContain('useQueries');
      expect(src).toContain('_productsState');
    });
  });

  describe('Invalidación al guardar en el editor', () => {
    it('el panel invalida nombres, productos por categoría, promos y hasMenu', () => {
      const panel = read('../components/store/StoreAdminPanel.jsx');
      expect(panel).toContain("invalidateQueries({ queryKey: ['store-category-names', business.id] })");
      expect(panel).toContain("invalidateQueries({ queryKey: ['store-products', business.id] })");
      expect(panel).toContain("invalidateQueries({ queryKey: ['store-promotions', business.id] })");
      expect(panel).toContain("invalidateQueries({ queryKey: ['hasMenu', business.id] })");
    });
  });
});
