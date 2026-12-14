// Plantilla de la tarjeta para compartir el evento (PR #152): 2
// estilos a elegir en la hoja (10 dic 2026, Jonathan) — Festival
// («Historia Instagram»: título enorme en mayúsculas) y Póster libre
// (el póster completo, sin nada encima, con 2 barras negras delgadas
// fuera de la imagen: arriba el logotipo, abajo la web + badges).
// En Festival la foto es el póster del evento y crece (flex: 1, con
// altura mínima) para comerse el espacio libre: nunca queda franja
// vacía entre la información y el pie. El logotipo es /logo-brand.png:
// en blanco en Oscura y en negro (brightness(0)) en Clara, salvo en
// Póster libre, que va siempre en blanco sobre la barra negra. Sin
// foto no hay imagen rota: sale un bloque con la inicial del título.
// Dos formatos: Historia 1080×1920 y Post VERTICAL 1080×1350 (25 nov
// 2026, Jonathan: sustituye al cuadrado 1080×1080; SIN descripción
// para ahorrar espacio: en Post el subtítulo no se produce; y desde
// el 11 nov 2026 TAMPOCO lleva la categoría: en Post no se produce
// el chip). Póster libre no usa formato: su tamaño es el del póster
// más las 2 barras. El título va DEBAJO de la foto, como siempre
// (decisión de Jonathan 25 nov 2026).
// La foto se puede reposicionar en Festival: el usuario la arrastra
// en la hoja y la plantilla aplica el desplazamiento con object-position
// (layout.photoOffset), la misma matemática que el canvas, así lo que
// se ve es lo que se descarga.
// La vista previa (EventShareCardTemplate.jsx) y el PNG exportado
// comparten la misma geometría: EVENT_SHARE_CARD_LAYOUT +
// computeEventShareCardLayout en lib/eventShareCard.js, así que lo que
// se ve es lo que se descarga. Los colores vienen de layout.palette
// (el tema Oscura/Clara de data.theme), igual que el canvas.
import React, { useCallback, useState } from 'react';
import { getThumbUrl } from '../lib/utils.js';
import { coverObjectPosition } from '../lib/shareCard.js';
import ShareCardFooterRow from './ShareCardFooterRow.jsx';
import SportsEventPoster from './events/SportsEventPoster.jsx';
import SportsSharePoster from './events/SportsSharePoster.jsx';
import {
  SHARE_CARD_FORMATS,
  EVENT_SHARE_CARD_LAYOUT,
  computeEventShareCardLayout,
} from '../lib/eventShareCard.js';

