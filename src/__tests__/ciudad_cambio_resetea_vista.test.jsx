import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { isDirectCategoryPath, isBusinessDetailPath } from '../lib/categoryRouting.js';
import { sectionPathForCity } from '../lib/sectionRouting.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Cambiar de ciudad abría Tiendas en vez del inicio (29 nov 2026,
// captura de Jonathan: «¡Buen domingo! Zapopan» con «Tiendas en
// Zapopan» debajo, tras varias ciudades). Causa raíz: la categoría
// activa (activeCat) nunca se reseteaba al cambiar de ciudad — el
// envoltorio de setActiveCity (App.jsx:440) no reconocía la ruta
// directa de categoría (/:ciudad/:categoria) ni el detalle de negocio
// (/:ciudad/:slug) como inicio, la URL vieja se quedaba y el efecto de
// categoría re-derivaba la categoría anterior sobre la ciudad nueva.
// Además el envoltorio no reseteaba ningún estado de vista (categoría,
// búsqueda, detalle abierto, scroll).
describe('cambiar de ciudad abre el inicio, no la categoría anterior', () => {
  it('la ruta directa de categoría y el detalle van a la home de la ciudad nueva', () => {
    // Clasificación del envoltorio: ambas se reconocen como inicio.
    expect(isDirectCategoryPath('/guadalajara/compras')).toBe(true);
    expect(isDirectCategoryPath('/guadalajara/c/compras')).toBe(false);
    expect(isBusinessDetailPath('/guadalajara/el-tentempie')).toBe(true);
    expect(isBusinessDetailPath('/guadalajara/el-tentempie/reservar')).toBe(true);
    // En .world llevan el prefijo de país.
    expect(isDirectCategoryPath('/mx/guadalajara/compras', true)).toBe(true);
    expect(isBusinessDetailPath('/mx/guadalajara/el-tentempie', true)).toBe(true);
    expect(isBusinessDetailPath('/mx/guadalajara/el-tentempie/reservar', true)).toBe(true);
  });

  it('el detalle no se confunde con secciones ni rutas de sistema', () => {
    expect(isBusinessDetailPath('/guadalajara')).toBe(false);
    expect(isBusinessDetailPath('/mapa/guadalajara')).toBe(false);
    expect(isBusinessDetailPath('/eventos/tepic')).toBe(false);
    expect(isBusinessDetailPath('/revista/tepic')).toBe(false);
    expect(isBusinessDetailPath('/evento/tepic')).toBe(false);
    expect(isBusinessDetailPath('/negocios')).toBe(false);
    expect(isBusinessDetailPath('/tours')).toBe(false);
    // Otras sub-rutas del detalle quedan fuera a propósito.
    expect(isBusinessDetailPath('/guadalajara/el-tentempie/menu')).toBe(false);
    expect(isBusinessDetailPath('/guadalajara/el-tentempie/extra')).toBe(false);
    // La categoría directa nunca es detalle, en ningún dominio.
    expect(isBusinessDetailPath('/guadalajara/restaurantes')).toBe(false);
    expect(isBusinessDetailPath('/mx/guadalajara/restaurantes', true)).toBe(false);
  });

  it('las secciones se quedan en su sección y las páginas de sistema no navegan', () => {
    expect(sectionPathForCity('/revista/tepic', 'guadalajara')).toBe('/revista/guadalajara');
    expect(sectionPathForCity('/eventos/tepic', 'guadalajara')).toBe('/eventos/guadalajara');
    expect(sectionPathForCity('/mapa/tepic', 'guadalajara')).toBe('/mapa/guadalajara');
    // Categoría y detalle no son sección: el envoltorio los manda a home.
    expect(sectionPathForCity('/guadalajara/compras', 'tepic')).toBeNull();
    expect(sectionPathForCity('/guadalajara/el-tentempie', 'tepic')).toBeNull();
    expect(sectionPathForCity('/negocios', 'tepic')).toBeNull();
    expect(sectionPathForCity('/tours', 'tepic')).toBeNull();
  });

  it('el envoltorio clasifica categoría directa y detalle como inicio', () => {
    const app = read('../App.jsx');
    const start = app.indexOf('setActiveCity: (s) => {');
    expect(start).toBeGreaterThan(0);
    const wrapper = app.slice(start, app.indexOf('loadData(s);', start));
    expect(wrapper).toContain('isDirectCategoryPath(location.pathname, IS_WORLD)');
    expect(wrapper).toContain('isBusinessDetailPath(location.pathname, IS_WORLD)');
    // La forma /c/ de la app sigue cubierta.
    expect(wrapper).toContain('includes("/c/")');
  });

  it('la rama home resetea la vista antes de navegar (mismo orden que navigate("home"))', () => {
    const app = read('../App.jsx');
    const start = app.indexOf('setActiveCity: (s) => {');
    const wrapper = app.slice(start, app.indexOf('loadData(s);', start));
    const homeAt = wrapper.indexOf('if (isOnHomePath || requireCitySelection) {');
    expect(homeAt).toBeGreaterThan(0);
    const homeBranch = wrapper.slice(homeAt, wrapper.indexOf('} else if (sectionPath)'));
    const order = [
      'window.scrollTo(0, 0)',
      'setActiveCat("explorar")',
      'setSearch("")',
      'setSelected(null)',
      'setSelectedEvent(null)',
      'setEventNotFound(null)',
      'setMapPin(null)',
      'routerNavigate(newPath',
    ];
    let prev = -1;
    for (const piece of order) {
      const at = homeBranch.indexOf(piece);
      expect(at, piece).toBeGreaterThan(prev);
      prev = at;
    }
    // La navegación sigue antes del cambio de ciudad en el store (para
    // que el splash «Preparando {ciudad}» se dispare bien): eso vive
    // fuera de la rama, después de ella.
    expect(wrapper.indexOf('routerNavigate(newPath')).toBeLessThan(wrapper.indexOf('setActiveCity(s);'));
  });

  it('la rama de sección conserva la sección pero limpia búsqueda y detalle', () => {
    const app = read('../App.jsx');
    const start = app.indexOf('setActiveCity: (s) => {');
    const wrapper = app.slice(start, app.indexOf('loadData(s);', start));
    const sectionAt = wrapper.indexOf('} else if (sectionPath) {');
    expect(sectionAt).toBeGreaterThan(0);
    const sectionBranch = wrapper.slice(sectionAt);
    expect(sectionBranch).toContain('setSearch("")');
    expect(sectionBranch).toContain('setSelected(null)');
    expect(sectionBranch).toContain('setSelectedEvent(null)');
    expect(sectionBranch).toContain('setEventNotFound(null)');
    expect(sectionBranch).toContain('setMapPin(null)');
    expect(sectionBranch).toContain('routerNavigate(sectionPath');
    // activeCat NO se toca en la rama de sección: los chips del Mapa
    // siguen filtrando la ciudad nueva.
    expect(sectionBranch).not.toContain('setActiveCat("explorar")');
  });
});
