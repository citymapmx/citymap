import { useState } from 'react';

// Póster deportivo (Jonathan, 13 dic 2026): escudos grandes sobre el
// color de cada equipo, franjas diagonales y los equipos en dos líneas
// centradas con VS ámbar entre ellas (opción B · Dos líneas centradas,
// la misma organización del póster de compartir/ficha, para que
// listado y carrusel se vean coherentes con él). Sin fotos. Si un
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
        fontSize: `calc(${size} * 0.32)`,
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
  // En el hueco de foto de compartir (Historia/Póster libre) y en la
  // ficha genérica el alto es menor que en tarjeta/carrusel: escudos
  // y nombres se achican para que las dos líneas quepan completas
  // sin recorte.
  const share = variant === 'share';
  const crestSize = share ? '26cqw' : detail ? '28cqw' : '34cqw';
  const nameSize = share ? '6cqw' : detail ? '6.2cqw' : '7cqw';
  return (
    <div
      data-sports-poster=""
      data-sports-layout="centrado-b"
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
      {/* Franjas diagonales del póster */}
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
          padding: share ? '6cqw 4cqw' : detail ? '12cqw 5cqw 5cqw' : '18cqw 4cqw 7cqw',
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
            {/* Escudos grandes y centrados */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7cqw',
                width: '100%',
              }}
            >
              <TeamCrest team={poster.home} size={crestSize} />
              <TeamCrest team={poster.away} size={crestSize} />
            </div>
            {/* Dos líneas centradas: local, VS ámbar, visitante */}
            <div
              data-sports-team-lines=""
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                width: '100%',
              }}
            >
              <div style={{ fontSize: nameSize, fontWeight: 900, lineHeight: 1.12, textTransform: 'uppercase', overflowWrap: 'anywhere', maxWidth: '100%' }}>
                {poster.home?.name}
              </div>
              <span
                aria-hidden="true"
                style={{
                  fontSize: '4.6cqw',
                  fontWeight: 900,
                  fontStyle: 'italic',
                  color: '#f59e0b',
                  textShadow: '0 2px 10px rgba(0,0,0,.6)',
                  lineHeight: 1.15,
                  margin: '0.7cqw 0',
                }}
              >
                VS
              </span>
              <div style={{ fontSize: nameSize, fontWeight: 900, lineHeight: 1.12, textTransform: 'uppercase', overflowWrap: 'anywhere', maxWidth: '100%' }}>
                {poster.away?.name}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
