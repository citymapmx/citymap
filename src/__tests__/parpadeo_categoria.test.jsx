// Parpadeo al entrar a una categoría (4 dic 2026, Jonathan): al entrar,
// la lista de categoría arrancaba en opacidad 0 + 8 px abajo y animaba a
// visible en 240 ms por el envoltorio <BusinessListTransition>, y encima
// cada tarjeta lleva su propio fundido Reveal de 0,8 s: doble animación
// = parpadeo. El arreglo quita el envoltorio del contenedor y deja solo
// el fundido por tarjeta. Estas pruebas fijan que el envoltorio no vuelva
// y que la entrada suave por tarjeta siga ahí.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('parpadeo al entrar a una categoría', () => {
  it('la lista de categoría ya no monta el envoltorio animado', () => {
    const home = read('../views/HomeView.jsx');
    expect(home).not.toContain('import BusinessListTransition');
    expect(home).not.toContain('<BusinessListTransition');
    expect(home).not.toContain('</BusinessListTransition>');
    expect(home).not.toContain('animateBusinessList');
  });

  it('el envoltorio y su animación ya no existen (código muerto fuera)', () => {
    expect(existsSync(new URL('../components/ui/BusinessListTransition.jsx', import.meta.url))).toBe(false);
    expect(existsSync(new URL('../lib/businessListMotion.js', import.meta.url))).toBe(false);
  });

  it('la lista de categoría sigue siendo un Virtuoso', () => {
    const home = read('../views/HomeView.jsx');
    expect(home).toContain('<Virtuoso');
  });

  it('cada tarjeta sigue fundiéndose por su cuenta (Reveal, sin corte seco)', () => {
    const card = read('../components/cards/BusinessCard.jsx');
    // reveal sigue en true por defecto y envuelve la tarjeta en Reveal fadeOnly.
    expect(card).toContain('reveal = true');
    expect(card).toContain('<Reveal fadeOnly revealKey=');
    // La lista de categoría no desactiva el fundido por tarjeta.
    const home = read('../views/HomeView.jsx');
    expect(home).not.toContain('reveal={false}');
  });
});
