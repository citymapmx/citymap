// Frases de la píldora por ciudad y por hora (14 dic 2026, noche,
// Jonathan: «Tiene toda la tarde esa frase, necesito que esté
// cambiando y ponga frases acordes a la página; si acaso deja 2 por
// ciudad», frases según la hora con recomendaciones y frase NO
// tocable). Interpretación: máximo 2 frases por ciudad POR FRANJA
// horaria (madrugada, mañana, mediodía, tarde, noche), no 2 en total,
// para que la recomendación sea de su hora sin inflar el pool. Las 2
// de la franja se alternan cada vez que se entra al inicio
// (corrección de Jonathan: «Yo diría que cada vez que entres al
// inicio», no cada 6 segundos; antes la rotación era por día: la
// misma frase toda la tarde). Sin temporizador: mirando el inicio la
// frase no cambia sola. El clima ya no elige la frase ni se nombra;
// sin el patrón «Algo X hoy».
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  CITY_SUBTITLE_POOLS,
  HERO_SUBTITLE_LAST_STORAGE_KEY,
  HERO_SUBTITLE_POOLS,
  getHeroSubtitle,
  heroSubtitlePool,
  nextHeroSubtitleIndexOnEntry,
  normalizeCitySlug,
} from '../lib/heroSubtitle.js';
import { TRANSLATIONS } from '../lib/i18n.js';
import { EN_TRANSLATIONS } from '../lib/i18n-en.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const tEs = (_key, fallback) => fallback;
const tEn = (key, fallback) => EN_TRANSLATIONS[key] ?? fallback;
const SLOTS = ['madrugada', 'manana', 'mediodia', 'tarde', 'noche'];
const CIUDADES = [
  'guadalajara', 'zapopan', 'tepic', 'puerto-vallarta',
  'ciudad-de-mexico', 'monterrey', 'madrid', 'tlaquepaque', 'barcelona',
];
const at = (day, hour, second = 0) => new Date(2026, 11, day, hour, 0, second);
const poolEs = (slug, slot) => heroSubtitlePool(slug, slot).map((e) => e.es);
// localStorage falso: compartirlo entre llamadas simula entradas y
// recargas/reaperturas de la app con el mismo guardado.
const fakeStorage = () => {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    data,
  };
};
const todasCiudad = CIUDADES.flatMap((slug) => SLOTS.flatMap((s) => CITY_SUBTITLE_POOLS[slug][s]));
const todasGenericas = SLOTS.flatMap((s) => HERO_SUBTITLE_POOLS[s]);

