import { describe, it, expect } from 'vitest';
import {
  parseSportsMatch,
  sportsPosterForEvent,
  SPORTS_TEAMS,
} from '../lib/sportsEvent.js';

// Tercera lista de logotipos extranjeros (21, 13 dic 2026): escudos
// oficiales en media/cityguide/escudos/<slug>.webp al tamaño exacto
// de despliegue (WebP transparente máx. 512 px), verificados
// visualmente sobre fondo oscuro y con HEAD 200 en Storage.

const EXTRANJEROS = [
  'atletico-de-madrid',
  'real-madrid',
  'fc-barcelona',
  'fenerbahce',
  'getafe',
  'lask',
  'real-sociedad',
  'como-1907',
  'psg',
  'aj-auxerre',
  'galatasaray',
  'fc-tokyo',
  'v-varen-nagasaki',
  'cerezo-osaka',
  'avispa-fukuoka',
  'fagiano-okayama',
  'yokohama-f-marinos',
  'shimizu-s-pulse',
  'tokyo-verdy',
  'gamba-osaka',
  'vissel-kobe',
];

describe('escudos extranjeros: registro', () => {
  it('los 21 están registrados con su asset en escudos/', () => {
    for (const slug of EXTRANJEROS) {
      const team = SPORTS_TEAMS.find((t) => t.slug === slug);
      expect(team, slug).toBeTruthy();
      expect(team.crestUrl).toBe(
        `https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/escudos/${slug}.webp`,
      );
      expect(team.aliases.length).toBeGreaterThan(0);
    }
  });

  it('sin alias repetidos en todo el registro (un alias resuelve a un solo equipo)', () => {
    const seen = new Map();
    for (const team of SPORTS_TEAMS) {
      for (const alias of team.aliases) {
        expect(seen.has(alias), `${alias}: ${seen.get(alias)} y ${team.slug}`).toBe(false);
        seen.set(alias, team.slug);
      }
    }
  });
});

describe('escudos extranjeros: partidos de ejemplo', () => {
  it('derbi madrileño y Clásico resuelven con escudo verificado', () => {
    const derbi = parseSportsMatch('Atlético de Madrid vs Real Madrid — LaLiga');
    expect(derbi.home.slug).toBe('atletico-de-madrid');
    expect(derbi.away.slug).toBe('real-madrid');
    expect(derbi.home.verified).toBe(true);
    expect(derbi.away.verified).toBe(true);
    const clasico = parseSportsMatch('FC Barcelona vs Real Madrid — LaLiga');
    expect(clasico.home.slug).toBe('fc-barcelona');
    const turco = parseSportsMatch('Galatasaray vs Fenerbahçe — Süper Lig');
    expect(turco.home.slug).toBe('galatasaray');
    expect(turco.away.slug).toBe('fenerbahce');
  });

  it('Japón: FC Tokyo y los demás de la lista resuelven por su nombre', () => {
    const casos = [
      ['FC Tokyo vs Vissel Kobe — J1 League', 'fc-tokyo', 'vissel-kobe'],
      ['Yokohama F. Marinos vs Shimizu S-Pulse — J1 League', 'yokohama-f-marinos', 'shimizu-s-pulse'],
      ['V-Varen Nagasaki vs Fagiano Okayama — J2 League', 'v-varen-nagasaki', 'fagiano-okayama'],
      ['Cerezo Osaka vs Gamba Osaka — J1 League', 'cerezo-osaka', 'gamba-osaka'],
      ['Avispa Fukuoka vs Tokyo Verdy — J1 League', 'avispa-fukuoka', 'tokyo-verdy'],
    ];
    for (const [title, home, away] of casos) {
      const match = parseSportsMatch(title);
      expect(match.home.slug, title).toBe(home);
      expect(match.away.slug, title).toBe(away);
    }
  });

  it('PSG, Como, LASK, Getafe, Real Sociedad y Auxerre también', () => {
    const casos = [
      ['PSG vs AJ Auxerre — Ligue 1', 'psg', 'aj-auxerre'],
      ['Paris Saint-Germain vs AJ Auxerre — Ligue 1', 'psg', 'aj-auxerre'],
      ['Como 1907 vs LASK — Europa League', 'como-1907', 'lask'],
      ['Getafe vs Real Sociedad — LaLiga', 'getafe', 'real-sociedad'],
    ];
    for (const [title, home, away] of casos) {
      const match = parseSportsMatch(title);
      expect(match.home.slug, title).toBe(home);
      expect(match.away.slug, title).toBe(away);
    }
  });

  it('el póster de un partido extranjero sin foto no es genérico', () => {
    const poster = sportsPosterForEvent({
      title: 'Atlético de Madrid vs FC Barcelona — LaLiga',
      event_category: 'Deportes',
    });
    expect(poster.generic).toBe(false);
    expect(poster.home.crestUrl).toContain('escudos/atletico-de-madrid.webp');
    expect(poster.away.crestUrl).toContain('escudos/fc-barcelona.webp');
  });
});
