import { useState, memo } from "react";
import { m, AnimatePresence } from "framer-motion";
import Icon from "../ui/Icon.jsx";
import VerifiedBadge from "../ui/VerifiedBadge.jsx";
import SaveHeartButton from "../ui/SaveHeartButton.jsx";
import OptimizedImage from "../ui/OptimizedImage.jsx";
import { FONT_BIZ } from "../../lib/constants.js";
import { bizEmoji, formatPriceRange, isOpenNow, getScheduleStatus, getThumbUrl, getThumbSrcSet, SRCSET_THUMB, SRCSET_CARD, haptic, googleMapsDirectionsUrl } from "../../lib/utils.js";
import ProgressiveImage from "../ProgressiveImage.jsx";
import { useTranslation } from "../../hooks/useTranslation.js";
import { useDataStore } from "../../store/useDataStore.js";
import { Reveal } from "../ui/Reveal.jsx";
import { displayRating, formatReviewCount, shouldShowRating } from "../../lib/googleRatings.js";

// Aurora en las tarjetas de negocios, variante B (4 dic 2026, elección de
// Jonathan en la página de propuestas `propuestas-aurora-tarjetas-negocios`):
// los mismos 5 tonos verdes y azules de la aurora del fondo
// (CosmicBackground.jsx, alfas oscuros 0.30/0.26/0.20/0.22/0.20), en todo
// el fondo de la tarjeta compacta, FIJA (sin animación: sin keyframes, sin
// animation) y SOLO en modo oscuro; en claro la tarjeta queda exactamente
// igual. Tamaños y posiciones copiados de la maqueta B (tarjeta de ~358 px
// de ancho): la foto de 135 px tapa la aurora de su zona, así que el
// efecto se ve en el fondo del texto, sin tocar la foto. La mezcla más
// fuerte sobre el fondo oscuro #1F1F1F deja el texto #F4F4F5 con contraste
// ~7:1 (el test `aurora_tarjetas_negocios` lo fija); si un texto perdiera
// legibilidad, se ajusta el velo o el color del texto, nunca se baja la
// aurora.
const CARD_AURORA_B =
  "radial-gradient(220px 130px at 8% -20%, rgba(52, 211, 153, 0.3), transparent 70%), " +
  "radial-gradient(240px 150px at 95% -10%, rgba(56, 189, 248, 0.26), transparent 70%), " +
  "radial-gradient(200px 140px at 60% 125%, rgba(45, 212, 191, 0.2), transparent 70%), " +
  "radial-gradient(160px 120px at 105% 100%, rgba(52, 211, 153, 0.22), transparent 70%), " +
  "radial-gradient(170px 120px at -5% 110%, rgba(56, 189, 248, 0.2), transparent 70%)";

