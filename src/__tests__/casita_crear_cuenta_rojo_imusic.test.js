import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const GRADIENT = 'linear-gradient(135deg, #FA2D48 0%, #FC3C44 100%)';

// Jonathan, 31 dic 2026: la casita de Inicio y «Crear cuenta gratis»
// llevan el rojo-rosa del reproductor de Apple Music con blanco para
// resaltar; el resto de la navegación sigue neutro.
describe('casita y crear cuenta en rojo iMusic', () => {
  it('solo Inicio lleva el degradado, icono y etiqueta blancos', () => {
    const nav = read('../components/BottomNav.jsx');
    expect(nav).toContain(`const HOME_BUTTON_BACKGROUND = '${GRADIENT}';`);
    expect(nav).toContain('background: isHome ? HOME_BUTTON_BACKGROUND : isActive ? (dark ? "#3F3F46" : "#E4E4E7") : "none"');
    expect(nav).toContain('const foreground = isHome ? "#FFFFFF"');
    expect(nav).toContain('<Icon name={n.icon} size={20} color={foreground}');
    expect(nav).toContain('color: foreground');
  });

  it('Inicio activo se distingue con anillo y aria-current', () => {
    const nav = read('../components/BottomNav.jsx');
    expect(nav).toContain('boxShadow: isHome && isActive ?');
    expect(nav).toContain("aria-current={isActive ? 'page' : undefined}");
  });

  it('Crear cuenta gratis lleva el mismo degradado y texto blanco', () => {
    const card = read('../components/EventAccountInviteCard.jsx');
    expect(card).toContain(`background: '${GRADIENT}', color: '#FFFFFF'`);
    expect(card).toContain('Crear cuenta gratis');
  });
});