describe('muchas frases por ciudad por franja horaria (16 dic 2026)', () => {
  it('cada ciudad principal: decenas por franja, sin pool de clima', () => {
    for (const slug of CIUDADES) {
      expect(Object.keys(CITY_SUBTITLE_POOLS[slug]).sort()).toEqual([...SLOTS].sort());
      for (const slot of SLOTS) {
        // 2 de identidad + banco amplio de horario × antojo local.
        expect(heroSubtitlePool(slug, slot).length, `${slug}/${slot}`).toBeGreaterThanOrEqual(16);
      }
    }
    expect(todasCiudad).toHaveLength(9 * 10);
  });

  it('estilo horario y acorde al lugar: chilaquiles no salen en el extranjero', () => {
    const todo = (slug) => SLOTS.flatMap((slot) => poolEs(slug, slot)).join(' | ');
    // Estilo que pidió Jonathan: «Noche perfecta para…», «Buen
    // momento para…», «Hoy se antoja…».
    expect(todo('zapopan')).toMatch(/Noche perfecta para/);
    expect(todo('guadalajara')).toMatch(/Buen momento para/);
    expect(todo('ciudad-de-mexico')).toMatch(/Hoy se antoja/);
    expect(poolEs('ciudad-de-mexico', 'manana').join(' | ')).toMatch(/chilaquiles/i);
    for (const slug of ['paris', 'tokio', 'madrid', 'barcelona', 'new-york', 'londres', 'bogota', 'buenos-aires']) {
      expect(todo(slug).toLowerCase(), slug).not.toMatch(/chilaquiles|birria|torta ahogada/);
    }
    expect(todo('paris')).toMatch(/croissant/i);
    expect(todo('tokio')).toMatch(/ramen/i);
    expect(todo('bogota')).toMatch(/arepas/i);
    // Ciudad mexicana sin banco propio: región México, con chilaquiles.
    expect(poolEs('merida', 'manana').join(' | ')).toMatch(/chilaquiles/i);
    expect(heroSubtitlePool('merida', 'manana').length).toBeGreaterThanOrEqual(16);
  });

  it('genéricas acordes a la página: 2 por franja, 10 en total', () => {
    for (const slot of SLOTS) expect(HERO_SUBTITLE_POOLS[slot], slot).toHaveLength(2);
    expect(todasGenericas).toHaveLength(10);
    const texto = todasGenericas.map((e) => e.es).join(' | ').toLowerCase();
    expect(texto).toMatch(/negocios/);
    expect(texto).toMatch(/eventos/);
    expect(texto).toMatch(/restaurantes|menús/);
    expect(texto).toMatch(/lugares/);
  });

  it('identidad de cada ciudad en sus frases (no intercambiables)', () => {
    const todo = (slug) => SLOTS.flatMap((s) => poolEs(slug, s)).join(' | ');
    expect(todo('puerto-vallarta')).toMatch(/Malecón/);
    expect(todo('puerto-vallarta')).toMatch(/mariscos/i);
    expect(todo('madrid')).toMatch(/tapas/i);
    expect(todo('madrid')).toMatch(/vermut/i);
    expect(todo('guadalajara')).toMatch(/torta ahogada/i);
    expect(todo('guadalajara')).toMatch(/mariachi/i);
    expect(todo('tepic')).toMatch(/mariscos/i);
    expect(todo('tepic')).toMatch(/café/i);
    expect(todo('zapopan')).toMatch(/Basílica/);
    expect(todo('zapopan')).toMatch(/Arcos/);
    expect(todo('ciudad-de-mexico')).toMatch(/tacos/i);
    expect(todo('monterrey')).toMatch(/carne asada/i);
    expect(todo('monterrey')).toMatch(/Silla/);
    expect(todo('tlaquepaque')).toMatch(/Parián/);
    expect(todo('barcelona')).toMatch(/tapas/i);
  });

  it('ninguna frase se repite entre ciudades ni usa «Algo X hoy» ni nombra el clima', () => {
    const frases = [...todasCiudad, ...todasGenericas].map((e) => e.es);
    expect(new Set(frases).size).toBe(frases.length);
    for (const frase of frases) {
      expect(frase.toLowerCase()).not.toMatch(/^algo /);
      expect(frase.toLowerCase()).not.toMatch(/^(lluvia|frío|calor)\b/);
    }
    const claves = [...todasCiudad, ...todasGenericas].map((e) => e.key);
    expect(new Set(claves).size).toBe(claves.length);
  });

  it('recomendación según la hora: desayuno/café, comida, antojo, cena/planes', () => {
    const generica = (slot) => HERO_SUBTITLE_POOLS[slot].map((e) => e.es).join(' | ').toLowerCase();
    expect(generica('manana')).toMatch(/desayuno|café/);
    expect(generica('mediodia')).toMatch(/comemos|restaurantes/);
    expect(generica('tarde')).toMatch(/antojo|café|eventos/);
    expect(generica('noche')).toMatch(/cena|bares|eventos|planes/);
    expect(generica('madrugada')).toMatch(/bares|antojos|planes/);
    for (const slug of CIUDADES) {
      for (const frase of poolEs(slug, 'madrugada')) {
        expect(frase.toLowerCase()).not.toContain('desayuno');
        expect(frase.toLowerCase()).not.toContain('brunch');
      }
    }
  });
});

describe('una sola línea: máximo 40 caracteres en ES e inglés', () => {
  it('todas las frases caben en la píldora y están en ES e inglés', () => {
    for (const { key, es } of [...todasCiudad, ...todasGenericas]) {
      expect(es.length, `${key} ES: ${es}`).toBeLessThanOrEqual(40);
      expect(TRANSLATIONS.es[key], key).toBe(es);
      const en = EN_TRANSLATIONS[key];
      expect(en, key).toBeTruthy();
      expect(en.length, `${key} EN: ${en}`).toBeLessThanOrEqual(40);
      expect(en).not.toBe(es);
      expect(en.toLowerCase()).not.toMatch(/^(rain|cold|heat)\b/);
    }
    // Las de ciudad aprovechan el espacio sin el clima dentro.
    for (const { key, es } of todasCiudad) {
      expect(es.length, `${key} ES larga: ${es}`).toBeGreaterThan(24);
    }
  });
});

