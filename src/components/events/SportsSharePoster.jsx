import { SportsLeaguePill, SportsSunburst, SportsTeamsRow } from './SportsEventPoster.jsx';
import { getThumbSrcSet, getThumbUrl, photoCrossOrigin } from '../../lib/utils.js';

// Póster deportivo de la preview B (Jonathan, 13 dic 2026; corrección
// 17:56 «Las letras de la preview se veían mejor porque estaban más
// chicas, pon esas mismas. También el nombre de los equipo se ve
// mejor así» + «El VS entre los logos» + «Y el nombre abajo en 2
// líneas si es necesario»). Tamaños exactos de la preview B del
// Space propuestas-poster-deportivo-centrado:
//   liga 3.2cqw con tracking .14em (achicada el 13 dic 18:12 y
//   otra vez el 14 dic: más chica, siempre una línea) ·
//   escudo 45cqw de alto · nombre
//   5.5cqw peso 800 DEBAJO de cada escudo (2 líneas si hace falta) ·
//   VS 10.5cqw entre los logos, subido 6.5cqw · fecha 4.3cqw peso
//   700 con tracking .1em · lugar 3.9cqw peso 500 atenuado.
//   B · Partido único: esa composición tal cual, con hora/precio
//       discretos al pie solo si hay.
//   D · Serie completa (serie de béisbol): la misma composición en
//       proporción menor (escudos y letras achicados parejo) para
//       que quepan sus juegos con fecha y hora si hay, y el pie
//       discreto (precio si hay, estadio y ciudad pequeños, logo).
// Se usa en el compartir vertical 1080×1350 y en el encabezado de la
// ficha (variant="detail", mismos tamaños: la ficha es 4:5 como la
// preview). Misma identidad de siempre (colores de cada equipo,
// rayos sutiles —sin franjas diagonales desde el 13 dic 2026—,
// VS ámbar, píldora de liga ámbar).
// Sin hora o sin precio publicados NO se pone nada (ni «Hora por
// confirmar» ni «Precio no publicado»): la línea no se pinta y el
// resto se reacomoda (los equipos quedan centrados entre la liga y
// el pie, que sigue anclado abajo).
// Recorte en ficha de serie (captura de Jonathan, 13 dic: Jaguares
// de Nayarit vs Charros de Jalisco, no se veía el estadio al pie):
// en detail la serie va compacta y la ficha le da un poco más de
// alto (4:5.15 con 3 juegos), así el póster aparece completo sin
// recorte, estadio y logo incluidos, aun con el área segura de
// arriba.
// Escala con cqw: en la hoja se pinta a 1080 px y se reduce con
// transform; el PNG lo dibuja el canvas con la misma organización
// (drawSportsSharePoster en lib/eventShareCard.js).
export default function SportsSharePoster({ share, variant = 'share' }) {
  if (!share) return null;
  const single = share.kind === 'single-logo' ? share.single : null;
  const homeColor = single?.color || share.home?.color || '#123a6d';
  const awayColor = single ? '#1c1c22' : share.away?.color || '#7a1020';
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
  // Partido único: los tamaños exactos de la preview B, igual en
  // ficha y en compartir. Serie: la misma composición achicada
  // parejo para dejar sitio a los juegos.
  const crestSize = series ? u(detail ? 23 : 24) : '45cqw';
  const nameSize = series ? u(detail ? 4.4 : 4.6) : '5.5cqw';
  const vsSize = series ? u(detail ? 7 : 7.5) : '10.5cqw';
  const vsShift = series ? u(-4) : '-6.5cqw';
  const teamGap = series ? u(2.2) : '3.4cqw';
  // Pie discreto de la preview B: fecha 4.3cqw con tracking, lugar
  // 3.9cqw atenuado; hora/precio en el mismo tamaño chico del lugar.
  const footerDateSize = '4.3cqw';
  const footerMetaSize = series ? u(3.9) : '3.9cqw';
  const footerPlaceSize = series ? u(3.9) : '3.9cqw';
  const logoHeight = series ? u(3.5) : '3.5cqw';
  // Hora y precio del partido único comparten una línea discreta al
  // pie; si falta uno va solo el otro y si faltan los dos, nada.
  const metaLine = series
    ? share.priceLine
    : [share.timeLine, share.priceLine].filter(Boolean).join(' · ');
  return (
    <div
      data-sports-share-poster={share.kind}
      data-sports-poster-variant={variant}
      data-sports-layout="preview-b"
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
      {/* Rayos sutiles desde el centro, detrás del VS (patrón A,
          apenas perceptible; en serie el centro sube con los
          escudos, que van sobre los juegos). */}
      <SportsSunburst centerY={series ? '32%' : '40%'} />
      <div
        style={{
          position: 'relative',
          height: '100%',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          // Padding de la preview B (6.5 / 4.5 / 5). En la ficha los
          // botones flotantes (atrás/corazón/compartir) van sobre
          // las esquinas: la píldora de liga baja bajo el área
          // segura y se angosta para no meterse debajo de ellos.
          padding: detail
            ? 'calc(env(safe-area-inset-top, 0px) + 10px) 4.5cqw 5cqw'
            : series
              ? `${u(5.5)} 4.5cqw ${u(5)}`
              : '6.5cqw 4.5cqw 5cqw',
        }}
      >
        {/* Liga / temporada arriba, más chica y en una línea; en
            ficha angosta (64%) para no pisar atrás/corazón/
            compartir, y la letra se achica más si la liga es larga. */}
        <SportsLeaguePill
          fontSize={series ? u(3) : '3.2cqw'}
          padding={series ? `${u(1.15)} ${u(3.8)}` : '1.3cqw 4.2cqw'}
          maxWidth={detail ? '64%' : '94%'}
        >
          {share.league}
        </SportsLeaguePill>

        {/* Equipos centrados entre la píldora y la fecha (Jonathan,
            13 dic: «la posición de los logos quede centrada entre
            la píldora y la fecha»): el área es flex:1 entre la
            píldora y el pie —cuya primera línea es la fecha— y el
            respiro es simétrico (2cqw arriba y abajo) para que el
            centro del bloque sea el punto medio exacto. En serie
            los juegos van debajo de los equipos dentro del mismo
            bloque centrado entre la píldora y el pie. */}
        <div
          data-sports-teams-area=""
          style={{
            flex: '1 1 auto',
            minHeight: 0,
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: series ? `${u(2)} 0` : '2cqw 0',
            boxSizing: 'border-box',
          }}
        >
          {single ? (
            // Un solo logo (Fórmula 1): logo oficial grande centrado
            // y nombre del GP debajo; el pie discreto (fecha, hora si
            // hay, circuito y ciudad) va igual que en partido único.
            <div
              data-sports-single-logo=""
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '6cqw',
                width: '100%',
              }}
            >
              <img
                src={getThumbUrl(single.crestUrl, 400, 400, 'contain')}
                srcSet={getThumbSrcSet(single.crestUrl, [200, 400], 400, 'contain')}
                sizes="(max-width: 640px) 70vw, 380px"
                crossOrigin={photoCrossOrigin(single.crestUrl)}
                alt=""
                loading="lazy"
                decoding="async"
                style={{
                  width: '76cqw',
                  maxWidth: '100%',
                  height: 'auto',
                  objectFit: 'contain',
                  display: 'block',
                  filter: 'drop-shadow(0 2.4cqw 3.4cqw rgba(0,0,0,.55))',
                }}
              />
              <div
                style={{
                  fontSize: '7cqw',
                  fontWeight: 800,
                  lineHeight: 1.14,
                  textTransform: 'uppercase',
                  textWrap: 'balance',
                  overflowWrap: 'anywhere',
                  textShadow: '0 2px 14px rgba(0,0,0,.6)',
                }}
              >
                {share.title}
              </div>
            </div>
          ) : (
          <SportsTeamsRow
            home={share.home}
            away={share.away}
            crestSize={crestSize}
            nameSize={nameSize}
            vsSize={vsSize}
            vsShift={vsShift}
            teamGap={teamGap}
            imgSizes={series ? '(max-width: 640px) 24vw, 110px' : '(max-width: 640px) 38vw, 175px'}
          />
          )}

          {series ? (
            <>
              {/* Cuenta atrás solo en la ficha (variant="detail"):
                  en la tarjeta que se comparte no va «¡Faltan X
                  días!» (15 dic 2026, Jonathan), aunque los datos
                  la trajeran. */}
              {detail && share.countdown ? (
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
              {/* Los juegos de la serie: fecha siempre; la hora solo
                  si hay hora real de ese juego (sin hora, la fecha
                  queda centrada y no se pone texto alguno). */}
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
                    {/* Fecha centrada en la fila (16 dic 2026,
                        Jonathan: «centra las fechas»): columna
                        central del grid 1fr/auto/1fr, centrada
                        también en su celda, sin importar cuánto
                        midan «Juego N» y la hora. El PNG ya la
                        dibuja en el centro (cx). */}
                    <span style={{ fontSize: u(manyGames ? 3.8 : 4), fontWeight: 900, textTransform: 'uppercase', textAlign: 'center', justifySelf: 'center' }}>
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
        </div>

        {/* Pie discreto anclado abajo: fecha pequeña con tracking
            (partido único), hora/precio solo si hay, lugar atenuado
            y logo citymap. Sin hora o sin precio no se pone nada
            de eso. */}
        <div
          data-sports-footer="discreto"
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: series ? u(2.6) : '2.6cqw', width: '100%', flexShrink: 0 }}
        >
          {!series ? (
            <div
              style={{
                fontSize: footerDateSize,
                fontWeight: 700,
                letterSpacing: '0.1em',
                lineHeight: 1.2,
                textTransform: 'uppercase',
                color: 'rgba(255,255,255,.95)',
                overflowWrap: 'anywhere',
                maxWidth: '96%',
              }}
            >
              {share.dateLine}
            </div>
          ) : null}
          {metaLine ? (
            <div style={{ fontSize: footerMetaSize, fontWeight: 600, lineHeight: 1.2, maxWidth: '96%' }}>
              {metaLine}
            </div>
          ) : null}
          <div
            style={{
              fontSize: footerPlaceSize,
              fontWeight: 500,
              lineHeight: 1.25,
              maxWidth: '96%',
              color: 'rgba(255,255,255,.78)',
            }}
          >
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
            }}
          />
        </div>
      </div>
    </div>
  );
}
