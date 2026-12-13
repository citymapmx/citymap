import { TeamCrest } from './SportsEventPoster.jsx';

// Póster deportivo para compartir en post vertical de Instagram
// 1080×1350 (Jonathan, 13 dic 2026). Dos organizaciones, elegidas
// solas según el evento (buildSportsSharePoster):
//   A · Fecha protagonista (partido único): liga/temporada arriba,
//       escudos gigantes, fecha en grande, hora y lugar, precio
//       desde y logo citymap al pie.
//   D · Serie completa (serie de béisbol): cuenta atrás, los juegos
//       con fecha y hora, precio, estadio y ciudad al pie y logo.
// Misma identidad que la plantilla C (colores de cada equipo,
// franjas diagonales, VS ámbar, píldora de liga ámbar) para que
// listado, ficha y compartir se vean de la misma familia. Fecha,
// hora y lugar siempre visibles; sin dato real se dice «Hora por
// confirmar» / «Precio no publicado», nunca se inventa.
// Escala con cqw como la C: en la hoja se pinta a 1080 px y se
// reduce con transform; el PNG lo dibuja el canvas con la misma
// organización (drawSportsSharePoster en lib/eventShareCard.js).
export default function SportsSharePoster({ share }) {
  if (!share) return null;
  const homeColor = share.home?.color || '#123a6d';
  const awayColor = share.away?.color || '#7a1020';
  const series = share.kind === 'series';
  return (
    <div
      data-sports-share-poster={share.kind}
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
          padding: '6cqw 6cqw 5cqw',
        }}
      >
        {/* Liga / temporada arriba (A y D) */}
        <span
          style={{
            background: '#f59e0b',
            color: '#111',
            borderRadius: 999,
            padding: '1.6cqw 4cqw',
            fontSize: '4cqw',
            fontWeight: 900,
            letterSpacing: '0.4cqw',
            textTransform: 'uppercase',
            lineHeight: 1.15,
            maxWidth: '94%',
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
            marginTop: series ? '4cqw' : '6cqw',
          }}
        >
          <TeamCrest team={share.home} size={series ? '24cqw' : '31.5cqw'} />
          <span
            aria-hidden="true"
            style={{
              fontSize: series ? '7.5cqw' : '9cqw',
              fontWeight: 900,
              fontStyle: 'italic',
              color: '#f59e0b',
              textShadow: '0 2px 10px rgba(0,0,0,.6)',
              flexShrink: 0,
            }}
          >
            VS
          </span>
          <TeamCrest team={share.away} size={series ? '24cqw' : '31.5cqw'} />
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr auto 1fr',
            gap: '3cqw',
            width: '100%',
            alignItems: 'start',
            marginTop: '2.5cqw',
          }}
        >
          <div style={{ fontSize: '4.8cqw', fontWeight: 900, lineHeight: 1.15, textTransform: 'uppercase', overflowWrap: 'anywhere' }}>
            {share.home?.name}
          </div>
          <span style={{ width: '9cqw' }} />
          <div style={{ fontSize: '4.8cqw', fontWeight: 900, lineHeight: 1.15, textTransform: 'uppercase', overflowWrap: 'anywhere' }}>
            {share.away?.name}
          </div>
        </div>

        {series ? (
          <>
            {share.countdown ? (
              <div
                style={{
                  marginTop: '4.5cqw',
                  fontSize: '5.5cqw',
                  fontWeight: 900,
                  color: '#f59e0b',
                  textTransform: 'uppercase',
                  letterSpacing: '0.3cqw',
                }}
              >
                {share.countdown}
              </div>
            ) : null}
            {/* Los juegos de la serie, cada uno con fecha y hora */}
            <div style={{ width: '100%', marginTop: '4cqw', display: 'flex', flexDirection: 'column', gap: '2.2cqw' }}>
              {share.games.map((game) => (
                <div
                  key={game.label}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '3cqw',
                    background: 'rgba(255,255,255,.10)',
                    border: '0.35cqw solid rgba(255,255,255,.22)',
                    borderRadius: '3.5cqw',
                    padding: '2.2cqw 4.5cqw',
                    boxSizing: 'border-box',
                  }}
                >
                  <span style={{ fontSize: '3.8cqw', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.3cqw', color: '#f59e0b' }}>
                    {game.label}
                  </span>
                  <span style={{ fontSize: '4.6cqw', fontWeight: 900, textTransform: 'uppercase' }}>
                    {game.dateLine}
                  </span>
                  <span style={{ fontSize: '4.6cqw', fontWeight: 800 }}>{game.timeLine}</span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            {/* Fecha protagonista (A) */}
            <div
              style={{
                marginTop: '4.5cqw',
                fontSize: '8cqw',
                fontWeight: 900,
                lineHeight: 1.12,
                textTransform: 'uppercase',
                overflowWrap: 'anywhere',
              }}
            >
              {share.dateLine}
            </div>
            <div style={{ marginTop: '2.5cqw', fontSize: '5.4cqw', fontWeight: 800 }}>
              {share.timeLine}
            </div>
          </>
        )}

        {/* Precio desde / no publicado + lugar, siempre visibles */}
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2.6cqw', width: '100%' }}>
          <span
            style={{
              background: 'rgba(255,255,255,.14)',
              border: '0.35cqw solid rgba(255,255,255,.30)',
              borderRadius: 999,
              padding: '1.8cqw 4.5cqw',
              fontSize: '4.4cqw',
              fontWeight: 900,
              lineHeight: 1.15,
              maxWidth: '94%',
            }}
          >
            {share.priceLine}
          </span>
          <div style={{ fontSize: '4.6cqw', fontWeight: 800, lineHeight: 1.25, maxWidth: '94%' }}>
            📍 {share.placeLine}
          </div>
          {/* Logo citymap al pie */}
          <img
            src="/logo-brand.png"
            alt="CityMap"
            style={{
              height: '5.2cqw',
              width: 'auto',
              display: 'block',
              filter: 'brightness(0) invert(1)',
              marginTop: '1cqw',
            }}
          />
        </div>
      </div>
    </div>
  );
}
