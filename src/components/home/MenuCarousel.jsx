import React from "react";
import { m, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import OptimizedImage from "../ui/OptimizedImage.jsx";
import { SRCSET_CARD, getThumbUrl, photoCrossOrigin } from "../../lib/utils.js";
import { useUIStore } from "../../store/useUIStore.js";
import { useDataStore } from "../../store/useDataStore.js";
import { useTranslation } from "../../hooks/useTranslation.js";
import { useInViewport } from "../../hooks/useInViewport.js";
import {
  MENU_CAROUSEL_BLOCK_HEIGHT,
  MENU_CAROUSEL_CARD_HEIGHT,
  MENU_CAROUSEL_DOTS_HEIGHT,
  MENU_CAROUSEL_SWIPE_MIN_PX,
  createMenuCarouselAutoplay,
  getCachedMenuPriceRanges,
  loadMenuPriceRanges,
  sameMenuPriceRanges,
  menuBusinessesForCity,
  menuCarouselPlaceholder,
  readMenuCarouselCityMemory,
  rememberMenuCarouselCity,
  shuffleMenuItems,
  reorderMenuItemsByIds,
  formatMenuPriceRangeWithCurrency,
} from "../../lib/menuCarousel.js";

// Carrusel de menús del inicio (10 dic 2026, Jonathan, opción A2
// «Compacto dividido», preview `preview-carrusel.html`): tarjeta
// dividida — foto a la izquierda (~58%), texto a la derecha con nombre,
// cocina, rango de precios «$15 – $320 MXN» (11 dic 2026, opción C:
// el «desde $15» se veía engañoso) y botón «Ver menú». Toda la tarjeta abre el menú
// directo (/:city/:slug/menu) para pedir. La línea de texto es SOLO la
// cocina (10 dic 2026, Jonathan): la ciudad no se muestra, y si el
// negocio no tiene cocina la línea no sale.
//
// Comportamiento: solo negocios CON menú ACTIVO de la ciudad activa
// (plan de pago + filas en store_categories + precios de comida,
// ver lib/menuCarousel.js); el orden inicial es ALEATORIO en cada
// visita (10 dic 2026, Jonathan: «siempre aparezca un menú diferente
// al inicio»): el carrusel se baraja al montar y al cambiar de ciudad,
// y el orden barajado queda fijo durante la visita; rota solo cada 5 s;
// se desliza con el dedo y con puntos; al interactuar se pausa y se
// REANUDA solo tras 8 s sin tocarlo (10 dic 2026: antes la pausa era
// para siempre en esa visita y el carrusel «no tenía movimiento
// automático»). Sin menús en la ciudad no se muestra nada. Mientras
// falta algo para pintarlo (precios sin caché o pool de negocios de
// la ciudad), reserva el hueco exacto del bloque (tarjeta + puntos)
// desde el primer pintado para que lo de abajo no salte al aparecer
// (11 dic 2026, Jonathan: «primero aparece sin el espacio y rápido
// aparece»); la memoria por ciudad evita reservar donde se sabe que
// no hay menús. Con caché dentro del TTL no hay esqueleto: solo el espacio
// reservado hasta que el pool permite pintar la tarjeta.
//
// BUG nombre invisible (10 dic 2026, captura de Jonathan: se veía
// «Guadalajara · Mariscos», «desde $40» y el botón, pero NO el nombre):
// la causa NO era el dato (el pool trae `name`, verificado en base y en
// el DOM: el texto estaba ahí con scrollHeight 19 y altura 0,4 px). La
// causa era el layout: `:root` fija `font: 16px/145%` en móvil, así que
// el interlineado heredado es 23,2 px fijos y las filas (ciudad, precio,
// botón) medían más de lo previsto; el contenido sumaba ~120 px en un
// hueco de 102 px y la columna flex tenía que encoger 18 px. El nombre
// era el ÚNICO hijo que podía encoger (`overflow: hidden` ⇒
// min-height auto = 0) y se tragó todo el encogimiento: 18,75 → 0,4 px.
// El arreglo: interlineado explícito en cada fila (1,25 / 1,3) para que
// el 145% no las infle, `flexShrink: 0` en el nombre para que nunca
// vuelva a colapsar, y `textAlign: left` en la columna (el `#root` lo
// centra todo por herencia; el diseño A2 es a la izquierda).
//
// La transición es la misma de BannerSlider (tween 0.7 s, ease-out) y el
// deslizamiento el mismo patrón (umbral 50 px, clic suprimido 350 ms
// tras el toque). Sin librerías nuevas, sin 3D, sin bucles de animación.
const SLIDE_TRANSITION = { type: "tween", duration: 0.7, ease: [0.22, 1, 0.36, 1] };
const EMPTY_POOL = [];

const slideVariants = {
  enter: (dir) => ({ x: dir >= 0 ? "100%" : "-100%", opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir) => ({ x: dir >= 0 ? "-100%" : "100%", opacity: 0 }),
};

// Reserva del hueco mientras el carrusel no puede pintarse: mismos
// márgenes y misma altura exacta que el bloque real (tarjeta de
// MENU_CAROUSEL_CARD_HEIGHT + fila de puntos de
// MENU_CAROUSEL_DOTS_HEIGHT cuando la altura reservada los incluye),
// para que «Próximos eventos» no se mueva ni un píxel al aparecer la
// tarjeta. Sin caché dentro del TTL se ve un esqueleto discreto con la
// forma de la tarjeta (foto a la izquierda, panel oscuro a la
// derecha, sin animación); con caché solo se reserva el espacio en
// blanco, sin esqueleto, hasta que llega el pool de negocios.
function MenuCarouselPlaceholder({ height, skeleton, dark, T, viewportRef }) {
  const withDots = height === MENU_CAROUSEL_BLOCK_HEIGHT;
  return (
    <div
      ref={viewportRef}
      data-menu-carousel-placeholder={skeleton ? "skeleton" : "reserved"}
      aria-hidden="true"
      style={{ margin: "6px 20px 8px", height, boxSizing: "border-box" }}
    >
      {skeleton && (
        <>
          <div style={{ borderRadius: 14, overflow: "hidden", display: "flex", height: MENU_CAROUSEL_CARD_HEIGHT, background: T.card, border: `1px solid ${T.border}`, boxSizing: "border-box" }}>
            <div style={{ width: "58%", height: "100%", flexShrink: 0, background: dark ? "#27272A" : "#d9dee6" }} />
            <div style={{ flex: 1, minWidth: 0, padding: "12px", display: "flex", flexDirection: "column", justifyContent: "center", gap: 8, background: "#18181B" }}>
              <div style={{ height: 15, width: "82%", borderRadius: 4, background: "rgba(255,255,255,0.22)" }} />
              <div style={{ height: 11, width: "55%", borderRadius: 4, background: "rgba(255,255,255,0.14)" }} />
              <div style={{ height: 13, width: "68%", borderRadius: 4, background: "rgba(255,255,255,0.18)", marginTop: 4 }} />
              <div style={{ width: 92, height: 29, borderRadius: 999, background: "rgba(245,158,11,0.45)", marginTop: 4 }} />
            </div>
          </div>
          {withDots && (
            <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 6, marginTop: 8, height: 6 }}>
              <span style={{ width: 18, height: 6, borderRadius: 999, background: dark ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.22)", display: "block" }} />
              <span style={{ width: 6, height: 6, borderRadius: 999, background: dark ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.12)", display: "block" }} />
              <span style={{ width: 6, height: 6, borderRadius: 999, background: dark ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.12)", display: "block" }} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function MenuCarousel({ T }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dark = useUIStore(s => s.dark);
  const activeCity = useUIStore(s => s.activeCity);
  const timeBasedBiz = useDataStore(s => s.timeBasedBiz);
  const timeBasedBizCity = useDataStore(s => s.timeBasedBizCity);
  const mapPins = useDataStore(s => s.mapPins);
  const mapPinsCity = useDataStore(s => s.mapPinsCity);
  const initialBizCount = useDataStore(s => s.initialBizCount);
  const homeCoreCity = useDataStore(s => s.homeCoreCity);
  const homeSecondaryCity = useDataStore(s => s.homeSecondaryCity);
  const cities = useDataStore(s => s.cities);
  const [idx, setIdx] = React.useState(0);
  const [dir, setDir] = React.useState(1);
  // Caché con TTL de 72 h (11 dic 2026, Jonathan: el carrusel es lo que más
  // tarda): si hoy ya se cargaron los rangos, el estado arranca con
  // lo guardado en el teléfono y el carrusel sale al instante, sin
  // esqueleto; la consulta de abajo refresca en segundo plano. Sin
  // caché vigente arranca en null y se ve el esqueleto de siempre.
  const [priceRanges, setPriceRanges] = React.useState(() => getCachedMenuPriceRanges());
  // Si se arrancó con caché dentro del TTL, mientras llega el pool solo se
  // reserva el espacio en blanco, sin esqueleto (ver
  // MenuCarouselPlaceholder).
  const [startedWithCache] = React.useState(() => priceRanges !== null);
  // Memoria por ciudad (¿tuvo menús? ¿llevaba puntos?) leída en el
  // primer pintado: decide si reservar el hueco y de qué altura.
  const [cityMemory, setCityMemory] = React.useState(() => readMenuCarouselCityMemory());
  const rememberedCity = cityMemory[activeCity] || null;
  // Pausa fuera de pantalla (11 dic 2026, auditoría de desperdicio):
  // sin autoplay ni precarga de fotos mientras el carrusel no se ve.
  const [viewportRef, inView] = useInViewport();
  const inViewRef = React.useRef(inView);
  inViewRef.current = inView;
  const touchRef = React.useRef({ x: 0, y: 0, moved: false });
  const suppressClickRef = React.useRef(false);
  const autoplayRef = React.useRef(null);

  // Una sola consulta ligera, AL MONTAR (10 dic 2026: antes se pedía
  // en ocioso con hasta 3 s de espera y el carrusel tardaba segundos en
  // aparecer tras un esqueleto gris). No bloquea el splash: el
  // componente monta tras el fast-path y la consulta corre en
  // paralelo, con las tandas en paralelo (11 dic 2026). Cacheada por
  // sesión en el lib, así que cambiar de ciudad no la repite; y con
  // caché dentro del TTL en el teléfono, esta carga es solo el refresco en
  // segundo plano: si trae cambios, los precios se actualizan sin
  // reordenar las tarjetas (el orden barajado se conserva); si falla
  // y ya se veía el caché, el carrusel NO desaparece.
  React.useEffect(() => {
    let cancelled = false;
    loadMenuPriceRanges().then((map) => {
      if (cancelled) return;
      // Refresco silencioso sin salto: si trae los mismos rangos que
      // ya se pintan, se conserva el mapa anterior y no hay
      // re-render; si trae cambios, el orden barajado se conserva.
      setPriceRanges((prev) => {
        if (!map || map.size === 0) return prev ?? map;
        return sameMenuPriceRanges(prev, map) ? prev : map;
      });
    });
    return () => { cancelled = true; };
  }, []);

  // Pool de la ciudad activa, por etiqueta de ciudad: el pool completo
  // (timeBasedBiz, derivado de cityPins) si ya es de esta ciudad; si
  // no, los primeros pines (mapPins) de esta ciudad como adelanto; si
  // ninguno es de esta ciudad, vacío y a reservar el hueco. Antes se
  // usaba timeBasedBiz aunque fuera de la ciudad anterior y el filtro
  // de ciudad dejaba cero tarjetas hasta que llegaba el pool nuevo:
  // con precios en caché no se reservaba nada y el carrusel aparecía
  // empujando lo de abajo (11 dic 2026, Tlaquepaque).
  const pool = timeBasedBizCity === activeCity
    ? timeBasedBiz
    : (mapPinsCity === activeCity ? mapPins : EMPTY_POOL);
  // El pool se da por resuelto para retirar la reserva cuando llegó
  // la ciudad completa (timeBasedBizCity) o cuando la oleada del
  // inicio ya resolvió con los pines de esta ciudad (core +
  // secundaria): a partir de ahí no se deja un hueco permanente. La
  // memoria de «sin menús» / «un solo menú» es más estricta (ver el
  // efecto de abajo): solo se graba con la ciudad completa, porque
  // un menú fuera de los primeros pines aún podría aparecer.
  const fullPoolReady = timeBasedBizCity === activeCity;
  const poolReady = fullPoolReady
    || (homeCoreCity === activeCity
      && homeSecondaryCity === activeCity
      && mapPinsCity === activeCity
      && initialBizCount !== null);
  const items = React.useMemo(
    () => (priceRanges ? menuBusinessesForCity(pool, priceRanges, activeCity) : []),
    [pool, priceRanges, activeCity]
  );
  const count = items.length;
  const safeIdx = count === 0 ? 0 : idx % count;

  // Recordar la ciudad en cuanto el resultado es seguro: con más de
  // un menú ya se sabe que lleva puntos aunque el pool completo aún
  // no llegue; con un solo menú se espera a la ciudad completa para
  // no recordar «sin puntos» si luego aparecen más; y cero tarjetas
  // solo se recuerda con precios cargados (un mapa vacío es fallo de
  // red, no una ciudad sin menús) y ciudad completa — o sin ningún
  // negocio en los pines, que también es definitivo.
  React.useEffect(() => {
    if (!activeCity) return;
    let nextEntry = null;
    if (count > 0 && (fullPoolReady || count > 1)) {
      nextEntry = { hasMenus: true, hasDots: count > 1 };
    } else if (
      count === 0
      && priceRanges && priceRanges.size > 0
      && (fullPoolReady || (poolReady && initialBizCount === 0))
    ) {
      nextEntry = { hasMenus: false, hasDots: false };
    }
    if (!nextEntry) return;
    const prev = cityMemory[activeCity];
    if (prev?.hasMenus === nextEntry.hasMenus && prev?.hasDots === nextEntry.hasDots) return;
    setCityMemory(rememberMenuCarouselCity(activeCity, nextEntry));
  }, [activeCity, count, fullPoolReady, poolReady, initialBizCount, priceRanges, cityMemory]);

  // Orden ALEATORIO al inicio (10 dic 2026, Jonathan: «siempre
  // aparezca un menú diferente al inicio, que sea aleatorio»): el
  // orden canónico es por rating, así que sin barajar el carrusel
  // siempre abría con el mismo negocio (en Tepic, Carrito La Paz).
  // El orden se baraja UNA vez por montaje y por ciudad (Fisher-Yates
  // en el lib) y el orden barajado queda guardado: un re-render o un
  // refresco de datos NO reordena las tarjetas bajo el dedo del
  // usuario (patrón «ajustar el estado durante el render» de React:
  // el setState de aquí se aplica antes del commit, así que no hay
  // parpadeo del primer slide). Un negocio que aparece después por un
  // refresco va al final (ver reorderMenuItemsByIds); con un solo menú
  // no hay nada que barajar.
  const [shuffledIds, setShuffledIds] = React.useState(null);
  const [shuffledCity, setShuffledCity] = React.useState(null);
  if (shuffledCity !== activeCity && count > 0) {
    setShuffledCity(activeCity);
    setShuffledIds(shuffleMenuItems(items).map((it) => it.id));
  }
  const displayItems = (shuffledIds && shuffledCity === activeCity)
    ? reorderMenuItemsByIds(items, shuffledIds)
    : items;

  // Autoplay cada 5 s, con el controlador del lib (la lógica de
  // pausa/reanudación se prueba con temporizadores falsos, ver
  // banner_menus_carrusel.test.jsx). El intervalo ya no se reinicia en
  // cada avance: el controlador usa setIdx funcional, sin cerrar sobre
  // `idx`, así la cadencia es estable.
  React.useEffect(() => {
    if (count <= 1) {
      if (autoplayRef.current) { autoplayRef.current.stop(); autoplayRef.current = null; }
      return;
    }
    const ctrl = createMenuCarouselAutoplay({
      onTick: () => { setDir(1); setIdx((prev) => (prev + 1) % count); },
    });
    autoplayRef.current = ctrl;
    ctrl.setVisible(inViewRef.current);
    ctrl.start();
    return () => {
      ctrl.stop();
      if (autoplayRef.current === ctrl) autoplayRef.current = null;
    };
  }, [count]);

  // Al interactuar, el autoplay se pausa y se reanuda solo tras
  // MENU_CAROUSEL_RESUME_MS sin tocarlo (el controlador programa la
  // reanudación; si se vuelve a tocar antes, el temporizador reinicia).
  const pauseAutoplay = React.useCallback(() => { autoplayRef.current?.pause(); }, []);

  // Al salir de pantalla el controlador se duerme (sin intervalo);
  // al volver retoma, conservando la pausa por toque si la había.
  React.useEffect(() => { autoplayRef.current?.setVisible(inView); }, [inView]);

  // Precarga de las fotos del slide actual Y del siguiente (10 dic
  // 2026, Jonathan: en Humo Parrilla el área de la foto se veía en
  // blanco mientras el texto ya estaba). Antes solo se precargaba la
  // primera y solo en 400w, pero con el srcset el navegador pide el
  // candidato de 800w en teléfonos 3x y esa transformación en frío
  // tarda ~1,4 s: se calientan LOS DOS candidatos del srcset (400w y
  // 800w, ~8–16 KB) de ambos slides, así la caché del navegador y del
  // service worker los sirve al instante cuando el slide entra. La
  // transformación sigue siendo más rápida que la URL directa (medido
  // 10 dic 2026: original 21 KB en 3,0 s; thumb 400w 7,5 KB en 1,1 s),
  // así que no se cambia a la directa.
  React.useEffect(() => {
    if (count === 0 || !inView) return;
    const urls = new Set();
    for (const it of [displayItems[safeIdx], displayItems[(safeIdx + 1) % count]]) {
      if (!it?.photo) continue;
      for (const w of SRCSET_CARD) urls.add(getThumbUrl(it.photo, w));
    }
    // Precarga en el mismo modo CORS que el <img> (OptimizedImage):
    // si no, son peticiones distintas y la foto se descarga dos
    // veces; con CORS la respuesta 200 entra a la caché SW.
    urls.forEach((u) => { const img = new Image(); const co = photoCrossOrigin(u); if (co) img.crossOrigin = co; img.src = u; });
  }, [displayItems, count, safeIdx, inView]);

  // Al cambiar de ciudad el carrusel vuelve al primero y reanuda.
  React.useEffect(() => { setIdx(0); setDir(1); autoplayRef.current?.reset(); }, [activeCity]);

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

  // Autoplay vive en el controlador (ver arriba): sin temporizador
  // propio en el componente.

  // Reserva del hueco desde el primer pintado (11 dic 2026): si aún
  // falta algo para pintar la tarjeta —precios sin caché o pool de
  // la ciudad— y la ciudad no se sabe sin menús, se reserva la
  // altura exacta del bloque para que nada salte al aparecer. Si el
  // resultado ya es definitivo y no hay menús, no se reserva nada.
  const placeholder = menuCarouselPlaceholder({
    count,
    priceRanges,
    poolReady,
    cityMemory: rememberedCity,
    startedWithCache,
  });
  if (placeholder) {
    return (
      <MenuCarouselPlaceholder
        viewportRef={viewportRef}
        height={placeholder.height}
        skeleton={placeholder.skeleton}
        dark={dark}
        T={T}
      />
    );
  }
  if (count === 0) return null;

  const item = displayItems[safeIdx];

  // Panel OSCURO fijo (10 dic 2026, Jonathan, opción A «Oscura»):
  // después de probar el color por negocio (PR #666, paleta por hash
  // del id) y el color por cocina (PR #667), Jonathan eligió el panel
  // negro para TODAS las tarjetas: #18181B en modo claro y en modo
  // oscuro (es el negro que ya usa la app como superficie oscura, así
  // que en oscuro se funde con el tema y en claro destaca como pide el
  // diseño), texto blanco y botón ámbar con texto oscuro, igual que
  // era antes del color por negocio/cocina. Sin cableado de color.
  const panelBg = "#18181B";
  const panelText = "#FFFFFF";
  const panelSub = "rgba(255,255,255,0.75)";
  const panelBtnBg = "#f59e0b";
  const panelBtnText = "#111";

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
      // Deslizar también pausa el autoplay (se reanuda solo tras 8 s
      // sin tocarlo, ver pauseAutoplay).
      pauseAutoplay();
      if (dx < 0) goTo(idx + 1);
      else goTo(idx - 1);
    }
    if (touchRef.current.moved) {
      // El clic llega justo después del touchend: suprimirlo un momento.
      suppressClickRef.current = true;
      setTimeout(() => { suppressClickRef.current = false; }, 350);
    }
  };

  // Tocar un punto también pausa el autoplay (se reanuda solo).
  const onDot = (i) => { pauseAutoplay(); goTo(i); };

  return (
    <section ref={viewportRef} aria-label={t("menu_carousel_titulo", "Menús para pedir")} style={{ margin: "6px 20px 8px" }}>
      <div style={{ borderRadius: 14, overflow: "hidden", position: "relative", height: MENU_CAROUSEL_CARD_HEIGHT, background: T.card, border: `1px solid ${T.border}` }}>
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
              // Contenedor con fondo gris/oscuro DETRÁS de la foto (10 dic
              // 2026, Jonathan: en Humo Parrilla el área se veía en blanco
              // mientras la foto cargaba, porque el <img> es transparente
              // hasta que llega y detrás solo estaba la tarjeta blanca en
              // modo claro). Mientras carga se ve el gris; al cargar, la
              // foto lo tapa por completo.
              <div aria-hidden="true" style={{ width: "58%", height: "100%", flexShrink: 0, background: dark ? "#27272A" : "#d9dee6", position: "relative", overflow: "hidden" }}>
                <OptimizedImage
                  src={getThumbUrl(item.photo, 400)}
                  widthRequest={400}
                  priority
                  srcSetWidths={SRCSET_CARD}
                  sizes="(max-width: 640px) 58vw, 400px"
                  alt=""
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
              </div>
            ) : (
              <div aria-hidden="true" style={{ width: "58%", height: "100%", background: dark ? "#27272A" : "#d9dee6", flexShrink: 0 }} />
            )}
            <div style={{ flex: 1, minWidth: 0, padding: "12px", display: "flex", flexDirection: "column", justifyContent: "center", gap: 2, textAlign: "left", background: panelBg }}>
              <div style={{ fontSize: 15, fontWeight: 800, color: panelText, lineHeight: 1.25, flexShrink: 0, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{item.name}</div>
              {item.cuisine ? (
                <div style={{ fontSize: 11, lineHeight: 1.3, color: panelSub }}>{item.cuisine}</div>
              ) : null}
              <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.3, color: panelText, marginTop: 4 }}>{formatMenuPriceRangeWithCurrency(item.minPrice, item.maxPrice, item.citySlug || activeCity, cities || [])}</div>
              <div style={{ marginTop: 8 }}>
                <span style={{ display: "inline-block", background: panelBtnBg, color: panelBtnText, fontWeight: 700, fontSize: 12, lineHeight: 1.3, borderRadius: 999, padding: "7px 14px" }}>{t("detalle_ver_menu_min", "Ver menú")} →</span>
              </div>
            </div>
          </m.div>
        </AnimatePresence>
      </div>
      {count > 1 ? (
        <div style={{ display: "flex", justifyContent: "center", gap: 6, marginTop: 8, height: 6 }}>
          {displayItems.map((it, i) => (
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
                  width: 18,
                  transform: i === safeIdx ? "scaleX(1)" : "scaleX(0.3333)",
                  height: 6,
                  borderRadius: 999,
                  background: i === safeIdx
                    ? (dark ? "#FFFFFF" : "#18181B")
                    : (dark ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.22)"),
                  transition: "transform 0.3s ease, background-color 0.3s ease",
                  display: "block",
                }}
              />
            </button>
          ))}
        </div>
      ) : (!fullPoolReady && rememberedCity?.hasDots !== false) ? (
        // Un solo menú visible en el adelanto de pines y el pool
        // completo aún en camino: se reserva la fila de puntos por si
        // llegan más menús, para que no empuje al aparecer. Si el
        // pool definitivo confirma un solo menú, la reserva se retira
        // y la ciudad se recuerda sin puntos.
        <div aria-hidden="true" style={{ height: MENU_CAROUSEL_DOTS_HEIGHT }} />
      ) : null}
    </section>
  );
}
