import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  isNewYearCelebrationActive,
  localDateKey,
  shouldShowNewYearFireworks,
} from '../lib/newYearCelebration.js';

// Animación Año Nuevo 2027 A+B (31 dic 2026, Jonathan): fuegos suaves
// en bucle continuo mientras se está en el inicio durante estos días
// («que no se detengan mientras estás en el inicio»), desde arriba
// detrás de los controles, con «¡Feliz Año Nuevo!» visible suave, y
// confeti dorado al tocar el título de la ciudad o el logotipo.
// Temporal 31 dic 2026–2 ene 2027 en fecha local; luego se apaga sola.
// Debe funcionar en claro y en oscuro.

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

describe('fuegos en cada entrada, sin límite diario', () => {
  it('se muestra en cada entrada dentro de la ventana, también repetida el mismo día', () => {
    const date = local(2027, 1, 1, 9);
    expect(shouldShowNewYearFireworks({ date })).toBe(true);
    // Segunda, tercera… entrada el mismo día: sigue saliendo.
    expect(shouldShowNewYearFireworks({ date: local(2027, 1, 1, 18) })).toBe(true);
    expect(shouldShowNewYearFireworks({ date: local(2026, 12, 31, 23) })).toBe(true);
    expect(shouldShowNewYearFireworks({ date: local(2027, 1, 2, 23) })).toBe(true);
  });

  it('respeta Reducir movimiento y el inicio en fondo', () => {
    const date = local(2026, 12, 31, 22);
    expect(shouldShowNewYearFireworks({ date, reducedMotion: true })).toBe(false);
    expect(shouldShowNewYearFireworks({ date, isBackground: true })).toBe(false);
  });

  it('fuera de la ventana nunca se muestra', () => {
    expect(shouldShowNewYearFireworks({ date: local(2027, 1, 3) })).toBe(false);
    expect(shouldShowNewYearFireworks({ date: local(2026, 12, 30) })).toBe(false);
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

  it('bucle continuo en el inicio, sin marca diaria, con pausas', () => {
    expect(celebration).not.toContain('localStorage');
    expect(celebration).not.toContain('cg_new_year_2027_fireworks_date');
    // Bucle de estallidos mientras el inicio está en primer plano;
    // la limpieza lo para al salir y pausa en fondo/fuera de pantalla.
    expect(celebration).toContain('window.setInterval(burst, 1100)');
    expect(celebration).toContain('window.clearInterval(loopTimerRef.current)');
    expect(celebration).toContain('document.hidden');
    expect(celebration).toContain('IntersectionObserver');
    expect(celebration).toContain('}, [active, isBackground]);');
    // Estallidos desde arriba (zona de la barra superior).
    expect(celebration).toContain('[0.38, 0.06]');
    // Canvas detrás del contenido/controles del héroe.
    expect(celebration).toContain('zIndex: 0');
  });

  it('dice «¡Feliz Año Nuevo!» con los fuegos, legible en claro y oscuro', () => {
    expect(celebration).toContain('¡Feliz Año Nuevo!');
    expect(celebration).toContain('data-new-year-greeting="2027"');
    // Píldora oscura suave + dorado en ambos modos, arriba sin tapar
    // el título de la ciudad y sin bloquear toques.
    expect(celebration).toContain("dark ? 'rgba(12,12,16,0.62)' : 'rgba(17,17,20,0.52)'");
    expect(celebration).toContain("color: '#FFD98A'");
    // Visible suave todo el rato en el inicio, sin desvanecerse.
    expect(celebration).toContain('cgNewYearGreetingPulse 2.6s ease-in-out 0.7s infinite');
    expect(celebration).not.toContain('setTimeout(() => setGreeting(null), 3600)');
    expect(celebration.match(/pointerEvents: 'none'/g).length).toBeGreaterThanOrEqual(2);
  });

  it('respeta Reducir movimiento también en el confeti', () => {
    expect(celebration).toContain("prefers-reduced-motion: reduce");
    expect(celebration).toContain('celebrate(x, y)');
    // Con reducir movimiento el saludo va quieto, sin keyframes.
    expect(celebration).toContain('greeting.reducedMotion');
  });
});
