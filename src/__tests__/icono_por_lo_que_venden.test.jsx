// Icono del negocio según lo que vende (28 nov 2026, pedido de Jonathan:
// en el mapa todos los restaurantes mostraban 🍔 aunque casi ninguno
// vende hamburguesas).
// - `bizEmoji` en src/lib/utils.js: emoji propio → reglas por
//   subcategoría + nombre (solo comida) → override de categoría
//   (lugares 🏛️) → icono de la categoría en base → CAT_EMOJI → 📍.
// - Los patrones cortos o ambiguos llevan límite de palabra: San Carlos
//   no es Carl's Jr, Donatella no vende donas, Pangea no es panadería,
//   Barbarella no es un bar, «repostería» no es «osteria».
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { bizEmoji, CAT_EMOJI } from '../lib/utils.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('bizEmoji: icono según lo que vende', () => {
  it('restaurantes reales de Punto Sur', () => {
    expect(bizEmoji({ name: 'Sushi Central', category: 'restaurantes' })).toBe('🍣');
    expect(bizEmoji({ name: "L'Osteria de Il Duomo", category: 'restaurantes' })).toBe('🍝');
    expect(bizEmoji({ name: 'Palominos', category: 'restaurantes' })).toBe('🍽️');
  });

  it('solo los que venden hamburguesas muestran 🍔', () => {
    expect(bizEmoji({ name: "Carl's Jr", category: 'restaurantes' })).toBe('🍔');
    expect(bizEmoji({ name: "Wendy's", category: 'restaurantes' })).toBe('🍔');
    expect(bizEmoji({ name: 'Burger King Forum', category: 'restaurantes' })).toBe('🍔');
    expect(bizEmoji({ name: 'Restaurante San Carlos', category: 'restaurantes' })).toBe('🍽️');
  });

  it('reglas por nombre y subcategoría', () => {
    expect(bizEmoji({ name: 'Tacos El Gordo', category: 'restaurantes' })).toBe('🌮');
    expect(bizEmoji({ name: 'Taquería El Rojo', category: 'restaurantes' })).toBe('🌮');
    expect(bizEmoji({ name: 'KFC San Juan', category: 'restaurantes' })).toBe('🍗');
    expect(bizEmoji({ name: 'Starbucks Manglar', category: 'cafeterias' })).toBe('☕');
    expect(bizEmoji({ name: 'Tomodachi Ramen', category: 'restaurantes' })).toBe('🍜');
    expect(bizEmoji({ name: 'Yamileth Ruiz Repostería', category: 'restaurantes' })).toBe('🍰');
    expect(bizEmoji({ name: 'Punto Merluza Carreta de Mariscos', category: 'restaurantes' })).toBe('🦐');
    expect(bizEmoji({ name: 'La Pizza de Don Ciro', category: 'restaurantes' })).toBe('🍕');
    expect(bizEmoji({ name: 'Café de Olla', category: 'restaurantes', subcategory: 'Pizzerías' })).toBe('🍕');
  });

  it('falsos positivos: los límites de palabra no sobre-asignan', () => {
    expect(bizEmoji({ name: 'Donatella', category: 'restaurantes' })).toBe('🍽️');
    expect(bizEmoji({ name: 'Pangea', category: 'restaurantes' })).toBe('🍽️');
    expect(bizEmoji({ name: 'Barbarella', category: 'restaurantes' })).toBe('🍽️');
  });

  it('el emoji propio gana sobre las reglas', () => {
    expect(bizEmoji({ name: 'Chon BBQ', category: 'restaurantes', emoji: '🍗' })).toBe('🍗');
    expect(bizEmoji({ name: 'Varadero', category: 'antros y bares', emoji: '🦐' })).toBe('🦐');
  });

  it('lugares sigue con 🏛️ y los fallbacks funcionan', () => {
    expect(bizEmoji({ name: 'Museo Cabañas', category: 'lugares' })).toBe('🏛️');
    expect(bizEmoji({ name: 'Hotelito', category: 'hospedaje' }, '🏢')).toBe('🏢');
    expect(bizEmoji({ name: 'Hotelito', category: 'hospedaje' })).toBe('🏨');
    expect(bizEmoji(null)).toBe('📍');
    expect(bizEmoji({})).toBe('📍');
    expect(bizEmoji({ name: 'Tienda X', category: 'compras' }, '🛍️')).toBe('🛍️');
  });

  it('CAT_EMOJI trae las claves que faltaban', () => {
    expect(CAT_EMOJI.cafeterias).toBe('☕');
    expect(CAT_EMOJI['antros y bares']).toBe('🍺');
    expect(CAT_EMOJI.foodies).toBe('🍽️');
    expect(CAT_EMOJI.snacks).toBe('🍩');
    expect(CAT_EMOJI.restaurantes).toBe('🍽️');
  });

  it('los 5 puntos de uso llaman a bizEmoji', () => {
    const gmap = read('../components/GMap.jsx');
    expect(gmap).toContain('bizEmoji(biz, categories.find');
    expect(gmap).not.toContain('biz.emoji || categories.find');
    const mapView = read('../views/MapView.jsx');
    expect(mapView).toContain('bizEmoji(mapPin, cats.find');
    expect(mapView).toContain('bizEmoji(b, cats.find');
    const card = read('../components/cards/BusinessCard.jsx');
    expect(card).toContain('bizEmoji(b)');
    expect(card).not.toContain('CAT_EMOJI[b.category]');
  });
});
