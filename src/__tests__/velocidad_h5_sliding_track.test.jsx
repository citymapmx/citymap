import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import SlidingCategoryTrack from '../components/ui/SlidingCategoryTrack.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// H5 (5 dic 2026, velocidad): el efecto de medida del indicador se
// re-ejecutaba en cada render del inicio durante la carga — el padre crea un
// array `children` nuevo en cada render y era dependencia del efecto — con
// teardown + observe de cada botón + medida con layout forzado cada vez
// (~300 ms de CPU en el perfil de primera carga en frío a 390 px).
// La dependencia es ahora una firma estable del conjunto de hijos.
describe('velocidad H5: SlidingCategoryTrack no re-mide en cada render', () => {
  it('el efecto ya no depende del array `children` (identidad nueva en cada render)', () => {
    const src = read('../components/ui/SlidingCategoryTrack.jsx');
    expect(src).not.toContain('[selectedKey, children, variant]');
    expect(src).toContain('childSignature');
    expect(src).toContain('[selectedKey, childSignature, variant]');
  });

  it('la firma cambia cuando cambia el conjunto de botones (nº o claves)', () => {
    const src = read('../components/ui/SlidingCategoryTrack.jsx');
    expect(src).toContain('React.Children.toArray(children)');
    expect(src).toContain(".map(child => child?.key ?? '').join('|')");
  });

  it('el ResizeObserver sigue cazando los cambios de tamaño (la medida no depende solo del efecto)', () => {
    const src = read('../components/ui/SlidingCategoryTrack.jsx');
    expect(src).toContain('new ResizeObserver(measure)');
    expect(src).toContain("observer?.observe(node)");
    expect(src).toContain("querySelectorAll(':scope > button, :scope > a')");
    expect(src).toContain("document.fonts?.ready.then");
  });

  it('la fila sigue renderizando los botones con su estado (sin regresión visual)', () => {
    const html = renderToStaticMarkup(
      <SlidingCategoryTrack dark={false} selectedKey="todas" variant="pill">
        <button aria-pressed key="todas">Todos</button>
        <button aria-pressed={false} key="restaurantes">Restaurantes</button>
        <button aria-pressed={false} key="cafes">Cafés</button>
      </SlidingCategoryTrack>
    );
    expect(html).toContain('>Todos<');
    expect(html).toContain('>Restaurantes<');
    expect(html).toContain('sliding-category-track');
  });
});
