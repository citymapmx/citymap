// Espacio muerto en la ficha del negocio (nov 2026, El Tentempié):
// entre el botón «VER MENÚ» y la fila de redes («Sitio web») quedaban
// ~64 px de blanco. La causa era BusinessStore incrustado en la ficha:
// con el carrito vacío y el modal del menú cerrado renderizaba un
// envoltorio vacío con 24 (margen superior del contenedor) + 16
// (margen superior interno) + 24 (margen inferior) px de márgenes.
// S7 (2 dic 2026): BusinessStore ya no se monta en la ficha — pedía
// el menú completo (~272 KB en Barbarella) solo para pintar la franja
// del carrito, que era lo único visible. La franja vive ahora en
// CartStrip, que lee useCart sin pedir categorías y no renderiza nada
// con el carrito vacío (ni de otro negocio).
import React from 'react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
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

import CartStrip from '../components/store/CartStrip.jsx';

const biz = { id: 'biz-1', name: 'Barbarella', plan: 'premium', whatsapp: '3343636252' };
const T = {
  bg: '#FFFFFF', border: '#E4E4E7', text: '#18181B', sub: '#71717A',
  surface: '#F4F4F5', white: '#FFFFFF', green: '#16A34A', dark: false,
};

describe('ficha sin espacio muerto con el carrito vacío (S7)', () => {
  beforeEach(() => {
    cartState.items = [];
    cartState.businessId = null;
    cartState.isOpen = false;
  });
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('la ficha ya no monta BusinessStore: monta CartStrip (sin descarga del menú)', () => {
    const detail = read('../views/DetailView.jsx');
    expect(detail).not.toContain("import BusinessStore from '../components/store/BusinessStore.jsx'");
    expect(detail).not.toContain('<BusinessStore business={selected}');
    expect(detail).toContain("import CartStrip from '../components/store/CartStrip.jsx'");
    expect(detail).toContain('<CartStrip business={business} T={T} />');
    // El portón sigue siendo el plan (premium/elite/fideliza).
    expect(detail).toContain('["premium", "elite", "fideliza"].includes(business.plan) && <CartStrip');
  });

  it('CartStrip no pide categorías: no importa el helper del menú', () => {
    const strip = read('../components/store/CartStrip.jsx');
    expect(strip).not.toContain('fetchStoreCategories');
    expect(strip).not.toContain('storeCategories');
    expect(strip).toContain('useCart');
  });

  it('con el carrito vacío no renderiza nada, ni márgenes', () => {
    const html = renderToStaticMarkup(<CartStrip business={biz} T={T} />);
    expect(html).toBe('');
  });

  it('con productos de OTRO negocio en el carrito tampoco renderiza nada', () => {
    cartState.businessId = 'biz-otro';
    cartState.items = [{ id: 'i1', quantity: 2, unitTotal: 100, product: { id: 'p1', name: 'Tostada' } }];
    const html = renderToStaticMarkup(<CartStrip business={biz} T={T} />);
    expect(html).toBe('');
  });

  it('la fila del carrito sigue existiendo cuando hay productos de este negocio', () => {
    cartState.businessId = 'biz-1';
    cartState.items = [{ id: 'i1', quantity: 2, unitTotal: 100, product: { id: 'p1', name: 'Tostada' } }];
    const html = renderToStaticMarkup(<CartStrip business={biz} T={T} />);
    expect(html).toContain('Tienes productos en tu carrito');
    expect(html).toContain('Vaciar');
  });
});
