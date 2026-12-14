import { useEffect, useMemo, useState } from 'react';
import SportsEventPoster from '../events/SportsEventPoster.jsx';
import { sportsPosterForEvent } from '../../lib/sportsEvent.js';
import {
  teamForBusiness,
  teamGameDateLabel,
  teamGameTimeLabel,
  upcomingTeamGames,
} from '../../lib/teamGames.js';
import { sb } from '../../lib/supabase.js';

// Próximos partidos en el perfil de un equipo (13 dic 2026, Jonathan:
// A · Próximos partidos con pósters). Sustituye la sección vieja de
// Jaguares que pedía un endpoint inexistente: ahora
// el calendario sale de NUESTROS eventos de Deportes, con el mini
// póster deportivo de cada partido/serie (escudos, preview B) y
// enlace a la ficha del partido. Jaguares de Nayarit es el primero
// (perfil Fideliza en Tepic); cualquier equipo del registro con
// perfil lo muestra solo. Solo partidos de local futuros, ordenados
// por fecha, sin inventar datos (sin hora no se pone hora).
//
// Los eventos del store van filtrados por la ciudad activa: si el
// perfil se abre desde otra ciudad, faltarían. Por eso la sección
// también consulta los suyos por PostgREST (biz_id o título con el
// nombre del equipo) y los mezcla sin duplicar; el filtro fino
// (local, futuro, orden) lo hace upcomingTeamGames en código, sin
// tocar la base (los partidos traen biz_id NULL).

const JAGUARES_CALENDAR_URL = 'https://jaguaresdenayarit.com/rol-de-juego/';

export default function TeamUpcomingGames({ business, T, events = [], onEventTap }) {
  const team = teamForBusiness(business);
  const [fetched, setFetched] = useState([]);
  const businessId = business?.id || null;
  const teamName = team?.name || '';

  useEffect(() => {
    if (!teamName) return undefined;
    let alive = true;
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const titleFilter = `title.ilike.*${encodeURIComponent(teamName)}*`;
    const linkFilter = businessId ? `biz_id.eq.${businessId},${titleFilter}` : titleFilter;
    const params =
      `?select=id,title,slug,date,end_date,time,end_time,venue_name,city_slug,img_url,img,status,description,event_category,biz_id,price,price_type,currency,website,visibility,active` +
      `&status=eq.approved&or=(${linkFilter})&or=(end_date.gte.${todayStr},date.gte.${todayStr})&order=date.asc&limit=50`;
    sb.get('events', params)
      .then((rows) => {
        if (alive && Array.isArray(rows)) setFetched(rows);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [teamName, businessId]);

  const games = useMemo(() => {
    if (!team) return [];
    const byId = new Map();
    for (const ev of [...(events || []), ...fetched]) {
      if (ev?.id && !byId.has(ev.id)) byId.set(ev.id, ev);
    }
    return upcomingTeamGames([...byId.values()], business);
  }, [team, events, fetched, business]);

  if (!team || games.length === 0) return null;

  const isJaguares = team.slug === 'jaguares-de-nayarit';

  return (
    <section aria-label="Próximos partidos" style={{ padding: '20px 0 0', textAlign: 'left' }}>
      <h2
        style={{
          margin: '0 0 12px',
          padding: '0 20px',
          color: T.text,
          fontFamily: 'inherit',
          fontSize: 16,
          fontWeight: 800,
        }}
      >
        Próximos partidos
      </h2>
      <div
        className="scroll-fade-x"
        style={{
          display: 'flex',
          gap: 12,
          overflowX: 'auto',
          padding: '0 20px 10px',
          scrollbarWidth: 'none',
          WebkitOverflowScrolling: 'touch',
          justifyContent: games.length === 1 ? 'center' : undefined,
        }}
      >
        {games.map((ev) => {
          // Mini póster con los escudos (preview B), aunque el evento
          // tenga foto: en el calendario del equipo manda el póster
          // deportivo, como pidió Jonathan (A · con pósters).
          const poster = sportsPosterForEvent({ ...ev, img_url: null, img: null });
          const dateLabel = teamGameDateLabel(ev);
          const timeLabel = teamGameTimeLabel(ev);
          return (
            <button
              key={ev.id}
              type="button"
              className="press"
              onClick={() => onEventTap?.(ev)}
              aria-label={`${ev.title}${dateLabel ? `, ${dateLabel}` : ''}`}
              style={{
                flexShrink: 0,
                width: 150,
                padding: 0,
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                fontFamily: 'inherit',
                textAlign: 'left',
              }}
            >
              <div
                style={{
                  width: 150,
                  height: 188,
                  borderRadius: 16,
                  overflow: 'hidden',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
                }}
              >
                {poster ? (
                  <SportsEventPoster poster={poster} variant="mini" />
                ) : (
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: '#0a1220',
                      color: '#fff',
                      fontSize: 13,
                      fontWeight: 800,
                      padding: 12,
                      boxSizing: 'border-box',
                      textAlign: 'center',
                    }}
                  >
                    {ev.title}
                  </div>
                )}
              </div>
              <div style={{ marginTop: 8, fontSize: 13, fontWeight: 800, color: T.text, lineHeight: 1.3 }}>
                {dateLabel}
                {timeLabel ? ` · ${timeLabel}` : ''}
              </div>
              {ev.venue_name ? (
                <div style={{ marginTop: 2, fontSize: 12, color: T.sub || T.text, lineHeight: 1.35 }}>
                  {ev.venue_name}
                </div>
              ) : null}
            </button>
          );
        })}
      </div>
      {isJaguares ? (
        <p style={{ margin: '2px 20px 0', fontSize: 12 }}>
          <a
            href={JAGUARES_CALENDAR_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Ver calendario oficial de Jaguares de Nayarit (abre en otra pestaña)"
            style={{ color: T.sub || T.text, fontWeight: 700 }}
          >
            Calendario oficial de Jaguares de Nayarit ↗
          </a>
        </p>
      ) : null}
    </section>
  );
}

// Nombre anterior de la sección (solo Jaguares): se conserva como
// alias para no romper imports viejos.
export { TeamUpcomingGames as JaguaresGames };
