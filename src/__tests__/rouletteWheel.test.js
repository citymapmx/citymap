import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MOODS } from '../lib/surpriseSelection.js';
import {
  wheelSegmentsForMood, wheelRotationForSegment, segmentAtTopAfterRotation, pickLandingIndex,
  ROULETTE_FIXED_CATEGORIES, ROULETTE_TURNS, ROULETTE_SPIN_MS, ROULETTE_DWELL_MS,
  ROULETTE_DB_CATEGORIES,
} from '../lib/rouletteWheel.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const mood = id => MOODS.find(m => m.id === id);

describe('ruleta del Sorpréndeme: segmentos por plan', () => {
  it('usa las primeras 8 categorías del plan (comer tiene 10, la rueda 8)', () => {
    const segs = wheelSegmentsForMood(mood('comer'));
    expect(segs).toHaveLength(8);
    expect(segs.map(s => s.key)).toEqual(['restaurante', 'marisco', 'taco', 'pizza', 'sushi', 'hamburguesa', 'alitas', 'comida']);
    for (const s of segs) {
      expect(s.emoji).toBeTruthy();
      expect(s.label).toBeTruthy();
      expect(s.color).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it('respeta los planes con menos de 8 categorías (café tiene 6)', () => {
    const segs = wheelSegmentsForMood(mood('cafe'));
    expect(segs).toHaveLength(6);
    expect(segs.map(s => s.key)).toEqual(['cafeteria', 'cafe', 'postre', 'helado', 'churro', 'crepa']);
  });

  it('sorpresa y eventos usan las 8 categorías fijas de la propuesta', () => {
    for (const id of ['sorpresa', 'eventos']) {
      const segs = wheelSegmentsForMood(mood(id));
      expect(segs.map(s => s.key)).toEqual(ROULETTE_FIXED_CATEGORIES);
    }
    expect(ROULETTE_FIXED_CATEGORIES).toEqual(['pizza', 'hamburguesa', 'taco', 'cafe', 'postre', 'sushi', 'cerveza', 'antro']);
  });

  it('los colores no se repiten entre segmentos vecinos', () => {
    const segs = wheelSegmentsForMood(mood('comer'));
    for (let i = 0; i < segs.length; i++) {
      expect(segs[i].color).not.toBe(segs[(i + 1) % segs.length].color);
    }
  });
});

describe('ruleta: la rotación deja el segmento elegido bajo el puntero', () => {
  it.each([6, 8])('con %i segmentos, cada índice cae bajo el puntero', (count) => {
    for (let i = 0; i < count; i++) {
      const rotation = wheelRotationForSegment(i, count);
      expect(rotation).toBeGreaterThanOrEqual(ROULETTE_TURNS * 360);
      expect(rotation).toBeLessThan((ROULETTE_TURNS + 1) * 360);
      expect(segmentAtTopAfterRotation(rotation, count)).toBe(i);
    }
  });

  it('gira 5 vueltas completas antes de frenar', () => {
    expect(ROULETTE_TURNS).toBe(5);
    expect(ROULETTE_SPIN_MS).toBe(2000);
    expect(ROULETTE_DWELL_MS).toBe(500);
  });

  it('la rueda solo cae en segmentos con lugares (si no, en cualquiera)', () => {
    // Con lugares solo en 1 y 3, nunca cae en otro segmento.
    for (let i = 0; i < 50; i++) {
      expect(pickLandingIndex(8, (j) => j === 1 || j === 3)).toBeOneOf([1, 3]);
    }
    // Sin lugares en ninguno y sin claves, cae en cualquiera (no se rompe).
    for (let i = 0; i < 50; i++) {
      const r = pickLandingIndex(8, () => false);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(8);
    }
  });

  it('sin lugares cargados, solo cae en categorías que la base distingue', () => {
    // Regresión 6 dic: los pines cargados son solo los 20 primeros por
    // rating y en Guadalajara ninguno es cafetería, así que «café» cayó
    // en Postres (0 coincidencias en toda la base) por el regreso
    // aleatorio. Ahora el regreso es solo a categorías distinguibles.
    const cafeKeys = wheelSegmentsForMood(mood('cafe')).map((s) => s.key);
    for (let i = 0; i < 50; i++) {
      expect(pickLandingIndex(6, () => false, cafeKeys)).toBeOneOf([0, 1]); // cafeteria, cafe
    }
    const comerKeys = wheelSegmentsForMood(mood('comer')).map((s) => s.key);
    for (let i = 0; i < 50; i++) {
      expect(pickLandingIndex(8, () => false, comerKeys)).toBeOneOf([0, 1, 5, 7]); // restaurante, marisco, hamburguesa, comida
    }
    const comprasKeys = wheelSegmentsForMood(mood('compras')).map((s) => s.key);
    for (let i = 0; i < 50; i++) {
      expect(pickLandingIndex(8, () => false, comprasKeys)).toBeOneOf([0, 3]); // compras, plaza
    }
  });

  it('si ninguna clave es distinguible, cae en cualquiera (no se rompe)', () => {
    for (let i = 0; i < 50; i++) {
      const r = pickLandingIndex(3, () => false, ['taco', 'pizza', 'sushi']);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(3);
    }
  });

  it('la lista de categorías distinguibles es la verificada por PostgREST', () => {
    // 6 dic 2026, 868 negocios aprobados, valores distintos reales de
    // category y type pasados por `isValidMatch`: taco/pizza/sushi/postre/
    // alitas/helado/churro/crepa no existen; todo es «restaurantes».
    expect([...ROULETTE_DB_CATEGORIES].sort()).toEqual([
      'antro', 'bar', 'cafe', 'cafeteria', 'cerveza', 'comida', 'compras',
      'hamburguesa', 'lugar', 'marisco', 'parque', 'playa', 'plaza', 'restaurante',
    ]);
    for (const key of ['taco', 'pizza', 'sushi', 'postre', 'alitas', 'helado', 'churro', 'crepa']) {
      expect(ROULETTE_DB_CATEGORIES.has(key)).toBe(false);
    }
  });
});

describe('ruleta en SurpriseModal: reemplaza al dado, el resultado no cambia', () => {
  const src = read('../components/SurpriseModal.jsx');

  it('el paso de giro es la ruleta, no el dado', () => {
    expect(src).toContain('RouletteWheel');
    expect(src).toContain('wheelSegmentsForMood');
    expect(src).toContain('wheelRotationForSegment');
    expect(src).not.toContain("@keyframes spin");
    expect(src).not.toContain("animation: 'spin 0.4s");
  });

  it('el emoji de cada segmento cae dentro de su propia cuña (mid + 90)', () => {
    // Regresión 6 dic: con solo `mid`, el emoji caía 270° fuera de su
    // segmento — el de arriba no era el elegido y los 2 primeros quedaban
    // tapados por las cuñas que se pintan después.
    expect(src).toContain('rotate(${mid(i) + 90}');
    expect(src).not.toContain('rotate(${mid(i)} ');
  });

  it('la rueda cae en una categoría y la elección sale de ahí, con regreso al plan completo', () => {
    expect(src).toContain('pickLandingIndex(segments.length');
    expect(src).toContain('hasLocalMatch(mood, segments[i].key)');
    expect(src).toContain('segments.map((s) => s.key)');
    expect(src).toContain('findPick(mood, null, version, segments[landedIndex].key)');
    expect(src).toContain('pickBusiness({ ...mood, cats: [pickCat] }, excludeId, candidates)');
    expect(src).toContain('modal_ruleta_cayo_en');
  });

  it('el resultado sigue siendo la misma tarjeta (foto, nombre, Ver lugar)', () => {
    expect(src).toContain("modal_lo_encontramos");
    expect(src).toContain("modal_ver_lugar");
    expect(src).toContain('Business/Event/Experience Card');
  });

  it('la espera total es el giro más la pausa para ver en qué cayó', () => {
    expect(src).toContain('ROULETTE_SPIN_MS + ROULETTE_DWELL_MS');
  });

  it('con movimiento reducido no hay giro: el resultado sale de inmediato', () => {
    expect(src).toContain('reduceMotion ? 0 : ROULETTE_SPIN_MS + ROULETTE_DWELL_MS');
    expect(src).toContain('duration: reduceMotion ? 0 : ROULETTE_SPIN_MS / 1000');
  });
});
