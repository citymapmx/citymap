import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import BusinessCard from '../components/cards/BusinessCard.jsx';

// Solo WhatsApp en la tarjeta (2 dic 2026, Jonathan, propuesta 4 del
// Space «datos-de-la-tarjeta-en-una-linea»): la fila de datos se partía
// en dos líneas cuando el negocio tenía muchos datos (SSAM: 4.8 (8,825),
// $$, Cerrado, 11.7 km + 3 iconos de redes). Dos cambios:
// 1) fuera el conteo del corazón (♡ 1, ♡ 3): casi ningún negocio lo
//    tiene y se veía vacío; el botón de guardar (corazón arriba a la
//    derecha) NO se toca.
// 2) de los iconos de redes queda SOLO WhatsApp; Instagram, Facebook y
//    YouTube salen de la tarjeta. Sin WhatsApp no se ve ningún icono.
// La ficha del negocio conserva sus enlaces de WhatsApp, Instagram y
// Facebook (esto solo toca la tarjeta de las listas).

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

// SSAM Comida Coreana, el caso largo de la captura de Jonathan.
const SSAM = {
  id: 'ssam', name: 'SSAM Comida Coreana', category: 'restaurante',
  plan: 'fideliza', photos: [], rating: 4.8, review_count: 8825,
  price: '$$', whatsapp: '3312345678',
  instagram: 'ssamgdl', facebook: 'https://facebook.com/ssamgdl',
  social_links: { instagram: 'ssamgdl', facebook: 'https://facebook.com/ssamgdl', youtube: 'ssamgdl' },
  schedule: { lun: 'Cerrado', mar: 'Cerrado', mie: 'Cerrado', jue: 'Cerrado', vie: 'Cerrado', sab: 'Cerrado', dom: 'Cerrado' },
};
const SIN_WHATSAPP = { ...SSAM, id: 'ssam2', whatsapp: null };

const renderFeatured = (biz, extra = {}) => renderToStaticMarkup(
  React.createElement(BusinessCard, {
    variant: 'featured', b: biz, T: T_LIGHT, dark: false,
    realFavs: 1, isFav: false, toggleFav: () => {}, onTap: () => {},
    distStr: '11.7 km', goWhatsApp: () => {}, reveal: false, ...extra,
  })
);

describe('Solo WhatsApp en la tarjeta (propuesta 4)', () => {
  it('la tarjeta ya no muestra el conteo del corazón aunque el negocio tenga favoritos', () => {
    const html = renderFeatured(SSAM);
    // El conteo se pintaba como «♡ 1» junto a la calificación.
    expect(html).not.toContain('>1</span>');
    expect(html).not.toContain('name="heart"');
    // La calificación y el precio siguen ahí.
    expect(html).toContain('4.8');
    expect(html).toContain('(8,825)');
    expect(html).toContain('$$');
  });

  it('con WhatsApp, Instagram y Facebook solo se ve WhatsApp', () => {
    const html = renderFeatured(SSAM);
    expect(html).toContain('alt="WhatsApp"');
    expect(html).not.toContain('alt="Instagram"');
    expect(html).not.toContain('alt="Facebook"');
    expect(html).not.toContain('alt="YouTube"');
    expect(html).not.toContain('instagram.com/');
    expect(html).not.toContain('facebook.com/ssamgdl');
  });

  it('sin WhatsApp no se ve ningún icono de red', () => {
    const html = renderFeatured(SIN_WHATSAPP);
    expect(html).not.toContain('alt="WhatsApp"');
    expect(html).not.toContain('alt="Instagram"');
    expect(html).not.toContain('alt="Facebook"');
    expect(html).not.toContain('alt="YouTube"');
  });

  it('el botón de guardar (corazón arriba a la derecha) sigue intacto', () => {
    const html = renderFeatured(SSAM);
    // SaveHeartButton sigue renderizando su botón con el corazón
    // (trazado heart_overlay sobre la foto); el literal «heart» no
    // aparece en el HTML estático, así que se verifica por el botón y
    // por el trazado del corazón.
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67');
  });

  it('la ficha (DetailView) conserva sus enlaces de Instagram y Facebook', () => {
    const detail = read('../views/DetailView.jsx');
    expect(detail).toContain('instagram');
    expect(detail).toContain('facebook');
  });

  it('fuente: la tarjeta ya no pinta el conteo ni los botones de IG/FB/YT', () => {
    const src = read('../components/cards/BusinessCard.jsx');
    expect(src).not.toContain("(b.instagram || b.social_links?.instagram) && (");
    expect(src).not.toContain("(b.facebook || b.social_links?.facebook) && (");
    expect(src).not.toContain('b.social_links?.youtube');
    expect(src).not.toContain('name="heart" size={11}');
    expect(src).toContain('{b.whatsapp && (');
  });
});
