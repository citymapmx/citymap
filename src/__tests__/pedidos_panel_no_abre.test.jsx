import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { lazyWithTimeout } from '../lib/lazyWithTimeout.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// «No se ordenó y si le presiono ya no abre, solo se actualiza ahí»
// (14 dic 2026 noche, Jonathan, iPhone, tras la #761): su app seguía
// con el JS anterior a la #761 en memoria (orden viejo, sin «Mis
// pedidos» — producción ya servía lo nuevo) y al tocar «Pedidos» el
// chunk viejo del panel ya no existía en el servidor. El import()
// rechazaba, React.lazy guardaba la promesa rechazada para siempre y
// el error subía al boundary de la ruta, que remontaba/recargaba Mi
// Perfil sin abrir el panel. Arreglo: los dos paneles de pedidos se
// cargan con lazyWithTimeout (tope, reintentos, fallo no guardado),
// con boundary de modal propio y fallback visible, y se precargan al
// tocar la fila.
describe('panel de pedidos: no se queda sin abrir tras un despliegue', () => {
  it('AccountView carga Pedidos y Mis pedidos con lazyWithTimeout, no React.lazy pelado', () => {
    const src = read('../components/AccountView.jsx');
    expect(src).toContain("const OwnerOrdersPanel = lazyWithTimeout(() => import('./owner/OwnerOrdersPanel.jsx'))");
    expect(src).toContain("const MyOrdersPanel = lazyWithTimeout(() => import('./MyOrdersPanel.jsx'))");
    expect(src).not.toMatch(/= lazy\(/);
  });

  it('AdminBizTab carga el mismo panel con lazyWithTimeout', () => {
    const src = read('../components/admin/AdminBizTab.jsx');
    expect(src).toContain("const OwnerOrdersPanel = lazyWithTimeout(() => import('../owner/OwnerOrdersPanel.jsx'))");
    expect(src).not.toMatch(/= lazy\(/);
  });

  it('cada panel va en su boundary de modal: el fallo no remonta Mi Perfil', () => {
    const src = read('../components/AccountView.jsx');
    const boundaries = src.match(/<ErrorBoundary autoRetry=\{false\}>/g) || [];
    // 3 desde Herramientas (15 dic 2026): Pedidos, Mis pedidos y el
    // panel de Herramientas, cada uno en su boundary de modal.
    expect(boundaries.length).toBe(3);
    // Fallback visible mientras baja el chunk (antes null: el tap no
    // mostraba nada y parecía que no abría).
    expect(src).toContain('fallback={panelLoadingFallback}');
    expect(src).not.toContain('<Suspense fallback={null}>\n              <MyOrdersPanel');
  });

  it('la fila precarga el chunk al tocarla (pointerdown)', () => {
    const src = read('../components/AccountView.jsx');
    expect(src).toContain('onPointerDown={() => preloadPanelForAct(act)}');
    expect(src).toContain('OwnerOrdersPanel.preload?.()');
    expect(src).toContain('MyOrdersPanel.preload?.()');
  });

  it('si el chunk falla una vez, el siguiente intento reimporta (no guarda el rechazo)', async () => {
    const Panel = () => null;
    let calls = 0;
    const importFn = vi.fn(async () => {
      calls += 1;
      if (calls === 1) throw new Error('Importing a module script failed.');
      return { default: Panel };
    });
    // retries 0 para aislar el «fallo no guardado» de los reintentos
    // internos con espera de loadLazyModule.
    const LazyPanel = lazyWithTimeout(importFn, { retries: 0 });
    LazyPanel.preload();
    await vi.waitFor(() => expect(importFn).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 0));
    // preload traga el error; el render siguiente debe reintentar el
    // import (React.lazy habría relanzado el mismo rechazo guardado).
    let thrown = null;
    try { LazyPanel({}); } catch (e) { thrown = e; }
    expect(thrown).toBeInstanceOf(Promise);
    await thrown;
    expect(importFn).toHaveBeenCalledTimes(2);
    expect(LazyPanel({})).toBeTruthy();
  });
});