describe('la frase depende de la ciudad y de la hora local', () => {
  it('misma hora: Vallarta y Madrid dan frases de su propio pool y franja', () => {
    for (const [hour, slot] of [[8, 'manana'], [13, 'mediodia'], [17, 'tarde'], [20, 'noche'], [1, 'madrugada']]) {
      const vallarta = getHeroSubtitle(tEs, at(14, hour), { citySlug: 'puerto-vallarta', cityName: 'Puerto Vallarta' });
      const madrid = getHeroSubtitle(tEs, at(14, hour), { citySlug: 'madrid', cityName: 'Madrid' });
      expect(poolEs('puerto-vallarta', slot)).toContain(vallarta);
      expect(poolEs('madrid', slot)).toContain(madrid);
      expect(vallarta).not.toBe(madrid);
    }
  });

  it('el clima ya no pisa la franja: con lluvia/frío/calor manda la hora', () => {
    const opts = { citySlug: 'guadalajara', cityName: 'Guadalajara' };
    const tarde = getHeroSubtitle(tEs, at(14, 17), opts);
    for (const weather of [{ code: 63, temp: 22 }, { code: 0, temp: 6 }, { code: 0, temp: 33 }]) {
      expect(getHeroSubtitle(tEs, at(14, 17), { ...opts, weather })).toBe(tarde);
    }
    expect(poolEs('guadalajara', 'tarde')).toContain(tarde);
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
    expect(heroSubtitlePool('madrid', 'mediodia').map((e) => e.en || EN_TRANSLATIONS[e.key])).toContain(en);
    expect(en.length).toBeLessThanOrEqual(40);
  });

  it('ciudad sin banco propio usa su región; sin ciudad, genéricas, sin {city}', () => {
    for (const [hour, slot] of [[8, 'manana'], [13, 'mediodia'], [17, 'tarde'], [20, 'noche'], [1, 'madrugada']]) {
      const merida = getHeroSubtitle(tEs, at(14, hour), { citySlug: 'merida', cityName: 'Mérida' });
      expect(poolEs('merida', slot)).toContain(merida);
      expect(merida).not.toContain('{city}');
      expect(heroSubtitlePool('', slot).map((e) => e.es)).toContain(getHeroSubtitle(tEs, at(14, hour)));
    }
  });
});

