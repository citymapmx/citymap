import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  buildOwnerPanelPath,
  buildOwnerPanelUrl,
  isLegacyOwnerPanelPath,
  isOwnerPanelPath,
  myPanelState,
} from '../lib/ownerPanelLink.js';
import { isBusinessDetailPath } from '../lib/categoryRouting.js';
import { isAuroraCovered } from '../lib/auroraCovered.js';
import { citySlugFromPath, crossDomainCityUrl } from '../lib/seoRoutes.js';
import { isGhostSavedCity, isStayOnInitialPath } from '../lib/initialRoute.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// 15 dic 2026, Jonathan: enlace general citymap.mx/mipanel (reemplaza
// /<negocio>/panel de la #773, que en enlace frío se leía como
// ciudad+ficha y no abría: caso /barbarella/panel). Tres casos:
// 1) sin sesión, pantalla de iniciar sesión sin perder el destino;
// 2) con sesión sin negocio registrado, mensaje + registrar negocio;
// 3) con negocio registrado, abre directo su Panel de administración
// (varios: selector). Título «Panel de administración» y píldora
// Pedidos se quedan; /herramientas directo se queda.
// Barbarella tal como está en base: fideliza, approved, dueño la
// cuenta admin de Jonathan.
const BARBARELLA = {
  id: 'biz-barbarella', name: 'Barbarella', slug: 'guadalajara-barbarella',
  city_slug: 'guadalajara', owner_id: 'admin-jonathan', user_id: null,
  plan: 'fideliza', status: 'approved',
};
const OTRO = {
  id: 'biz-otro', name: 'Tostadas Raúl', slug: 'tepic-tostadas-raul',
  city_slug: 'tepic', owner_id: 'admin-jonathan', plan: 'elite', status: 'approved',
};