// Corazón de guardar con el diseño actual intacto (mismo botón 44x44,
// misma posición, tamaño y colores): SaveHeartButton añade el pop único
// + chispas + confeti solo al guardar; el "+1" de abajo se conserva.
// label: nombre accesible del botón (TARJ-R5, 7 dic 2026) — sin él el
// lector de pantalla no sabía qué hace el corazón.
const renderFavoriteButton = (isFav, onClick, showPlus, overlay = false, T, iconSize = null, label) => {
  return (
    <div style={{ position: "relative" }}>
      <SaveHeartButton
        isFav={isFav}
        onToggle={onClick}
        size={iconSize ?? (overlay ? 26 : 16)}
        overlay={overlay}
        T={T}
        ariaLabel={label}
        title={label}
      />
      <AnimatePresence>
        {showPlus && (
          <m.div 
            animate={{ opacity: 1, y: -30, scale: 1.2 }} 
            exit={{ opacity: 0 }} 
            transition={{ duration: 0.6, ease: "easeOut" }} 
            style={{ 
              position: "absolute", 
              top: 0, 
              left: 0, 
              right: 0, 
              pointerEvents: "none", 
              display: "flex", 
              justifyContent: "center", 
              color: "#FFFFFF", 
              fontWeight: 900, 
              fontSize: overlay ? 18 : 16, 
              textShadow: "0 2px 4px rgba(0,0,0,0.5)" 
            }}
          >
            +1
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const renderRatingRow = (b, realFavs, hideReviews, hideFavs, T, starStyle = {}, textStyle = {}, googleRatings = null) => {
  if (hideReviews) return null;
  // Con dato en caché (aunque vencido, decisión 13 dic 2026) se muestra
  // el conteo de Google con su G; si no hay, el conteo propio de
  // CityMap (displayRating decide). Sin ninguno, estrellas vacías.
  const disp = displayRating(b, googleRatings);
  // Rango de precios (28 nov 2026): «★ 4.7 (1,234) · $$». Solo si el
  // negocio trae un rango válido; sin price no se pinta nada.
  const priceLabel = formatPriceRange(b?.price);

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
      {shouldShowRating(disp) ? (
        <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
          <Icon name="star_f" size={14} color={textStyle.color || T.text} style={{ marginTop: -2, ...starStyle }} />
          <span style={{ fontSize: 12, fontWeight: 700, color: T.text, ...textStyle }}>
            {disp.rating != null
              ? disp.rating.toFixed(1)
              : "N/A"}
          </span>
          <span style={{ fontSize: 12, color: T.sub, fontWeight: 700, ...textStyle }}>({formatReviewCount(disp.count)})</span>
          {disp.source === "google" && (
            <img src="/googlelogo.svg" alt="Google" style={{ width: 12, height: 12, objectFit: "contain" }} />
          )}
          {/* Sin conteo del corazón (2 dic 2026, Jonathan, propuesta 4):
          casi ningún negocio tiene favoritos y el «♡ 1» se veía vacío;
          además su ancho empujaba la fila a dos líneas (SSAM/Xokol). El
          botón de guardar (corazón arriba a la derecha) no se toca. */}
          {priceLabel && (
            <>
              <span style={{ fontSize: 10, color: T.dark ? "#71717A" : T.border, margin: "0 2px" }}>·</span>
              <span style={{ fontSize: 12, fontWeight: 700, color: T.text, ...textStyle }}>{priceLabel}</span>
            </>
          )}
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: 1 }}>
          {[1,2,3,4,5].map(i => <Icon key={i} name="star" size={11} color={T.dark ? "#71717A" : T.border} />)}
          {priceLabel && (
            <>
              <span style={{ fontSize: 10, color: T.dark ? "#71717A" : T.border, margin: "0 2px" }}>·</span>
              <span style={{ fontSize: 12, fontWeight: 700, color: T.text, ...textStyle }}>{priceLabel}</span>
            </>
          )}
        </div>
      )}
    </div>
  );
};

// forceOpen: en las vistas previas de /negocios la tarjeta siempre
// muestra «Abierto» (15 nov 2026): el ejemplo usa el horario real y de
// noche o en domingo se veía «Cerrado» en rojo en una página de ventas.
// El dato (schedule) no se toca: solo cambia lo que pinta la vista previa.
const renderScheduleRow = (b, T, t, forceOpen = false) => {
  const status = getScheduleStatus(b, forceOpen ? true : isOpenNow(b), true);
  if (status.hidden) return null;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
      <span className={status.dot} style={{ width: 4, height: 4 }} />
      <span style={{ fontSize: 11, color: status.color, fontWeight: 600 }}>{t(status.text)}</span>
    </div>
  );
};

