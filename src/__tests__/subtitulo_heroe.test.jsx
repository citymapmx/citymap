// Subtítulo del héroe del inicio de ciudad.
// - 13 nov 2026: de noche (22:00–05:59) nunca desayuno/brunch; la
//   mañana empieza a las 6:00.
// - 8 dic 2026: saludo y subtítulo con la HORA LOCAL DE LA CIUDAD, no
//   la del teléfono (captura de Barcelona).
// - 14 dic 2026, noche (Jonathan: «Tiene toda la tarde esa frase,
//   necesito que esté cambiando» y «Yo diría que cada vez que entres
//   al inicio»): máximo 2 frases por ciudad por franja horaria,
//   recomendación según la hora, alternando en cada entrada al
//   inicio y sin temporizador. Antes rotaba por día y un pool por
//   clima pisaba la franja; el clima ya va junto al buscador y no
//   elige la frase. La frase no es tocable.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  CITY_SUBTITLE_POOLS,
  HERO_SUBTITLE_POOLS,
  HERO_SUBTITLE_SLOTS,
  getHeroGreeting,
  getHeroSubtitle,
  heroSubtitlePool,
  heroSubtitleSlot,
  nextHeroSubtitleIndexOnEntry,
} from '../lib/heroSubtitle.js';
import { TRANSLATIONS } from '../lib/i18n.js';
import { EN_TRANSLATIONS } from '../lib/i18n-en.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const tEs = (_key, fallback) => fallback;
const tEn = (key, fallback) => EN_TRANSLATIONS[key] ?? fallback;
const PROHIBIDO_NOCHE = ['desayuno', 'brunch', 'empieza tu día', 'empieza el día'];
const at = (day, hour, minute = 0, second = 0) => new Date(2026, 10, day, hour, minute, second);

describe('franjas horarias del subtítulo', () => {
  it('madrugada: 0–5 y 22–23; mañana empieza a las 6:00', () => {
    expect(heroSubtitleSlot(0)).toBe('madrugada');
    expect(heroSubtitleSlot(5)).toBe('madrugada');
    expect(heroSubtitleSlot(6)).toBe('manana');
    expect(heroSubtitleSlot(10)).toBe('manana');
    expect(heroSubtitleSlot(11)).toBe('mediodia');
    expect(heroSubtitleSlot(13)).toBe('mediodia');
    expect(heroSubtitleSlot(14)).toBe('tarde');
    expect(heroSubtitleSlot(18)).toBe('tarde');
    expect(heroSubtitleSlot(19)).toBe('noche');
    expect(heroSubtitleSlot(21)).toBe('noche');
    expect(heroSubtitleSlot(22)).toBe('madrugada');
    expect(heroSubtitleSlot(23)).toBe('madrugada');
  });

  it('exactamente 2 frases por franja (genéricas y por ciudad), sin claves repetidas', () => {
    for (const slot of HERO_SUBTITLE_SLOTS) {
      expect(HERO_SUBTITLE_POOLS[slot]).toHaveLength(2);
      for (const pool of Object.values(CITY_SUBTITLE_POOLS)) {
        expect(pool[slot]).toHaveLength(2);
      }
    }
    const claves = [
      ...Object.values(HERO_SUBTITLE_POOLS).flat().map((e) => e.key),
      ...Object.values(CITY_SUBTITLE_POOLS).flatMap((p) => Object.values(p).flat().map((e) => e.key)),
    ];
    expect(new Set(claves).size).toBe(claves.length);
  });

  it('todas las claves existen en ES e inglés, con texto distinto y ≤34', () => {
    const entradas = [
      ...Object.values(HERO_SUBTITLE_POOLS).flat(),
      ...Object.values(CITY_SUBTITLE_POOLS).flatMap((p) => Object.values(p).flat()),
    ];
    for (const { key, es } of entradas) {
      expect(TRANSLATIONS.es[key], key).toBe(es);
      expect(EN_TRANSLATIONS[key], key).toBeTruthy();
      expect(EN_TRANSLATIONS[key]).not.toBe(es);
      expect(es.length, key).toBeLessThanOrEqual(34);
      expect(EN_TRANSLATIONS[key].length, key).toBeLessThanOrEqual(34);
    }
  });
});