describe('enlace general /mipanel al Panel de administración', () => {
  it('la ruta buena es /mipanel y el enlace copiado es citymap.mx/mipanel', () => {
    expect(buildOwnerPanelPath()).toBe('/mipanel');
    expect(buildOwnerPanelUrl('https://citymap.mx')).toBe('https://citymap.mx/mipanel');
    expect(isOwnerPanelPath('/mipanel')).toBe(true);
    expect(isOwnerPanelPath('/mipanel/')).toBe(true);
    // La ruta por negocio ya no es el panel: es la vieja que redirige.
    expect(isOwnerPanelPath('/barbarella/panel')).toBe(false);
    expect(isLegacyOwnerPanelPath('/barbarella/panel')).toBe(true);
    expect(isLegacyOwnerPanelPath('/tepic/tostadas-raul/panel')).toBe(false);
    expect(isLegacyOwnerPanelPath('/cuenta/panel')).toBe(false);
    expect(isLegacyOwnerPanelPath('/herramientas/panel')).toBe(false);
    expect(isBusinessDetailPath('/mipanel')).toBe(false);
    expect(isBusinessDetailPath('/barbarella/panel')).toBe(false);
    expect(isBusinessDetailPath('/guadalajara/barbarella')).toBe(true);
    expect(isAuroraCovered({ pathname: '/mipanel' })).toBe(true);
    expect(isAuroraCovered({ pathname: '/barbarella/panel' })).toBe(true);
    expect(isAuroraCovered({ pathname: '/herramientas' })).toBe(true);
  });

  it('caso 3: con negocio registrado abre directo (Jonathan/Barbarella)', () => {
    const state = myPanelState([BARBARELLA], 'admin-jonathan');
    expect(state.status).toBe('listo');
    expect(state.biz).toBe(BARBARELLA);
    // Dueño por user_id también entra.
    expect(myPanelState([{ ...BARBARELLA, owner_id: null, user_id: 'admin-jonathan' }], 'admin-jonathan').status).toBe('listo');
  });

  it('caso 1: sin sesión no hay panel ni datos', () => {
    expect(myPanelState([BARBARELLA], null)).toEqual({ status: 'sin_sesion', biz: null, options: [] });
    expect(myPanelState([], undefined).status).toBe('sin_sesion');
  });

  it('caso 2: con sesión sin negocio registrado, sin panel ni datos', () => {
    expect(myPanelState([], 'alguien')).toEqual({ status: 'sin_negocio', biz: null, options: [] });
    expect(myPanelState(null, 'alguien').status).toBe('sin_negocio');
    // Un negocio ajeno en la lista nunca se muestra a un no-dueño.
    expect(myPanelState([BARBARELLA], 'otro-usuario').status).toBe('sin_negocio');
  });

  it('negocio registrado sin plan que reciba pedidos: sin panel todavía', () => {
    expect(myPanelState([{ ...BARBARELLA, plan: 'free' }], 'admin-jonathan').status).toBe('sin_plan');
    expect(myPanelState([{ ...BARBARELLA, plan: 'pro' }], 'admin-jonathan').status).toBe('sin_plan');
    expect(myPanelState([{ ...BARBARELLA, status: 'pending' }], 'admin-jonathan').status).toBe('sin_plan');
  });

  it('varios negocios elegibles: selector y abre el elegido', () => {
    const state = myPanelState([BARBARELLA, OTRO], 'admin-jonathan');
    expect(state.status).toBe('elegir');
    expect(state.options).toEqual([BARBARELLA, OTRO]);
    expect(myPanelState([BARBARELLA, OTRO], 'admin-jonathan', OTRO.id).biz).toBe(OTRO);
    // Elegir uno ajeno o inexistente no abre nada: sigue el selector.
    expect(myPanelState([BARBARELLA, OTRO], 'admin-jonathan', 'biz-ajeno').status).toBe('elegir');
    // Uno elegible y otro sin plan: abre directo el elegible.
    expect(myPanelState([BARBARELLA, { ...OTRO, plan: 'free' }], 'admin-jonathan').biz).toBe(BARBARELLA);
  });

  it('enlace frío: /mipanel y la ruta vieja no se leen como ciudad/ficha', () => {
    const init = read('../hooks/useAppInitialization.js');
    // /mipanel y /herramientas son rutas del sistema, no ciudad.
    expect(init).toContain('"herramientas", "mipanel"');
    expect(init).toContain('return "mipanel"');
    expect(init).toContain('return "herramientas"');
    // La ruta vieja no guarda ciudad ni busca la ficha «<slug>-panel».
    expect(init).toContain('isLegacyOwnerPanelPath(path)');
    expect(citySlugFromPath('/mipanel')).toBe('');
    expect(citySlugFromPath('/herramientas')).toBe('');
    expect(citySlugFromPath('/barbarella/panel')).toBe('');
    expect(citySlugFromPath('/guadalajara/barbarella')).toBe('guadalajara');
    expect(crossDomainCityUrl('/mipanel', true)).toBeNull();
    expect(crossDomainCityUrl('/barbarella/panel', true)).toBeNull();
    const app = read('../App.jsx');
    expect(app).toContain("'/herramientas', '/mipanel']");
  });

  it('router: /mipanel abre el panel, /<slug>/panel redirige, /herramientas sigue', () => {
    const router = read('../router/AppRouter.jsx');
    expect(router).toContain('path="/mipanel"');
    expect(router).toContain('<Route path="/:slug/panel" element={<Navigate to={OWNER_PANEL_PATH} replace />} />');
    expect(router).not.toContain('path="/:slug/panel" element={<OwnerPanelView');
    expect(router).toContain('path="/herramientas"');
    expect(router).toContain('setShowAddBiz={setShowAddBiz}');
  });

  it('vista: tres casos, login sin perder destino y registrar negocio existente', () => {
    const view = read('../views/OwnerPanelView.jsx');
    expect(view).toContain('myPanelState(myBizList, user?.id, selectedBizId)');
    expect(view).toContain("state.status === 'sin_sesion'");
    expect(view).toContain("state.status === 'sin_negocio'");
    expect(view).toContain("state.status === 'elegir'");
    // Sin sesión: login sobre /mipanel (no navega fuera); al iniciar,
    // la misma vista carga negocios y abre el panel.
    expect(view).toContain('loginAutoOpenedRef');
    expect(view).toContain('loadMyBiz(user.id)');
    // Sin negocio: acción al flujo existente de registrar negocio.
    expect(view).toContain('setShowAddBiz(true)');
    expect(view).toContain("t('pedidos_panel_registrar_negocio', 'Registrar mi negocio')");
    expect(view).toContain('noindex');
  });

  it('encabezado negocio+sección, píldora Pedidos sin conteo y copiar /mipanel', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    // A limpio (21 dic 2026): negocio manda, sección debajo, sin
    // badge ni conteo repetido en la píldora.
    expect(panel).toContain('{biz?.name}');
    expect(panel).toContain("{t('pedidos_titulo', 'Pedidos')}");
    expect(panel).not.toContain('counts.nuevo > 0');
    expect(panel).toContain('buildOwnerPanelUrl(window.location.origin)');
    expect(panel).not.toContain('buildOwnerPanelUrl(biz');
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    ['pedidos_panel_administracion', 'pedidos_panel_enlace_copiar', 'pedidos_panel_solo_dueno',
      'pedidos_panel_sin_acceso', 'pedidos_panel_registrar_negocio', 'pedidos_panel_sin_plan',
      'pedidos_panel_elegir_negocio']
      .forEach((key) => {
        expect(es).toContain(`"${key}"`);
        expect(en).toContain(`"${key}"`);
      });
    expect(es).toContain('"pedidos_panel_administracion": "Panel de administración"');
    expect(es).toContain('"pedidos_panel_registrar_negocio": "Registrar mi negocio"');
  });
  it('arranque: vista mipanel/herramientas NO cae en navigate("home")', () => {
    // Causa raíz del «no me abre» tras la #774 (15 dic 2026): el
    // despacho de vista inicial en App.jsx no tenía mipanel ni
    // herramientas y caía en navigate("home"), sacando del panel
    // al inicio en cuanto terminaba el arranque. El chunk servido
    // en vivo traía la ruta /mipanel, pero el arranque la pisaba.
    const app = read('../App.jsx');
    expect(app).toContain('else if (v === "mipanel" || v === "herramientas")');
    const branch = app.indexOf('else if (v === "mipanel" || v === "herramientas")');
    const homeFallback = app.indexOf('else navigate("home");', branch);
    expect(branch).toBeGreaterThan(-1);
    expect(homeFallback).toBeGreaterThan(branch);
    expect(isStayOnInitialPath('/mipanel')).toBe(true);
    expect(isStayOnInitialPath('/herramientas')).toBe(true);
  });

  it('ciudad fantasma guardada se sana al abrir /mipanel directo', () => {
    const cities = [{ slug: 'guadalajara' }, { slug: 'tepic' }, { slug: 'paris' }];
    expect(isGhostSavedCity('barbarella', cities)).toBe(true);
    expect(isGhostSavedCity('guadalajara', cities)).toBe(false);
    expect(isGhostSavedCity('paris', cities)).toBe(false);
    // Sin lista de ciudades (sin red) no se declara fantasma.
    expect(isGhostSavedCity('barbarella', [])).toBe(false);
    expect(isGhostSavedCity(null, cities)).toBe(false);
    const app = read('../App.jsx');
    expect(app).toContain('isGhostSavedCity(savedCity, useDataStore.getState().cities)');
    expect(app).toContain('localStorage.removeItem("cg_city_slug")');
  });

  it('panel limpio A: negocio una línea, resumen turno+hoy, sin Ver corte ni recargar', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    // Negocio en una línea en teléfono.
    expect(panel).toContain("fontSize: 'clamp(18px, 5.6vw, 24px)'");
    expect(panel).toContain("whiteSpace: 'nowrap', overflow: 'hidden'");
    // Sin hora de apertura en Pedidos ni duplicados (21 dic 2026).
    expect(panel).not.toContain("t('pedidos_turno_abierto_desde'");
    expect(panel).not.toContain("t('pedidos_ver_corte'");
    expect(panel).not.toContain("t('pedidos_actualizar'");
    expect(panel).toContain('headerMenuOpen');
    // Botón corto «Imprimir», misma función.
    expect(panel).toContain("t('pedidos_imprimir_ticket', 'Imprimir')");
    expect(panel).not.toContain('Imprimir ticket');
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    expect(es).toContain('"pedidos_imprimir_ticket": "Imprimir"');
    expect(en).toContain('"pedidos_imprimir_ticket": "Print"');
    // Sin píldora Clientes dentro; Mi Negocio → Clientes sigue.
    expect(panel).not.toContain("setTab('clientes')");
    expect(panel).toContain("const customersOnly = initialTab === 'clientes';");
    const account = read('../components/AccountView.jsx');
    expect(account).toContain("setOrdersTab('clientes'); setOrdersBiz(b)");
    expect(account).toContain('initialTab={ordersTab}');
    // Flujo de cocina (20 dic 2026): siguiente paso grande.
    expect(panel).toContain('pedidos_aceptar_preparar');
    expect(panel).toContain('pedidos_marcar_listo');
    expect(panel).toContain('changeStatus(order, next)');
  });
});