describe('cambio al entrar al inicio, sin temporizador', () => {
  it('mirando el inicio la frase no cambia sola: ni a los 6 s ni a la hora', () => {
    const opts = { citySlug: 'guadalajara', cityName: 'Guadalajara' };
    const base = at(14, 17);
    const primera = getHeroSubtitle(tEs, base, opts);
    expect(getHeroSubtitle(tEs, new Date(base.getTime() + 6000), opts)).toBe(primera);
    expect(getHeroSubtitle(tEs, new Date(base.getTime() + 60 * 60 * 1000), opts)).toBe(primera);
    // Sin intervalo de rotación en el hero ni en la lib.
    const hero = read('../components/home/HomeHero.jsx');
    expect(hero).not.toContain('setInterval');
    expect(hero).not.toContain('HERO_SUBTITLE_ROTATION_MS');
    expect(read('../lib/heroSubtitle.js')).not.toContain('HERO_SUBTITLE_ROTATION_MS');
  });

  it('cada entrada avanza a otra frase y nunca repite dos seguidas', () => {
    const storage = fakeStorage();
    const entrada = () => {
      const phraseIndex = nextHeroSubtitleIndexOnEntry({ citySlug: 'guadalajara', slot: 'tarde', storage });
      return getHeroSubtitle(tEs, at(14, 17), { citySlug: 'guadalajara', slot: 'tarde', phraseIndex });
    };
    const vistas = [entrada(), entrada(), entrada(), entrada()];
    for (const frase of vistas) expect(poolEs('guadalajara', 'tarde')).toContain(frase);
    expect(new Set(vistas).size).toBe(4);
    // La última mostrada queda guardada por ciudad+franja.
    const guardado = JSON.parse(storage.data.get(HERO_SUBTITLE_LAST_STORAGE_KEY));
    expect(guardado['guadalajara:tarde']).toBe(poolEs('guadalajara', 'tarde').indexOf(vistas[3]));
  });

  it('al remontar/recargar con el mismo guardado sigue alternando', () => {
    const storage = fakeStorage();
    const antes = nextHeroSubtitleIndexOnEntry({ citySlug: 'tepic', slot: 'noche', storage });
    // «Recarga»: otra llamada de entrada con el mismo localStorage.
    const despues = nextHeroSubtitleIndexOnEntry({ citySlug: 'tepic', slot: 'noche', storage });
    expect(despues).not.toBe(antes);
    const tercera = nextHeroSubtitleIndexOnEntry({ citySlug: 'tepic', slot: 'noche', storage });
    expect(tercera).not.toBe(despues);
    expect(tercera).not.toBe(antes);
  });

  it('ciudad y franja nuevas usan su pool y alternan por su cuenta', () => {
    const storage = fakeStorage();
    const gdlTarde = nextHeroSubtitleIndexOnEntry({ citySlug: 'guadalajara', slot: 'tarde', storage });
    // Otra ciudad no pisa el historial de Guadalajara...
    nextHeroSubtitleIndexOnEntry({ citySlug: 'tepic', slot: 'tarde', storage });
    expect(nextHeroSubtitleIndexOnEntry({ citySlug: 'guadalajara', slot: 'tarde', storage })).not.toBe(gdlTarde);
    // ...ni otra franja de la misma ciudad.
    const gdlNoche = nextHeroSubtitleIndexOnEntry({ citySlug: 'guadalajara', slot: 'noche', storage });
    const fraseNoche = getHeroSubtitle(tEs, at(14, 20), { citySlug: 'guadalajara', slot: 'noche', phraseIndex: gdlNoche });
    expect(poolEs('guadalajara', 'noche')).toContain(fraseNoche);
    expect(nextHeroSubtitleIndexOnEntry({ citySlug: 'guadalajara', slot: 'noche', storage })).not.toBe(gdlNoche);
  });

  it('sin localStorage usable no rompe: devuelve un índice válido', () => {
    const roto = {
      getItem: () => { throw new Error('denegado'); },
      setItem: () => { throw new Error('sin cuota'); },
    };
    const total = heroSubtitlePool('madrid', 'manana').length;
    const idxRoto = nextHeroSubtitleIndexOnEntry({ citySlug: 'madrid', slot: 'manana', storage: roto });
    const idxNulo = nextHeroSubtitleIndexOnEntry({ citySlug: 'madrid', slot: 'manana', storage: null });
    expect(idxRoto).toBeGreaterThanOrEqual(0);
    expect(idxRoto).toBeLessThan(total);
    expect(idxNulo).toBeGreaterThanOrEqual(0);
    expect(idxNulo).toBeLessThan(total);
  });

  it('la entrada se detecta con isBackground del keep-alive, sin aleatorio', () => {
    const hero = read('../components/home/HomeHero.jsx');
    expect(hero).toContain('citySlug: activeCity');
    expect(hero).toContain('isBackground = false');
    expect(hero).toContain('nextHeroSubtitleIndexOnEntry({ citySlug: activeCity, slot: phraseSlot })');
    expect(hero).toContain('React.useLayoutEffect');
    expect(hero).toContain('phraseEntryRef.current = null');
    expect(hero).toContain('prefers-reduced-motion: reduce');
    expect(hero).toContain('whiteSpace: "nowrap"');
    expect(hero).not.toContain('Math.random');
    // HomeView baja la señal del router (inicio montado en fondo al
    // salir a otra sección o abrir una ficha; al volver, entrada).
    const home = read('../views/HomeView.jsx');
    expect(home).toContain('isBackground={isBackground}');
    const router = read('../router/AppRouter.jsx');
    expect(router).toContain('<HomeView isBackground={homeKeepAlive.background} />');
    // El clima sigue junto al buscador, fuera de la píldora.
    expect(hero).toContain('onCityClock={onCityClock} besideSearch');
    expect(hero.indexOf('DebouncedSearchBar initialValue')).toBeLessThan(hero.indexOf('<WeatherWidget'));
    expect(hero.indexOf('<WeatherWidget')).toBeLessThan(hero.indexOf('<MiniRouletteWheel />'));
  });

  it('la frase no es tocable: texto plano, sin botón/enlace ni acción', () => {
    const hero = read('../components/home/HomeHero.jsx');
    expect(hero).toContain('pointerEvents: "none"');
    expect(hero).toContain('cursor: "default"');
    expect(hero).toContain('className="hero-subtitle-phrase"');
    // La píldora es un <p>, no un <button> ni un <a> con onClick.
    expect(hero).toMatch(/<p style=\{\{ margin: "8px auto 0 auto"/);
    expect(hero).not.toMatch(/<button[^>]*hero-subtitle-phrase/);
    expect(hero).not.toMatch(/<a[^>]*hero-subtitle-phrase/);
  });
});
