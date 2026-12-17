import { describe, it, expect } from 'vitest';
import {
  parseSportsMatch,
  sportsPosterForEvent,
  SPORTS_TEAMS,
} from '../lib/sportsEvent.js';

// Cuarta lista de escudos (Premier League, 19, 14 dic 2026): escudos
// oficiales en media/cityguide/escudos/<slug>.webp (WebP transparente
// máx. 512 px), verificados visualmente sobre fondo oscuro y con
// HEAD 200 en Storage. Tottenham en blanco monocromo (su azul marino
// oficial es invisible sobre el póster oscuro).

const PREMIER = [
  'arsenal',
  'manchester-city',
  'liverpool',
  'manchester-united',
  'tottenham-hotspur',
  'chelsea',
  'ipswich-town',
  'brentford',
  'newcastle-united',
  'hull-city',
  'nottingham-forest',
  'coventry-city',
  'crystal-palace',
  'everton',
  'sunderland',
  'afc-bournemouth',
  'brighton-hove-albion',
  'leeds-united',
  'aston-villa',
];

describe('escudos Premier League: registro', () => {
  it('los 19 están registrados con su asset en escudos/ (164 en total)', () => {
    expect(SPORTS_TEAMS.length).toBe(164);
    for (const slug of PREMIER) {
      const team = SPORTS_TEAMS.find((t) => t.slug === slug);
      expect(team, slug).toBeTruthy();
      expect(team.crestUrl).toBe(
        `https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/escudos/${slug}.webp`,
      );
      expect(team.aliases.length).toBeGreaterThan(0);
    }
  });

  it('sin alias repetidos en todo el registro; «spurs» sigue siendo San Antonio', () => {
    const seen = new Map();
    for (const team of SPORTS_TEAMS) {
      for (const alias of team.aliases) {
        expect(seen.has(alias), `${alias}: ${seen.get(alias)} y ${team.slug}`).toBe(false);
        seen.set(alias, team.slug);
      }
    }
    expect(seen.get('spurs')).toBe('san-antonio-spurs');
    expect(seen.has('city')).toBe(false);
    expect(seen.has('united')).toBe(false);
  });
});

describe('escudos Premier League: partidos de ejemplo', () => {
  it('nombre completo y variantes razonables resuelven', () => {
    const casos = [
      ['Arsenal vs Manchester City — Premier League', 'arsenal', 'manchester-city'],
      ['Liverpool vs Manchester United — Premier League', 'liverpool', 'manchester-united'],
      ['Man City vs Man Utd — Premier League', 'manchester-city', 'manchester-united'],
      ['Tottenham Hotspur vs Chelsea — Premier League', 'tottenham-hotspur', 'chelsea'],
      ['Tottenham vs Arsenal — Premier League', 'tottenham-hotspur', 'arsenal'],
      ['Ipswich Town vs Brentford — Premier League', 'ipswich-town', 'brentford'],
      ['Ipswich vs Newcastle — Premier League', 'ipswich-town', 'newcastle-united'],
      ['Newcastle United vs Hull City — Premier League', 'newcastle-united', 'hull-city'],
      ['Hull vs Coventry — Premier League', 'hull-city', 'coventry-city'],
      ['Nottingham Forest vs Coventry City — Premier League', 'nottingham-forest', 'coventry-city'],
      ['Forest vs Palace — Premier League', 'nottingham-forest', 'crystal-palace'],
      ['Crystal Palace vs Everton — Premier League', 'crystal-palace', 'everton'],
      ['Sunderland vs AFC Bournemouth — Premier League', 'sunderland', 'afc-bournemouth'],
      ['Bournemouth vs Brighton — Premier League', 'afc-bournemouth', 'brighton-hove-albion'],
      ['Brighton & Hove Albion vs Leeds United — Premier League', 'brighton-hove-albion', 'leeds-united'],
      ['Leeds vs Aston Villa — Premier League', 'leeds-united', 'aston-villa'],
      ['Villa vs Everton — Premier League', 'aston-villa', 'everton'],
    ];
    for (const [title, home, away] of casos) {
      const match = parseSportsMatch(title);
      expect(match.home.slug, title).toBe(home);
      expect(match.away.slug, title).toBe(away);
      expect(match.home.verified, title).toBe(true);
      expect(match.away.verified, title).toBe(true);
    }
  });

  it('el póster de un partido Premier sin foto no es genérico', () => {
    const poster = sportsPosterForEvent({
      title: 'Arsenal vs Liverpool — Premier League',
      event_category: 'Deportes',
    });
    expect(poster.generic).toBe(false);
    expect(poster.home.crestUrl).toContain('escudos/arsenal.webp');
    expect(poster.away.crestUrl).toContain('escudos/liverpool.webp');
  });
});
