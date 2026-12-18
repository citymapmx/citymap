import { useState, useEffect, useLayoutEffect, useRef } from "react";
import Icon from "./ui/Icon.jsx";
import { getThumbUrl } from "../lib/utils.js";
import { prefersReducedMotion } from "../lib/smoothScroll.js";
import { useTranslation } from "../hooks/useTranslation.js";

// Galería de fotos de la ficha de negocio: una foto a la vez, con
// flechas, deslizamiento y miniaturas. Con `autoplay` (demo #13 de
// "15 animaciones para citymap", SOLO la galería del negocio — nunca
// la portada de evento, que normalmente tiene una sola foto), las fotos
// se cruzan con un fundido suave cada 3 s, con puntos indicadores.
// Cualquier toque manual (flecha, miniatura, punto o deslizamiento)
// pausa el automático 9 s (13 dic 2026, auditoría de animaciones,
// bajos: antes volvía a moverse a los 3 s de tocarla); después
// retoma su ritmo de 3 s. El automático nunca pelea con el usuario.
// Sin avance automático con prefers-reduced-motion ni mientras la
// pestaña está oculta. El botón «+ Ampliar» se quitó (16 nov 2026,
// Jonathan): la galería ya no amplía la foto.
const AUTOPLAY_MS = 3000;
const MANUAL_PAUSE_MS = 9000;
const CROSSFADE_MS = 600;

