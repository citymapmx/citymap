import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  NEW_YEAR_FIREWORKS_STORAGE_KEY,
  isNewYearCelebrationActive,
  localDateKey,
  shouldShowNewYearFireworks,
} from '../lib/newYearCelebration.js';

// Animación Año Nuevo 2027 A+B (31 dic 2026, Jonathan): fuegos suaves
// sobre el héroe solo la primera vez del día y confeti dorado al tocar
// el título de la ciudad o el logotipo. Temporal 31 dic 2026–2 ene
// 2027 en fecha local del usuario; luego se apaga sola.

const local = (year, month, day, hour = 12) => new Date(year, month - 1, day, hour);

describe('ventana temporal Año Nuevo 2027', () => {
  it('activa 31 dic, 1 ene y 2 ene en fecha local', () => {
    expect(isNewYearCelebrationActive(local(2026, 12, 31, 0))).toBe(true);
    expect(isNewYearCelebrationActive(local(2026, 12, 31, 23))).toBe(true);
    expect(isNewYearCelebrationActive(local(2027, 1, 1))).toBe(true);
    expect(isNewYearCelebrationActive(local(2027, 1, 2, 23))).toBe(true);
  });

  it('apagada antes y después, sin reactivarse otro año', () => {
    expect(isNewYearCelebrationActive(local(2026, 12, 30))).toBe(false);
    expect(isNewYearCelebrationActive(local(2027, 1, 3))).toBe(false);
    expect(isNewYearCelebrationActive(local(2027, 12, 31))).toBe(false);
  });

  it('la clave de día es local, no UTC', () => {
    expect(localDateKey(local(2026, 12, 31, 23))).toBe('2026-12-31');
    expect(localDateKey(local(2027, 1, 1, 0))).toBe('2027-01-01');
  });
});

describe('fuegos solo la primera vez del día', () => {
  it('sin marca del día se muestra; con la de hoy no se repite', () => {
    const date = local(2027, 1, 1, 9);
    expect(shouldShowNewYearFireworks({ date, lastShownDate: null })).toBe(true);
    expect(shouldShowNewYearFireworks({ date, lastShownDate: '2026-12-31' })).toBe(true);
    expect(shouldShowNewYearFireworks({ date, lastShownDate: '2027-01-01' })).toBe(false);
  });

  it('respeta Reducir movimiento y el inicio en fondo', () => {
    const date = local(2026, 12, 31, 22);
    expect(shouldShowNewYearFireworks({ date, reducedMotion: true })).toBe(false);
    expect(shouldShowNewYearFireworks({ date, isBackground: true })).toBe(false);
  });

  it('fuera de la ventana nunca se muestra', () => {
    expect(shouldShowNewYearFireworks({ date: local(2027, 1, 3) })).toBe(false);
  });
});

describe('cableado en el héroe', () => {
  const hero = readFileSync(new URL('../components/home/HomeHero.jsx', import.meta.url), 'utf8');
  const celebration = readFileSync(
    new URL('../components/home/NewYearCelebration.jsx', import.meta.url),
    'utf8',
  );

  it('el héroe monta la celebración y el toque va en título y logotipo', () => {
    expect(hero).toContain('<NewYearCelebration ref={newYearRef}');
    expect(hero).toContain('onClick={celebrateNewYear}');
    // Título de la ciudad y logotipo del héroe comparten el handler.
    expect(hero.match(/onClick=\{celebrateNewYear\}/g)).toHaveLength(2);
  });

  it('el canvas no tapa contenido ni bloquea toques', () => {
    expect(celebration).toContain("pointerEvents: 'none'");
    expect(celebration).toContain('aria-hidden="true"');
  });

  it('guarda la marca del día y respeta Reducir movimiento también en el confeti', () => {
    expect(celebration).toContain('NEW_YEAR_FIREWORKS_STORAGE_KEY');
    expect(NEW_YEAR_FIREWORKS_STORAGE_KEY).toBe('cg_new_year_2027_fireworks_date');
    expect(celebration).toContain("prefers-reduced-motion: reduce");
    expect(celebration).toContain('celebrate(x, y)');
  });
});
