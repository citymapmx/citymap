import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { homeKeepAliveState } from '../lib/homeKeepAlive.js';

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(join(here, rel), 'utf8');

// 13 dic 2026 (Jonathan, captura Android con los tres puntos):
// «cuando estoy en el inicio y regreso vuelve a cargar y aparece eso
// por un segundo». HomeView se desmontaba al salir a otra sección y
// se remontaba al volver, enseñando el cargador de ruta aunque el
// chunk y los datos ya estaban en memoria/caché (tandas #715/#717).
// Ahora el inicio de ciudad queda montado una vez visitado (como
// Revista) y solo se oculta; los tres puntos quedan para el
// arranque en frío.
describe('inicio sin recarga: keep-alive de HomeView', () => {
  it('primera visita al inicio: se monta y es visible, sin fondo', () => {
    expect(homeKeepAliveState({ showHomeView: true, isGlobalHome: false, showDetail: false, homeMounted: false }))
      .toEqual({ shouldMount: true, visible: true, background: false });
  });

  it('al salir a otra sección sigue montado, oculto y en fondo (animaciones pausadas)', () => {
    expect(homeKeepAliveState({ showHomeView: false, isGlobalHome: false, showDetail: false, homeMounted: true }))
      .toEqual({ shouldMount: true, visible: false, background: true });
  });

  it('al regresar al inicio ya está montado y visible: pinta lo que hay, sin cargador', () => {
    expect(homeKeepAliveState({ showHomeView: true, isGlobalHome: false, showDetail: false, homeMounted: true }))
      .toEqual({ shouldMount: true, visible: true, background: false });
  });

  it('enlace frío sin pasar por el inicio: no se monta ni descarga su chunk (ficha lenta S2)', () => {
    expect(homeKeepAliveState({ showHomeView: false, isGlobalHome: false, showDetail: true, homeMounted: false }).shouldMount).toBe(false);
    expect(homeKeepAliveState({ showHomeView: false, isGlobalHome: false, showDetail: false, homeMounted: false }).shouldMount).toBe(false);
  });

  it('muro global: el inicio de ciudad no se monta y, si ya se visitó, queda oculto', () => {
    expect(homeKeepAliveState({ showHomeView: true, isGlobalHome: true, showDetail: false, homeMounted: false }))
      .toEqual({ shouldMount: false, visible: false, background: true });
    expect(homeKeepAliveState({ showHomeView: true, isGlobalHome: true, showDetail: false, homeMounted: true }).visible).toBe(false);
  });

  it('bajo la ficha sigue visible como fondo, igual que antes', () => {
    expect(homeKeepAliveState({ showHomeView: true, isGlobalHome: false, showDetail: true, homeMounted: true }))
      .toEqual({ shouldMount: true, visible: true, background: true });
  });

  it('cableado: AppRouter mantiene HomeView montada y oculta fuera del inicio', () => {
    const router = read('../router/AppRouter.jsx');
    expect(router).toContain("import { homeKeepAliveState, keepAliveSettled } from '../lib/homeKeepAlive.js';");
    expect(router).toContain('const [homeMounted, setHomeMounted] = useState(');
    expect(router).toContain('homeKeepAlive.shouldMount');
    expect(router).toContain("display: homeKeepAlive.visible ? undefined : 'none'");
    expect(router).toContain('<HomeView isBackground={homeKeepAlive.background} />');
    // Ya no se monta solo cuando la ruta es de inicio (eso era el remontaje).
    expect(router).not.toContain('showHomeView && (isGlobalHome ? <GlobalHomeView />');
  });

  it('cableado: HomeView vive en su propio Suspense, fuera del de las demás rutas', () => {
    const router = read('../router/AppRouter.jsx');
    const homeAt = router.indexOf('<HomeView isBackground={homeKeepAlive.background} />');
    const eventsAt = router.indexOf('EVENTOS (keep-alive)', homeAt);
    const revistaAt = router.indexOf('REVISTA (keep-alive)', homeAt);
    const otherRoutesAt = router.indexOf('ALL OTHER ROUTES', homeAt);
    expect(homeAt).toBeGreaterThan(-1);
    // Eventos y Revista (keep-alive, Suspense propio cada una) y el
    // resto de rutas van DESPUÉS del inicio: cargar otra sección no
    // tapa ni desmonta el inicio ya pintado.
    expect(eventsAt).toBeGreaterThan(homeAt);
    expect(revistaAt).toBeGreaterThan(eventsAt);
    expect(otherRoutesAt).toBeGreaterThan(revistaAt);
  });
});
