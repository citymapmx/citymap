import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  buildOwnerPanelPath,
  buildOwnerPanelUrl,
  isOwnerPanelPath,
  ownerPanelSlug,
  parseOwnerPanelSlug,
  resolveOwnerPanelBiz,
} from '../lib/ownerPanelLink.js';
import { isBusinessDetailPath } from '../lib/categoryRouting.js';
import { isAuroraCovered } from '../lib/auroraCovered.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// 15 dic 2026, Jonathan: título «Panel de administración» (la píldora
// Pedidos se queda), enlace directo propio por negocio en ruta corta
// citymap.mx/<slug>/panel sin prefijo de ciudad, solo el dueño puede
// entrar, y citymap.mx/herramientas directo a Herramientas.
const BIZ = {
  id: 'biz-1', name: 'Tostadas Raúl', slug: 'tepic-tostadas-raul',
  city_slug: 'tepic', owner_id: 'dueno-1', plan: 'elite', status: 'approved',
};

describe('enlace directo al Panel de administración', () => {
  it('ruta corta sin prefijo de ciudad', () => {
    expect(ownerPanelSlug(BIZ)).toBe('tostadas-raul');
    expect(buildOwnerPanelPath(BIZ)).toBe('/tostadas-raul/panel');
    expect(buildOwnerPanelUrl(BIZ, 'https://citymap.mx')).toBe('https://citymap.mx/tostadas-raul/panel');
    expect(buildOwnerPanelPath({ id: 'biz-2', slug: 'tostadas-raul', city_slug: 'tepic' })).toBe('/tostadas-raul/panel');
  });

  it('reconoce solo /<slug>/panel', () => {
    expect(isOwnerPanelPath('/tostadas-raul/panel')).toBe(true);
    expect(parseOwnerPanelSlug('/tostadas-raul/panel')).toBe('tostadas-raul');
    expect(isOwnerPanelPath('/tepic/tostadas-raul/panel')).toBe(false);
    expect(isOwnerPanelPath('/tostadas-raul')).toBe(false);
    expect(isOwnerPanelPath('/cuenta/panel')).toBe(false);
    expect(isOwnerPanelPath('/herramientas/panel')).toBe(false);
    expect(isBusinessDetailPath('/tostadas-raul/panel')).toBe(false);
    expect(isAuroraCovered({ pathname: '/tostadas-raul/panel' })).toBe(true);
    expect(isAuroraCovered({ pathname: '/herramientas' })).toBe(true);
  });

  it('solo el dueño entra', () => {
    expect(resolveOwnerPanelBiz([BIZ], 'tostadas-raul', 'dueno-1')).toBe(BIZ);
    expect(resolveOwnerPanelBiz([BIZ], 'tepic-tostadas-raul', 'dueno-1')).toBe(BIZ);
    expect(resolveOwnerPanelBiz([{ ...BIZ, owner_id: null, user_id: 'dueno-1' }], 'tostadas-raul', 'dueno-1')).toBeTruthy();
    // Otro usuario, sin sesión o negocio ajeno: nada.
    expect(resolveOwnerPanelBiz([BIZ], 'tostadas-raul', 'otro')).toBeNull();
    expect(resolveOwnerPanelBiz([BIZ], 'tostadas-raul', null)).toBeNull();
    expect(resolveOwnerPanelBiz([], 'tostadas-raul', 'dueno-1')).toBeNull();
    expect(resolveOwnerPanelBiz(null, 'tostadas-raul', 'dueno-1')).toBeNull();
  });

  it('router: /<slug>/panel y /herramientas, fuera de inicio/ficha', () => {
    const router = read('../router/AppRouter.jsx');
    expect(router).toContain('path="/:slug/panel"');
    expect(router).toContain('path="/herramientas"');
    expect(router).toContain('isOwnerPanelPath(pathname)) return false');
    expect(router).toContain("'/herramientas']");
    const view = read('../views/OwnerPanelView.jsx');
    expect(view).toContain('resolveOwnerPanelBiz(myBizList, slug, user?.id)');
    expect(view).toContain('canReceivePanelOrders(biz)');
    expect(view).toContain('noindex');
  });

  it('título Panel de administración, píldora Pedidos se queda', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain("t('pedidos_panel_administracion', 'Panel de administración')");
    // La píldora sigue diciendo Pedidos.
    expect(panel).toContain("{t('pedidos_titulo', 'Pedidos')}{counts.nuevo > 0");
    // Botón para copiar el enlace directo propio.
    expect(panel).toContain('buildOwnerPanelUrl(biz, window.location.origin)');
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    ['pedidos_panel_administracion', 'pedidos_panel_enlace_copiar', 'pedidos_panel_solo_dueno', 'pedidos_panel_sin_acceso']
      .forEach((key) => {
        expect(es).toContain(`"${key}"`);
        expect(en).toContain(`"${key}"`);
      });
    expect(es).toContain('"pedidos_panel_administracion": "Panel de administración"');
  });
});
