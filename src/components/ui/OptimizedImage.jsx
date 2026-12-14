import React, { memo } from 'react';
import { getThumbUrl, getThumbSrcSet, photoCrossOrigin } from '../../lib/utils';

const globalLoadedImages = new Set();

/**
 * OptimizedImage
 * Un wrapper inteligente para cargar imágenes optimizadas de Cloudinary/Supabase.
 * Usa React.memo para evitar que se re-rendericen imágenes si su URL no ha cambiado.
 *
 * Props:
 * - src: URL original de la imagen
 * - alt: Texto alternativo
 * - widthRequest: Ancho deseado para la transformación (default 400)
 * - priority: Si es true, usa loading="eager" y fetchpriority="high", y precarga la imagen (hero banners)
 * - className: Clases CSS (opcional)
 * - style: Estilos en línea (opcional)
 * - onClick: Evento de click (opcional)
 * - srcSetWidths: Anchos (de bucket: 200/400/600/800/1000/1200/1600/2400) para el srcset;
 *   el candidato mayor nunca supera widthRequest, así que ningún dispositivo
 *   descarga más que antes y los teléfonos 1x descargan el candidato pequeño.
 *   Pasar un preset estable de utils (SRCSET_THUMB/CARD/BANNER) para no
 *   romper el memo con un array nuevo en cada render.
 * - sizes: Ancho en pantalla del hueco donde se muestra (p. ej. "100vw",
 *   "(max-width: 640px) 50vw, 300px"). Obligatorio con srcSetWidths: un
 *   sizes equivocado hace que el navegador elija el candidato grande.
 * 
 * Por defecto usa loading="lazy" (ideal para feeds y listas).
 */
const OptimizedImage = memo(({ 
  src, 
  alt = "", 
  widthRequest = 400, 
  heightRequest = null,
  priority = false, 
  className, 
  style,
  onClick,
  srcSetWidths = null,
  sizes = undefined
}) => {
  const optimizedSrc = src ? getThumbUrl(src, widthRequest, heightRequest) : null;
  const srcSet = React.useMemo(() => {
    if (!src || !srcSetWidths) return undefined;
    const maxW = Math.max(...srcSetWidths);
    const hForMax = heightRequest ? Math.round(heightRequest * maxW / widthRequest) : null;
    return getThumbSrcSet(src, srcSetWidths, hForMax);
  }, [src, srcSetWidths, heightRequest, widthRequest]);
  const [loadedSrc, setLoadedSrc] = React.useState(null);
  // Foto ya en la caché del navegador (14 dic 2026, parpadeos): al
  // remontarse (Virtuoso recicla filas, la sección vuelve del
  // keep-alive, la misma foto en otra sección) el <img> arrancaba en
  // opacidad 0 aunque la imagen ya estuviera descargada, y aparecía
  // de golpe al dispararse onLoad. Si al montar ya está completa, se
  // pinta directa en opaco, sin fundido ni parpadeo.
  const [instantSrc, setInstantSrc] = React.useState(null);
  const [retrySrc, setRetrySrc] = React.useState(null);
  const [failedSrc, setFailedSrc] = React.useState(null);
  // Fotos con CORS (13 dic 2026, opción A): crossOrigin="anonymous"
  // en orígenes CDN que mandan ACAO (photoCrossOrigin) para que la
  // respuesta llegue 200 legible y la regla SW la cachee 30 días, en
  // vez de opaca (status 0, no cacheable) re-descargada cada visita.
  // Si aun así falla (el origen dejó de mandar ACAO), se reintenta
  // la MISMA URL sin CORS antes que cualquier otro fallback: la foto
  // nunca se rompe por pedir CORS.
  const [noCorsSrc, setNoCorsSrc] = React.useState(null);
  const displaySrc = retrySrc === optimizedSrc ? src : optimizedSrc;
  const crossOrigin = noCorsSrc === optimizedSrc ? undefined : photoCrossOrigin(displaySrc);
  const instant = instantSrc === optimizedSrc;
  const loaded = instant || loadedSrc === optimizedSrc || globalLoadedImages.has(optimizedSrc);
  const imgRef = React.useCallback((node) => {
    if (node && node.complete && node.naturalWidth > 0) {
      globalLoadedImages.add(optimizedSrc);
      setInstantSrc(optimizedSrc);
    }
  }, [optimizedSrc]);
  const fallback = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400"><rect width="600" height="400" fill="#e8ecf0"/><path d="M240 240l44-52 34 35 24-26 32 43z" fill="#a4afbb"/><circle cx="335" cy="164" r="15" fill="#a4afbb"/></svg>');
  
  if (!src) return null;

  return (
    <img
      ref={imgRef}
      src={failedSrc === optimizedSrc ? fallback : displaySrc}
      alt={alt}
      crossOrigin={crossOrigin}
      srcSet={srcSet}
      sizes={sizes}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding={priority ? "sync" : "async"}
      className={className}
      style={{
        opacity: priority ? 1 : (loaded ? 1 : 0),
        transition: (priority || instant) ? "none" : "opacity 0.2s ease-out",
        backgroundColor: "transparent",
        transform: "translateZ(0)",
        // will-change solo mientras carga (11 dic 2026, auditoría de
        // desperdicio): permanente dejaba decenas de capas GPU
        // residentes en listas; ya cargada, la imagen no anima nada.
        willChange: (priority || loaded) ? "auto" : "opacity",
        ...style
      }}
      onLoad={() => {
        globalLoadedImages.add(optimizedSrc);
        setLoadedSrc(optimizedSrc);
      }}
      onError={() => {
        // Primero soltar el CORS (misma URL): si el origen no manda
        // ACAO, la foto carga como siempre, solo sin entrar a la
        // caché SW. Después, el fallback de siempre a la URL original.
        if (crossOrigin) { setNoCorsSrc(optimizedSrc); return; }
        if (displaySrc !== src) { setRetrySrc(optimizedSrc); return; }
        setFailedSrc(optimizedSrc);
        setLoadedSrc(optimizedSrc);
      }}
      onClick={onClick}
    />
  );
});

OptimizedImage.displayName = 'OptimizedImage';
export default OptimizedImage;
