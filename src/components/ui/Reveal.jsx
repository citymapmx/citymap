import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "../../hooks/useCountUp.js";

// Aparición al bajar (textos de /negocios, nov 2026): fundido + subida
// suave cuando el elemento entra en pantalla, una sola vez.
//
// Con fadeOnly (tarjetas de negocio, 24 nov 2026, como el fundido de
// tepicsonrie.mx/noche.html que le gustó a Jonathan): solo opacidad,
// ~0.8 s, sin subir ni crecer. La clase `reveal-fade` vive en
// index.css, junto a cascade-in.
//
// Solo transform/opacity: el texto ocupa su espacio final desde el
// primer render, así que no mueve el diseño ni cambia el CLS. El
// easing y la duración son los de la cascada del #138 (Animista
// fade-in-bottom), con una subida más corta (14 px) para texto.
//
// El estado oculto lo pone SOLO el JS (la clase `reveal` que añade este
// componente), nunca el CSS base: sin JS el texto se sigue viendo. En el
// primer render el elemento ya sale oculto, así que no hay flash del
// texto visible antes de animar. Con prefers-reduced-motion —o sin
// IntersectionObserver— empieza visible, sin animar.
//
// Tarjeta ya vista no se desvanece de nuevo (14 dic 2026, parpadeos):
// la lista de categoría es Virtuoso y desmonta las filas lejanas; al
// volver a subir, la tarjeta se remontaba y Reveal arrancaba otra vez
// en opacidad 0 con su fundido de 0,8 s — la sección parpadeaba al
// hacer scroll. Con revealKey (id de la tarjeta) se recuerda qué ya
// se reveló en esta sesión y el remontaje pinta directo en opaco. La
// primera vez el fundido es el de siempre. El registro se topa para
// no crecer sin fin en sesiones largas.
const revealedKeys = new Set();
const REVEALED_KEYS_MAX = 600;

function rememberRevealed(key) {
  if (!key) return;
  revealedKeys.add(key);
  if (revealedKeys.size > REVEALED_KEYS_MAX) {
    revealedKeys.delete(revealedKeys.values().next().value);
  }
}

// instant: la tarjeta ya entra con otra animación (la cascada del
// lote inicial); Reveal no suma su fundido encima. Doble animación =
// parpadeo al entrar a la categoría (14 dic 2026, captura de
// Restaurantes en Tepic; la misma lección de parpadeo_categoria).
export function Reveal({ children, delay = 0, fadeOnly = false, revealKey = null, instant = false }) {
  const ref = useRef(null);
  const [revealed, setRevealed] = useState(
    () => instant || prefersReducedMotion() || Boolean(revealKey && revealedKeys.has(revealKey)),
  );
  useEffect(() => {
    if (revealed) {
      rememberRevealed(revealKey);
      return;
    }
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setRevealed(true);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setRevealed(true);
        io.disconnect();
      }
    }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, [revealed, revealKey]);
  const className = `reveal${fadeOnly ? " reveal-fade" : ""}${revealed ? " is-visible" : ""}`;
  const style = delay ? { transitionDelay: `${delay}ms` } : undefined;
  return (
    <div ref={ref} className={className} style={style}>
      {children}
    </div>
  );
}
