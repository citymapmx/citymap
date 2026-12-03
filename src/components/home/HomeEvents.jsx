import React, {memo, useEffect, useState} from 'react';
import {isNear} from '../../lib/utils.js';
import {eventDayKey, selectHomeEvents} from '../../lib/homeEventSelection.js';
import {formatWheelDayPill, cityTimeZone} from '../../lib/eventListing.js';
import { localizedTitle } from '../../lib/i18nContent.js';
import {EventSk, EventsCarouselSk} from '../ui/Skeleton.jsx';
import EventPeekCarousel from './EventPeekCarousel.jsx';

// En la página de ciudad los eventos van en el mismo carrusel B del inicio
// global (2 dic 2026, Jonathan, opción B: fila horizontal que se desliza
// con el dedo, con la siguiente tarjeta asomándose; sin giro automático
// ni 3D), no en el coverflow: los de larga duración se mezclan con los
// próximos por fecha de inicio y su píldora muestra el rango ("28 NOV —
// 6 DIC", o "HASTA 6 DIC" si ya empezó) en vez de solo el día de inicio.
// El carrusel muestra los 10 más próximos; la lista completa sigue en la
// pestaña Eventos.
export default memo(function HomeEvents({events = [], activeCity, cities = [], userCoords, dbReady, secondaryReady = true, dark, handleEventTap, T, t = (k, f) => (f !== undefined ? f : k), lang = 'es'}) {
  // «Hoy» es el día en la zona horaria de la ciudad (la de la base cuando
  // tiene valor, si no el mapa estático, si no Ciudad de México): con la
  // fecha del dispositivo, un evento de Tijuana se juzgaba con la hora
  // de quien lo miraba (hallazgo A8, 21 nov 2026).
  const timeZone = cityTimeZone(activeCity, cities);
  const [today, setToday] = useState(() => eventDayKey(new Date(), timeZone));
  useEffect(() => {
    const update = () => setToday(eventDayKey(new Date(), timeZone));
    update();
    const interval = setInterval(update, 60000);
    return () => clearInterval(interval);
  }, [timeZone]);
  const {featured, seasonal} = selectHomeEvents(events.filter(event => isNear(event, userCoords, activeCity)), today);
  const all = [...featured, ...seasonal].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  const tagDate = value => new Date(`${value}T12:00:00Z`).toLocaleDateString(lang === 'en' ? 'en-US' : 'es-MX',{day:'numeric',month:'short',timeZone:'UTC'}).replace('.','').toUpperCase();
  const isMultiDay = event => event.end_date && event.end_date > event.date;
  const rangeTag = event => {
    const start = tagDate(event.date);
    const end = tagDate(event.end_date || event.date);
    if (event.date <= today) return `${t("home_hasta", "HASTA")} ${end}`;
    return start === end ? start : `${start} — ${end}`;
  };
  if (!all.length) {
    // Sin eventos todavía: el esqueleto mientras falte CUALQUIER carga
    // (la principal o la secundaria, que trae los eventos). Antes, al
    // hacerse dbReady=true con los eventos aún en camino, se pintaba un
    // instante el estado vacío (~123 px) y luego el carrusel (~555 px): la
    // tarjeta de abajo saltaba dos veces (CLS 0.129 + 0.076).
    if (!dbReady || !secondaryReady) return <EventsCarouselSk dark={dark}/>;
    // Sin eventos de verdad: la sección «Próximos eventos» NO se monta
    // (decisión de Jonathan, 13 Nov 2026: ni título, ni mensaje, ni
    // cubos). Los cubos se quedan para sus otros usos (EventsView sin
    // resultados y FavsView colección vacía).
    return null;
  }
  // El carrusel renderiza item.title (alt y póster sin imagen): se le pasa ya
  // localizado, como hace GlobalHomeView; el resto del evento (slug, id,
  // title_en) queda intacto para el modal de detalle.
  const items = all.map(event => ({ ...event, key: event.id || event.slug, title: localizedTitle(event, lang), img: event.img_url || event.img || event.poster_url }));
  return <div style={{padding:'4px 0 0'}}>
    <EventPeekCarousel events={items} onSelect={handleEventTap} T={T} heading={t("home_proximos_eventos", "Próximos eventos")} pillLabel={event => isMultiDay(event) ? rangeTag(event) : tagDate(event.date)} datePill={event => formatWheelDayPill(event, { today, lang })} lang={lang} />
  </div>;
});
