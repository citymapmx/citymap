import React from "react";

// ¿El elemento se ve en pantalla? (11 dic 2026, auditoría de
// desperdicio, tanda 1: casi nada se pausaba cuando dejaba de verse
// — los 4 carruseles del inicio rotaban fuera de pantalla, la
// máquina de escribir tecleaba con el hero ya pasado y StoryStrip
// avanzaba tapada por el scroll). Este hook compartido gatea esos
// autoplay: fuera de vista no hay temporizadores, re-renders ni
// precargas; al volver a verse retoman solos, sin cambio visual.
//
// Arranca en `true`: lo que nace visible (hero, primer carrusel) no
// espera un frame para animar; IntersectionObserver corrige en
// cuanto monta si en realidad nació fuera de pantalla, antes de
// cualquier tick (los autoplay van de 4 a 8 s). Sin
// IntersectionObserver (navegador viejo) queda en `true` y todo
// corre como antes. `rootMargin` adelanta la reanudación un poco
// antes de que el elemento entre, para que al llegar ya esté en
// marcha y no se note el arranque.
//
// El ref es de callback: varios consumidores nacen como esqueleto o
// `null` y el nodo real llega después (carruseles que esperan
// datos); al cambiar el nodo se vuelve a observar el nuevo.
export function useInViewport({ rootMargin = "200px 0px", threshold = 0 } = {}) {
  const [node, setNode] = React.useState(null);
  const [inView, setInView] = React.useState(true);
  React.useEffect(() => {
    if (!node || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver((entries) => {
      setInView(entries[0].isIntersecting);
    }, { rootMargin, threshold });
    io.observe(node);
    return () => io.disconnect();
  }, [node, rootMargin, threshold]);
  return [setNode, inView];
}
