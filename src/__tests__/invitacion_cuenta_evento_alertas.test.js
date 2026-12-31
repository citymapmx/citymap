import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import {
  shouldShowEventInvite,
  diffEventChanges,
  buildChangeAlert,
  eventSnapshot,
  INVITE_COOLDOWN_MS,
} from '../lib/eventChangeAlerts.js';

const NOW = new Date('2026-12-31T18:00:00Z').getTime();
const event = {
  id: 'ev1', title: 'Junior H', slug: 'zapopan-junior-h', city_slug: 'zapopan',
  date: '2027-01-23', end_date: null, time: '21:00', status: 'approved',
  venue_name: 'Plaza Nuevo Progreso', venue_address: 'Av. ...', price_type: 'paid', price: '$740',
};

describe('tarjeta de invitación a crear cuenta (opción A)', () => {
  it('se muestra sin sesión en evento público vigente', () => {
    expect(shouldShowEventInvite({ user: null, authChecked: true, event, dismissedAt: 0, now: NOW })).toBe(true);
  });
  it('no se muestra con sesión ni antes de resolver la sesión', () => {
    expect(shouldShowEventInvite({ user: { id: 'u1' }, authChecked: true, event, now: NOW })).toBe(false);
    expect(shouldShowEventInvite({ user: null, authChecked: false, event, now: NOW })).toBe(false);
  });
  it('no vuelve en 7 días si la cerró, y sí después', () => {
    expect(shouldShowEventInvite({ user: null, authChecked: true, event, dismissedAt: NOW - 1000, now: NOW })).toBe(false);
    expect(shouldShowEventInvite({ user: null, authChecked: true, event, dismissedAt: NOW - INVITE_COOLDOWN_MS - 1, now: NOW })).toBe(true);
  });
  it('no en eventos privados ni pasados', () => {
    expect(shouldShowEventInvite({ user: null, authChecked: true, event: { ...event, is_private: true }, now: NOW })).toBe(false);
    expect(shouldShowEventInvite({ user: null, authChecked: true, event: { ...event, visibility: 'private' }, now: NOW })).toBe(false);
    expect(shouldShowEventInvite({ user: null, authChecked: true, event: { ...event, date: '2026-01-01' }, now: NOW })).toBe(false);
  });
  it('la tarjeta va sobre la ficha de evento, no detrás (incógnito 31 dic 2026)', () => {
    const card = fs.readFileSync(new URL('../components/EventAccountInviteCard.jsx', import.meta.url), 'utf8');
    const detail = fs.readFileSync(new URL('../components/modals/EventDetailModal.jsx', import.meta.url), 'utf8');
    const cardZ = Number(card.match(/position: 'fixed', inset: 0, zIndex: (\d+)/)?.[1]);
    const detailZ = Number(detail.match(/zIndex: (\d+), overflowY: "auto"/)?.[1]);
    expect(detailZ).toBeGreaterThan(0);
    expect(cardZ).toBeGreaterThan(detailZ);
  });
});

describe('alertas de cambio en favoritos', () => {
  it('sin foto previa no avisa (primera vez solo se guarda)', () => {
    expect(diffEventChanges(null, event)).toEqual([]);
  });
  it('sin cambios no avisa, nulos y vacíos equivalen', () => {
    const snap = { ...eventSnapshot(event), end_date: null };
    expect(diffEventChanges(snap, event)).toEqual([]);
  });
  it('detecta fecha, lugar y precio por grupo', () => {
    const snap = eventSnapshot(event);
    expect(diffEventChanges(snap, { ...event, date: '2027-01-24' })).toEqual(['fecha']);
    expect(diffEventChanges(snap, { ...event, venue_name: 'Auditorio Telmex' })).toEqual(['lugar']);
    expect(diffEventChanges(snap, { ...event, price: '$990' })).toEqual(['precio']);
    expect(diffEventChanges(snap, { ...event, date: '2027-01-24', price_type: 'gratis', price: '' })).toEqual(['fecha', 'precio']);
  });
  it('el aviso dice qué cambió con el valor nuevo', () => {
    const alert = buildChangeAlert({ ...event, date: '2027-01-24' }, ['fecha']);
    expect(alert.title).toContain('Junior H');
    expect(alert.body).toContain('Cambió la fecha');
    expect(alert.body).toContain('24 ene 2027');
    expect(alert.body).toContain('9:00 p. m.');
    expect(alert.deepLink).toContain('junior-h');
  });
  it('precio gratis y lugar nuevo se anuncian sin inventar', () => {
    const alert = buildChangeAlert({ ...event, venue_name: 'Auditorio Telmex', price_type: 'gratis', price: '' }, ['lugar', 'precio']);
    expect(alert.body).toContain('el lugar y el precio');
    expect(alert.body).toContain('Auditorio Telmex');
    expect(alert.body).toContain('gratis');
  });
  it('sin cambio no hay aviso', () => {
    expect(buildChangeAlert(event, [])).toBeNull();
  });
});
