import { memo, useState } from 'react';
import { getThumbSrcSet, getThumbUrl, photoCrossOrigin } from '../../lib/utils.js';
import { fitSportsLeaguePillFontSize } from '../../lib/sportsEvent.js';

// Póster deportivo (Jonathan, 13 dic 2026; corrección 17:56): la
// composición y las letras de la preview B del Space
// propuestas-poster-deportivo-centrado, tal cual: nombre de cada
// equipo DEBAJO de su escudo, lado a lado (partido en 2 líneas si
// hace falta), el VS ámbar ENTRE los logos y tipografía chica y
// discreta (nombre 5.5cqw, VS 10.5cqw, liga 3.2cqw con tracking;
// la píldora se achicó el 13 dic 18:12 y otra vez el 14 dic
// (Jonathan: más chica, que «CLAUSURA 2027» no se haga de 2
// líneas en tarjeta, ficha, compartir ni serie), y el bloque de equipos va
// centrado entre la píldora y la fecha/el pie).
// La misma fila de equipos (SportsTeamsRow) se usa en listado,
// carrusel, ficha y compartir 1080×1350 para que todo se vea igual.
// Sin fotos. Si un escudo no está verificado (o falla al cargar)
// salen las iniciales del equipo, nunca un logo inventado ni una
// imagen rota.
//
// Se escala solo con unidades cqw (container queries): la misma
// pieza sirve en la tarjeta del listado (~170 px), el carrusel de
// inicio (~110 px), la ficha (~460 px) y la vista previa de
// compartir (1080 px).
export function TeamCrest({ team, size = '36cqw', imgSizes = '(max-width: 640px) 18vw, 110px', glow = true }) {
  const [failed, setFailed] = useState(false);
  const [useOriginal, setUseOriginal] = useState(false);
  if (team?.crestUrl && !failed) {
    // Escudo al tamaño real de despliegue (Jonathan, 13 dic 18:06):
    // variante transformada de Supabase en caja 200/400 con contain
    // (sin recortar ni deformar) y srcset para que el navegador
    // elija según el ancho en pantalla y la densidad retina, sin
    // pasarse. El original mide 238–800 px y 12–44 KB; en tarjeta
    // se descargan ~5–10 KB y en ficha/compartir ~20–26 KB. Si la
    // transformación fallara, se cae al original y solo después a
    // las iniciales.
    const src = useOriginal ? team.crestUrl : getThumbUrl(team.crestUrl, 200, 200, 'contain');
    return (
      <img
        src={src}
        srcSet={useOriginal ? undefined : getThumbSrcSet(team.crestUrl, [200, 400], 400, 'contain')}
        sizes={imgSizes}
        crossOrigin={photoCrossOrigin(src)}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => (useOriginal ? setFailed(true) : setUseOriginal(true))}
        style={{
          width: size,
          height: size,
          // Como en la preview: el escudo manda en alto y nunca se
          // sale de su columna (contain lo centra sin recortar).
          maxWidth: '100%',
          objectFit: 'contain',
          display: 'block',
          // En tarjeta/mini (escudo ~60 px) un solo drop-shadow
          // (14 dic 2026, auditoría): el segundo (halo blanco) apenas
          // se distingue a ese tamaño y cada filter obliga a pintar
          // el escudo fuera de pantalla en cada fotograma de scroll;
          // con 20 tarjetas por lote eran 80 filtros. Ficha y
          // compartir conservan el doble, como la preview elegida.
          filter: glow
            ? 'drop-shadow(0 2.4cqw 3.4cqw rgba(0,0,0,.55)) drop-shadow(0 0 3cqw rgba(255,255,255,.28))'
            : 'drop-shadow(0 2.4cqw 3.4cqw rgba(0,0,0,.55))',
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
        maxWidth: '100%',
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

function TeamColumn({ team, side, crestSize, nameSize, teamGap, imgSizes, glow }) {
  return (
    <div
      data-sports-team={side}
      style={{
        flex: '1 1 0',
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: teamGap,
      }}
    >
      <TeamCrest team={team} size={crestSize} imgSizes={imgSizes} glow={glow} />
      {/* Nombre bajo su escudo, en 2 líneas si hace falta (preview B:
          5.5cqw, peso 800, balanceado). */}
      <div
        data-sports-team-name={side}
        style={{
          fontSize: nameSize,
          fontWeight: 800,
          lineHeight: 1.14,
          textAlign: 'center',
          textTransform: 'uppercase',
          letterSpacing: '0.01em',
          textWrap: 'balance',
          overflowWrap: 'anywhere',
          textShadow: '0 2px 14px rgba(0,0,0,.6)',
          maxWidth: '100%',
        }}
      >
        {team?.name}
      </div>
    </div>
  );
}

// Fila de la preview B: escudo + nombre debajo, VS entre los logos
// (subido 6.5cqw para quedar a la altura de los escudos, no de los
// nombres) y escudo + nombre debajo.
export function SportsTeamsRow({
  home,
  away,
  crestSize = '45cqw',
  nameSize = '5.5cqw',
  vsSize = '10.5cqw',
  vsShift = '-6.5cqw',
  teamGap = '3.4cqw',
  imgSizes,
  glow = true,
}) {
  // Nombre largo (Naranjeros de Hermosillo, Guaiqueríes de
  // Margarita): la letra baja un poco para que quepa en 2 líneas
  // bajo su escudo, como pidió Jonathan, sin partirse en 3.
  const longest = Math.max(home?.name?.length || 0, away?.name?.length || 0);
  const base = parseFloat(nameSize) || 5.5;
  const fitted = longest > 24 ? base * (4.6 / 5.5) : longest > 20 ? base * (5 / 5.5) : base;
  const fittedNameSize = `${Number(fitted.toFixed(2))}cqw`;
  return (
    <div
      data-sports-teams=""
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '2cqw',
        width: '100%',
        flexShrink: 0,
      }}
    >
      <TeamColumn team={home} side="home" crestSize={crestSize} nameSize={fittedNameSize} teamGap={teamGap} imgSizes={imgSizes} glow={glow} />
      <span
        data-sports-vs=""
        aria-hidden="true"
        style={{
          flex: '0 0 auto',
          alignSelf: 'center',
          transform: `translateY(${vsShift})`,
          fontSize: vsSize,
          fontWeight: 900,
          fontStyle: 'italic',
          lineHeight: 1,
          color: '#f59e0b',
          textShadow: '0 1.4cqw 3cqw rgba(0,0,0,.55)',
        }}
      >
        VS
      </span>
      <TeamColumn team={away} side="away" crestSize={crestSize} nameSize={fittedNameSize} teamGap={teamGap} imgSizes={imgSizes} glow={glow} />
    </div>
  );
}

// Píldora de liga más chica (3.2cqw, tracking .14em; 14 dic
// 2026, Jonathan: más chica en todas las superficies), siempre en
// una línea: nowrap + letra que se achica si la liga es larga para
// el ancho permitido de cada superficie.
export function SportsLeaguePill({ children, fontSize = '3.2cqw', padding = '1.3cqw 4.2cqw', maxWidth = '92%' }) {
  const fitted = fitSportsLeaguePillFontSize(children, fontSize, padding, maxWidth);
  return (
    <span
      data-sports-league-pill=""
      style={{
        background: '#f59e0b',
        color: '#171106',
        borderRadius: 999,
        padding,
        fontSize: `${fitted}cqw`,
        fontWeight: 900,
        letterSpacing: '0.14em',
        textTransform: 'uppercase',
        lineHeight: 1.15,
        whiteSpace: 'nowrap',
        maxWidth,
        boxSizing: 'border-box',
        flexShrink: 0,
      }}
    >
      {children}
    </span>
  );
}

// Patrón A · Rayos desde el centro, sutiles (Jonathan, 13 dic
// 2026): sunburst muy tenue detrás del VS, apenas perceptible
// (blanco al 4,5% con desvanecido radial), sobre los colores de
// cada equipo, sin tocar la
// legibilidad. centerY apunta al centro de los escudos/VS de cada
// superficie.
export function SportsSunburst({ centerY = '42%' }) {
  const mask = `radial-gradient(circle at 50% ${centerY}, black 0%, transparent 68%)`;
  return (
    <div
      aria-hidden="true"
      data-sports-sunburst=""
      style={{
        position: 'absolute',
        inset: 0,
        background: `repeating-conic-gradient(from -90deg at 50% ${centerY}, rgba(255,255,255,.045) 0deg 6deg, transparent 6deg 12deg)`,
        WebkitMaskImage: mask,
        maskImage: mask,
        pointerEvents: 'none',
      }}
    />
  );
}

// Memoizado (14 dic 2026): con el póster cacheado por título en
// lib/sportsEvent.js, un re-render del listado ya no repinta los
// pósters que no cambiaron.
const SportsEventPoster = memo(function SportsEventPoster({ poster, variant = 'card', style }) {
  if (!poster) return null;
  const single = poster.kind === 'single-logo' ? poster.single : null;
  const homeColor = single?.color || poster.home?.color || '#123a6d';
  const awayColor = single ? '#1c1c22' : poster.away?.color || '#7a1020';
  const detail = variant === 'detail';
  // En el hueco de foto de compartir (Historia/Póster libre) y en la
  // ficha genérica el alto es menor que en tarjeta/carrusel: el
  // escudo se achica un poco, pero el nombre y el VS quedan con las
  // letras de la preview B para que todo se vea coherente.
  const share = variant === 'share';
  // Mini póster del calendario en el perfil del equipo: sin píldora
  // de fecha encima, el bloque sube (padding chico como en share).
  const mini = variant === 'mini';
  const crestSize = share ? '32cqw' : detail ? '28cqw' : '36cqw';
  const vsSize = share ? '9cqw' : detail ? '8.5cqw' : '10.5cqw';
  const vsShift = share ? '-5cqw' : detail ? '-4.5cqw' : '-6.5cqw';
  return (
    <div
      data-sports-poster=""
      data-sports-layout="preview-b"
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
      {/* Solo los rayos sutiles (opción A): las franjas diagonales
          se quitaron el 13 dic 2026 (Jonathan: el fondo tenía 2
          patrones). */}
      <SportsSunburst centerY={share ? '44%' : detail ? '46%' : '54%'} />
      <div
        style={{
          position: 'relative',
          height: '100%',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          // En tarjeta/carrusel el padding de arriba deja libre la
          // fila de píldora de fecha + corazón que va sobre la foto;
          // en ficha, los botones flotantes de las esquinas.
          padding: share || mini ? '6cqw 4.5cqw' : detail ? '12cqw 4.5cqw 5cqw' : '22cqw 4.5cqw 7cqw',
          textAlign: 'center',
        }}
      >
        {/* Píldora de liga arriba, en una línea; en ficha angosta
            (64%) para no meterse debajo de atrás/corazón/compartir. */}
        {poster.league || poster.generic ? (
          <SportsLeaguePill maxWidth={detail ? '64%' : '92%'}>
            {poster.league || 'Deportes'}
          </SportsLeaguePill>
        ) : null}
        {/* Bloque de equipos centrado verticalmente en el espacio
            que queda bajo la píldora (Jonathan, 13 dic: «la
            posición de los logos quede centrada entre la píldora y
            la fecha»; aquí no hay fecha en el póster, así que entre
            la píldora y el borde inferior, con respiro simétrico). */}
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
            padding: '2cqw 0',
            boxSizing: 'border-box',
          }}
        >
          {single ? (
            // Un solo logo (Fórmula 1, 13 dic 2026): logo oficial
            // grande centrado y nombre del GP debajo, con los rayos
            // sutiles detrás. Sin VS ni segundo equipo.
            <div
              data-sports-single-logo=""
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '5cqw',
                width: '100%',
              }}
            >
              <img
                src={getThumbUrl(single.crestUrl, 400, 400, 'contain')}
                srcSet={getThumbSrcSet(single.crestUrl, [200, 400], 400, 'contain')}
                sizes="(max-width: 640px) 60vw, 320px"
                crossOrigin={photoCrossOrigin(single.crestUrl)}
                alt=""
                loading="lazy"
                decoding="async"
                style={{
                  width: '72cqw',
                  maxWidth: '100%',
                  height: 'auto',
                  objectFit: 'contain',
                  display: 'block',
                  filter: 'drop-shadow(0 2.4cqw 3.4cqw rgba(0,0,0,.55))',
                }}
              />
              <div
                style={{
                  fontSize: '6.5cqw',
                  fontWeight: 800,
                  lineHeight: 1.14,
                  textTransform: 'uppercase',
                  textWrap: 'balance',
                  overflowWrap: 'anywhere',
                  textShadow: '0 2px 14px rgba(0,0,0,.6)',
                }}
              >
                {poster.title}
              </div>
            </div>
          ) : poster.generic ? (
            <div
              style={{
                fontSize: '6.5cqw',
                fontWeight: 800,
                lineHeight: 1.14,
                textTransform: 'uppercase',
                overflowWrap: 'anywhere',
              }}
            >
              {poster.title}
            </div>
          ) : (
            <SportsTeamsRow
              home={poster.home}
              away={poster.away}
              glow={detail || share}
              crestSize={crestSize}
              vsSize={vsSize}
              vsShift={vsShift}
              imgSizes={
                share
                  ? '140px'
                  : detail
                    ? '(max-width: 640px) 30vw, 140px'
                    : '(max-width: 640px) 18vw, 110px'
              }
            />
          )}
        </div>
      </div>
    </div>
  );
});

export default SportsEventPoster;
