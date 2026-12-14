// Fusión de pestañas del Admin (14 dic 2026, aprobada por Jonathan):
// «📊 Actividad» y «📈 Visitas» quedan en una sola sección
// «Actividad»: visitas arriba (analítica propia de la #751:
// visitas por día/ciudad, búsquedas top, salidas por tipo, última
// sección, hoy/7/30 días) y negocios abajo (actividad de negocios
// de siempre). Se conserva lo de la #752: lazyWithTimeout, esqueleto,
// boundary local con Reintentar y precarga al tocar. Nada de la
// sección se descarga hasta entrar a ella, y el id viejo
// "site-analytics" redirige a la fusionada.
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import {
  ADMIN_TAB_TABLES,
  isAdminTabReady,
  missingAdminTables,
  resolveAdminTab,
} from '../lib/adminLoad.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const panel = read('../components/AdminPanel.jsx');

describe('Admin: una sola pestaña Actividad, visitas arriba y negocios abajo', () => {
  it('la barra trae Actividad una vez y ya no trae Visitas', () => {
    expect(panel.match(/\["activity", "📊 Actividad"\]/g)).toHaveLength(1);
    expect(panel).not.toContain('["site-analytics", "📈 Visitas"]');
    expect(panel).not.toContain('{tab === "site-analytics"');
  });

  it('dentro de la sección, visitas se pinta antes que negocios', () => {
    const section = panel.slice(panel.indexOf('{tab === "activity" && ('));
    expect(section.indexOf('<AdminSiteAnalyticsTab')).toBeGreaterThan(-1);
    expect(section.indexOf('<AdminSiteAnalyticsTab'))
      .toBeLessThan(section.indexOf('<AdminActivityTab'));
    // Negocios conserva su detalle al presionar una fila, con
    // vuelta a la misma sección fusionada.
    expect(section).toContain('openAnalytics(id, "activity")');
  });

  it('cada bloque conserva lazy, esqueleto y boundary local propio', () => {
    expect(panel).toContain("const AdminActivityTab = lazyWithTimeout(() => import('./admin/AdminActivityTab.jsx'))");
    expect(panel).toContain("const AdminSiteAnalyticsTab = lazyWithTimeout(() => import('./admin/AdminSiteAnalyticsTab.jsx'))");
    expect(panel).toContain('<ErrorBoundary resetKey="activity-visitas" autoRetry={false}>');
    expect(panel).toContain('<ErrorBoundary resetKey="activity-negocios" autoRetry={false}>');
    // Si un bloque falla, su Reintentar no tumba el otro ni el panel.
    expect(panel).toContain('<ErrorBoundary resetKey={tab} autoRetry={false}>');
  });

  it('ningún bloque pierde datos ni funciones de su pestaña vieja', () => {
    const visitas = read('../components/admin/AdminSiteAnalyticsTab.jsx');
    for (const literal of [
      '📈 Visitas y búsquedas', 'Visitas por día', 'Visitas por ciudad',
      'Búsquedas más hechas', 'Salidas por tipo',
      'Última sección vista antes de salir', 'SITE_ANALYTICS_PERIODS',
      'aggregateSiteAnalytics', 'Reintentar', 'Actualizar',
    ]) {
      expect(visitas).toContain(literal);
    }
    const negocios = read('../components/admin/AdminActivityTab.jsx');
    for (const literal of [
      '📊 Actividad de Negocios', 'Sin tráfico', 'Bajo tráfico', 'Activos',
      'Buscar negocio...', 'Últimos 7 días', 'Todo el tiempo',
      'Todas las ciudades', 'Más vistas primero', 'Cargar más',
    ]) {
      expect(negocios).toContain(literal);
    }
  });
});

describe('Admin: la sección fusionada sigue perezosa', () => {
  it('abrir el Admin no descarga nada de la sección', () => {
    expect(missingAdminTables('welcome', new Set())).toEqual([]);
    expect(ADMIN_TAB_TABLES.activity).toEqual(['businesses', 'analytics']);
    expect(missingAdminTables('activity', new Set())).toEqual(['businesses', 'analytics']);
    expect(missingAdminTables('activity', new Set(['businesses', 'analytics']))).toEqual([]);
  });

  it('las visitas de arriba no esperan las tablas de negocios', () => {
    // Solo el bloque de negocios muestra esqueleto mientras llegan
    // businesses + analytics; visitas pide sus filas al montarse.
    expect(panel).toContain('const showTabSkeleton = tabLoading && tab !== "activity";');
    expect(panel).toContain('{tabLoading ? <AdminTabSkeleton /> : (');
    expect(isAdminTabReady('activity', new Set())).toBe(false);
    expect(isAdminTabReady('activity', new Set(['businesses', 'analytics']))).toBe(true);
  });

  it('al tocar la pestaña se precargan los dos chunks, sin datos', () => {
    expect(panel).toContain('onPointerDown={() => preloadAdminTab(id)}');
    expect(panel).toContain('AdminSiteAnalyticsTab.preload?.()');
    expect(panel).toContain('AdminActivityTab.preload?.()');
    const welcome = read('../components/admin/AdminWelcomeTab.jsx');
    expect(welcome).toContain('{ id: "activity", icon: "📊", label: "Actividad" }');
    expect(welcome).not.toContain('site-analytics');
  });
});

describe('Admin: enlaces viejos a Visitas redirigen a Actividad', () => {
  it('resolveAdminTab mapea el id eliminado y deja los demás igual', () => {
    expect(resolveAdminTab('site-analytics')).toBe('activity');
    expect(resolveAdminTab('activity')).toBe('activity');
    expect(resolveAdminTab('biz')).toBe('biz');
    expect(resolveAdminTab('welcome')).toBe('welcome');
  });

  it('todo cambio de pestaña y la precarga pasan por el alias', () => {
    expect(panel).toContain('const setTab = useCallback((id) => setTabState(resolveAdminTab(id)), []);');
    expect(panel).toContain('if (resolveAdminTab(id) === "activity")');
  });

  it('las tablas del id viejo son las de la sección fusionada', () => {
    expect(missingAdminTables('site-analytics', new Set()))
      .toEqual(missingAdminTables('activity', new Set()));
    expect(isAdminTabReady('site-analytics', new Set(['businesses', 'analytics']))).toBe(true);
  });
});
