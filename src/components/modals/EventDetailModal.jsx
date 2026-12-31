import { useEffect, useLayoutEffect, useRef, useCallback, useState, Suspense } from 'react';
import { lazyWithTimeout } from '../../lib/lazyWithTimeout.js';
import { ErrorBoundary } from '../ErrorBoundary.jsx';
import { useLocation, useNavigate } from 'react-router-dom';
import { m, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useUIStore } from '../../store/useUIStore';
import { getT, FONT_BIZ, CITY_TZ } from '../../lib/constants';
import { getThumbUrl } from '../../lib/utils';
import { eventUrl } from '../../lib/eventUrls';
import { eventCalendarDay, isPastEvent, upcomingEvents, formatEventCardDate, eventsDateFilterOr } from '../../lib/eventListing';
import { getCityFilterOr } from '../../store/useDataStore';
import { sb, cloudUpload, cloudDelete } from '../../lib/supabase';
import { EVENT_IMAGE_OPTIMIZE, resolveOptimizeOptions, shouldOptimizeImage } from '../../lib/imageOptimize.js';
import Icon from '../ui/Icon';
import TwinklingStars from '../ui/TwinklingStars.jsx';
import AppDownloadBadges from '../AppDownloadBadges.jsx';
import SaveHeartButton from '../ui/SaveHeartButton.jsx';
import EventPoster from '../detail/EventPoster.jsx';
import SportsEventPoster from '../events/SportsEventPoster.jsx';
import SportsSharePoster from '../events/SportsSharePoster.jsx';
import { sportsPosterForEvent, isSportsEvent } from '../../lib/sportsEvent.js';
import { buildSportsSharePoster } from '../../lib/sportsShare.js';
import EventInformation, { EventTicketBar } from '../detail/EventInformation.jsx';
import PrivateEventRsvp from '../detail/PrivateEventRsvp.jsx';
import PrivateEventChat from '../detail/PrivateEventChat.jsx';
import { isPrivateEvent, isPrivateEventHost, privateEventUrl, summarizeRsvps, heroDateParts, deletePrivateEvent, PRIVATE_EVENT_DELETED_EVENT } from '../../lib/privateEvents';
import { getEventPrice, getEventPriceAmount, formatEventTime12h, getEventMusicQuery, getEventMusicFallbackQuery, loadMusicTracks } from '../../lib/eventDetails.js';
import { SPRING_UI } from '../../lib/spring.js';
import { useAuthStore } from '../../store/useAuthStore';
import { useTranslation } from '../../hooks/useTranslation.js';
import { localizedTitle, localizedDescription } from '../../lib/i18nContent.js';

// Rediseño claro estilo Luma (solo eventos privados vigentes en modo claro;
// el modo oscuro queda como estaba). El tinte del fondo vive en UNA sola
// constante: cambiar LUMA_TINT_TOP cambia todo el degradado del modal.
const LUMA_TINT_TOP = '#E7F1EA';

// Rojo oficial de Apple Music: FONDO de la tarjeta «Música del artista»
// (colores invertidos, PR #195: la tarjeta es un bloque rosa para que
// resalte y no se vea igual a todo lo demás; los botones y el distintivo
// van en negro y los textos en blanco, en modo claro y en modo oscuro).
const APPLE_MUSIC_RED = '#FA2D48';
const APPLE_MUSIC_BLACK = '#000000';

import { useAppContext } from '../../context/AppContext';
import { useDataStore } from '../../store/useDataStore';

// Tarjeta para compartir el evento como imagen (PR #152): la misma hoja
// centrada de los negocios, con los 5 estilos según el tipo de evento.
// lazyWithTimeout y no React.lazy (14 dic 2026, iOS: compartir un
// deportivo sacaba pantallas de carga y salía del evento): React.lazy
// guarda para siempre la promesa rechazada, así que un chunk que
// fallaba tras un despliegue tiraba el error al boundary GLOBAL, que
// reintentaba con pantallas de carga y recargaba la app entera,
// perdiendo el evento. Con lazyWithTimeout el fallo se limpia y el
// boundary local de abajo reintenta en el lugar, sin salir del evento.
const EventShareCardSheet = lazyWithTimeout(() => import('../EventShareCardSheet.jsx'));

// Datos del póster B/D del encabezado de la ficha deportiva sin foto
// (Jonathan, 13 dic 2026): el diseño completo del compartir — liga,
// nombre bajo cada escudo con el VS entre los logos y las letras
// chicas de la preview B, fecha pequeña y lugar discretos al pie, hora y
// precio desde solo si hay, y logo citymap. Sin hora/precio las
// líneas no van. La foto elegida en el picker manda (sportsPoster
// ya es null con foto) y el deportivo genérico sin «vs» se queda
// con la plantilla centrada.
function sportsShareForDetail(ev, sportsPoster, cityName, price, priceAmount) {
  if (!sportsPoster || sportsPoster.generic) return null;
  return buildSportsSharePoster(ev, sportsPoster, {
    cityName,
    timeText: [formatEventTime12h(ev.time), formatEventTime12h(ev.end_time)].filter(Boolean).join(' – '),
    priceText: price?.free ? 'Entrada gratuita' : priceAmount ? `Boletos desde ${priceAmount}` : '',
    // La cuenta atrás («¡Faltan X días!») se queda en la ficha;
    // en las tarjetas que se comparten no va (15 dic 2026).
    withCountdown: true,
  });
}

