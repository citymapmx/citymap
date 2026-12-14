import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseEventsPath, eventsKeepAliveState } from '../lib/eventsKeepAlive.js';

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(join(here, rel), 'utf8');

// 13 dic 2026 (Jonathan, captura Android con los tres puntos):
// «Cuando te regresas de la tarjeta de un evento sale así tampoco se
// guarda la sección de eventos y si abres uno muy abajo y te regresas
// se situa al inicio de los eventos». EventsView vivía en <Routes>
// bajo el Suspense compartido: la carga del overlay de detalle la
// desmontaba, la página se acortaba y el scroll caía a cero. Ahora
// Eventos queda montada una vez visitada (como Inicio #718 y
// Revista), en su propio Suspense, y la posición se repone al cerrar
// la ficha.
describe('eventos sin recarga: keep-alive de EventsView', () => {
  it('rutas de la sección: /eventos, /eventos/:ciudad y el alias /explorar', () => {
    expect(parseEventsPath('/eventos')).toEqual({ city: '' });
    expect(parseEventsPath('/eventos/guadalajara')).toEqual({ city: 'guadalajara' });
    expect(parseEventsPath('/explorar')).toEqual({ city: '' });
    expect(parseEventsPath('/explorar/tepic')).toEqual({ city: 'tepic' });
    expect(parseEventsPath('/evento/guadalajara/un-evento')).toBeNull();
    expect(parseEventsPath('/guadalajara')).toBeNull();
    expect(parseEventsPath('/mapa/guadalajara')).toBeNull();
  });

  it('primera visita a Eventos: se monta y es visible, sin fondo', () => {
    expect(eventsKeepAliveState({ isEventsPath: true, showDetail: false, eventsMounted: false }))
      .toEqual({ shouldMount: true, visible: true, background: false });
  });

  it('bajo la ficha del evento sigue visible como fondo (animaciones pausadas)', () => {
    expect(eventsKeepAliveState({ isEventsPath: true, showDetail: true, eventsMounted: true }))
      .toEqual({ shouldMount: true, visible: true, background: true });
  });

  it('al salir a otra sección sigue montada, oculta y en fondo; al volver pinta lo que hay', () => {
    expect(eventsKeepAliveState({ isEventsPath: false, showDetail: false, eventsMounted: true }))
      .toEqual({ shouldMount: true, visible: false, background: true });
    expect(eventsKeepAliveState({ isEventsPath: true, showDetail: false, eventsMounted: true }))
      .toEqual({ shouldMount: true, visible: true, background: false });
  });

  it('enlace frío a la ficha sin pasar por Eventos: no se monta ni descarga su chunk', () => {
    expect(eventsKeepAliveState({ isEventsPath: false, showDetail: true, eventsMounted: false }).shouldMount).toBe(false);
    expect(eventsKeepAliveState({ isEventsPath: false, showDetail: false, eventsMounted: false }).shouldMount).toBe(false);
  });

  it('cableado: AppRouter mantiene EventsView montada y oculta fuera de la sección', () => {
    const router = read('../router/AppRouter.jsx');
    expect(router).toContain("import { parseEventsPath, eventsKeepAliveState } from '../lib/eventsKeepAlive.js';");
    expect(router).toContain('const [eventsMounted, setEventsMounted] = useState(isEventsPath);');
    expect(router).toContain('eventsKeepAlive.shouldMount');
    expect(router).toContain("display: eventsKeepAlive.visible ? undefined : 'none'");
    expect(router).toContain('inert={eventsKeepAlive.visible && showDetail ? true : undefined}');
    expect(router).toContain('<EventsView isBackground={eventsKeepAlive.background} />');
    // Ya no se monta dentro de <Routes> (eso era el remontaje): las
    // rutas de la sección solo evitan la redirección del "*".
    expect(router).not.toContain('element={<EventsView />}');
    expect(router).toContain('<Route path="/eventos/:city" element={null} />');
    expect(router).toContain('<Route path="/explorar/:city" element={null} />');
  });

  it('cableado: Eventos, Revista y el overlay de detalle viven en Suspense propios, fuera del compartido', () => {
    const router = read('../router/AppRouter.jsx');
    const eventsAt = router.indexOf('<EventsView isBackground={eventsKeepAlive.background} />');
    const revistaAt = router.indexOf('<TripsView ');
    const detailAt = router.indexOf('key="detail-overlay"');
    const otherRoutesAt = router.indexOf('ALL OTHER ROUTES');
    expect(eventsAt).toBeGreaterThan(-1);
    expect(revistaAt).toBeGreaterThan(eventsAt);
    expect(detailAt).toBeGreaterThan(revistaAt);
    // El Suspense de las demás rutas abre después: cargar la ficha o
    // otra sección no tapa ni desmonta lo ya pintado.
    expect(otherRoutesAt).toBeGreaterThan(detailAt);
    // Cada bloque abre su propio Suspense antes de su vista.
    for (const at of [eventsAt, revistaAt, detailAt]) {
      expect(router.lastIndexOf('<Suspense fallback={<LoaderFallback/>}>', at)).toBeGreaterThan(-1);
    }
  });

  it('scroll: la posición se guarda al abrir la ficha y se repone al cerrarla', () => {
    const router = read('../router/AppRouter.jsx');
    expect(router).toContain('const eventsScrollYRef = useRef(null);');
    expect(router).toContain('eventsScrollYRef.current = window.scrollY;');
    expect(router).toContain('window.scrollTo(0, savedY);');
    // Salir a otra sección sin ficha olvida la posición: volver por
    // la pestaña entra arriba, como el inicio.
    expect(router).toContain('} else if (!eventsKeepAlive.visible && !showDetail) {');
  });

  it('animaciones: EventsView y Revista ponen .home-covered en fondo', () => {
    expect(read('../views/EventsView.jsx')).toContain('className={isBackground ? "home-covered" : undefined}');
    expect(read('../router/AppRouter.jsx')).toContain("!isRevistaPath || showDetail ? 'home-covered' : null");
  });

  it('Perfil no se hace keep-alive (sesión); el Mapa sí, desde el 14 dic (parpadeo)', () => {
    const router = read('../router/AppRouter.jsx');
    // El mapa quedó montado una vez visitado: remontarlo recreaba el
    // mapa de Google y hacía parpadear teselas, pines y botones.
    expect(router).toContain('<Route path="/mapa/:city" element={null} />');
    expect(router).toContain('<MapView isBackground={!isMapPath || showDetail} />');
    expect(router).toContain('<Route path="/cuenta" element={<AccountView');
  });
});
