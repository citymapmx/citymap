import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import BusinessCard from '../components/cards/BusinessCard.jsx';

// Categoría anclada a la izquierda (8 dic 2026, Jonathan, captura de
// las tarjetas grandes del inicio): en featured el nombre va a la
// izquierda pero la categoría debajo («Sushi», «Comida Coreana») salía
// centrada. Causa: #root lleva text-align: center (index.css) y la
// línea de subcategoría (TARJ-R1, #627) lo heredaba — el nombre es flex
// y no se veía afectado. El arreglo fija textAlign: "left" en la línea,
// en featured y en destacado (que la llevaba centrada explícita).
// Solo alineación: título, rating, horario y corazón no se tocan.

const { MOCK_UI } = vi.hoisted(() => ({ MOCK_UI: { dark: false, lang: 'es' } }));
vi.mock('../store/useUIStore.js', () => ({
  useUIStore: (sel) => sel({ dark: MOCK_UI.dark, lang: MOCK_UI.lang, toast$: () => {} }),
}));
vi.mock('../hooks/useTranslation.js', () => ({
  useTranslation: () => ({ t: (k, fb) => (fb ?? k) }),
}));
vi.mock('../store/useDataStore.js', () => ({
  useDataStore: (sel) => sel({ googleRatings: {} }),
}));

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

const T_LIGHT = {
  dark: false, text: '#0F1A14', sub: '#6B7280', bg: '#FFFFFF', white: '#FFFFFF',
  card: '#FFFFFF', border: '#E5E7EB', green: '#000000', greenL: '#F3F4F6',
  red: '#DC2626', shadow: '0 2px 16px rgba(0,0,0,.07)',
};

// Tokai sushi y SSAM Comida Coreana, las dos tarjetas de la captura.
const TOKAI = {
  id: 'tokai', name: 'Tokai sushi', category: 'restaurante',
  subcategory: 'Sushi', plan: 'fideliza', photos: [],
  rating: 4.8, review_count: 1200, price: '$$', whatsapp: '3312345678',
  schedule: { lun: '12:00-22:00' },
};
const SSAM = {
  id: 'ssam', name: 'SSAM Comida Coreana', category: 'restaurante',
  subcategory: 'Comida Coreana', plan: 'fideliza', photos: [],
  rating: 4.8, review_count: 8825, price: '$$', whatsapp: '3312345678',
  schedule: { lun: '12:00-22:00' },
};
const PRO = { ...SSAM, id: 'ssam-pro', plan: 'pro' };

// Render dentro de un contenedor con text-align: center, como #root:
// si la línea no fijara su alineación, heredaría el centro.
const renderCard = (biz, variant, extra = {}) => renderToStaticMarkup(
  React.createElement('div', { style: { textAlign: 'center' } },
    React.createElement(BusinessCard, {
      variant, b: biz, T: T_LIGHT, dark: false,
      realFavs: 1, isFav: false, toggleFav: () => {}, onTap: () => {},
      distStr: '11.7 km', goWhatsApp: () => {}, reveal: false, ...extra,
    }))
);

// El estilo en línea del elemento que pinta el texto de la categoría.
const styleOf = (html, text) => {
  const idx = html.indexOf(`>${text}<`);
  expect(idx).toBeGreaterThan(0);
  const open = html.lastIndexOf('<div', idx);
  const tag = html.slice(open, html.indexOf('>', open) + 1);
  const m = tag.match(/style="([^"]*)"/);
  expect(m, `el elemento de «${text}» lleva estilo en línea`).not.toBeNull();
  return m[1];
};

describe('Categoría anclada a la izquierda (featured + destacado)', () => {
  it('featured: «Sushi» y «Comida Coreana» llevan text-align:left aunque el padre centre', () => {
    for (const biz of [TOKAI, SSAM]) {
      const html = renderCard(biz, 'featured');
      expect(html).toContain(biz.subcategory);
      expect(styleOf(html, biz.subcategory)).toContain('text-align:left');
    }
  });

  it('destacado: la categoría también lleva text-align:left', () => {
    const html = renderCard(PRO, 'destacado');
    expect(html).toContain('Comida Coreana');
    expect(styleOf(html, 'Comida Coreana')).toContain('text-align:left');
  });

  it('compacta: la línea sigue a la izquierda (ya la tenía por su contenedor)', () => {
    const html = renderCard(TOKAI, 'compact');
    expect(html).toContain('Sushi');
    expect(styleOf(html, 'Sushi')).toContain('text-align:left');
  });

  it('ninguna llamada a renderSubcategoryLine centra la línea', () => {
    const src = read('../components/cards/BusinessCard.jsx');
    expect(src).not.toContain('renderSubcategoryLine({ textAlign: "center" })');
    expect(src).not.toContain('textAlign: "center"');
  });

  it('el helper fija text-align:left por defecto, antes del spread de style', () => {
    const src = read('../components/cards/BusinessCard.jsx');
    expect(src).toContain('textAlign: "left", ...style');
  });

  it('sin subcategory sigue sin pintarse nada (TARJ-R1 intacto)', () => {
    const html = renderCard({ ...TOKAI, subcategory: '' }, 'featured');
    expect(html).not.toContain('Sushi');
  });
});
