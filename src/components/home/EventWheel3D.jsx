import './EventWheel3D.css';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import OptimizedImage from '../ui/OptimizedImage.jsx';
import { getThumbSrcSet, getThumbUrl, SRCSET_CARD, SRCSET_THUMB, SRCSET_WHEEL_FRONT } from '../../lib/utils.js';
import {
  WHEEL_BASE_SIZES,
  WHEEL_BASE_W,
  WHEEL_IMG_W,
  WHEEL_PRELOAD_SIZES,
  WHEEL_ROW_W,
  prefetchWheelFaces,
  wheelFrontIndex,
  wheelNearFaces,
} from '../../lib/wheelPreload.js';
import {
  WHEEL_AUTO_RESUME_MS,
  WHEEL_DRUM_FACES,
  WHEEL_FACE_H,
  WHEEL_FACE_H_MOBILE,
  WHEEL_FACE_W,
  WHEEL_FACE_W_MOBILE,
  WHEEL_PERSPECTIVE,
  WHEEL_PROJECTED_W_MOBILE_FEW,
  wheelAutoStep,
  wheelDrumGeometry,
  wheelProjectedFace,
  wheelShouldAutoRotate,
} from '../../lib/wheelMotion.js';
import EventPosterFallback from './EventPosterFallback.jsx';
import { whenFirstScreenReady } from '../../lib/homeReadiness.js';
import { faceBrightness, normalizeAngleDeg, springSettled, springStep } from '../../lib/spring.js';
import { useTranslation } from '../../hooks/useTranslation.js';

// Rueda 3D de eventos para el inicio global y las páginas de ciudad,
// opción #5 elegida por Jonathan (PR #192): un cilindro con tarjetas de
// SOLO IMAGEN — el póster completo, sin título, fecha ni precio encima —
// casi pegadas entre sí, que gira solo de forma continua y fluida (una
// vuelta en ~33 s). Debajo de la rueda van los puntos y el nombre del
// evento de enfrente en mayúsculas. Sin chevrones (PR #194): se navega
// con los puntos, el giro automático o el arrastre. El giro se pausa al
// pasar el mouse, al tocar, al esconder la pestaña o al salir de la
// pantalla (27 nov 2026, parpadeo al bajar), y se reanuda solo unos
// segundos después de un salto manual (punto o lanzamiento
// con el dedo). Con prefers-reduced-motion no gira solo.
//
// El giro continuo lo mueve un bucle requestAnimationFrame (el tambor
// avanza a velocidad constante); los saltos manuales y los lanzamientos
// siguen usando el resorte físico de antes, que se asienta con un leve
// sobrepaso. La cara del frente brilla más y las vecinas se apagan un
// poco con un velo negro de opacidad, como en el Coverflow — nunca con
// `filter`, que parpadeaba en el teléfono (PR #194).
const MAX_FACES = 10;

// Con pocos eventos no hay tambor: de 1 a 3 van en una fila horizontal
// deslizable con las tarjetas a tamaño completo (opción B elegida por
// Jonathan, 13 Nov 2026: con 3 o menos, la rueda se veía chica con mucho
// hueco vacío); con 4 o más queda la rueda 3D. Umbral con nombre para
// ajustarlo fácil después.
export const WHEEL_ROW_MAX_EVENTS = 3;

// Placeholder de una cara mientras su póster carga (nunca una tarjeta
// negra vacía): fondo claro u oscuro según el tema + el shimmer del repo
// (.skel-shimmer) + el título del evento. Va DEBAJO del <img> (que lo
// tapa al cargar, con su fundido de opacidad) y encima del fondo #111 de
// la cara. El título es solo texto: la fecha va en la píldora superior
// de la cara (datePillTag), no en el placeholder.
function WheelFacePlaceholder({ title, dark }) {
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: dark ? '#232326' : '#e8ecf0', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, overflow: 'hidden' }}>
      <div className="skel-shimmer" />
      <span style={{ position: 'relative', color: dark ? '#fff' : '#333', fontSize: 15, fontWeight: 800, lineHeight: 1.35, textAlign: 'center', overflowWrap: 'anywhere' }}>{title}</span>
    </div>
  );
}

