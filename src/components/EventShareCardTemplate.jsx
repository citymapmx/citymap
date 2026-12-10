// Plantilla de la tarjeta para compartir el evento (PR #152): 8
// estilos a elegir en la hoja (10 dic 2026, Jonathan) — festival
// (título enorme en mayúsculas), editorial (chip, título, subtítulo,
// precio), boleto (título, rango de fechas, lugar y código de barras
// decorativo), experiencias (chip, título, subtítulo, «Cupo limitado»),
// agenda (información clara y directa, sin píldora), Completa (el
// póster completo sin recorte con fondo difuminado, solo logo y pie),
// Póster + datos (foto en cover arriba, solo título y píldora con
// fecha + precio) y A sangre (el póster completo a todo lo ancho, con
// el área adaptada a su proporción y logo + pie en blanco sobre él,
// con ligeros degradados arriba y abajo). En los 5 viejos y en Póster
// + datos la foto es el póster del evento y crece (flex: 1, con altura
// mínima) para comerse el espacio libre: nunca queda franja vacía
// entre la información y el pie. El logotipo es /logo-brand.png: en
// blanco en Oscura y en negro (brightness(0)) en Clara, salvo en
// A sangre, que va siempre en blanco sobre el póster. Sin foto no hay
// imagen rota: sale un bloque con la inicial del título. Dos formatos:
// Historia 1080×1920 y Post VERTICAL 1080×1350 (25 nov 2026, Jonathan:
// sustituye al cuadrado 1080×1080; SIN descripción para ahorrar
// espacio: en Post el subtítulo no se produce; y desde el 11 nov 2026
// TAMPOCO lleva la categoría: en Post no se produce el chip). El
// título va DEBAJO de la foto, como siempre (decisión de Jonathan
// 25 nov 2026).
// La foto se puede reposicionar en los estilos con cover: el usuario
// la arrastra en la hoja y la plantilla aplica el desplazamiento con
// object-position (layout.photoOffset), la misma matemática que el
// canvas, así lo que se ve es lo que se descarga.
// La vista previa (EventShareCardTemplate.jsx) y el PNG exportado
// comparten la misma geometría: EVENT_SHARE_CARD_LAYOUT +
// computeEventShareCardLayout en lib/eventShareCard.js, así que lo que
// se ve es lo que se descarga. Los colores vienen de layout.palette
// (el tema Oscura/Clara de data.theme), igual que el canvas.
import React, { useState } from 'react';
import { getThumbUrl } from '../lib/utils.js';
import { coverObjectPosition } from '../lib/shareCard.js';
import ShareCardFooterRow from './ShareCardFooterRow.jsx';
import {
  SHARE_CARD_FORMATS,
  EVENT_SHARE_CARD_LAYOUT,
  computeEventShareCardLayout,
} from '../lib/eventShareCard.js';

// A sangre (10 dic 2026, Jonathan): ligeros degradados oscuros sobre
// el póster para que el logo (arriba) y el pie (abajo) se lean en
// blanco sobre cualquier póster, en los dos temas.
const BLEED_SCRIM_TOP =
  'linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 100%)';
const BLEED_SCRIM_BOTTOM =
  'linear-gradient(0deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 100%)';

