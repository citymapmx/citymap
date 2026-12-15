import { useNavigate, useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { buildCityPath } from '../../lib/domain.js';
import {getCityDisplayName} from '../../hooks/useGeolocation.js';
import React, { useEffect, memo } from 'react';
import DebouncedSearchBar from './DebouncedSearchBar.jsx';
import OptimizedImage from '../ui/OptimizedImage.jsx';
import { SRCSET_CARD } from '../../lib/utils.js';
import { Sk } from '../ui/Skeleton.jsx';
import Icon from '../ui/Icon.jsx';
import MiniRouletteWheel from './MiniRouletteWheel.jsx';
import { getHeroGreeting, getHeroSubtitle, heroSubtitlePoolKey, heroSubtitleSlotAt, nextHeroSubtitleIndexOnEntry } from '../../lib/heroSubtitle.js';
import { hasHomeTopBar, HOME_TOP_BAR_HEIGHT } from '../../lib/homeTopBar.js';
import WeatherWidget from './WeatherWidget.jsx';
import useTimeStore from '../../store/useTimeStore.js';

// Icono de línea de cada categoría del inicio, variante A (4 dic 2026,
// elección de Jonathan en `propuestas-iconos-categorias-inicio`): icono de
// 16 px a la izquierda del texto, mismo color que la palabra, mismo estilo
// que los de la barra inferior. Clave por slug normalizado (en base los
// slugs vienen con mayúsculas y espacios: 'Snacks', 'Servicios',
// 'antros y bares'). NO usar c.icon del store: ahí viene el emoji de la
// base (o 'lugar.png'), no el nombre de un icono de línea.
const CATEGORY_ICONS = {
  explorar: 'compass',
  restaurantes: 'utensils',
  cafeterias: 'coffee',
  snacks: 'donut',
  hospedaje: 'bed',
  'antros y bares': 'cocktail',
  servicios: 'wrench',
  fitness: 'dumbbell',
  salud: 'cross',
  compras: 'shopping-bag',
  ocio: 'clapper',
  lugares: 'pin',
  'unidad deportiva': 'trophy',
  playa: 'umbrella',
  foodies: 'bowl',
};
const categoryIcon = (id) => CATEGORY_ICONS[(id || '').trim().toLowerCase()] || 'pin';

// Foto de ciudad que se disuelve (11 dic 2026, preview aprobada por
// Jonathan): empieza completa debajo de la barra superior y solo el
// tramo final se funde con el fondo real de la página. Compacta
// (14 dic 2026, Jonathan: la imagen que inicie abajo de la barra
// superior, héroe más compacto): 210 px en vez de 280 y disolución
// de 84 px (misma proporción, ~40% del alto), sin la línea aparte de
// clima de 34 px (el clima va junto al buscador desde el 14 dic 2026).
export const HERO_PHOTO_HEIGHT = 210;
export const HERO_PHOTO_DISSOLVE_HEIGHT = 84;

export default memo(function HomeHero({
  dark, T, t, search, setSearch,
  locating, detectCity, userCoords, dbReady, cats, activeCat, setActiveCat,
  activeCity, city, haptic, detectedTown, cities, onSurprise, navigate, cityImg,
  isBackground = false
}) {
  const routerNavigate = useNavigate();
  // Hoja «Todas las categorías» del chip «Más» (variante 12, 6 dic
  // 2026): lista completa real (Explorar + todas las activas).
  const [moreOpen, setMoreOpen] = React.useState(false);
  const allCats = React.useMemo(() => [{ id: "explorar", label: t("explorar", "Explorar") }, ...(cats || []).map(c => ({ ...c, label: t(c.label, c.label) }))], [cats, t]);
  // Ir a una categoría (chip de la fila o fila de la hoja «Más»):
  // mismo comportamiento en los dos sitios — vibración, activa,
  // navegación y centrado suave de la activa en la fila.
  const goToCategory = (c, anchorEl) => {
    const catSlug = (c.id || "").replace(/\s+/g, '-').toLowerCase();
    const catUrl = `${buildCityPath(activeCity, cities)}${c.id === "explorar" ? "" : "/c/" + catSlug}`;
    haptic?.("light");
    setActiveCat?.(c.id);
    routerNavigate(catUrl);
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    anchorEl?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
    if (c.id === "explorar") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };
  // Cerrar la hoja «Más» con Escape.
  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e) => { if (e.key === "Escape") setMoreOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [moreOpen]);
  const cityName = getCityDisplayName(activeCity, cities, city || detectedTown).split(",")[0];
  // Fondo con la foto de la ciudad (la misma que sube Jonathan, bg_image):
  // solo cuando la ciudad tiene foto; las demás se quedan como hoy.
  const hasBg = Boolean(cityImg);
  // Barra superior de cristal en el inicio (13 dic 2026, mismo efecto
  // que la de abajo): la barra global de App.jsx ya trae hamburguesa,
  // logo y mundo sobre cristal desde el primer momento, así que el
  // hero no repite su logo y su contenido baja el alto de la barra
  // (HOME_TOP_BAR_HEIGHT + safe-area) para que nada quede tapado. Misma
  // condición que en App.jsx, vía el helper compartido.
  const location = useLocation();
  const glassTopBar = hasHomeTopBar({ pathname: location.pathname, activeCity, hasCityPhoto: hasBg });
  // El diseño nuevo aplica al inicio con foto y sin búsqueda. Sin foto
  // o buscando, el hero conserva exactamente la geometría anterior.
  const dissolvingPhoto = hasBg && glassTopBar && !search;

  const heroRef = React.useRef(null);
  const bgImgRef = React.useRef(null);
  const contentRef = React.useRef(null);

  // Idea 8 de motion.dev: parallax suave en el hero de ciudad. Al bajar,
  // la foto se mueve más despacio que el contenido (se retrasa ~22 px) y
  // el saludo se desvanece un poco. Solo con foto de ciudad y sin
  // prefers-reduced-motion. Solo transform y opacidad.
  useEffect(() => {
    if (!hasBg) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const heroEl = heroRef.current;
    const imgEl = bgImgRef.current;
    const contentEl = contentRef.current;
    if (!heroEl || !imgEl) return;
    let raf = 0;
    let ticking = false;
    let heroVisible = true;
    // Altura cacheada (13 dic 2026, auditoría de animaciones, bajos):
    // antes cada frame de scroll leía offsetHeight (layout). Se mide
    // al montar y cuando el hero cambia de tamaño (ResizeObserver,
    // sin leer layout en el callback: trae la medida puesta).
    let heroHeight = heroEl.offsetHeight || 1;
    const update = () => {
      ticking = false;
      const h = heroHeight || 1;
      const progress = Math.max(0, Math.min(1, window.scrollY / h));
      imgEl.style.transform = `translate3d(0, ${(progress * 22).toFixed(1)}px, 0)`;
      if (contentEl) {
        contentEl.style.opacity = String(1 - progress * 0.3);
        contentEl.style.transform = `translate3d(0, ${(-progress * 6).toFixed(1)}px, 0)`;
      }
    };
    const onScroll = () => {
      if (!heroVisible || ticking) return;
      ticking = true;
      raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    let observer = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver((entries) => {
        heroVisible = entries[0].isIntersecting;
        if (heroVisible) update();
      });
      observer.observe(heroEl);
    }
    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver((entries) => {
        const nextHeight = entries[0]?.contentRect?.height;
        if (nextHeight) heroHeight = nextHeight;
      });
      resizeObserver.observe(heroEl);
    }
    return () => {
      observer?.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
      imgEl.style.transform = '';
      if (contentEl) {
        contentEl.style.opacity = '';
        contentEl.style.transform = '';
      }
    };
  }, [hasBg]);

  // Hora local de la ciudad (8 dic 2026, reporte de Jonathan con captura
  // de Barcelona): el saludo y el subtítulo usan la hora de la ciudad que
  // se muestra, no la del teléfono. Fuente de la zona horaria, en orden:
  // `cities.timezone` en base (solo 6 de 40 ciudades la traen) → zona
  // geocodificada (caché 30 días, la reporta el widget) → utc_offset_seconds
  // del forecast → hora del dispositivo. El saludo NO espera al fetch del
  // clima: con la zona en caché ya es la de la ciudad desde el primer
  // pintado; en la primera visita se corrige al llegar el geocoding.
  const [weather, setWeather] = React.useState(null);
  const [cityClock, setCityClock] = React.useState({ timezone: null, utcOffsetSeconds: null });
  const cityTimezone = city?.timezone || cityClock.timezone || null;
  const onCityClock = React.useCallback((patch) => {
    setCityClock((prev) => {
      const next = { ...prev, ...patch };
      if (next.timezone === prev.timezone && next.utcOffsetSeconds === prev.utcOffsetSeconds) return prev;
      return next;
    });
  }, []);
  const onWeather = React.useCallback((w) => {
    setWeather((prev) => (prev && prev.temp === w.temp && prev.code === w.code ? prev : w));
  }, []);

  // Saludo por firma (11 dic 2026, tanda 3, hallazgo 8): el hero ya
  // no recibe `now` (cambiaba cada minuto y lo repintaba entero); se
  // suscribe al texto resultante y solo se repinta si el saludo
  // cambia de verdad.
  const greeting = useTimeStore(s => getHeroGreeting(t, s.now, { timezone: cityTimezone, utcOffsetSeconds: cityClock.utcOffsetSeconds }));

  // Frase de la píldora (14 dic 2026, noche, Jonathan: «Tiene toda la
  // tarde esa frase, necesito que esté cambiando» y, al ver la
  // versión que alternaba cada 6 s, «Yo diría que cada vez que
  // entres al inicio»): máximo 2 frases por ciudad por franja
  // horaria, recomendación según la hora local de la ciudad
  // (src/lib/heroSubtitle.js), SIN temporizador: la frase no cambia
  // mientras se mira el inicio y alterna a la otra en cada entrada.
  // La entrada se detecta con isBackground, la señal del keep-alive
  // (AppRouter → HomeView → aquí): el inicio queda montado y oculto
  // al salir a otra sección o abrir una ficha, así que «entrar» es
  // el primer montaje visible y cada regreso isBackground
  // true → false, no solo el arranque de la app. La última frase por
  // ciudad+franja se guarda en localStorage (lib), así que también
  // alterna tras recargar o reabrir y nunca se repite dos entradas
  // seguidas. El clima sigue llegando por onWeather pero ya no elige
  // la frase (va junto al buscador).
  //
  // La franja se suscribe por firma, como el saludo: el reloj de
  // minuto solo repinta si la franja cambia de verdad (al cruzar de
  // tarde a noche manda el pool nuevo, alternando contra su última
  // frase). Cambiar de ciudad igual: pool nuevo, su siguiente frase.
  const phraseSlot = useTimeStore(s => heroSubtitleSlotAt(s.now, { timezone: cityTimezone, utcOffsetSeconds: cityClock.utcOffsetSeconds }));
  const phrasePoolKey = heroSubtitlePoolKey(activeCity, phraseSlot);
  const [phrasePick, setPhrasePick] = React.useState(null);
  const phraseEntryRef = React.useRef(null);
  React.useLayoutEffect(() => {
    if (isBackground) {
      // Oculto en fondo: el próximo regreso es una entrada nueva,
      // aunque sea a la misma ciudad+franja.
      phraseEntryRef.current = null;
      return;
    }
    // Una sola vez por entrada: el ref guarda la ciudad+franja ya
    // atendida, así un re-render (o el doble efecto de StrictMode en
    // desarrollo) no avanza dos veces. useLayoutEffect corre antes
    // de pintar: al entrar ya se ve la frase nueva, sin parpadeo de
    // la anterior ni salto de alto (la píldora es de una línea).
    if (phraseEntryRef.current === phrasePoolKey) return;
    phraseEntryRef.current = phrasePoolKey;
    setPhrasePick({
      poolKey: phrasePoolKey,
      index: nextHeroSubtitleIndexOnEntry({ citySlug: activeCity, slot: phraseSlot }),
    });
  }, [isBackground, phrasePoolKey, activeCity, phraseSlot]);
  const contextMessage = getHeroSubtitle(t, new Date(), {
    timezone: cityTimezone,
    utcOffsetSeconds: cityClock.utcOffsetSeconds,
    weather,
    citySlug: activeCity,
    cityName,
    slot: phraseSlot,
    // Antes del efecto de entrada (primer pintado/SSR) manda la
    // frase semilla estable de la lib; el efecto la sustituye antes
    // de que se pinte en el navegador.
    phraseIndex: phrasePick?.poolKey === phrasePoolKey ? phrasePick.index : undefined,
  });



  return (
    <>
    {/* FOTO QUE SE DISUELVE (11 dic 2026, preview aprobada por
        Jonathan): con foto y sin búsqueda, la imagen empieza completa
        debajo de la barra de cristal (ya no queda tapada por ella), sin el
        velo oscuro parejo que la lavaba. La foto arranca DEBAJO de la
        barra superior de cristal (top = safe-area + alto de la barra,
        nunca detrás de ella) y mide 210 px (compacta desde el 14 dic
        2026; eran 280), disolviéndose solo en los últimos 84 px hacia
        el fondo real mediante máscara, así el final coincide en claro
        (fondo/aurora clara) y oscuro (base y aurora) sin pintar un
        color fijo. Sin foto no se reserva ese alto: el héroe mide lo
        que mide su contenido (Tepic, sin foto, sin hueco grande); en
        búsqueda se conserva el minHeight 228 de siempre. */}
    <div ref={heroRef} style={{ position: "relative", minHeight: dissolvingPhoto ? `calc(env(safe-area-inset-top, 0px) + ${HOME_TOP_BAR_HEIGHT + HERO_PHOTO_HEIGHT}px)` : search ? 228 : undefined, padding: dissolvingPhoto ? `calc(env(safe-area-inset-top, 0px) + ${HOME_TOP_BAR_HEIGHT}px) 0 0` : glassTopBar ? `calc(env(safe-area-inset-top, 0px) + ${HOME_TOP_BAR_HEIGHT + 10}px) 20px 20px` : "calc(env(safe-area-inset-top, 0px) + 10px) 20px 20px", display: "flex", flexDirection: "column", background: "transparent" }}>

      {hasBg && (
        <div aria-hidden="true" style={{ position: "absolute", top: dissolvingPhoto ? `calc(env(safe-area-inset-top, 0px) + ${HOME_TOP_BAR_HEIGHT}px)` : 0, left: 0, right: 0, height: dissolvingPhoto ? HERO_PHOTO_HEIGHT : "100%", overflow: "hidden", zIndex: 0, maskImage: dissolvingPhoto ? `linear-gradient(180deg, #000 0%, #000 calc(100% - ${HERO_PHOTO_DISSOLVE_HEIGHT}px), transparent 100%)` : "linear-gradient(180deg, #000 0%, #000 50%, transparent 100%)", WebkitMaskImage: dissolvingPhoto ? `linear-gradient(180deg, #000 0%, #000 calc(100% - ${HERO_PHOTO_DISSOLVE_HEIGHT}px), transparent 100%)` : "linear-gradient(180deg, #000 0%, #000 50%, transparent 100%)" }}>
          <div ref={bgImgRef} style={{ position: "absolute", left: 0, right: 0, top: "-12%", height: "124%" }}>
            <OptimizedImage src={cityImg} alt="" widthRequest={800} priority srcSetWidths={SRCSET_CARD} sizes="100vw" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
          </div>
          {/* Sin velo en el diseño nuevo: la foto se ve tal cual y el
              saludo lleva sombra; la píldora del subtítulo queda
              sobre la zona ya disuelta. El velo
              anterior solo se conserva en búsqueda o fuera de la
              condición de barra de cristal. */}
          {!dissolvingPhoto && (
            <div style={{ position: "absolute", inset: 0, background: dark ? "linear-gradient(180deg, rgba(0,0,0,0.40) 0%, rgba(0,0,0,0.32) 45%, rgba(0,0,0,0.42) 100%)" : "linear-gradient(180deg, rgba(0,0,0,0.48) 0%, rgba(0,0,0,0.40) 45%, rgba(0,0,0,0.48) 100%)" }} />
          )}
        </div>
      )}

      {/* Contenido Header (Por encima del fondo) */}
      <div ref={contentRef} style={{ position: "relative", zIndex: 1, display: "flex", flexDirection: "column", flex: 1 }}>
        

        {/* ── Fila 2: Título Hero ── */}
        {!search && (() => {
          // Textos centrados (11 dic 2026, Jonathan con captura de
          // Guadalajara de noche: «Quiero que esos textos estén
          // centrados»): saludo y píldora del subtítulo heredan este
          // textAlign. Aplica igual con foto que se disuelve, sin
          // foto y en claro/oscuro; el clima va junto al buscador
          // (14 dic 2026), fuera de la píldora.
          return (
            <div style={{ display: "flex", flexDirection: "column", justifyContent: dissolvingPhoto ? "flex-end" : "center", minHeight: dissolvingPhoto ? HERO_PHOTO_HEIGHT : undefined, boxSizing: "border-box", marginBottom: 0, paddingTop: 0, paddingBottom: dissolvingPhoto ? 12 : 0, paddingLeft: dissolvingPhoto ? 20 : 10, paddingRight: dissolvingPhoto ? 20 : 10, textAlign: "center", position: "relative", zIndex: 10 }}>
              {/* Con barra de cristal el logo vive en la barra;
                  el del hero solo sale cuando no hay barra, para
                  no duplicarlo. */}
              {!glassTopBar && (
              <div style={{ marginBottom: 4 }}>
                <img 
                  src="/citymap.mx.png" 
                  alt="CityMap" 
                  width={127}
                  height={38}
                  style={{ height: 38, width: 127, objectFit: "contain", filter: (dark || hasBg) ? "brightness(0) invert(1)" : "brightness(0)", display: "block", margin: "0 auto" }} 
                />
              </div>
              )}
              <style>{`
                

                .animated-city {
                  display: inline-block;
                  font-family: 'Montserrat', sans-serif;
                  font-size: 1.1em;
                  font-weight: 800;
                  line-height: 1;
                  letter-spacing: normal;
                  padding-right: 8px;
                  background: linear-gradient(90deg, #34D399 0%, #38BDF8 25%, #818CF8 50%, #38BDF8 75%, #34D399 100%);
                  background-size: 200% auto;
                  -webkit-background-clip: text;
                  -webkit-text-fill-color: transparent;
                  animation: heroGradientFlow 8s ease-in-out 1;
                }

                /* Frase de la píldora al entrar al inicio: aparición
                   suave de solo opacidad/transform, una vez por
                   entrada y sin salto de alto (la píldora conserva
                   su línea). Sin animación continua. */
                .hero-subtitle-phrase {
                  display: inline-block;
                  animation: heroSubtitleFade 350ms ease both;
                }
                @keyframes heroSubtitleFade {
                  from { opacity: 0; transform: translateY(2px); }
                  to { opacity: 1; transform: translateY(0); }
                }
                @media (prefers-reduced-motion: reduce) {
                  .hero-subtitle-phrase { animation: none; }
                }
                
              `}</style>
              {/* Letras con sombra fuerte (11 dic 2026, Jonathan con
                  captura de Tepic en claro: las letras no se notaban
                  sobre la foto; eligió la opción A «Sombra fuerte» del
                  panel): saludo blanco con sombra oscura fuerte y
                  subtítulo blanco seminegrita con sombra, en claro y
                  oscuro. Antes el subtítulo iba oscuro en claro y se
                  perdía sobre la foto. Buscador y categorías
                  intactos; sin foto no aplica la sombra. */}
              <h1 className="text-focus-in" style={{ fontFamily: "'Montserrat', sans-serif", fontSize: dissolvingPhoto ? "clamp(26px, 7vw, 30px)" : "clamp(22px, 5.5vw, 28px)", fontWeight: 800, lineHeight: dissolvingPhoto ? 1.08 : 1.1, margin: 0, letterSpacing: "-0.5px", color: (dark || hasBg) ? "#fff" : T.text, textShadow: dissolvingPhoto ? "0 2px 14px rgba(0,0,0,0.75), 0 1px 3px rgba(0,0,0,0.8)" : undefined }}>
                {greeting} <span className={hasBg ? undefined : "animated-city"}>{cityName}</span>

              </h1>
              {/* Píldora negra translúcida (12 dic 2026, Jonathan con
                  captura de Tepic: «El subtítulo enciérralo en una
                  píldora negra para que resalte»; aceptó la variante
                  translúcida): fondo negro al 55% con ligero
                  desenfoque, texto blanco, centrada, en claro y
                  oscuro. maxWidth 100% + boxSizing para que nunca
                  se salga de pantalla.
                  Clima fuera de la píldora (14 dic 2026, Jonathan):
                  entró a la píldora ese día y salió el mismo día a
                  la derecha del buscador (ver Fila 3), para que la
                  frase pueda ser más larga. Las frases dependen de
                  la ciudad (identidad local por franja horaria; las
                  genéricas «Algo X hoy» no le gustaron) y miden
                  máximo 34 caracteres en ES e inglés (ver
                  heroSubtitle.js). La píldora es nowrap con
                  ellipsis de seguridad, para que la frase nunca se
                  parta en dos líneas ni se salga de pantalla, ni con
                  la letra grande del sistema.
                  Frase NO tocable (14 dic 2026, Jonathan): es texto
                  plano, sin botón ni enlace, sin acción al tocarla y
                  sin apariencia de botón (pointerEvents none y cursor
                  normal); el toque la atraviesa como si no estuviera.
                  La frase alterna entre las 2 de su franja cada vez
                  que se entra al inicio (sin temporizador), con una
                  aparición suave y sin salto de alto. */}
              <p style={{ margin: "8px auto 0 auto", alignSelf: "center", maxWidth: "100%", boxSizing: "border-box", padding: "6px 14px", borderRadius: 999, background: "rgba(0,0,0,0.55)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)", boxShadow: "0 2px 10px rgba(0,0,0,0.25)", fontSize: dissolvingPhoto ? "clamp(13px, 3.6vw, 14.5px)" : "clamp(13px, 3.6vw, 14px)", fontWeight: 600, lineHeight: 1.3, color: "#fff", textAlign: "center", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", pointerEvents: "none", cursor: "default", userSelect: "none", WebkitUserSelect: "none" }}>
                <span key={contextMessage} className="hero-subtitle-phrase">{contextMessage}</span>
              </p>
            </div>
          );
        })()}

        {/* ── Fila 3: Search Bar ──
            5 dic 2026 (Jonathan, captura en claro): demasiado aire entre
            el buscador y la fila de categorías — hueco medido en el
            render real a 390 px: 72,6 px del fondo de la píldora al tope
            de la fila (93,6 px hasta el icono de la categoría). TODO el
            hueco era holgura del hero por debajo del buscador: el hero
            mide 228 px por `minHeight` y el buscador terminaba en
            y≈155, así que quedaban 52,6 px de aire + 20 px de
            padding-bottom. Recortar el alto del hero acortaría el
            desvanecido (la máscara 50%→100% es relativa al contenedor),
            así que el arreglo es bajar el buscador 28 px dentro del
            mismo hero: `marginTop: 38` en vez de 10. El hueco queda en
            44,6 px (−39%), el alto del hero y el desvanecido quedan
            intactos, y el espacio que se mueve queda ENTRE el subtítulo
            y el buscador, sobre la foto — que es justo lo que Jonathan
            pidió el 4 dic («bajar el buscador para que se vea más la
            foto»). En modo búsqueda (`search`) no cambia: sigue 76.
            8 dic 2026 (Jonathan, captura de Vancouver): con el clima
            (opción A) entre el subtítulo y el buscador, ese mismo
            `marginTop: 38` deja 38 px de aire entre la línea «☀️ N°» y
            la píldora. Se recorta a 16 px (−58%): el hueco
            clima→buscador queda en 16 px y el de buscador→categorías
            pasa de 26 px a 39 px (el contenido del hero ya supera el
            `minHeight: 228`, que no se toca, y el desvanecido tampoco).
            Medido en el render real a 390 px, claro y oscuro.
            14 dic 2026: la foto compacta mide 210 px y el clima va a
            la derecha del buscador, fuera de la píldora del
            subtítulo; los márgenes del buscador no cambian (10 con
            foto que se disuelve, 16 sin ella). */}
        {/* En búsqueda con barra el margen baja de 76 a 26: el padding
            superior del hero ya creció el alto de la barra (50 px), así
            el buscador queda en la misma posición absoluta de siempre. */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, width: dissolvingPhoto ? 'auto' : '100%', margin: dissolvingPhoto ? '10px 20px 8px' : undefined, marginTop: dissolvingPhoto ? 10 : search ? (glassTopBar ? 26 : 76) : 16, zIndex: 10 }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
            <style>{`
              .hero-search-magic-container {
                position: absolute;
                top: 0; left: 0; right: 0; bottom: 0;
                border-radius: 100px;
                overflow: hidden;
                z-index: 1;
                pointer-events: none;
              }
              .hero-search-magic-container::before {
                display: none;
              }
              .hero-search-magic-inner {
                position: absolute;
                top: 0; left: 0; right: 0; bottom: 0;
                border-radius: 100px;
                /* Cristal con tinte celeste/aurora (3 dic 2026, Jonathan
                   eligió la variante D de propuestas-buscador-glass):
                   el vidrio lleva un degradado con tinte — celeste a la
                   izquierda, violeta a la derecha — sobre la foto.
                   4 dic 2026, Jonathan eligió C+A de
                   propuestas-buscador-modo-claro para el modo CLARO:
                   píldora blanca sólida #FFFFFF (sin degradado ni
                   desenfoque), borde 1.5px #C7D6F5 y sombra con tinte
                   0 4px 16px rgba(96,165,250,0.25); textos más oscuros
                   (pista #374151, palabra azul #1D4ED8, tecleado
                   #111827, lupa #1F2937). El modo OSCURO queda con la
                   variante D: celeste rgba(56,150,255,0.45) →
                   rgba(6,11,20,0.72) → violeta rgba(150,90,255,0.40),
                   blur 8px + saturate(140%) (cristal leve, 11 dic 2026), borde
                   rgba(147,197,253,0.38), texto #FFFFFF, pista #CCD6E4,
                   palabra azul #60A5FA, lupa #DBEAFE. El subtítulo
                   rotativo no se toca (el dado del botón sí se cambió el
                   6 dic 2026 por la mini ruleta, opción 2 de
                   propuestas-boton-ruleta). */
                background: ${dark ? 'linear-gradient(115deg, rgba(56,150,255,0.45), rgba(6,11,20,0.72) 55%, rgba(150,90,255,0.40))' : '#FFFFFF'};
                backdrop-filter: ${dark ? 'blur(8px) saturate(140%)' : 'none'};
                -webkit-backdrop-filter: ${dark ? 'blur(8px) saturate(140%)' : 'none'};
                box-shadow: ${dark ? '0 4px 12px rgba(0,0,0,0.1)' : '0 4px 16px rgba(96,165,250,0.25)'};
                z-index: 2;
                border: ${dark ? '1px solid rgba(147,197,253,0.38)' : '1.5px solid #C7D6F5'};
              }
              .hero-search-input {
                position: relative;
                z-index: 3;
                -webkit-appearance: none !important;
                appearance: none !important;
                background: transparent !important;
                color: ${dark ? '#FFFFFF' : '#111827'} !important;
              }
              .hero-search-input::placeholder {
                color: ${dark ? '#CCD6E4' : '#374151'} !important;
                -webkit-text-fill-color: ${dark ? '#CCD6E4' : '#374151'} !important;
                opacity: 1;
                letter-spacing: 0.2px;
              }
              .hero-search-input:focus {
                outline: 2px solid #A1A1AA !important;
                outline-offset: 2px;
                box-shadow: none !important;
              }
            `}</style>
            <div className="hero-search-magic-container">
              <div className="hero-search-magic-inner"></div>
            </div>
            <DebouncedSearchBar initialValue={search} onSearch={setSearch} dark={dark} />
        </div>

        {/* Clima a la derecha del buscador (14 dic 2026, Jonathan:
            fuera de la píldora del subtítulo, para que su frase sea
            más larga). Va entre el buscador y la mini ruleta, solo
            sin búsqueda (como la ruleta y como iba en la píldora:
            en búsqueda el widget no se monta y el estado de clima y
            hora local ya guardado se conserva). El hueco de 52 px se
            reserva desde el primer pintado para que el buscador no
            se encoja cuando el clima llega; sin coords o sin
            internet queda vacío. overPhoto solo cuando el héroe va
            sobre la foto sin disolver: con la foto que se disuelve
            la fila queda sobre el fondo de la página y manda el
            color del tema. Sigue reportando la hora local de la
            ciudad para el saludo y la frase (onCityClock); el clima
            ya no elige la frase. */}
        {!search && (
          <div style={{ width: 52, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <WeatherWidget cities={cities} activeCity={activeCity} dark={dark} hasBg={hasBg} T={T} onWeather={onWeather} onCityClock={onCityClock} besideSearch overPhoto={!dissolvingPhoto && hasBg} />
          </div>
        )}

        {/* Botón «Sorpréndeme»: mini ruleta que gira despacio (opción 2 de
            `propuestas-boton-ruleta`, elegida por Jonathan el 6 dic 2026).
            El botón es el mismo de siempre (40×40, transparente, sin borde,
            radio 12, a la derecha del clima con gap 6, solo sin búsqueda);
            solo el dado se cambió por la rueda (`MiniRouletteWheel`, los
            8 colores del modal, 34×34, una vuelta cada 16 s, quieta con
            «Reducir movimiento»). Al tocar abre el mismo modal; la ruleta
            interior del modal no se toca. */}
        {!search && onSurprise && <button type="button" aria-label={t("home_sorprendeme", "Sorpréndeme")} title={t("home_sorprendeme", "Sorpréndeme")} onClick={onSurprise}
          style={{ width: 40, height: 40, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, background: 'transparent', border: 0, borderRadius: 12, cursor: 'pointer' }}><MiniRouletteWheel /></button>}
        </div>

      </div>
    </div>

    {/* Categorías debajo de la foto — variante 12 «Google Maps · Chips
        con Más» (6 dic 2026, elección de Jonathan en
        `propuestas-barra-de-categorias`): REEMPLAZA a la variante 3
        (píldora flotante oscura). Fila sin fondo propio (transparente,
        padding 6px 12px, separación 8px, desplazamiento lateral con
        barra oculta) de píldoras blancas #fff con borde 1px #dadce0,
        texto #1f1f1f, radio 999, altura 36, padding 0 14px, icono 16 +
        gap 7, texto 14/600. La activa se invierte a negro #111 (fondo
        y borde) con texto blanco y peso 700. Al final va el chip
        «Más» (⋯) que abre una hoja inferior con TODAS las categorías
        (Explorar + las del store, con icono); elegir una filtra igual
        que tocar su chip. Decisiones al llevarla al sitio (la maqueta
        no implementa el «Más»: es inerte, y habla de 13 categorías
        sin nombrarlas): la hoja es una hoja inferior propia y la
        lista es la real del store (Explorar + todas las activas de la
        ciudad), no las 8 de la maqueta. En modo oscuro las píldoras
        se adaptan (fondo #2b2f33, borde rgba(255,255,255,.2), texto
        #e8eaed; la activa es blanca con texto #111) porque la activa
        negra #111 sería invisible sobre el fondo oscuro. Al tocar
        una categoría, la activa se centra con desplazamiento suave,
        como en la maqueta. Sin SlidingCategoryTrack: la activa ya no
        lleva punto indicador, es la propia píldora negra. */}
    {!search && <div style={{ padding: "6px 12px" }}>
          <div className="home-category-chips" style={{ display: "flex", alignItems: "center", gap: 8, overflowX: "auto", scrollbarWidth: "none", WebkitOverflowScrolling: "touch" }}>
            {!dbReady ? [1, 2, 3, 4, 5].map(i => <Sk key={i} w={76} h={36} r={999} dark={dark} style={{ flexShrink: 0 }} />)
              : [...allCats, { id: "__mas__" }].map((c) => {
                if (c.id === "__mas__") {
                  return (
                    <button
                      key="__mas__"
                      type="button"
                      aria-label={t("home_mas_categorias", "Más categorías")}
                      title={t("home_mas_categorias", "Más categorías")}
                      onClick={() => { haptic?.("light"); setMoreOpen(true); }}
                      style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, minHeight: 36, boxSizing: "border-box", padding: "0 12px", borderRadius: 999, background: dark ? "#2b2f33" : "#FFFFFF", border: `1px solid ${dark ? "rgba(255,255,255,0.2)" : "#dadce0"}`, color: dark ? "#e8eaed" : "#1f1f1f", fontSize: "1.05rem", lineHeight: 1, cursor: "pointer" }}
                    >⋯</button>
                  );
                }
                const isActive = activeCat === c.id;
                const catSlug = (c.id || "").replace(/\s+/g, '-').toLowerCase();
                const catUrl = `${buildCityPath(activeCity, cities)}${c.id === "explorar" ? "" : "/c/" + catSlug}`;

                return (
                  <a
                    href={catUrl}
                    aria-current={isActive ? "page" : undefined}
                    key={c.id}
                    onClick={(e) => {
                      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                      e.preventDefault();
                      goToCategory(c, e.currentTarget);
                    }}
                    style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none", flexShrink: 0, minHeight: 36, boxSizing: "border-box", padding: "0 14px", gap: 7, borderRadius: 999, background: isActive ? (dark ? "#FFFFFF" : "#111111") : (dark ? "#2b2f33" : "#FFFFFF"), border: `1px solid ${isActive ? (dark ? "#FFFFFF" : "#111111") : (dark ? "rgba(255,255,255,0.2)" : "#dadce0")}`, color: isActive ? (dark ? "#111111" : "#FFFFFF") : (dark ? "#e8eaed" : "#1f1f1f"), fontSize: 14, fontWeight: isActive ? 700 : 600, lineHeight: "20px", whiteSpace: "nowrap", transition: "color 180ms ease, background-color 180ms ease, border-color 180ms ease" }}
                  >
                    <Icon name={categoryIcon(c.id)} size={16} />
                    {c.label}
                  </a>
                );
              })}
          </div>
        </div>}

    {/* Hoja «Todas las categorías» del chip «Más» (variante 12, 6 dic
        2026): la maqueta no la implementa, así que la hoja es propia —
        lista completa real (Explorar + todas las activas), con icono y
        marca en la activa; elegir una navega igual que su chip y
        cierra la hoja. Se cierra con la X, tocando fuera o con
        Escape. Se monta con createPortal en document.body (patrón de
        ShareCardSheet): sin portal, un ancestro con transform rompe
        el `position: fixed` y el panel queda fuera de la pantalla. */}
    {moreOpen && createPortal((
      <div role="dialog" aria-modal="true" aria-label={t("home_todas_categorias", "Todas las categorías")} style={{ position: "fixed", inset: 0, zIndex: 100000, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
        <div aria-hidden="true" onClick={() => setMoreOpen(false)} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)" }} />
        <div style={{ position: "relative", width: "100%", maxWidth: 560, maxHeight: "70vh", overflowY: "auto", background: dark ? "#0C1424" : "#FFFFFF", color: dark ? "#F4F4F5" : "#18181B", borderRadius: "24px 24px 0 0", padding: "8px 16px calc(16px + env(safe-area-inset-bottom, 0px))", boxShadow: "0 -8px 32px rgba(0,0,0,0.3)" }}>
          <div aria-hidden="true" style={{ width: 40, height: 4, borderRadius: 999, background: dark ? "rgba(255,255,255,0.25)" : "rgba(0,0,0,0.2)", margin: "4px auto 12px" }} />
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
            <span style={{ fontSize: 17, fontWeight: 800 }}>{t("home_todas_categorias", "Todas las categorías")}</span>
            <button type="button" aria-label={t("cerrar", "Cerrar")} onClick={() => setMoreOpen(false)} style={{ width: 36, height: 36, borderRadius: 999, border: "none", background: "transparent", color: "inherit", fontSize: 16, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>✕</button>
          </div>
          {allCats.map((c) => {
            const isActive = activeCat === c.id;
            const catSlug = (c.id || "").replace(/\s+/g, '-').toLowerCase();
            const catUrl = `${buildCityPath(activeCity, cities)}${c.id === "explorar" ? "" : "/c/" + catSlug}`;
            return (
              <a
                href={catUrl}
                aria-current={isActive ? "page" : undefined}
                key={c.id}
                onClick={(e) => {
                  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                  e.preventDefault();
                  setMoreOpen(false);
                  goToCategory(c, null);
                }}
                style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 4px", textDecoration: "none", color: "inherit", fontSize: 15, fontWeight: isActive ? 800 : 600 }}
              >
                <Icon name={categoryIcon(c.id)} size={18} />
                <span style={{ flex: 1 }}>{c.label}</span>
                {isActive && <span aria-hidden="true">✓</span>}
              </a>
            );
          })}
        </div>
      </div>
    ), document.body)}
    </>
  );
});
