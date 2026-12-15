import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { closedMenuNoticeText, orderingStatus } from '../lib/orderSchedule.js';
import { translateDynamicStatus } from '../lib/i18n.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Cerrado en el menú sin tarjeta amarilla (opción C, 15 dic 2026,
// Jonathan, tras ver Campomar Puerto Vallarta): solo el texto ámbar
// bajo el nombre, «Cerrado · Abre hoy 12:30 p. m.», una sola mención
// del horario. El menú cerrado sigue visible sin poder agregar ni
// confirmar (eso lo cubre pedidos_esenciales.test.jsx).
describe('closedMenuNoticeText: aviso corto de cerrado', () => {
  it('abre hoy / mañana / otro día, hora en 12 h con a. m. / p. m.', () => {
    expect(closedMenuNoticeText('Cerrado, abre hoy a las 12:30pm'))
      .toBe('Cerrado · Abre hoy 12:30 p. m.');
    expect(closedMenuNoticeText('Cerrado, abre hoy a las 9:00am'))
      .toBe('Cerrado · Abre hoy 9:00 a. m.');
    expect(closedMenuNoticeText('Cerrado, abre mañana a la 1:00pm'))
      .toBe('Cerrado · Abre mañana 1:00 p. m.');
    expect(closedMenuNoticeText('Cerrado, abre el lunes a las 9:00am'))
      .toBe('Cerrado · Abre el lunes 9:00 a. m.');
    expect(closedMenuNoticeText('Cerrado, abre el miércoles a las 8:00am'))
      .toBe('Cerrado · Abre el miércoles 8:00 a. m.');
  });

  it('abre pronto conserva los minutos y antepone «Cerrado»', () => {
    expect(closedMenuNoticeText('Abre pronto (30m)'))
      .toBe('Cerrado · Abre pronto (30m)');
  });

  it('sin patrón conocido no inventa: devuelve el texto o «Cerrado»', () => {
    expect(closedMenuNoticeText('Cerrado')).toBe('Cerrado');
    expect(closedMenuNoticeText('')).toBe('Cerrado');
    expect(closedMenuNoticeText(null)).toBe('Cerrado');
    expect(closedMenuNoticeText(undefined)).toBe('Cerrado');
  });

  it('sale de la lógica de horario existente (Campomar: abre 12:30 p. m.)', () => {
    // Martes 15 dic 2026, 11:26 en Puerto Vallarta (America/Mazatlan,
    // UTC-7) = 18:26Z; horario diario 12:30 p. m. – 10:30 p. m.
    const dia = '12:30 p.m. - 10:30 p.m.';
    const biz = {
      schedule: {
        lun: dia, mar: dia, mie: dia, jue: dia, vie: dia, sab: dia, dom: dia,
      },
    };
    const status = orderingStatus(biz, {
      timeZone: 'America/Mazatlan',
      now: new Date('2026-12-15T18:26:00Z'),
    });
    expect(status.blocked).toBe(true);
    expect(closedMenuNoticeText(status.statusText))
      .toBe('Cerrado · Abre hoy 12:30 p. m.');
  });
});

describe('aviso de cerrado en inglés (translateDynamicStatus)', () => {
  it('traduce la opción C completa', () => {
    expect(translateDynamicStatus('Cerrado · Abre hoy 12:30 p. m.', 'en'))
      .toBe('Closed · Opens today 12:30 p.m.');
    expect(translateDynamicStatus('Cerrado · Abre mañana 9:00 a. m.', 'en'))
      .toBe('Closed · Opens tomorrow 9:00 a.m.');
    expect(translateDynamicStatus('Cerrado · Abre el lunes 9:00 a. m.', 'en'))
      .toBe('Closed · Opens on Monday 9:00 a.m.');
    expect(translateDynamicStatus('Cerrado · Abre pronto (30m)', 'en'))
      .toBe('Closed · Opening soon (30m)');
  });

  it('en español devuelve null (el texto ya está en español)', () => {
    expect(translateDynamicStatus('Cerrado · Abre hoy 12:30 p. m.', 'es')).toBeNull();
  });
});

describe('BusinessStore: sin tarjeta amarilla, texto ámbar bajo el nombre', () => {
  const store = read('../components/store/BusinessStore.jsx');

  it('la tarjeta amarilla ya no existe en el menú', () => {
    expect(store).not.toContain('#FFFBEB');
    expect(store).not.toContain('#FDE68A');
    expect(store).not.toContain("t('pedido_cerrado_titulo'");
    expect(store).not.toContain("t('pedido_horario_hoy'");
  });

  it('el aviso va bajo el nombre, ámbar, solo cuando está bloqueado', () => {
    expect(store).toContain('closedMenuNoticeText(orderStatus.statusText)');
    expect(store).toContain("'#B45309'");
    expect(store).toContain("'#FBBF24'");
    // El bloqueo de pedidos no cambia: sigue sin agregar ni confirmar.
    expect(store).toContain('offHours={offHours || orderingBlocked}');
    expect(store).toContain('showOffHoursNotice={showBlockedNotice}');
  });
});