export default function EventShareCardTemplate({ data, format, onPhotoError }) {
  const f = format || SHARE_CARD_FORMATS.story;
  const L = EVENT_SHARE_CARD_LAYOUT[f.id] || EVENT_SHARE_CARD_LAYOUT.story;
  const width = f.width;
  const photoW = width - L.pad * 2;
  // A sangre mide la proporción real del póster al cargar la foto: el
  // área de la foto se adapta a ella (por defecto 4:5 hasta que carga;
  // en el render estático de las pruebas nunca carga y queda en 4:5).
  const [photoAspect, setPhotoAspect] = useState(null);
  const layoutData =
    data?.style === 'a-sangre' && photoAspect ? { ...data, photoAspect } : data;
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

  // A sangre: el póster completo a todo lo ancho, con el área adaptada
  // a su proporción; logo y pie van SOBRE el póster, en blanco, con
  // ligeros degradados arriba y abajo. Sin título, fecha, recinto,
  // precio, píldora, chip ni código de barras.
  if (layout.style === 'a-sangre') {
    const p = layout.photo;
    return (
      <div
        style={{
          width,
          height: f.height,
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: `linear-gradient(180deg, ${palette.bg[0]} 0%, ${palette.bg[1]} 100%)`,
          overflow: 'hidden',
          position: 'relative',
          fontFamily,
        }}
      >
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
          }}
        >
          {photoSrc ? (
            <img
              src={photoSrc}
              crossOrigin="anonymous"
              onError={onPhotoError}
              onLoad={(e) => {
                const iw = e.currentTarget.naturalWidth;
                const ih = e.currentTarget.naturalHeight;
                if (iw && ih) setPhotoAspect(iw / ih);
              }}
              alt=""
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                display: 'block',
              }}
            />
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
          {/* Degradado superior para que el logo se lea en blanco. */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: layout.topScrim.h,
              background: BLEED_SCRIM_TOP,
            }}
          />
          {/* Degradado inferior para que el pie se lea en blanco. */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              height: layout.bottomScrim.h,
              background: BLEED_SCRIM_BOTTOM,
            }}
          />
          {/* Logotipo en blanco sobre el póster, en los dos temas. */}
          <img
            src="/logo-brand.png"
            alt="CityMap"
            style={{
              position: 'absolute',
              top: layout.logo.y - p.y,
              left: '50%',
              transform: 'translateX(-50%)',
              height: L.logoH,
              width: 'auto',
              display: 'block',
              filter: 'brightness(0) invert(1)',
            }}
          />
          {/* Pie en blanco sobre el póster, en los dos temas. */}
          <div
            style={{
              position: 'absolute',
              top: layout.footerRow.y - p.y,
              left: 0,
              right: 0,
              display: 'flex',
              justifyContent: 'center',
            }}
          >
            <ShareCardFooterRow row={layout.footerRow} />
          </div>
        </div>
      </div>
    );
  }

  // Completa: dos capas dentro del mismo marco redondeado — abajo el
  // mismo póster en cover, ampliado y difuminado para rellenar el
  // hueco que deja el póster completo, y encima el póster nítido
  // contenido (contain), centrado, sin recorte. Mismos valores que el
  // ejemplo aprobado: blur 26 px, saturate 1.3 y brightness .62 en
  // Oscura; saturate 1.15 y brightness 1.55 en Clara; velo
  // rgba(8,8,10,.18) / rgba(255,255,255,.22).
  if (layout.style === 'completa') {
    const blurFilter = palette.logoWhite
      ? 'blur(26px) saturate(1.3) brightness(0.62)'
      : 'blur(26px) saturate(1.15) brightness(1.55)';
    const veil = palette.logoWhite ? 'rgba(8,8,10,0.18)' : 'rgba(255,255,255,0.22)';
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
            position: 'relative',
          }}
        >
          {photoSrc ? (
            <>
              {/* Capa difuminada: el mismo póster en cover, ampliado
                  1.25×, rellena el hueco que deja el póster completo. */}
              <img
                src={photoSrc}
                crossOrigin="anonymous"
                onError={onPhotoError}
                alt=""
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  transform: 'scale(1.25)',
                  filter: blurFilter,
                  display: 'block',
                }}
              />
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: veil,
                }}
              />
              {/* Capa nítida: el póster COMPLETO (contain), centrado,
                  sin recorte. */}
              <img
                src={photoSrc}
                crossOrigin="anonymous"
                onError={onPhotoError}
                alt=""
                style={{
                  position: 'relative',
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  display: 'block',
                }}
              />
            </>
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

        {/* Pie con las 3 opciones en una fila (22 nov 2026) */}
        <div
          style={{
            marginTop: layout.firstGap,
            flexShrink: 0,
          }}
        >
          <ShareCardFooterRow row={layout.footerRow} />
        </div>
      </div>
    );
  }

  const firstBlock = layout.chip
    ? 'chip'
    : layout.title && layout.title.lines.length
      ? 'title'
      : layout.subtitle && layout.subtitle.lines.length
        ? 'subtitle'
        : layout.info.length
          ? 'info'
          : layout.pill
            ? 'pill'
            : layout.barcode
              ? 'barcode'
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

      {layout.subtitle && layout.subtitle.lines.length ? (
        <div
          style={{
            marginTop: firstBlock === 'subtitle' ? layout.firstGap : L.subGap,
            width: photoW,
            flexShrink: 0,
          }}
        >
          {layout.subtitle.lines.map((line, i) => (
            <div
              key={i}
              style={{
                fontSize: layout.subtitle.size,
                fontWeight: 600,
                lineHeight: L.subLineH,
                color: palette.sub,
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

      {/* Código de barras decorativo (estilo boleto): tira con las
          barras en las posiciones del layout, igual que el canvas. En
          Oscura es tira blanca con barras negras; en Clara, tira negra
          con barras blancas. No es un código real, no se escanea. */}
      {layout.barcode ? (
        <div
          style={{
            marginTop: firstBlock === 'barcode' ? layout.firstGap : L.barcodeGap,
            width: photoW,
            height: L.barcodeH,
            background: palette.barcodeBg,
            borderRadius: 20,
            position: 'relative',
            overflow: 'hidden',
            flexShrink: 0,
          }}
        >
          {layout.barcode.bars.map((bar, i) => (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: L.barcodePadX + bar.x,
                top: L.barcodePadY,
                width: bar.w,
                height: L.barcodeH - L.barcodePadY * 2,
                background: palette.barcodeBar,
              }}
            />
          ))}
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
