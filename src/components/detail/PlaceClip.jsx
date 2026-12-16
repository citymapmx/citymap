import React, { useEffect, useRef, useState } from "react";
import { shouldAutoplayClip } from "../../lib/placeClip.js";

// Clip nativo de la sección «Conoce el lugar» (opción D, 15 dic 2026).
// Ligero a propósito: la foto va primero, el video no se descarga
// hasta que la sección entra en pantalla (preload="none" + src solo
// al verse), se pausa al salir de pantalla o cambiar de app, y en
// conexión lenta / ahorro de datos / menos movimiento se queda la
// foto hasta que la tocan. Tocar el clip lo pausa o lo reanuda.
export default function PlaceClip({ src, poster, label }) {
  const wrapRef = useRef(null);
  const videoRef = useRef(null);
  const manualPauseRef = useRef(false);
  const [load, setLoad] = useState(false);
  const [failed, setFailed] = useState(false);

  const autoplayOk = () => shouldAutoplayClip({
    saveData: Boolean(navigator.connection?.saveData),
    effectiveType: navigator.connection?.effectiveType || "",
    reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches,
  });

  useEffect(() => {
    const node = wrapRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setLoad(true);
      return undefined;
    }
    const io = new IntersectionObserver((entries) => {
      const visible = entries.some((e) => e.isIntersecting);
      const video = videoRef.current;
      if (visible) {
        if (autoplayOk()) {
          setLoad(true);
          if (!manualPauseRef.current) video?.play?.().catch(() => {});
        }
      } else {
        video?.pause?.();
      }
    }, { threshold: 0.35 });
    io.observe(node);
    const onVisibility = () => {
      if (document.hidden) videoRef.current?.pause?.();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    if (load && !manualPauseRef.current && autoplayOk()) {
      videoRef.current?.play?.().catch(() => {});
    }
    // autoplayOk lee el estado del navegador al momento; no es dep.
  }, [load]);

  const toggle = () => {
    const video = videoRef.current;
    if (!video || failed) return;
    if (!load) {
      manualPauseRef.current = false;
      setLoad(true);
      return;
    }
    if (video.paused) {
      manualPauseRef.current = false;
      video.play?.().catch(() => {});
    } else {
      manualPauseRef.current = true;
      video.pause?.();
    }
  };

  return (
    <div
      ref={wrapRef}
      onClick={toggle}
      role="button"
      aria-label={label}
      style={{ position: "relative", aspectRatio: "16 / 10", overflow: "hidden", borderRadius: 16, background: "#E4E4E7", cursor: "pointer" }}
    >
      {poster && (
        <img src={poster} alt="" loading="lazy" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
      )}
      {!failed && (
        <video
          ref={videoRef}
          src={load ? src : undefined}
          poster={poster || undefined}
          muted
          loop
          playsInline
          preload="none"
          onError={() => setFailed(true)}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      )}
    </div>
  );
}
