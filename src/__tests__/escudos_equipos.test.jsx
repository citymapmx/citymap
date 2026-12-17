import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  parseSportsMatch,
  SPORTS_TEAMS,
  sportsPosterForEvent,
} from '../lib/sportsEvent.js';
import SportsEventPoster from '../components/events/SportsEventPoster.jsx';

// Jonathan, 13 dic 2026 18:21: «Quiero que busques todos los
// logotipos» + «Pero con logo. Si no evitamos». Auditoría contra
// events (categoría Deportes, 220 filas / 217 partidos): faltaban
// 46 equipos y salían con letras (Atlante vs Querétaro). Se
// agregaron 93 escudos oficiales verificados visualmente (Liga MX,
// Tomateros, Capitanes/G League, MLS, NBA/NHL/selecciones, LMB,
// NBA y LFA), subidos a media/cityguide/escudos/<slug>.webp en
// WebP de máx. 512 px (tamaño real de despliegue). Registro total:
// 123 equipos. Los 217 partidos en base resuelven escudo en ambos
// lados (verificado contra PostgREST el 13 dic).
const PARTIDOS_REALES = [
  // Liga MX Clausura 2027 (antes con letras)
  ['Atlante vs Querétaro — Clausura 2027', 'atlante', 'queretaro'],
  ['América vs Pumas — Clausura 2027', 'america', 'pumas'],
  ['América vs Tigres — Clausura 2027', 'america', 'tigres'],
  // Capitanes y G League
  ['Capitanes CDMX vs Memphis Hustle — NBA G League 2026-27', 'capitanes-cdmx', 'memphis-hustle'],
  ['Capitanes CDMX vs Coachella Valley Lakers — NBA G League 2026-27', 'capitanes-cdmx', 'coachella-valley-lakers'],
  ['Capitanes CDMX vs San Diego Clippers — NBA G League 2026-27', 'capitanes-cdmx', 'san-diego-clippers'],
  // MLS Sprint 2027
  ['NYCFC vs Inter Miami CF — MLS Sprint Season 2027', 'nycfc', 'inter-miami'],
  ['LAFC vs San Diego FC — MLS Sprint Season 2027', 'lafc', 'san-diego-fc'],
  ['LA Galaxy vs St. Louis CITY SC — MLS Sprint Season 2027', 'la-galaxy', 'st-louis-city-sc'],
  ['Inter Miami CF vs CF Montréal — MLS Sprint Season 2027', 'inter-miami', 'cf-montreal'],
  // Otros ya en events
  ['New York Knicks vs. San Antonio Spurs', 'new-york-knicks', 'san-antonio-spurs'],
  ['Vancouver Canucks vs. Seattle Kraken', 'vancouver-canucks', 'seattle-kraken'],
  ['Duelo de Leyendas: Colombia vs. España', 'colombia', 'espana'],
  // LMB / NBA / LFA (segunda lista)
  ['Diablos Rojos del México vs Sultanes de Monterrey — LMB', 'diablos-rojos-del-mexico', 'sultanes-de-monterrey'],
  ['Tecos de los Dos Laredos vs Toros de Tijuana — LMB', 'tecos-de-los-dos-laredos', 'toros-de-tijuana'],
  ['Los Angeles Lakers vs Boston Celtics — NBA', 'los-angeles-lakers', 'boston-celtics'],
  ['Makos Cancún vs Panteras CDMX — LFA', 'makos-cancun', 'panteras-cdmx'],
  ['Toros del Estado de México vs Caudillos de Chihuahua — LFA', 'toros-del-estado-de-mexico', 'caudillos-de-chihuahua'],
];

describe('escudos de todos los equipos (13 dic 2026)', () => {
  it('registro completo sin slugs ni alias duplicados, todo con escudo en Storage', () => {
    expect(SPORTS_TEAMS.length).toBe(164);
    const slugs = SPORTS_TEAMS.map((t) => t.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    const aliasOwner = new Map();
    for (const team of SPORTS_TEAMS) {
      expect(team.crestUrl).toMatch(
        /^https:\/\/dpkjxhjkzdlkvyotoeai\.supabase\.co\/storage\/v1\/object\/public\/media\/cityguide\/escudos\/[a-z0-9-]+\.webp$/,
      );
      expect(team.color).toMatch(/^#[0-9a-f]{6}$/i);
      for (const alias of team.aliases) {
        expect(aliasOwner.has(alias)).toBe(false);
        aliasOwner.set(alias, team.slug);
      }
    }
  });

  it('partidos reales de cada liga resuelven escudo en ambos lados, sin letras', () => {
    for (const [title, homeSlug, awaySlug] of PARTIDOS_REALES) {
      const match = parseSportsMatch(title);
      expect(match, title).not.toBeNull();
      expect(match.home.slug, title).toBe(homeSlug);
      expect(match.away.slug, title).toBe(awaySlug);
      expect(match.home.crestUrl).toContain(`/escudos/${homeSlug}.webp`);
      expect(match.away.crestUrl).toContain(`/escudos/${awaySlug}.webp`);
      expect(match.home.verified).toBe(true);
      expect(match.away.verified).toBe(true);
    }
  });

  it('Atlante vs Querétaro pinta los dos escudos en el póster, no iniciales', () => {
    const poster = sportsPosterForEvent({
      title: 'Atlante vs Querétaro — Clausura 2027',
      event_category: 'Deportes',
    });
    const html = renderToStaticMarkup(<SportsEventPoster poster={poster} />);
    expect(html).toContain('escudos/atlante.webp');
    expect(html).toContain('escudos/queretaro.webp');
    // Variante transformada al tamaño real de despliegue.
    expect(html).toContain('resize=contain');
  });

  it('las ligas nuevas completas están registradas', () => {
    const slugs = new Set(SPORTS_TEAMS.map((t) => t.slug));
    // Liga MX 18
    for (const s of ['chivas', 'atlas', 'leon', 'atletico-san-luis', 'necaxa', 'puebla',
      'pachuca', 'santos-laguna', 'toluca', 'tijuana', 'america', 'cruz-azul', 'monterrey',
      'fc-juarez', 'queretaro', 'atlante', 'pumas', 'tigres']) {
      expect(slugs.has(s), s).toBe(true);
    }
    // LMB 20 (con Charros) y LFA 10
    for (const s of ['charros-de-jalisco', 'acereros-de-monclova', 'algodoneros-union-laguna',
      'caliente-de-durango', 'dorados-de-chihuahua', 'rieleros-de-aguascalientes',
      'saraperos-de-saltillo', 'sultanes-de-monterrey', 'tecos-de-los-dos-laredos',
      'toros-de-tijuana', 'bravos-de-leon', 'conspiradores-de-queretaro',
      'diablos-rojos-del-mexico', 'el-aguila-de-veracruz', 'guerreros-de-oaxaca',
      'leones-de-yucatan', 'olmecas-de-tabasco', 'pericos-de-puebla',
      'piratas-de-campeche', 'tigres-de-quintana-roo']) {
      expect(slugs.has(s), s).toBe(true);
    }
    for (const s of ['caudillos-de-chihuahua', 'osos-de-monterrey', 'dinos-de-saltillo',
      'raptors-del-valle-de-mexico', 'reyes-de-jalisco', 'gallos-negros-de-queretaro',
      'mexicas-de-la-ciudad-de-mexico', 'toros-del-estado-de-mexico', 'makos-cancun',
      'panteras-cdmx']) {
      expect(slugs.has(s), s).toBe(true);
    }
  });
});
