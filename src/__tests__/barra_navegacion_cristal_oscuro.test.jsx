import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const navSrc = readFileSync(new URL('../components/BottomNav.jsx', import.meta.url), 'utf8');

// 3 dic 2026 (Jonathan eligió la propuesta A de la página
// `propuestas-barra-de-navegacion`): la barra inferior pasa de fondo
// sólido (T.white: #1F1F1F en oscuro, #FFFFFF en claro) a CRISTAL
// OSCURO en los DOS modos, con los mismos valores del buscador del
// hero (PR #559): fondo rgba(45,45,49,0.55) + blur(24px), borde
// rgba(255,255,255,0.14), texto #F4F4F5 e inactivo #A1A1AA. La
// pestaña activa lleva una pastilla suave detrás en vez del puntito
// de 4 px. Altura, safe-area y las 5 pestañas no cambian.

describe('barra de navegación: cristal oscuro (propuesta A)', () => {
  it('el fondo es el cristal del buscador, en los dos modos', () => {
    expect(navSrc).toContain('background: "rgba(45,45,49,0.55)"');
    expect(navSrc).toContain('backdropFilter: "blur(24px)"');
    expect(navSrc).toContain('WebkitBackdropFilter: "blur(24px)"');
    expect(navSrc).toContain('borderTop: "1px solid rgba(255,255,255,0.14)"');
    expect(navSrc).not.toContain('background: T.white');
    expect(navSrc).not.toContain('T.border');
  });

  it('iconos y etiquetas: activa #F4F4F5, inactiva #A1A1AA, sin depender del modo', () => {
    expect(navSrc).toContain('color={isActive ? "#F4F4F5" : "#A1A1AA"}');
    expect(navSrc).toContain('color: isActive ? "#F4F4F5" : "#A1A1AA"');
    // Ningún color de la barra depende ya de `dark`.
    expect(navSrc).not.toContain('dark ? "#D4D4D8"');
    expect(navSrc).not.toContain('dark ? T.text');
    expect(navSrc).not.toContain('rgba(17,24,39,0.5)');
  });

  it('la activa lleva pastilla suave detrás, sin puntito', () => {
    expect(navSrc).toContain('background: isActive ? "rgba(255,255,255,0.14)" : "none"');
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

  it('el punto rojo de notificaciones sigue con su borde oscuro', () => {
    expect(navSrc).toContain('unreadNotifCount');
    expect(navSrc).toContain('#FF3B30');
    expect(navSrc).toContain('border: "1.5px solid #2D2D31"');
  });
});
