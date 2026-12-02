// Preview del mapa en la ficha del negocio (29 nov 2026, Jonathan:
// «Imagen guardada con el emoji encima»).
//
// Pinta la imagen estática guardada en Storage
// (`media/cityguide/<slug>-map.webp`) con el emoji del negocio encima
// — el MISMO emoji que usa su pin en el mapa (`bizEmoji`, igual que en
// `GMap.jsx`). Al tocarla abre NUESTRO mapa centrado en el negocio con
// su pin abierto (`onOpenMap`, 2 dic 2026, Jonathan: el tap abre nuestro
// mapa, no Cómo llegar — «Cómo llegar» de abajo sigue abriendo Google
// Maps).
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
// no mover el contenido), la imagen carga ansiosa y entra con un fundido
// de opacidad 0→1, y solo `onError` esconde el bloque entero.
import { useState } from 'react';
import { SUPABASE_URL } from '../../lib/supabase.js';
import { bizEmoji } from '../../lib/utils.js';
import { mapPreviewUrl } from '../../lib/businessMapPreview.js';

export default function BusinessMapPreview({ business, cats, T, onOpenMap }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const url = mapPreviewUrl(business, SUPABASE_URL);
  if (!business || !url || failed) return null;

  const emoji = bizEmoji(business, cats?.find((c) => c.id === business.category)?.icon);
  const border = T?.border || 'rgba(0,0,0,0.12)';

  return (
    <button
      type="button"
      aria-label="Ver ubicación en el mapa"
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
        alt={`Mapa de ${business.name || 'el negocio'}`}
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
          width: 48,
          height: 48,
          borderRadius: '50%',
          background: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 26,
          lineHeight: 1,
          boxShadow: '0 4px 12px rgba(0,0,0,0.35)',
          pointerEvents: 'none',
          opacity: loaded ? 1 : 0,
          transition: 'opacity 300ms ease',
        }}
      >
        {emoji}
      </span>
    </button>
  );
}
