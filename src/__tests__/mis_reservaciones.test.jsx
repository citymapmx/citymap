import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  splitReservations,
  isUpcomingReservation,
  cancelMyReservation,
  MyReservationsList,
} from '../components/MyReservations.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// «Mis reservaciones» en Mi Perfil (29 Nov 2026, Jonathan): la sección
// muestra solo las reservaciones del cliente, próximas arriba, con
// cancelación (confirmación en la propia fila, sin window.confirm) y
// las canceladas en el historial.
//
// La columna `user_id` existe (la escribe `secure_reserve` con
// `p_user_id`, y la agenda del dueño la usa para avisar al cliente),
// pero Supabase está restringido (402 exceed_egress_quota) y NO se
// pudo verificar en vivo cuántas de las 38 filas lo tienen: las
// reservas de invitado nacen con `user_id` null (BookingModal manda
// `user?.id || null`), así que alguna fila puede ser de nadie. Por eso
// la consulta filtra por `user_id=eq.<uid>` Y el reparto vuelve a
// exigir `user_id` presente: una fila sin dueño nunca se muestra
// como propia.

const UID = 'user-1';
const TODAY = '2026-11-29';
const R = (over) => ({ id: 'r', user_id: UID, biz_id: 'biz1', date: '2026-12-05', time: '10:00', status: 'confirmed', service: 'Corte', ...over });

describe('splitReservations: solo las del usuario, próximas arriba', () => {
  it('una reserva sin user_id (invitado) no se muestra como propia', () => {
    const { upcoming, history } = splitReservations([R({ user_id: null }), R({ user_id: undefined })], TODAY);
    expect(upcoming).toEqual([]);
    expect(history).toEqual([]);
  });

  it('una reserva de otro usuario no se muestra', () => {
    const { upcoming, history } = splitReservations([R({ user_id: 'otro' })], TODAY, UID);
    expect(upcoming).toEqual([]);
    expect(history).toEqual([]);
  });

  it('las próximas van arriba ordenadas por fecha y hora', () => {
    const a = R({ id: 'a', date: '2026-12-10', time: '09:00' });
    const b = R({ id: 'b', date: '2026-12-05', time: '18:00' });
    const c = R({ id: 'c', date: '2026-12-05', time: '10:00' });
    const { upcoming } = splitReservations([a, b, c], TODAY);
    expect(upcoming.map((r) => r.id)).toEqual(['c', 'b', 'a']);
  });

  it('canceladas, pasadas y completadas van al historial; deleted no sale', () => {
    const rows = [
      R({ id: 'cancelada', status: 'cancelled', date: '2026-12-20' }),
      R({ id: 'pasada', date: '2026-11-01' }),
      R({ id: 'completada', status: 'completed', date: '2026-11-20' }),
      R({ id: 'borrada', status: 'deleted', date: '2026-12-20' }),
      R({ id: 'noshow', status: 'noshow', date: '2026-11-15' }),
    ];
    const { upcoming, history } = splitReservations(rows, TODAY);
    expect(upcoming).toEqual([]);
    expect(history.map((r) => r.id).sort()).toEqual(['cancelada', 'completada', 'noshow', 'pasada']);
  });

  it('pendiente futura es próxima; hoy cuenta como próxima', () => {
    expect(isUpcomingReservation(R({ status: 'pending', date: '2026-12-01' }), TODAY)).toBe(true);
    expect(isUpcomingReservation(R({ date: '2026-11-29' }), TODAY)).toBe(true);
    expect(isUpcomingReservation(R({ date: '2026-11-28' }), TODAY)).toBe(false);
    expect(isUpcomingReservation(R({ status: 'cancelled', date: '2026-12-01' }), TODAY)).toBe(false);
  });
});

describe('cancelMyReservation: cancelar verifica por relectura', () => {
  it('camino feliz: patch a cancelled + relectura en cancelled → ok', async () => {
    const patch = vi.fn(async () => [{ id: 'r1', status: 'cancelled' }]);
    const get = vi.fn(async () => [{ status: 'cancelled' }]);
    const res = await cancelMyReservation({ patch, get }, 'r1');
    expect(res.ok).toBe(true);
    expect(patch).toHaveBeenCalledWith('reservations', 'r1', { status: 'cancelled' });
    expect(get).toHaveBeenCalledWith('reservations', '?id=eq.r1&select=status');
  });

  it('bloqueo silencioso (PATCH 200 con 0 filas): la relectura sigue en confirmed → no ok', async () => {
    const patch = vi.fn(async () => []);
    const get = vi.fn(async () => [{ status: 'confirmed' }]);
    const res = await cancelMyReservation({ patch, get }, 'r1');
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('sin-cambios');
  });

  it('el patch lanza → no ok con reason error', async () => {
    const patch = vi.fn(async () => { throw new Error('HTTP 500'); });
    const res = await cancelMyReservation({ patch, get: vi.fn() }, 'r1');
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('error');
  });
});

