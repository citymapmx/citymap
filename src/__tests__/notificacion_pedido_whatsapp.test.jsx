import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildAdminNotifItems } from '../lib/adminNotifs.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Notificación de pedido por WhatsApp (11 dic 2026, Jonathan: «Quiero
// recibir una notificación cuando alguien haga un pedido por
// WhatsApp en algún negocio»).
//
// «Negocio aprobado» y «Nuevo usuario registrado» no son filas de una
// tabla de notificaciones: AdminNotifs arma la lista al leer profiles
// y businesses. El pedido entra por el mismo mecanismo, como tercera
// fuente: el checkout (CartDrawer) ya registra cada pedido en
// analytics como event_type = 'menu_order', y la lista lo pinta como
// «Pedido por WhatsApp» con el negocio y su ciudad. Sin escritura
// nueva en el checkout, nada puede bloquear el envío del pedido.

const PEDIDO = {
  id: 'a1',
  biz_id: 'biz-fresas',
  city_slug: 'tepic',
  created_at: '2026-12-02T19:25:27.000Z',
};
const NEGOCIO = { id: 'biz-fresas', name: 'Fresas con crema Tepic', city_slug: 'tepic' };

describe('notificación «Pedido por WhatsApp» en Notificaciones de Admin', () => {
  it('un pedido registrado se pinta con negocio y ciudad', () => {
    const items = buildAdminNotifItems({ orders: [PEDIDO], orderBusinesses: [NEGOCIO] });
    expect(items).toHaveLength(1);
    expect(items[0].type).toBe('order');
    expect(items[0].title).toBe('Pedido por WhatsApp');
    expect(items[0].desc).toBe('Fresas con crema Tepic');
    expect(items[0].city).toBe('tepic');
    expect(items[0].id).toBe('o_a1');
    expect(items[0].date).toEqual(new Date(PEDIDO.created_at));
  });

  it('sin pedidos no se crea ninguna notificación de pedido', () => {
    const items = buildAdminNotifItems({
      profiles: [{ id: 'u1', name: 'Ruben Perez', city: 'Guadalajara', created_at: '2026-12-10T00:00:00Z' }],
      businesses: [{ id: 'b1', name: 'Estación Sushi', status: 'approved', city_slug: 'tepic', created_at: '2026-12-10T01:00:00Z' }],
      orders: [],
      orderBusinesses: [],
    });
    expect(items.map(i => i.title)).toEqual(['Negocio aprobado', 'Nuevo usuario registrado']);
    expect(items.some(i => i.type === 'order')).toBe(false);
  });

  it('si el negocio ya no se puede resolver, la notificación sale igual con la ciudad del registro', () => {
    const items = buildAdminNotifItems({ orders: [PEDIDO], orderBusinesses: [] });
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('Pedido por WhatsApp');
    expect(items[0].city).toBe('tepic');
  });

  it('los pedidos se mezclan por fecha con usuarios y negocios, el más nuevo primero', () => {
    const items = buildAdminNotifItems({
      profiles: [{ id: 'u1', name: 'Ruben Perez', city: 'Guadalajara', created_at: '2026-12-09T00:00:00Z' }],
      businesses: [{ id: 'b1', name: 'Estación Sushi', status: 'approved', city_slug: 'tepic', created_at: '2026-12-10T23:00:00Z' }],
      orders: [{ ...PEDIDO, created_at: '2026-12-10T20:00:00Z' }],
      orderBusinesses: [NEGOCIO],
    });
    expect(items.map(i => i.title)).toEqual([
      'Negocio aprobado',
      'Pedido por WhatsApp',
      'Nuevo usuario registrado',
    ]);
  });

  it('cada pedido es su propia notificación (descartable por separado)', () => {
    const items = buildAdminNotifItems({
      orders: [PEDIDO, { ...PEDIDO, id: 'a2', created_at: '2026-12-03T00:00:00Z' }],
      orderBusinesses: [NEGOCIO],
    });
    expect(items.map(i => i.id)).toEqual(['o_a2', 'o_a1']);
  });

  it('AdminNotifs lee los pedidos de analytics (menu_order) y resuelve el negocio', () => {
    // La lectura de las tres fuentes vive en lib/adminNotifs.js
    // (loadAdminNotifItems), compartida con el chequeo del punto
    // rojo de no leídas; la lista solo la invoca.
    const lib = read('../lib/adminNotifs.js');
    expect(lib).toContain('sb.get("analytics"');
    expect(lib).toContain('event_type=eq.menu_order');
    expect(lib).toContain('buildAdminNotifItems');
    // Si la lectura de pedidos falla, la lista sigue con lo demás
    // (readSource captura por fuente; 14 dic 2026).
    expect(lib).toContain("readSource('orders', sb.get(\"analytics\"");
    expect(lib).toContain('businesses(name,city_slug)');
    const src = read('../components/AdminNotifs.jsx');
    expect(src).toContain('loadAdminNotifItems(sb, {');
  });

  it('menu_order se cuenta al confirmar el envío, una sola vez, y su fallo no bloquea', () => {
    const src = read('../components/store/CartDrawer.jsx');
    const openIdx = src.indexOf("window.open(url, '_blank')");
    // Con WhatsApp el registro sigue en la confirmación (el primer
    // menu_order del archivo es el del pedido solo-panel, que ya se
    // guardó en la base y se cuenta al instante).
    const trackIdx = src.indexOf('event_type: "menu_order"', src.indexOf('showSentConfirm &&'));
    expect(openIdx).toBeGreaterThan(-1);
    // El registro vive en la confirmación «Sí, ya lo envié», no al abrir.
    expect(trackIdx).toBeGreaterThan(src.indexOf('showSentConfirm &&'));
    expect(src).toContain('orderCountedRef');
    expect(src.slice(trackIdx)).toContain('.catch(() => {})');
  });
});
