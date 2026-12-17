import React from 'react';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import TeamUpcomingGames from '../components/detail/JaguaresGames.jsx';
import {
  teamForBusiness,
  teamGameDateLabel,
  teamGameTimeLabel,
  upcomingTeamGames,
} from '../lib/teamGames.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Próximos partidos en el perfil de un equipo (13 dic 2026, Jonathan:
// A · Próximos partidos con pósters; «ese de Jaguares se puede
// utilizar con lo nuestro»). Perfil real verificado por PostgREST:
// Jaguares de Nayarit, Fideliza en Tepic, slug
// tepic-jaguares-de-nayarit; sus series de local traen biz_id NULL,
// así que el enlace es por equipo en código, sin tocar la base.

const JAGUARES = {
  id: '38048329-b08d-4913-b302-547e431cd369',
  name: 'Jaguares de Nayarit ',
  slug: 'tepic-jaguares-de-nayarit',
  city_slug: 'tepic',
  category: 'unidad deportiva',
  plan: 'fideliza',
};

const SERIE_YAQUIS = {
  id: 'ev-yaquis',
  title: 'Jaguares de Nayarit vs Yaquis de Obregón — LMP 2026-27',
  date: '2026-12-18',
  end_date: '2026-12-20',
  time: '19:30',
  venue_name: 'Estadio Coloso del Pacífico Don Alejo Peralta',
  city_slug: 'tepic',
  event_category: 'Deportes',
  biz_id: null,
  status: 'approved',
};

const SERIE_CHARROS = {
  id: 'ev-charros',
  title: 'Jaguares de Nayarit vs Charros de Jalisco — LMP 2026-27',
  date: '2026-12-25',
  end_date: '2026-12-27',
  time: '18:00',
  venue_name: 'Estadio Coloso del Pacífico Don Alejo Peralta',
  city_slug: 'tepic',
  event_category: 'Deportes',
  biz_id: null,
  status: 'approved',
};

describe('próximos partidos: emparejamiento equipo ↔ perfil', () => {
  it('Jaguares de Nayarit (Fideliza, Tepic) es equipo del registro', () => {
    const team = teamForBusiness(JAGUARES);
    expect(team.slug).toBe('jaguares-de-nayarit');
    expect(team.crestUrl).toContain('escudos/jaguares-de-nayarit-v2.webp');
  });

  it('un negocio que no es equipo no muestra sección', () => {
    expect(teamForBusiness({ name: 'KAVA', slug: 'tepic-kava' })).toBeNull();
    expect(teamForBusiness(null)).toBeNull();
    expect(upcomingTeamGames([SERIE_YAQUIS], { name: 'KAVA', slug: 'tepic-kava' })).toEqual([]);
  });

  it('empareja también solo por slug o solo por nombre, con categoría deportiva', () => {
    expect(
      teamForBusiness({ slug: 'tepic-jaguares-de-nayarit', category: 'unidad deportiva' }).slug,
    ).toBe('jaguares-de-nayarit');
    expect(
      teamForBusiness({ name: 'Jaguares de Nayarit', category: 'unidad deportiva' }).slug,
    ).toBe('jaguares-de-nayarit');
  });

  it('un restaurante cuyo slug termina en ciudad-equipo no hereda el calendario', () => {
    // Caso real 17 dic 2026: Casa Prime Monterrey (restaurantes,
    // Carnes y Parrilla) mostraba los partidos de Monterrey porque
    // su slug termina en «-monterrey», igual que el equipo. El museo
    // MARCO caía en la misma trampa.
    const casaPrime = {
      name: 'Casa Prime Monterrey',
      slug: 'monterrey-casa-prime-monterrey',
      city_slug: 'monterrey',
      category: 'restaurantes',
      subcategory: 'Carnes y Parrilla',
      plan: 'free',
    };
    const marco = {
      name: 'Museo de Arte Contemporáneo de Monterrey (MARCO)',
      slug: 'monterrey-museo-de-arte-contemporaneo-de-monterrey',
      city_slug: 'monterrey',
      category: 'lugares',
      subcategory: 'Museo',
      plan: 'free',
    };
    const partidoMonterrey = {
      id: 'ev-monterrey-atlas',
      title: 'Monterrey vs Atlas — Clausura 2027',
      date: '2027-01-16',
      time: '19:00',
      venue_name: 'Estadio BBVA',
      city_slug: 'guadalupe',
      event_category: 'Deportes',
      biz_id: null,
      status: 'approved',
    };
    expect(teamForBusiness(casaPrime)).toBeNull();
    expect(teamForBusiness(marco)).toBeNull();
    expect(upcomingTeamGames([partidoMonterrey], casaPrime, { today: '2026-12-17' })).toEqual([]);
    const html = renderToStaticMarkup(
      <TeamUpcomingGames business={casaPrime} T={{ text: '#111', sub: '#666' }} events={[partidoMonterrey]} onEventTap={() => {}} />,
    );
    expect(html).toBe('');
  });

  it('un estadio con el equipo en el slug conserva su calendario', () => {
    const estadioCharros = {
      name: 'Estadio Charros de Jalisco',
      slug: 'zapopan-estadio-charros-de-jalisco',
      city_slug: 'zapopan',
      category: 'unidad deportiva',
      subcategory: 'Estadio',
      plan: 'free',
    };
    expect(teamForBusiness(estadioCharros).slug).toBe('charros-de-jalisco');
  });
});

