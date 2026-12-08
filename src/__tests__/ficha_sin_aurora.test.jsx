import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Reversión de la aurora en la ficha (8 dic 2026, a pedido de Jonathan:
// «Regresa el fondo como estaba en la ficha»). La PR #628 había montado
// CosmicBackground en la ficha y convertido la tarjeta superior en un velo
// translúcido; se quita y la ficha vuelve a su fondo oscuro plano de
// antes. La aurora del inicio NO se toca (vive en App.jsx / HomeHero.jsx).
describe('ficha de negocio: fondo oscuro plano, sin aurora', () => {
  const src = read('../views/DetailView.jsx');

  it('la ficha no importa ni monta CosmicBackground', () => {
    expect(src).not.toContain('CosmicBackground');
  });

  it('la tarjeta superior vuelve a ser T.bg opaco, sin velo translúcido', () => {
    expect(src).toContain('const dBg = T.bg;');
    expect(src).not.toContain('rgba(24,24,27,0.70)');
    expect(src).not.toContain('rgba(255,255,255,0.78)');
  });

  it('el contenedor de scroll y el héroe vuelven a su fondo opaco original', () => {
    expect(src).toContain('overflowY: "auto", overflowX: "hidden", background: T.bg');
    expect(src).toContain('background: dark ? "#232326" : "#E5E7EB"');
  });

  it('la aurora del inicio sigue intacta en App.jsx', () => {
    const app = read('../App.jsx');
    expect(app).toContain('CosmicBackground');
  });
});
