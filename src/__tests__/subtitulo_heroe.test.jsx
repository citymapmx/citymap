// Subtítulo del héroe del inicio de ciudad (13 nov 2026, reporte de
// Jonathan a la 1:43 a.m.): el saludo decía "¡Linda noche!" pero el
// subtítulo decía "Empieza tu día de descanso con un buen brunch". La
// franja de mañana empezaba a las 0:00 (h < 11); ahora la mañana empieza
// a las 6:00 y de 22:00 a 05:59 el subtítulo es de noche, nunca de
// desayuno/brunch. La frase rota por día (día del año % nº de frases),
// estable dentro del día.
//
// 8 dic 2026 (reporte de Jonathan con captura de Barcelona): saludo y
// subtítulo con la HORA LOCAL DE LA CIUDAD, no la del teléfono (en
// Barcelona eran las 5:00 y el subtítulo hablaba de cena); y con clima
// notable (lluvia, frío <10°, calor ≥30°) el subtítulo es una
// recomendación acorde al clima, de un pool por condición que rota igual
// que el pool por franja.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  HERO_SUBTITLE_POOLS,
  HERO_SUBTITLE_SLOTS,
  WEATHER_SUBTITLE_POOLS,
  dayOfYear,
  getHeroGreeting,
  getHeroSubtitle,
  heroSubtitleSlot,
  pickByDayOfYear,
  pickStableForDay,
} from '../lib/heroSubtitle.js';
import { TRANSLATIONS } from '../lib/i18n.js';
import { EN_TRANSLATIONS } from '../lib/i18n-en.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
// t de mentira que devuelve el respaldo en español (como t(clave, es)).
const tEs = (_key, fallback) => fallback;
// t real en inglés (diccionario importado).
const tEn = (key, fallback) => EN_TRANSLATIONS[key] ?? fallback;
const PROHIBIDO_NOCHE = ['desayuno', 'brunch', 'empieza tu día', 'empieza el día'];

// 9–15 nov 2026: lunes a domingo (vie 13 = fin de semana para el héroe).
const at = (day, hour, minute = 0) => new Date(2026, 10, day, hour, minute);

