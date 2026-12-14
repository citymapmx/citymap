// Frases de la píldora por ciudad (14 dic 2026, Jonathan con capturas
// de Puerto Vallarta y Madrid: «Algo dulce hoy» y «Algo caliente hoy»
// no le gustaron). Quiere identidad local real de cada ciudad (Vallarta:
// mar, malecón, atardecer, mariscos; Madrid: tapas, vermut, barrio,
// terraza; Guadalajara: torta ahogada, tequila, mariachi; Tepic:
// mariscos, café, cerro; Zapopan: basílica, romería/Arcos; CDMX: tacos,
// museos; Monterrey: carne asada, cerro de la Silla), variadas por
// franja horaria y por clima, siempre en una sola línea. Al salir el
// clima de la píldora a la derecha del buscador (14 dic 2026) las
// frases se alargaron: máx. 34 caracteres ES e inglés, todas por
// encima de los 24 de antes, sin el patrón genérico «Algo X hoy», sin
// frases intercambiables entre ciudades y sin nombrar la condición
// del clima (el clima ya se lee junto al buscador; la frase es el plan).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  CITY_SUBTITLE_POOLS,
  GENERIC_CITY_SUBTITLE_POOLS,
  HERO_SUBTITLE_POOLS,
  getHeroSubtitle,
  normalizeCitySlug,
} from '../lib/heroSubtitle.js';
import { TRANSLATIONS } from '../lib/i18n.js';
import { EN_TRANSLATIONS } from '../lib/i18n-en.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const tEs = (_key, fallback) => fallback;
const tEn = (key, fallback) => EN_TRANSLATIONS[key] ?? fallback;
const SLOTS = ['madrugada', 'manana', 'mediodia', 'tarde', 'noche'];
const WEATHER = ['rain', 'cold', 'heat'];
const CIUDADES = [
  'guadalajara', 'zapopan', 'tepic', 'puerto-vallarta',
  'ciudad-de-mexico', 'monterrey', 'madrid', 'tlaquepaque', 'barcelona',
];
const at = (day, hour) => new Date(2026, 11, day, hour, 0);
const poolEs = (slug, slot) => CITY_SUBTITLE_POOLS[slug][slot].map((e) => e.es);

describe('pools propios por ciudad, con identidad local', () => {
  it('las ciudades principales tienen pool propio: 3 por franja y 2 por clima', () => {
    for (const slug of CIUDADES) {
      expect(CITY_SUBTITLE_POOLS[slug], slug).toBeTruthy();
      for (const slot of SLOTS) expect(CITY_SUBTITLE_POOLS[slug][slot], `${slug}/${slot}`).toHaveLength(3);
      for (const kind of WEATHER) expect(CITY_SUBTITLE_POOLS[slug][kind], `${slug}/${kind}`).toHaveLength(2);
    }
  });

  it('identidad de cada ciudad en sus frases (no intercambiables)', () => {
    const todo = (slug) => [...SLOTS, ...WEATHER].flatMap((s) => poolEs(slug, s)).join(' | ');
    expect(todo('puerto-vallarta')).toMatch(/Malecón/);
    expect(todo('puerto-vallarta')).toMatch(/mariscos|ceviche/i);
    expect(todo('puerto-vallarta')).toMatch(/atardecer/i);
    expect(todo('madrid')).toMatch(/tapas/i);
    expect(todo('madrid')).toMatch(/vermut/i);
    expect(todo('madrid')).toMatch(/terraza|barrio/i);
    expect(todo('guadalajara')).toMatch(/torta ahogada/i);
    expect(todo('guadalajara')).toMatch(/mariachi/i);
    expect(todo('guadalajara')).toMatch(/tequila|birria/i);
    expect(todo('tepic')).toMatch(/mariscos/i);
    expect(todo('tepic')).toMatch(/café/i);
    expect(todo('tepic')).toMatch(/cerro/i);
    expect(todo('zapopan')).toMatch(/Basílica/);
    expect(todo('zapopan')).toMatch(/Arcos/);
    expect(todo('ciudad-de-mexico')).toMatch(/tacos/i);
    expect(todo('ciudad-de-mexico')).toMatch(/museo/i);
    expect(todo('monterrey')).toMatch(/carne asada/i);
    expect(todo('monterrey')).toMatch(/Cerro de la Silla/);
  });

  it('ninguna frase de ciudad se repite en otra ciudad ni usa el patrón «Algo X hoy»', () => {
    const todas = CIUDADES.flatMap((slug) => [...SLOTS, ...WEATHER].flatMap((s) => poolEs(slug, s)));
    expect(new Set(todas).size).toBe(todas.length);
    for (const frase of todas) expect(frase.toLowerCase()).not.toMatch(/^algo /);
    const genericas = [...SLOTS, ...WEATHER].flatMap((s) => GENERIC_CITY_SUBTITLE_POOLS[s].map((e) => e.es));
    for (const frase of genericas) expect(frase.toLowerCase()).not.toMatch(/^algo /);
  });

  it('las frases de clima no nombran la condición (no confundirse con el clima)', () => {
    for (const slug of CIUDADES) {
      for (const kind of WEATHER) {
        for (const { key, es } of CITY_SUBTITLE_POOLS[slug][kind]) {
          expect(es.toLowerCase(), `${key}: ${es}`).not.toMatch(/^(lluvia|frío|calor)\b/);
          expect(EN_TRANSLATIONS[key].toLowerCase(), key).not.toMatch(/^(rain|cold|heat)\b/);
        }
      }
    }
  });

  it('de madrugada ninguna ciudad habla de desayuno/brunch', () => {
    for (const slug of CIUDADES) {
      for (const frase of poolEs(slug, 'madrugada')) {
        expect(frase.toLowerCase()).not.toContain('desayuno');
        expect(frase.toLowerCase()).not.toContain('brunch');
      }
    }
  });
});

