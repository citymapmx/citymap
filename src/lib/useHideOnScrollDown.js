// Ocultar algo al BAJAR y mostrarlo al SUBIR (29 nov 2026, Jonathan:
// «Al bajar quiero que se oculte las categorías»). Por DIRECCIÓN del
// scroll, no por estar bajado: si el usuario sube un poco, reaparece.
// Arriba del todo siempre visible. Mismo patrón que el `scrolled` de
// App.jsx (window.scrollY, listener pasivo). El umbral evita que un
// meneo de pocos píxeles prenda y apague el estado a cada rato.
import { useState, useEffect, useRef } from "react";

export function useHideOnScrollDown(threshold = 80) {
  const [hidden, setHidden] = useState(false);
  const lastYRef = useRef(0);
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const lastY = lastYRef.current;
      lastYRef.current = y;
      if (y <= threshold) {
        setHidden((h) => (h ? false : h));
        return;
      }
      if (y > lastY + 4) setHidden((h) => (h ? h : true));
      else if (y < lastY - 4) setHidden((h) => (h ? false : h));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [threshold]);
  return hidden;
}