describe('franjas horarias del subtítulo', () => {
  it('madrugada: 0–5 y 22–23; mañana empieza a las 6:00', () => {
    expect(heroSubtitleSlot(0)).toBe('madrugada');
    expect(heroSubtitleSlot(5)).toBe('madrugada');
    expect(heroSubtitleSlot(6)).toBe('manana');
    expect(heroSubtitleSlot(10)).toBe('manana');
    expect(heroSubtitleSlot(11)).toBe('mediodia');
    expect(heroSubtitleSlot(13)).toBe('mediodia');
    expect(heroSubtitleSlot(14)).toBe('tarde');
    expect(heroSubtitleSlot(17)).toBe('tarde');
    expect(heroSubtitleSlot(18)).toBe('tarde');
    expect(heroSubtitleSlot(19)).toBe('noche');
    expect(heroSubtitleSlot(21)).toBe('noche');
    expect(heroSubtitleSlot(22)).toBe('madrugada');
    expect(heroSubtitleSlot(23)).toBe('madrugada');
  });

  it('cada franja tiene al menos 3 frases por tipo de día', () => {
    for (const slot of HERO_SUBTITLE_SLOTS) {
      expect(HERO_SUBTITLE_POOLS[slot].weekend.length).toBeGreaterThanOrEqual(3);
      expect(HERO_SUBTITLE_POOLS[slot].weekday.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('ninguna clave se repite entre franjas', () => {
    const claves = Object.values(HERO_SUBTITLE_POOLS).flatMap((p) => [
      ...p.weekend.map((e) => e.key),
      ...p.weekday.map((e) => e.key),
    ]);
    expect(new Set(claves).size).toBe(claves.length);
  });
});

describe('de noche nunca se habla de desayuno ni de empezar el día', () => {
  it('a las 0:00, 1:43, 3:00 y 5:00, todos los días de una semana', () => {
    for (let day = 9; day <= 15; day++) {
      for (const hour of [0, 1, 3, 5]) {
        const frase = getHeroSubtitle(tEs, at(day, hour, hour === 1 ? 43 : 0));
        for (const palabra of PROHIBIDO_NOCHE) {
          expect(frase.toLowerCase()).not.toContain(palabra);
        }
      }
    }
  });

  it('a las 22:00 y 23:59, todos los días de una semana', () => {
    for (let day = 9; day <= 15; day++) {
      for (const [hour, minute] of [[22, 0], [23, 59]]) {
        const frase = getHeroSubtitle(tEs, at(day, hour, minute));
        for (const palabra of PROHIBIDO_NOCHE) {
          expect(frase.toLowerCase()).not.toContain(palabra);
        }
      }
    }
  });

  it('la frase "antes de que caiga la noche" solo sale desde las 19:00 (8 dic 2026, reporte de Jonathan)', () => {
    const NIGHT_MSG = 'Un rincón nuevo esta noche';
    // En el pool de noche, no en el de tarde.
    const nocheKeys = HERO_SUBTITLE_POOLS.noche.weekday.map((e) => e.key);
    const tardeKeys = [
      ...HERO_SUBTITLE_POOLS.tarde.weekend.map((e) => e.key),
      ...HERO_SUBTITLE_POOLS.tarde.weekday.map((e) => e.key),
    ];
    expect(nocheKeys).toContain('home_hero_msg_66');
    expect(tardeKeys).not.toContain('home_hero_msg_66');
    // A las 17:49 nunca sale, en ningún día de una semana.
    for (let day = 9; day <= 15; day++) {
      expect(getHeroSubtitle(tEs, at(day, 17, 49))).not.toBe(NIGHT_MSG);
    }
    // Desde las 19:00 sí rota y aparece a lo largo de 30 días.
    const vistas = new Set();
    for (let d = 0; d < 30; d++) {
      const fecha = new Date(2026, 0, 5 + d); // enero 2026, lunes 5 en adelante
      fecha.setHours(19, 5, 0, 0);
      vistas.add(getHeroSubtitle(tEs, fecha));
    }
    expect(vistas).toContain(NIGHT_MSG);
  });

  it('ninguna frase del pool de madrugada menciona desayuno/brunch', () => {
    const pool = [...HERO_SUBTITLE_POOLS.madrugada.weekend, ...HERO_SUBTITLE_POOLS.madrugada.weekday];
    for (const { es } of pool) {
      for (const palabra of PROHIBIDO_NOCHE) {
        expect(es.toLowerCase()).not.toContain(palabra);
      }
    }
  });

  it('las traducciones de las frases de noche tampoco (ES e inglés)', () => {
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    for (let n = 41; n <= 54; n++) {
      const key = `home_hero_msg_${n}`;
      const valorEs = es.match(new RegExp(`"${key}":\\s*"([^"]*)"`))?.[1] ?? '';
      const valorEn = en.match(new RegExp(`"${key}":\\s*"([^"]*)"`))?.[1] ?? '';
      for (const palabra of ['desayuno', 'brunch']) expect(valorEs.toLowerCase()).not.toContain(palabra);
      for (const palabra of ['breakfast', 'brunch']) expect(valorEn.toLowerCase()).not.toContain(palabra);
    }
  });
});

describe('rotación por día: estable dentro del día, cambia con los días', () => {
  it('misma fecha = misma frase (mañana, tarde y noche)', () => {
    expect(getHeroSubtitle(tEs, at(13, 1, 43))).toBe(getHeroSubtitle(tEs, at(13, 1, 50)));
    expect(getHeroSubtitle(tEs, at(13, 8, 0))).toBe(getHeroSubtitle(tEs, at(13, 8, 59)));
    expect(getHeroSubtitle(tEs, at(13, 20, 0))).toBe(getHeroSubtitle(tEs, at(13, 20, 30)));
  });

  it('a lo largo de 30 días la frase sí rota (más de una distinta por franja)', () => {
    const pool = HERO_SUBTITLE_POOLS.madrugada.weekday;
    const vistas = new Set();
    for (let d = 0; d < 30; d++) {
      const fecha = new Date(2026, 0, 5 + d); // enero 2026, lunes 5 en adelante
      fecha.setHours(1, 0, 0, 0);
      vistas.add(pickStableForDay(pool, fecha)?.es);
    }
    expect(vistas.size).toBeGreaterThan(1);
  });

  it('dayOfYear crece de 1 en 1 dentro del año', () => {
    expect(dayOfYear(new Date(2026, 0, 1))).toBe(1);
    expect(dayOfYear(new Date(2026, 0, 2))).toBe(2);
    expect(dayOfYear(new Date(2026, 11, 31))).toBe(365);
  });
});

describe('todas las claves existen en ES e inglés', () => {
  it('cada clave del pool está en i18n.js y en i18n-en.js', () => {
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    const claves = Object.values(HERO_SUBTITLE_POOLS).flatMap((p) => [
      ...p.weekend.map((e) => e.key),
      ...p.weekday.map((e) => e.key),
    ]);
    for (const key of claves) {
      expect(es).toContain(`"${key}":`);
      expect(en).toContain(`"${key}":`);
    }
  });
});

describe('HomeHero usa el subtítulo por franja, sin aleatorio', () => {
  it('llama a getHeroSubtitle y ya no usa Math.random para el subtítulo', () => {
    const src = read('../components/home/HomeHero.jsx');
    expect(src).toContain('getHeroSubtitle');
    expect(src).not.toContain('Math.random');
    expect(src).not.toContain('home_hero_msg_');
  });

  it('el saludo grande se calcula con la hora local de la ciudad (getHeroGreeting en la lib)', () => {
    const src = read('../components/home/HomeHero.jsx');
    expect(src).toContain('getHeroGreeting');
    expect(src).toContain('getHeroSubtitle');
    // El saludo ya no se calcula en línea en el componente (usaba la
    // hora del teléfono): vive en heroSubtitle.js, con la zona horaria
    // de la ciudad.
    expect(src).not.toContain('home_saludo_linda_noche');
    expect(src).not.toContain('new Date().getHours()');
    const lib = read('../lib/heroSubtitle.js');
    expect(lib).toContain('home_saludo_linda_noche');
    expect(lib).toContain('home_saludo_buen');
    expect(lib).toContain('home_saludo_excelente');
    // La clase del efecto Animista en el h1 la cubre animista_heroe.test.js
    // (ese test exige que solo 4 archivos contengan esa cadena; no se
    // repite la cadena aquí para no romperlo).
  });
});

// Subtítulo en inglés (8 dic 2026, reporte de Jonathan, captura de
// Vancouver): el saludo sí salía en inglés («Have a lovely evening!»)
// pero el subtítulo quedaba en español («Una cena tranquila para
// terminar el día»). Causa: el diccionario en inglés llega en diferido
// y `t` no cambiaba de identidad cuando llegaba, así que el
// useMemo(..., [t]) del héroe congelaba el respaldo en español del
// primer render. El arreglo: el héroe calcula el subtítulo en cada
// render (como el saludo) y `t` cambia de identidad al llegar el
// diccionario (useTranslation).
describe('subtítulo en inglés cuando el idioma activo es inglés', () => {

  it('con t en inglés, la frase sale en inglés, no el respaldo en español', () => {
    // Mar 8 dic 2026, 20:56 (la captura de Jonathan): noche, día
    // laborable → home_hero_msg_70.
    const frase = getHeroSubtitle(tEn, new Date(2026, 11, 8, 20, 56));
    expect(frase).toBe('A relaxed dinner');
    expect(frase).not.toBe('Cena tranquila hoy');
  });

  it('en todas las franjas y tipos de día, la versión en inglés difiere de la española', () => {
    for (const slot of HERO_SUBTITLE_SLOTS) {
      for (const tipo of ['weekend', 'weekday']) {
        for (const entry of HERO_SUBTITLE_POOLS[slot][tipo]) {
          const en = EN_TRANSLATIONS[entry.key];
          expect(en, entry.key).toBeTruthy();
          expect(en).not.toBe(entry.es);
        }
      }
    }
  });

  it('HomeHero calcula el subtítulo por firma del reloj, sin useMemo sobre [t]', () => {
    const src = read('../components/home/HomeHero.jsx');
    // Tanda 3 (hallazgo 8): el hero se suscribe al texto resultante;
    // el selector captura t/clima/zona vigentes, así el diccionario
    // diferido entra en cuanto llega, sin repintar cada minuto.
    // Desde el 14 dic 2026 también pasa la ciudad (frases con
    // identidad local, ver frases_pildora_por_ciudad.test.jsx).
    expect(src).toContain('getHeroSubtitle(t, s.now, { ...opts, weather, citySlug: activeCity, cityName })');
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
    const madrugada = HERO_SUBTITLE_POOLS.madrugada.weekday.map((e) => e.es);
    const noche = HERO_SUBTITLE_POOLS.noche.weekday.map((e) => e.es);
    expect(madrugada).toContain(bcn);
    expect(noche).toContain(gdl);
    expect(bcn).not.toBe(gdl);
    // El bug: con la hora del teléfono, Barcelona decía «Una cena
    // tranquila hoy» (msg_70, pool de noche).
    expect(bcn).not.toBe('Cena tranquila hoy');
  });

  it('el saludo también es por ciudad: mismo instante, saludo distinto', () => {
    // 10:57 UTC = 11:57 en Madrid (mañana) y 04:57 en CDMX (noche).
    const manana = new Date('2026-12-09T10:57:00Z');
    expect(getHeroGreeting(tEs, manana, { timezone: 'Europe/Madrid' })).toBe('¡Buen miércoles!');
    expect(getHeroGreeting(tEs, manana, { timezone: 'America/Mexico_City' })).toBe('¡Linda noche!');
  });

  it('a las 04:57 en Barcelona el saludo aún es de noche (la mañana del saludo empieza a las 05:00, regla sin tocar)', () => {
    expect(getHeroGreeting(tEs, instant, { timezone: 'Europe/Madrid' })).toBe('¡Linda noche!');
    const cinco = new Date('2026-12-09T04:00:00Z'); // 05:00 en Madrid
    expect(getHeroGreeting(tEs, cinco, { timezone: 'Europe/Madrid' })).toBe('¡Buen miércoles!');
  });

  it('el offset UTC del forecast también resuelve la hora (sin zona IANA)', () => {
    const bcn = getHeroSubtitle(tEs, instant, { utcOffsetSeconds: 3600 });
    expect(HERO_SUBTITLE_POOLS.madrugada.weekday.map((e) => e.es)).toContain(bcn);
    expect(getHeroGreeting(tEs, instant, { utcOffsetSeconds: 3600 })).toBe('¡Linda noche!');
  });

  it('pickByDayOfYear rota por el día local de la ciudad, no el del dispositivo', () => {
    const pool = WEATHER_SUBTITLE_POOLS.cold;
    expect(pickByDayOfYear(pool, 343)).toBe(pool[343 % pool.length]);
    expect(pickByDayOfYear(pool, 342)).toBe(pool[342 % pool.length]);
    expect(pickByDayOfYear([], 343)).toBeNull();
    expect(pickByDayOfYear(null, 343)).toBeNull();
  });
});

describe('subtítulo según el clima: pools por condición, en ES e inglés', () => {
  const instant = new Date('2026-12-09T03:57:00Z');

  it('cada condición tiene un pool de 5 mensajes, sin claves repetidas con el pool por franja', () => {
    for (const kind of ['rain', 'cold', 'heat']) {
      expect(WEATHER_SUBTITLE_POOLS[kind]).toHaveLength(5);
    }
    const slotKeys = new Set(
      Object.values(HERO_SUBTITLE_POOLS).flatMap((p) => [...p.weekend, ...p.weekday].map((e) => e.key)),
    );
    for (const kind of ['rain', 'cold', 'heat']) {
      for (const { key } of WEATHER_SUBTITLE_POOLS[kind]) {
        expect(slotKeys.has(key)).toBe(false);
      }
    }
  });

  it('lluvia, frío y calor salen del pool del clima, no del de la franja', () => {
    const rain = getHeroSubtitle(tEs, instant, { weather: { code: 63, temp: 22 } });
    expect(WEATHER_SUBTITLE_POOLS.rain.map((e) => e.es)).toContain(rain);
    const cold = getHeroSubtitle(tEs, instant, { weather: { code: 0, temp: 6 } });
    expect(WEATHER_SUBTITLE_POOLS.cold.map((e) => e.es)).toContain(cold);
    const heat = getHeroSubtitle(tEs, instant, { weather: { code: 0, temp: 33 } });
    expect(WEATHER_SUBTITLE_POOLS.heat.map((e) => e.es)).toContain(heat);
  });

  it('la lluvia manda sobre el frío; el frío y el calor no se solapan', () => {
    expect(WEATHER_SUBTITLE_POOLS.rain.map((e) => e.es)).toContain(
      getHeroSubtitle(tEs, instant, { weather: { code: 63, temp: 5 } }),
    );
    expect(WEATHER_SUBTITLE_POOLS.cold.map((e) => e.es)).toContain(
      getHeroSubtitle(tEs, instant, { weather: { code: 0, temp: 9 } }),
    );
    expect(WEATHER_SUBTITLE_POOLS.heat.map((e) => e.es)).toContain(
      getHeroSubtitle(tEs, instant, { weather: { code: 0, temp: 30 } }),
    );
  });

  it('neutro o sin clima: el subtítulo normal de la franja', () => {
    const slot = getHeroSubtitle(tEs, instant, { timezone: 'Europe/Madrid' });
    expect(getHeroSubtitle(tEs, instant, { timezone: 'Europe/Madrid', weather: { code: 0, temp: 21 } })).toBe(slot);
    expect(getHeroSubtitle(tEs, instant, { timezone: 'Europe/Madrid', weather: null })).toBe(slot);
    expect(getHeroSubtitle(tEs, instant, { timezone: 'Europe/Madrid' })).toBe(slot);
  });

  it('el pool del clima rota por día: más de un mensaje distinto en 30 días por condición', () => {
    for (const [kind, weather] of [
      ['rain', { code: 63, temp: 22 }],
      ['cold', { code: 0, temp: 6 }],
      ['heat', { code: 0, temp: 33 }],
    ]) {
      const vistas = new Set();
      for (let d = 0; d < 30; d++) {
        const fecha = new Date(2026, 0, 5 + d);
        vistas.add(getHeroSubtitle(tEs, fecha, { weather }));
      }
      expect(vistas.size).toBeGreaterThan(1);
      expect(vistas.size).toBeLessThanOrEqual(WEATHER_SUBTITLE_POOLS[kind].length);
    }
  });

  it('en inglés, las recomendaciones también salen del pool en inglés', () => {
    // Vancouver en inglés, 6°: frío en inglés.
    const coldEn = getHeroSubtitle(tEn, instant, { timezone: 'America/Vancouver', weather: { code: 0, temp: 6 } });
    expect(WEATHER_SUBTITLE_POOLS.cold.map((e) => EN_TRANSLATIONS[e.key])).toContain(coldEn);
    const rainEn = getHeroSubtitle(tEn, instant, { weather: { code: 63, temp: 22 } });
    expect(WEATHER_SUBTITLE_POOLS.rain.map((e) => EN_TRANSLATIONS[e.key])).toContain(rainEn);
    const heatEn = getHeroSubtitle(tEn, instant, { weather: { code: 0, temp: 33 } });
    expect(WEATHER_SUBTITLE_POOLS.heat.map((e) => EN_TRANSLATIONS[e.key])).toContain(heatEn);
  });

  it('todas las claves del clima existen en ES e inglés, con texto distinto', () => {
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    for (const kind of ['rain', 'cold', 'heat']) {
      for (const { key, es: textoEs } of WEATHER_SUBTITLE_POOLS[kind]) {
        expect(es).toContain(`"${key}":`);
        expect(en).toContain(`"${key}":`);
        expect(EN_TRANSLATIONS[key]).toBeTruthy();
        expect(EN_TRANSLATIONS[key]).not.toBe(textoEs);
        expect(TRANSLATIONS.es[key]).toBe(textoEs);
      }
    }
  });
});

// Píldora negra translúcida (12 dic 2026, Jonathan con captura de
// Tepic: «El subtítulo enciérralo en una píldora negra para que
// resalte»; aceptó la variante translúcida).
describe('subtítulo en píldora negra translúcida', () => {
  it('fondo negro al 55% con desenfoque, texto blanco, bordes redondeados y centrado', () => {
    const src = read('../components/home/HomeHero.jsx');
    expect(src).toContain('background: "rgba(0,0,0,0.55)"');
    expect(src).toContain('backdropFilter: "blur(6px)"');
    expect(src).toContain('borderRadius: 999');
    expect(src).toContain('alignSelf: "center"');
    expect(src).toContain('color: "#fff"');
  });

  it('un subtítulo largo no se sale de pantalla', () => {
    const src = read('../components/home/HomeHero.jsx');
    expect(src).toContain('maxWidth: "100%"');
    expect(src).toContain('boxSizing: "border-box"');
  });
});