describe('una sola línea: máximo 34 caracteres en ES e inglés', () => {
  it('todas las frases de ciudad caben en la píldora y pasan de 24', () => {
    for (const slug of CIUDADES) {
      for (const slot of [...SLOTS, ...WEATHER]) {
        for (const { key, es } of CITY_SUBTITLE_POOLS[slug][slot]) {
          expect(es.length, `${key} ES: ${es}`).toBeLessThanOrEqual(34);
          expect(es.length, `${key} ES larga: ${es}`).toBeGreaterThan(24);
          expect(TRANSLATIONS.es[key], key).toBe(es);
          const en = EN_TRANSLATIONS[key];
          expect(en, key).toBeTruthy();
          expect(en.length, `${key} EN: ${en}`).toBeLessThanOrEqual(34);
          expect(en).not.toBe(es);
        }
      }
    }
  });

  it('las plantillas genéricas están en ES e inglés con la misma clave', () => {
    for (const slot of [...SLOTS, ...WEATHER]) {
      for (const entry of GENERIC_CITY_SUBTITLE_POOLS[slot]) {
        expect(entry.es).toContain('{city}');
        expect(TRANSLATIONS.es[entry.key], entry.key).toBe(entry.es);
        expect(EN_TRANSLATIONS[entry.key], entry.key).toBe(entry.en);
      }
    }
  });

  it('claves sin repetir entre ciudades, genéricas y pools de siempre', () => {
    const claves = [
      ...CIUDADES.flatMap((slug) => [...SLOTS, ...WEATHER].flatMap((s) => CITY_SUBTITLE_POOLS[slug][s].map((e) => e.key))),
      ...[...SLOTS, ...WEATHER].flatMap((s) => GENERIC_CITY_SUBTITLE_POOLS[s].map((e) => e.key)),
      ...Object.values(HERO_SUBTITLE_POOLS).flatMap((p) => [...p.weekend, ...p.weekday].map((e) => e.key)),
    ];
    expect(new Set(claves).size).toBe(claves.length);
  });
});

describe('la frase depende de la ciudad, la franja y el clima', () => {
  it('misma fecha y hora: Vallarta y Madrid dan frases de su propio pool', () => {
    for (let day = 14; day <= 20; day++) {
      for (const hour of [8, 13, 17, 20, 1]) {
        const slot = hour < 6 ? 'madrugada' : hour < 11 ? 'manana' : hour < 14 ? 'mediodia' : hour < 19 ? 'tarde' : 'noche';
        const vallarta = getHeroSubtitle(tEs, at(day, hour), { citySlug: 'puerto-vallarta', cityName: 'Puerto Vallarta' });
        const madrid = getHeroSubtitle(tEs, at(day, hour), { citySlug: 'madrid', cityName: 'Madrid' });
        expect(poolEs('puerto-vallarta', slot)).toContain(vallarta);
        expect(poolEs('madrid', slot)).toContain(madrid);
        expect(vallarta).not.toBe(madrid);
      }
    }
  });

  it('con clima notable manda el pool del clima de esa ciudad', () => {
    const calorVallarta = getHeroSubtitle(tEs, at(14, 17), {
      citySlug: 'puerto-vallarta', cityName: 'Puerto Vallarta', weather: { code: 0, temp: 33 },
    });
    expect(poolEs('puerto-vallarta', 'heat')).toContain(calorVallarta);
    const frioMadrid = getHeroSubtitle(tEs, at(14, 17), {
      citySlug: 'madrid', cityName: 'Madrid', weather: { code: 0, temp: 6 },
    });
    expect(poolEs('madrid', 'cold')).toContain(frioMadrid);
    expect(frioMadrid).not.toBe('Algo caliente hoy');
    const lluviaGdl = getHeroSubtitle(tEs, at(14, 13), {
      citySlug: 'guadalajara', cityName: 'Guadalajara', weather: { code: 63, temp: 22 },
    });
    expect(poolEs('guadalajara', 'rain')).toContain(lluviaGdl);
  });

  it('slug con alias, mayúsculas o espacios cae en el mismo pool', () => {
    expect(normalizeCitySlug('Puerto Vallarta')).toBe('puerto-vallarta');
    expect(normalizeCitySlug('CDMX')).toBe('ciudad-de-mexico');
    expect(normalizeCitySlug('vallarta')).toBe('puerto-vallarta');
    const frase = getHeroSubtitle(tEs, at(14, 13), { citySlug: 'CDMX', cityName: 'Ciudad de México' });
    expect(poolEs('ciudad-de-mexico', 'mediodia')).toContain(frase);
  });

  it('en inglés la frase de ciudad sale del pool en inglés', () => {
    const en = getHeroSubtitle(tEn, at(14, 13), { citySlug: 'madrid', cityName: 'Madrid' });
    expect(CITY_SUBTITLE_POOLS.madrid.mediodia.map((e) => EN_TRANSLATIONS[e.key])).toContain(en);
    expect(en.length).toBeLessThanOrEqual(34);
  });
});

