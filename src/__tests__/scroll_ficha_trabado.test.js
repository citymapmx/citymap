import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Scroll de la ficha trabado (16 dic 2026, Jonathan, captura de Mantela
// Restaurante: «quiero deslizar, solo se mueve la barra de la derecha
// pero no se mueve la tarjeta»). La ficha es una capa fija sobre la
// lista; sin bloquear el documento, en iOS el gesto se lo quedaba la
// página de atrás y la ficha no bajaba.
describe('ficha de negocio: el scroll es de la ficha, no del fondo', () => {
  const src = read('../views/DetailView.jsx');

  it('mientras la ficha está abierta, html/body no hacen scroll', () => {
    expect(src).toContain('html.style.overflow = "hidden"');
    expect(src).toContain('body.style.overflow = "hidden"');
    expect(src).toContain('body.style.overscrollBehavior = "none"');
  });

  it('al cerrar se restaura el overflow anterior, sin perder la lista', () => {
    expect(src).toContain('html.style.overflow = prevHtmlOverflow');
    expect(src).toContain('body.style.overflow = prevBodyOverflow');
    expect(src).toContain('body.style.overscrollBehavior = prevOverscroll');
  });

  it('el contenedor interno es el que se desplaza, contenido y táctil', () => {
    expect(src).toContain('flex: 1, minHeight: 0, overflowY: "auto"');
    expect(src).toContain('overscrollBehavior: "contain"');
    expect(src).toContain('WebkitOverflowScrolling: "touch"');
    expect(src).toContain('touchAction: "pan-y"');
  });
});