export default function Gallery({ photos, h = 320, fit = "cover", bg = "#111", initialIndex = 0, autoplay = false }) {
  const { t: translate } = useTranslation();
  const [i, setI] = useState(initialIndex);
  const [loadedUrl, setLoadedUrl] = useState(null);
  const [paused, setPaused] = useState(false);
  // Hasta cuándo cede el automático tras un toque manual (epoch ms).
  const [manualPauseUntil, setManualPauseUntil] = useState(0);
  // Foto saliente del fundido: queda debajo mientras la nueva entra.
  const [prevUrl, setPrevUrl] = useState(null);
  const shownRef = useRef(null);
  const thumbsRef = useRef(null);
  // Escala del embed de Instagram según el ancho real del visor
  // (ver geometría medida abajo): el contenido del reel mide
  // ~238 px dentro del iframe de 340, así que escala = ancho/238
  // lo hace llenar el visor como las fotos. 1,64 es el valor de
  // un iPhone de 390 px, para que el primer pintado ya nazca
  // cerca; ResizeObserver lo deja exacto en cada pantalla.
  const cropRef = useRef(null);
  const [embedScale, setEmbedScale] = useState(1.64);
  const isFullscreen = h === "100dvh";
  const reduceMotion = prefersReducedMotion();


  // Auto-scroll the selected thumbnail into view
  useEffect(() => {
    if (!thumbsRef.current) return;
    const thumb = thumbsRef.current.children[i];
    if (thumb) thumb.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, [i]);

  const raw = photos?.[i] || photos?.[0];
  const p = typeof raw === 'string' ? { url: raw } : raw;
  // Video de Instagram en la galería (17 dic 2026): cuenta como un
  // elemento más; su iframe oficial carga solo cuando el visor llega
  // a él (al tocar su celda o deslizar hasta él) y se desmonta al
  // pasar a una foto, así se pausa solo. Sin autoplay de galería
  // cuando hay video: no debe saltar a la foto a mitad del reel.
  const isVideo = p?.type === 'instagram' && Boolean(p?.embedUrl);
  // Mide el contenedor del recorte y escala el embed para que el
  // contenido del reel (~238 px internos) llene su ancho.
  useLayoutEffect(() => {
    if (!isVideo || !cropRef.current) return;
    const el = cropRef.current;
    const apply = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setEmbedScale(w / 238);
    };
    apply();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isVideo]);
  const loaded = isVideo || loadedUrl === p?.url;
  const total = photos?.length || 0;
  const markManual = () => setManualPauseUntil(Date.now() + MANUAL_PAUSE_MS);
  const prev = () => { markManual(); setI(x => (x - 1 + total) % total); };
  const next = () => { markManual(); setI(x => (x + 1) % total); };
  const goTo = (j) => { markManual(); setI(j); };

  // La foto que se va queda de fondo del fundido; se desmonta 650 ms
  // después de que la nueva terminó de cargar (el fundido dura 600 ms).
  const photoUrl = p?.url;
  useEffect(() => {
    const outgoing = shownRef.current;
    if (outgoing && photoUrl && outgoing !== photoUrl && !isVideo) setPrevUrl(outgoing);
    shownRef.current = photoUrl;
  }, [photoUrl]);
  useEffect(() => {
    if (!loaded || !prevUrl) return;
    const t = window.setTimeout(() => setPrevUrl(null), CROSSFADE_MS + 50);
    return () => window.clearTimeout(t);
  }, [loaded, prevUrl]);

  // Pausa el automático con la pestaña oculta (no avanza en segundo plano).
  useEffect(() => {
    if (!autoplay) return;
    const onVis = () => setPaused(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [autoplay]);

  // Avance automático cada 3 s. Depende de `i`: cada cambio de foto
  // reinicia el conteo; si el cambio fue manual, el siguiente avance
  // espera a que pase la pausa de 9 s desde el toque.
  const hasVideo = (photos || []).some(ph => ph?.type === 'instagram');
  const canAutoplay = autoplay && !hasVideo && total > 1 && !reduceMotion && !paused;
  useEffect(() => {
    if (!canAutoplay) return;
    const delay = Math.max(AUTOPLAY_MS, manualPauseUntil - Date.now());
    const t = window.setTimeout(() => setI(x => (x + 1) % total), delay);
    return () => window.clearTimeout(t);
  }, [canAutoplay, i, total, manualPauseUntil]);

  if (!p?.url && !isVideo) return (
    <div style={{ height: h, background: bg, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 12 }}>
      <Icon name="image" size={44} color="#283028" />
      <span style={{ fontSize: 13, color: "#8A9E96" }}>{translate('detalle_sin_fotografias', 'Sin fotografías')}</span>
    </div>
  );

  // Height minus thumbnail strip when fullscreen
  const mainH = isFullscreen && total > 1 ? "calc(100dvh - 90px)" : h;

  return (
    <div style={{ position: "relative", width: "100%", height: h, overflow: "hidden", background: bg, userSelect: "none", boxSizing: "border-box", display: "flex", flexDirection: "column" }}>
      {/* ── MAIN IMAGE ── */}
      <div style={{ position: "relative", flex: 1, overflow: "hidden", padding: isFullscreen ? "90px 0 0 0" : 0 }}>
        {/* Spinner Minimalista (solo en la primera carga: con fundido
            la foto anterior ya se ve detrás mientras carga la nueva) */}
        {!loaded && !prevUrl && p.url && (
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none", zIndex: 1 }}>
            <div style={{ width: 36, height: 36, borderRadius: "50%", border: "2px solid rgba(255,255,255,0.15)", borderTopColor: "#fff", animation: "spin 1s linear infinite" }} />
          </div>
        )}

        <div style={{ width: '100%', height: '100%', overflow: 'hidden', WebkitOverflowScrolling: 'touch', position: 'relative' }}>
        {/* Foto saliente del fundido: queda debajo mientras la nueva
            entra con opacidad 0 → 1 en 0,6 s. */}
        {prevUrl && (
          <img
            src={isFullscreen ? prevUrl : getThumbUrl(prevUrl, 1200, 1000, fit)}
            alt=""
            aria-hidden="true"
            style={{ position: "absolute", inset: 0, width: "100%", maxWidth: "none", height: "100%", objectFit: fit, objectPosition: "center", display: "block" }}
          />
        )}
        {isVideo ? (
          /* Recorte del marco de Instagram, geometría MEDIDA en
             las capturas del iPhone de Jonathan (17-18 dic 2026,
             reel de Donatella, 720x1280): el embed oficial NO
             pinta el video a 9:16 del ancho del iframe. Limita su
             área de video a ~338 px de alto con el iframe a 339 px
             de ancho (captura 12:03: video de y=137 a y=475 CSS,
             pie blanco de y=475 a y=656, ancho del embed 339),
             con el video contenido al centro (~238 px de ancho,
             barras negras laterales dentro del propio embed). Por
             eso los recortes anteriores fallaban: el contenedor
             9:16 medía 519-603 px de alto y el pie, que empieza a
             los 338 px, siempre caía DENTRO del área visible, sin
             importar cuánto se alargara el iframe (#814, #815 y
             #816; «sigue igual» tras #816). La salida es replicar
             la geometría medida y escalarla: iframe fijo de
             340x1100 px (mismo ancho y alto holgado de la captura,
             para que Instagram pinte igual), escalado con
             transform (no altera el layout interno) y desplazado
             hacia arriba el encabezado de 56 px ya escalado.
             #817 escaló 1,3x y el marco blanco desapareció
             («Excelente», captura Donatella), pero el video quedó
             de ~309 px con márgenes negros y Jonathan pidió la
             medida de las fotos. Ahora la escala se mide del
             ancho real del contenedor: escala = ancho / 238 (el
             contenido interno del reel), así el video llena todo
             el ancho del visor. El contenedor guarda la
             proporción del área de video medida (238 / 338), de
             modo que su alto es 338 x escala y el pie empieza
             justo en su borde inferior, fuera, a cualquier
             escala. En pantallas más bajas el ancho se limita
             por el alto disponible ((100dvh - 207px) x 238/338)
             para no encimarse con las miniaturas, y el pie sigue
             fuera. La reserva cubre el margen superior del visor
             (90 px), las miniaturas (88 px), los puntos y aire.
             Alineación con las fotos (capturas 18 dic, iPhone
             390x844): la foto empieza en y=179 CSS y el video
             empezaba en y=90, pegado arriba bajo el botón X,
             porque el contenedor subía con marginTop -84 sobre
             el margen superior de 90 px del visor. Sin ese
             desplazamiento negativo y con 5 px extra, el video
             empieza en y=179, a la misma altura que la foto, y
             termina en y=733, antes de las miniaturas (y=766).
             Cerrar, contador y flechas van encima (z 10),
             como sobre las fotos. */
          <div style={{ width: "100%", height: "100%", display: "flex", alignItems: isFullscreen ? "flex-start" : "center", justifyContent: "center", background: "#000" }}>
            <div ref={cropRef} data-testid="instagram-embed-crop" style={{ width: "min(100%, calc((100dvh - 207px) * 0.704))", maxHeight: "100%", aspectRatio: "238 / 338", overflow: "hidden", background: "#000", position: "relative", marginTop: isFullscreen ? 5 : 0, flexShrink: 0 }}>
              <iframe
                key={p.embedUrl}
                src={p.embedUrl}
                title={translate('detalle_video_instagram', 'Video de Instagram')}
                loading="lazy"
                scrolling="no"
                style={{ position: "absolute", left: "50%", top: Math.round(-56 * embedScale), width: 340, height: 1100, marginLeft: -170, transform: `scale(${embedScale})`, transformOrigin: "top center", border: "none", background: "#000", display: "block" }}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        ) : (
        <img
          key={p.url}
          src={isFullscreen ? p.url : getThumbUrl(p.url, 1200, 1000, fit)}
          alt={p.alt || p.label || translate('detalle_galeria_foto_de', 'Foto ${n} de la galería', { n: i + 1 })}
          loading="eager"
          onLoad={() => setLoadedUrl(p.url)}
          style={{ width: "100%", maxWidth: "none", height: "100%", objectFit: fit, objectPosition: "center", display: "block", position: prevUrl ? "relative" : "static", opacity: loaded ? 1 : 0, transition: "opacity 0.6s ease-out" }}
        />
        )}

        </div>

        {/* Counter */}
        {total > 1 && <div style={{ position: "absolute", top: isFullscreen ? 100 : 16, right: 16, background: "rgba(0,0,0,.52)", backdropFilter: "blur(8px)", borderRadius: 20, padding: "4px 12px", fontSize: 13, fontWeight: 700, color: "#fff", letterSpacing: .3, zIndex: 10 }}>{i + 1} / {total}</div>}
        {/* Arrows */}
        {total > 1 && <>
          <button type="button" aria-label={translate('detalle_galeria_foto_anterior', 'Foto anterior')} className="gallery-btn" onClick={prev} style={{ position: "absolute", left: 4, top: "50%", transform: "translateY(-50%)", background: "transparent", border: "none", width: 44, height: 44, cursor: "pointer", alignItems: "center", justifyContent: "center", zIndex: 10, filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.8))" }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ display: "block", margin: "auto" }}><path d="M15 18l-6-6 6-6" /></svg>
          </button>
          <button type="button" aria-label={translate('detalle_galeria_foto_siguiente', 'Foto siguiente')} className="gallery-btn" onClick={next} style={{ position: "absolute", right: 4, top: "50%", transform: "translateY(-50%)", background: "transparent", border: "none", width: 44, height: 44, cursor: "pointer", alignItems: "center", justifyContent: "center", zIndex: 10, filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.8))" }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ display: "block", margin: "auto" }}><path d="M9 18l6-6-6-6" /></svg>
          </button>
        </>}
        {/* Swipe */}
        {total > 1 && !isVideo && <div style={{ position: "absolute", inset: 0, zIndex: 5 }} onTouchStart={e => e.currentTarget._sx = e.touches[0].clientX} onTouchEnd={e => { const dx = e.changedTouches[0].clientX - (e.currentTarget._sx || 0); if (Math.abs(dx) > 40) { dx < 0 ? next() : prev(); } }} />}
        {/* Puntos indicadores (demo #13): la foto activa es la píldora
            ancha; tocar un punto salta a esa foto y reinicia el conteo. */}
        {total > 1 && (
          <div role="tablist" aria-label={translate('detalle_galeria_fotos', 'Fotos de la galería')} style={{ position: "absolute", left: "50%", bottom: 12, transform: "translateX(-50%)", display: "flex", gap: 6, zIndex: 10 }}>
            {photos.map((_, j) => (
              <button key={j} type="button" role="tab" aria-selected={j === i} aria-label={translate('detalle_galeria_foto_n_de_total', 'Foto ${n} de ${total}', { n: j + 1, total })} onClick={() => goTo(j)} style={{ width: j === i ? 16 : 6, height: 6, borderRadius: 3, border: "none", padding: 0, background: j === i ? "#fff" : "rgba(255,255,255,0.5)", cursor: "pointer", transition: "width 0.3s ease, background-color 0.3s ease" }} />
            ))}
          </div>
        )}
      </div>

      {/* ── THUMBNAIL STRIP ── */}
      {total > 1 && (
        <div
          ref={thumbsRef}
          // Desvanecido solo cuando las miniaturas desbordan: con 5 o
          // menos van centradas y no hay nada que deslizar.
          className={total > 5 ? "scroll-fade-x" : undefined}
          style={{
            display: "flex",
            justifyContent: total <= 5 ? "center" : "flex-start",
            gap: 6,
            padding: "8px 10px",
            overflowX: "auto",
            background: "rgba(0,0,0,0.75)",
            backdropFilter: "blur(16px)",
            flexShrink: 0,
            scrollbarWidth: "none",
            WebkitOverflowScrolling: "touch",
          }}
        >
          {photos.map((ph, j) => (
            <div
              key={j}
              onClick={() => goTo(j)}
              style={{
                flexShrink: 0,
                width: 72,
                height: 72,
                borderRadius: 8,
                overflow: "hidden",
                cursor: "pointer",
                border: j === i ? "2.5px solid #fff" : "2.5px solid transparent",
                opacity: j === i ? 1 : 0.75,
                transition: "border-color 0.2s ease, opacity 0.2s ease",
                background: "#222",
                position: "relative",
              }}
            >
              {(typeof ph === "string" ? ph : ph.url) && (
                <img
                  src={getThumbUrl(typeof ph === "string" ? ph : ph.url, 120, 120, "cover")}
                  alt=""
                  loading="lazy"
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
              )}
              {ph?.type === 'instagram' && (
                <span aria-hidden="true" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.3)", color: "#fff" }}>
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z" /></svg>
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
