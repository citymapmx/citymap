// Hoja para compartir el evento como imagen (PR #152): la misma hoja
// centrada de la tarjeta de negocios (PR #147) — tarjeta con las 4
// esquinas redondeadas, entrada con scale-in-center, vista previa
// chica y botones en flujo normal al final — pero con la tarjeta del
// evento en vez de la del negocio. Al presionar Compartir se genera
// un PNG con el póster y los datos del evento, listo para
// Instagram/Facebook. El «Compartir enlace» de abajo conserva el
// comportamiento anterior (compartir la liga del evento). En web NO
// se puede publicar directo a Instagram: la hoja comparte la imagen
// con el menú del sistema o la descarga, nunca promete publicarla.
// Sin foto la tarjeta sale con el bloque de la inicial, nunca rota.
//
// Carrusel de opciones (13 dic 2026, Jonathan: «es un poco confuso la
// selección y es mejor que sea como un carrusel donde lo deslices
// para ver las opciones y abajo la descripción de cómo lo puedes
// usar»): fuera los tres selectores sueltos (formato Historia/Post,
// tema Oscura/Clara y estilo Historia Instagram/Póster libre) que se
// pisaban entre sí. Ahora se desliza entre tarjetas completas ya
// combinadas (eventShareCardOptionsForEvent: Historia/Post ×
// Oscura/Clara + Póster libre; en un deportivo sin foto Post queda
// una sola, «Post para Instagram», porque clara y oscura mostraban
// el mismo póster), cada una con su vista previa real, y
// abajo va el nombre, el tamaño y la descripción de cómo se puede
// usar (historia, post, WhatsApp…). La opción visible es la que se
// comparte/exporta, con las mismas dimensiones de siempre
// (1080×1920, 1080×1350 o el tamaño del póster). Además del swipe
// hay botones anterior/siguiente y puntos tocables. Un partido sin
// foto abre en «Post para Instagram» (el póster deportivo B/D), como antes
// abría en Post. La foto se sigue pudiendo reposicionar arrastrándola
// en vertical en la vista previa (11 nov 2026, Jonathan) en las
// opciones con foto en cover; el gesto horizontal cambia de opción.
// En Póster libre el póster va en contain y no hay nada que
// reposicionar.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useDataStore } from '../store/useDataStore.js';
import { useUIStore } from '../store/useUIStore.js';
import { getThumbUrl } from '../lib/utils.js';
import EventShareCardTemplate from './EventShareCardTemplate.jsx';
import {
  canShareImageFiles,
  clampPhotoOffset,
  isPhotoFetchable,
  shareOrDownloadPng,
} from '../lib/shareCard.js';
import {
  buildEventShareCardData,
  computeEventShareCardLayout,
  defaultEventShareCardOptionId,
  eventShareCardFileName,
  eventShareCardOptionsForEvent,
  resolveEventShareCardStyle,
  exportEventShareCardPng,
  EVENT_SHARE_CARD_FORMAT_LIST,
} from '../lib/eventShareCard.js';

const PREVIEW_W = 190;
// Alto fijo del carrusel: el de Historia a ese ancho. Post y Póster
// libre se centran en el mismo hueco, así la hoja no salta de alto al
// deslizar y la descripción y los botones no se mueven.
const CAROUSEL_H = Math.round((1920 * PREVIEW_W) / 1080);
// Deslizamiento mínimo del dedo para cambiar de opción: mismo umbral
// que el carrusel de estilos de negocios (PR #160).
const SWIPE_MIN_PX = 50;

// La tarjeta es compacta a propósito (igual que la de negocios, PR
// #144): vista previa chica y espacios apretados para que en cualquier
// teléfono se vean la vista previa y los dos botones sin tener que
// bajar. Si aparece un aviso (foto sin cargar o error) o la pantalla es
// muy chica, TODO el panel hace scroll como una unidad (sin pie sticky:
// los botones nunca quedan en medio de la vista previa).

