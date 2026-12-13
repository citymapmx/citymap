import { TeamCrest } from './SportsEventPoster.jsx';

// Póster deportivo B · Dos líneas centradas (Jonathan, 13 dic 2026,
// opción B de las propuestas de póster centrado). Sustituye a la A
// (fecha protagonista) en partido único y convive con la D en serie:
//   B · Partido único: liga arriba, escudos grandes y centrados y
//       los equipos como protagonistas en dos líneas centradas
//       (local, VS ámbar, visitante); fecha pequeña y lugar debajo,
//       discretos al pie, con hora y precio desde solo si hay.
//   D · Serie completa (serie de béisbol): conserva sus juegos con
//       fecha y hora si hay, pero con los equipos centrados igual
//       que la B y el pie discreto (precio si hay, estadio y ciudad
//       pequeños, logo).
// Se usa en el compartir vertical 1080×1350 y en el encabezado de la
// ficha (variant="detail"). Misma identidad de siempre (colores de
// cada equipo, franjas diagonales, VS ámbar, píldora de liga ámbar).
// Sin hora o sin precio publicados NO se pone nada (ni «Hora por
// confirmar» ni «Precio no publicado»): la línea no se pinta y el
// resto se reacomoda (el pie sigue anclado abajo con marginTop:auto).
// Recorte en ficha de serie (captura de Jonathan, 13 dic: Jaguares
// de Nayarit vs Charros de Jalisco, no se veía el estadio al pie):
// en detail la serie va compacta (escudos y nombres más chicos, pie
// discreto) y la ficha le da un poco más de alto (4:5.15 con 3
// juegos), así el póster aparece completo sin recorte, estadio y
// logo incluidos, aun con el área segura de arriba.
// Escala con cqw: en la hoja se pinta a 1080 px y se reduce con
// transform; el PNG lo dibuja el canvas con la misma organización
// (drawSportsSharePoster en lib/eventShareCard.js).
export default function SportsSharePoster({ share, variant = 'share' }) {
  if (!share) return null;
  const homeColor = share.home?.color || '#123a6d';
  const awayColor = share.away?.color || '#7a1020';
  const series = share.kind === 'series';
  const detail = variant === 'detail';
  const manyGames = series && share.games.length > 3;
  // Serie larga (4–7 juegos): todo se achica en proporción para que
  // quepa completo sin encimarse con el pie.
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
    ? u(manyGames ? (detail ? 15 : 16.5) : detail ? 16.5 : 19)
    : detail
      ? '27cqw'
      : '30cqw';
  const nameSize = series ? u(detail ? 5 : 5.6) : detail ? '7cqw' : '7.6cqw';
  const vsSize = series ? u(3.8) : '4.8cqw';
  // Pie discreto: fecha, hora/precio y lugar pequeños; en serie el
  // precio y el lugar también bajan de tamaño.
  const footerDateSize = detail ? '4.4cqw' : '4.7cqw';
  const footerMetaSize = series ? u(3.9) : detail ? '4cqw' : '4.2cqw';
  const footerPlaceSize = series ? u(3.9) : detail ? '4cqw' : '4.2cqw';
  const logoHeight = series ? u(3.6) : detail ? '3.8cqw' : '4cqw';
  // Hora y precio del partido único comparten una línea discreta al
  // pie; si falta uno va solo el otro y si faltan los dos, nada.
  const metaLine = series
    ? share.priceLine
    : [share.timeLine, share.priceLine].filter(Boolean).join(' · ');
  return (
    <div
      data-sports-share-poster={share.kind}
      data-sports-poster-variant={variant}
      data-sports-layout="centrado-b"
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
            ? 'calc(env(safe-area-inset-top, 0px) + 10px) 6cqw 3.5cqw'
            : `${u(5.5)} 6cqw ${u(4.5)}`,
        }}
      >
        {/* Liga / temporada arriba */}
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

        {/* Aire flexible: los equipos quedan centrados como
            protagonistas entre la liga y el pie (en serie el bloque
            de juegos manda y el aire se reduce solo). */}
        <div aria-hidden="true" style={{ flex: '1 1 auto', minHeight: series ? u(1.5) : '2cqw' }} />

        {/* Escudos grandes y centrados */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: series ? u(6) : '7cqw',
            width: '100%',
            flexShrink: 0,
          }}
        >
          <TeamCrest team={share.home} size={crestSize} />
          <TeamCrest team={share.away} size={crestSize} />
        </div>

        {/* Dos líneas centradas: local, VS ámbar, visitante */}
        <div
          data-sports-team-lines=""
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            width: '100%',
            marginTop: series ? u(2) : '3cqw',
            flexShrink: 0,
          }}
        >
          <div style={{ fontSize: nameSize, fontWeight: 900, lineHeight: 1.12, textTransform: 'uppercase', overflowWrap: 'anywhere', maxWidth: '100%' }}>
            {share.home?.name}
          </div>
          <span
            aria-hidden="true"
            style={{
              fontSize: vsSize,
              fontWeight: 900,
              fontStyle: 'italic',
              color: '#f59e0b',
              textShadow: '0 2px 10px rgba(0,0,0,.6)',
              lineHeight: 1.15,
              margin: series ? `${u(0.6)} 0` : '0.8cqw 0',
            }}
          >
            VS
          </span>
          <div style={{ fontSize: nameSize, fontWeight: 900, lineHeight: 1.12, textTransform: 'uppercase', overflowWrap: 'anywhere', maxWidth: '100%' }}>
            {share.away?.name}
          </div>
        </div>

        {series ? (
          <>
            {share.countdown ? (
              <div
                style={{
                  marginTop: u(2.4),
                  fontSize: u(manyGames ? 4.1 : 4.4),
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
                marginTop: u(2.4),
                display: 'flex',
                flexDirection: 'column',
                gap: u(manyGames ? 1.3 : 1.6),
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
                    padding: manyGames ? `${u(1.2)} ${u(4)}` : `${u(1.5)} ${u(4.5)}`,
                    boxSizing: 'border-box',
                  }}
                >
                  <span style={{ fontSize: u(manyGames ? 3.2 : 3.4), fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.3cqw', color: '#f59e0b', textAlign: 'left' }}>
                    {game.label}
                  </span>
                  <span style={{ fontSize: u(manyGames ? 3.8 : 4), fontWeight: 900, textTransform: 'uppercase' }}>
                    {game.dateLine}
                  </span>
                  <span style={{ fontSize: u(manyGames ? 3.8 : 4), fontWeight: 800, textAlign: 'right' }}>
                    {game.timeLine || ''}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : null}

        {/* Pie discreto anclado abajo: fecha pequeña (partido único),
            hora/precio solo si hay, lugar y logo citymap. Sin hora o
            sin precio no se pone nada de eso. */}
        <div
          data-sports-footer="discreto"
          style={{ marginTop: 'auto', paddingTop: series ? u(2) : '3.5cqw', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: series ? u(1.3) : '1.5cqw', width: '100%', flexShrink: 0 }}
        >
          {!series ? (
            <div style={{ fontSize: footerDateSize, fontWeight: 800, lineHeight: 1.2, textTransform: 'uppercase', overflowWrap: 'anywhere', maxWidth: '96%' }}>
              {share.dateLine}
            </div>
          ) : null}
          {metaLine ? (
            <div style={{ fontSize: footerMetaSize, fontWeight: 800, lineHeight: 1.2, maxWidth: '96%' }}>
              {metaLine}
            </div>
          ) : null}
          <div style={{ fontSize: footerPlaceSize, fontWeight: 700, lineHeight: 1.25, maxWidth: '96%', opacity: 0.92 }}>
            📍 {share.placeLine}
          </div>
          {/* Logo citymap al pie */}
          <img
            src="/logo-brand.png"
            alt="CityMap"
            style={{
              height: logoHeight,
              width: 'auto',
              display: 'block',
              filter: 'brightness(0) invert(1)',
              marginTop: '0.4cqw',
            }}
          />
        </div>
      </div>
    </div>
  );
}
