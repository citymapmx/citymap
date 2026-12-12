import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import {
  buildWhatsAppMessage,
  normalizePaymentMethod,
  paymentOptionsForOrderType,
} from '../lib/storeUtils.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

vi.mock('../hooks/useCart.js', () => ({
  useCart: () => ({
    items: [{ id: 'it-1', product: { id: 'p-1', name: 'Guacamole Burguer', price: 129 }, quantity: 1 }],
    isOpen: true,
    setIsOpen: vi.fn(),
    removeItem: vi.fn(),
    updateQuantity: vi.fn(),
    updateNotes: vi.fn(),
    getCartTotal: () => 129,
    clearCart: vi.fn(),
  }),
}));
vi.mock('../lib/supabase.js', () => ({ sb: { post: vi.fn() } }));

import CartDrawer from '../components/store/CartDrawer.jsx';

const biz = { id: 'biz-1', name: 'KAVA', whatsapp: '3112000000', city_slug: 'tepic' };
const items = [
  { id: 'i1', quantity: 1, unitTotal: 129, product: { name: 'GUACAMOLE BURGUER', cat_name: 'Hamburguesas' }, selectedOptions: [], specialInstructions: '' },
];

describe('«Tu pedido» siempre claro y domicilio sin tarjeta', () => {
  it('se pinta claro aunque el tema que reciba sea oscuro', () => {
    const darkTheme = {
      text: '#F4F4F5', sub: '#A1A1AA', bg: '#18181B', white: '#1F1F1F',
      border: '#3F3F46', dark: true,
    };
    const html = renderToStaticMarkup(<CartDrawer business={biz} T={darkTheme} />);

    expect(html).toContain('Tu pedido');
    expect(html).toContain('background:#FFFFFF');
    expect(html).toContain('color:#18181B');
    expect(html).toContain('background:#FAFAFA');
    expect(html).not.toContain('background:#232326');
    expect(html).not.toContain('color:#FAFAFA');

    const src = read('../components/store/CartDrawer.jsx');
    expect(src).not.toContain('useUIStore');
    expect(src).not.toContain('dark ?');
  });

  it('domicilio solo ofrece efectivo y transferencia', () => {
    expect(paymentOptionsForOrderType('delivery').map((option) => option.id))
      .toEqual(['efectivo', 'transferencia']);
  });

  it('recoger y comer en el lugar sí ofrecen tarjeta', () => {
    expect(paymentOptionsForOrderType('pickup').map((option) => option.id))
      .toEqual(['efectivo', 'transferencia', 'tarjeta']);
    expect(paymentOptionsForOrderType('dinein').map((option) => option.id))
      .toEqual(['efectivo', 'transferencia', 'tarjeta']);
  });

  it('al cambiar a domicilio, tarjeta deja de estar seleccionada', () => {
    expect(normalizePaymentMethod('delivery', 'tarjeta')).toBe('efectivo');
    expect(normalizePaymentMethod('delivery', 'transferencia')).toBe('transferencia');
    expect(normalizePaymentMethod('pickup', 'tarjeta')).toBe('tarjeta');
    expect(normalizePaymentMethod('dinein', 'tarjeta')).toBe('tarjeta');

    const src = read('../components/store/CartDrawer.jsx');
    expect(src).toContain('setPaymentMethod((current) => normalizePaymentMethod(nextOrderType, current))');
    expect(src).toContain("handleOrderTypeChange('delivery')");
    expect(src).toContain('paymentOptionsForOrderType(orderType).map');
  });

  it('el mensaje de WhatsApp nunca manda tarjeta en domicilio', () => {
    const delivery = buildWhatsAppMessage(items, biz, 'Daniel', 'delivery', 'Calle 1', '', 'tarjeta');
    expect(delivery).toContain('Pago: Efectivo');
    expect(delivery).not.toContain('Pago: Tarjeta');

    const pickup = buildWhatsAppMessage(items, biz, 'Daniel', 'pickup', '', '', 'tarjeta');
    expect(pickup).toContain('Pago: Tarjeta');

    const dinein = buildWhatsAppMessage(items, biz, 'Daniel', 'dinein', '', '', 'tarjeta');
    expect(dinein).toContain('Pago: Tarjeta');
  });
});