describe('próximos partidos: solo local, futuros, ordenados', () => {
  const today = '2026-12-14';

  it('las dos series futuras de Jaguares entran en orden de fecha', () => {
    const games = upcomingTeamGames([SERIE_CHARROS, SERIE_YAQUIS], JAGUARES, { today });
    expect(games.map((g) => g.id)).toEqual(['ev-yaquis', 'ev-charros']);
  });

  it('la serie ya terminada no entra; la en curso sí', () => {
    const pasada = { ...SERIE_YAQUIS, id: 'ev-pasada', date: '2026-12-11', end_date: '2026-12-13' };
    expect(upcomingTeamGames([pasada], JAGUARES, { today })).toEqual([]);
    const enCurso = { ...SERIE_YAQUIS, id: 'ev-curso', date: '2026-12-13', end_date: '2026-12-15' };
    expect(upcomingTeamGames([enCurso], JAGUARES, { today }).map((g) => g.id)).toEqual(['ev-curso']);
  });

  it('de visitante no entra, ni con biz_id del perfil', () => {
    const visita = {
      ...SERIE_YAQUIS,
      id: 'ev-visita',
      title: 'Yaquis de Obregón vs Jaguares de Nayarit — LMP 2026-27',
      biz_id: JAGUARES.id,
    };
    expect(upcomingTeamGames([visita], JAGUARES, { today })).toEqual([]);
  });

  it('ligado por biz_id sin «vs» entra; sin enlace y sin equipo local, no', () => {
    const generico = {
      id: 'ev-generico',
      title: 'Noche de inauguración en el estadio',
      date: '2026-12-20',
      event_category: 'Deportes',
      biz_id: JAGUARES.id,
      status: 'approved',
    };
    expect(upcomingTeamGames([generico], JAGUARES, { today }).map((g) => g.id)).toEqual(['ev-generico']);
    expect(upcomingTeamGames([{ ...generico, biz_id: null }], JAGUARES, { today })).toEqual([]);
  });

  it('fecha y hora salen de los datos reales, en 12 h y sin inventar', () => {
    expect(teamGameDateLabel(SERIE_YAQUIS)).toContain('18');
    expect(teamGameDateLabel(SERIE_YAQUIS)).toContain('20');
    expect(teamGameTimeLabel(SERIE_YAQUIS)).toBe('7:30 p. m.');
    expect(teamGameTimeLabel(SERIE_CHARROS)).toBe('6:00 p. m.');
    expect(teamGameTimeLabel({ time: null })).toBe('');
    expect(teamGameDateLabel({ date: null })).toBe('');
  });
});

describe('próximos partidos: la sección en la ficha', () => {
  const T = { text: '#111', sub: '#666' };

  it('pinta «Próximos partidos» con mini pósters de escudos y fecha', () => {
    const html = renderToStaticMarkup(
      <TeamUpcomingGames business={JAGUARES} T={T} events={[SERIE_YAQUIS, SERIE_CHARROS]} onEventTap={() => {}} />,
    );
    expect(html).toContain('Próximos partidos');
    expect(html).toContain('data-sports-poster');
    expect(html).toContain('escudos');
    expect(html).toContain('Estadio Coloso del Pacífico Don Alejo Peralta');
    expect(html).toContain('7:30 p. m.');
    // El enlace al calendario oficial de Jaguares se conserva.
    expect(html).toContain('href="https://jaguaresdenayarit.com/rol-de-juego/"');
    // Ya no se pide la API inexistente.
    expect(html).not.toContain('jaguares-games');
  });

  it('sin partidos futuros no se pinta nada', () => {
    const html = renderToStaticMarkup(
      <TeamUpcomingGames business={JAGUARES} T={T} events={[]} onEventTap={() => {}} />,
    );
    expect(html).toBe('');
  });

  it('cableado: la ficha la monta con eventos y tap al partido; la Agenda no duplica', () => {
    const detail = read('../views/DetailView.jsx');
    expect(detail).toContain('<TeamUpcomingGames business={business} T={dT} events={events} onEventTap={handleEventTap} />');
    expect(detail).toContain('!teamGameIds.has(e.id)');
    const section = read('../components/detail/JaguaresGames.jsx');
    expect(section).not.toContain('/api/jaguares-games');
    expect(section).toContain('upcomingTeamGames');
    expect(section).toContain('variant="mini"');
    expect(section).toContain('onEventTap?.(ev)');
  });
});
