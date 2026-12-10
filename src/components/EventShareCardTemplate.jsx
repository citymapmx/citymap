// Plantilla de la tarjeta para compartir el evento (PR #152).
// Versión imagen completa (10 dic 2026, Jonathan): solo el logotipo
// arriba, el póster COMPLETO sin recorte y el pie con la web + los
// botones de apps. Sin título, fecha, recinto, precio, píldora ni
// código de barras: el póster ya trae esa información. El hueco que
// deja el póster completo se rellena con el mismo póster difuminado
// (cover + blur, ampliado 1.25×), con los valores del ejemplo aprobado
// (blur 26 px, saturate 1.3, brightness .62 en Oscura; 1.15 y 1.55 en
// Clara; velo rgba(8,8,10,.18) / rgba(255,255,255,.22)). Sin foto no
// hay imagen rota: sale un bloque con la inicial del título. Dos
// formatos: Historia 1080×1920 y Post VERTICAL 1080×1350.
// La vista previa y el PNG exportado comparten la misma geometría:
// EVENT_SHARE_CARD_LAYOUT + computeEventShareCardLayout en
// lib/eventShareCard.js, así que lo que se ve es lo que se descarga.
// Los colores vienen de layout.palette (el tema Oscura/Clara de
// data.theme), igual que el canvas.
import { getThumbUrl } from '../lib/utils.js';
import ShareCardFooterRow from './ShareCardFooterRow.jsx';
import {
  SHARE_CARD_FORMATS,
  EVENT_SHARE_CARD_LAYOUT,
  computeEventShareCardLayout,
} from '../lib/eventShareCard.js';

export default function EventShareCardTemplate({ data, format, onPhotoError }) {
  const f = format || SHARE_CARD_FORMATS.story;
  const L = EVENT_SHARE_CARD_LAYOUT[f.id] || EVENT_SHARE_CARD_LAYOUT.story;
  const width = f.width;
  const photoW = width - L.pad * 2;
  // La geometría (foto del logo al pie, sin bloques de texto) se
  // calcula con la misma función que usa el exportador de canvas.
  const layout = computeEventShareCardLayout(data, format);
  const palette = layout.palette;
  // La foto se pide ancha (1200w por el bucket de getThumbUrl) para que
  // salga nítida en la exportación a 1080 px.
  const photoSrc = data?.photoUrl ? getThumbUrl(data.photoUrl, 1080) : null;
  const initial = (data?.title || 'C').trim().charAt(0).toUpperCase() || 'C';
  // Capa difuminada: el mismo póster en cover, ampliado y con blur,
  // con los valores del ejemplo aprobado (10 dic 2026).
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
        fontFamily: "var(--heading), system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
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