export default function EventShareCardTemplate({ data, format, onPhotoError, onPhotoAspect }) {
  const f = format || SHARE_CARD_FORMATS.story;
  const L = EVENT_SHARE_CARD_LAYOUT[f.id] || EVENT_SHARE_CARD_LAYOUT.story;
  const width = f.width;
  const photoW = width - L.pad * 2;
  // Póster libre mide la proporción real del póster al cargar la foto: el
  // tamaño de la tarjeta se adapta a ella (por defecto 4:5 hasta que se
  // mide; en el render estático de las pruebas nunca se mide y queda en
  // 4:5). La proporción medida se sube a la hoja (onPhotoAspect) para que el
  // hueco de la vista previa crezca con la tarjeta real: sin esto, la
  // hoja calculaba el alto con el 4:5 por defecto y el póster más alto
  // (p. ej. el Croquetón 3:4) se recortaba por abajo con el pie a medias
  // (captura de Jonathan, 10 dic 2026). El onLoad no basta: si la imagen
  // ya está en caché, el <img> monta completo sin disparar load y la
  // proporción se quedaba en el 4:5 para siempre — con un póster
  // horizontal (el Cascanueces 900×600) la imagen quedaba en una banda
  // angosta con franjas vacías arriba y abajo (captura de Jonathan, 10
  // dic 2026). Por eso también se mide con el ref al montar si ya está
  // completa; la hoja además precarga la foto y mide por su cuenta.
  const [photoAspect, setPhotoAspect] = useState(null);
  const measurePhoto = useCallback(
    (el) => {
      if (!el) return;
      if (el.complete && el.naturalWidth && el.naturalHeight) {
        const a = el.naturalWidth / el.naturalHeight;
        setPhotoAspect(a);
        onPhotoAspect?.(a);
      }
    },
    [onPhotoAspect],
  );
  const layoutData =
    data?.style === 'libre' && photoAspect ? { ...data, photoAspect } : data;
  // Las líneas (título, subtítulo, información, píldora, barras) se
  // calculan con la misma función que usa el exportador de canvas:
  // el corte y los anchos son idénticos en ambos.
  const layout = computeEventShareCardLayout(layoutData, format);
  const palette = layout.palette;
  // La foto se pide ancha (1200w por el bucket de getThumbUrl) para que
  // salga nítida en la exportación a 1080 px.
  const photoSrc = data?.photoUrl ? getThumbUrl(data.photoUrl, 1080) : null;
  const initial = (data?.title || 'C').trim().charAt(0).toUpperCase() || 'C';
  const fontFamily =
    "var(--heading), system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

  // Póster libre: el póster COMPLETO entre 2 barras negras delgadas
  // — arriba el logotipo, abajo la web + badges — sin nada encima de
  // la imagen (sin logo, sin pie, sin degradados). La tarjeta total
  // es barra superior + póster + barra inferior (layout.width ×
  // layout.height). Sin título, fecha, recinto, precio, píldora, chip
  // ni código de barras.
  if (layout.style === 'libre') {
    const p = layout.photo;
    return (
      <div
        style={{
          width: layout.width,
          height: layout.height,
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          position: 'relative',
          background: '#000000',
          fontFamily,
        }}
      >
        {/* Barra superior negra con el logotipo centrado. */}
        <div
          style={{
            width: layout.topBar.w,
            height: layout.topBar.h,
            background: '#000000',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <img
            src="/logo-brand.png"
            alt="CityMap"
            style={{
              height: layout.L.logoH,
              width: 'auto',
              display: 'block',
              filter: 'brightness(0) invert(1)',
            }}
          />
        </div>
        {/* El póster, completo y sin nada encima. */}
        <div
          style={{
            width: p.w,
            height: p.h,
            position: 'relative',
            overflow: 'hidden',
            background: palette.photoBg,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          {photoSrc ? (
            <img
              src={photoSrc}
              crossOrigin="anonymous"
              ref={measurePhoto}
              onError={onPhotoError}
              onLoad={(e) => measurePhoto(e.currentTarget)}
              alt=""
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                display: 'block',
              }}
            />
          ) : layout.sportsShare ? (
            // Deportivo sin foto (13 dic 2026, Jonathan): el Póster
            // libre lleva la información completa como la ficha
            // (fecha, hora, lugar y precio si hay; sin hora/precio
            // no se pone nada), no solo los escudos.
            <SportsSharePoster share={layout.sportsShare} />
          ) : data?.sports ? (
            <SportsEventPoster poster={data.sports} variant="share" />
          ) : (
            <span
              style={{
                color: palette.initial,
                fontSize: Math.min(p.w, p.h) * 0.45,
                fontWeight: 800,
                lineHeight: 1,
              }}
            >
              {initial}
            </span>
          )}
        </div>
        {/* Barra inferior negra con la web + badges. */}
        <div
          style={{
            width: layout.bottomBar.w,
            height: layout.bottomBar.h,
            background: '#000000',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <ShareCardFooterRow row={layout.footerRow} />
        </div>
      </div>
    );
  }

  // Póster deportivo 1080×1350 (13 dic 2026): en Post sin foto la
  // tarjeta completa es el póster de la preview B (partido único:
  // nombre bajo cada escudo, VS entre los logos) o D (serie),
  // misma organización que el canvas. Con
  // foto elegida no entra: manda la foto.
  if (layout.sportsShare) {
    return (
      <div style={{ width: layout.width, height: layout.height, overflow: 'hidden', fontFamily }}>
        <SportsSharePoster share={layout.sportsShare} />
      </div>
    );
  }

  const firstBlock = layout.chip
    ? 'chip'
    : layout.title && layout.title.lines.length
      ? 'title'
      : layout.info.length
        ? 'info'
        : layout.pill
          ? 'pill'
          : 'foot';

  return (
    <div
      style={{
        width,
        height: f.height,
        boxSizing: 'border-box',
        padding: L.pad,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        background: `linear-gradient(180deg, ${palette.bg[0]} 0%, ${palette.bg[1]} 100%)`,
        color: palette.text,
        fontFamily,
        textAlign: 'center',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      <img
        src="/logo-brand.png"
        alt="CityMap"
        style={{
          height: L.logoH,
          width: 'auto',
          display: 'block',
          filter: palette.logoWhite ? 'brightness(0) invert(1)' : 'brightness(0)',
          marginBottom: L.logoGap,
          flexShrink: 0,
        }}
      />

      <div
        style={{
          width: photoW,
          flex: 1,
          minHeight: L.photoMinH,
          borderRadius: L.photoRadius,
          overflow: 'hidden',
          background: palette.photoBg,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {photoSrc ? (
          <img
            src={photoSrc}
            crossOrigin="anonymous"
            onError={onPhotoError}
            alt=""
            style={{
              width: '100%',
              height: '100%',
              // cover + posición del desplazamiento que el usuario
              // ajustó arrastrando en la hoja (layout.photoOffset):
              // la misma matemática que el canvas (drawCoverImage),
              // así la vista previa y el PNG muestran lo mismo.
              objectFit: 'cover',
              objectPosition: coverObjectPosition(layout.photoOffset),
              display: 'block',
            }}
          />
        ) : data?.sports ? (
          <SportsEventPoster poster={data.sports} variant="share" />
        ) : (
          <span
            style={{
              color: palette.initial,
              fontSize: L.photoMinH * 0.45,
              fontWeight: 800,
              lineHeight: 1,
            }}
          >
            {initial}
          </span>
        )}
      </div>

      {layout.chip ? (
        <div
          style={{
            marginTop: firstBlock === 'chip' ? layout.firstGap : L.catGap,
            fontSize: L.catSize,
            fontWeight: 700,
            lineHeight: 1,
            letterSpacing: 6,
            textTransform: 'uppercase',
            color: palette.muted,
            flexShrink: 0,
          }}
        >
          {layout.chip.text}
        </div>
      ) : null}

      {layout.title && layout.title.lines.length ? (
        <div
          style={{
            marginTop: firstBlock === 'title' ? layout.firstGap : L.titleGap,
            width: photoW,
            flexShrink: 0,
          }}
        >
          {layout.title.lines.map((line, i) => (
            <div
              key={i}
              style={{
                fontSize: layout.title.size,
                fontWeight: 800,
                lineHeight: L.titleLineH,
                letterSpacing: -1,
              }}
            >
              {line}
            </div>
          ))}
        </div>
      ) : null}

      {layout.info.length ? (
        <div
          style={{
            marginTop: firstBlock === 'info' ? layout.firstGap : L.infoGap,
            width: photoW,
            flexShrink: 0,
          }}
        >
          {layout.info.map((row, i) => (
            <div
              key={i}
              style={{
                fontSize: row.size,
                fontWeight: 600,
                lineHeight: L.infoLineH,
                color: palette.info,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {row.text}
            </div>
          ))}
        </div>
      ) : null}

      {layout.pill ? (
        <div
          style={{
            marginTop: firstBlock === 'pill' ? layout.firstGap : L.pillGap,
            flexShrink: 0,
          }}
        >
          <span
            style={{
              background: palette.pillBg,
              borderRadius: 999,
              padding: `${L.pillPadY}px ${L.pillPadX}px`,
              fontSize: L.pillSize,
              fontWeight: 700,
              lineHeight: 1,
              display: 'inline-block',
              color: palette.pillText,
            }}
          >
            {layout.pill.text}
          </span>
        </div>
      ) : null}

      {/* Pie con las 3 opciones en una fila (22 nov 2026) */}
      <div
        style={{
          marginTop: firstBlock === 'foot' ? layout.firstGap : L.footGap,
          flexShrink: 0,
        }}
      >
        <ShareCardFooterRow row={layout.footerRow} />
      </div>
    </div>
  );
}