export default function EventWheel3D({ events, onSelect, cityName, citySlug = null, pillLabel, heading, datePill, T = {} }) {
  const { t } = useTranslation();
  // Título por defecto en t(): el llamador puede pasar su propio heading
  // (la página de ciudad pasa el suyo); si no, se traduce aquí. Sin
  // subtítulo (PR #196): el encabezado es solo el título de sección, con
  // el mismo tamaño y estilo que los demás títulos de la página.
  const headingText = heading ?? t('home_proximos_eventos', 'Próximos eventos');
  const items = (events || []).slice(0, MAX_FACES);
  const n = items.length;
  const [rotation, setRotation] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const [canHover] = useState(() => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(hover: hover) and (pointer: fine)').matches));
  const [reducedMotion] = useState(() => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches));
  // ¿Se ve la rueda en pantalla? (27 nov 2026, parpadeo blanco al bajar:
  // el tambor giraba solo a 60 fps aunque ya no se viera — churn del
  // compositor justo mientras se hace scroll, además de batería.) Con
  // IntersectionObserver sobre la sección, «fuera de vista» es una
  // condición más de pausa (como hover, arrastre o pestaña oculta): el
  // bucle rAF se para y se reanuda al volver a verse. Sin
  // IntersectionObserver (o sin DOM, en las pruebas) se asume visible.
  const [inView, setInView] = useState(true);
  // Formato corto de la tarjeta: nominal 162 px en escritorio, 140 px en
  // teléfono (la perspectiva la magnifica a ~263 px y ~209 px al frente).
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(max-width: 640px)').matches));
  useEffect(() => {
    const mq = typeof window !== 'undefined' ? window.matchMedia?.('(max-width: 640px)') : null;
    if (!mq) return;
    const onChange = () => setIsMobile(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  const faceW = isMobile ? WHEEL_FACE_W_MOBILE : WHEEL_FACE_W;
  const faceH = isMobile ? WHEEL_FACE_H_MOBILE : WHEEL_FACE_H;
  const indexRef = useRef(0);
  const rotationRef = useRef(0);
  const velocityRef = useRef(0);
  const targetRef = useRef(null);
  const rafRef = useRef(null);
  const dragRef = useRef(null);
  const movedRef = useRef(false);
  const resumeTimerRef = useRef(null);
  const holdUntilRef = useRef(0);
  // Espejos en refs de lo que el bucle de animación necesita leer sin
  // quedarse con un cierre viejo.
  const pausedRef = useRef(false);
  const draggingRef = useRef(false);
  const tabHiddenRef = useRef(false);
  const inViewRef = useRef(true);
  const nRef = useRef(n);
  const stepRef = useRef(0);
  const reducedMotionRef = useRef(reducedMotion);

  const step = n >= 3 ? 360 / n : 0;
  // Geometría del tambor (ver wheelDrumGeometry): con 10 eventos es la
  // de siempre (cara 162x212 nominal, radio 249 px en escritorio; 140x184
  // y 215 px en teléfono). Con menos eventos la cara se ensancha y el
  // radio se achica para que las vecinas queden PEGADAS al frente — con
  // el radio fijo de la #290 quedaba ~60 px de aire entre tarjetas en
  // Tepic (7 eventos) — y la cara del frente se sigue viendo igual de
  // grande que en el inicio global. El tamaño va en línea en cada cara
  // (el CSS trae el nominal de 10 caras como base).
  //
  // A sangre en teléfono: con menos de 10 eventos la referencia de
  // siempre (frente a 209 px) dejaba el tambor en ~185 px a cada lado
  // del centro en una pantalla de 390 (mitad 195 px): las tarjetas ya
  // estaban juntas pero no llegaban a los extremos. En teléfono se pasa
  // la referencia ancha (WHEEL_PROJECTED_W_MOBILE_FEW, 230 px): la cara
  // del frente se ve más grande (~229x302 con 7 eventos) y el tambor
  // abarca 199 px a cada lado, así las laterales se cortan por los
  // bordes de la pantalla como en el global. El global (10 eventos) y
  // el escritorio no cambian.
  const drum = wheelDrumGeometry(
    faceW,
    faceH,
    n,
    WHEEL_PERSPECTIVE,
    isMobile && n < WHEEL_DRUM_FACES ? WHEEL_PROJECTED_W_MOBILE_FEW : null,
  );
  const radius = drum.radius;
  // Alto de la escena: con la perspectiva de 650 px la cara del frente
  // se ve más alta (~344 px en escritorio, ~275 px en teléfono) que la
  // escena del CSS (306 px / 262 px). La escena crece solo cuando hace
  // falta, en escritorio y en teléfono: el tambor no se sale por arriba
  // ni tapa el título, y los puntos quedan debajo con su margen.
  // Con 10 eventos la escena queda en ~360 px en escritorio y ~291 px
  // en teléfono; con pocos eventos en teléfono, ~318 px.
  const viewportHeight = Math.max(
    isMobile ? 262 : 306,
    wheelProjectedFace(drum.faceW, drum.faceH, n).h + 16,
  );

  useEffect(() => {
    nRef.current = n;
    stepRef.current = step;
    reducedMotionRef.current = reducedMotion;
  }, [n, step, reducedMotion]);

  // Observador de visibilidad: ref de callback porque la sección cambia
  // entre la fila (n <= 3) y el tambor, así que el observador se vuelve
  // a colgar en cada cambio de sección.
  const observerRef = useRef(null);
  const observeSection = useCallback((el) => {
    if (observerRef.current) { observerRef.current.disconnect(); observerRef.current = null; }
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => {
      const visible = entries.some((e) => e.isIntersecting);
      inViewRef.current = visible;
      setInView(visible);
    });
    io.observe(el);
    observerRef.current = io;
  }, []);
  useEffect(() => () => { observerRef.current?.disconnect(); }, []);

  // Caras con <img> montada: las cercanas al frente ahora (la del frente y
  // 3 a cada lado, wheelNearFaces) más las que ya estuvieron cerca
  // (loadedFacesRef): una vez cargada, la cara no se desmonta para que el
  // póster no parpadee en cada giro. Las caras de atrás no montan imagen
  // hasta que el giro las acerca (ver wheelPreload.js). La base que se
  // monta es de 400 px (WHEEL_BASE_W); la cara del frente lleva además
  // una segunda imagen a 800 px encima (ver el render), que se funde al
  // cargar sin tapar nunca la base.
  const frontIdx = n >= 3 ? wheelFrontIndex(rotation, step, n) : 0;
  const nearFaces = n >= 3 ? wheelNearFaces(frontIdx, n) : [];
  const loadedFacesRef = useRef(new Set());
  // Las imágenes que van a entrar se precargan por adelantado (la nítida
  // de las vecinas y la base de las siguientes): el efecto lee los items
  // por ref para no re-dispararse en cada fotograma del giro.
  const itemsRef = useRef(items);
  useEffect(() => { itemsRef.current = items; });
  // 2 dic 2026 (rendimiento gama baja): la precarga de las vecinas caía
  // en la misma ráfaga que las ~26 fotos de la primera pantalla. En la
  // página de ciudad (con citySlug) espera a que la primera pantalla
  // esté pintada con fotos (tope 8 s): las caras 4–7 tardan ~13 s en
  // llegar al frente, así que hay margen. Sin citySlug (muro global)
  // sigue como antes: precarga inmediata.
  const wheelWarmupRef = useRef(null);
  // Al cambiar de ciudad la espera se cancela y vuelve a empezar: la
  // primera pantalla de la ciudad nueva aún no está pintada.
  useEffect(() => () => {
    if (typeof wheelWarmupRef.current === 'function') wheelWarmupRef.current();
    wheelWarmupRef.current = null;
  }, [citySlug]);
  useEffect(() => {
    const s = loadedFacesRef.current;
    wheelNearFaces(frontIdx, n).forEach((i) => s.add(i));
    if (wheelWarmupRef.current === 'ready' || !citySlug || typeof document === 'undefined') {
      prefetchWheelFaces(itemsRef.current, frontIdx);
      return;
    }
    if (!wheelWarmupRef.current) {
      wheelWarmupRef.current = whenFirstScreenReady(document, citySlug, () => {
        wheelWarmupRef.current = 'ready';
        prefetchWheelFaces(itemsRef.current, wheelFrontIndex(rotationRef.current, stepRef.current, nRef.current));
      }, { maxWaitMs: 8000 });
    }
  }, [frontIdx, n, citySlug]);

  const setPausedBoth = useCallback((v) => {
    pausedRef.current = v;
    setPaused(v);
  }, []);
  const setDraggingBoth = useCallback((v) => {
    draggingRef.current = v;
    setDragging(v);
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  }, []);

  // Un solo bucle: integra el resorte si hay un salto en marcha; si no,
  // avanza el giro continuo; si no hay nada que animar, se para (lo vuelve
  // a arrancar el efecto de abajo o el temporizador de reanudación).
  const ensureLoop = useCallback(() => {
    if (rafRef.current || typeof window === 'undefined') return;
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      // Sin tambor no hay nada que girar (fila de pocos eventos): el
      // bucle se para en vez de re-renderizar a 60 fps sin hacer nada.
      if (nRef.current <= WHEEL_ROW_MAX_EVENTS) {
        rafRef.current = null;
        return;
      }
      const target = targetRef.current;
      if (target) {
        const s = springStep(rotationRef.current, velocityRef.current, target.rotation, dt);
        rotationRef.current = s.x;
        velocityRef.current = s.v;
        setRotation(s.x);
        // La cara del frente se confirma cuando el póster casi llegó.
        if (Math.abs(s.x - target.rotation) < 8 && indexRef.current !== target.index) {
          indexRef.current = target.index;
        }
        if (springSettled(s.x, s.v, target.rotation)) {
          rotationRef.current = target.rotation;
          velocityRef.current = 0;
          setRotation(target.rotation);
          if (indexRef.current !== target.index) {
            indexRef.current = target.index;
          }
          targetRef.current = null;
          // El giro solo se reanuda tras la pausa: si el bucle se para
          // aquí, el temporizador lo vuelve a arrancar.
          holdUntilRef.current = performance.now() + WHEEL_AUTO_RESUME_MS;
          setHeld(true);
          if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
          resumeTimerRef.current = setTimeout(() => {
            setHeld(false);
            ensureLoop();
          }, WHEEL_AUTO_RESUME_MS);
          rafRef.current = null;
          return;
        }
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      if (wheelShouldAutoRotate({
        paused: pausedRef.current,
        dragging: draggingRef.current,
        tabHidden: tabHiddenRef.current,
        reducedMotion: reducedMotionRef.current,
        hasTarget: false,
        heldUntil: holdUntilRef.current,
        now,
        inView: inViewRef.current,
      })) {
        rotationRef.current = wheelAutoStep(rotationRef.current, dt);
        // La rotación se mantiene en una vuelta para que el número no
        // crezca sin límite (360° es múltiplo del paso: mismo ángulo).
        if (rotationRef.current <= -360) rotationRef.current += 360;
        const front = nRef.current >= 3 ? wheelFrontIndex(rotationRef.current, stepRef.current, nRef.current) : 0;
        if (front !== indexRef.current) indexRef.current = front;
        setRotation(rotationRef.current);
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      rafRef.current = null;
    };
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  // Arranca (o reanuda) el giro al montar y cada vez que cambia algo que
  // lo pausa; al desmontar se cancela el bucle y el temporizador. Sin
  // tambor (fila de pocos eventos) no se arranca: no hay nada que girar.
  // Fuera de vista tampoco se arranca: el tick lo pararía en el primer
  // fotograma, así que ni se pide el rAF.
  useEffect(() => {
    if (n > WHEEL_ROW_MAX_EVENTS && inView) ensureLoop();
  }, [paused, dragging, tabHidden, reducedMotion, n, inView, ensureLoop]);
  useEffect(() => () => {
    stopLoop();
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
  }, [stopLoop]);

  // Gira a la cara target por el camino más corto, desde donde esté el
  // tambor (puede ir a mitad de giro). v0 es la velocidad inicial en
  // grados por segundo: 0 en un paso normal, la del lanzamiento al soltar.
  const goTo = useCallback((target, v0 = 0) => {
    if (n <= WHEEL_ROW_MAX_EVENTS) return;
    const nextIndex = ((target % n) + n) % n;
    const currentTarget = targetRef.current;
    if (currentTarget && currentTarget.index === nextIndex && rafRef.current) return;
    const snapped = -nextIndex * step + 360 * Math.round((rotationRef.current + nextIndex * step) / 360);
    // Ya está ahí: solo se salta el resorte si el tambor ya está (casi) en
    // la rotación objetivo. Si quedó descentrado tras un arrastre corto,
    // el resorte lo vuelve al centro en vez de dejarlo torcido.
    if (!rafRef.current && Math.abs(snapped - rotationRef.current) < 0.5) return;
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    setHeld(false);
    targetRef.current = { index: nextIndex, rotation: snapped };
    // Si el resorte ya va en marcha, conserva su velocidad (el giro sigue
    // fluido al cambiar de objetivo); solo se fija v0 al arrancar parado.
    if (!rafRef.current) velocityRef.current = v0;
    if (reducedMotion) {
      rotationRef.current = snapped;
      velocityRef.current = 0;
      indexRef.current = nextIndex;
      targetRef.current = null;
      setRotation(snapped);
      return;
    }
    ensureLoop();
  }, [n, step, reducedMotion, ensureLoop]);

  // Salto manual (punto): resorte a esa cara; el giro solo se
  // reanuda solo tras la pausa (ver el bucle).
  const jumpTo = useCallback((target) => goTo(target), [goTo]);

  useEffect(() => {
    const onVis = () => {
      tabHiddenRef.current = document.hidden;
      setTabHidden(document.hidden);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const onPointerDown = (e) => {
    if (n <= WHEEL_ROW_MAX_EVENTS) return;
    stopLoop();
    targetRef.current = null;
    velocityRef.current = 0;
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    dragRef.current = { x: e.clientX, rotation: rotationRef.current, t: performance.now(), v: 0 };
    movedRef.current = false;
    setDraggingBoth(true);
    setPausedBoth(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const now = performance.now();
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 8) movedRef.current = true;
    const next = d.rotation + dx * 0.35;
    const dt = Math.max(now - d.t, 1);
    const instV = ((next - rotationRef.current) / dt) * 1000;
    d.v = d.v * 0.6 + instV * 0.4;
    d.t = now;
    rotationRef.current = next;
    setRotation(next);
  };

  const onPointerUp = (e) => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    setDraggingBoth(false);
    setPausedBoth(false);
    if (!movedRef.current) {
      const el = typeof document !== 'undefined' ? document.elementFromPoint(e.clientX, e.clientY) : null;
      const face = el?.closest?.('[data-face]');
      if (face) {
        const i = Number(face.dataset.face);
        if (i === indexRef.current) onSelect?.(items[i]);
        else goTo(i);
      }
      return;
    }
    // Inercia: proyecta a dónde iría con la velocidad que lleva y cae en
    // la cara más cercana, con esa velocidad como arranque del resorte.
    const v0 = Math.max(-1400, Math.min(1400, d.v));
    const projected = rotationRef.current + v0 * 0.22;
    const target = ((Math.round(-projected / step) % n) + n) % n;
    goTo(target, v0);
  };

  // Encabezado: solo el título de sección, mismo tamaño (22 px) y estilo
  // que los demás títulos de la página (PR #196): mayúsculas y centrado.
  // Sin enlace «Ver todos los eventos» (27 nov 2026, Jonathan): se quita
  // de encima de la rueda; la lista completa sigue en la pestaña Eventos.
  const header = (
    <header style={{ margin: '0 20px 16px', textAlign: 'center' }}>
      <h2 style={{ margin: 0, fontFamily: 'var(--heading)', fontSize: 22, fontWeight: 900, letterSpacing: '-0.5px', textTransform: 'uppercase', color: T.text }}>{headingText}</h2>
    </header>
  );

  // Etiqueta discreta al pie del póster: solo en la hilera simple (menos
  // de 3 eventos, sin tambor): la ciudad (inicio global) o la fecha del
  // evento (página de ciudad, vía pillLabel). En el tambor las tarjetas
  // son solo imagen, sin texto encima.
  const pill = (item) => {
    const label = pillLabel ? pillLabel(item) : cityName?.(item.citySlug);
    if (!label) return null;
    return <span className="event-wheel-city" aria-hidden="true">{label}</span>;
  };

  // Píldora de fecha en la parte superior de TODAS las tarjetas,
  // centrada (27 nov 2026, Jonathan): «Hoy», «Mañana» o día de la semana
  // + número («Martes 27»). Reemplaza la píldora «ES HOY», que solo se
  // pintaba en las de hoy. El texto lo calcula el llamador con
  // formatWheelDayPill (src/lib/eventListing.js) en la zona horaria de
  // la ciudad del evento; sin esa prop no se pinta nada. Más compacta
  // que la anterior (8 px, padding 3px 8px, radio 8, top 6, en vez de
  // 9 px, 4px 10px, radio 10, top 8) y SIN mayúsculas: las etiquetas ya
  // vienen con mayúscula inicial («Martes 27», no «MARTES 27»).
  // El fondo sigue siendo #111111 con sombra, como la píldora de cuenta
  // atrás del popup de evento en el mapa (src/views/MapView.jsx).
  const datePillTag = (item) => {
    const label = datePill?.(item);
    if (!label) return null;
    return <span aria-hidden="true" style={{ position: 'absolute', top: 6, left: '50%', transform: 'translateX(-50%)', zIndex: 5, background: '#111111', color: '#fff', padding: '3px 8px', borderRadius: 8, fontSize: 8, fontWeight: 800, lineHeight: 1.2, letterSpacing: 0.5, boxShadow: '0 2px 8px rgba(0, 0, 0, 0.5)', whiteSpace: 'nowrap', pointerEvents: 'none' }}>{label}</span>;
  };

  if (n === 0) return null;

  // Con pocos eventos no hay tambor: fila horizontal deslizable con las
  // tarjetas a tamaño completo. El scroll con snap es el indicador (sin
  // puntos de la rueda): se ve una tarjeta casi entera y un pico de la
  // siguiente, como las demás filas del inicio (TopImperdibles). La
  // tarjeta mide min(78%, 300px): a 300 px CSS y 3x en teléfono son
  // ~900 px de dispositivo, así que el póster va a 800 px (SRCSET_CARD),
  // no a 400 px: a 400 se veía blando, igual que le pasaba a la cara del
  // frente de la rueda (PR #264).
  //
  // Con UN solo evento la tarjeta quedaba pegada a la izquierda con todo
  // el hueco vacío a la derecha (captura de Jonathan, 21 Nov 2026): se
  // centra la fila y el snap pasa a 'center'. Solo con n === 1: con 2 o
  // 3 el centrado rompería el scroll (el contenido que rebasa se corta
  // por la izquierda y no se alcanza).
  if (n <= WHEEL_ROW_MAX_EVENTS) {
    const single = n === 1;
    return (
      <section ref={observeSection} style={{ marginBottom: 16 }}>
        {header}
        <div className="event-wheel-row scroll-fade-x" style={{ display: 'flex', gap: 12, overflowX: 'auto', scrollSnapType: 'x mandatory', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none', margin: '0 -20px', padding: '0 20px 16px', justifyContent: single ? 'center' : undefined }}>
          {items.map((item) => (
            <article key={item.key} onClick={() => onSelect?.(item)} style={{ flex: '0 0 min(78%, 300px)', scrollSnapAlign: single ? 'center' : 'start', borderRadius: 16, overflow: 'hidden', background: '#111', cursor: 'pointer' }}>
              <div style={{ position: 'relative', aspectRatio: '3 / 4' }}>
                {item.img ? (<><WheelFacePlaceholder title={item.title} dark={T.dark} /><OptimizedImage src={item.img} alt={item.title || ''} widthRequest={WHEEL_ROW_W} srcSetWidths={SRCSET_CARD} sizes="(max-width: 640px) 78vw, 300px" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', position: 'relative' }} /></>) : <EventPosterFallback title={item.title} radius={0} />}
                {pill(item)}
                {datePillTag(item)}
              </div>
            </article>
          ))}
        </div>
      </section>
    );
  }

  const frontItem = items[frontIdx];

  return (
    <section ref={observeSection} className="event-wheel" aria-label={headingText}>
      {header}
      <div
        className={`event-wheel-viewport${dragging ? ' event-wheel-dragging' : ''}`}
        style={{ perspective: `${WHEEL_PERSPECTIVE}px`, height: viewportHeight }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onMouseEnter={() => { if (canHover) setPausedBoth(true); }}
        onMouseLeave={() => { if (canHover) setPausedBoth(false); }}
      >
        <div className="event-wheel-drum" style={{ transform: `rotateY(${rotation}deg)` }}>
          {items.map((item, i) => {
            const angle = normalizeAngleDeg(i * step + rotation);
            // Sin imagen montada hasta que la cara se acerca al frente:
            // la cara muestra el placeholder (shimmer + título), nunca
            // el fondo oscuro vacío. La base es de 400 px y la cara del
            // frente lleva encima la versión nítida a 800 px, que se
            // funde al cargar sin tapar nunca la base (si tarda o falla,
            // la base sigue viéndose).
            const faceLoaded = loadedFacesRef.current.has(i) || nearFaces.includes(i);
            const isFront = i === frontIdx;
            // Oscurecido de la cara lateral SIN filter: antes iba un
            // `filter: brightness(...)` en línea que cambiaba en cada
            // fotograma (el tambor gira a 60 fps) y obligaba al navegador
            // a re-rasterizar las 10 caras sin parar; en el teléfono, al
            // hacer scroll, el compositor no daba abasto y la sección
            // parpadeaba en blanco y negro (PR #194). Ahora la sombra es
            // un velo negro con opacidad —propiedad que el compositor
            // mueve sin re-rasterizar— y el resultado es idéntico:
            // velo negro al (1 - brillo) sobre la imagen da rgb*brillo,
            // lo mismo que brightness(brillo).
            const shadeOpacity = Math.round((1 - faceBrightness(angle, T.dark)) * 100) / 100;
            return (
              <div key={item.key} data-face={i} className="event-wheel-face" style={{ transform: `rotateY(${i * step}deg) translateZ(${radius}px)`, width: drum.faceW, height: drum.faceH, marginLeft: -drum.faceW / 2, marginTop: -drum.faceH / 2 }}>
                {item.img
                  ? (<>
                    <WheelFacePlaceholder title={item.title} dark={T.dark} />
                    {faceLoaded ? (<>
                      <OptimizedImage src={item.img} alt={item.title || ''} widthRequest={WHEEL_BASE_W} priority={i === 0} srcSetWidths={SRCSET_THUMB} sizes={WHEEL_BASE_SIZES} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', position: 'relative' }} />
                      {isFront ? <img className="event-wheel-front-img" src={getThumbUrl(item.img, WHEEL_IMG_W)} srcSet={getThumbSrcSet(item.img, SRCSET_WHEEL_FRONT)} sizes={WHEEL_PRELOAD_SIZES} alt="" aria-hidden="true" loading="eager" fetchPriority="high" decoding="async" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block', opacity: 0, transition: 'opacity 0.3s ease-out', pointerEvents: 'none' }} onLoad={(e) => { e.currentTarget.style.opacity = '1'; }} onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                      : null}
                    </>) : null}
                  </>)
                  : <EventPosterFallback title={item.title} radius={12} dark={T.dark} />}
                <span className="event-wheel-shade" aria-hidden="true" style={{ opacity: shadeOpacity }} />
                {datePillTag(item)}
              </div>
            );
          })}
        </div>
      </div>
      <footer className="event-wheel-footer">
        <div className="event-wheel-dots" role="group" aria-label={t('home_rueda_eventos', 'Eventos')}>
          {items.map((item, i) => (
            <button
              key={item.key}
              type="button"
              className={`event-wheel-dot${i === frontIdx ? ' event-wheel-dot-active' : ''}`}
              style={{ background: i === frontIdx ? (T.text || '#111') : 'rgba(128,128,128,0.45)' }}
              aria-label={`${t('home_rueda_ir_evento', 'Ir al evento')} ${i + 1}`}
              aria-current={i === frontIdx || undefined}
              onClick={() => jumpTo(i)}
            />
          ))}
        </div>
        <div className="event-wheel-nav">
          <button type="button" className="event-wheel-front-name" style={{ color: T.text }} onClick={() => onSelect?.(frontItem)}>{frontItem?.title || ''}</button>
        </div>
      </footer>
    </section>
  );
}
