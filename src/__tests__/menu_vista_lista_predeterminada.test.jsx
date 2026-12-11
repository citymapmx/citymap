import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const storeSrc = read('../components/store/BusinessStore.jsx');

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

const business = {
  id: '82c9af20-ef42-4a43-87c4-1831a020aace',
  name: 'PRENSA Taqueria',
  slug: 'colima-prensa-taqueria',
  city_slug: 'colima',
  type: 'Restaurantes',
  plan: 'fideliza',
  menu_style: null,
  logo_url: null,
  banner_url: null,
  schedule: {},
  timezone: 'America/Mazatlan',
};
const T = {
  bg: '#FFFFFF', border: '#E4E4E7', text: '#18181B', sub: '#71717A',
  surface: '#F4F4F5', white: '#FFFFFF', green: '#16A34A', dark: false,
};
const tostada = {
  id: 'p1', name: 'Tostada Adobada', description: 'Atún adobado', price: 70,
  image_url: null, is_available: true, sort_order: 1, category_id: 'c1',
  promotion: { enabled: false },
};
const namesOnly = [
  { id: 'c1', name: 'TACOS', sort_order: 1, image_url: null, available_from: null, available_to: null, store_products: [tostada], _productsState: 'ready' },
  { id: 'c2', name: 'BEBIDAS', sort_order: 2, image_url: null, available_from: null, available_to: null, store_products: [{ ...tostada, id: 'p2', name: 'Agua Fresca', price: 30, category_id: 'c2' }], _productsState: 'ready' },
];

const renderStore = (props = {}) => renderToStaticMarkup(
  <MemoryRouter>
    <BusinessStore business={business} T={T} isElite inline initialCategories={namesOnly} {...props} />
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

// Vista del menú: lista predeterminada, cuadrícula segunda opción
// (2 dic 2026, Jonathan, captura de PRENSA Taqueria): el código ya
// decía lista por defecto, pero el teléfono guardaba 'grid' bajo la
// clave vieja y el menú abría en cuadrícula. La clave se versionó
// para olvidar ese valor guardado.
describe('Menú: lista predeterminada, cuadrícula segunda opción', () => {
  beforeEach(() => {
    saved.clear();
    vi.stubGlobal('localStorage', localStorageStub);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('con un grid viejo guardado bajo la clave vieja, el menú abre en lista', () => {
    saved.set('cg_menu_view', 'grid');
    const html = renderStore();
    expect(html).toContain('aria-label="Ver productos en lista" aria-pressed="true"');
    expect(html).toContain('aria-label="Ver productos en cuadrícula" aria-pressed="false"');
  });

  it('sin nada guardado, el menú abre en lista', () => {
    const html = renderStore();
    expect(html).toContain('aria-label="Ver productos en lista" aria-pressed="true"');
    expect(html).toContain('aria-label="Ver productos en cuadrícula" aria-pressed="false"');
  });

  it('el interruptor muestra lista primero y cuadrícula segunda', () => {
    const html = renderStore();
    const listIdx = html.indexOf('Ver productos en lista');
    const gridIdx = html.indexOf('Ver productos en cuadrícula');
    expect(listIdx).toBeGreaterThan(-1);
    expect(gridIdx).toBeGreaterThan(-1);
    expect(listIdx).toBeLessThan(gridIdx);
  });

  it('la cuadrícula sigue disponible como segunda opción', () => {
    const html = renderStore();
    expect(html).toContain('aria-label="Ver productos en cuadrícula"');
    expect(html).toContain('aria-label="Ver productos en lista"');
  });

  it('la clave de guardado es la versionada, la vieja ya no se lee', () => {
    expect(storeSrc).toContain("localStorage.getItem('cg_menu_view_v2')");
    expect(storeSrc).toContain("localStorage.setItem('cg_menu_view_v2', viewMode)");
    expect(storeSrc).not.toContain("localStorage.getItem('cg_menu_view')");
    expect(storeSrc).not.toContain("localStorage.setItem('cg_menu_view', viewMode)");
  });
});
