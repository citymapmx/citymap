import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  businessMatchesManageKey,
  canAccessManageBusiness,
  findManageBusiness,
  parseManageKey,
  resolveManageBusiness,
} from '../lib/ownerDashboardLink.js';
import { buildBookingMessage } from '../lib/bookingNotifications.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

const BARBARELLA = {
  id: 'biz-barbarella',
  name: 'Barbarella',
  slug: 'guadalajara-barbarella',
  owner_id: 'jonathan',
  user_id: null,
  plan: 'fideliza',
  status: 'approved',
};
const OTRO = {
  id: 'biz-otro',
  name: 'Otro',
  slug: 'tepic-otro',
  owner_id: 'jonathan',
  user_id: null,
  plan: 'elite',
  status: 'approved',
};
const AJENO = {
  id: 'biz-ajeno',
  name: 'Ajeno',
  slug: 'zapopan-ajeno',
  owner_id: 'otra-cuenta',
  user_id: null,
  plan: 'fideliza',
  status: 'approved',
};

describe('push de reservación abre Reservaciones, no el inicio', () => {
  it('el payload enlaza al panel del negocio correcto', () => {
    const msg = buildBookingMessage({
      reservation: {
        client_name: 'Jonathan Arana',
        date: '2026-12-20',
        time: '18:00',
        service: 'Corte',
      },
      business: BARBARELLA,
    });
    expect(msg.title).toBe('Nueva reservación pendiente');
    expect(msg.deepLink).toBe('/manage/guadalajara-barbarella');
    expect(parseManageKey(msg.deepLink)).toBe('guadalajara-barbarella');
  });

  it('parsea solo /manage/<clave> y casa por id, slug o slug corto', () => {
    expect(parseManageKey('/manage/guadalajara-barbarella')).toBe('guadalajara-barbarella');
    expect(parseManageKey('/manage/')).toBeNull();
    expect(parseManageKey('/mipanel')).toBeNull();
    expect(parseManageKey('/guadalajara/barbarella')).toBeNull();
    expect(businessMatchesManageKey(BARBARELLA, 'biz-barbarella')).toBe(true);
    expect(businessMatchesManageKey(BARBARELLA, 'guadalajara-barbarella')).toBe(true);
    expect(businessMatchesManageKey(BARBARELLA, 'barbarella')).toBe(true);
    expect(businessMatchesManageKey(BARBARELLA, 'otro')).toBe(false);
  });

  it('dueño con varios negocios: abre el de la URL, no el primero', () => {
    expect(findManageBusiness([OTRO, BARBARELLA], 'guadalajara-barbarella')).toBe(BARBARELLA);
    expect(resolveManageBusiness({
      ownedList: [OTRO, BARBARELLA],
      key: 'guadalajara-barbarella',
      userId: 'jonathan',
    })).toBe(BARBARELLA);
    // Dueño por user_id también entra.
    expect(canAccessManageBusiness(
      { ...BARBARELLA, owner_id: null, user_id: 'jonathan' },
      { userId: 'jonathan' },
    )).toBe(true);
  });

  it('admin abre un negocio que no está en «mis negocios»', () => {
    expect(resolveManageBusiness({
      ownedList: [],
      fetchedBiz: AJENO,
      key: 'zapopan-ajeno',
      userId: 'admin-jonathan',
      isAdmin: true,
    })).toBe(AJENO);
  });

  it('ajeno sin admin y sin sesión no abren nada', () => {
    expect(resolveManageBusiness({
      ownedList: [],
      fetchedBiz: AJENO,
      key: 'zapopan-ajeno',
      userId: 'alguien',
      isAdmin: false,
    })).toBeNull();
    expect(resolveManageBusiness({
      ownedList: [BARBARELLA],
      key: 'guadalajara-barbarella',
      userId: null,
      isAdmin: true,
    })).toBeNull();
  });

  it('cableado: la vista espera sesión y resuelve en frío, sin ir al inicio', () => {
    const view = read('../views/OwnerDashboardView.jsx');
    expect(view).toContain('parseManageKey(location.pathname)');
    expect(view).toContain('if (!authChecked)');
    expect(view).toContain('loadMyBiz(user.id)');
    expect(view).toContain('getBusinessBySlugOrId(manageKey, isUuid)');
    expect(view).toContain('resolveManageBusiness({');
    expect(view).toContain("setResolveState('sin_sesion')");
    expect(view).toContain("setResolveState('sin_acceso')");
    expect(view).not.toContain('if (!ownerView) {\n      navigate("home");');
    // La agenda de reservaciones sigue siendo el destino.
    expect(view).toContain('<ReservationsAgenda ownerView={ownerView}');
  });

  it('cableado: el arranque no manda owner_dashboard a la ciudad/inicio', () => {
    const app = read('../App.jsx');
    expect(app).toContain('else if (v === "owner_dashboard")');
    expect(app).not.toContain('navigate("owner_dashboard")');
    const init = read('../hooks/useAppInitialization.js');
    expect(init).toContain('if (p.startsWith("/manage/")) return "owner_dashboard";');
    expect(init).toContain('manage = segments[1];');
  });

  it('pedido sigue enlazando a /mipanel y reserva a /manage', () => {
    const order = read('../lib/orderNotifications.js');
    const booking = read('../lib/bookingNotifications.js');
    expect(order).toContain("deepLink: '/mipanel'");
    expect(booking).toContain('deepLink: `/manage/${business.slug || business.id}`');
  });
});