const renderNotesBlock = (stayTimeStr, note, onEditNote, T, t) => {
  if (!note && !stayTimeStr) return null;
  
  return (
    <div style={{ padding: "12px 14px", borderTop: `1px dashed ${T.border}`, background: "transparent", position: "relative", textAlign: "left", display: "flex", flexDirection: "column", gap: 10 }}>
      {stayTimeStr && (
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ fontSize: 14 }}>🕒</span>
          <span style={{ fontSize: 13, fontWeight: 700, color: T.text }}>
            {t("estancia", "Estancia")}: <span style={{ fontWeight: 500, color: T.sub }}>{stayTimeStr}</span>
          </span>
        </div>
      )}
      {note && (
        <div style={{ position: "relative" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
            <span style={{ fontSize: 14 }}>📝</span>
            <span style={{ fontSize: 12, fontWeight: 800, color: T.sub, textTransform: "uppercase", letterSpacing: "0.5px" }}>
              {t("nota", "Nota")}
            </span>
          </div>
          <p style={{ margin: 0, fontSize: 13, color: T.text, lineHeight: 1.5, whiteSpace: "pre-wrap", paddingRight: onEditNote ? 24 : 0 }}>
            {note}
          </p>
          {onEditNote && (
            <button 
              aria-label={t("card_editar_nota", "Editar nota")}
              onClick={(e) => { e.stopPropagation(); onEditNote(); }}
              style={{ position: "absolute", top: 0, right: 0, background: "transparent", border: "none", cursor: "pointer", padding: 4 }}
            >
              <Icon name="edit" size={14} color={T.sub} />
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default memo(function BusinessCard({
  variant = "compact", // "compact" | "destacado" | "featured"
  b,
  T,
  dark,
  isFav,
  toggleFav,
  onTap,
  distStr,
  realFavs = 0,
  hideReviews = false,
  hideSchedule = false,
  // forceOpen: la tarjeta muestra «Abierto» aunque el horario real diga
  // que está cerrado (solo para las vistas previas de /negocios).
  forceOpen = false,
  hideFavs = false,
  showDirections = false,
  note,
  onEditNote,
  stayTimeStr,
  rank,
  goWhatsApp,
  showStars = true,
  // reveal: fundido al entrar en pantalla (como tepicsonrie.mx,
  // 24 nov 2026). En false la tarjeta sale directa, sin fundido
  // (el slider automático, que ya desliza cada cambio).
  reveal = true,
  // revealInstant: ya entra en cascada; Reveal no suma otro fundido.
  revealInstant = false
}) {
  const thumb = b.photos?.[0] || (b.banner_url ? { url: b.banner_url } : null) || (b.logo_url ? { url: b.logo_url } : null);
  // Placeholder de color mientras carga la foto de la tarjeta
  // (hallazgo #7): antes se pedía además un thumb 20×20 al Render API
  // solo para el desenfoque; ahora el fondo de color hace de
  // placeholder y la foto aparece con fundido.
  const thumbPlaceholder = dark
    ? 'linear-gradient(135deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.03) 100%)'
    : 'linear-gradient(135deg, #EDEFF2 0%, #E2E6EB 100%)';
  const [showPlus, setShowPlus] = useState(false);
  const { t } = useTranslation();
  const googleRatings = useDataStore(s => s.googleRatings);
  // Fundido de entrada (Reveal fadeOnly): envuelve la raíz de cada
  // variante; solo opacity, así que no cambia el layout ni la altura
  // que Virtuoso mide. Con reveal={false} devuelve la tarjeta tal cual.
  // revealKey: la tarjeta ya vista no se desvanece de nuevo al
  // remontarse (Virtuoso recicla filas; 14 dic 2026, parpadeos).
  const wrapReveal = (node) => (reveal ? <Reveal fadeOnly revealKey={`${variant}:${b.id}`} instant={revealInstant}>{node}</Reveal> : node);

  const handleFav = (e) => {
    e.stopPropagation();
    haptic("light");
    if (!isFav) {
      setShowPlus(true);
      setTimeout(() => setShowPlus(false), 1000);
    }
    toggleFav(b.id, e);
  };

  // Nombre accesible del corazón (TARJ-R5, 7 dic 2026): «Guardar X» o
  // «Quitar X de favoritos», con el nombre del negocio.
  const favLabel = isFav
    ? t("card_quitar_negocio", "Quitar ${name} de favoritos", { name: b.name })
    : t("card_guardar_negocio", "Guardar ${name}", { name: b.name });

  // Accesibilidad (TARJ-R5, 7 dic 2026): la tarjeta es un botón para
  // teclado — Enter/Espacio la abren igual que el toque. Si el foco está
  // en un botón interior (el corazón), ese botón gestiona su propia tecla
  // y la tarjeta no hace nada (sin el guarda se abriría dos veces).
  const handleCardKeyDown = (e) => {
    if (!onTap) return;
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      haptic("light");
      onTap(b);
    }
  };
  // Solo cuando la tarjeta es tocable: sin onTap no es un botón y no
  // lleva role ni tabIndex. El anillo de foco visible lo da la regla
  // global de App.css (:focus-visible sobre [tabindex] y button).
  const cardA11y = onTap
    ? { role: "button", tabIndex: 0, onKeyDown: handleCardKeyDown }
    : {};

  // Subcategoría bajo el nombre (TARJ-R1, 7 dic 2026): una línea con el
  // primer valor de subcategory («Mariscos», «Hotel»); sin subcategory
  // no se pinta nada, nunca una línea vacía.
  // Anclada a la izquierda (8 dic 2026, Jonathan): #root lleva
  // text-align: center (index.css) y la línea lo heredaba, así que en
  // featured la categoría («Sushi») salía centrada bajo un nombre que
  // va a la izquierda. El textAlign explícito aquí la ancla al inicio
  // del nombre en las 3 variantes; ninguna llamada lo sobrescribe.
  const renderSubcategoryLine = (style = {}) => {
    const raw = typeof b?.subcategory === "string" ? b.subcategory.split(/[,/•|]/)[0].trim() : "";
    if (!raw) return null;
    return (
      <div style={{ fontSize: 12, color: T.sub, lineHeight: 1.3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", textAlign: "left", ...style }}>{raw}</div>
    );
  };

  // 1. CUSTOM PLACE CARD (Only applicable for compact view / itinerary popup)
  if (b._isCustom) {
    return wrapReveal(
      <m.div 
        transition={{ duration: 0.3, ease: "easeOut" }}
        className={onTap ? "press" : ""} 
        onClick={onTap ? () => { haptic("light"); onTap(b); } : undefined} 
        {...cardA11y}
        style={{ 
          background: T.white, 
          borderRadius: 16, 
          overflow: "hidden", 
          boxShadow: T.shadow, 
          display: "flex", 
          flexDirection: "column", 
          position: "relative", 
          border: `1px solid ${T.border}`, 
          padding: "14px", 
          cursor: onTap ? "pointer" : "default" 
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", textAlign: "left", width: "100%" }}>
          <h3 style={{ fontFamily: FONT_BIZ, margin: 0, fontSize: 15, fontWeight: 800, color: T.text, lineHeight: 1.2, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", textOverflow: "ellipsis", width: "100%" }}>{b.name}</h3>
          {b.address && <p style={{ margin: 0, fontSize: 12, color: T.sub, marginTop: 4, lineHeight: 1.3, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", textOverflow: "ellipsis", width: "100%" }}>{b.address}</p>}
        </div>
        {showDirections && (
          <button 
            onClick={(e) => {
              e.stopPropagation();
              // Misma regla que goDir (App.jsx): con coordenadas va
              // lat,lng; sin ellas, dirección+nombre. Antes se armaba la
              // URL a mano con ${b.lat},${b.lng} y un lugar sin
              // coordenadas abría Google Maps con undefined,undefined
              // (PERFIL-E4, 4 dic 2026).
              const dirUrl = googleMapsDirectionsUrl(b);
              if (dirUrl) window.open(dirUrl, '_blank');
            }}
            style={{ marginTop: 14, width: "100%", background: "transparent", color: T.sub, border: `1px solid ${T.border}`, borderRadius: 10, padding: "8px 0", fontSize: 13, fontWeight: 700, cursor: "pointer", display: "flex", justifyContent: "center", alignItems: "center", gap: 6 }}
          >
            {t("abrir_maps", "Abrir ubicación en Maps")}
          </button>
        )}
        {renderNotesBlock(stayTimeStr, note, onEditNote, T, t)}
      </m.div>
    );
  }

  // 2. COMPACT LAYOUT (Horizontal list card)
  if (variant === "compact") {
    const schedHidden = getScheduleStatus(b, forceOpen ? true : isOpenNow(b), true).hidden;
    return wrapReveal(
      <m.div 
        transition={{ duration: 0.3, ease: "easeOut" }}
        whileHover={onTap ? "hover" : undefined} 
        whileTap={onTap ? { scale: 0.96 } : undefined} 
        className={onTap ? "press" : ""} 
        onClick={onTap ? () => { haptic("light"); onTap(b); } : undefined} 
        {...cardA11y}
        style={{ 
          background: T.white, 
          // Aurora variante B (4 dic 2026): solo en oscuro, solo en la
          // variante compacta. backgroundImage se pinta SOBRE el color de
          // fondo; en claro es undefined y la tarjeta queda idéntica.
          backgroundImage: dark ? CARD_AURORA_B : undefined,
          borderRadius: 16, 
          overflow: "hidden", 
          boxShadow: T.shadow, 
          display: "flex", 
          flexDirection: "column", 
          position: "relative", 
          border: `1px solid ${dark ? "#52525B" : T.border}`, 
          minHeight: 100, 
          cursor: onTap ? "pointer" : "default",
          // Sin content-visibility: la lista ya virtualiza con Virtuoso
          // (las filas fuera de vista se desmontan) y con
          // content-visibility: auto el navegador además dejaba de pintar
          // las tarjetas montadas fuera de vista: al volver a subir se
          // volvían a pintar desde cero y se veían borrar y cargar de
          // nuevo. Las tarjetas montadas siempre se pintan.
        }} 
        variants={{ hover: { y: -3, boxShadow: "0 12px 30px rgba(0, 0, 0, 0.1)" } }} 
        transition={{ duration: 0.3, ease: "easeOut" }}
      >
        <div style={{ display: "flex", alignItems: "stretch", flex: 1, position: "relative" }}>
          {/* Thumbnail */}
          <div style={{ width: 135, flexShrink: 0, position: "relative", background: T.border, overflow: "hidden", borderRadius: 12 }}>
            {thumb?.url
              ? <ProgressiveImage 
                  variants={{ hover: { scale: 1.08 } }} 
                  transition={{ duration: 0.4, ease: "easeOut" }} 
                  src={getThumbUrl(thumb.url, 300, 300)} 
                  placeholder={thumbPlaceholder}
                  srcSet={getThumbSrcSet(thumb.url, SRCSET_THUMB, 400)}
                  sizes="135px"
                  alt={b.name} 
                  style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "center", display: "block" }} 
                />
              : <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 32, background: dark ? "rgba(255,255,255,0.05)" : "#F3F4F6" }}>{bizEmoji(b) || "🏪"}</div>
            }
          </div>

          <div style={{ flex: 1, padding: "12px 14px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 4, textAlign: "left" }}>
            <h3 style={{ fontFamily: FONT_BIZ, fontSize: 15, color: T.text, lineHeight: 1.25, fontWeight: 700, letterSpacing: 0, marginBottom: 0, paddingRight: !hideFavs ? 44 : 0, overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", flexShrink: 0, textAlign: "left" }}>
              {b.name}
              {(["destacado", "premium", "elite", "fideliza", "pro"].includes(b.plan)) && (
                <VerifiedBadge size={18} label={t("card_verificado", "Verificado")} style={{ marginLeft: 6 }} />
              )}
            </h3>
            {renderSubcategoryLine()}
            
            {/* Fila de estado: envuelve en vez de recortar. En columnas
            angostas (como la cuadrícula de planes) la calificación + el
            horario no caben en una línea y con nowrap + overflow hidden
            «Cerrado» se partía a media letra («• Cerrad»). Con wrap, el
            horario baja entero a la siguiente línea; en su sección (los
            listados, a lo ancho) cabe todo y no cambia nada. Sin medidas
            fijas: se ajusta al ancho que tenga la tarjeta. */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4, flexWrap: "wrap", overflow: "hidden" }}>
              {renderRatingRow(b, 0, hideReviews, hideFavs, T, {}, { fontSize: 11 }, googleRatings)}
              {!hideSchedule && !schedHidden && (
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  {!hideReviews && <span style={{ fontSize: 10, color: dark ? "#71717A" : T.border, margin: "0 2px", flexShrink: 0 }}>·</span>}
                  {renderScheduleRow(b, T, t, forceOpen)}
                </div>
              )}
            </div>

            {showDirections && (
              <div style={{ marginTop: 8 }}>
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    // Misma regla que goDir (ver arriba, PERFIL-E4).
                    const dirUrl = googleMapsDirectionsUrl(b);
                    if (dirUrl) window.open(dirUrl, '_blank');
                  }}
                  style={{ background: T.bg, color: T.text, border: `1px solid ${T.border}`, borderRadius: 8, padding: "6px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}
                >
                  <Icon name="map" size={14} /> {t("como_llegar", "Cómo llegar")}
                </button>
              </div>
            )}
          </div>
        </div>

        {renderNotesBlock(stayTimeStr, note, onEditNote, T, t)}

        {/* Fav button */}
        {!hideFavs && (
          <div style={{ position: "absolute", top: 8, right: 8, zIndex: 10, width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center" }}>
            {renderFavoriteButton(isFav, handleFav, showPlus, true, T, 16, favLabel)}
          </div>
        )}
      </m.div>
    );
  }

  // 3. DESTACADO LAYOUT (Grid card with top banner)
  if (variant === "destacado") {
    return wrapReveal(
      <m.div 
        transition={{ duration: 0.3, ease: "easeOut" }}
        whileHover={onTap ? "hover" : undefined} 
        whileTap={onTap ? { scale: 0.96 } : undefined} 
        className={onTap ? "press" : ""} 
        onClick={onTap ? () => { haptic("light"); onTap(b); } : undefined} 
        {...cardA11y}
        style={{ 
          background: T.white, 
          borderRadius: 16, 
          overflow: "hidden", 
          boxShadow: T.shadow, 
          display: "flex", 
          flexDirection: "column", 
          position: "relative", 
          border: `1.5px solid ${T.green}40`,
          // Sin content-visibility: ver el comentario en la variante
          // compacta — con Virtuoso virtualizando, solo hacía que las
          // tarjetas montadas se volvieran a pintar al volver a subir.
        }} 
        variants={{ hover: { y: -4, boxShadow: "0 16px 40px rgba(0, 0, 0, 0.12)" } }} 
        transition={{ duration: 0.3, ease: "easeOut" }}
      >
        {/* Top Banner */}
        <div style={{ height: thumb?.url ? 120 : 48, position: "relative", background: "transparent" }}>
          {thumb?.url
            ? <ProgressiveImage 
                variants={{ hover: { scale: 1.08 } }} 
                transition={{ duration: 0.4, ease: "easeOut" }} 
                src={getThumbUrl(thumb.url, 600, 400)} 
                placeholder={thumbPlaceholder}
                srcSet={getThumbSrcSet(thumb.url, SRCSET_CARD, 533)}
                sizes="(max-width: 640px) 350px, 400px"
                alt={b.name} 
                style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center", display: "block" }} 
              />
            : null
          }
          
          {/* Heart overlaid on top banner */}
          <div style={{ position: "absolute", top: 10, right: 10, zIndex: 10 }}>
            {renderFavoriteButton(isFav, handleFav, showPlus, true, T, null, favLabel)}
          </div>
        </div>

        {/* Content */}
        <div style={{ padding: "12px 14px", position: "relative" }}>
          <h3 style={{ fontFamily: FONT_BIZ, fontSize: 18, color: T.text, lineHeight: 1.2, fontWeight: 800, marginBottom: 8, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{b.name}</span>
            {(["destacado", "premium", "elite", "fideliza", "pro"].includes(b.plan)) && (
              <VerifiedBadge size={18} label={t("card_verificado", "Verificado")} style={{ marginLeft: 6 }} />
            )}
          </h3>
          {renderSubcategoryLine({ textAlign: "left" })}
          
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {renderRatingRow(b, realFavs, hideReviews, hideFavs, T, { width: 16, height: 16 }, { fontSize: 13 }, googleRatings)}
              
              <span style={{ fontSize: 10, color: dark ? "#71717A" : T.border }}>·</span>
              {renderScheduleRow(b, T, t, forceOpen)}
            </div>
            
            {distStr && <div style={{ fontSize: 11, fontWeight: 600, color: T.sub }}>{distStr}</div>}
          </div>
        </div>
      </m.div>
    );
  }

  // 4. FEATURED LAYOUT (Promotional dark style with social and rank overlays)
  if (variant === "featured") {
    const scheduleRow = renderScheduleRow(b, T, t, forceOpen);
    return wrapReveal(
      <m.div 
        transition={{ duration: 0.3, ease: "easeOut" }}
        whileHover={onTap ? "hover" : undefined} 
        whileTap={onTap ? { scale: 0.96 } : undefined} 
        className={onTap ? "press" : ""} 
        onClick={onTap ? () => { haptic("light"); onTap(b); } : undefined} 
        {...cardA11y}
        style={{ 
          borderRadius: 18, 
          overflow: "hidden", 
          background: "transparent", 
          position: "relative", 
          display: "flex", 
          flexDirection: "column", 
          border: `1.5px solid ${T.border}`, 
          boxShadow: T.shadow,
          // Sin content-visibility: ver el comentario en la variante
          // compacta — con Virtuoso virtualizando, solo hacía que las
          // tarjetas montadas se volvieran a pintar al volver a subir.
        }} 
        variants={{ hover: { y: -4, boxShadow: T.shadowLg } }} 
        transition={{ duration: 0.3, ease: "easeOut" }}
      >
        <div style={{ position: "relative", height: 190, overflow: "hidden", background: "transparent" }}>
          {thumb?.url
           ? <ProgressiveImage 
                variants={{ hover: { scale: 1.08 } }} 
                transition={{ duration: 0.4, ease: "easeOut" }} 
                src={getThumbUrl(thumb.url, 800, 600)} 
                placeholder={thumbPlaceholder}
                srcSet={getThumbSrcSet(thumb.url, SRCSET_CARD, 600)}
                sizes="(max-width: 640px) 100vw, 800px"
                alt={b.name} 
                style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center", display: "block" }} 
              />
            : <div style={{ height: "100%", background: dark ? "rgba(255,255,255,0.05)" : "#F3F4F6", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 44 }}>{bizEmoji(b) || "🏪"}</div>
          }
          {/* Bottom dark gradient for text readability (focalized only on bottom text area) */}
          <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "48%", background: "linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.4) 45%, rgba(0,0,0,0) 100%)", pointerEvents: "none" }} />
          
          {/* Podium Badge */}
          {rank && (
            <div style={{ position: "absolute", top: 12, left: 12, width: 36, height: 36, borderRadius: "50%", background: "rgba(0,0,0,0.4)", backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)", border: "1px solid rgba(255,255,255,0.15)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 10, boxShadow: "0 4px 12px rgba(0,0,0,0.3)" }}>
              <span style={{ fontFamily: "var(--heading)", fontSize: 18, color: rank === 1 ? "#FDE047" : rank === 2 ? "#E5E7EB" : rank === 3 ? "#FDBA74" : "#FFFFFF" }}>{rank}</span>
            </div>
          )}

          {/* Premium Logo (Top Left) */}
          {b.logo_url && (["premium", "elite", "fideliza", "pro", "destacado"].includes(b.plan)) && (
            <div style={{ position: "absolute", top: 12, left: rank ? 56 : 12, width: 76, height: 76, borderRadius: "50%", background: dark ? "rgba(15, 23, 42, 0.4)" : "rgba(255, 255, 255, 0.5)", border: "2px solid #FFFFFF", zIndex: 10, boxShadow: "0 4px 12px rgba(0,0,0,0.3)", boxSizing: "border-box", overflow: "hidden" }}>
              <OptimizedImage src={b.logo_url} widthRequest={200} heightRequest={200} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%", display: "block", backgroundColor: "transparent" }} alt="logo" />
            </div>
          )}

          {/* Top right actions (Fav only) */}
          <div style={{ position: "absolute", top: 12, right: 12, zIndex: 10 }}>
            {renderFavoriteButton(isFav, handleFav, showPlus, true, T, null, favLabel)}
          </div>

          {/* Text overlay bottom */}
          <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, padding: "30px 14px 4px", display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
            {/* El nombre puede tomar 2 líneas (mismo patrón que la variante
            compacta): con una sola línea y elipsis, «Four Seasons Resort
            Punta Mita» se leía «Four Seasons Resor…». */}
            <h3 style={{ fontFamily: FONT_BIZ, fontSize: 22, color: "#fff", lineHeight: 1.15, fontWeight: 800, letterSpacing: 0, marginBottom: 2, textShadow: "0 2px 4px rgba(0,0,0,0.5)", paddingRight: 8, display: "flex", alignItems: "center" }}>
              <span style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{b.name}</span>
              {(["destacado", "premium", "elite", "fideliza", "pro"].includes(b.plan)) && (
                <VerifiedBadge size={18} label={t("card_verificado", "Verificado")} style={{ marginLeft: 6, filter: "drop-shadow(0px 1px 2px rgba(0,0,0,0.5))" }} />
              )}
            </h3>
            {renderSubcategoryLine({ color: "rgba(255,255,255,0.75)", textShadow: "0 1px 2px rgba(0,0,0,0.8)", marginBottom: 4, textAlign: "left" })}
            
            {/* Fila inferior (15 nov 2026, distancia 22 nov 2026): con
            envoltura. En tarjetas angostas (4 columnas en escritorio) la
            calificación + Abierto + los 3 botones de redes + la distancia
            no cabían en una línea y la foto recortaba los iconos y el
            «1.6 km» por la derecha. Los botones bajan a una segunda línea
            solo cuando hace falta; la distancia va pegada al horario
            («Abierto · 11.0km») y baja con él, nunca sola (SSAM). */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", rowGap: 6 }}>
              {/* La calificación también envuelve (15 nov 2026): en Four
              Seasons la línea «★ 4.8 (3,766) · 45 · Abierto» se pasaba
              ~7 px y la «o» quedaba recortada aunque los iconos ya
              bajaran a la segunda línea. El horario baja con su «·» a
              la siguiente línea solo cuando hace falta. */}
              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", rowGap: 2 }}>
                {showStars ? (
                  renderRatingRow(
                    b, 
                    realFavs, 
                    hideReviews, 
                    hideFavs, 
                    T, 
                    { filter: "brightness(0) invert(1) drop-shadow(0px 1px 2px rgba(0,0,0,0.5))" }, 
                    { color: "#fff", textShadow: "0 1px 2px rgba(0,0,0,0.8)" },
                    googleRatings
                  )
                ) : (
                  // Sin conteo del corazón (2 dic 2026, propuesta 4): si hay
                  // favoritos no se pinta nada; sin favoritos queda la
                  // invitación «Sé el primero en apoyar».
                  realFavs > 0 ? null : (
                     <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                       <span style={{ fontSize: 13, opacity: 0.4 }}>🤍</span>
                       <span style={{ fontSize: 11, color: "rgba(255,255,255,.6)", fontStyle: "italic", fontWeight: 500 }}>{t("primer_apoyo", "Sé el primero en apoyar")}</span>
                     </div>
                  )
                )}

                {/* Distancia pegada al horario: «Abierto · 11.0km» nunca
                se separa — antes la distancia era el último hijo de la
                fila y con 3 botones de redes caía sola a la segunda línea
                (SSAM). El bloque baja entero si la línea no cabe; si no
                hay horario, la distancia queda sola con su «·». */}
                {(scheduleRow || distStr) && (
                  <span style={{ display: "flex", alignItems: "center", gap: 6, whiteSpace: "nowrap", flexShrink: 0 }}>
                    {scheduleRow && (
                      <>
                        <span style={{ fontSize: 10, color: "rgba(255,255,255,.4)" }}>·</span>
                        {scheduleRow}
                      </>
                    )}
                    {distStr && (
                      <>
                        <span style={{ fontSize: 10, color: "rgba(255,255,255,.4)" }}>·</span>
                        <span style={{ fontSize: 11, color: "rgba(255,255,255,0.7)", fontWeight: 600 }}>{distStr}</span>
                      </>
                    )}
                  </span>
                )}
              </div>
              
              <div style={{ display: "flex", alignItems: "center", gap: 4, marginLeft: "auto" }}>
                {b.whatsapp && (
                  <button aria-label={t("card_contactar_whatsapp", "Contactar por WhatsApp")} onClick={(e) => { e.stopPropagation(); goWhatsApp && goWhatsApp(b, e); }} style={{ width: 36, height: 36, borderRadius: "50%", background: "transparent", border: "none", padding: 6, cursor: "pointer", transition: "transform 0.2s", display: "flex", alignItems: "center", justifyContent: "center" }} onMouseEnter={e => e.currentTarget.style.transform = "scale(1.1)"} onMouseLeave={e => e.currentTarget.style.transform = "scale(1)"}>
                    <img src="/whatsapp.svg" alt="WhatsApp" width={24} height={24} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "contain", filter: "drop-shadow(0 2px 8px rgba(0,0,0,0.4))" }} />
                  </button>
                )}
                {/* Solo WhatsApp en la tarjeta (2 dic 2026, Jonathan,
                propuesta 4): Instagram, Facebook y YouTube salen de la
                tarjeta — con los 3 iconos la fila no cabía en una línea
                (SSAM/Xokol). La ficha del negocio conserva sus enlaces. */}
              </div>
            </div>
          </div>
        </div>
      </m.div>
    );
  }

  return null;
});