// Miniatura de las listas de próximos eventos de la ficha («Más
// eventos» y, en eventos pasados, «Próximos eventos»): la foto
// manda; sin foto, un evento deportivo pinta el mini póster con
// escudos igual que en lista/ficha (Jonathan, 17 dic 2026: los
// partidos de «Más eventos en Guadalupe» salían con el icono gris
// de calendario porque aquí solo se miraba img_url/img y nunca se
// llamaba sportsPosterForEvent). Sin foto y sin póster deportivo
// se conserva el respaldo de siempre: icono de calendario.
export function UpcomingEventThumb({ event, size = 72, T }) {
  const thumb = event?.img_url || event?.img;
  if (thumb) {
    return (
      <img
        src={getThumbUrl(thumb, 200)}
        alt=""
        style={{ width: size, height: size, borderRadius: 12, objectFit: 'cover', background: T.border, flexShrink: 0 }}
      />
    );
  }
  const sportsPoster = sportsPosterForEvent(event);
  if (sportsPoster) {
    return (
      <div
        data-upcoming-sports-thumb=""
        style={{ width: size, height: size, borderRadius: 12, overflow: 'hidden', flexShrink: 0 }}
      >
        <SportsEventPoster poster={sportsPoster} variant="mini" />
      </div>
    );
  }
  return (
    <div style={{ width: size, height: size, borderRadius: 12, background: T.border, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <Icon name="calendar" size={24} color={T.sub} />
    </div>
  );
}

export default function EventDetailModal() {
  const { t, lang } = useTranslation();
  const { selectedEvent, setSelectedEvent, activeCity, dark, toast$ } = useUIStore();
  const { user } = useAuthStore();
  const { handleCardTap, savedEventIds, toggleSaveEvent } = useAppContext();
  const mapPins = useDataStore(s => s.mapPins);
  const cityPins = useDataStore(s => s.cityPins);
  const cities = useDataStore(s => s.cities);
  // «Ofrecido por» (dic 2026, Posada Puerta Negra): el negocio del evento
  // se resolvía solo desde mapPins (los primeros 20 de la ciudad), así que
  // la sección no salía «en ratos» — un Fideliza al final de la lista
  // nunca aparecía en sesión nueva. Ahora se busca también en cityPins
  // (la ciudad completa) y, si tampoco está ahí (evento de otra ciudad
  // sin sus pines cargados), se pide directo por id. Sin esta última vía,
  // abrir el evento desde otra ciudad seguiría sin mostrarlo.
  const [fetchedBiz, setFetchedBiz] = useState(null);
  const fetchedBizForRef = useRef(null);
  useEffect(() => {
    const bizId = selectedEvent?.biz_id;
    if (!bizId) { setFetchedBiz(null); fetchedBizForRef.current = null; return; }
    if (mapPins.some(b => b.id === bizId) || cityPins.some(b => b.id === bizId)) { setFetchedBiz(null); fetchedBizForRef.current = null; return; }
    if (fetchedBizForRef.current === bizId) return;
    fetchedBizForRef.current = bizId;
    let cancelled = false;
    sb.get("businesses", `?id=eq.${bizId}&select=id,name,slug,city_slug,logo_url,photos&limit=1`)
      .then(rows => { if (!cancelled && Array.isArray(rows) && rows[0]) setFetchedBiz(rows[0]); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [selectedEvent?.biz_id, mapPins, cityPins]);
  const [upcoming, setUpcoming] = useState([]);
  // Hoja para compartir el evento como imagen (PR #152).
  const [showShareCard, setShowShareCard] = useState(false);
  // Calentar el chunk de la hoja al abrir la ficha (14 dic 2026,
  // iOS): al tocar Compartir la hoja ya está en memoria y no hay
  // suspensión ni pantalla de carga sobre el evento. En ocioso,
  // para no competir con el primer pintado de la ficha.
  useEffect(() => {
    if (!selectedEvent?.id) return undefined;
    const idle = typeof requestIdleCallback === 'function'
      ? requestIdleCallback(() => EventShareCardSheet.preload(), { timeout: 2000 })
      : setTimeout(() => EventShareCardSheet.preload(), 600);
    return () => {
      if (typeof cancelIdleCallback === 'function' && typeof idle === 'number') cancelIdleCallback(idle);
      clearTimeout(idle);
    };
  }, [selectedEvent?.id]);
  // Pestañas del evento privado: chat (default), detalles, invitados.
  const [privateTab, setPrivateTab] = useState('chat');
  const [chatCount, setChatCount] = useState(0);
  const [guestCount, setGuestCount] = useState(0);
  // Foto del evento (anfitrión del privado): subir y guardar.
  const [photoBusy, setPhotoBusy] = useState(false);
  const photoInputRef = useRef(null);

  // El anfitrión de un evento privado puede cambiar o agregar la foto.
  const changePhoto = async (file) => {
    const ev = selectedEvent;
    if (!file || !ev?.id || photoBusy) return;
    setPhotoBusy(true);
    try {
      let fileToUpload = file;
      const opt = resolveOptimizeOptions({ optimize: EVENT_IMAGE_OPTIMIZE });
      if (shouldOptimizeImage(file, opt)) {
        try {
          const imageCompression = (await import('browser-image-compression')).default;
          const compressed = await imageCompression(file, {
            maxSizeMB: opt.targetMB,
            maxWidthOrHeight: opt.maxWidthOrHeight,
            useWebWorker: true,
            initialQuality: opt.initialQuality,
            fileType: 'image/webp',
          });
          const newName = file.name.replace(/\.[^/.]+$/, '') + '.webp';
          fileToUpload = new File([compressed], newName, { type: 'image/webp' });
        } catch (e) { console.warn('Compression error, uploading original', e); }
      }
      const url = await cloudUpload(fileToUpload);
      await sb.patch('events', ev.id, { img_url: url });
      setSelectedEvent({ ...ev, img_url: url });
      toast$(t("eventos_foto_actualizada", "Foto actualizada"));
    } catch (err) {
      toast$(`${t("eventos_foto_error", "No se pudo cambiar la foto:")} ${err.message}`);
    } finally {
      setPhotoBusy(false);
    }
  };
  const evCitySlug = String(selectedEvent?.city_slug || '').split(',').map(s => s.trim()).filter(Boolean)[0] || '';
  const cityTimeZone = (cities.find(c => c.slug === evCitySlug)?.timezone || CITY_TZ[evCitySlug] || 'America/Mexico_City').split(';')[0];
  const todayLocal = eventCalendarDay(Date.now(), cityTimeZone);
  const isPast = selectedEvent ? isPastEvent(selectedEvent, todayLocal) : false;
  // Reproductor de música: solo conciertos vigentes y públicos.
  const musicQuery = selectedEvent && !isPast && !isPrivateEvent(selectedEvent) ? getEventMusicQuery(selectedEvent) : null;
  const musicFallbackQuery = selectedEvent && !isPast && !isPrivateEvent(selectedEvent) ? getEventMusicFallbackQuery(selectedEvent) : null;
  const cityName = cities.find(c => c.slug === evCitySlug)?.name || (evCitySlug ? evCitySlug.charAt(0).toUpperCase() + evCitySlug.slice(1) : '');
  const T = getT(dark);
  const reduceMotion = useReducedMotion();
  const location = useLocation();
  const routerNavigate = useNavigate();
  // Sin useCallback manual: el compilador de React memoiza solo y el
  // manual hacía que ESLint marcara la dependencia evCitySlug como
  // mutable al crecer el componente (póster B/D en la ficha).
  const exploreEvents = () => {
    setSelectedEvent(null);
    routerNavigate(evCitySlug ? `/eventos/${evCitySlug}` : '/eventos', { replace: true });
  };
  const shareEvent = useCallback(() => {
    const ev = selectedEvent;
    if (!ev) return;
    const evUrl = eventUrl(ev, window.location.origin);
    if (navigator.share) navigator.share({ title: localizedTitle(ev, lang), text: t("eventos_compartir_texto", "Échale un vistazo a este evento:"), url: evUrl });
    else { navigator.clipboard?.writeText(evUrl); toast$(t("eventos_enlace_copiado", "Enlace copiado")); }
  }, [selectedEvent, toast$, t, lang]);
  const dialog = useRef(null);
  const closeEvent = useCallback(() => {
    setSelectedEvent(null);
    if (location.state?.background) routerNavigate(-1);
    else routerNavigate(activeCity ? `/eventos/${activeCity}` : '/eventos', { replace:true });
  }, [setSelectedEvent, routerNavigate, location.state?.background, activeCity]);
  const closeRef = useRef(closeEvent);
  closeRef.current = closeEvent;

  // Borrar el evento privado para todos (solo el anfitrión lo ve): tras
  // borrar, se avisa a «Mis eventos privados» para que quite la tarjeta
  // sin recargar y se cierra el detalle.
  const [deletingPrivate, setDeletingPrivate] = useState(false);
  const confirmDeletePrivateEvent = async () => {
    const ev = selectedEvent;
    if (!ev?.id || deletingPrivate || !isPrivateEvent(ev) || !isPrivateEventHost(ev, user?.id)) return;
    const ok = window.confirm(t("eventos_eliminar_evento_confirmar", "¿Eliminar «${title}» para todos? Esta acción no se puede deshacer. Se borra el evento, las confirmaciones de asistencia y el chat.", { title: ev.title || '' }));
    if (!ok) return;
    setDeletingPrivate(true);
    try {
      await deletePrivateEvent({ db: sb, deleteImage: cloudDelete, event: ev });
      toast$(t("eventos_evento_eliminado", "Evento eliminado"));
      window.dispatchEvent(new CustomEvent(PRIVATE_EVENT_DELETED_EVENT, { detail: { id: ev.id } }));
      setSelectedEvent(null);
    } catch (err) {
      toast$(t("eventos_evento_no_eliminado", "No se pudo eliminar el evento, inténtalo de nuevo"));
    } finally {
      setDeletingPrivate(false);
    }
  };
  // El scroll a arriba va en useLayoutEffect (antes de pintar): en
  // useEffect se veía un cuadro con el scroll viejo al cambiar de evento
  // desde «Más eventos» y luego el salto brusco a la imagen.
  useLayoutEffect(() => {
    dialog.current?.scrollTo(0, 0);
  }, [selectedEvent?.id]);
  useEffect(() => {
    if (!selectedEvent?.id) return;
    setPrivateTab('chat');
    setChatCount(0);
    setGuestCount(0);
    // Contadores de las píldoras desde que se abre (los hijos solo
    // reportan cuando su pestaña está montada).
    if (isPrivateEvent(selectedEvent) && !isPast) {
      sb.count('event_messages', `?event_id=eq.${selectedEvent.id}`)
        .then(n => { if (typeof n === 'number') setChatCount(n); })
        .catch(() => {});
      // Conteo de invitados con lectura pública (clave anon, sin JWT de
      // sesión): con sb.get, una sesión vencida devuelve 401 y la píldora
      // queda en 0 aunque haya confirmaciones (Posada 2026).
      sb.getPublic('event_rsvps', `?event_id=eq.${selectedEvent.id}`)
        .then(rows => { if (Array.isArray(rows)) setGuestCount(summarizeRsvps(rows).guests); })
        .catch(() => {});
    }
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const frame = requestAnimationFrame(() => dialog.current?.focus({ preventScroll:true }));
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); closeRef.current(); } };
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
      if (previousFocus?.isConnected) previousFocus.focus?.({ preventScroll:true });
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEvent?.id]);
  useEffect(() => {
    if (!selectedEvent?.id) { setUpcoming([]); return; }
    let cancelled = false;
    // R1, auditoría de secciones (1 dic 2026): pedía los 40 aprobados
    // más antiguos sin filtro de fecha ni ciudad, así que en una ciudad
    // con eventos viejos la lista salía vacía en silencio. Ahora solo
    // próximos (`eventsDateFilterOr`) de la ciudad del evento
    // (`getCityFilterOr`, el mismo filtro del resto de la lista),
    // ordenados por fecha ascendente: los 40 más cercanos, no los 40
    // más viejos. Verificación en vivo pendiente al 2 dic (Supabase
    // restringido, 402): la verificación por tests es la que manda hoy.
    const eventCity = String(selectedEvent.city_slug || "").split(",")[0].trim();
    const cityFilter = eventCity ? `&or=(city_slug.eq.all,${getCityFilterOr(eventCity)})` : "";
    sb.get('events', `?select=id,title,title_en,description_en,slug,date,end_date,time,end_time,venue_name,venue_address,lat,lng,city_slug,img_url,img,status,description,event_category,is_recurring,biz_id,price,price_type,currency,website,visibility,active&status=eq.approved${cityFilter}&${eventsDateFilterOr(todayLocal)}&order=date.asc&limit=40`)
      .then(rows => { if (!cancelled) setUpcoming(upcomingEvents(Array.isArray(rows) ? rows : [], selectedEvent, todayLocal, 4)); })
      .catch(() => { if (!cancelled) setUpcoming([]); });
    return () => { cancelled = true; };
  }, [selectedEvent, todayLocal]);

  // Música del artista: adelantos de 30 s (opción C, nov 2026: primero el
  // endpoint propio con caché en servidor, y si falla el iTunes directo).
  // loadMusicTracks reintenta ante fallos de red/API y ante 0 resultados,
  // prueba la consulta de respaldo si la del artista no devuelve nada y
  // guarda los éxitos en caché por artista; sin reintento, un fallo
  // pasajero dejaba el reproductor sin aparecer "en ratos". Sin botón de
  // reintentar visible: todo pasa en silencio. Si la búsqueda termina sin
  // pistas, la tarjeta se muestra solo con el enlace a Apple Music en vez
  // de esconderse sin avisar.
  const [musicTracks, setMusicTracks] = useState(null);
  const [playingTrackId, setPlayingTrackId] = useState(null);
  const musicAudioRef = useRef(null);
  useEffect(() => {
    if (!musicQuery) { setMusicTracks(null); return; }
    let cancelled = false;
    const controller = new AbortController();
    setMusicTracks(null);
    loadMusicTracks([musicQuery, musicFallbackQuery], { signal: controller.signal })
      .then((tracks) => { if (!cancelled) setMusicTracks(tracks); });
    return () => {
      cancelled = true;
      controller.abort();
      if (musicAudioRef.current) { musicAudioRef.current.pause(); musicAudioRef.current = null; }
      setPlayingTrackId(null);
    };
  // selectedEvent.id está a propósito: al cambiar de evento dentro del mismo
  // modal (p. ej. desde «Más eventos») la búsqueda se vuelve a hacer aunque
  // la consulta del artista coincida — así un fallo anterior no se arrastra
  // al siguiente evento.
  }, [musicQuery, musicFallbackQuery, selectedEvent?.id]);
  const toggleMusicTrack = (track) => {
    if (playingTrackId === track.id) {
      musicAudioRef.current?.pause();
      setPlayingTrackId(null);
      return;
    }
    musicAudioRef.current?.pause();
    const audio = new Audio(track.preview);
    audio.onended = () => setPlayingTrackId(null);
    musicAudioRef.current = audio;
    setPlayingTrackId(track.id);
    audio.play().catch(() => setPlayingTrackId(null));
  };

  return (
    <AnimatePresence>
      {selectedEvent && (() => {
        const ev = selectedEvent;
        // Título/descripción localizados (fase 2): en EN se muestra el
        // campo `_en` cuando existe; si no, el español. El slug de la
        // URL y la búsqueda de música siguen con el título original.
        const displayTitle = localizedTitle(ev, lang);
        const displayDescription = localizedDescription(ev, lang);
        // EventInformation muestra la descripción: recibe la copia con
        // los campos ya localizados (el resto de campos no cambia).
        const evLocalized = { ...ev, title: displayTitle, description: displayDescription };
        const associatedBiz = ev.biz_id ? (mapPins.find(b => b.id === ev.biz_id) || cityPins.find(b => b.id === ev.biz_id) || (fetchedBiz?.id === ev.biz_id ? fetchedBiz : null)) : null;
        const imgSrc = ev.img_url || ev.img;
        const sportsPoster = sportsPosterForEvent(ev);
        const isHost = Boolean(user?.id && ev.user_id && user.id === ev.user_id);
        // Guardado del evento (corazón arriba, sobre la foto): mismo
        // estado que la lista y el muro.
        const isSaved = (savedEventIds || []).includes(evLocalized.id);
        // Rediseño Luma en claro: solo privados vigentes en modo claro.
        const luma = isPrivateEvent(ev) && !isPast && !dark;
        // La foto del héroe va completa, sin recorte: el título y el
        // lugar ya no van superpuestos sobre la foto con degradado,
        // sino debajo de la imagen, en la tarjeta de contenido (la
        // fecha se queda como está, en Cuándo). Los eventos pasados
        // van sin foto grande, como antes.
        const heroDate = luma ? heroDateParts(ev.date) : null;
        // Fila superior (solo públicos): categoría en mayúsculas a la
        // izquierda y el precio a la derecha, sin aspecto de botón. El
        // precio se quita de la tarjeta de datos de abajo.
        const price = getEventPrice(ev);
        const priceAmount = getEventPriceAmount(ev);
        // R2 (UX 26 nov 2026): sin precio publicado la fila superior dice
        // «Precio no publicado» en vez de quedarse sin precio. Excepción
        // deportiva (Jonathan, 13 dic 2026): en un partido sin precio no
        // se pone nada, ni en esta fila ni en el póster ni en la tarjeta
        // de datos (EventInformation hace lo mismo con la hora).
        const isSports = isSportsEvent(ev);
        const topPriceLabel = !isPrivateEvent(ev) && !isPast ? (price ? (price.free ? t("eventos_entrada_gratuita", "Entrada gratuita") : (priceAmount ? `${t("eventos_boletos_desde", "Boletos desde:")} ${priceAmount}` : null)) : (isSports ? null : t("eventos_precio_no_publicado", "Precio no publicado"))) : null;
        const sportsShare = sportsShareForDetail(ev, sportsPoster, cityName, price, priceAmount);
        const category = ev.event_category || ev.category;
        const showTopRow = !isPrivateEvent(ev) && Boolean(category || topPriceLabel);

        return (
          <m.div
            key="event-modal"
            ref={dialog} role="dialog" aria-modal="true" aria-label={displayTitle || "Evento"} tabIndex={-1}
            initial={reduceMotion ? false : { opacity: 0, y: 28, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 28, scale: 0.985 }}
            transition={reduceMotion ? { type: "tween", duration: 0 } : SPRING_UI}
            style={{ position: "fixed", inset: 0, background: luma ? `linear-gradient(180deg, ${LUMA_TINT_TOP} 0%, #F7FAF8 220px, #FFFFFF 420px)` : T.bg, zIndex: 100000, overflowY: "auto", overflowX: "hidden", WebkitOverflowScrolling: "touch", overscrollBehavior:"contain", outline:"none", fontFamily: "inherit" }}
          >
            {/* Estrellas titilantes (nov 2026, Jonathan: solo en el
                detalle del evento, solo en modo oscuro; siempre blancas,
                la variante dorada se retiró el 1 dic): capa `sticky`
                dentro de este contenedor con scroll (`top: 0`, alto de
                viewport, margen negativo para no ocupar espacio), detrás
                del contenido, que se queda pegada al área visible al
                hacer scroll y no tapa nada (pointer-events: none). Antes
                era `fixed`, pero el ancestro con transform de App.jsx
                la convertía en capa suelta al final de la página en
                Safari (dic 2026); `sticky` no lo rompe ese transform. */}
            {dark && <TwinklingStars />}
            <div style={{ position: "relative", zIndex: 1, width: "100%", maxWidth: 460, margin: "0 auto", padding: 0, display: "flex", flexDirection: "column", minHeight: "100%" }}>
              
              {/* --- HERO IMAGE SECTION (solo eventos vigentes; los pasados van sin foto grande) --- */}
              {isPast ? (
                <div style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "calc(env(safe-area-inset-top, 0px) + 12px) 16px 4px" }}>
                  <button aria-label={t("eventos_volver", "Volver")} onClick={(e) => { e.stopPropagation(); closeEvent(); }} style={{ width: 44, height: 44, borderRadius: "50%", background: dark ? "rgba(255,255,255,0.08)" : "#E4E4E7", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}>
                    <Icon name="arrow_left" size={24} color={T.text} />
                  </button>
                  <button aria-label={t("eventos_compartir_evento", "Compartir evento")} onClick={(e) => { e.stopPropagation(); setShowShareCard(true); }} style={{ width: 44, height: 44, borderRadius: "50%", background: dark ? "rgba(255,255,255,0.08)" : "#E4E4E7", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}>
                    <Icon name="share" size={24} color={T.text} />
                  </button>
                </div>
              ) : (
              <div style={{ position: "relative", width: "100%", background: "transparent" }}>
                {/* Póster completo, sin recorte: la imagen va a ancho
                    completo con su altura natural y nada tapa su pie. */}
                {imgSrc ? (
                  <EventPoster key={imgSrc} src={imgSrc} alt={displayTitle || ""} dark={dark} />
                ) : sportsShare ? (
                  // Póster B/D completo, sin recortar datos: partido
                  // único en 4:5 (la del compartir) y serie con un
                  // poco más de alto para que aparezca entera en la
                  // ficha, estadio y logo al pie incluidos (captura
                  // de Jonathan, 13 dic: la serie Jaguares vs
                  // Charros se cortaba y no se veía el estadio);
                  // una serie larga crece más para que quepan todos
                  // los juegos.
                  <div style={{ width: "100%", aspectRatio: sportsShare.kind === 'series' && sportsShare.games.length > 5 ? '4 / 5.9' : sportsShare.kind === 'series' && sportsShare.games.length > 3 ? '4 / 5.4' : sportsShare.kind === 'series' ? '4 / 5.15' : '4 / 5' }}>
                    <SportsSharePoster share={sportsShare} variant="detail" />
                  </div>
                ) : sportsPoster ? (
                  <SportsEventPoster poster={sportsPoster} variant="detail" />
                ) : (
                  <div style={{ width: "100%", minHeight: 200, display: "flex", alignItems: "center", justifyContent: "center", background: dark ? "#27272A" : "#111", borderBottom: dark ? "1px solid #3F3F46" : "none", paddingTop: 44 }}>
                    <Icon name="calendar" size={44} color={dark ? "#71717A" : "rgba(255,255,255,0.55)"} />
                  </div>
                )}

                {/* Volver sobre la foto (31 dic 2026): círculo oscuro suave
                    con blur para que se vea sobre cualquier foto,
                    mismo tamaño 44 px e icono 24 que corazón y compartir. */}
                <button aria-label={t("eventos_volver", "Volver")} onClick={(e) => { e.stopPropagation(); closeEvent(); }} style={{ position: "absolute", top: "calc(env(safe-area-inset-top, 0px) + 16px)", left: 16, width: 44, height: 44, borderRadius: "50%", background: "rgba(0,0,0,0.38)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", border: "1px solid rgba(255,255,255,0.18)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 10, padding: 0 }}>
                  <Icon name="arrow_left" size={24} color="#fff" style={{ filter: "drop-shadow(0px 1px 2px rgba(0,0,0,0.8))" }} />
                </button>
                
                {/* Compartir sobre la foto: mismo círculo oscuro suave,
                    tamaño 44 px e icono 24 que atrás y corazón. */}
                <button aria-label={t("eventos_compartir_evento", "Compartir evento")} onClick={(e) => { e.stopPropagation(); setShowShareCard(true); }} style={{ position: "absolute", top: "calc(env(safe-area-inset-top, 0px) + 16px)", right: 16, width: 44, height: 44, borderRadius: "50%", background: "rgba(0,0,0,0.38)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", border: "1px solid rgba(255,255,255,0.18)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 10, padding: 0 }}>
                  <Icon name="share" size={24} color="#fff" style={{ filter: "drop-shadow(0px 1px 2px rgba(0,0,0,0.8))" }} />
                </button>

                {/* Corazón para guardar (nov 2026, Jonathan): arriba,
                    sobre la foto, inmediatamente a la IZQUIERDA del
                    compartir — el mismo diseño de las tarjetas
                    (SaveHeartButton con overlay: trazo blanco sin
                    guardar, rojo lleno al guardar), SIN círculo detrás
                    (solo el corazón directo sobre la foto), y la misma
                    animación de partículas al guardar (HeartBurst).
                    Antes estaba en la barra inferior (PR #216);
                    Jonathan lo pidió arriba (PR #219). Tamaño
                    unificado con atrás/compartir (botón 44 px, icono
                    24) y sin `filter: "none"` para que la sombra suave
                    del overlay se vea sobre fotos claras (PR #221:
                    «Quedó muy pequeño el corazon, hazlo más grande
                    que los 3 de la parte superior tengan el mismo
                    tamaño sin el circulo negro»). */}
                {toggleSaveEvent && (
                  <SaveHeartButton
                    isFav={isSaved}
                    onToggle={(e) => toggleSaveEvent(evLocalized.id, e)}
                    size={24}
                    overlay
                    T={T}
                    title={isSaved ? t("eventos_quitar_guardados", "Quitar evento de guardados") : t("eventos_guardar_evento", "Guardar evento")}
                    ariaLabel={isSaved ? t("eventos_quitar_guardados", "Quitar evento de guardados") : t("eventos_guardar_evento", "Guardar evento")}
                    buttonStyle={{ position: "absolute", top: "calc(env(safe-area-inset-top, 0px) + 16px)", right: 68, zIndex: 10, borderRadius: "50%", background: "rgba(0,0,0,0.38)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", border: "1px solid rgba(255,255,255,0.18)", filter: "none" }}
                  />
                )}

                {/* El anfitrión del evento privado puede cambiar/agregar la foto */}
                {isPrivateEvent(ev) && isHost && (
                  <>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) changePhoto(f); }}
                    />
                    <button
                      aria-label={imgSrc ? t("eventos_cambiar_foto_aria", "Cambiar foto del evento") : t("eventos_agregar_foto_aria", "Agregar foto al evento")}
                      onClick={() => photoInputRef.current?.click()}
                      disabled={photoBusy}
                      style={{ position: 'absolute', bottom: 12, right: 12, zIndex: 10, display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 9999, border: '1px solid rgba(255,255,255,0.35)', background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)', color: '#FFFFFF', fontSize: 13, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer', opacity: photoBusy ? 0.6 : 1, boxShadow: '0 4px 14px rgba(0,0,0,0.25)' }}
                    >
                      <Icon name="camera" size={16} color="#fff" />
                      {photoBusy ? t("eventos_subiendo", "Subiendo…") : (imgSrc ? t("eventos_cambiar_foto", "Cambiar foto") : t("eventos_agregar_foto", "Agregar foto"))}
                    </button>
                  </>
                )}
              </div>
              )}

              {/* --- CONTENT CARD (No overlap) --- */}
              <div style={{ position: "relative", zIndex: 2, background: luma ? "transparent" : T.bg, padding: "12px 16px 28px", flex: 1, display: "flex", flexDirection: "column" }}>

                {/* Cabecera bajo la foto: la píldora de fecha (solo
                    privados en claro) y el título grande. El recinto
                    ya no va aquí: va en la tarjeta de fecha/lugar,
                    junto a la dirección (EventInformation). */}
                <div style={{ marginBottom: showTopRow ? 6 : 10 }}>
                  {/* Píldoras sobre el título: la de fecha (solo privados
                      en claro) y, si el evento es recurrente, «Cada semana»
                      con el MISMO estilo que la de fecha. */}
                  {((!isPast && heroDate) || ev.is_recurring) && (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                      {!isPast && heroDate && (
                        <span style={{ display: "inline-block", fontSize: 12, fontWeight: 800, letterSpacing: "0.4px", padding: "6px 10px", borderRadius: 9999, background: dark ? "rgba(255,255,255,0.08)" : "rgba(15,26,20,0.06)", color: T.text, border: `1px solid ${T.border}` }}>
                          {heroDate.dia} {heroDate.num} {heroDate.mes} {heroDate.year}
                        </span>
                      )}
                      {ev.is_recurring && (
                        <span style={{ display: "inline-block", fontSize: 12, fontWeight: 800, letterSpacing: "0.4px", padding: "6px 10px", borderRadius: 9999, background: dark ? "rgba(255,255,255,0.08)" : "rgba(15,26,20,0.06)", color: T.text, border: `1px solid ${T.border}` }}>
                          {t("evento_cada_semana", "Cada semana")}
                        </span>
                      )}
                    </div>
                  )}
                  <h1 style={{ fontFamily: FONT_BIZ, fontSize: isPast ? 24 : 30, fontWeight: 900, color: T.text, lineHeight: isPast ? 1.15 : 1.05, marginTop: 0, marginBottom: 0, textAlign: "left", letterSpacing: "-0.5px" }}>{displayTitle}</h1>
                </div>

                {/* Fila superior: categoría en mayúsculas y precio, sin botón. */}
                {showTopRow && (
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 8 }}>
                    {category && (
                      <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0.8, textTransform: "uppercase", color: T.sub, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {category}
                      </span>
                    )}
                    {topPriceLabel && (price?.free ? (
                      <span style={{ display: "inline-flex", alignItems: "center", padding: "4px 10px", borderRadius: 9999, background: dark ? "rgba(34,197,94,0.18)" : "rgba(34,197,94,0.14)", border: "1px solid rgba(34,197,94,0.35)", color: dark ? "#4ADE80" : "#15803D", fontSize: 12.5, fontWeight: 800, flexShrink: 0, whiteSpace: "nowrap" }}>
                        {topPriceLabel}
                      </span>
                    ) : (
                      <span style={{ fontSize: 13.5, fontWeight: 800, color: T.text, flexShrink: 0, whiteSpace: "nowrap", textAlign: "right" }}>
                        {topPriceLabel}
                      </span>
                    ))}
                  </div>
                )}

                {/* --- EVENTO PASADO: el aviso va después del nombre y la categoría --- */}
                {isPast && (
                  <div style={{ background: T.white, border: `1px solid ${T.border}`, borderRadius: 16, padding: 16, margin: '0 0 20px 0', boxShadow: T.shadow }}>
                    <div style={{ fontSize: 16, fontWeight: 800, color: T.text, marginBottom: 4 }}>{t("eventos_ya_termino", "Este evento ya terminó")}</div>
                    <div style={{ fontSize: 14, color: T.sub, marginBottom: 12 }}>{t("eventos_mas_cosas", "Pero hay más cosas pasando")}{cityName ? <> {t("eventos_en", "en")} {cityName}</> : ''}. {t("eventos_explora_proximos", "Explora los próximos eventos.")}</div>
                    <button onClick={exploreEvents} className="press" style={{ background: T.green, color: dark ? '#18181B' : '#FFFFFF', border: 'none', borderRadius: 9999, padding: '10px 18px', fontSize: 15, fontWeight: 800, cursor: 'pointer' }}>{t("eventos_explora_nuevos", "Explora nuevos eventos")}</button>
                  </div>
                )}

                {/* --- EVENTO PASADO: próximos eventos antes que los datos viejos --- */}
                {/* En privados no se muestran más eventos abajo (Jonathan, nov 2026). */}
                {isPast && !isPrivateEvent(ev) && upcoming.length > 0 && (
                  <div style={{ margin: '0 0 24px 0' }}>
                    <div style={{ fontSize: 18, fontWeight: 800, color: T.text, marginBottom: 4 }}>{t("eventos_proximos", "Próximos eventos")}{cityName ? <> {t("eventos_en", "en")} {cityName}</> : ''}</div>
                    {upcoming.map(u => {
                      return (
                        <div key={u.id} onClick={() => setSelectedEvent(u)} className="press" style={{ display: 'flex', gap: 12, padding: '12px 0', borderTop: `1px solid ${T.border}`, cursor: 'pointer', alignItems: 'center' }}>
                          <UpcomingEventThumb event={u} size={56} T={T} />
                          <div style={{ flex: 1, textAlign: 'left', minWidth: 0 }}>
                            <div style={{ fontSize: 15, fontWeight: 800, color: T.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{localizedTitle(u, lang)}</div>
                            <div style={{ fontSize: 13, color: T.sub }}>{formatEventCardDate(u, { today: todayLocal, lang })}{u.venue_name ? ` · ${u.venue_name}` : ''}</div>
                          </div>
                          <Icon name="chevron_right" size={16} color={T.sub} />
                        </div>
                      );
                    })}
                    <button onClick={exploreEvents} className="press" style={{ width: '100%', marginTop: 16, minHeight: 48, background: T.green, color: dark ? '#18181B' : '#FFFFFF', border: 'none', borderRadius: 12, fontSize: 16, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 0.5, cursor: 'pointer', fontFamily: 'inherit' }}>{t("eventos_ver_todos", "Ver todos los eventos")}</button>
                  </div>
                )}

                {/* --- Evento privado: pestañas Chat / Detalles / Invitados --- */}
                {isPrivateEvent(ev) && !isPast ? (
                  <>
                    <div style={{ display: 'flex', gap: 4, background: luma ? '#FFFFFF' : (dark ? 'rgba(255,255,255,0.06)' : '#E4E4E7'), border: luma ? '1px solid #E4E4E7' : 'none', boxShadow: luma ? '0 4px 16px rgba(15,23,42,0.06)' : 'none', borderRadius: 9999, padding: 4, margin: '0 0 14px 0', minWidth: 0 }}>
                      {[
                        { key: 'chat', label: t("eventos_tab_chat", "Chat del evento"), count: chatCount },
                        { key: 'detalles', label: t("eventos_tab_detalles", "Detalles"), count: 0 },
                        { key: 'invitados', label: t("eventos_tab_invitados", "Invitados"), count: guestCount },
                      ].map(tab => {
                        const active = privateTab === tab.key;
                        return (
                          <button
                            key={tab.key}
                            onClick={() => setPrivateTab(tab.key)}
                            style={{
                              flex: '1 1 auto', minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                              padding: '8px 6px', borderRadius: 9999, border: 'none', cursor: 'pointer',
                              background: active ? T.green : 'transparent',
                              color: active ? (dark ? '#18181B' : '#FFFFFF') : T.text,
                              fontSize: 13, fontWeight: 800, fontFamily: 'inherit', whiteSpace: 'nowrap',
                            }}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{tab.label}</span>
                            {tab.count > 0 && (
                              <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 800, padding: '1px 7px', borderRadius: 9999, background: active ? (dark ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.35)') : T.green, color: dark ? '#18181B' : '#FFFFFF' }}>{tab.count}</span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {privateTab === 'chat' && <PrivateEventChat event={ev} T={T} dark={dark} toast$={toast$} onCountChange={setChatCount} />}
                    {privateTab === 'detalles' && <EventInformation event={evLocalized} associatedBiz={associatedBiz} T={T} hideTickets={false} hidePriceRow={Boolean(topPriceLabel)} onShare={() => setShowShareCard(true)} />}
                    {privateTab === 'invitados' && <PrivateEventRsvp event={ev} T={T} dark={dark} luma={luma} toast$={toast$} onCountChange={setGuestCount} />}

                    {isPrivateEventHost(ev, user?.id) && (
                      <>
                        <button
                          onClick={() => { navigator.clipboard?.writeText(privateEventUrl(ev)); toast$(t("eventos_enlace_secreto_copiado", "Enlace secreto copiado")); }}
                          style={{ width: '100%', margin: '0 0 12px 0', padding: luma ? '12px 0' : '10px 0', background: luma ? '#FFFFFF' : 'transparent', border: luma ? '1px solid #E4E4E7' : `1.5px solid ${T.border}`, borderRadius: luma ? 16 : 12, boxShadow: luma ? '0 4px 16px rgba(15,23,42,0.06)' : 'none', fontSize: 14, fontWeight: 800, color: T.text, cursor: 'pointer', fontFamily: 'inherit' }}
                        >
                          {t("eventos_copiar_enlace_secreto", "🔗 Copiar enlace secreto")}
                        </button>
                        <button
                          onClick={confirmDeletePrivateEvent}
                          disabled={deletingPrivate}
                          style={{ width: '100%', margin: '0 0 12px 0', padding: '10px 0', background: 'transparent', border: '1px solid #FECACA', borderRadius: 12, fontSize: 14, fontWeight: 800, color: dark ? T.red : '#D94F3D', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, opacity: deletingPrivate ? 0.6 : 1 }}
                        >
                          <Icon name="trash" size={15} color={dark ? T.red : '#D94F3D'} /> {deletingPrivate ? t("eventos_eliminando_evento", "Eliminando…") : t("eventos_eliminar_evento", "Eliminar evento")}
                        </button>
                      </>
                    )}
                    <div style={{ margin: '0 0 8px 0', fontSize: 12, color: T.sub, textAlign: 'center' }}>{t("eventos_privado_solo_enlace", "🔒 Evento privado · solo visible con el enlace")}</div>
                  </>
                ) : (
                  /* --- Datos del evento: en los pasados ya no se muestran (fecha, lugar y precio vencidos) --- */
                  !isPast && <EventInformation event={evLocalized} associatedBiz={associatedBiz} T={T} hideTickets={isPast} hidePriceRow={Boolean(topPriceLabel)} onShare={() => setShowShareCard(true)} />
                )}

                {/* --- MÚSICA DEL ARTISTA (adelantos de iTunes; si la búsqueda
                    termina sin pistas, la tarjeta queda solo con el enlace a
                    Apple Music en vez de esconderse en silencio) ---
                    Tarjeta propia bajo la lista con líneas (31 dic
                    2026, ya sin tarjeta negra que la una): las 4
                    esquinas redondeadas. El rojo
                    (#FA2D48) y todo el contenido no cambian. */}
                {musicQuery && musicTracks && (
                  <m.div initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3, ease: 'easeOut' }} style={{ margin: '0 0 24px 0', background: APPLE_MUSIC_RED, borderRadius: 20, padding: 16, boxShadow: T.shadow }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 4 }}>
                      <div style={{ fontSize: 18, fontWeight: 800, color: '#FFFFFF' }}>{t("eventos_musica_artista", "Música del artista")}</div>
                      {/* Distintivo oficial de Apple Music: logo blanco sobre negro. */}
                      <span style={{ flexShrink: 0, background: APPLE_MUSIC_BLACK, borderRadius: 8, padding: '7px 10px', display: 'inline-flex', alignItems: 'center', lineHeight: 0 }} title="Apple Music">
                        <img src="/apple-music-logo.svg" alt="Apple Music" style={{ height: 16, width: 'auto', display: 'block' }} />
                      </span>
                    </div>
                    {musicTracks.length > 0 && (
                      <>
                        <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.85)', marginBottom: 10 }}>{t("eventos_musica_desc", "Escucha un adelanto de sus canciones sin salir de aquí.")}</div>
                        {musicTracks.map((track, i) => {
                          const playing = playingTrackId === track.id;
                          return (
                            <div key={track.id} onClick={() => toggleMusicTrack(track)} className="press" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: i > 0 ? '1px solid rgba(255,255,255,0.25)' : 'none', cursor: 'pointer' }}>
                              <img src={track.artwork} alt="" style={{ width: 48, height: 48, borderRadius: 8, objectFit: 'cover', background: 'rgba(255,255,255,0.25)', flexShrink: 0 }} />
                              <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                                <div style={{ fontSize: 15, fontWeight: 800, color: '#FFFFFF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{track.name}</div>
                                <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.85)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{track.artist}</div>
                              </div>
                              <span style={{ flexShrink: 0, width: 36, height: 36, borderRadius: '50%', background: APPLE_MUSIC_BLACK, color: '#FFFFFF', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 800 }}>{playing ? '❚❚' : '▶'}</span>
                            </div>
                          );
                        })}
                      </>
                    )}
                    <a href={`https://music.apple.com/mx/search?term=${encodeURIComponent(musicQuery)}`} target="_blank" rel="noreferrer" style={{ display: 'block', marginTop: 10, fontSize: 13, fontWeight: 700, color: '#FFFFFF', textAlign: 'center', textDecoration: 'none' }}>{t("eventos_ver_mas_apple_music", "Ver más en Apple Music ↗")}</a>
                  </m.div>
                )}

                {/* --- ASOCIADO CON --- */}
                {associatedBiz && (
                  <div 
                    onClick={() => {
                      setSelectedEvent(null);
                      setTimeout(() => handleCardTap(associatedBiz), 300);
                    }}
                    className="press"
                    style={{ 
                      display: "flex", alignItems: "center", gap: 12, padding: "16px 0", 
                      borderTop: `1px solid ${T.border}`, borderBottom: `1px solid ${T.border}`, 
                      margin: "0 0 24px 0", cursor: "pointer"
                    }}
                  >
                    {associatedBiz.logo_url || associatedBiz.photos?.[0]?.url ? (
                      <img src={getThumbUrl(associatedBiz.logo_url || associatedBiz.photos[0].url, 200)} alt={associatedBiz.name} style={{ width: 56, height: 56, borderRadius: "50%", objectFit: "cover", backgroundColor: "#fff", border: `1px solid ${T.border}` }} />
                    ) : (
                      <div style={{ width: 56, height: 56, borderRadius: "50%", background: T.border, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <Icon name="store" size={24} color={T.sub} />
                      </div>
                    )}
                    <div style={{ flex: 1, textAlign: "left" }}>
                      <div style={{ fontSize: 16, fontWeight: 800, color: T.text, marginBottom: 4 }}>{t("eventos_ofrecido_por", "Ofrecido por")} {associatedBiz.name}</div>
                      <div style={{ fontSize: 13, color: T.sub, display: "flex", alignItems: "center", gap: 4 }}>
                        {t("eventos_ver_perfil_negocio", "Ver perfil del negocio")} <Icon name="chevron_right" size={14} color={T.sub} />
                      </div>
                    </div>
                  </div>
                )}
                


                {/* --- MÁS EVENTOS (abajo de todo, como "Nearby events") --- */}
                {/* En privados no se muestran más eventos abajo (Jonathan, nov 2026). */}
                {!isPast && !isPrivateEvent(ev) && upcoming.length > 0 && (
                  <div style={{ margin: '0 -16px 8px' }}>
                    <div style={{ fontSize: 18, fontWeight: 800, color: T.text, marginBottom: 12, padding: '0 16px' }}>{t("eventos_mas_eventos", "Más eventos")}{cityName ? <> {t("eventos_en", "en")} {cityName}</> : ''}</div>
                    <div className="scroll-fade-x" style={{ display: 'flex', gap: 12, overflowX: 'auto', padding: '0 16px 8px', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' }}>
                      {upcoming.map(u => {
                        return (
                          <div key={u.id} onClick={() => setSelectedEvent(u)} className="press" style={{ flex: '0 0 248px', display: 'flex', gap: 12, padding: 12, border: `1px solid ${T.border}`, borderRadius: 16, background: T.white, cursor: 'pointer', alignItems: 'center' }}>
                            <UpcomingEventThumb event={u} size={72} T={T} />
                            <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                              <div style={{ fontSize: 15, fontWeight: 800, color: T.text, lineHeight: 1.25, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{localizedTitle(u, lang)}</div>
                              <div style={{ fontSize: 13, color: T.sub, marginTop: 4 }}>{formatEventCardDate(u, { today: todayLocal, lang })}</div>
                              <div style={{ fontSize: 13, color: T.sub, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.venue_name || cityName || ''}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div style={{ padding: '0 16px', marginTop: 4 }}>
                      <button onClick={exploreEvents} className="press" style={{ width: '100%', minHeight: 48, background: T.green, color: dark ? '#18181B' : '#FFFFFF', border: 'none', borderRadius: 12, fontSize: 16, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 0.5, cursor: 'pointer', fontFamily: 'inherit' }}>{t("eventos_ver_todos", "Ver todos los eventos")}</button>
                    </div>
                  </div>
                )}

                {/* Descarga la app: al pie de la ficha, con las mismas
                    insignias oficiales del pie (App Store / Google Play).
                    Va dentro del contenido con scroll, abajo del todo
                    (después de «Más eventos»), por encima de la barra
                    fija de boletos. Con encabezado «Descarga la app»
                    (misma clave i18n y estilo que el título del pie). */}
                <div style={{ padding: '8px 0 24px', display: 'flex', justifyContent: 'center' }}>
                  <AppDownloadBadges title={t("menu_descarga_app", "Descarga la app")} titleColor={T.sub} />
                </div>
              </div>

              {/* Barra fija de boletos (11 nov 2026, mejora 3): hija
                  directa del wrapper para que el sticky bottom:0 la
                  mantenga pegada abajo durante todo el scroll. Dentro
                  de EventInformation su bloque contenedor terminaba a
                  mitad del contenido y la barra se iba al bajar. En
                  privados solo sale en la pestaña de detalles; en
                  públicos, nunca en los pasados. Sin enlaces, la barra
                  no se pinta (lo decide EventTicketBar). */}
              {(!isPrivateEvent(ev) || privateTab === 'detalles') && (
                <EventTicketBar event={evLocalized} T={T} hideTickets={isPast} onShare={() => setShowShareCard(true)} />
              )}
            </div>

            {/* Hoja para compartir el evento como imagen (PR #152):
                dentro del modal, con el evento ya localizado (título y
                descripción en el idioma activo). El «Compartir enlace»
                de antes queda dentro de la hoja. */}
            {showShareCard && (
              // Boundary local (14 dic 2026, iOS): si el chunk o el
              // pintado de la hoja falla, el fallo se queda en la
              // hoja con Reintentar en el lugar; nunca llega al
              // boundary global, que recargaba la app y sacaba del
              // evento. Mismo patrón que la hoja de negocios en
              // DetailView.
              <ErrorBoundary autoRetry={false}>
                <Suspense fallback={null}>
                  <EventShareCardSheet event={evLocalized} onClose={() => setShowShareCard(false)} onShareLink={() => shareEvent()} />
                </Suspense>
              </ErrorBoundary>
            )}
          </m.div>
        );
      })()}
    </AnimatePresence>
  );
}






