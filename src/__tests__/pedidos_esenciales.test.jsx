import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  hasPublishedSchedule, orderingStatus, todayScheduleLabel,
} from '../lib/orderSchedule.js';
import {
  findNewOrders, orderIdSet, playNewOrderSound, unlockNewOrderSound,
} from '../lib/newOrderAlert.js';
import { menuTimeKey } from '../lib/menuCategoryHours.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Esenciales del panel de pedidos (14 dic 2026, Jonathan): aviso/
// sonido al entrar un pedido, píldora Menú para agotar/reactivar y
// horario de pedidos. Sin repartidores ni liquidación.
const TZ = 'America/Mexico_City'; // UTC-6
// Lunes 14 dic 2026: 14:00 local = 20:00Z; 08:00 local = 14:00Z.
const MON_2PM = new Date('2026-12-14T20:00:00Z');
const MON_8AM = new Date('2026-12-14T14:00:00Z');
// Domingo 13 dic 2026 14:00 local.
const SUN_2PM = new Date('2026-12-13T20:00:00Z');

const horario = {
  lun: '09:00 a.m. - 10:00 p.m.', mar: '09:00 a.m. - 10:00 p.m.',
  mie: '09:00 a.m. - 10:00 p.m.', jue: '09:00 a.m. - 10:00 p.m.',
  vie: '09:00 a.m. - 10:00 p.m.', sab: '09:00 a.m. - 10:00 p.m.',
  dom: 'Cerrado',
};

describe('horario de pedidos: sin horario publicado no bloquea', () => {
  it('schedule NULL, {}, none, appointment o ilegible degrada con gracia', () => {
    const cases = [
      { schedule: null }, { schedule: {} }, { schedule: undefined },
      { schedule: { type: 'none' } },
      { schedule: { type: 'appointment', lun: 'Cerrado' } },
      { schedule: { lun: 'cuando se pueda' } },
      { schedule: '{}' }, {},
    ];
    cases.forEach((biz) => {
      expect(hasPublishedSchedule(biz)).toBe(false);
      expect(orderingStatus(biz, { timeZone: TZ, now: MON_8AM }))
        .toMatchObject({ known: false, open: true, blocked: false });
    });
  });

  it('always_open y schedule como texto JSON sí son horario publicado', () => {
    expect(orderingStatus({ schedule: { type: 'always_open' } }, { timeZone: TZ, now: MON_8AM }))
      .toMatchObject({ known: true, open: true, blocked: false, todayLabel: 'Abierto 24/7' });
    const asText = { schedule: JSON.stringify(horario) };
    expect(hasPublishedSchedule(asText)).toBe(true);
    expect(orderingStatus(asText, { timeZone: TZ, now: MON_2PM }).blocked).toBe(false);
  });
});

describe('horario de pedidos: con horario publicado manda el horario', () => {
  it('abierto en horario, bloqueado antes de abrir y el día cerrado', () => {
    const biz = { schedule: horario };
    expect(orderingStatus(biz, { timeZone: TZ, now: MON_2PM }))
      .toMatchObject({ known: true, open: true, blocked: false });
    const early = orderingStatus(biz, { timeZone: TZ, now: MON_8AM });
    expect(early).toMatchObject({ known: true, open: false, blocked: true });
    expect(early.todayLabel).toBe('9:00 a.m. – 10:00 p.m.');
    expect(early.statusText).toMatch(/abre/i);
    const sunday = orderingStatus(biz, { timeZone: TZ, now: SUN_2PM });
    expect(sunday.blocked).toBe(true);
    expect(sunday.todayLabel).toBeNull();
  });

  it('turno que cruza medianoche sigue abierto de madrugada', () => {
    // Viernes 22:30–03:00; sábado 00:27 local = 06:27Z.
    const biz = { schedule: { ...horario, vie: '10:30 p.m. - 03:00 a.m.', sab: 'Cerrado' } };
    const satEarly = new Date('2026-12-19T06:27:00Z');
    expect(orderingStatus(biz, { timeZone: TZ, now: satEarly }).blocked).toBe(false);
    const sat4am = new Date('2026-12-19T10:00:00Z');
    expect(orderingStatus(biz, { timeZone: TZ, now: sat4am }).blocked).toBe(true);
  });

  it('horario guardado en 24 h se muestra en 12 h', () => {
    const biz = { schedule: { ...horario, lun: '09:00 - 22:00' } };
    expect(todayScheduleLabel(biz, { timeZone: TZ, now: MON_2PM }))
      .toBe('9:00 a.m. – 10:00 p.m.');
  });

  it('la firma de hora del menú cambia al cerrar (sin recargar)', () => {
    const biz = { schedule: { ...horario, lun: '09:00 a.m. - 12:00 p.m.' } };
    const before = menuTimeKey({ business: biz, categories: [], now: new Date('2026-12-14T17:59:00Z'), timeZone: TZ });
    const after = menuTimeKey({ business: biz, categories: [], now: new Date('2026-12-14T18:00:00Z'), timeZone: TZ });
    expect(before).not.toBe(after);
    expect(after.split('|')[2]).toBe('1'); // bloqueado
  });
});

