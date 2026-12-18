import { getThumbUrl, getThumbSrcSet, SRCSET_CARD, photoCrossOrigin } from '../../lib/utils.js';
import { useTranslation } from '../../hooks/useTranslation.js';

export default function GalleryLayout({ photos, T, setShowGallery, bizName }) {
  const { t } = useTranslation();
  // Elementos de galería: fotos y, si el negocio de pago tiene reel
  // guardado, el video de Instagram como primera celda con play
  // (buildGalleryItems). El video puede no traer miniatura: su celda
  // sale con fondo y play, y el iframe carga solo en el visor.
  const items = (photos || []).map((photo, index) => ({
    photo, index, url: typeof photo === 'string' ? photo : photo?.url,
    isVideo: photo?.type === 'instagram',
  })).filter(item => item.url || item.isVideo);
  if (!items.length) return null;
  const hasMore = items.length > 4;

  return (
    <section aria-label={t('detalle_galeria_de', 'Galería de fotos de {lugar}').replace('{lugar}', bizName || t('detalle_este_lugar', 'este lugar'))} style={{ padding: '20px 20px 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: T.text, letterSpacing: '-0.5px' }}>{t('detalle_galeria_fotos', 'Galería de fotos')}</h2>
        <button
          type="button"
          aria-label={t('detalle_ver_todas_fotos', 'Ver todas las fotos ({n})').replace('{n}', items.length)}
          onClick={() => setShowGallery(items[0].index)}
          style={{ border: 0, background: 'transparent', padding: '8px 0 8px 12px', color: T.sub || T.text, fontFamily: 'inherit', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer' }}
        >
          {t('detalle_ver_todas', 'Ver todas')} <span aria-hidden="true">›</span>
        </button>
      </div>
      <style>{`
        .business-photo-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        .business-photo-grid.single-photo { grid-template-columns: 1fr; }
        /* Con 3 fotos la tercera quedaba sola a la izquierda y el hueco
           de la derecha rompía la simetría (Donatella, 16 dic 2026):
           se hace horizontal a todo el ancho, con la misma altura que
           las dos cuadradas de arriba (ancho doble, aspect 2/1). */
        .business-photo-button.wide-photo { grid-column: 1 / -1; aspect-ratio: 2 / 1; }
        .business-photo-button {
          display: block; position: relative; width: 100%; padding: 0; margin: 0;
          border: 0; border-radius: 14px; overflow: hidden; cursor: pointer;
          background: transparent; aspect-ratio: 1 / 1;
        }
        .business-photo-button:focus-visible { outline: 3px solid #18181B; outline-offset: 3px; }
        .business-photo-button img { display: block; width: 100%; height: 100%; object-fit: cover; }
        .business-photo-play {
          position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
          background: rgba(0,0,0,0.25); color: #fff;
        }
        .business-photo-play svg { filter: drop-shadow(0 2px 8px rgba(0,0,0,0.6)); }
        .business-photo-more {
          position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
          background: rgba(0,0,0,0.55); color: #fff; font-weight: 800; font-size: 16px;
        }
      `}</style>
      <div className={`business-photo-grid${items.length === 1 ? ' single-photo' : ''}`}>
        {items.slice(0, 4).map(({ photo, index, url, isVideo }, position) => {
          const isMoreCell = hasMore && position === 3;
          // La parrilla pedía una sola miniatura de 400 px y en un teléfono
          // 3x se estiraba ~3x (se veía suave antes de abrirla, nítida al
          // abrir el visor, que ya carga a 1200 px). Con srcset el navegador
          // elige 800w en retina para las baldosas de 2 columnas y hasta
          // 1200w para la foto única y la horizontal de 3, a ancho completo; el src queda en 400
          // para que un teléfono 1x no descargue de más.
          const isSingle = items.length === 1;
          const isWide = items.length === 3 && position === 2;
          return (
            <button
              key={`${url}-${index}`}
              type="button"
              className={`business-photo-button${isWide ? ' wide-photo' : ''}`}
              aria-label={isMoreCell
                ? t('detalle_mas_fotos', '+{n} fotos más').replace('{n}', items.length - 4)
                : isVideo
                  ? t('detalle_abrir_video_instagram', 'Ver video de Instagram de {lugar}').replace('{lugar}', bizName || t('detalle_este_lugar', 'este lugar'))
                  : t('detalle_abrir_foto', 'Abrir foto {n} de {lugar}').replace('{n}', index + 1).replace('{lugar}', bizName || t('detalle_la_galeria', 'la galería'))}
              onClick={() => setShowGallery(isMoreCell ? items[0].index : index)}
              style={isVideo && !url ? { background: '#18181B' } : undefined}
            >
              {url && <img
                src={getThumbUrl(url, isSingle || isWide ? 800 : 400)}
                crossOrigin={photoCrossOrigin(url)}
                srcSet={getThumbSrcSet(url, isSingle || isWide ? [400, 800, 1200] : SRCSET_CARD)}
                sizes={isSingle || isWide ? '(max-width: 600px) 100vw, 800px' : '(max-width: 600px) 50vw, 400px'}
                alt={(typeof photo === 'object' && (photo.alt || photo.label)) || t('detalle_foto_numero', 'Foto {n} de {lugar}').replace('{n}', index + 1).replace('{lugar}', bizName || t('detalle_este_lugar', 'este lugar'))}
                width={photo?.width || undefined}
                height={photo?.height || undefined}
                loading={index < 2 ? 'eager' : 'lazy'}
                decoding="async"
              />}
              {isVideo && !isMoreCell && (
                <span className="business-photo-play" aria-hidden="true">
                  <svg width="52" height="52" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z" /></svg>
                </span>
              )}
              {isMoreCell && (
                <span className="business-photo-more">
                  {t('detalle_mas_fotos', '+{n} fotos más').replace('{n}', items.length - 4)}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
