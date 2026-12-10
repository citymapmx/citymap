import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// Actividad del admin: al abrir, siempre Últimos 7 días y Más vistas
// primero, solo los primeros 10 negocios y cargando de 10 en 10
// (pedido de Jonathan, 10 dic 2026, con captura de la Actividad ya en
// blanco). El resumen sigue contando todos los negocios, no solo los
// visibles.
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('AdminActivityTab: al abrir, últimos 7 días y más vistas primero', () => {
  const src = read('../components/admin/AdminActivityTab.jsx');

  it('el periodo por defecto es Últimos 7 días, no 30', () => {
    expect(src).toContain('useState("7")');
    expect(src).not.toContain('useState("30")');
    expect(src).toContain('<option value="7">Últimos 7 días</option>');
  });

  it('el orden por defecto es Más vistas primero, no menos vistas', () => {
    expect(src).toContain('useState("views_desc")');
    expect(src).not.toContain('useState("views_asc")');
    expect(src).toContain('<option value="views_desc">↓ Más vistas primero</option>');
  });

  it('los demás órdenes siguen disponibles para cambiarlos a mano', () => {
    expect(src).toContain('<option value="views_asc">↑ Menos vistas primero</option>');
    expect(src).toContain('<option value="name">A-Z por nombre</option>');
    expect(src).toContain('<option value="30">Últimos 30 días</option>');
    expect(src).toContain('<option value="90">Últimos 90 días</option>');
    expect(src).toContain('<option value="all">Todo el tiempo</option>');
  });
});

describe('AdminActivityTab: paginación de 10 en 10', () => {
  const src = read('../components/admin/AdminActivityTab.jsx');

  it('la página es de 10 y la lista renderiza solo los visibles', () => {
    expect(src).toContain('const PAGE_SIZE = 10');
    expect(src).toContain('useState(PAGE_SIZE)');
    expect(src).toContain('bizWithViews.slice(0, visibleCount)');
    expect(src).toContain('{visibleBiz.map(b => {');
    expect(src).not.toContain('{bizWithViews.map(b => {');
  });

  it('«Cargar más» suma 10 y solo aparece si quedan negocios por mostrar', () => {
    expect(src).toContain('Cargar más');
    expect(src).toContain('setVisibleCount(c => c + PAGE_SIZE)');
    expect(src).toContain('visibleCount < bizWithViews.length');
  });

  it('al cambiar cualquier filtro la lista vuelve a los primeros 10', () => {
    expect(src).toContain('setVisibleCount(PAGE_SIZE)');
    expect(src).toContain('[search, period, cityFilter, sortBy]');
  });

  it('se ve cuántos se muestran del total filtrado', () => {
    expect(src).toContain('Mostrando {visibleBiz.length} de {bizWithViews.length} negocios');
  });

  it('el conteo del resumen sigue sobre TODOS los filtrados, no solo los visibles', () => {
    // stats se calcula desde bizWithViews (la lista completa filtrada),
    // nunca desde visibleBiz.
    expect(src).toContain('bizWithViews.filter(b => b.views <= TRAFFIC_THRESHOLDS.dead)');
    expect(src).not.toContain('visibleBiz.filter');
  });
});

describe('AdminActivityTab: la paginación no toca lo que ya estaba', () => {
  const src = read('../components/admin/AdminActivityTab.jsx');

  it('filas blancas compactas, solo el conteo, y el toque abre el detalle', () => {
    expect(src).toContain('onOpenAnalytics');
    expect(src).toContain('role="button"');
    expect(src).toContain('padding: "12px 14px"');
    expect(src).not.toContain('#111111');
    expect(src).not.toContain('CARD_BG');
  });

  it('el número de visitas sigue con color por tráfico y el botón de eliminar sigue', () => {
    expect(src).toContain('trafficColor(b.views)');
    expect(src).toContain('deleteBiz(b.id, b.name)');
    expect(src).toContain('e.stopPropagation()');
  });

  it('«Todo el tiempo» sigue pidiendo la historia completa bajo demanda', () => {
    expect(src).toContain('load("analytics-all")');
  });
});