export default function EventShareCardSheet({ event, onClose, onShareLink }) {
  const dark = useUIStore((s) => s.dark);
  const toast$ = useUIStore((s) => s.toast$);
  const cities = useDataStore((s) => s.cities);
  const [photoFailed, setPhotoFailed] = useState(false);
  // Opciones de ESTE evento, sin duplicadas (13 dic 2026, Jonathan:
  // «Estas muestran lo mismo borra una y ponle otro nombre a la
  // tarjeta»): en un deportivo sin foto Post · Oscura y Post · Clara
  // mostraban el mismo póster B/D, así que ahí queda una sola
  // tarjeta Post, «Post para Instagram». Historia clara/oscura y
  // los eventos normales sí se ven distintos y conservan las suyas
  // (eventShareCardOptionsForEvent).
  const options = eventShareCardOptionsForEvent(event, { photoFailed });
  const optionCount = options.length;
  // Opción visible del carrusel (13 dic 2026): cada tarjeta ya trae
  // formato + tema + estilo combinados. Póster deportivo: un
  // partido/serie sin foto abre directo en «Post para Instagram»
  // 1080×1350, donde va el póster B/D completo con el nombre bajo
  // cada escudo, el VS entre los logos y fecha/lugar discretos al
  // pie (defaultEventShareCardOptionId). Con foto elegida (o evento
  // normal) abre en Historia · Oscura, como siempre. La selección
  // se guarda por id: si la foto falla y Post · Clara desaparece de
  // la lista, la visible cae en «Post para Instagram» en vez de
  // saltar a otra tarjeta por el cambio de índices.
  const [selectedOptionId, setSelectedOptionId] = useState(() =>
    defaultEventShareCardOptionId(event),
  );
  const selectedIndex = options.findIndex((o) => o.id === selectedOptionId);
  const optionIndex =
    selectedIndex >= 0
      ? selectedIndex
      : Math.max(
          0,
          options.findIndex((o) => o.id === 'post-oscura'),
        );
  // Posición en la pista con clones (mismo carrusel infinito de la
  // hoja de negocios, PR #158): 0 = clon de la última opción,
  // 1..n = opciones reales, n+1 = clon de la primera. Al dar › en la
  // última la pista sigue hacia adelante hasta el clon y se resetea
  // en silencio, en vez de regresarse barriendo todas las opciones.
  const [trackPos, setTrackPos] = useState(() => optionIndex + 1);
  const [noAnim, setNoAnim] = useState(false);
  // Arrastre horizontal en curso (null = sin arrastre): la pista
  // sigue al dedo y al soltar cambia de opción si el gesto supera
  // SWIPE_MIN_PX.
  const [dragX, setDragX] = useState(null);
  // Con «reducir movimiento» la pista no desliza: cambia al instante.
  const [reduceMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
  );
  // Proporción real del póster (ancho / alto), medida al cargar la
  // foto: Póster libre adapta su tamaño a ella. Sin ella, la vista
  // previa calculaba el alto con el 4:5 por defecto y un póster más
  // alto (p. ej. el Croquetón 3:4) se recortaba por abajo con el pie
  // a medias (captura de Jonathan, 10 dic 2026). La medición vive en
  // el efecto de precarga de abajo: la plantilla sola no basta (su
  // onLoad se pierde si la imagen ya está en caché).
  const [photoAspect, setPhotoAspect] = useState(null);
  const [status, setStatus] = useState('idle'); // idle | generating | error
  const [error, setError] = useState('');
  // Desplazamiento de la foto dentro del marco (11 nov 2026, Jonathan:
  // se arrastra en la vista previa antes de guardar). { x, y } en
  // [-1, 1], 0 = centrada (comportamiento actual); solo vive en la
  // sesión de la hoja, no se guarda en la base. Viaja en exportData
  // para que la vista previa y el PNG usen el mismo valor.
  const [photoOffset, setPhotoOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef(null);

  // La opción visible manda: su formato, tema y estilo son los de la
  // vista previa, la descripción de abajo y el PNG que se comparte.
  const option = options[optionIndex];
  const themeId = option.themeId;
  const format =
    EVENT_SHARE_CARD_FORMAT_LIST.find((f) => f.id === option.formatId) ||
    EVENT_SHARE_CARD_FORMAT_LIST[0];
  const evCitySlug = String(event?.city_slug || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)[0] || '';
  const cityName = cities.find((c) => c.slug === evCitySlug)?.name || '';
  // Estilo efectivo: el de la opción visible (Festival en
  // Historia/Post, Libre en Póster libre).
  const style = resolveEventShareCardStyle(option.styleId) || 'festival';
  // Póster libre no usa formato: su tamaño es el del póster.
  const isLibre = style === 'libre';
  const data = buildEventShareCardData(event, { cityName, style });
  // Al cambiar la foto (otro evento), la proporción medida se olvida
  // y se mide la nueva precargando la misma miniatura que dibuja la
  // plantilla (getThumbUrl a 1080, igual que el canvas). No basta el
  // onLoad del <img> de la plantilla: si la imagen ya está en caché,
  // el <img> monta completo sin disparar load y la proporción se
  // quedaba en el 4:5 por defecto para siempre — con el póster
  // horizontal del Cascanueces (900×600) la vista previa dejaba dos
  // franjas vacías enormes arriba y abajo (captura de Jonathan, 10
  // dic 2026). Por eso aquí también se mide si la precarga ya está
  // completa (img.complete), y en useLayoutEffect para que el hueco
  // nazca con el alto real y no haya salto feo. Si la carga queda
  // obsoleta (otra foto), se ignora.
  useLayoutEffect(() => {
    setPhotoAspect(null);
    const url = data.photoUrl ? getThumbUrl(data.photoUrl, 1080) : null;
    if (!url) return undefined;
    let alive = true;
    const img = new Image();
    const measure = () => {
      if (!alive) return;
      if (img.naturalWidth && img.naturalHeight) {
        setPhotoAspect(img.naturalWidth / img.naturalHeight);
      }
    };
    img.onload = measure;
    img.onerror = () => {};
    img.src = url;
    // Imagen ya en caché: el load puede no dispararse; medir en el acto.
    if (img.complete) measure();
    return () => {
      alive = false;
      img.onload = null;
      img.onerror = null;
    };
  }, [data.photoUrl]);
  // Sin foto, la tarjeta sale sin esa parte (nunca rota): el fallo de
  // carga quita el dato y la geometría se recalcula sin él. El tema
  // (Oscura/Clara) viaja en el dato para que la vista previa y el PNG
  // usen los mismos colores; el desplazamiento de la foto también
  // viaja en el dato para que ambos usen la misma posición.
  let exportData = data;
  if (photoFailed) exportData = { ...exportData, photoUrl: null };
  exportData = { ...exportData, theme: themeId, photoOffset };
  // Póster libre: la proporción medida viaja en el dato para que la
  // vista previa (plantilla y hueco) y el PNG usen el tamaño real del
  // póster; sin ella, el hueco se quedaba en el 4:5 por defecto y la
  // tarjeta se recortaba por abajo con el pie a medias.
  if (isLibre && photoAspect) exportData = { ...exportData, photoAspect };

  // Vista previa de la opción visible: usa las medidas del layout, no
  // las del formato (Póster libre no tiene medidas fijas y su alto es
  // el del póster).
  const previewLayout = computeEventShareCardLayout(exportData, format);
  const previewScale = PREVIEW_W / previewLayout.width;
  const photoFrameH = previewLayout.photo.h;
  // El arrastre de la foto solo existe en los estilos con la foto en
  // cover (layout.draggable): en Póster libre el póster va en contain
  // y no hay nada que reposicionar.
  const canDragPhoto =
    Boolean(exportData.photoUrl) && !photoFailed && previewLayout.draggable;
  const photoMoved = photoOffset.x !== 0 || photoOffset.y !== 0;

  // Datos y geometría de cada tarjeta del carrusel (con los clones de
  // los extremos): cada opción se pinta con su formato, tema y estilo
  // reales, así al deslizar se ve la vista previa de verdad, no una
  // maqueta. La proporción del póster viaja también en la tarjeta de
  // Póster libre aunque no sea la visible, para que nazca con su alto
  // real y no se recorte al llegar a ella.
  const slideFor = (o) => {
    const oFormat =
      EVENT_SHARE_CARD_FORMAT_LIST.find((f) => f.id === o.formatId) ||
      EVENT_SHARE_CARD_FORMAT_LIST[0];
    let oData = buildEventShareCardData(event, {
      cityName,
      style: o.styleId,
    });
    if (photoFailed) oData = { ...oData, photoUrl: null };
    oData = { ...oData, theme: o.themeId, photoOffset };
    if (o.styleId === 'libre' && photoAspect) {
      oData = { ...oData, photoAspect };
    }
    const layout = computeEventShareCardLayout(oData, oFormat);
    // Escala para caber en el hueco del carrusel sin deformar: un
    // póster libre muy alto se achica de ancho en vez de desbordar.
    const scale = Math.min(
      PREVIEW_W / layout.width,
      CAROUSEL_H / layout.height,
    );
    return { option: o, format: oFormat, data: oData, layout, scale };
  };
  const trackSlides = [
    slideFor(options[optionCount - 1]),
    ...options.map(slideFor),
    slideFor(options[0]),
  ];

  // Cambiar de opción con los botones ‹ › (con envoltura y clones,
  // como la hoja de negocios): si la pista está en un clon (reseteo
  // pendiente) se ignora el toque para no salirse del rango.
  const goOption = (delta) => {
    if (trackPos === 0 || trackPos === optionCount + 1) return;
    const next = (optionIndex + delta + optionCount) % optionCount;
    setSelectedOptionId(options[next].id);
    if (reduceMotion) {
      setNoAnim(true);
      setTrackPos(next + 1);
      return;
    }
    setNoAnim(false);
    setTrackPos((p) => p + delta);
  };
  // Tocar un punto salta a esa opción real, nunca a un clon.
  const goToOption = (index) => {
    if (index === optionIndex) return;
    if (trackPos === 0 || trackPos === optionCount + 1) return;
    setSelectedOptionId(options[index].id);
    setNoAnim(reduceMotion);
    setTrackPos(index + 1);
  };
  // Si la lista se acorta (la foto elegida falló y Post · Clara
  // desapareció en un deportivo), la pista se reacomoda en silencio
  // sobre la opción visible, sin animación ni salto a un clon.
  const prevOptionCountRef = useRef(optionCount);
  useLayoutEffect(() => {
    if (prevOptionCountRef.current === optionCount) return;
    prevOptionCountRef.current = optionCount;
    setNoAnim(true);
    setTrackPos(optionIndex + 1);
  }, [optionCount, optionIndex]);
  // Reseteo silencioso del bucle: tras deslizar hasta un clon, la
  // pista salta a la posición real equivalente sin transición.
  useEffect(() => {
    if (reduceMotion) return undefined;
    if (trackPos !== 0 && trackPos !== optionCount + 1) return undefined;
    const t = setTimeout(() => {
      setNoAnim(true);
      setTrackPos(trackPos === 0 ? optionCount : 1);
    }, 500);
    return () => clearTimeout(t);
  }, [trackPos, optionCount, reduceMotion]);
  const trackTransition =
    reduceMotion || noAnim || dragX !== null
      ? 'none'
      : 'transform 0.5s cubic-bezier(0.32, 0.72, 0, 1)';

  // Gestos sobre el carrusel (13 dic 2026): el gesto HORIZONTAL
  // desliza entre opciones (la pista sigue al dedo y al soltar
  // cambia si supera SWIPE_MIN_PX); el gesto VERTICAL reposiciona la
  // foto dentro del marco, como antes (11 nov 2026, Jonathan), en las
  // opciones con foto en cover. Eventos de puntero (ratón y táctil en
  // uno solo, con captura para no perder el gesto). El desplazamiento
  // de la foto sigue al dedo: al arrastrar hacia abajo se ve más de
  // arriba de la foto (el offset baja), igual que al mover una foto
  // dentro de un marco; se fija a [-1, 1] con clampPhotoOffset para
  // que la ventana de origen nunca se salga de la foto.
  const onCarouselPointerDown = (e) => {
    if (status === 'generating') return;
    if (trackPos === 0 || trackPos === optionCount + 1) return;
    e.preventDefault();
    dragRef.current = {
      x: e.clientX,
      y: e.clientY,
      offsetY: photoOffset.y,
      mode: null,
      dx: 0,
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onCarouselPointerMove = (e) => {
    const start = dragRef.current;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!start.mode) {
      if (Math.abs(dx) > 10 && Math.abs(dx) >= Math.abs(dy)) {
        start.mode = 'swipe';
      } else if (Math.abs(dy) > 10) {
        start.mode = 'photo';
      } else {
        return;
      }
    }
    if (start.mode === 'swipe') {
      start.dx = dx;
      if (!reduceMotion) setDragX(dx);
    } else if (canDragPhoto) {
      const dyCard = dy / previewScale;
      setPhotoOffset((prev) => ({
        ...prev,
        y: clampPhotoOffset(start.offsetY - (2 * dyCard) / photoFrameH),
      }));
    }
  };
  const onCarouselPointerEnd = () => {
    const start = dragRef.current;
    if (start?.mode === 'swipe' && Math.abs(start.dx) > SWIPE_MIN_PX) {
      goOption(start.dx < 0 ? 1 : -1);
    }
    setDragX(null);
    dragRef.current = null;
    setIsDragging(false);
  };
  const onResetPhotoOffset = () => setPhotoOffset({ x: 0, y: 0 });

  const onExport = async () => {
    if (status === 'generating') return;
    setError('');
    setStatus('generating');
    try {
      // Si la foto no se puede leer con CORS, la tarjeta sale sin foto
      // (nunca rota): se quita y se exporta el resto.
      let dataToExport = exportData;
      if (exportData.photoUrl) {
        const ok = await isPhotoFetchable(exportData.photoUrl);
        if (!ok) {
          setPhotoFailed(true);
          dataToExport = { ...exportData, photoUrl: null };
        }
      }
      // La imagen se dibuja directo en canvas (PR #143): lo que se
      // descarga es lo mismo que la vista previa, nunca en blanco.
      const blob = await exportEventShareCardPng(dataToExport, format);
      const how = await shareOrDownloadPng(blob, eventShareCardFileName(event, format, style));
      toast$(how === 'shared' ? 'Imagen lista para compartir' : 'Imagen descargada');
      setStatus('idle');
      onClose();
    } catch (e) {
      // El usuario cerró el menú de compartir: no es un error.
      if (e?.name === 'AbortError') {
        setStatus('idle');
        return;
      }
      setStatus('error');
      setError('No se pudo crear la imagen. Revisa tu conexión e inténtalo de nuevo.');
    }
  };

  const shareLabel = canShareImageFiles() ? 'Compartir imagen' : 'Descargar imagen';

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100000,
        // Sin blur de pantalla completa (14 dic 2026, iOS: compartir
        // un deportivo sacaba pantallas de carga y salía del evento):
        // el 11 dic se quitó la propiedad estándar pero quedó la
        // variante -webkit-, así que el blur seguía SOLO en
        // Safari/WKWebView, sobre el modal + mapa/inicio keep-alive
        // y 3 plantillas de 1080 px del carrusel. Fondo oscuro
        // sólido, como el resto de paneles fluidos.
        background: 'rgba(0,0,0,0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0 16px',
        boxSizing: 'border-box',
      }}
    >
      <div
        className="scale-in-center"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: dark ? '#27272A' : '#FFFFFF',
          width: 'calc(100vw - 32px)',
          maxWidth: 460,
          borderRadius: 24,
          padding: '12px 16px calc(10px + env(safe-area-inset-bottom, 0px))',
          boxShadow: '0 24px 48px rgba(0,0,0,0.2)',
          maxHeight: '92dvh',
          overflowY: 'auto',
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 0,
          }}
        >
          <h2
            style={{
              margin: 0,
              fontSize: 18,
              fontWeight: 800,
              color: dark ? '#FAFAFA' : '#18181B',
            }}
          >
            Compartir
          </h2>
          <button
            aria-label="Cerrar"
            onClick={onClose}
            className="press"
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              fontSize: 22,
              lineHeight: 1,
              color: dark ? '#A1A1AA' : '#71717A',
              padding: 4,
            }}
          >
            ×
          </button>
        </div>

        {/* Carrusel de opciones (13 dic 2026, Jonathan): se desliza
            entre tarjetas completas ya combinadas (Historia/Post ×
            Oscura/Clara + Póster libre; en deportivo sin foto, una
            sola Post: «Post para Instagram»), cada una con su vista previa
            real. Abajo van el nombre, el tamaño y la descripción de
            cómo se puede usar la opción visible, que es la que se
            comparte. Además del swipe hay botones anterior/siguiente
            y puntos tocables. */}
        <p
          style={{
            margin: '8px 0 6px 0',
            fontSize: 12,
            fontWeight: 700,
            color: dark ? '#A1A1AA' : '#71717A',
            textAlign: 'center',
          }}
        >
          Desliza para ver las opciones
        </p>
        <div
          role="region"
          aria-roledescription="carrusel"
          aria-label="Opciones para compartir"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          <button
            aria-label="Opción anterior"
            onClick={() => goOption(-1)}
            className="press"
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              fontSize: 26,
              lineHeight: 1,
              color: dark ? '#A1A1AA' : '#71717A',
              padding: '8px 6px',
              fontFamily: 'inherit',
              flexShrink: 0,
            }}
          >
            ‹
          </button>
          <div
            onPointerDown={onCarouselPointerDown}
            onPointerMove={onCarouselPointerMove}
            onPointerUp={onCarouselPointerEnd}
            onPointerCancel={onCarouselPointerEnd}
            style={{
              width: PREVIEW_W,
              height: CAROUSEL_H,
              borderRadius: 20,
              overflow: 'hidden',
              flexShrink: 0,
              // El gesto horizontal desliza el carrusel y el vertical
              // reposiciona la foto: ninguno hace scroll del panel
              // desde la vista previa (el panel se desplaza desde el
              // resto de la hoja).
              touchAction: 'none',
              cursor: isDragging ? 'grabbing' : 'grab',
            }}
          >
            <div
              style={{
                display: 'flex',
                height: CAROUSEL_H,
                transform: `translateX(${-trackPos * PREVIEW_W + (dragX ?? 0)}px)`,
                transition: trackTransition,
              }}
            >
              {trackSlides.map((slide, i) => (
                <div
                  key={`${slide.option.id}-${i}`}
                  aria-hidden={i !== trackPos}
                  style={{
                    width: PREVIEW_W,
                    height: CAROUSEL_H,
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <div
                    style={{
                      width: Math.round(slide.layout.width * slide.scale),
                      height: Math.round(slide.layout.height * slide.scale),
                      borderRadius: 20,
                      overflow: 'hidden',
                      // Sin sombra (16 dic 2026, Jonathan: «Se ven
                      // raras esas sombras»): el hueco del carrusel
                      // mide lo mismo de ancho que la tarjeta y es
                      // más alto que Post, así que la sombra se
                      // recortaba en los lados y solo se veían dos
                      // franjas grises arriba y abajo. Borde fino
                      // neutro en su lugar, también para la tarjeta
                      // clara sobre la hoja blanca.
                      border: `1px solid ${dark ? '#3F3F46' : '#E4E4E7'}`,
                      boxSizing: 'border-box',
                      background: '#0B0B0B',
                    }}
                  >
                    {/* Solo se pinta la tarjeta visible y sus vecinas
                        (rendimiento, 13 dic 2026): las demás quedan
                        como hueco del mismo tamaño. Antes se montaban
                        las 5 opciones + 2 clones (7 plantillas de
                        1080 px escaladas, ~175 nodos y 28 <img> en un
                        partido); al deslizar solo se ve la visible y
                        un pedazo de la vecina, así que pintar el resto
                        era trabajo de DOM/pintura en vano en gama
                        baja. El hueco conserva medidas y fondo: la
                        pista no salta y al llegar a una opción su
                        vecina ya está pintada. */}
                    {Math.abs(i - trackPos) <= 1 ? (
                      <div
                        style={{
                          width: slide.layout.width,
                          height: slide.layout.height,
                          transform: `scale(${slide.scale})`,
                          transformOrigin: 'top left',
                        }}
                      >
                        <EventShareCardTemplate
                          data={slide.data}
                          format={slide.format}
                          onPhotoError={() => setPhotoFailed(true)}
                          onPhotoAspect={setPhotoAspect}
                        />
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <button
            aria-label="Opción siguiente"
            onClick={() => goOption(1)}
            className="press"
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              fontSize: 26,
              lineHeight: 1,
              color: dark ? '#A1A1AA' : '#71717A',
              padding: '8px 6px',
              fontFamily: 'inherit',
              flexShrink: 0,
            }}
          >
            ›
          </button>
        </div>

        {/* Puntos del carrusel: indican cuántas opciones hay y cuál
            se ve; tocar uno salta a esa opción. Mismo lenguaje que
            la hoja de negocios: 6 px, inactivo opacidad 0.25, activo
            píldora de 16 px, sin transición. */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 6,
            marginTop: 10,
          }}
        >
          {options.map((o, n) => (
            <button
              key={o.id}
              aria-label={`Opción ${o.label}`}
              aria-current={n === optionIndex ? 'true' : undefined}
              onClick={() => goToOption(n)}
              style={{
                width: n === optionIndex ? 16 : 6,
                height: 6,
                borderRadius: 3,
                border: 'none',
                padding: 0,
                background: dark ? '#FAFAFA' : '#18181B',
                opacity: n === optionIndex ? 1 : 0.25,
                cursor: 'pointer',
              }}
            />
          ))}
        </div>

        {/* Nombre, tamaño y descripción de uso de la opción visible
            (13 dic 2026, Jonathan: «abajo la descripción de cómo lo
            puedes usar»). aria-live: al deslizar, el lector de
            pantalla anuncia la opción nueva. */}
        <div aria-live="polite" style={{ textAlign: 'center', marginTop: 8 }}>
          <div
            style={{
              fontSize: 15,
              fontWeight: 800,
              color: dark ? '#FAFAFA' : '#18181B',
            }}
          >
            {option.label}
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: dark ? '#A1A1AA' : '#71717A',
              }}
            >
              {' · '}
              {option.sizeLabel}
            </span>
          </div>
          <p
            style={{
              margin: '4px auto 0',
              fontSize: 13,
              lineHeight: 1.45,
              color: dark ? '#A1A1AA' : '#52525B',
              maxWidth: 340,
            }}
          >
            {option.description}
          </p>
        </div>

        {canDragPhoto ? (
          <p
            style={{
              margin: '8px 0 0 0',
              fontSize: 12,
              color: dark ? '#A1A1AA' : '#71717A',
              textAlign: 'center',
            }}
          >
            Arrastra la foto hacia arriba o abajo para ajustar su posición
            {photoMoved ? (
              <>
                {' · '}
                <button
                  onClick={onResetPhotoOffset}
                  className="press"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    fontSize: 12,
                    fontWeight: 800,
                    color: dark ? '#FAFAFA' : '#18181B',
                    textDecoration: 'underline',
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  Centrar foto
                </button>
              </>
            ) : null}
          </p>
        ) : null}
        {photoFailed ? (
          <p style={{ margin: '0 0 8px 0', fontSize: 12, color: '#B45309', textAlign: 'center' }}>
            La foto no se pudo cargar: la tarjeta se genera sin foto.
          </p>
        ) : null}
        {status === 'error' && error ? (
          <p style={{ margin: '0 0 8px 0', fontSize: 13, color: '#DC2626', textAlign: 'center' }}>
            {error}
          </p>
        ) : null}

        {/* Botones en flujo normal (PR #147): nada de position sticky
            dentro del panel animado — el pie fijo partía la animación
            en dos y los botones salían a la mitad de la vista previa.
            Si la tarjeta desborda, todo el panel hace scroll junto. */}
        <div
          style={{
            marginTop: 6,
            paddingTop: 10,
            borderTop: `1px solid ${dark ? '#3F3F46' : '#E4E4E7'}`,
          }}
        >
          <button
            onClick={onExport}
            disabled={status === 'generating'}
            className="press"
            style={{
              width: '100%',
              padding: 13,
              background: '#000000',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: 16,
              fontSize: 15,
              fontWeight: 800,
              cursor: status === 'generating' ? 'wait' : 'pointer',
              opacity: status === 'generating' ? 0.7 : 1,
              fontFamily: 'inherit',
            }}
          >
            {status === 'generating' ? 'Creando imagen…' : shareLabel}
          </button>
          <button
            onClick={() => {
              if (onShareLink) onShareLink(event);
              onClose();
            }}
            className="press"
            style={{
              width: '100%',
              padding: 13,
              marginTop: 8,
              // Resalta como botón de verdad (16 dic 2026,
              // Jonathan): antes era solo texto transparente bajo
              // «Compartir imagen» y se perdía. Mismo alto y radio
              // que el principal.
              // Color del reproductor de Apple Music (16 dic 2026,
              // Jonathan: «Ponle el color que usamos para el
              // reproductor de imusic»), el mismo #FA2D48 de la
              // tarjeta «Música del artista», con texto blanco.
              background: '#FA2D48',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: 16,
              fontSize: 15,
              fontWeight: 800,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            Compartir enlace
          </button>
        </div>
      </div>
    </div>
  );
}