describe('MyReservationsList: lo que pinta', () => {
  const T = { white: '#fff', text: '#111', sub: '#666', border: '#ddd', bg: '#f5f5f5' };
  const t = (k, fb) => fb;
  const bizNameById = new Map([['biz1', 'Eduardo Barber']]);

  const renderList = (list) => renderToStaticMarkup(
    React.createElement(MyReservationsList, { list, userId: UID, bizNameById, T, dark: false, t, lang: 'es', onCancel: async () => {} })
  );

  it('muestra negocio, fecha, hora y estado; el botón Cancelar solo en próximas', () => {
    const html = renderList([
      R({ id: 'prox', date: '2026-12-05', time: '10:00', status: 'confirmed' }),
      R({ id: 'hist', date: '2026-11-10', time: '09:00', status: 'cancelled' }),
    ]);
    expect(html).toContain('Mis reservaciones');
    expect(html).toContain('Próximas');
    expect(html).toContain('Historial');
    expect(html).toContain('Eduardo Barber');
    expect(html).toContain('Corte');
    expect(html).toContain('10:00 a. m.');
    expect(html).toContain('Confirmada');
    expect(html).toContain('Cancelada');
    // Un solo botón de cancelar: el de la próxima; la del historial no lo lleva
    expect(html.match(/Cancelar</g)?.length).toBe(1);
  });

  it('sin user_id no se pinta aunque venga en la lista', () => {
    const html = renderList([R({ id: 'invitado', user_id: null, service: 'ServicioInvitado' })]);
    expect(html).not.toContain('ServicioInvitado');
    expect(html).toContain('Aún no tienes reservaciones');
  });

  it('lista vacía muestra el estado vacío', () => {
    const html = renderList([]);
    expect(html).toContain('Aún no tienes reservaciones');
    expect(html).not.toContain('Próximas');
  });
});

describe('MyReservations: consulta y montaje', () => {
  it('la consulta filtra por el usuario actual y excluye deleted', () => {
    const src = read('../components/MyReservations.jsx');
    expect(src).toContain('user_id=eq.${user.id}');
    expect(src).toContain('status=neq.deleted');
  });

  it('la cancelación no usa window.confirm (no aparece en el WebView)', () => {
    const src = read('../components/MyReservations.jsx');
    expect(src).not.toMatch(/window\.confirm\s*\(/);
  });

  it('AccountView monta la sección con el usuario y los negocios', () => {
    const src = read('../components/AccountView.jsx');
    expect(src).toContain("import MyReservations from './MyReservations.jsx'");
    expect(src).toContain('<MyReservations user={user} biz={biz}');
  });

  it('las claves nuevas existen en español e inglés', async () => {
    const { TRANSLATIONS, ensureEnglishTranslations } = await import('../lib/i18n.js');
    await ensureEnglishTranslations();
    for (const k of [
      'cuenta_mis_reservaciones', 'cuenta_reservaciones_proximas', 'cuenta_reservaciones_historial',
      'cuenta_reservaciones_vacio', 'cuenta_reservaciones_cargando', 'cuenta_reservaciones_cancelar',
      'cuenta_reservaciones_cancelar_pregunta', 'cuenta_reservaciones_si_cancelar', 'cuenta_reservaciones_cancelando',
      'cuenta_reservaciones_cancelada', 'cuenta_reservaciones_no_cancelada', 'cuenta_reservaciones_pendiente',
      'cuenta_reservaciones_confirmada', 'cuenta_reservaciones_cancelada_estado', 'cuenta_reservaciones_completada',
      'cuenta_reservaciones_no_asistio', 'cuenta_reservaciones_todo_el_dia',
    ]) {
      expect(TRANSLATIONS.es[k]).toBeTruthy();
      expect(TRANSLATIONS.en[k]).toBeTruthy();
    }
  });
});
