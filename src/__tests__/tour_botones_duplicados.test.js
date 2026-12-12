import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { isRevistaPath, isRevistaArticlePath } from '../lib/revistaRoute.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Bug 11 dic 2026 (captura de Jonathan, tour «Visita guiada por el Museo
// del Prado»): al entrar a un tour desde el inicio, a veces la vista se
// trababa, los botones no respondían y arriba aparecían duplicados
// hamburguesa+volver y mundo+compartir, con la pestaña Mapa activa en la
// barra inferior. Causa: el visor del artículo/tour vive en un portal a
// document.body (zIndex 40), así que escapa del display:none con el que
// AppRouter oculta TripsView keep-alive al salir de la sección; su única
// salida era la animación de AnimatePresence y, si esta no terminaba al
// salir con la barra inferior, el portal quedaba fijo sobre la nueva
// ruta capturando todos los toques, con la barra global (zIndex 998)
// reapareciendo encima de Volver/Compartir.
//
// Arreglo: fuera de la sección Revista no se monta ni el visor ni su
// AnimatePresence (desmontaje instantáneo al salir), y el visor deja de
// capturar toques en cuanto empieza a salir (useIsPresent). Dentro de la
// sección la salida animada y el diseño quedan como estaban.

describe('tour sin botones duplicados ni vista trabada', () => {
  it('la ruta del tour es sección Revista y detalle (barra global oculta ahí)', () => {
    expect(isRevistaPath('/revista/madrid/visita-guiada-por-el-museo-del-prado')).toBe(true);
    expect(isRevistaArticlePath('/revista/madrid/visita-guiada-por-el-museo-del-prado')).toBe(true);
    // Al salir con la barra inferior ya no es sección: el visor no debe
    // seguir montado sobre Mapa/Inicio/Eventos.
    expect(isRevistaPath('/mapa/madrid')).toBe(false);
    expect(isRevistaPath('/madrid')).toBe(false);
    expect(isRevistaPath('/eventos/madrid')).toBe(false);
  });

  it('TripsView solo monta el visor dentro de la sección Revista', () => {
    const trips = read('../components/TripsView.jsx');
    expect(trips).toContain('import { isRevistaPath } from "../lib/revistaRoute.js"');
    expect(trips).toContain('const inRevistaSection = isRevistaPath(location.pathname);');
    expect(trips).toContain('{inRevistaSection && (\n      <AnimatePresence>');
    expect(trips).toContain('{inRevistaSection && routeSlug && !viewingPlan && !lookupFailed && createPortal(');
    expect(trips).toContain('{inRevistaSection && routeSlug && !viewingPlan && lookupFailed && createPortal(');
  });

  it('el visor deja de capturar toques en cuanto empieza a salir', () => {
    const viewer = read('../components/ExperienceViewer.jsx');
    expect(viewer).toContain('useIsPresent');
    expect(viewer).toContain('const isPresent = useIsPresent();');
    expect(viewer).toContain("pointerEvents: isPresent ? undefined : 'none'");
  });

  it('Volver y Compartir del tour siguen intactos', () => {
    const viewer = read('../components/ExperienceViewer.jsx');
    expect(viewer).toContain('Icon name="arrow_left"');
    expect(viewer).toContain('onClick={onClose}');
    expect(viewer).toContain('Icon name="share"');
    expect(viewer).toContain('setShowShareSheet(true)');
    const trips = read('../components/TripsView.jsx');
    expect(trips).toContain('articleOrigin');
    expect(trips).toContain('routerNavigate(-1)');
  });

  it('la barra global sigue oculta en el detalle y visible fuera de él', () => {
    const app = read('../App.jsx');
    expect(app).toContain('!isRevistaArticlePath(location.pathname)');
    expect(app).toContain('Icon name="menu"');
    expect(app).toContain('Icon name="globe"');
  });
});
