import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const navSrc = readFileSync(new URL('../components/BottomNav.jsx', import.meta.url), 'utf8');

// 3 dic 2026 (Jonathan eligió la propuesta A de la página
// `propuestas-barra-de-navegacion`): la barra inferior pasa de fondo
// sólido (T.white: #1F1F1F en oscuro, #FFFFFF en claro) a CRISTAL
// OSCURO en modo oscuro, con los mismos valores del buscador del
// hero (PR #559): fondo rgba(45,45,49,0.55) + blur(24px), borde
// rgba(255,255,255,0.14), texto #F4F4F5 e inactivo #A1A1AA. La
// pestaña activa lleva una pastilla suave detrás en vez del puntito
// de 4 px. Altura, safe-area y las 5 pestañas no cambian.
// Corrección 3 dic 22:08 (PR posterior): en modo CLARO la barra ya
// no es cristal oscuro; ahí lleva el cristal claro de la propuesta B
// con iconos más oscuros — eso vive en
// `barra_cristal_claro_modo_claro.test.jsx`. Este archivo cubre solo
// la rama oscura, que queda intacta.

describe('barra de navegación: cristal oscuro en modo oscuro (propuesta A)', () => {
  it('el fondo es el cristal del buscador en modo oscuro', () => {
    expect(navSrc).toContain('background: dark ? "rgba(6,11,20,0.82)" : "rgba(255,255,255,0.82)"'); // tono del recuadro de Eventos (13 dic 2026)
    expect(navSrc).toContain('backdropFilter: "blur(8px)"');
    expect(navSrc).toContain('WebkitBackdropFilter: "blur(8px)"');
    expect(navSrc).toContain('borderTop: dark ? "1px solid rgba(255,255,255,0.14)" : "1px solid rgba(0,0,0,0.08)"');
    expect(navSrc).not.toContain('background: T.white');
    expect(navSrc).not.toContain('T.border');
  });

  it('iconos y etiquetas en oscuro: activa #F4F4F5, inactiva #A1A1AA', () => {
    expect(navSrc).toContain('color={isActive ? (dark ? "#F4F4F5" : "#18181B") : (dark ? "#A1A1AA" : "#52525B")}');
    expect(navSrc).toContain('color: isActive ? (dark ? "#F4F4F5" : "#18181B") : (dark ? "#A1A1AA" : "#52525B")');
    expect(navSrc).not.toContain('dark ? "#D4D4D8"');
    expect(navSrc).not.toContain('dark ? T.text');
    expect(navSrc).not.toContain('rgba(17,24,39,0.5)');
  });

  it('la activa lleva pastilla suave detrás en oscuro, sin puntito', () => {
    expect(navSrc).toContain('background: isActive ? (dark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.08)") : "none"');
    expect(navSrc).toContain('borderRadius: 12');
    expect(navSrc).not.toContain('bottomnav-dot');
    expect(navSrc).not.toContain('width: 4, height: 4');
  });

  it('altura, safe-area y navegación de las 5 pestañas intactas', () => {
    expect(navSrc).toContain('height: "calc(57px + env(safe-area-inset-bottom, 8px))"');
    expect(navSrc).toContain('paddingBottom: "calc(4px + env(safe-area-inset-bottom, 8px))"');
    const labels = [...navSrc.matchAll(/label: t\("[^"]+", "([^"]+)"\)/g)].map(m => m[1]);
    expect(labels).toEqual(['Inicio', 'Revista', 'Mapa', 'Eventos', 'Mi Perfil']);
    expect(navSrc).toContain('aria-current={isActive ? \'page\' : undefined}');
  });

  it('el punto rojo de notificaciones sigue con su borde oscuro en oscuro', () => {
    expect(navSrc).toContain('unreadNotifCount');
    expect(navSrc).toContain('#FF3B30');
    expect(navSrc).toContain('border: dark ? "1.5px solid #0C1424" : "1.5px solid #FFFFFF"');
  });
});
