// Aurora en la LISTA de Revista (30 nov 2026, Jonathan: «Aún no tiene
// la aurora boreal la sección de artículos»).
// Causa raíz: la #520 solo transparentó el DETALLE del artículo
// (`ExperienceViewer`); la lista (`TripsView.jsx`) seguía con la raíz
// opaca `T.bg` (#18181B en oscuro) y la rama de ciudad vacía con
// `#0a0a0a`, así que la aurora quedaba tapada en toda la sección.
// En Inicio la raíz es transparente en oscuro (`GlobalHomeView.jsx`:
// `background: dark ? 'transparent' : '#fff'`) y por eso ahí sí se ve.
// Arreglo: raíz de la lista, rama vacía y los dos overlays (cargando y
// «no existe») transparentes en oscuro; las bandas del encabezado con
// el mismo cristal translúcido de la barra global (`rgba(6,11,20,0.45)`)
// para que la aurora se vea también detrás de ellas. En claro nada
// cambia. Las tarjetas conservan su superficie.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('aurora en la lista de Revista', () => {
  const trips = read('../components/TripsView.jsx');
  const home = read('../views/GlobalHomeView.jsx');

  it('la raíz de la lista es transparente en oscuro y sigue con T.bg en claro', () => {
    expect(trips).toContain('background: dark ? "transparent" : T.bg, fontFamily: "inherit"');
  });

  it('la raíz ya no pinta T.bg opaco que tape la aurora', () => {
    expect(trips).not.toContain('minHeight: "100vh", background: T.bg, fontFamily: "inherit"');
  });

  it('la rama de ciudad vacía es transparente en oscuro', () => {
    expect(trips).toContain('background: dark ? "transparent" : "#F7F8F6"');
    expect(trips).not.toContain('background: dark ? "#0a0a0a" : "#F7F8F6"');
  });

  it('los overlays de cargando y «no existe» son transparentes en oscuro', () => {
    expect(trips).toContain('zIndex: 40, background: dark ? "transparent" : T.bg, display: "flex", alignItems: "center", justifyContent: "center"');
    expect(trips).toContain('zIndex: 40, background: dark ? "transparent" : T.bg, display: "flex", flexDirection: "column"');
    expect(trips).not.toContain('zIndex: 40, background: T.bg, display: "flex"');
  });

  it('las bandas del encabezado usan el cristal translúcido de la barra global en oscuro', () => {
    expect(trips).toContain('background: dark ? "rgba(6,11,20,0.45)" : T.glassBg');
    expect(trips).not.toContain('background: T.glassBg, backdropFilter: "blur(24px) saturate(180%)"');
  });

  it('las tarjetas conservan su superficie translúcida en oscuro', () => {
    expect(trips).toContain('background: dark ? "rgba(255,255,255,0.03)" : "#fff"');
  });

  it('Inicio sigue siendo el modelo: su raíz es transparente en oscuro', () => {
    expect(home).toContain("background: dark ? 'transparent' : '#fff'");
  });
});
