import React from "react";
import { m, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import OptimizedImage from "../ui/OptimizedImage.jsx";
import { Sk } from "../ui/Skeleton.jsx";
import { SRCSET_CARD, getThumbUrl } from "../../lib/utils.js";
import { useUIStore } from "../../store/useUIStore.js";
import { useDataStore } from "../../store/useDataStore.js";
import { useTranslation } from "../../hooks/useTranslation.js";
import {
  MENU_CAROUSEL_AUTOPLAY_MS,
  MENU_CAROUSEL_SWIPE_MIN_PX,
  loadMenuMinPrices,
  menuBusinessesForCity,
  formatMenuPrice,
} from "../../lib/menuCarousel.js";

// Carrusel de menús del inicio (10 dic 2026, Jonathan, opción A2
// «Compacto dividido», preview `preview-carrusel.html`): tarjeta
// dividida — foto a la izquierda (~42%), texto a la derecha con nombre,
// ciudad · cocina, «desde $X» y botón «Ver menú». Toda la tarjeta abre
// el menú directo (/:city/:slug/menu) para pedir.
//
// Comportamiento: solo negocios CON menú de la ciudad activa (filas en
// store_categories + precio mínimo, ver lib/menuCarousel.js); rota solo
// cada 5 s; se desliza con el dedo y con puntos; al interactuar se pausa
// y ya no gira solo en esta visita. Sin menús en la ciudad no se muestra
// nada. Mientras la consulta ligera no resuelve, reserva el hueco exacto
// (128 px) para que lo de abajo no salte al aparecer, como BannerSlider.
//
// La transición es la misma de BannerSlider (tween 0.7 s, ease-out) y el
// deslizamiento el mismo patrón (umbral 50 px, clic suprimido 350 ms
// tras el toque). Sin librerías nuevas, sin 3D, sin bucles de animación.
const SLIDE_TRANSITION = { type: "tween", duration: 0.7, ease: [0.22, 1, 0.36, 1] };

const slideVariants = {
  enter: (dir) => ({ x: dir >= 0 ? "100%" : "-100%", opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir) => ({ x: dir >= 0 ? "-100%" : "100%", opacity: 0 }),
};

export default function MenuCarousel({ T, cityName }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dark = useUIStore(s => s.dark);
  const activeCity = useUIStore(s => s.activeCity);
  const timeBasedBiz = useDataStore(s => s.timeBasedBiz);
  const mapPins = useDataStore(s => s.mapPins);
  const [idx, setIdx] = React.useState(0);
  const [dir, setDir] = React.useState(1);
  const [paused, setPaused] = React.useState(false);
  const [minPrices, setMinPrices] = React.useState(null);
  const touchRef = React.useRef({ x: 0, y: 0, moved: false });
  const suppressClickRef = React.useRef(false);

  // Una sola consulta ligera, diferida a ocioso: no compite con la
  // oleada del inicio ni con el splash (PRs #656/#658). Cacheada por
  // sesión en el lib, así que cambiar de ciudad no la repite.
  React.useEffect(() => {
    let cancelled = false;
    const load = () => {
      loadMenuMinPrices().then((map) => { if (!cancelled) setMinPrices(map); });
    };
    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
      const id = window.requestIdleCallback(load, { timeout: 3000 });
      return () => { cancelled = true; window.cancelIdleCallback(id); };
    }
    const id = setTimeout(load, 1500);
    return () => { cancelled = true; clearTimeout(id); };
  }, []);

  // Misma piscina que las listas por horario: cityPins cuando está, si
  // no mapPins como respaldo. El filtro de ciudad vive en el lib, así
  // que una piscina rancia de otra ciudad no cuela ningún negocio.
  const pool = timeBasedBiz.length > 0 ? timeBasedBiz : mapPins;
  const items = React.useMemo(
    () => (minPrices ? menuBusinessesForCity(pool, minPrices, activeCity) : []),
    [pool, minPrices, activeCity]
  );
  const count = items.length;

  // Al cambiar de ciudad el carrusel vuelve al primero y reanuda.
  React.useEffect(() => { setIdx(0); setDir(1); setPaused(false); }, [activeCity]);

  const goTo = (i) => {
    if (count <= 1) return;
    const target = ((i % count) + count) % count;
    if (target === idx) return;
    const d = (target === 0 && idx === count - 1) ? 1
      : (target === count - 1 && idx === 0) ? -1
      : (target > idx ? 1 : -1);
    setDir(d);
    setIdx(target);
  };

  // Autoplay cada 5 s; al interactuar se pausa (paused) y ya no gira
  // solo. El temporizador se reinicia en cada cambio, como BannerSlider.
  React.useEffect(() => {
    if (count <= 1 || paused) return;
    const interval = setInterval(() => {
      setDir(1);
      setIdx((prev) => (prev + 1) % count);
    }, MENU_CAROUSEL_AUTOPLAY_MS);
    return () => clearInterval(interval);
  }, [count, paused, idx]);

  // Sin precios todavía: se reserva el hueco exacto del carrusel para
  // que lo de abajo no salte cuando aparece. Si ya se cargó y no hay
  // menús en la ciudad, no se reserva nada.
  if (minPrices === null) {
    return (
      <div style={{ margin: "6px 20px 8px" }} aria-hidden="true">
        <Sk w="100%" h={128} r={14} dark={dark} />
      </div>
    );
  }
  if (count === 0) return null;

  const safeIdx = idx % count;
  const item = items[safeIdx];

  const openMenu = () => {
    // No abrir el menú si el toque fue un deslizamiento.
    if (suppressClickRef.current) return;
    navigate(item.url);
  };

  const onTouchStart = (e) => {
    const t = e.touches[0];
    touchRef.current = { x: t.clientX, y: t.clientY, moved: false };
  };
  const onTouchMove = (e) => {
    const t = e.touches[0];
    if (Math.abs(t.clientX - touchRef.current.x) > 10 || Math.abs(t.clientY - touchRef.current.y) > 10) {
      touchRef.current.moved = true;
    }
  };
  const onTouchEnd = (e) => {
    const t = e.changedTouches[0];
    const dx = t.clientX - touchRef.current.x;
    const dy = t.clientY - touchRef.current.y;
    if (Math.abs(dx) > MENU_CAROUSEL_SWIPE_MIN_PX && Math.abs(dx) > Math.abs(dy)) {
      // Deslizar también pausa el autoplay.
      setPaused(true);
      if (dx < 0) goTo(idx + 1);
      else goTo(idx - 1);
    }
    if (touchRef.current.moved) {
      // El clic llega justo después del touchend: suprimirlo un momento.
      suppressClickRef.current = true;
      setTimeout(() => { suppressClickRef.current = false; }, 350);
    }
  };

  // Tocar un punto también pausa el autoplay.
  const onDot = (i) => { setPaused(true); goTo(i); };

  return (
    <section aria-label={t("menu_carousel_titulo", "Menús para pedir")} style={{ margin: "6px 20px 8px" }}>
      <div style={{ borderRadius: 14, overflow: "hidden", position: "relative", height: 128, background: T.card, border: `1px solid ${T.border}` }}>
        <AnimatePresence initial={false} custom={dir}>
          <m.div
            key={item.id}
            custom={dir}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={SLIDE_TRANSITION}
            style={{
              height: "100%", width: "100%", position: "absolute", top: 0, left: 0,
              display: "flex", cursor: "pointer", touchAction: "pan-y",
            }}
            role="button"
            tabIndex={0}
            aria-label={`${item.name} — ${t("detalle_ver_menu_min", "Ver menú")}`}
            onClick={openMenu}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openMenu(); } }}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
          >
            {item.photo ? (
              <OptimizedImage
                src={getThumbUrl(item.photo, 400)}
                widthRequest={400}
                priority
                srcSetWidths={SRCSET_CARD}
                sizes="(max-width: 640px) 42vw, 400px"
                alt=""
                style={{ width: "42%", height: "100%", objectFit: "cover", flexShrink: 0 }}
              />
            ) : (
              <div aria-hidden="true" style={{ width: "42%", height: "100%", background: dark ? "#232326" : "#e8ecf0", flexShrink: 0 }} />
            )}
            <div style={{ flex: 1, minWidth: 0, padding: "12px", display: "flex", flexDirection: "column", justifyContent: "center", gap: 2 }}>
              <div style={{ fontSize: 15, fontWeight: 800, color: T.text, lineHeight: 1.25, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{item.name}</div>
              <div style={{ fontSize: 11, color: T.sub }}>{cityName}{item.cuisine ? ` · ${item.cuisine}` : ""}</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: T.text, marginTop: 4 }}>{t("menu_carousel_desde", "desde")} {formatMenuPrice(item.minPrice)}</div>
              <div style={{ marginTop: 8 }}>
                <span style={{ display: "inline-block", background: "#f59e0b", color: "#111", fontWeight: 700, fontSize: 12, borderRadius: 999, padding: "7px 14px" }}>{t("detalle_ver_menu_min", "Ver menú")} →</span>
              </div>
            </div>
          </m.div>
        </AnimatePresence>
      </div>
      {count > 1 && (
        <div style={{ display: "flex", justifyContent: "center", gap: 6, marginTop: 8 }}>
          {items.map((it, i) => (
            <button
              key={it.id || i}
              type="button"
              aria-label={`${t("home_ver_banner", "Ver banner")} ${i + 1} ${t("home_de", "de")} ${count}`}
              aria-current={i === safeIdx}
              onClick={() => onDot(i)}
              style={{
                // Área táctil de 24×24 (WCAG 2.2): el punto visual sigue
                // midiendo 6 px de alto; el margen negativo compensa el
                // alto para que la fila no crezca (el diseño no cambia).
                width: 24,
                height: 24,
                margin: "-9px 0",
                padding: 0,
                border: "none",
                background: "transparent",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: i === safeIdx ? 18 : 6,
                  height: 6,
                  borderRadius: 999,
                  background: i === safeIdx
                    ? (dark ? "#FFFFFF" : "#0F172A")
                    : (dark ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.22)"),
                  transition: "width 0.3s ease, background 0.3s ease",
                  display: "block",
                }}
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