describe('aviso de pedido nuevo: detección', () => {
  const orders = [
    { id: 'o1', status: 'nuevo' }, { id: 'o2', status: 'entregado' },
  ];
  it('la primera lectura nunca avisa', () => {
    expect(findNewOrders(null, orders)).toEqual([]);
  });
  it('solo ids nuevos en estado nuevo', () => {
    const prev = orderIdSet(orders);
    expect(findNewOrders(prev, orders)).toEqual([]);
    expect(findNewOrders(prev, [...orders, { id: 'o3', status: 'nuevo' }])
      .map((o) => o.id)).toEqual(['o3']);
    expect(findNewOrders(prev, [...orders, { id: 'o4', status: 'entregado' }]))
      .toEqual([]);
  });
});

describe('aviso de pedido nuevo: sonido', () => {
  it('sin WebAudio o sin interacción previa no suena ni rompe; desbloqueado suena', () => {
    expect(playNewOrderSound({})).toBe(false);
    expect(unlockNewOrderSound(null)).toBe(false);

    const instances = [];
    class FakeAudioContext {
      constructor() {
        this.state = 'suspended';
        this.currentTime = 0;
        this.destination = {};
        this.oscillators = [];
        instances.push(this);
      }
      resume() { return Promise.resolve(); } // sigue suspendido: sin gesto no hay audio
      createOscillator() {
        const osc = {
          type: '', frequency: { value: 0 },
          connect: vi.fn(), start: vi.fn(), stop: vi.fn(),
        };
        this.oscillators.push(osc);
        return osc;
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
        };
      }
    }
    const vibrate = vi.fn();
    const win = { AudioContext: FakeAudioContext, navigator: { vibrate } };
    // Contexto suspendido (aún no hubo toque): no suena.
    expect(playNewOrderSound(win)).toBe(false);
    // Tras el toque del dueño el contexto corre y el aviso suena.
    instances[0].state = 'running';
    expect(unlockNewOrderSound(win)).toBe(true);
    expect(playNewOrderSound(win)).toBe(true);
    expect(instances[0].oscillators).toHaveLength(2);
    expect(vibrate).toHaveBeenCalled();
  });
});

describe('esenciales: cableado', () => {
  it('píldora Menú junto a Pedidos/Clientes, mismo is_available que Editar menú', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain("setTab('menu')");
    expect(panel).toContain("t('pedidos_menu', 'Menú')");
    expect(panel).toContain('gridTemplateColumns: \'1fr 1fr 1fr\'');
    // Misma escritura que StoreProductsTab.toggleAvailable.
    expect(panel).toContain("sb.patch('store_products', product.id, { is_available: next })");
    const editor = read('../components/store/StoreProductsTab.jsx');
    expect(editor).toContain("patch('store_products', p.id, { is_available: !p.is_available })");
    // Buscador, interruptor accesible y reversión honesta si no guarda.
    expect(panel).toContain('role="switch"');
    expect(panel).toContain('searchMatches(q, p.name, p.description)');
    expect(panel).toContain("t('pedidos_menu_error'");
    // La pestaña Menú no depende de la tabla de pedidos.
    expect(panel).toContain("missingTable && tab !== 'menu'");
  });

  it('aviso visual + sonido en el panel y en Mi Negocio, con badge', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain('findNewOrders(knownOrderIdsRef.current, rows)');
    expect(panel).toContain('playNewOrderSound()');
    expect(panel).toContain('unlockNewOrderSound()');
    expect(panel).toContain("t('pedidos_nuevo_aviso'");
    expect(panel).toContain('countNewOrders(sb, bizId)');
    expect(panel).toContain('}, 15000);');
    const account = read('../components/AccountView.jsx');
    expect(account).toContain('playNewOrderSound()');
    expect(account).toContain('unlockNewOrderSound()');
    expect(account).toContain("tRef.current('pedidos_nuevo_aviso'");
    expect(account).toContain('setInterval(refresh, 30000)');
    expect(account).toContain('badge: newOrdersByBiz[b.id] || 0');
  });

  it('menú se ve cerrado pero no deja agregar ni confirmar', () => {
    const store = read('../components/store/BusinessStore.jsx');
    expect(store).toContain('orderingStatus(business, { timeZone, now })');
    // Opción C (15 dic 2026): sin tarjeta amarilla; el aviso es el
    // texto ámbar bajo el nombre (closedMenuNoticeText).
    expect(store).toContain('closedMenuNoticeText(orderStatus.statusText)');
    expect(store).not.toContain('#FFFBEB');
    expect(store).toContain('offHours={offHours || orderingBlocked}');
    expect(store).toContain('showOffHoursNotice={showBlockedNotice}');
    const modal = read('../components/store/ProductModal.jsx');
    expect(modal).toContain('disabled={orderingBlocked || soldOut}');
    const cart = read('../components/store/CartDrawer.jsx');
    expect(cart).toContain('const closed = closedMessage();');
    // La guarda va antes de guardar al panel / abrir WhatsApp.
    const guardIdx = cart.indexOf('const closed = closedMessage();');
    const submitIdx = cart.indexOf('submitMenuOrder(sb, payload)');
    expect(guardIdx).toBeGreaterThan(-1);
    expect(submitIdx).toBeGreaterThan(guardIdx);
    expect(cart).toContain('disabled={submitting || orderingBlocked}');
  });

  it('textos nuevos en ES y EN', () => {
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    [
      'pedidos_menu', 'pedidos_menu_agotado', 'pedidos_menu_disponible',
      'pedidos_nuevo_aviso', 'pedidos_nuevos_aviso', 'pedidos_ver_nuevos',
      'pedido_fuera_horario', 'pedido_cerrado_titulo',
      'pedido_horario_hoy',
    ].forEach((key) => {
      expect(es).toContain(`"${key}"`);
      expect(en).toContain(`"${key}"`);
    });
  });
});
