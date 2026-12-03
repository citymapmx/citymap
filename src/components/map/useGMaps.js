import { useState, useEffect } from "react";
import { loadGoogleMapsScript } from "../../lib/googleMapsPreload.js";

// La ÚNICA implementación de useGMaps (S6, 2 dic 2026): la copia que
// vivía en GMap.jsx:46-66 era idéntica y ahora re-exporta esta. Los 8
// consumidores actuales llaman sin argumentos y se comportan como
// antes (cargar al montar, booleano). Solo DetailView pasa
// `{ enabled: false }` hasta que el usuario se acerca a las reseñas
// de Google, para no descargar los ~426 KB en cada ficha.
//
// `enabled` por defecto true. Desactivado, el efecto no inyecta nada y
// el hook devuelve el estado actual (true solo si el script ya estaba
// cargado por otro camino, p. ej. la precarga).
//
// useGMapsStatus distingue además «cargando» y «fallido», que la ficha
// necesita para el skeleton y el colapso silencioso. El fallo limpia
// el `#gms` (ver loadGoogleMapsScript), así que un reintento posterior
// — volver a acercar el centinela, o remontar el mapa — vuelve a
// inyectar el script en vez de devolver el elemento muerto.
export function useGMapsStatus({ enabled = true, retryKey = 0 } = {}) {
  const [status, setStatus] = useState(() =>
    (typeof window !== "undefined" && window.google?.maps) ? "ready" : "idle"
  );
  useEffect(() => {
    if (!enabled) return;
    if (typeof window !== "undefined" && window.google?.maps) {
      setStatus("ready");
      return;
    }
    let cancelled = false;
    setStatus("loading");
    loadGoogleMapsScript()
      .then(() => { if (!cancelled) setStatus("ready"); })
      .catch(() => { if (!cancelled) setStatus("failed"); });
    return () => { cancelled = true; };
    // retryKey: tras un fallo, la ficha lo sube al volver a acercar el
    // centinela y el efecto reintenta (el #gms fallido ya se quitó).
  }, [enabled, retryKey]);
  return { ok: status === "ready", loading: status === "loading", failed: status === "failed" };
}

export default function useGMaps(opts) {
  return useGMapsStatus(opts).ok;
}
