// Artículos guardados en Mis Favoritos (E-B, auditoría de secciones,
// 1 dic 2026): el corazón guardaba el id en localStorage pero Mis
// Favoritos no tenía sección de artículos — los guardados no tenían
// destino. Presentacional: no lee stores ni contexto. Los artículos
// llegan ya resueltos (de la ciudad activa o traídos por id, como los
// lugares y los eventos). Al tocar uno se abre el artículo; el corazón
// lo quita de guardados.
import Icon from '../ui/Icon.jsx';
import { FONT_BIZ } from '../../lib/constants.js';
import { getThumbUrl } from '../../lib/utils.js';
import { localizedTitle } from '../../lib/i18nContent.js';
import { useTouchTapList } from '../../lib/touchTap.js';

export default function ArticulosGuardados({ T, t, lang, articles, onOpen, onToggleSave }) {
  // Toque en la lista (27 nov 2026, cacería nº 1): la tarjeta solo
  // tenía `onClick`; el corazón es botón anidado y no debe abrir el
  // artículo al tocarlo (`ignoreNestedControls`).
  const tapFor = useTouchTapList();
  if (!articles || articles.length === 0) return null;
  return (
    <div style={{ marginBottom: 24 }}>
      <h3 style={{ fontSize: 18, fontWeight: 800, color: T.text, margin: '0 0 12px' }}>
        {t('fav_articulos', 'Artículos guardados')}
      </h3>
      <div style={{ display: 'grid', gap: 12 }}>
        {articles.map((exp) => {
          const photo = Array.isArray(exp.gallery) ? exp.gallery[0] : null;
          const type = exp.activity_type || exp.theme || '';
          return (
            <div
              key={exp.id}
              className="press"
              {...tapFor(exp.id, () => onOpen(exp), { ignoreNestedControls: true })}
              style={{ display: 'flex', gap: 12, alignItems: 'center', background: T.white, border: `1px solid ${T.border}`, borderRadius: 16, padding: 12, cursor: 'pointer', boxShadow: T.shadow }}
            >
              <div style={{ width: 72, height: 72, borderRadius: 12, background: T.bg, flexShrink: 0, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {photo ? (
                  <img src={getThumbUrl(photo, 200, 200)} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                ) : (
                  <Icon name="image" size={24} color={T.sub} />
                )}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: FONT_BIZ, fontWeight: 800, fontSize: 15, color: T.text, lineHeight: 1.25, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {localizedTitle(exp, lang)}
                </div>
                {type && (
                  <div style={{ fontSize: 12, color: T.sub, marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{type}</div>
                )}
              </div>
              <button
                type="button"
                aria-label={`Quitar de guardados: ${localizedTitle(exp, lang)}`}
                onClick={(e) => { e.stopPropagation(); onToggleSave(exp); }}
                style={{ flexShrink: 0, width: 44, height: 44, borderRadius: '50%', background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <Icon name="heart" size={22} color={T.red} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
