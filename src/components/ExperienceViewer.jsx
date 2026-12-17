import { CIVITATIS_PLATFORM } from '../lib/reservationPlatforms.js';
import { useState, Suspense, lazy, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence, useIsPresent } from "framer-motion";
import { Helmet } from 'react-helmet-async';
import Icon from './ui/Icon';
import AppDownloadBadges from './AppDownloadBadges.jsx';
import ReviewAvatar from './ReviewAvatar.jsx';
import { reviewsForExperience } from '../lib/reviewScope.js';
import StarRow from './ui/StarRow';
import { useAppContext } from '../context/AppContext';
import { useAuthStore } from '../store/useAuthStore';
import { useUIStore } from '../store/useUIStore';
import { useDataStore } from '../store/useDataStore';
import { useShallow } from 'zustand/react/shallow';
import { getThumbUrl, createSlug } from '../lib/utils';
import { typeLabel } from '../lib/postTaxonomy.js';
import { tourSchemaNodes } from '../lib/tourSchema.js';
import { currencyForCity } from '../lib/domain.js';
import { seoSite } from '../lib/seoRoutes.js';
import { formatPriceAmount } from '../lib/tours.js';
import { galleryWithoutCover } from '../lib/experienceGallery.js';
import { sanitizeHtml, isHtmlContent, isSafeUrl } from './admin/blogSanitizer';
import { BLOG_CONTENT_LAYOUT_CSS } from '../lib/blogContentCss.js';
import { useTranslation } from "../hooks/useTranslation.js";
import { localizedTitle, localizedDescription } from "../lib/i18nContent.js";
import LottieAnim from './LottieAnim.jsx';
import { RELOJ_DURACION_SRC } from '../lib/lottieAnimaciones.js';
import { lazyWithTimeout } from '../lib/lazyWithTimeout.js';
import { ErrorBoundary } from './ErrorBoundary.jsx';

const Gallery = lazy(() => import('./Gallery').catch(() => {
  window.location.reload();
  return { default: () => null };
}));

// Hoja de la tarjeta para compartir (PR de artículos).
// lazyWithTimeout y no React.lazy (14 dic 2026, auditoría: la #747
// arregló la hoja del evento; esta quedó con React.lazy sin boundary
// local, así que un chunk fallido tras un despliegue tiraba al
// boundary global y sacaba del artículo, igual que en el deportivo).
const ExperienceShareCardSheet = lazyWithTimeout(() => import('./ExperienceShareCardSheet.jsx'));

const renderInline = (lineContent, T) => {
  const tokenRegex = /(\*\*.*?\*\*|\[.*?\]\(.*?\))/g;
  const parts = lineContent.split(tokenRegex);
  return parts.map((part, j) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={j} style={{ fontWeight: 800, color: T.text }}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('[') && part.includes('](') && part.endsWith(')')) {
      const linkMatch = part.match(/\[(.*?)\]\((.*?)\)/);
      if (linkMatch && !isSafeUrl(linkMatch[2])) return linkMatch[1];
      if (linkMatch) {
        return (
          <a
            key={j}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: T.text, fontWeight: 700, textDecoration: "underline", textUnderlineOffset: 3, fontStyle: "italic", transition: "opacity 0.2s" }}
            onMouseEnter={(e) => e.target.style.opacity = 0.7}
            onMouseLeave={(e) => e.target.style.opacity = 1}
          >
            {linkMatch[1]}
          </a>
        );
      }
    }
    return part;
  });
};

const FormattedText = ({ text, T }) => {
  if (isHtmlContent(text)) {
    const cleanHtml = sanitizeHtml(text);
    return (
      <>
        <style>{`
          ${BLOG_CONTENT_LAYOUT_CSS}
          .blog-public-content, .blog-public-content * { font-family: var(--sans, system-ui, sans-serif) !important; }
          .blog-public-content h2 { font-size: 22px; font-weight: 800; margin: 28px 0 12px 0; color: ${T.text}; line-height: 1.3; }
          .blog-public-content h3 { font-size: 18px; font-weight: 700; margin: 22px 0 10px 0; color: ${T.text}; line-height: 1.4; }
          .blog-public-content p { margin: 0 0 16px 0; line-height: 1.8; color: ${T.text}; }
          .blog-public-content ul { margin: 12px 0 16px 22px; list-style-type: disc; }
          .blog-public-content ol { margin: 12px 0 16px 22px; list-style-type: decimal; }
          .blog-public-content li { margin-bottom: 6px; line-height: 1.7; color: ${T.text}; }
          .blog-public-content figure { margin: 24px 0; text-align: center; }
          .blog-public-content figure img { width: 100%; max-width: 100%; height: auto; border-radius: 16px; object-fit: cover; display: block; box-shadow: 0 4px 16px rgba(0,0,0,0.08); }
          .blog-public-content figcaption { font-size: 13px; color: ${T.sub || '#71717A'}; margin-top: 8px; font-style: italic; text-align: center; }
          .blog-public-content hr { border: none; border-top: 1px solid ${T.border || '#E4E4E7'}; margin: 28px 0; }
          .blog-public-content blockquote { border-left: 3px solid #18181B; margin: 20px 0; padding-left: 16px; font-style: italic; color: ${T.sub || '#71717A'}; }
          .blog-public-content a { color: #18181B; text-decoration: underline; font-weight: 600; }
          .blog-public-content strong { font-weight: 700; color: ${T.text}; }
          .blog-public-content em { font-style: italic; }
        `}</style>
        <div
          className="blog-public-content"
          style={{ fontSize: 16, color: T.text, lineHeight: 1.8, wordBreak: "break-word", maxWidth: "100%", minWidth: 0, overflowX: "hidden", overflowWrap: "break-word", boxSizing: "border-box" }}
          dangerouslySetInnerHTML={{ __html: cleanHtml }}
        />
      </>
    );
  }

  // Normalize line endings (Windows \r\n, old Mac \r → \n)
  const normalized = (text || "").replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  // Split into lines
  const lines = normalized.split('\n');

  const elements = [];
  let listBuffer = [];

  const flushList = (key) => {
    if (listBuffer.length === 0) return;
    elements.push(
      <ul key={`ul-${key}`} style={{ listStyle: "none", padding: 0, margin: "10px 0 14px 0" }}>
        {listBuffer.map((item, li) => (
          <li key={li} style={{ display: "flex", gap: 10, marginBottom: 6, alignItems: "flex-start" }}>
            <span style={{ color: "#FF5A5F", fontWeight: "bold", flexShrink: 0, marginTop: 2 }}>•</span>
            <span>{renderInline(item, T)}</span>
          </li>
        ))}
      </ul>
    );
    listBuffer = [];
  };

  lines.forEach((line, i) => {
    const trimmed = line.trim();

    if (!trimmed) {
      flushList(i);
      // Only add a spacer if the previous element wasn't already a spacer
      const last = elements[elements.length - 1];
      if (!last || last.type !== 'div') {
        elements.push(<div key={`sp-${i}`} style={{ height: 8 }} />);
      }
      return;
    }

    if (trimmed.startsWith('# ')) {
      flushList(i);
      elements.push(<h2 key={i} style={{ fontSize: 22, fontWeight: 900, color: T.text, margin: "20px 0 8px" }}>{trimmed.slice(2)}</h2>);
      return;
    }

    if (trimmed.startsWith('## ')) {
      flushList(i);
      elements.push(<h3 key={i} style={{ fontSize: 17, fontWeight: 800, color: T.text, margin: "16px 0 6px" }}>{trimmed.slice(3)}</h3>);
      return;
    }

    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      listBuffer.push(trimmed.substring(2));
      return;
    }

    flushList(i);
    elements.push(
      <p key={i} style={{ margin: "0 0 10px 0", lineHeight: 1.7 }}>
        {renderInline(line, T)}
      </p>
    );
  });

  flushList('end');

  return (
    <div style={{ fontSize: 16, color: T.text, lineHeight: 1.7, maxWidth: "100%", minWidth: 0, overflowX: "hidden", overflowWrap: "break-word" }}>
      {elements}
    </div>
  );
};