describe('de noche nunca se habla de desayuno ni de empezar el día', () => {
  it('a las 0:00, 1:43, 3:00, 5:00, 22:00 y 23:59, todos los días de una semana', () => {
    for (let day = 9; day <= 15; day++) {
      for (const [hour, minute] of [[0, 0], [1, 43], [3, 0], [5, 0], [22, 0], [23, 59]]) {
        const frase = getHeroSubtitle(tEs, at(day, hour, minute));
        for (const palabra of PROHIBIDO_NOCHE) {
          expect(frase.toLowerCase()).not.toContain(palabra);
        }
      }
    }
  });

  it('a las 17:49 la frase es de tarde, no de noche (8 dic 2026)', () => {
    const tarde = heroSubtitlePool('', 'tarde').map((e) => e.es);
    for (let day = 9; day <= 15; day++) {
      expect(tarde).toContain(getHeroSubtitle(tEs, at(day, 17, 49)));
    }
  });

  it('ninguna frase de madrugada (genérica o de ciudad) menciona desayuno/brunch', () => {
    const pool = [
      ...HERO_SUBTITLE_POOLS.madrugada,
      ...Object.values(CITY_SUBTITLE_POOLS).flatMap((p) => p.madrugada),
    ];
    for (const { key, es } of pool) {
      for (const palabra of PROHIBIDO_NOCHE) expect(es.toLowerCase()).not.toContain(palabra);
      expect(EN_TRANSLATIONS[key].toLowerCase()).not.toContain('breakfast');
      expect(EN_TRANSLATIONS[key].toLowerCase()).not.toContain('brunch');
    }
  });
});

describe('cambio al entrar al inicio, sin temporizador', () => {
  it('sin entrar de nuevo la frase es estable: el tiempo solo no la cambia', () => {
    const base = at(13, 17, 0, 0);
    const primera = getHeroSubtitle(tEs, base, { citySlug: 'tepic' });
    expect(getHeroSubtitle(tEs, new Date(base.getTime() + 6000), { citySlug: 'tepic' })).toBe(primera);
    expect(getHeroSubtitle(tEs, new Date(base.getTime() + 90 * 60 * 1000), { citySlug: 'tepic' })).toBe(primera);
  });

  it('al re-entrar avanza entre las muchas de la franja, también tras recargar', () => {
    const data = new Map();
    const storage = {
      getItem: (k) => (data.has(k) ? data.get(k) : null),
      setItem: (k, v) => data.set(k, String(v)),
    };
    const entrada = () => getHeroSubtitle(tEs, at(13, 17), {
      citySlug: 'tepic',
      slot: 'tarde',
      phraseIndex: nextHeroSubtitleIndexOnEntry({ citySlug: 'tepic', slot: 'tarde', storage }),
    });
    const vistas = [entrada(), entrada(), entrada()];
    for (const frase of vistas) {
      expect(heroSubtitlePool('tepic', 'tarde').map((e) => e.es)).toContain(frase);
    }
    expect(new Set(vistas).size).toBe(3);
  });

  it('HomeHero entra por isBackground, sin intervalo ni aleatorio ni frase tocable', () => {
    const src = read('../components/home/HomeHero.jsx');
    expect(src).toContain('getHeroSubtitle');
    expect(src).toContain('nextHeroSubtitleIndexOnEntry');
    expect(src).toContain('isBackground');
    expect(src).not.toContain('setInterval');
    expect(src).not.toContain('HERO_SUBTITLE_ROTATION_MS');
    expect(src).toContain('pointerEvents: "none"');
    expect(src).not.toContain('Math.random');
    expect(src).not.toContain('home_hero_msg_');
    expect(read('../views/HomeView.jsx')).toContain('isBackground={isBackground}');
  });
});

describe('subtítulo en inglés cuando el idioma activo es inglés', () => {
  it('con t en inglés, la frase sale en inglés, no el respaldo en español', () => {
    const frase = getHeroSubtitle(tEn, new Date(2026, 11, 8, 20, 56));
    expect(heroSubtitlePool('', 'noche').map((e) => e.en || EN_TRANSLATIONS[e.key])).toContain(frase);
    expect(HERO_SUBTITLE_POOLS.noche.map((e) => e.es)).not.toContain(frase);
  });

  it('HomeHero pasa ciudad y zona; el diccionario diferido entra al renderizar', () => {
    const src = read('../components/home/HomeHero.jsx');
    expect(src).toContain('citySlug: activeCity');
    expect(src).not.toContain('useMemo(() => getHeroSubtitle(t)');
  });

  it('useTranslation: t cambia de identidad cuando llega el diccionario en inglés', () => {
    const hook = read('../hooks/useTranslation.js');
    expect(hook).toContain('const [i18nTick, setI18nTick] = useState(0);');
    expect(hook).toContain('}, [lang, i18nTick]);');
  });
});

