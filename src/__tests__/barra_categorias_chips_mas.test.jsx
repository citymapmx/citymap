import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Barra de categorías del inicio, variante 12 «Google Maps · Chips con
// Más» (6 dic 2026, elección de Jonathan en
// `propuestas-barra-de-categorias`): REEMPLAZA a la variante 3. Fila sin
// fondo propio de píldoras blancas #fff con borde 1px #dadce0, texto
// #1f1f1f, radio 999, altura 36, padding 0 14px; la activa se invierte a
// negro #111 con texto blanco y peso 700. Al final va el chip «Más»
// (⋯) que abre una hoja inferior con todas las categorías.
describe('barra de categorías: chips con Más (variante 12)', () => {
  const hero = read('../components/home/HomeHero.jsx');

  it('la fila es transparente, sin cápsula oscura ni SlidingCategoryTrack', () => {
    expect(hero).not.toContain('background: "#131a24"');
    expect(hero).not.toContain("import SlidingCategoryTrack");
    expect(hero).not.toContain('<SlidingCategoryTrack');
    expect(hero).not.toContain('home-category-track');
    expect(hero).toContain('className="home-category-chips"');
    expect(hero).toContain('padding: "6px 12px"');
    expect(hero).toContain('gap: 8');
  });

  it('los chips llevan los tokens neutros B (superficie, borde y texto de la preview)', () => {
    expect(hero).toContain('minHeight: 36');
    expect(hero).toContain('padding: "0 14px"');
    expect(hero).toContain('gap: 7');
    expect(hero).toContain('borderRadius: 999');
    expect(hero).toContain('border: `1px solid ${isActive ? (dark ? "#FAFAFA" : "#18181B") : (dark ? "#3F3F46" : "#E4E4E7")}`');
    expect(hero).toContain('(dark ? "#FAFAFA" : "#18181B")');
    expect(hero).toContain('<Icon name={categoryIcon(c.id)} size={16} />');
    // Sin color propio en el icono: hereda el de la categoría.
    expect(hero).not.toMatch(/<Icon name=\{categoryIcon\(c\.id\)\} size=\{16\} color=/);
  });

  it('la activa invierte texto/fondo de la preview B y lleva peso 700', () => {
    expect(hero).toContain('background: isActive ? (dark ? "#FAFAFA" : "#18181B") : (dark ? "#27272A" : "#FFFFFF")');
    expect(hero).toContain('color: isActive ? (dark ? "#18181B" : "#F4F4F5") : (dark ? "#FAFAFA" : "#18181B")');
    expect(hero).toContain('fontWeight: isActive ? 700 : 600');
    // Sin subrayado ni opacidad al 60%: la activa es la píldora negra.
    expect(hero).not.toContain('borderBottom');
    expect(hero).not.toContain('opacity: isActive ? 1 : 0.6');
  });

  it('el chip «Más» es una píldora con ⋯ que abre la hoja de todas las categorías', () => {
    expect(hero).toContain('aria-label={t("home_mas_categorias", "Más categorías")}');
    expect(hero).toContain('setMoreOpen(true)');
    expect(hero).toContain('>⋯</button>');
    expect(hero).toContain('fontSize: "1.05rem"');
  });

  it('la hoja «Todas las categorías» lista las categorías reales con icono y marca la activa', () => {
    expect(hero).toContain('role="dialog"');
    expect(hero).toContain('aria-label={t("home_todas_categorias", "Todas las categorías")}');
    expect(hero).toContain('allCats.map((c) => {');
    expect(hero).toContain('<Icon name={categoryIcon(c.id)} size={18} />');
    expect(hero).toContain('setMoreOpen(false)');
    // Se cierra con Escape.
    expect(hero).toContain('e.key === "Escape"');
    // Portal en document.body (patrón de ShareCardSheet): sin portal,
    // un ancestro con transform rompe el `position: fixed` y el panel
    // queda fuera de la pantalla (atrapado en verificación visual).
    expect(hero).toContain("import { createPortal } from 'react-dom'");
    expect(hero).toContain('createPortal((');
    expect(hero).toContain('document.body)');
  });

  it('la fila se desplaza horizontal y centra la activa al tocarla; el esqueleto sigue el tema', () => {
    expect(hero).toContain('overflowX: "auto"');
    expect(hero).toContain("scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', inline: 'center', block: 'nearest' })");
    expect(hero).toContain('<Sk key={i} w={76} h={36} r={999} dark={dark}');
  });
});
