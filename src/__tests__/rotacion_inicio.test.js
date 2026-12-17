// Rotación del inicio (16 dic 2026, Jonathan: «siempre veo lo mismo
// lo de experiencias y para cerrar el día»). Dos defectos:
// 1) «Para cerrar el día» pintaba con el pool corto de respaldo (20
//    ordenados por plan, 16 Qin) y stabilizeByIds congelaba esos 8
//    aunque llegara la ciudad completa (149 candidatos). Ahora la
//    sección espera el pool completo con esqueleto, no registra lo
//    del respaldo y corta con tope de 2 tarjetas por marca.
// 2) «Experiencias destacadas» pegaba la semilla del día al final del
//    id en un hash simple y los 5 primeros eran idénticos todos los
//    días. Ahora rota con seededRand y la fecha como semilla.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  brandKey,
  capByBrand,
  selectTimeList,
  dailySeed,
  pickDailyExperiences,
} from '../lib/timeBasedLists.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('tope por marca en la lista por horario', () => {
  // Como la noche real: 16 sucursales de una cadena (mismo logotipo)
  // entre 149 candidatos abiertos.
  const qin = Array.from({ length: 16 }, (_, i) => ({
    id: `qin-${i}`,
    name: `Qin Oriental Food Sucursal ${i}`,
    logo_url: 'https://example.com/tigre.webp',
    plan: 'pro',
  }));
  const others = Array.from({ length: 133 }, (_, i) => ({
    id: `biz-${i}`,
    name: `Negocio ${i} Cocina`,
    plan: i % 3 === 0 ? 'free' : 'premium',
  }));
  const pool = [...qin, ...others];

  it('con el pool completo ninguna marca llena la fila (máx 2 de 8)', () => {
    for (const seed of [1, 7, 42, 12345, 987654321]) {
      const out = selectTimeList(pool, seed, 8);
      expect(out).toHaveLength(8);
      const perBrand = new Map();
      for (const b of out) perBrand.set(brandKey(b), (perBrand.get(brandKey(b)) || 0) + 1);
      expect(Math.max(...perBrand.values())).toBeLessThanOrEqual(2);
      expect(out.filter((b) => b.id.startsWith('qin-')).length).toBeLessThanOrEqual(2);
    }
  });

  it('agrupa sucursales por logotipo y por arranque del nombre', () => {
    expect(brandKey(qin[0])).toBe(brandKey(qin[15]));
    expect(brandKey({ id: 'a', name: 'Louie Burger Americana' }))
      .toBe(brandKey({ id: 'b', name: 'Louie Burger Chapalita' }));
    expect(brandKey({ id: 'c', name: 'Tía Martina Tlaquepaque' }))
      .toBe(brandKey({ id: 'd', name: 'Tia Martina Ciudad del Valle' }));
    expect(brandKey({ id: 'e', name: 'Galippoli' }))
      .not.toBe(brandKey({ id: 'f', name: 'Louie Burger Americana' }));
  });

  it('sin marcas suficientes rellena en orden (ciudad chica no queda vacía)', () => {
    const small = [...qin.slice(0, 6), others[0]];
    const out = capByBrand(small, 8, 2);
    expect(out).toHaveLength(7);
    expect(out.slice(0, 3).map((b) => b.id)).toEqual(['qin-0', 'qin-1', 'biz-0']);
  });

  it('el plan no ordena: un free puede salir en el corte', () => {
    const firsts = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((s) => selectTimeList(pool, s, 8));
    expect(firsts.some((b) => b.plan === 'free')).toBe(true);
  });
});

describe('cableado: la lista por horario no se congela con el pool corto', () => {
  const home = read('../views/HomeView.jsx');

  it('espera el pool completo de la ciudad activa con esqueleto', () => {
    expect(home).toContain('const timeFullPoolReady = timeBasedBizCity === activeCity;');
    expect(home).toContain('const timeListWaiting = !timeFullPoolReady && !timePoolFallback;');
    expect(home).toContain('pinsLoading || !dbReady || timeListWaiting');
  });

  it('solo registra lo pintado desde el pool completo', () => {
    expect(home).toContain('if (timeFullPoolReady && timeBasedListsMemo.timeList.length > 0)');
    expect(home).toContain(
      'timeFullPoolReady && stableTimeRef.current.key === stableKey ? stableTimeRef.current.ids : []',
    );
  });

  it('selecciona con tope por marca y reserva para rellenar huecos', () => {
    expect(home).toContain('selectTimeList(timeList, timeListSeedRef.current, 24)');
  });
});

describe('Experiencias destacadas rota cada día', () => {
  const experiences = Array.from({ length: 42 }, (_, i) => ({ id: `exp-${i}` }));
  const day = (d) => new Date(2026, 11, d);

  it('el mismo día siempre salen las mismas 5 en el mismo orden', () => {
    const a = pickDailyExperiences(experiences, day(16)).map((e) => e.id);
    const b = pickDailyExperiences(experiences, new Date(2026, 11, 16, 23, 59)).map((e) => e.id);
    expect(a).toHaveLength(5);
    expect(b).toEqual(a);
  });

  it('entre días distintos cambian las 5 (antes eran idénticas)', () => {
    const sets = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21].map((d) =>
      pickDailyExperiences(experiences, day(d)).map((e) => e.id).join(','),
    );
    // Ningún día repite el conjunto ordenado de otro en la decena.
    expect(new Set(sets).size).toBe(sets.length);
    // Y la primera tarjeta no es siempre la misma.
    const firsts = new Set(sets.map((s) => s.split(',')[0]));
    expect(firsts.size).toBeGreaterThan(3);
  });

  it('la semilla es la fecha AAAAMMDD', () => {
    expect(dailySeed(new Date(2026, 11, 16))).toBe(20261216);
    expect(dailySeed(new Date(2027, 0, 1))).toBe(20270101);
  });

  it('cableado: TopImperdibles usa pickDailyExperiences, sin el hash viejo', () => {
    const comp = read('../components/home/TopImperdibles.jsx');
    expect(comp).toContain('pickDailyExperiences(experiences, new Date(), 5)');
    expect(comp).not.toContain('simpleHash');
  });
});