describe('saludo y subtítulo con la hora local de la ciudad (8 dic 2026)', () => {
  // Mismo instante: en el teléfono 21:57 CST del 8 dic; en Barcelona
  // 04:57 del 9 dic; en Guadalajara 21:57 del 8 dic.
  const instant = new Date('2026-12-09T03:57:00Z');

  it('Barcelona de madrugada vs Guadalajara de noche, mismo reloj del dispositivo', () => {
    const bcn = getHeroSubtitle(tEs, instant, { timezone: 'Europe/Madrid' });
    const gdl = getHeroSubtitle(tEs, instant, { timezone: 'America/Mexico_City' });
    expect(heroSubtitlePool('', 'madrugada').map((e) => e.es)).toContain(bcn);
    expect(heroSubtitlePool('', 'noche').map((e) => e.es)).toContain(gdl);
    expect(bcn).not.toBe(gdl);
  });

  it('el saludo también es por ciudad: mismo instante, saludo distinto', () => {
    const manana = new Date('2026-12-09T10:57:00Z');
    expect(getHeroGreeting(tEs, manana, { timezone: 'Europe/Madrid' })).toBe('¡Buen miércoles!');
    expect(getHeroGreeting(tEs, manana, { timezone: 'America/Mexico_City' })).toBe('¡Linda noche!');
  });

  it('a las 04:57 en Barcelona el saludo aún es de noche (la mañana del saludo empieza a las 05:00)', () => {
    expect(getHeroGreeting(tEs, instant, { timezone: 'Europe/Madrid' })).toBe('¡Linda noche!');
    const cinco = new Date('2026-12-09T04:00:00Z'); // 05:00 en Madrid
    expect(getHeroGreeting(tEs, cinco, { timezone: 'Europe/Madrid' })).toBe('¡Buen miércoles!');
  });

  it('el offset UTC del forecast también resuelve la hora (sin zona IANA)', () => {
    const bcn = getHeroSubtitle(tEs, instant, { utcOffsetSeconds: 3600 });
    expect(heroSubtitlePool('', 'madrugada').map((e) => e.es)).toContain(bcn);
    expect(getHeroGreeting(tEs, instant, { utcOffsetSeconds: 3600 })).toBe('¡Linda noche!');
  });

  it('el saludo se calcula en la lib, no en línea con la hora del teléfono', () => {
    const src = read('../components/home/HomeHero.jsx');
    expect(src).toContain('getHeroGreeting');
    expect(src).not.toContain('home_saludo_linda_noche');
    expect(src).not.toContain('new Date().getHours()');
    const lib = read('../lib/heroSubtitle.js');
    expect(lib).toContain('home_saludo_linda_noche');
    expect(lib).toContain('home_saludo_buen');
    expect(lib).toContain('home_saludo_excelente');
  });
});

describe('el clima ya no elige la frase (va junto al buscador)', () => {
  it('lluvia, frío o calor: la frase sigue siendo la de su franja', () => {
    const instant = new Date('2026-12-09T03:57:00Z');
    const base = getHeroSubtitle(tEs, instant, { timezone: 'Europe/Madrid' });
    for (const weather of [{ code: 63, temp: 22 }, { code: 0, temp: 6 }, { code: 0, temp: 33 }, null]) {
      expect(getHeroSubtitle(tEs, instant, { timezone: 'Europe/Madrid', weather })).toBe(base);
    }
  });
});

// Píldora negra translúcida (12 dic 2026, Jonathan con captura de
// Tepic); frase no tocable desde el 14 dic 2026.
describe('subtítulo en píldora negra translúcida, no tocable', () => {
  it('fondo negro al 55% con desenfoque, texto blanco, bordes redondeados y centrado', () => {
    const src = read('../components/home/HomeHero.jsx');
    expect(src).toContain('background: "rgba(0,0,0,0.55)"');
    expect(src).toContain('backdropFilter: "blur(6px)"');
    expect(src).toContain('borderRadius: 999');
    expect(src).toContain('alignSelf: "center"');
    expect(src).toContain('color: "#fff"');
  });

  it('un subtítulo largo no se sale de pantalla y la frase no se toca', () => {
    const src = read('../components/home/HomeHero.jsx');
    expect(src).toContain('maxWidth: "100%"');
    expect(src).toContain('boxSizing: "border-box"');
    expect(src).toContain('pointerEvents: "none"');
    expect(src).toContain('cursor: "default"');
    expect(src).toMatch(/<p style=\{\{ margin: "8px auto 0 auto"/);
  });
});
