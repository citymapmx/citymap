import { TeamCrest } from './SportsEventPoster.jsx';

// Póster deportivo A/D (Jonathan, 13 dic 2026). Dos organizaciones,
// elegidas solas según el evento (buildSportsSharePoster):
//   A · Fecha protagonista (partido único): liga/temporada arriba,
//       escudos gigantes, fecha en grande, hora si hay, precio desde
//       si hay, lugar/ciudad y logo citymap al pie.
//   D · Serie completa (serie de béisbol): cuenta atrás, los juegos
//       con fecha y hora si hay, precio si hay, estadio y ciudad al
//       pie y logo.
// Se usa en el compartir vertical 1080×1350 y en el encabezado de la
// ficha (variant="detail", proporción 4:5: Jonathan pidió ahí el
// diseño completo del póster, no solo los escudos). Misma identidad
// que la plantilla C (colores de cada equipo, franjas diagonales, VS
// ámbar, píldora de liga ámbar).
// Sin hora o sin precio publicados NO se pone nada (ni «Hora por
// confirmar» ni «Precio no publicado», corrección 13 dic 16:50): la
// línea no se pinta y el resto se reacomoda (el pie sigue anclado
// abajo con marginTop:auto y el hueco queda como aire, sin encimar).
// Los tamaños son compactos a propósito: con nombres y fecha en dos
// líneas el contenido completo cabe en el 4:5 sin encimarse con el
// pie (antes la hora caía sobre la píldora de precio).
// Escala con cqw como la C: en la hoja se pinta a 1080 px y se
// reduce con transform; el PNG lo dibuja el canvas con la misma
// organización (drawSportsSharePoster en lib/eventShareCard.js).
export default function SportsSharePoster({ share, variant = 'share' }) {
  if (!share) return null;
  const homeColor = share.home?.color || '#123a6d';
  const awayColor = share.away?.color || '#7a1020';
  const series = share.kind === 'series';
  const detail = variant === 'detail';
  const manyGames = series && share.games.length > 3;
  // Serie larga (4–7 juegos): todo se achica en proporción para que
  // quepa completo en el 4:5 sin encimarse con el pie.
  const scale = !series
    ? 1
    : share.games.length <= 3
      ? 1
      : share.games.length === 4
        ? 0.94
        : share.games.length === 5
          ? 0.88
          : share.games.length === 6
            ? 0.82
            : 0.76;
  const u = (n) => `${(n * scale).toFixed(2)}cqw`;
  const crestSize = series
    ? u(manyGames ? (detail ? 15.5 : 17) : detail ? 19 : 21)
    : detail
      ? '23cqw'
      : '28cqw';
  return (
    <div
      data-sports-share-poster={share.kind}
      data-sports-poster-variant={variant}
      role="img"
      aria-label={share.title || 'Evento deportivo'}
      style={{
        containerType: 'inline-size',
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        boxSizing: 'border-box',
        color: '#fff',
        fontFamily: 'var(--heading), system-ui, sans-serif',
        background: `linear-gradient(100deg, ${homeColor} 0%, #0a1220 52%, ${awayColor} 100%)`,
      }}
    >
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
          textAlign: 'center',
          // En la ficha los botones flotantes (atrás/corazón/compartir)
          // van sobre las esquinas: la píldora de liga baja bajo el
          // área segura y se angosta para no meterse debajo de ellos.
          padding: detail
            ? 'calc(env(safe-area-inset-top, 0px) + 10px) 6cqw 4cqw'
            : `${u(5.5)} 6cqw ${u(4.5)}`,
        }}
      >
        {/* Liga / temporada arriba (A y D) */}
        <span
          style={{
            background: '#f59e0b',
            color: '#111',
            borderRadius: 999,
            padding: `${u(1.4)} ${u(3.6)}`,
            fontSize: u(3.7),
            fontWeight: 900,
            letterSpacing: '0.35cqw',
            textTransform: 'uppercase',
            lineHeight: 1.15,
            maxWidth: detail ? '64%' : '94%',
            flexShrink: 0,
          }}
        >
          {share.league}
        </span>

        {/* Escudos gigantes + VS ámbar (como la plantilla C) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '3cqw',
            width: '100%',
            marginTop: series ? u(3.5) : '4cqw',
            flexShrink: 0,
          }}
        >
          <TeamCrest team={share.home} size={crestSize} />
          <span
            aria-hidden="true"
            style={{
              fontSize: series ? u(7) : '8.5cqw',
              fontWeight: 900,
              fontStyle: 'italic',
              color: '#f59e0b',
              textShadow: '0 2px 10px rgba(0,0,0,.6)',
              flexShrink: 0,
            }}
          >
            VS
          </span>
          <TeamCrest team={share.away} size={crestSize} />
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr auto 1fr',
            gap: '3cqw',
            width: '100%',
            alignItems: 'start',
            marginTop: u(2),
            flexShrink: 0,
          }}
        >
          <div style={{ fontSize: u(4.2), fontWeight: 900, lineHeight: 1.15, textTransform: 'uppercase', overflowWrap: 'anywhere' }}>
            {share.home?.name}
          </div>
          <span style={{ width: '8.5cqw' }} />
          <div style={{ fontSize: u(4.2), fontWeight: 900, lineHeight: 1.15, textTransform: 'uppercase', overflowWrap: 'anywhere' }}>
            {share.away?.name}
          </div>
        </div>

        {series ? (
          <>
            {share.countdown ? (
              <div
                style={{
                  marginTop: u(3.5),
                  fontSize: u(manyGames ? 4.6 : 5.2),
                  fontWeight: 900,
                  color: '#f59e0b',
                  textTransform: 'uppercase',
                  letterSpacing: '0.3cqw',
                  lineHeight: 1.15,
                  flexShrink: 0,
                }}
              >
                {share.countdown}
              </div>
            ) : null}
            {/* Los juegos de la serie: fecha siempre; la hora solo si
                hay hora real de ese juego (sin hora, la fecha queda
                centrada y no se pone texto alguno). */}
            <div
              style={{
                width: '100%',
                marginTop: u(3.5),
                display: 'flex',
                flexDirection: 'column',
                gap: u(manyGames ? 1.6 : 2),
                flexShrink: 0,
              }}
            >
              {share.games.map((game) => (
                <div
                  key={game.label}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr auto 1fr',
                    alignItems: 'center',
                    gap: '3cqw',
                    background: 'rgba(255,255,255,.10)',
                    border: '0.35cqw solid rgba(255,255,255,.22)',
                    borderRadius: '3.5cqw',
                    padding: manyGames ? `${u(1.5)} ${u(4)}` : `${u(2)} ${u(4.5)}`,
                    boxSizing: 'border-box',
                  }}
                >
                  <span style={{ fontSize: u(manyGames ? 3.4 : 3.7), fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.3cqw', color: '#f59e0b', textAlign: 'left' }}>
                    {game.label}
                  </span>
                  <span style={{ fontSize: u(manyGames ? 4.1 : 4.5), fontWeight: 900, textTransform: 'uppercase' }}>
                    {game.dateLine}
                  </span>
                  <span style={{ fontSize: u(manyGames ? 4.1 : 4.5), fontWeight: 800, textAlign: 'right' }}>
                    {game.timeLine || ''}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            {/* Fecha protagonista (A); la hora solo si hay hora. */}
            <div
              style={{
                marginTop: '3cqw',
                fontSize: detail ? '6.4cqw' : '7.4cqw',
                fontWeight: 900,
                lineHeight: 1.12,
                textTransform: 'uppercase',
                overflowWrap: 'anywhere',
                flexShrink: 0,
              }}
            >
              {share.dateLine}
            </div>
            {share.timeLine ? (
              <div style={{ marginTop: '1.8cqw', fontSize: '5.1cqw', fontWeight: 800, lineHeight: 1.15, flexShrink: 0 }}>
                {share.timeLine}
              </div>
            ) : null}
          </>
        )}

        {/* Pie anclado abajo: precio desde solo si hay precio, lugar y
            logo citymap. Sin precio, el lugar y el logo suben solos. */}
        <div style={{ marginTop: 'auto', paddingTop: u(2.5), display: 'flex', flexDirection: 'column', alignItems: 'center', gap: u(2), width: '100%', flexShrink: 0 }}>
          {share.priceLine ? (
            <span
              style={{
                background: 'rgba(255,255,255,.14)',
                border: '0.35cqw solid rgba(255,255,255,.30)',
                borderRadius: 999,
                padding: `${u(1.4)} ${u(4.2)}`,
                fontSize: u(4.2),
                fontWeight: 900,
                lineHeight: 1.15,
                maxWidth: '94%',
              }}
            >
              {share.priceLine}
            </span>
          ) : null}
          <div style={{ fontSize: u(4.4), fontWeight: 800, lineHeight: 1.25, maxWidth: '94%' }}>
            📍 {share.placeLine}
          </div>
          {/* Logo citymap al pie */}
          <img
            src="/logo-brand.png"
            alt="CityMap"
            style={{
              height: u(4.6),
              width: 'auto',
              display: 'block',
              filter: 'brightness(0) invert(1)',
              marginTop: '0.6cqw',
            }}
          />
        </div>
      </div>
    </div>
  );
}
