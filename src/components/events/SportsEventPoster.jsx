import { useState } from 'react';

// Póster deportivo C (Jonathan, 13 dic 2026): escudos gigantes sobre el
// color de cada equipo, franjas diagonales y VS ámbar. Sin fotos. Si un
// escudo no está verificado (o falla al cargar) salen las iniciales del
// equipo, nunca un logo inventado ni una imagen rota.
//
// Se escala solo con unidades cqw (container queries): la misma pieza
// sirve en la tarjeta del listado (~170 px), el carrusel de inicio
// (~110 px), la ficha (~460 px) y la vista previa de compartir (1080 px).
export function TeamCrest({ team, size = '34cqw' }) {
  const [failed, setFailed] = useState(false);
  if (team?.crestUrl && !failed) {
    return (
      <img
        src={team.crestUrl}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        style={{
          width: size,
          height: size,
          objectFit: 'contain',
          display: 'block',
          filter: 'drop-shadow(0 2.5cqw 4cqw rgba(0,0,0,.5)) drop-shadow(0 0 3cqw rgba(255,255,255,.28))',
        }}
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      style={{
        width: `calc(${size} * 0.88)`,
        height: `calc(${size} * 0.88)`,
        borderRadius: '50%',
        background: 'rgba(255,255,255,.12)',
        border: '0.8cqw solid rgba(255,255,255,.75)',
        display: 'grid',
        placeItems: 'center',
        color: '#fff',
        fontSize: '11cqw',
        fontWeight: 900,
        letterSpacing: '0.5cqw',
        boxSizing: 'border-box',
      }}
    >
      {team?.initials || '?'}
    </div>
  );
}

export default function SportsEventPoster({ poster, variant = 'card', style }) {
  if (!poster) return null;
  const homeColor = poster.home?.color || '#123a6d';
  const awayColor = poster.away?.color || '#7a1020';
  const detail = variant === 'detail';
  return (
    <div
      data-sports-poster=""
      role="img"
      aria-label={poster.title || 'Evento deportivo'}
      style={{
        containerType: 'inline-size',
        position: 'relative',
        width: '100%',
        height: '100%',
        minHeight: detail ? 360 : undefined,
        overflow: 'hidden',
        boxSizing: 'border-box',
        color: '#fff',
        fontFamily: 'var(--heading), system-ui, sans-serif',
        background: `linear-gradient(100deg, ${homeColor} 0%, #0a1220 52%, ${awayColor} 100%)`,
        ...style,
      }}
    >
      {/* Franjas diagonales del póster C */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'repeating-linear-gradient(115deg, rgba(255,255,255,.05) 0 14px, transparent 14px 28px)',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'relative',
          height: '100%',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '3cqw',
          padding: detail ? '14cqw 5cqw 7cqw' : '18cqw 4cqw 7cqw',
          textAlign: 'center',
        }}
      >
        {poster.league ? (
          <span
            style={{
              background: '#f59e0b',
              color: '#111',
              borderRadius: 999,
              padding: '1.4cqw 3.4cqw',
              fontSize: '3.6cqw',
              fontWeight: 900,
              letterSpacing: '0.35cqw',
              textTransform: 'uppercase',
              lineHeight: 1.15,
              maxWidth: '92%',
            }}
          >
            {poster.league}
          </span>
        ) : null}
        {poster.generic ? (
          <>
            <span
              style={{
                background: '#f59e0b',
                color: '#111',
                borderRadius: 999,
                padding: '1.4cqw 3.4cqw',
                fontSize: '3.6cqw',
                fontWeight: 900,
                letterSpacing: '0.35cqw',
                textTransform: 'uppercase',
              }}
            >
              Deportes
            </span>
            <div
              style={{
                fontSize: '8.5cqw',
                fontWeight: 900,
                lineHeight: 1.12,
                textTransform: 'uppercase',
                overflowWrap: 'anywhere',
              }}
            >
              {poster.title}
            </div>
          </>
        ) : (
          <>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '2.5cqw',
                width: '100%',
              }}
            >
              <TeamCrest team={poster.home} />
              <span
                aria-hidden="true"
                style={{
                  fontSize: '9cqw',
                  fontWeight: 900,
                  fontStyle: 'italic',
                  color: '#f59e0b',
                  textShadow: '0 2px 10px rgba(0,0,0,.6)',
                  flexShrink: 0,
                }}
              >
                VS
              </span>
              <TeamCrest team={poster.away} />
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr auto 1fr',
                gap: '2.5cqw',
                width: '100%',
                alignItems: 'start',
              }}
            >
              <div style={{ fontSize: '4.6cqw', fontWeight: 900, lineHeight: 1.15, textTransform: 'uppercase', overflowWrap: 'anywhere' }}>
                {poster.home?.name}
              </div>
              <span style={{ width: '9cqw' }} />
              <div style={{ fontSize: '4.6cqw', fontWeight: 900, lineHeight: 1.15, textTransform: 'uppercase', overflowWrap: 'anywhere' }}>
                {poster.away?.name}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
