import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Esqueleto con forma de menú (opción A, dic 2026, elegida por
// Jonathan): la pantalla de carga del menú ya no muestra 3 cuadros
// grises de 84 px; muestra títulos de categoría + filas de platillo
// (nombre, descripción, precio) con las medidas del menú real
// (BusinessStore, vista lista): título 21 px, nombre 17 px,
// descripción 15 px, precio 18 px. El logo y el nombre del negocio
// siguen arriba cuando se conocen, y sin negocio sigue la versión
// neutra. Sin foto (opción B, no elegida) ni animación de logo
// (opción C, no elegida).

const BIZ = {
  id: '2be62012-466e-40b8-96fb-b7bdb267f5f8',
  name: 'Humo Parrilla',
  logo_url: 'https://example.com/humo.webp',
};

async function renderLoading(props = {}) {
  const { default: MenuLoadingScreen } = await import('../components/store/MenuLoadingScreen.jsx');
  return renderToStaticMarkup(<MenuLoadingScreen business={BIZ} storeLabel="menú" dark={false} {...props} />);
}

const count = (html, re) => (html.match(re) || []).length;

describe('esqueleto con forma de menú', () => {
  it('con negocio conocido: logo y nombre arriba, y el esqueleto tiene forma de menú (2 categorías × 3 platillos)', async () => {
    const html = await renderLoading();
    // Arriba no cambia: logo con prioridad y nombre del negocio.
    expect(html).toContain('Humo Parrilla');
    expect(html).toContain('https://example.com/humo.webp');
    expect(html).toContain('Cargando menú…');
    // Forma de menú: 2 títulos de categoría (21 px) y, por cada una,
    // 3 filas con nombre (17 px), descripción (15 px) y precio (18 px).
    expect(count(html, /height:21px/g)).toBe(2);
    expect(count(html, /height:17px/g)).toBe(6);
    expect(count(html, /height:15px/g)).toBe(6);
    expect(count(html, /height:18px/g)).toBe(6);
    // Ya no hay cuadros grises de 84 px.
    expect(html).not.toContain('height:84px');
  });

  it('sin negocio: versión neutra (huecos de logo y nombre) pero con la misma forma de menú', async () => {
    const html = await renderLoading({ business: null });
    expect(html).toContain('Cargando menú…');
    expect(html).not.toContain('Humo Parrilla');
    expect(count(html, /height:21px/g)).toBe(2);
    expect(count(html, /height:17px/g)).toBe(6);
    expect(count(html, /height:18px/g)).toBe(6);
    expect(html).not.toContain('height:84px');
  });

  it('las barras usan el color del tema atenuado con pulso, no gris fijo', () => {
    const src = read('../components/store/MenuLoadingScreen.jsx');
    expect(src).toContain('background: loadBar');
    expect(src).toContain('menuSkeletonPulse');
    expect(src).not.toContain("background:dark ? '#232326' : '#F4F4F5'");
  });

  it('MenuView sigue mostrando esta única pantalla mientras carga (sin segundo esqueleto después)', () => {
    const view = read('../views/MenuView.jsx');
    expect(view).toContain('<MenuLoadingScreen business={biz || null} storeLabel="menú" dark={dark} />');
  });
});
