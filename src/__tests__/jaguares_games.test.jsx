import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import TeamUpcomingGames from '../components/detail/JaguaresGames.jsx';
import NextGames from '../../web-next/src/components/detail/JaguaresGames.jsx';
const T={text:'#111',sub:'#666'};
// Vite (13 dic 2026, Jonathan: A · Próximos partidos con pósters): la
// sección de Jaguares ya no pide /api/jaguares-games; el calendario
// sale de nuestros eventos con mini pósters. Next conserva la vieja.
describe('Vite próximos partidos en el perfil',()=>{
  const events=[{
    id:'ev-yaquis',
    title:'Jaguares de Nayarit vs Yaquis de Obregón — LMP 2026-27',
    date:'2027-12-18',end_date:'2027-12-20',time:'19:30',
    venue_name:'Estadio Coloso del Pacífico Don Alejo Peralta',
    event_category:'Deportes',biz_id:null,status:'approved',
  }];
  it('shows upcoming home games with posters only on the Jaguares profile',()=>{
    const html=renderToStaticMarkup(<TeamUpcomingGames business={{slug:'tepic-jaguares-de-nayarit',name:'Jaguares de Nayarit',category:'unidad deportiva'}} T={T} events={events} onEventTap={()=>{}}/>);
    expect(html).toContain('Próximos partidos');
    expect(html).toContain('data-sports-poster');
    expect(html).toContain('href="https://jaguaresdenayarit.com/rol-de-juego/"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('jaguares-games');
  });
  it('does not add the module to unrelated businesses',()=>{
    expect(renderToStaticMarkup(<TeamUpcomingGames business={{slug:'kava',name:'KAVA'}} T={T} events={events} onEventTap={()=>{}}/>)).toBe('');
  });
  it('supports the profile before its slug has loaded',()=>{
    expect(renderToStaticMarkup(<TeamUpcomingGames business={{name:'Jaguares de Nayarit',category:'unidad deportiva'}} T={T} events={events} onEventTap={()=>{}}/>)).toContain('Próximos partidos');
  });
});
describe('Next Jaguares calendar module',()=>{
  it('shows the official calendar only on the Jaguares profile',()=>{
    const html=renderToStaticMarkup(<NextGames business={{slug:'tepic-jaguares-de-nayarit',name:'Jaguares de Nayarit'}} T={T}/>);
    expect(html).toContain('Juegos de Jaguares');
    expect(html).toContain('href="https://jaguaresdenayarit.com/rol-de-juego/"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('En vivo');
    expect(html).not.toContain('Último resultado');
  });
  it('does not add the module to unrelated businesses',()=>{
    expect(renderToStaticMarkup(<NextGames business={{slug:'kava',name:'KAVA'}} T={T}/>)).toBe('');
  });
  it('supports the profile before its slug has loaded',()=>{
    expect(renderToStaticMarkup(<NextGames business={{name:'Jaguares de Nayarit'}} T={T}/>)).toContain('Ver calendario');
  });
});
