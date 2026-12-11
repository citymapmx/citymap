import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  buildAdminNotifItems,
  countUnreadAdminNotifs,
  getAdminNotifsLastSeen,
  markAdminNotifsSeen,
  ensureAdminNotifsSeenMark,
  getDismissedAdminNotifIds,
  ADMIN_NOTIFS_SEEN_KEY,
  ADMIN_NOTIFS_DISMISSED_KEY,
} from '../lib/adminNotifs.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Punto rojo de «Notificaciones de Admin» sin ver (11 dic 2026,
// Jonathan: la notificación «Pedido por WhatsApp» sí llegó «pero no
// se puso el punto rojo en las notificaciones y no me doy cuenta
// hasta que me meto»).
//
// Se guarda en el dispositivo la fecha/hora de la última apertura
// de la lista; hay no leídas si algún ítem (usuario, negocio o
// pedido) es más reciente que esa marca y no está descartado. El
// punto sale en la fila «Notificaciones de Admin» del perfil y en
// la pestaña «Mi Perfil». Al abrir la lista, la marca se actualiza
// y el punto desaparece. La primera vez, sin marca, el historial
// viejo no enciende el punto.

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    map,
  };
}

const MARCA = new Date('2026-12-11T15:00:00.000Z');
const items = buildAdminNotifItems({
  profiles: [{ id: 'u1', name: 'Ruben Perez', city: 'Guadalajara', created_at: '2026-12-10T00:00:00Z' }],
  businesses: [{ id: 'b1', name: 'Estación Sushi', status: 'approved', city_slug: 'tepic', created_at: '2026-12-11T14:00:00Z' }],
  orders: [{ id: 'a1', biz_id: 'biz-fresas', city_slug: 'tepic', created_at: '2026-12-11T15:44:00Z' }],
  orderBusinesses: [{ id: 'biz-fresas', name: 'Fresas con crema Tepic', city_slug: 'tepic' }],
});

describe('punto rojo de Notificaciones de Admin sin ver', () => {
  it('un ítem más reciente que la marca de última apertura enciende el punto', () => {
    // Solo el pedido (15:44) es posterior a la marca (15:00).
    expect(countUnreadAdminNotifs(items, MARCA, [])).toBe(1);
  });

  it('sin ítems posteriores a la marca no hay punto', () => {
    expect(countUnreadAdminNotifs(items, new Date('2026-12-11T16:00:00Z'), [])).toBe(0);
    // Un ítem exactamente en la marca ya se vio al abrir.
    expect(countUnreadAdminNotifs(items, new Date('2026-12-11T15:44:00Z'), [])).toBe(0);
  });

  it('primera vez, sin marca: el historial viejo no enciende el punto', () => {
    expect(countUnreadAdminNotifs(items, null, [])).toBe(0);
    const storage = fakeStorage();
    const ahora = new Date('2026-12-11T15:45:00.000Z');
    const marca = ensureAdminNotifsSeenMark(storage, ahora);
    expect(marca).toEqual(ahora);
    expect(storage.map.get(ADMIN_NOTIFS_SEEN_KEY)).toBe(ahora.toISOString());
    expect(countUnreadAdminNotifs(items, getAdminNotifsLastSeen(storage), [])).toBe(0);
    // Y la marca ya creada no se mueve en chequeos posteriores.
    expect(ensureAdminNotifsSeenMark(storage, new Date('2026-12-12T00:00:00Z'))).toEqual(ahora);
  });

  it('abrir la lista actualiza la marca y limpia el punto', () => {
    const storage = fakeStorage({ [ADMIN_NOTIFS_SEEN_KEY]: MARCA.toISOString() });
    expect(countUnreadAdminNotifs(items, getAdminNotifsLastSeen(storage), [])).toBe(1);
    markAdminNotifsSeen(storage, new Date('2026-12-11T15:45:00.000Z'));
    expect(getAdminNotifsLastSeen(storage)).toEqual(new Date('2026-12-11T15:45:00.000Z'));
    expect(countUnreadAdminNotifs(items, getAdminNotifsLastSeen(storage), [])).toBe(0);
  });

  it('un ítem descartado no cuenta como no leído', () => {
    expect(countUnreadAdminNotifs(items, MARCA, ['o_a1'])).toBe(0);
    const storage = fakeStorage({ [ADMIN_NOTIFS_DISMISSED_KEY]: JSON.stringify(['o_a1']) });
    expect(getDismissedAdminNotifIds(storage)).toEqual(['o_a1']);
    expect(countUnreadAdminNotifs(items, MARCA, getDismissedAdminNotifIds(storage))).toBe(0);
  });

  it('marca corrupta o ausente se trata como primera vez (sin punto)', () => {
    const storage = fakeStorage({ [ADMIN_NOTIFS_SEEN_KEY]: 'no-es-fecha' });
    expect(getAdminNotifsLastSeen(storage)).toBeNull();
    expect(countUnreadAdminNotifs(items, getAdminNotifsLastSeen(storage), [])).toBe(0);
  });

  it('el chequeo corre solo para el admin y re-lee la marca tras consultar', () => {
    const hook = read('../hooks/useAdminNotifUnread.js');
    expect(hook).toContain('isAdminUser(user, profile)');
    // Tanda 2 de la auditoría de desperdicio: el chequeo pide solo lo
    // posterior a la marca, filtrado en servidor.
    expect(hook).toContain('loadAdminNotifItems(sb, { sinceIso: mark.toISOString() })');
    expect(hook).toContain('countUnreadAdminNotifs(items, lastSeen, dismissed)');
    // La marca se re-lee después de la consulta para que abrir la
    // lista durante el chequeo no reviva el punto.
    expect(hook.indexOf('loadAdminNotifItems(sb,')).toBeLessThan(hook.indexOf('getAdminNotifsLastSeen()'));
    const app = read('../App.jsx');
    expect(app).toContain('useAdminNotifUnread()');
  });

  it('abrir la lista marca visto y limpia el conteo; descartar sigue igual', () => {
    const src = read('../components/AdminNotifs.jsx');
    expect(src).toContain('markAdminNotifsSeen()');
    expect(src).toContain('setUnreadAdminNotifCount(0)');
    expect(src).toContain('ADMIN_NOTIFS_DISMISSED_KEY');
  });

  it('el punto sale en la fila «Notificaciones de Admin» y en la pestaña «Mi Perfil»', () => {
    const account = read('../components/AccountView.jsx');
    expect(account).toMatch(/act === "admin_notifs" && unreadAdminNotifCount > 0/);
    expect(account).toContain('background: "#FF3B30"');
    const nav = read('../components/BottomNav.jsx');
    expect(nav).toMatch(/unreadNotifCount > 0 \|\| unreadAdminNotifCount > 0/);
    expect(nav).toContain('background: "#FF3B30"');
  });
});
