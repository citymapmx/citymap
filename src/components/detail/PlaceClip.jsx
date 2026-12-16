import React, { useEffect, useRef, useState } from "react";
import { shouldAutoplayClip } from "../../lib/placeClip.js";

// Clip nativo en el ENCABEZADO de la ficha (opción A, 15 dic 2026:
// Jonathan cambió la sección «Conoce el lugar» de la #782 por el
// encabezado con autoplay al iniciar). Ocupa el mismo espacio de la
// foto grande (ancho completo × 300 px, object-fit cover) con la foto
// real de respaldo debajo como poster/fallback: si el clip no carga,
// falla o el navegador rechaza el autoplay, se queda la foto sin
// error visible. Arranca solo al abrir la ficha (muted + playsInline
// + autoplay, sin esperar IntersectionObserver porque el encabezado
// ya está visible), en repetición y sin controles. Se pausa cuando
// el encabezado sale de pantalla al bajar, al cambiar de app
// (visibilitychange) y al salir de la ficha (desmontaje); reanuda al
// volver a verse si estaba reproduciendo. Tocar el encabezado
// pausa/reanuda; los botones encima (atrás, corazón, compartir) son
// hermanos con z-index mayor y no disparan la pausa. En conexión
// lenta (2g), ahorro de datos o menos movimiento NO hay autoplay ni
// descarga: foto de respaldo y el clip solo al tocar (distintivo
// «Clip» visible mientras está pausado).
export default function PlaceClip({ src, poster, posterSrcSet, posterSizes, playLabel, pauseLabel }) {
  const wrapRef = useRef(null);
  const videoRef = useRef(null);
  const [autoplayAllowed] = useState(() => typeof window !== "undefined" && shouldAutoplayClip({
    saveData: Boolean(window.navigator?.connection?.saveData),
    effectiveType: window.navigator?.connection?.effectiveType || "",
    reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches,
  }));
  // Intención de reproducción: arranca en autoplay si se permite, el
  // toque manual la apaga/enciende y las pausas automáticas (scroll,
  // cambio de app) no la borran, para poder reanudar al volver.
  const wantPlayRef = useRef(autoplayAllowed);
  const intersectingRef = useRef(true);
  const [load, setLoad] = useState(autoplayAllowed);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);

  const tryPlay = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    // Si el navegador rechaza el autoplay, la promesa se descarta y
    // la foto de respaldo sigue visible (el video va transparente
    // hasta el primer frame en reproducción).
    video.play?.().catch(() => {});
  };

  useEffect(() => {
    if (load && wantPlayRef.current) tryPlay();
  }, [load]);

  useEffect(() => {
    const node = wrapRef.current;
    let io;
    if (node && typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver((entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        intersectingRef.current = visible;
        if (visible) {
          if (wantPlayRef.current) tryPlay();
        } else {
          videoRef.current?.pause?.();
        }
      }, { threshold: 0.2 });
      io.observe(node);
    }
    const onVisibility = () => {
      if (document.hidden) {
        videoRef.current?.pause?.();
      } else if (wantPlayRef.current && intersectingRef.current) {
        tryPlay();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      videoRef.current?.pause?.();
    };
  }, []);

  const toggle = () => {
    const video = videoRef.current;
    if (failed) return;
    if (!load) {
      wantPlayRef.current = true;
      setLoad(true);
      return;
    }
    if (!video) return;
    if (video.paused) {
      wantPlayRef.current = true;
      tryPlay();
    } else {
      wantPlayRef.current = false;
      video.pause?.();
    }
  };

  const posterImg = poster ? (
    <img
      src={poster}
      srcSet={posterSrcSet}
      sizes={posterSizes}
      decoding="async"
      alt=""
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", backgroundColor: "transparent" }}
    />
  ) : null;

  if (failed) {
    return <div style={{ position: "absolute", inset: 0 }}>{posterImg}</div>;
  }

  return (
    <button
      type="button"
      ref={wrapRef}
      onClick={toggle}
      aria-label={playing ? pauseLabel : playLabel}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", padding: 0, border: "none", background: "transparent", cursor: "pointer", display: "block", overflow: "hidden" }}
    >
      {posterImg}
      <video
        ref={(node) => {
          videoRef.current = node;
          if (node) node.muted = true;
        }}
        src={load ? src : undefined}
        poster={poster || undefined}
        autoPlay={autoplayAllowed}
        muted
        loop
        playsInline
        preload={autoplayAllowed ? "auto" : "none"}
        disablePictureInPicture
        onPlaying={() => { setStarted(true); setPlaying(true); }}
        onPause={() => setPlaying(false)}
        onError={() => { setFailed(true); setPlaying(false); }}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block", opacity: started ? 1 : 0, transition: "opacity 0.3s ease" }}
      />
      {!playing && (
        <span
          aria-hidden="true"
          style={{ position: "absolute", right: 12, bottom: 30, display: "inline-flex", alignItems: "center", gap: 5, background: "rgba(24,24,27,0.85)", color: "#fff", fontSize: 11, fontWeight: 700, padding: "5px 9px", borderRadius: 999, pointerEvents: "none" }}
        >
          <svg width="8" height="10" viewBox="0 0 8 10" fill="currentColor" aria-hidden="true"><path d="M0 0 L8 5 L0 10 Z" /></svg>
          Clip
        </span>
      )}
    </button>
  );
}