describe('fallback genérico con el nombre de la ciudad', () => {
  it('ciudad sin pool propio: frase con su nombre, máximo 34', () => {
    for (const hour of [8, 13, 17, 20, 1]) {
      const frase = getHeroSubtitle(tEs, at(14, hour), { citySlug: 'merida', cityName: 'Mérida' });
      expect(frase).toContain('Mérida');
      expect(frase.length).toBeLessThanOrEqual(34);
    }
    const lluvia = getHeroSubtitle(tEs, at(14, 13), {
      citySlug: 'merida', cityName: 'Mérida', weather: { code: 63, temp: 26 },
    });
    expect(lluvia).toContain('Mérida');
    expect(lluvia.length).toBeLessThanOrEqual(34);
  });

  it('en inglés también interpola el nombre', () => {
    const frase = getHeroSubtitle(tEn, at(14, 13), { citySlug: 'merida', cityName: 'Mérida' });
    expect(frase).toContain('Mérida');
    expect(frase.length).toBeLessThanOrEqual(34);
  });

  it('nombre demasiado largo: cae al pool genérico de siempre, sin pasarse', () => {
    const frase = getHeroSubtitle(tEs, at(14, 13), {
      citySlug: 'san-pedro-garza-garcia', cityName: 'San Pedro Garza García',
    });
    expect(frase.length).toBeLessThanOrEqual(34);
    expect(frase).not.toContain('{city}');
  });

  it('sin ciudad: el comportamiento de siempre', () => {
    const frase = getHeroSubtitle(tEs, at(14, 13));
    const mediodia = [...HERO_SUBTITLE_POOLS.mediodia.weekend, ...HERO_SUBTITLE_POOLS.mediodia.weekday].map((e) => e.es);
    expect(mediodia).toContain(frase);
  });
});

describe('rotación estable dentro del día y variada entre días', () => {
  it('misma ciudad, franja y día = misma frase en cada render', () => {
    const opts = { citySlug: 'puerto-vallarta', cityName: 'Puerto Vallarta' };
    expect(getHeroSubtitle(tEs, at(14, 17), opts)).toBe(getHeroSubtitle(tEs, at(14, 18), opts));
    expect(getHeroSubtitle(tEs, at(14, 17), opts)).toBe(getHeroSubtitle(tEs, at(14, 17), opts));
  });

  it('a lo largo de 14 días la frase de la misma franja sí varía', () => {
    const vistas = new Set();
    for (let d = 0; d < 14; d++) {
      vistas.add(getHeroSubtitle(tEs, new Date(2026, 0, 5 + d, 17, 0), {
        citySlug: 'madrid', cityName: 'Madrid',
      }));
    }
    expect(vistas.size).toBeGreaterThan(1);
    expect(vistas.size).toBeLessThanOrEqual(3);
  });

  it('HomeHero pasa la ciudad activa y el clima va junto al buscador', () => {
    const hero = read('../components/home/HomeHero.jsx');
    expect(hero).toContain('citySlug: activeCity');
    expect(hero).toContain('cityName');
    expect(hero).toContain('whiteSpace: "nowrap"');
    // Fuera de la píldora: a la derecha del buscador, antes de la ruleta.
    expect(hero).toContain('onCityClock={onCityClock} besideSearch');
    expect(hero.indexOf('DebouncedSearchBar initialValue')).toBeLessThan(hero.indexOf('<WeatherWidget'));
    expect(hero.indexOf('<WeatherWidget')).toBeLessThan(hero.indexOf('<MiniRouletteWheel />'));
    expect(hero).not.toContain('Math.random');
  });
});
