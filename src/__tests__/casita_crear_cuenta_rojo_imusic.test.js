import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const GRADIENT = 'linear-gradient(135deg, #FA2D48 0%, #FC3C44 100%)';

// Jonathan, 31 dic 2026: la casita con el color del reproductor y el
// icono blanco era en la tarjeta flotante de crear cuenta en eventos,
// no en la barra inferior. La barra vuelve a su estado neutro previo.
describe('casita y crear cuenta en rojo iMusic, en la tarjeta de evento', () => {
  it('la barra inferior no lleva caja roja: Inicio como los demás', () => {
    const nav = read('../components/BottomNav.jsx');
    expect(nav).not.toContain('HOME_BUTTON_BACKGROUND');
    expect(nav).not.toContain('#FA2D48');
    expect(nav).toContain('background: isActive ? (dark ? "#3F3F46" : "#E4E4E7") : "none"');
    expect(nav).toContain('color={isActive ? (dark ? "#FAFAFA" : "#18181B") : (dark ? "#A1A1AA" : "#71717A")}');
    expect(nav).toContain("aria-current={isActive ? 'page' : undefined}");
  });

  it('la casita de la tarjeta va blanca sobre círculo rojo-rosa', () => {
    const card = read('../components/EventAccountInviteCard.jsx');
    expect(card).toContain(`background: '${GRADIENT}'`);
    expect(card).toContain('<Icon name="home" size={27} color="#FFFFFF" sw={2.2} />');
    expect(card).not.toContain('<Icon name="bell"');
  });

  it('Crear cuenta gratis lleva el mismo degradado y texto blanco', () => {
    const card = read('../components/EventAccountInviteCard.jsx');
    expect(card).toContain(`background: '${GRADIENT}', color: '#FFFFFF'`);
    expect(card).toContain('Crear cuenta gratis');
  });
});