export default function ExperienceViewer({ exp, T, dark, onClose }) {
  const { t, lang } = useTranslation();
  // Al salir (AnimatePresence), el portal fijo deja de capturar toques
  // de inmediato: si la animación de salida se atora, la vista de atrás
  // sigue respondiendo en vez de quedar trabada bajo un overlay
  // invisible (11 dic 2026, tour del Prado).
  const isPresent = useIsPresent();
  const [activeFaq, setActiveFaq] = useState(null);
  const [fullGalleryIdx, setFullGalleryIdx] = useState(null);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [showShareSheet, setShowShareSheet] = useState(false);

  // Foto del héroe: empieza con la versión a 800 px (la misma que ya cargó
  // la tarjeta, sale al instante desde caché) y sube a 1200 px cuando está
  // descargada, para que nunca se vea el rectángulo negro ni aparezca de golpe.
  const coverUrl = exp?.gallery?.[0] || null;
  const [heroSrc, setHeroSrc] = useState(() => (coverUrl ? getThumbUrl(coverUrl, 800) : null));
  useEffect(() => {
    setHeroSrc(coverUrl ? getThumbUrl(coverUrl, 800) : null);
    if (!coverUrl) return undefined;
    const hiResUrl = getThumbUrl(coverUrl, 1200);
    const hiRes = new Image();
    hiRes.onload = () => setHeroSrc(hiResUrl);
    hiRes.src = hiResUrl;
    return () => { hiRes.onload = null; };
  }, [coverUrl]);
  
  const { handleCardTap, reviews, loadExperienceReviews, postExperienceReview, showReview, setShowReview, reviewStar, setReviewStar, reviewTextRef, reviewImgFile, setReviewImgFile, reviewImgLoading, toggleLikeReview, sb, isAdmin, toast$ } = useAppContext();
  // Valoración real de las reseñas internas: promedio de estrellas de
  // quienes ya dejaron reseña. Si no hay reseñas, no se pinta ninguna
  // estrella (nunca «0 de 5 estrellas»).
  // Solo reseñas de ESTA experiencia: la lista del store es global y
  // se comparte con la ficha de negocio (reviewScope.js, 16 dic 2026).
  const expReviews = reviewsForExperience(reviews, exp?.id);
  const reviewAvg = expReviews.length > 0
    ? expReviews.reduce((sum, r) => sum + (Number(r?.stars) || 0), 0) / expReviews.length
    : 0;
  const { setSelected } = useUIStore(useShallow(s => ({ setSelected: s.setSelected })));
  const { user, setShowAuth } = useAuthStore(useShallow(s => ({ user: s.user, setShowAuth: s.setShowAuth })));
  const mapPins = useDataStore(s => s.mapPins);
  const cities = useDataStore(s => s.cities);


  useEffect(() => {
    if (exp?.id) loadExperienceReviews(exp.id);
  }, [exp?.id, loadExperienceReviews]);

  // Calentar el chunk de Compartir al abrir el artículo (14 dic
  // 2026), en ocioso: al tocar Compartir la hoja ya está en memoria.
  useEffect(() => {
    if (!exp?.id) return undefined;
    const idle = typeof requestIdleCallback === 'function'
      ? requestIdleCallback(() => ExperienceShareCardSheet.preload(), { timeout: 2000 })
      : setTimeout(() => ExperienceShareCardSheet.preload(), 600);
    return () => {
      if (typeof cancelIdleCallback === 'function' && typeof idle === 'number') cancelIdleCallback(idle);
      clearTimeout(idle);
    };
  }, [exp?.id]);
  
  if (!exp) return null;
  // Título/descripción localizados (fase 2): en EN se muestra el campo
  // `_en` cuando existe; si no, el español. Slugs, URL canónica y schema
  // siguen con el título original en español.
  const displayTitle = localizedTitle(exp, lang);
  const displayDescription = localizedDescription(exp, lang);

  // «Compartir enlace» de la hoja de la tarjeta: el comportamiento que
  // tenía el botón Compartir antes (compartir nativo de la liga del
  // artículo, o copiarla al portapapeles si el navegador no lo soporta).
  const handleShareLink = () => {
    const shareText = t("revista_compartir_texto", `Descubre la experiencia ${displayTitle} en CityMap.`, {title: displayTitle});
    if (navigator.share) {
      navigator.share({ title: displayTitle, text: shareText, url: window.location.href }).catch(()=>{});
    } else {
      navigator.clipboard.writeText(window.location.href);
      alert(t("revista_enlace_copiado", "Enlace copiado al portapapeles"));
    }
  };
  const associatedBiz = exp.biz_id ? mapPins.find(b => b.id === exp.biz_id) : null;

  // La galería puede traer objetos {url} además de strings (INICIO-E5):
  // se normaliza a strings aquí, como hace Gallery.jsx:42 — si no, el
  // objeto llegaba tal cual al héroe (coverUrl) y a la galería.
  const gallery = (Array.isArray(exp.gallery) ? exp.gallery : []).map(g => typeof g === 'string' ? g : g?.url).filter(Boolean);
  const cover = gallery.length > 0 ? gallery[0] : null;
  // «Galería» sin la portada: el hero ya muestra gallery[0]; repetirla
  // como primera foto de la galería duplicaba la portada. Si no queda
  // ninguna foto, la sección no se muestra.
  const galleryPhotos = galleryWithoutCover(gallery);
  // Moneda del precio: la que el admin haya fijado en booking_config si
  // existe; si no, según la ciudad (USD fuera de México, MXN en México —
  // regla 19 Nov 2026). USD con centavos, MXN en enteros.
  const curr = (exp.booking_config && exp.booking_config.currency) ? exp.booking_config.currency : currencyForCity(exp.city_slug, cities);
  const isFree = !(exp.price > 0);
  const priceFormatted = isFree ? t("gratis", "Gratis") : `${formatPriceAmount(exp.price, curr, 'en')} ${curr}`;
  const isBlog = exp.activity_type && (exp.activity_type.toLowerCase().includes("blog") || exp.activity_type.toLowerCase().includes("guía"));

  const PLATFORM_STYLES = {
                    civitatis: CIVITATIS_PLATFORM,
    airbnb: { color: "#FF5A5F", label: "Airbnb", img: "/airbnb.svg" },
    booking: { color: "#003580", label: "Booking.com", img: "/booking.png" },
    tiqets: { color: "#4bc2c5", label: t("revista_comprar_entradas", "Comprar entradas"), img: "/tiqets.png" },
    tripadvisor: { color: "#000000", label: "TripAdvisor", img: "/tripadvisor.png" },
    expedia: { color: "#00005C", label: "Expedia", img: "/expedia.png" },
    hoteles: { color: "#D11013", label: "Hoteles.com", img: "/hoteles.com.png" },
    getyourguide: { color: "#FF5B00", label: "GetYourGuide", img: "/getyourguide.png" },
    didifood: { color: "#F76B1C", label: "DiDi Food", icon: "🥡" },
    whatsapp: { color: "#25D366", label: "WhatsApp", icon: "💬" },
    comprar_entradas: { color: "#111827", label: t("revista_comprar_entradas", "Comprar entradas"), icon: "🎟️" },
    otro: { color: "#1877F2", label: t("revista_sitio_web", "Sitio Web"), icon: "🔗" }
  };

  const openLink = (url) => {
    let finalUrl = url;
    if (!finalUrl.startsWith('http') && !finalUrl.startsWith('wa.me')) finalUrl = 'https://' + finalUrl;
    window.open(finalUrl, '_blank', 'noopener,noreferrer');
  };

  const renderIcon = (s, size = 16) => {
    if (s.img) return <img src={s.img} alt={s.label} style={{ height: size * 1.4, width: "auto", display: "block" }} />;
    return <span style={{ fontSize: size }}>{s.icon}</span>;
  };

  const bookingConfig = exp.booking_config || {};
  const externalLinks = bookingConfig.type === "external" ? (bookingConfig.externalLinks || []) : [];

  // Origen del dominio actual (C3, 21 nov 2026): en citymap.world el
  // artículo vive en .world, no en .mx. Antes estaba hardcodeado a
  // https://citymap.mx y contradecía a og.js y al sitemap.
  const viewerOrigin = seoSite(typeof window !== 'undefined' ? window.location.hostname : 'citymap.mx').origin;
  const canonicalUrl = `${viewerOrigin}/revista/${exp.city_slug || 'todas'}/${exp.slug || exp.id}`;
  const schemaJson = JSON.stringify([
    {
      "@context": "https://schema.org",
      "@type": "Article",
      "headline": exp.title,
      "description": exp.description ? exp.description.substring(0, 160) : "",
      "url": canonicalUrl,
      "image": cover ? [cover] : [],
      "publisher": {
        "@type": "Organization",
        "name": "CityMap",
        "url": viewerOrigin,
        "logo": { "@type": "ImageObject", "url": `${viewerOrigin}/citymap.mx.png` }
      }
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Inicio", "item": viewerOrigin },
        { "@type": "ListItem", "position": 2, "name": "Revista", "item": `${viewerOrigin}/revista/${exp.city_slug || ''}` },
        { "@type": "ListItem", "position": 3, "name": exp.title, "item": canonicalUrl }
      ]
    },
    // Tours: TouristTrip + oferta con precio en la moneda de la ciudad
    // (USD fuera de México, MXN en México — ver src/lib/tourSchema.js)
    ...tourSchemaNodes(exp, canonicalUrl, cover, curr)
  ]);

  const formatCityName = (slug) => {
    if (!slug) return '';
    return slug.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  };
  const cityName = formatCityName(exp.city_slug);
  const metaTitle = cityName ? `${displayTitle} | Revista CityMap ${cityName}` : `${displayTitle} | Revista CityMap`;

  // Sin animación al entrar: primero el fundido (opacity 0→1) dejaba ver la
  // página de atrás, y luego el deslizamiento (y 50→0) dejaba ver por unos
  // milisegundos la lista de Revista que queda detrás del visor. El visor
  // aparece ya en su sitio; al cerrar sí conserva el deslizamiento.
  // Fondo en oscuro: CRISTAL OSCURO (30 nov 2026, Jonathan: «se ve
  // transparente el artículo, arregla eso»). La #520 dejó la raíz
  // transparente para que se viera la aurora, pero con la raíz
  // transparente se veía la lista de Revista de atrás y todo se
  // encimaba (título con las píldoras, tarjeta de reserva con la
  // tarjeta de la lista). Ahora la raíz lleva `rgba(24,24,27,0.92)`
  // + blur: la lista queda totalmente oculta (el blur la deshace y el
  // 0.92 la tapa) y la aurora apenas se insinúa detrás, igual que en
  // la barra global. El cuerpo del artículo no tiene fondo propio (el
  // texto va directo sobre la raíz) y las tarjetas conservan sus
  // fondos translúcidos. En claro nada cambia (T.bg).
  return createPortal(
    <m.div
      data-article-viewer
      initial={false}
      animate={{ y: 0 }}
      exit={{ opacity: 0, y: 50 }}
      transition={{ type: "spring", damping: 25, stiffness: 200 }}
      style={{ position: 'fixed', inset: 0, bottom: 'calc(57px + env(safe-area-inset-bottom, 8px))', zIndex: 40, pointerEvents: isPresent ? undefined : 'none', background: dark ? "rgba(24,24,27,0.92)" : T.bg, backdropFilter: dark ? "blur(20px) saturate(1.2)" : undefined, WebkitBackdropFilter: dark ? "blur(20px) saturate(1.2)" : undefined, overflowY: "auto", overflowX: "hidden", fontFamily: "inherit" }}
    >
      <Helmet>
        <title>{metaTitle}</title>
        <meta name="description" content={displayDescription ? displayDescription.substring(0, 160) : t("revista_meta_desc_reserva", `Reserva entradas y descubre más sobre ${displayTitle}.`, {title: displayTitle})} />
        <meta property="og:title" content={metaTitle} />
        <meta property="og:description" content={displayDescription ? displayDescription.substring(0, 160) : t("revista_meta_desc_reserva", `Reserva entradas y descubre más sobre ${displayTitle}.`, {title: displayTitle})} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={canonicalUrl} />
        {cover && <meta property="og:image" content={cover} />}
        <script type="application/ld+json">{schemaJson}</script>
      </Helmet>

      {/* Header / Hero */}
      <div style={{ position: "relative", width: "100%", background: dark ? "#111" : "#000", overflow: "hidden" }}>
        {cover ? (
          <img 
            src={heroSrc} 
            alt={displayTitle || ""} 
            fetchPriority="high"
            style={{ 
              width: "100%", 
              height: "auto", 
              maxHeight: "75vh",
              objectFit: "cover",
              display: "block",
              margin: "0 auto"
            }} 
          />
        ) : (
          <div style={{ height: 260, background: "transparent" }} />
        )}

        {/* Top bar */}
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, padding: "calc(env(safe-area-inset-top, 0px) + 16px) 20px", display: "flex", justifyContent: "space-between", alignItems: "center", zIndex: 10 }}>
          <button aria-label={t("revista_volver", "Volver")} onClick={onClose} style={{ background: "rgba(0,0,0,0.35)", backdropFilter: "blur(6px)", border: "none", borderRadius: "50%", width: 40, height: 40, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0 }}>
            <Icon name="arrow_left" size={22} color="#fff" style={{ filter: "drop-shadow(0px 1px 2px rgba(0,0,0,0.8))" }} />
          </button>
          <div style={{ display: "flex", gap: 12 }}>
            <button 
              aria-label={t("revista_compartir_guia", "Compartir guía")}
              // Abre la hoja de la tarjeta para compartir (imagen con
              // foto, datos y precio): el «Compartir enlace» dentro de
              // la hoja conserva el compartir nativo de antes.
              onClick={() => setShowShareSheet(true)}
            style={{ background: "rgba(0,0,0,0.35)", backdropFilter: "blur(6px)", border: "none", borderRadius: "50%", width: 40, height: 40, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0 }}
          >
            <Icon name="share" size={20} color="#fff" style={{ filter: "drop-shadow(0px 1px 2px rgba(0,0,0,0.8))" }} />
            </button>
          </div>
        </div>

        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(0,0,0,0.6) 0%, transparent 40%)", pointerEvents: "none" }} />
        
        <div style={{ position: "absolute", bottom: 16, left: 20, right: 20, display: "flex", flexWrap: "wrap", gap: 16, zIndex: 10 }}>
          {exp.duration && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#fff", fontSize: 14, fontWeight: 600, textShadow: "0 2px 4px rgba(0,0,0,0.5)" }}>
              {/* Reloj animado (remoto): el arte es negro, así que va
                  sobre un círculo blanco para que se vea en el héroe. */}
              <div style={{ width: 24, height: 24, borderRadius: "50%", background: "rgba(255,255,255,0.95)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <LottieAnim src={RELOJ_DURACION_SRC} loop speed={0.7} width={20} height={20} ariaLabel="Duración" />
              </div>
              {exp.duration}
            </div>
          )}
          {exp.people && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#fff", fontSize: 14, fontWeight: 600, textShadow: "0 2px 4px rgba(0,0,0,0.5)" }}>
              <Icon name="user" size={16} color="#fff" /> {exp.people}
            </div>
          )}
        </div>
      </div>

      <div style={{ padding: "24px 20px 100px", maxWidth: 600, margin: "0 auto", textAlign: "left", boxSizing: "border-box", minWidth: 0, overflowX: "hidden", overflowWrap: "break-word" }}>
        
        {/* Title Area */}
        <div style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 12, color: T.sub, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 10 }}>
            {typeLabel(exp.activity_type) || t("revista_experiencia", "Experiencia")}
          </div>
          <h1 style={{ fontSize: 32, fontWeight: 900, color: T.text, margin: "0 0 12px 0", lineHeight: 1.1 }}>
            {displayTitle}
          </h1>
        </div>
        
        {/* R12 (UX 26 nov 2026): la fecha se muestra aunque no haya autor
            — antes vivía dentro del bloque `author_name && (...)` y 73 de
            85 artículos no mostraban cuándo se publicaron. */}
        {(exp.author_name || exp.created_at) && (
          <div style={{ color: T.sub, fontSize: 13, marginBottom: 16, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            {exp.author_name && (<>
              <div style={{ width: 24, height: 24, borderRadius: "50%", background: dark ? "rgba(255,255,255,0.1)" : "#E4E4E7", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Icon name="user" size={12} color={T.sub} />
              </div>
              <span>{t("revista_escrito_por", "Escrito por ")}<strong style={{ color: T.text }}>{exp.author_name}</strong></span>
            </>)}
            {exp.created_at && (
              <>
                {exp.author_name && <span style={{ margin: "0 4px", color: dark ? "#71717A" : T.border }}>•</span>}
                <span>{new Date(exp.created_at).toLocaleDateString(lang === 'en' ? 'en-US' : 'es-MX', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              </>
            )}
          </div>
        )}
        
        {associatedBiz && (
          <div 
            onClick={() => {
              onClose();
              setTimeout(() => handleCardTap(associatedBiz), 300);
            }}
            className="press"
            style={{ 
              display: "flex", alignItems: "center", gap: 16, padding: "24px 0", 
              borderTop: `1px solid ${T.border}`, borderBottom: `1px solid ${T.border}`, 
              margin: "16px 0 24px 0", cursor: "pointer"
            }}
          >
            {associatedBiz.logo_url || associatedBiz.photos?.[0]?.url ? (
              <img src={getThumbUrl(associatedBiz.logo_url || associatedBiz.photos[0].url, 200)} alt={associatedBiz.name} style={{ width: 56, height: 56, borderRadius: "50%", objectFit: "cover", backgroundColor: "#fff", border: `1px solid ${T.border}` }} />
            ) : (
              <div style={{ width: 56, height: 56, borderRadius: "50%", background: T.border, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Icon name="store" size={24} color={T.sub} />
              </div>
            )}
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 16, fontWeight: 800, color: T.text, marginBottom: 4 }}>{t("revista_ofrecido_por", "Ofrecido por ")}{associatedBiz.name}</div>
              <div style={{ fontSize: 13, color: T.sub, display: "flex", alignItems: "center", gap: 4 }}>
                {t("revista_ver_perfil_negocio", "Ver perfil del negocio")} <Icon name="chevron_right" size={14} color={T.sub} />
              </div>
            </div>
          </div>
        )}

        {!isBlog && (
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 16 }}>
            <span style={{ fontSize: isFree ? 14 : 22, fontWeight: 900, color: T.text, textTransform: isFree ? "uppercase" : "none", letterSpacing: isFree ? 0.5 : 0 }}>{priceFormatted}</span>
            {!isFree && (
              <span style={{ fontSize: 13, color: T.sub, fontWeight: 500 }}>{t("revista_precios_pueden_variar", "(los precios pueden variar)")}</span>
            )}
          </div>
        )}

        {/* Price & Book CTA — buttons only if external links exist */}
        {(externalLinks.length > 0 || exp.route_url) && (
          <div style={{ marginBottom: 24 }}>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", flexDirection: "column" }}>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {externalLinks.map((l, i) => {
                  let s = PLATFORM_STYLES[l.platform] || PLATFORM_STYLES.otro;
                  
                  // Botón Inteligente por Marca
                  if (l.url) {
                    const urlLow = l.url.toLowerCase();
                    if (urlLow.includes('ticketmaster')) {
                      s = { color: "#026CDF", label: l.label || "Ticketmaster", icon: "🎟️" };
                    } else if (urlLow.includes('eventbrite')) {
                      s = { color: "#F05537", label: l.label || "Eventbrite", icon: "🎫" };
                    } else if (urlLow.includes('boletia')) {
                      s = { color: "#6D28D9", label: l.label || "Boletia", icon: "🎟️" };
                    } else if (urlLow.includes('feverup') || urlLow.includes('fever')) {
                      s = { color: "#FF3366", label: l.label || "Fever", icon: "🔥" };
                    } else if (s === PLATFORM_STYLES.otro) {
                      s = { ...s, color: "#222" }; // Fallback más elegante
                    }
                  }

                  // Civitatis (15 nov 2026): logo horizontal oficial en
                  // blanco a la DERECHA del texto «Reservar en»: el icono
                  // cuadrado no se leía (las letras medían ~4 px) y el
                  // botón no decía qué pasa al tocarlo. El logo ya dice
                  // «civitatis», así que el texto no repite la palabra.
                  // Logo a 15 px, a la medida de las letras. Fondo
                  // #E60045 (contraste 4.72:1, pasa AA) en vez del rosa
                  // de marca #FF004F (3.91:1). El resto de plataformas
                  // sigue igual.
                  const isCivitatis = l.platform === 'civitatis' || (l.url || '').toLowerCase().includes('civitatis');
                  const btnBg = isCivitatis ? '#E60045' : s.color;

                  return (
                    <button
                      key={i}
                      onClick={() => openLink(l.url)}
                      style={{ flex: 1, background: btnBg, border: "none", borderRadius: isCivitatis ? 16 : 14, padding: isCivitatis ? "14px 20px" : "12px 16px", color: "#fff", fontSize: isCivitatis ? 15 : 14, fontWeight: isCivitatis ? 800 : 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, transition: "transform 0.1s" }}
                    >
                      {/* Botón Civitatis (15 nov 2026, Jonathan eligió):
                      el texto dice solo «Reservar en» y el logo va a la
                      DERECHA. Antes el logo (que ya dice «civitatis») iba
                      a la izquierda y el texto repetía «Civitatis», así
                      que la palabra salía dos veces. */}
                      {isCivitatis ? (
                        <>
                          <span>{t("revista_reservar_en", "Reservar en")}</span>
                          <img src="/civitatis-logo-blanco.svg" alt="Civitatis" style={{ height: 15, width: "auto", display: "block" }} />
                        </>
                      ) : (
                        <>
                          {renderIcon(s, 16)}
                          <span>{l.label || s.label}</span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
              {/* Microcopy de confianza (15 nov 2026): solo cuando hay
              enlace de Civitatis. Quita la duda del clic sin prometer
              nada no verificado. */}
              {externalLinks.some((l) => l.platform === 'civitatis' || (l.url || '').toLowerCase().includes('civitatis')) && (
                <p style={{ fontSize: 12, color: T.sub, textAlign: 'center', margin: '2px 0 0' }}>{t("revista_redireccion_civitatis", "Serás redirigido a civitatis.com para completar tu reserva")}</p>
              )}
              {exp.route_url && (() => {
                const isWikiloc = exp.route_url.toLowerCase().includes('wikiloc');
                const isAllTrails = exp.route_url.toLowerCase().includes('alltrails');
                let routeBg = "#4B5563";
                let routeText = t("revista_ver_ruta_completa", "Ver ruta completa (Mapa GPS)");
                let shadowColor = "rgba(75, 85, 99, 0.4)";
                
                if (isWikiloc) {
                  routeBg = "#4E922F";
                  routeText = t("revista_ver_ruta_en_wikiloc", "Ver ruta en Wikiloc");
                  shadowColor = "rgba(78, 146, 47, 0.4)";
                } else if (isAllTrails) {
                  routeBg = "#2B4B27";
                  routeText = t("revista_ver_ruta_en_alltrails", "Ver ruta en AllTrails");
                  shadowColor = "rgba(43, 75, 39, 0.4)";
                }

                return (
                  <button 
                    onClick={() => openLink(exp.route_url)} 
                    style={{ width: "100%", background: routeBg, border: "none", borderRadius: 14, padding: "12px 16px", color: "#fff", fontSize: 14, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, boxShadow: `0 4px 12px ${shadowColor}`, transition: "transform 0.1s" }}
                  >
                    <Icon name="nav" size={16} color="#fff" />
                    <span>{routeText}</span>
                  </button>
                )
              })()}
            </div>
          </div>
        )}

        {/* Gallery */}
        {galleryPhotos.length > 0 && (
          <div style={{ marginBottom: 32 }}>
            <h3 style={{ fontSize: 18, fontWeight: 800, color: T.text, marginBottom: 12 }}>{t("revista_galeria", "Galería")}</h3>
            {galleryPhotos.length === 1 ? (
              <div style={{ display: "grid", gridTemplateColumns: "1fr", gridTemplateRows: "180px", gap: 8, borderRadius: 20, overflow: "hidden" }}>
                <div onClick={() => setFullGalleryIdx(0)} className="press" style={{ background: `url(${getThumbUrl(galleryPhotos[0], 1200, 600)}) center/cover`, cursor: "pointer" }} />
              </div>
            ) : galleryPhotos.length === 2 ? (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gridTemplateRows: "180px", gap: 8, borderRadius: 20, overflow: "hidden" }}>
                <div onClick={() => setFullGalleryIdx(0)} className="press" style={{ background: `url(${getThumbUrl(galleryPhotos[0], 600, 400)}) center/cover`, cursor: "pointer" }} />
                <div onClick={() => setFullGalleryIdx(1)} className="press" style={{ background: `url(${getThumbUrl(galleryPhotos[1], 600, 400)}) center/cover`, cursor: "pointer" }} />
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gridTemplateRows: "180px 140px", gap: 8, borderRadius: 20, overflow: "hidden" }}>
                <div onClick={() => setFullGalleryIdx(0)} className="press" style={{ gridColumn: "1 / -1", background: `url(${getThumbUrl(galleryPhotos[0], 1200, 600)}) center/cover`, cursor: "pointer" }} />
                <div onClick={() => setFullGalleryIdx(1)} className="press" style={{ background: `url(${getThumbUrl(galleryPhotos[1], 600, 400)}) center/cover`, cursor: "pointer" }} />
                <div onClick={() => setFullGalleryIdx(2)} className="press" style={{ background: `url(${getThumbUrl(galleryPhotos[2], 600, 400)}) center/cover`, cursor: "pointer", position: "relative" }}>
                  {galleryPhotos.length > 3 && (
                    <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 24, fontWeight: 700 }}>
                      +{galleryPhotos.length - 3}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Quick Facts */}
        {(exp.booking_config?.quick_facts?.length > 0) && (
          <div style={{ marginBottom: 32 }}>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
              {exp.booking_config.quick_facts.map((fact, i) => (
                <li key={i} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 15, fontWeight: 600, color: T.text }}>
                  <div style={{ width: 6, height: 6, borderRadius: "50%", background: T.green }} />
                  {fact}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Description */}
        {displayDescription && (
          <div style={{ marginBottom: 36 }}>
            {!isBlog && <h3 style={{ fontSize: 18, fontWeight: 800, color: T.text, marginBottom: 14, letterSpacing: -0.3 }}>{t("revista_sobre_experiencia", "Sobre esta experiencia")}</h3>}
            <FormattedText text={displayDescription} T={T} />
          </div>
        )}

        {/* Details List */}
        {(exp.languages || exp.meeting_point) && (
          <>
            <hr style={{ border: "none", borderTop: `1px solid ${T.border}`, margin: "0 0 32px 0" }} />
            <div style={{ display: "flex", flexDirection: "column", gap: 16, marginBottom: 32, padding: "20px", background: dark ? "rgba(255,255,255,0.03)" : "#fff", borderRadius: 16, border: `1px solid ${T.border}` }}>
            {exp.languages && (
              <div style={{ display: "flex", gap: 12 }}>
                <div style={{ width: 36, height: 36, borderRadius: 10, background: dark ? "rgba(255,255,255,0.08)" : "#E4E4E7", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon name="globe" size={18} color={T.text} /></div>
                <div>
                  <div style={{ fontSize: 13, color: T.sub, fontWeight: 600 }}>{t("revista_idiomas", "Idiomas")}</div>
                  <div style={{ fontSize: 15, color: T.text, fontWeight: 700 }}>{exp.languages}</div>
                </div>
              </div>
            )}
            {(exp.meeting_point || exp.meeting_url) && (
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                {exp.meeting_point && (
                  <div style={{ display: "flex", gap: 12 }}>
                    {/* Pin estático, mismo estilo que el globo de Idiomas:
                        la animación Lottie traía una placa blanca
                        (plate_white) que en modo oscuro se veía como un
                        cuadro blanco; el pin negro además no se veía sobre
                        la caja oscura. */}
                    <div style={{ width: 36, height: 36, borderRadius: 10, background: dark ? "rgba(255,255,255,0.08)" : "#E4E4E7", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon name="pin" size={18} color={T.text} /></div>
                    <div>
                      <div style={{ fontSize: 13, color: T.sub, fontWeight: 600 }}>{t("revista_punto_encuentro", "Punto de encuentro")}</div>
                      <div style={{ fontSize: 15, color: T.text, fontWeight: 700, lineHeight: 1.4, marginTop: 4 }}>{exp.meeting_point}</div>
                    </div>
                  </div>
                )}
                <button 
                  className="press" 
                  onClick={() => window.open(exp.meeting_url || `https://maps.google.com/?q=${encodeURIComponent(exp.meeting_point)}`, '_blank')}
                  style={{ width: "100%", padding: "12px", borderRadius: 12, background: dark ? "rgba(255,255,255,0.1)" : "#E4E4E7", border: "none", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, cursor: "pointer", fontSize: 14, fontWeight: 700, color: T.text }}
                >
                  <Icon name="nav" size={16} color={T.text} />
                  {exp.meeting_point ? t("como_llegar", "Cómo llegar") : t("revista_ver_ubicacion_mapa", "Ver ubicación en el mapa")}
                </button>
              </div>
            )}
          </div>
          </>
        )}

        {/* Includes / Not Includes */}
        {(exp.includes?.length > 0 || exp.not_includes?.length > 0) && (
          <div style={{ marginBottom: 32 }}>
            <hr style={{ border: "none", borderTop: `1px solid ${T.border}`, margin: "0 0 28px 0" }} />
            
            {exp.includes?.length > 0 && (
              <>
                <h3 style={{ fontSize: 18, fontWeight: 800, color: T.text, marginBottom: 16 }}>{t("revista_que_incluye", "¿Qué incluye?")}</h3>
                <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 12, marginBottom: exp.not_includes?.length > 0 ? 24 : 0 }}>
                  {exp.includes.map((inc, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                      <Icon name="check" size={18} color="#10B981" style={{ flexShrink: 0, marginTop: 2 }} />
                      <span style={{ fontSize: 15, color: T.text, lineHeight: 1.4 }}>{inc}</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {exp.not_includes?.length > 0 && (
              <>
                <h3 style={{ fontSize: 18, fontWeight: 800, color: T.text, marginBottom: 16 }}>{t("revista_que_no_incluye", "¿Qué no incluye?")}</h3>
                <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 12 }}>
                  {exp.not_includes.map((ninc, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                      <Icon name="x" size={18} color="#EF4444" style={{ flexShrink: 0, marginTop: 2 }} />
                      <span style={{ fontSize: 15, color: T.sub, lineHeight: 1.4 }}>{ninc}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Bring Items */}
        {(bookingConfig.bring_items?.length > 0) && (
          <div style={{ marginBottom: 32 }}>
            <hr style={{ border: "none", borderTop: `1px solid ${T.border}`, margin: "0 0 28px 0" }} />
            <h3 style={{ fontSize: 18, fontWeight: 800, color: T.text, marginBottom: 16 }}>{t("revista_que_llevar", "Lo que recomendamos llevar")}</h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 12 }}>
              {bookingConfig.bring_items.map((item, i) => (
                <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                  <div style={{ width: 6, height: 6, borderRadius: "50%", background: T.text, marginTop: 8, flexShrink: 0 }} />
                  <span style={{ fontSize: 15, color: T.text, lineHeight: 1.4 }}>{item}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Affiliate Products */}
        {exp.affiliate_products?.length > 0 && (
          <div style={{ marginBottom: 32 }}>
            <hr style={{ border: "none", borderTop: `1px solid ${T.border}`, margin: "0 0 28px 0" }} />
            <h3 style={{ fontSize: 18, fontWeight: 800, color: T.text, marginBottom: 16 }}>{t("revista_equipamiento", "Equipamiento recomendado")}</h3>
            <div className="no-scrollbar scroll-fade-x" style={{ display: "flex", gap: 16, overflowX: "auto", paddingBottom: 16, scrollSnapType: "x mandatory", WebkitOverflowScrolling: "touch", margin: "0 -20px", padding: "0 20px 16px" }}>
              {exp.affiliate_products.map((prod, i) => (
                <div key={i} onClick={() => openLink(prod.url)} className="press" style={{ flexShrink: 0, width: 160, background: dark ? "rgba(255,255,255,0.03)" : "#fff", borderRadius: 16, border: `1px solid ${T.border}`, overflow: "hidden", scrollSnapAlign: "start", cursor: "pointer", display: "flex", flexDirection: "column", boxShadow: "0 4px 12px rgba(0,0,0,0.04)" }}>
                  <div style={{ width: "100%", height: 140, background: dark ? "#111" : "#F4F4F5", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                    {prod.image_url ? (
                      <img src={prod.image_url} alt={prod.title} loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    ) : (
                      <Icon name="shopping-bag" size={32} color={T.sub} />
                    )}
                  </div>
                  <div style={{ padding: "12px", display: "flex", flexDirection: "column", flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: T.text, lineHeight: 1.3, marginBottom: 6, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{prod.title}</div>
                    <div style={{ marginTop: "auto", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <span style={{ fontSize: 14, fontWeight: 900, color: T.text }}>{prod.price || t("revista_ver_producto", "Ver producto")}</span>
                      <div style={{ background: dark ? "rgba(255,255,255,0.1)" : "#E4E4E7", padding: "4px 8px", borderRadius: 8, display: "flex", alignItems: "center", gap: 4 }}>
                        <span style={{ fontSize: 10, fontWeight: 800, color: T.sub, textTransform: "uppercase", letterSpacing: 0.5 }}>{t("revista_comprar", "Comprar")}</span>
                        <Icon name="external-link" size={12} color={T.sub} />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        
        {/* FAQs */}
        {exp.faq?.length > 0 && (
          <div style={{ marginBottom: 32 }}>
            <hr style={{ border: "none", borderTop: `1px solid ${T.border}`, margin: "0 0 28px 0" }} />
            <h3 style={{ fontSize: 18, fontWeight: 800, color: T.text, marginBottom: 16 }}>{t("revista_preguntas_frecuentes", "Preguntas Frecuentes")}</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {exp.faq.map((f, i) => (
                <div key={i} onClick={() => setActiveFaq(activeFaq === i ? null : i)} style={{ background: dark ? "rgba(255,255,255,0.03)" : "#fff", borderRadius: 16, border: `1px solid ${T.border}`, overflow: "hidden", cursor: "pointer" }}>
                  <div style={{ padding: "16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ fontSize: 15, fontWeight: 700, color: T.text, paddingRight: 16 }}>{f.q}</div>
                    <Icon name={activeFaq === i ? "chevron-up" : "chevron-down"} size={16} color={T.sub} />
                  </div>
                  <AnimatePresence>
                    {activeFaq === i && (
                      <m.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        style={{ overflow: "hidden" }}
                      >
                        <div style={{ padding: "0 16px 16px", fontSize: 14, color: T.sub, lineHeight: 1.6 }}>{f.a}</div>
                      </m.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Reseñas Internas */}
        <div style={{ marginBottom: 20 }}>
          <div className="text-base" style={{ fontWeight: 800, color: T.text, marginBottom: 16 }}>{t("revista_resenas", "Reseñas")}</div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, background: dark ? "rgba(255,255,255,0.03)" : "#F4F4F5", borderRadius: 16, padding: "16px 16px", border: `1px solid ${T.border}` }}>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <div style={{ width: 48, height: 48, background: "#fff", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, boxShadow: "0 2px 8px rgba(0,0,0,0.06)" }}><img src="/estrella.svg" alt={t("revista_estrella", "Estrella")} style={{ width: 24, height: 24, objectFit: "contain" }} /></div>
              <div>
                {reviewAvg > 0 && <StarRow n={reviewAvg} size={16} />}
                <div className="text-xs" style={{ color: T.sub, marginTop: 4 }}>{expReviews.length > 0 ? t("revista_comparte_experiencia", "Comparte tu experiencia") : t("revista_primero_resena", "Sé el primero en dejar reseña")}</div>
              </div>
            </div>
            <button className="press" onClick={() => { if (!user) { setShowAuth(true); return; } setShowReview(v => !v); }} style={{ padding: "10px 16px", border: "1px solid #111", borderRadius: 10, fontSize: 12, fontWeight: 700, color: "#111", background: "#fff", cursor: "pointer", fontFamily: "inherit" }}>{t("revista_escribir_resena", "Escribir reseña")}</button>
          </div>

          {showReview && <div style={{ background: dark ? "rgba(255,255,255,0.03)" : "#F4F4F5", borderRadius: 12, padding: 14, marginBottom: 16, border: `1px solid ${T.border}` }}>
            <div style={{ display: "flex", gap: 4, marginBottom: 10 }}>{[1, 2, 3, 4, 5].map(s => <button key={s} onClick={() => setReviewStar(s)} style={{ background: "none", border: "none", cursor: "pointer", padding: 2 }}><Icon name={s <= reviewStar ? "star_f" : "star"} size={24} color={s <= reviewStar ? T.text : T.sub} style={{ marginTop: -2 }} /></button>)}</div>
            <textarea className="inp" rows={3} style={{ resize: "none", marginBottom: 10, background: dark ? "rgba(255,255,255,0.05)" : "#fff", color: T.text, border: `1px solid ${T.border}` }} placeholder={t("revista_comparte_experiencia_placeholder", "Comparte tu experiencia…")} defaultValue={reviewTextRef.current} onChange={e => { reviewTextRef.current = e.target.value; }} />
            
            {reviewImgFile && (
              <div style={{ position: "relative", width: 80, height: 80, marginBottom: 10, borderRadius: 8, overflow: "hidden", border: `1px solid ${T.border}` }}>
                <img src={URL.createObjectURL(reviewImgFile)} alt="Preview" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                <button aria-label={t("revista_quitar_foto", "Quitar foto")} onClick={() => setReviewImgFile(null)} style={{ position: "absolute", top: 4, right: 4, background: "rgba(0,0,0,0.6)", color: "#fff", border: "none", borderRadius: "50%", width: 20, height: 20, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}><Icon name="x" size={10} color="#fff" /></button>
              </div>
            )}
            
            <div style={{ display: "flex", gap: 10 }}>
              <label style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 44, height: 44, borderRadius: 12, background: T.bg, border: `1px dashed ${T.border}`, cursor: "pointer", flexShrink: 0 }}>
                <input type="file" accept="image/*" hidden onChange={e => { if(e.target.files[0]) setReviewImgFile(e.target.files[0]); }} />
                <Icon name="camera" size={20} color={T.sub} />
              </label>
              <button className="btn-g press" style={{ flex: 1, padding: 12, opacity: reviewImgLoading ? 0.7 : 1 }} onClick={() => postExperienceReview(exp.id)} disabled={reviewImgLoading}>
                {reviewImgLoading ? t("revista_publicando", "Publicando...") : t("revista_publicar_resena", "Publicar reseña")}
              </button>
            </div>
          </div>}
          
          {expReviews.slice(0, showAllReviews ? expReviews.length : 3).map((r, i) => <div key={i} style={{ padding: "16px 0", borderBottom: `1px solid ${T.border}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <ReviewAvatar avatarUrl={r.avatar_url} userInit={r.user_init} userColor={r.user_color} />
                <div>
                  <div className="text-sm" style={{ fontWeight: 800, color: T.text }}>{r.user_name}</div>
                  <div className="text-xs" style={{ color: T.sub, marginTop: 2 }}>{new Date(r.created_at).toLocaleDateString(lang === 'en' ? 'en-US' : 'es-MX', { day: "numeric", month: "long" })}</div>
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
                <StarRow n={r.stars} size={14} />
                {(isAdmin || user?.id === r.user_id) && <button onClick={async () => { 
                  if(window.confirm(t("revista_confirm_eliminar_resena", "¿Eliminar esta reseña?"))){ 
                    try {
                      await sb.del("reviews", r.id); 
                      loadExperienceReviews(exp.id);
                      toast$(t("revista_resena_eliminada", "Reseña eliminada")); 
                    } catch (err) {
                      toast$(t("revista_error_eliminar_resena", "Error al eliminar la reseña."));
                    }
                  } 
                }} style={{ background: "none", border: "none", color: T.red, fontSize: 11, fontWeight: 700, cursor: "pointer", padding: 0 }}>{t("revista_eliminar", "Eliminar")}</button>}
              </div>
            </div>
            <p className="text-sm" style={{ color: T.text, lineHeight: 1.6, marginTop: 10, marginBottom: r.img_url ? 10 : 12 }}>{r.text}</p>
            {r.img_url && (
              <div style={{ marginBottom: 12, borderRadius: 12, overflow: "hidden", border: `1px solid ${T.border}`, width: "100%", maxWidth: 300, background: dark ? "rgba(255,255,255,0.05)" : "#f5f5f5" }}>
                <img src={getThumbUrl(r.img_url, 800, 800)} alt={t("revista_foto_resena", "Foto de la reseña")} loading="lazy" style={{ width: "100%", height: "auto", display: "block", maxHeight: 300, objectFit: "cover" }} />
              </div>
            )}
            <div style={{ display: "flex", gap: 10 }}>
              <button className="press" onClick={() => user ? toggleLikeReview(r) : setShowAuth(true)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "5px 12px", border: `1px solid ${r.liked_by?.includes(user?.id) ? "#000" : T.border}`, borderRadius: 16, background: r.liked_by?.includes(user?.id) ? "#000" : "transparent", fontSize: 13, fontWeight: 700, color: r.liked_by?.includes(user?.id) ? "#fff" : T.sub, cursor: "pointer", fontFamily: "inherit" }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill={r.liked_by?.includes(user?.id) ? "#fff" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"></path></svg> {t("revista_util", `Útil (${r.liked_by?.length || 0})`, {count: r.liked_by?.length || 0})}
              </button>
            </div>
          </div>)}
          
          {expReviews.length > 3 && (
            <button 
              className="press" 
              onClick={() => setShowAllReviews(!showAllReviews)} 
              style={{ width: "100%", padding: "14px", background: T.bg, border: `1px solid ${T.border}`, borderRadius: 12, fontSize: 14, fontWeight: 700, color: T.text, cursor: "pointer", marginTop: 16, fontFamily: "inherit" }}
            >
              {showAllReviews ? t("revista_mostrar_menos", "Mostrar menos") : t("revista_ver_todas_resenas", `Ver todas las reseñas (${expReviews.length})`, {count: expReviews.length})}
            </button>
          )}
        </div>

        {/* Disclaimer Legal */}
        <div style={{ marginTop: 20, paddingTop: 20, borderTop: `1px solid ${T.border}`, fontSize: 11, color: T.sub, lineHeight: 1.5, textAlign: "justify" }}>
          {t("revista_disclaimer", "CityMap muestra información proporcionada por nuestros socios. Los precios, itinerarios, horarios y actividades pueden modificarse sin previo aviso. El precio final se mostrará al momento de abrir el enlace de la reserva.")}
        </div>

        {/* Descarga la app: al pie del artículo, con las mismas
            insignias oficiales del pie (App Store / Google Play).
            Abajo del todo, después del disclaimer y de las reseñas.
            Con encabezado «Descarga la app» (misma clave i18n y
            estilo que el título del pie). */}
        <div style={{ padding: '24px 0 8px', display: 'flex', justifyContent: 'center' }}>
          <AppDownloadBadges title={t("menu_descarga_app", "Descarga la app")} titleColor={T.sub} />
        </div>

      </div>

      {/* Fullscreen Gallery Modal */}
      {fullGalleryIdx !== null && createPortal(
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 999999, background: "#000000", display: "flex", flexDirection: "column" }}>
          <div style={{ position: "absolute", top: 0, left: 0, right: 0, padding: "16px 20px", display: "flex", justifyContent: "flex-start", zIndex: 10 }}>
            <button aria-label={t("revista_cerrar_galeria", "Cerrar galería")} className="press" onClick={() => setFullGalleryIdx(null)} style={{ width: 44, height: 44, borderRadius: "50%", background: "rgba(255,255,255,0.15)", color: "#fff", border: "1px solid rgba(255,255,255,0.1)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", marginTop: 20 }}>
              <Icon name="x" size={24} color="#fff" />
            </button>
          </div>
          <div style={{ flex: 1, display: "flex", alignItems: "center", width: "100%" }}>
            <Suspense fallback={<div style={{ height: "100dvh", width: "100%", background: "#000" }} />}>
              <Gallery photos={galleryPhotos.map(u => ({ url: u }))} h="100dvh" fit="contain" bg="transparent" initialIndex={fullGalleryIdx} />
            </Suspense>
          </div>
        </div>, document.body
      )}

      {/* Hoja de la tarjeta para compartir el artículo */}
      {showShareSheet && (
        <ErrorBoundary autoRetry={false}>
          <Suspense fallback={null}>
            <ExperienceShareCardSheet
              experience={exp}
              onClose={() => setShowShareSheet(false)}
              onShareLink={handleShareLink}
            />
          </Suspense>
        </ErrorBoundary>
      )}
    </m.div>, document.body
  );
}
