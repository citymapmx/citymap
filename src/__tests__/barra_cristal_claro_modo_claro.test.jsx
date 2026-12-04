import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const navSrc = readFileSync(new URL('../components/BottomNav.jsx', import.meta.url), 'utf8');

// Corrección de Jonathan 3 dic 22:08 (capturas: maqueta de la propuesta B
// + app real en Buenos Aires en modo claro): la #577 puso el cristal
// OSCURO en los DOS modos y en claro la barra se ve oscura. En modo
// claro la barra lleva el cristal claro de la propuesta B — fondo
// rgba(255,255,255,0.65) + blur(24px), borde rgba(0,0,0,0.08) — con
// los iconos UN POCO MÁS OSCUROS que la B original para que resalten
// (activa #18181B, inactiva #52525B) y la pastilla gris suave
// rgba(0,0,0,0.08). En oscuro todo queda como en la #577. La prop
// `dark` vuelve a decidir los colores de la barra.
//
// Contraste calculado (WCAG, sobre fondo blanco — el fondo real de la
// página en claro): activa #18181B = 17.8:1, inactiva #52525B = 7.7:1,
// ambas por encima del 4.5:1 de AA. Matiz: la barra es translúcida, así
// que sobre una foto muy oscura detrás el fondo efectivo baja hacia
// #A6A6A6 y la inactiva cae a ~3.2:1; la activa sigue en ~7.3:1. Es el
// mismo trueque que ya tiene la barra oscura y se deja anotado en la PR.

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(fg, bg) {
  const [l1, l2] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (l1 + 0.05) / (l2 + 0.05);
}

describe('barra de navegación: cristal claro en modo claro', () => {
  it('el fondo es cristal claro en claro y cristal oscuro en oscuro', () => {
    expect(navSrc).toContain('background: dark ? "rgba(45,45,49,0.55)" : "rgba(255,255,255,0.65)"');
    expect(navSrc).toContain('backdropFilter: "blur(24px)"');
    expect(navSrc).toContain('WebkitBackdropFilter: "blur(24px)"');
    expect(navSrc).toContain('borderTop: dark ? "1px solid rgba(255,255,255,0.14)" : "1px solid rgba(0,0,0,0.08)"');
  });

  it('iconos y etiquetas en claro: activa #18181B, inactiva #52525B', () => {
    expect(navSrc).toContain('color={isActive ? (dark ? "#F4F4F5" : "#18181B") : (dark ? "#A1A1AA" : "#52525B")}');
    expect(navSrc).toContain('color: isActive ? (dark ? "#F4F4F5" : "#18181B") : (dark ? "#A1A1AA" : "#52525B")');
  });

  it('la activa lleva pastilla gris suave en claro, blanca translúcida en oscuro', () => {
    expect(navSrc).toContain('background: isActive ? (dark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.08)") : "none"');
    expect(navSrc).toContain('borderRadius: 12');
    expect(navSrc).not.toContain('bottomnav-dot');
  });

  it('el punto rojo sigue visible: borde blanco en claro, oscuro en oscuro', () => {
    expect(navSrc).toContain('unreadNotifCount');
    expect(navSrc).toContain('#FF3B30');
    expect(navSrc).toContain('border: dark ? "1.5px solid #2D2D31" : "1.5px solid #FFFFFF"');
  });

  it('altura, safe-area y las 5 pestañas no cambian', () => {
    expect(navSrc).toContain('height: "calc(57px + env(safe-area-inset-bottom, 8px))"');
    expect(navSrc).toContain('paddingBottom: "calc(4px + env(safe-area-inset-bottom, 8px))"');
    const labels = [...navSrc.matchAll(/label: t\("[^"]+", "([^"]+)"\)/g)].map(m => m[1]);
    expect(labels).toEqual(['Inicio', 'Revista', 'Mapa', 'Eventos', 'Mi Perfil']);
  });

  it('contraste en claro sobre fondo blanco: activa e inactiva por encima de AA (4.5:1)', () => {
    expect(contrast('#18181B', '#FFFFFF')).toBeGreaterThan(4.5);
    expect(contrast('#52525B', '#FFFFFF')).toBeGreaterThan(4.5);
  });
});
