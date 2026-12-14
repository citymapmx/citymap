// «Quise entrar a mi actividad y no entra» (14 dic 2026, justo tras
// fusionar la #751 analítica propia y pedirle Mi Perfil → Panel de
// administración → 📈 Visitas).
//
// «Mi actividad» en el código es el encabezado de sección de Mi
// Perfil (Mis Favoritos, Notificaciones y, con admin,
// Notificaciones de Admin); en el Admin la pestaña es «📊
// Actividad», junto a la nueva «📈 Visitas». La ruta de Mi Perfil ya
// iba protegida (lazyWithTimeout + RouteLoader + boundary del
// router), pero las pestañas del Admin eran el único lazy() pelado
// de las secciones, con Suspense fallback null y sin boundary
// local:
//  - import() colgado al reanudar iOS: cuerpo en blanco para
//    siempre, el toque parecía muerto («no entra»).
//  - import() fallido tras un despliegue (chunk viejo que ya no
//    existe): React.lazy guarda la promesa rechazada para siempre,
//    cada toque a Actividad/Visitas volvía a tirar el mismo error
//    y el boundary global remontaba toda la app.
// Arreglo: pestañas con lazyWithTimeout (timeout + reintentos, el
// fallo se limpia), esqueleto visible mientras baja el chunk,
// boundary local por pestaña (Reintentar en el lugar, la barra de
// pestañas sigue usable) y precarga al tocar (pointerdown) del
// panel desde Mi Perfil y de cada pestaña, como la barra inferior.
import fs from 'node:fs';
import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { lazyWithTimeout } from '../lib/lazyWithTimeout.js';
import AdminWelcomeTab from '../components/admin/AdminWelcomeTab.jsx';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const T = { text: '#111', sub: '#666', bg: '#fff', white: '#fff', border: '#eee', dark: false };

describe('Admin: Actividad/Visitas entran aunque el chunk tarde o falle', () => {
  const panel = read('../components/AdminPanel.jsx');

  it('ninguna pestaña usa lazy() pelado: todas con lazyWithTimeout', () => {
    expect(panel).not.toMatch(/= lazy\(\(\) => import\('\.\/admin\//);
    for (const tab of ['AdminActivityTab', 'AdminSiteAnalyticsTab', 'AdminWelcomeTab', 'AdminDashboardTab']) {
      expect(panel).toContain(`const ${tab} = lazyWithTimeout(() => import('./admin/${tab}.jsx'))`);
    }
    expect(panel).toContain('from "../lib/lazyWithTimeout.js"');
  });

  it('mientras baja el chunk se ve esqueleto, no cuerpo en blanco', () => {
    expect(panel).not.toContain('<Suspense fallback={null}>');
    expect(panel).toContain('function AdminTabSkeleton()');
    expect(panel).toContain('<Suspense fallback={<AdminTabSkeleton />}>');
    // Actividad fusionada: el esqueleto de tablas ya no bloquea
    // toda la sección (visitas entra sin esperar negocios).
    expect(panel).toContain('{showTabSkeleton && <AdminTabSkeleton />}');
  });

  it('un fallo de pestaña se queda en la pestaña, con Reintentar', () => {
    expect(panel).toContain('import ErrorBoundary from "./ErrorBoundary.jsx"');
    expect(panel).toContain('<ErrorBoundary resetKey={tab} autoRetry={false}>');
    // La barra de pestañas queda fuera del boundary: se puede salir
    // a otra pestaña y resetKey limpia el error al cambiar.
    expect(panel.indexOf('onPointerDown={() => preloadAdminTab(id)}'))
      .toBeLessThan(panel.indexOf('<ErrorBoundary resetKey={tab}'));
  });

  it('precarga al tocar: barra de pestañas y accesos de Inicio', () => {
    expect(panel).toContain('activity: AdminActivityTab');
    // Actividad fusionada: al tocar se precargan los dos chunks
    // (visitas y negocios) y el id viejo de Visitas cae aquí.
    expect(panel).toContain('AdminSiteAnalyticsTab.preload?.()');
    expect(panel).toContain('AdminActivityTab.preload?.()');
    expect(panel).toContain('resolveAdminTab(id) === "activity"');
    expect(panel).toContain('ADMIN_TAB_PRELOAD[id]?.preload?.()');
    expect(panel).toContain('onPreloadTab={preloadAdminTab}');
    const welcome = read('../components/admin/AdminWelcomeTab.jsx');
    expect(welcome).toContain('onPointerDown={() => onPreloadTab?.(item.id)}');
    const html = renderToStaticMarkup(<AdminWelcomeTab setTab={() => {}} onPreloadTab={() => {}} T={T} />);
    expect(html).toContain('Actividad');
  });

  it('el chunk que falla una vez se puede reintentar (no queda rechazado)', async () => {
    let calls = 0;
    const LazyTab = lazyWithTimeout(async () => {
      calls += 1;
      if (calls === 1) throw new Error('Failed to fetch dynamically imported module');
      return { default: () => <div>Actividad de Negocios</div> };
    }, { retries: 0 });
    const tryRender = () => {
      try { return renderToStaticMarkup(<LazyTab />); } catch { return null; }
    };
    expect(tryRender()).toBeNull(); // suspende: primer import en vuelo
    await new Promise((r) => setTimeout(r, 0)); // el import falla y se limpia
    expect(tryRender()).toBeNull(); // reintento: import nuevo, no el rechazado
    await new Promise((r) => setTimeout(r, 0));
    expect(tryRender()).toContain('Actividad de Negocios');
    expect(calls).toBe(2);
  });
});

describe('Mi Perfil: «Mi actividad» y entrada al Admin', () => {
  it('la sección sigue con Favoritos, Notificaciones y Notificaciones de Admin', () => {
    const account = read('../components/AccountView.jsx');
    expect(account).toContain('title: t("cuenta_mi_actividad", "Mi actividad")');
    expect(account).toContain('act: "favs"');
    expect(account).toContain('act: "user_notifs"');
    expect(account).toContain('act: "admin_notifs"');
    expect(account).toContain('else if (act === "favs") navigate("favs")');
    expect(account).toContain('else if (act === "admin_notifs") navigate("admin_notifs")');
  });

  it('el botón Admin de Mi Perfil y el flotante precargan el panel al tocar', () => {
    const app = read('../App.jsx');
    expect(app).toContain('const preloadAdminPanel = () => { AdminPanel.preload?.(); };');
    expect(app).toContain('onPointerDown={preloadAdminPanel}');
    expect(app).toContain('onPreloadAdmin={preloadAdminPanel}');
    const router = read('../router/AppRouter.jsx');
    expect(router).toContain('onPreloadAdmin={onPreloadAdmin}');
    const account = read('../components/AccountView.jsx');
    expect(account).toContain('onPointerDown={() => onPreloadAdmin?.()} onClick={() => setShowAdmin(true)}');
  });
});
