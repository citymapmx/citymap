// Preview del mapa en la ficha del negocio (29 nov 2026, Jonathan:
// «Imagen guardada con el emoji encima»).
//
// Pinta la imagen estática guardada en Storage
// (`media/cityguide/<slug>-map.webp`) con el pin del negocio encima —
// el MISMO pin que usa en el mapa (`GMap.jsx`, ver abajo). Al tocarla
// abre NUESTRO mapa centrado en el negocio con su pin abierto
// (`onOpenMap`, 2 dic 2026, Jonathan: el tap abre nuestro mapa, no
// Cómo llegar — «Cómo llegar» de abajo sigue abriendo Google Maps).
//
// El pin espeja el mapa (2 dic 2026, Jonathan, sobre la captura de
// Wendy's: el emoji sin círculo blanco, y con logo, la insignia del
// mapa):
// - Plan de pago + `logo_url` → insignia circular blanca con el logo
//   dentro (48 px, como el círculo anterior; fondo blanco, borde,
//   sombra; logo con `getThumbUrl(..., 100, 100)`, `objectFit: cover`,
//   circular). Si el logo falla, se cae al emoji SIN círculo, nunca a
//   un círculo vacío.
// - Sin logo → el emoji DIRECTO sobre el mapa, sin círculo ni fondo,
//   con la sombra del mapa (`textShadow`); si `bizEmoji` devuelve una
//   ruta `.svg`/`.png`, se pinta la imagen con `drop-shadow` como en
//   el mapa. Tamaño 28 px: el del pin seleccionado del mapa (la preview
//   abre el mapa con el pin seleccionado).
//
// Si el negocio aún no tiene imagen guardada, NO se muestra nada
// (`onError`, 404 de Storage → null): la ficha se ve como hoy, sin
// hueco roto ni placeholder. La imagen NUNCA se pide a Google
// desde el cliente: solo la guardada.
//
// OJO (2 dic 2026, bug de la #523): el botón NO puede empezar en
// `display: none` esperando a `onLoad` con la imagen en `loading="lazy"`:
// una imagen lazy dentro de un subárbol `display: none` nunca se
// descarga (no tiene caja, nunca intersecta el viewport), así que
// `onLoad` nunca se dispara y la preview queda invisible para siempre.
// Por eso el botón siempre se renderiza (reserva el espacio 16/9 para
// no mover el contenido) y solo `onError` esconde el bloque entero.
//
// El lazy ES seguro ahora (2 dic 2026, ficha lenta S1): el botón
// siempre se renderiza con su 16/9, nunca `display: none`, así que la
// imagen intersecta el viewport al hacer scroll y `onLoad` se dispara.
// No revertir a eager creyendo que revive la #523: el bug era
// display:none + lazy, no el lazy solo. Matiz: un negocio sin imagen
// guardada colapsa el bloque al acercarse al viewport en vez de al
// montar (aceptado: hay 806 previews guardadas).
import { useState } from 'react';
import { useTranslation } from '../../hooks/useTranslation.js';
import { SUPABASE_URL } from '../../lib/supabase.js';
import { bizEmoji, getThumbUrl } from '../../lib/utils.js';
import { mapPreviewUrl } from '../../lib/businessMapPreview.js';

// Misma regla que el pin del mapa (`GMap.jsx`): plan de pago + logo.
const PAID_PLANS_WITH_LOGO = ['premium', 'elite', 'fideliza', 'destacado', 'pro'];

export default function BusinessMapPreview({ business, cats, T, onOpenMap }) {
  const { t } = useTranslation();
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [logoLoaded, setLogoLoaded] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  const url = mapPreviewUrl(business, SUPABASE_URL);
  if (!business || !url || failed) return null;

  const emoji = bizEmoji(business, cats?.find((c) => c.id === business.category)?.icon);
  const border = T?.border || 'rgba(0,0,0,0.12)';

  // Insignia con logo solo como en el mapa: plan de pago + logo_url.
  const hasLogoBadge = PAID_PLANS_WITH_LOGO.includes(business.plan) && business.logo_url && !logoFailed;
  // ¿El «emoji» es en realidad una ruta de imagen de la categoría?
  // Igual que el mapa: `.svg`/`.png` se pinta como <img>, no como texto.
  const cleanEmoji = typeof emoji === 'string' ? emoji.trim() : emoji;
  const isEmojiImg = typeof cleanEmoji === 'string' && (cleanEmoji.toLowerCase().endsWith('.svg') || cleanEmoji.toLowerCase().endsWith('.png'));

  return (
    <button
      type="button"
      aria-label={t('detalle_ver_ubicacion_mapa', 'Ver ubicación en el mapa')}
      onClick={(e) => onOpenMap?.(e)}
      className="press"
      style={{
        // Siempre visible: reserva el espacio 16/9 para no mover el
        // contenido mientras carga. NUNCA `display: none` antes de
        // cargar (ver el OJO de arriba: la imagen lazy dentro de un
        // subárbol oculto no se descarga jamás).
        display: 'block',
        width: '100%',
        padding: 0,
        marginTop: 12,
        border: `1px solid ${border}`,
        borderRadius: 16,
        overflow: 'hidden',
        cursor: 'pointer',
        background: 'rgba(127, 127, 127, 0.12)',
        position: 'relative',
        aspectRatio: '16 / 9',
      }}
    >
      <img
        src={url}
        alt={t('detalle_mapa_de', 'Mapa de ${lugar}', { lugar: business.name || t('detalle_el_negocio', 'el negocio') })}
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: loaded ? 1 : 0, transition: 'opacity 300ms ease' }}
      />
      {/* Pin con el emoji del negocio, igual que en el mapa. */}
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
          opacity: loaded ? 1 : 0,
          transition: 'opacity 300ms ease',
        }}
      >
        {hasLogoBadge ? (
          // Insignia circular blanca con el logo, como el pin del mapa
          // (mismo fondo, borde y sombra). Solo se ve cuando el logo
          // ya cargó: nunca un círculo vacío.
          <span
            style={{
              width: 48,
              height: 48,
              borderRadius: '50%',
              background: '#FFFFFF',
              border: '1px solid #e5e7eb',
              boxShadow: '0 3px 6px rgba(0,0,0,0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: logoLoaded ? 1 : 0,
              transition: 'opacity 200ms',
            }}
          >
            <img
              src={getThumbUrl(business.logo_url, 100, 100)}
              alt=""
              loading="lazy"
              decoding="async"
              onLoad={() => setLogoLoaded(true)}
              onError={() => setLogoFailed(true)}
              style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%', padding: 1, boxSizing: 'border-box' }}
            />
          </span>
        ) : isEmojiImg ? (
          // Ruta de imagen de la categoría: <img> con drop-shadow,
          // como en el mapa (nunca el texto de la ruta).
          <img
            src={`/${cleanEmoji}`}
            alt=""
            style={{ width: 28, height: 28, objectFit: 'contain', filter: 'drop-shadow(0 3px 6px rgba(0,0,0,0.4))' }}
          />
        ) : (
          // Emoji directo sobre el mapa, SIN círculo ni fondo blanco:
          // solo el emoji con la sombra del mapa.
          <span style={{ fontSize: 28, lineHeight: 1, textShadow: '0 3px 6px rgba(0,0,0,0.4)' }}>
            {emoji}
          </span>
        )}
      </span>
    </button>
  );
}
