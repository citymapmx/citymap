// Datos del póster deportivo para compartir 1080×1350 (preview B /
// serie D) y de la ficha. Vive aparte de sportsEvent.js (13 dic
// 2026, rendimiento): el registro de equipos y el parseo del título
// los cargan el inicio y el listado de eventos, pero este
// constructor solo lo usan la ficha del evento y la hoja de
// compartir (chunks perezosos). Separado, el chunk deportivo que
// baja en el inicio ya no trae este código.

// ─── Póster para compartir 1080×1350 (Jonathan, 13 dic 2026) ───
// Dos formatos verticales de Instagram (4:5), elegidos solos según el
// evento:
//   B · Preview B (partido único): liga arriba, nombre bajo cada
//       escudo con el VS entre los logos y letras chicas, fecha
//       pequeña y lugar discretos al pie.
//   D · Serie completa (rango de fechas, p. ej. serie de béisbol):
//       la misma composición achicada, los juegos con fecha y
//       hora y estadio/ciudad discretos al pie. Sin cuenta atrás
//       en la tarjeta que se comparte (15 dic 2026, Jonathan: fuera
//       «¡Faltan X días!» de compartir); la cuenta atrás solo va en
//       el encabezado de la ficha (withCountdown).
// Datos reales, sin inventar (corrección de Jonathan, 13 dic 2026
// 16:50): si no hay hora o precio publicados NO se pone nada — ni
// «Hora por confirmar» ni «Precio no publicado» — en ninguna
// superficie deportiva; las líneas viajan vacías y cada superficie
// reacomoda el resto. En serie, la hora de cada juego se lee de la
// descripción («Juegos: viernes 18 de diciembre a las 7:30 p.m., …»
// o «…, todos a las 7:30 p.m.»): la columna `time` solo trae la del
// primer juego y las demás pueden diferir, así que un juego sin hora
// en la descripción va sin hora en vez de copiar la del primero.

const MONTHS_ES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

function parseSportsDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
  const d = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value ? d : null;
}

function capFirstSports(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

// «Sábado 10 de abril de 2027» (fecha protagonista de la opción A).
export function sportsShareDateLong(value) {
  const d = parseSportsDate(value);
  if (!d) return '';
  const weekday = capFirstSports(
    new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', weekday: 'long' }).format(d),
  );
  return `${weekday} ${d.getUTCDate()} de ${MONTHS_ES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}

// «Vie 18 dic» (fila de juego de la opción D).
export function sportsShareDateShort(value) {
  const d = parseSportsDate(value);
  if (!d) return '';
  const weekday = capFirstSports(
    new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', weekday: 'short' }).format(d),
  ).replace(/\.$/, '');
  const month = capFirstSports(
    new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', month: 'short' }).format(d),
  ).replace(/\.$/, '');
  return `${weekday} ${d.getUTCDate()} ${month}`;
}

function normalizeShareTime(hour, minutes, meridiem) {
  const h = Number(hour);
  if (!h || h > 12) return '';
  const suffix = meridiem.toLowerCase().startsWith('p') ? 'p. m.' : 'a. m.';
  return `${h}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

// Horas por juego desde la descripción de la serie. Devuelve un mapa
// «día-mes» (mes 0-11) → «7:30 p. m.» y la hora común si dice
// «todos a las …». Sin descripción o sin patrón: mapa vacío.
export function sportsSeriesGameTimes(description) {
  // Sin normalizeSportsText: esa quita los «:» de la hora. Aquí solo
  // minúsculas y sin acentos, conservando «7:30 p.m.».
  const text = String(description || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const byDay = new Map();
  const monthAlt = MONTHS_ES.join('|');
  const explicit = new RegExp(
    `(\\d{1,2}) de (${monthAlt})[^0-9]{0,24}?(\\d{1,2}):(\\d{2})\\s*([ap])\\.?\\s*m\\b`,
    'g',
  );
  for (const m of text.matchAll(explicit)) {
    const time = normalizeShareTime(m[3], m[4], m[5]);
    if (time) byDay.set(`${Number(m[1])}-${MONTHS_ES.indexOf(m[2])}`, time);
  }
  const all = text.match(/todos a las (\d{1,2}):(\d{2})\s*([ap])\.?\s*m\b/);
  return { byDay, allTime: all ? normalizeShareTime(all[1], all[2], all[3]) : '' };
}

// Cuenta atrás de la serie (opción D), en días de calendario según
// `now` (inyectable para pruebas). Serie terminada: sin cuenta atrás.
// Solo para la ficha: en compartir no va (15 dic 2026, Jonathan).
export function sportsSeriesCountdown(startValue, endValue, now = new Date()) {
  const start = parseSportsDate(startValue);
  if (!start) return '';
  const end = parseSportsDate(endValue) || start;
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 12));
  const days = Math.round((start - today) / 86400000);
  if (days > 1) return `¡Faltan ${days} días!`;
  if (days === 1) return '¡Mañana empieza la serie!';
  if (days === 0) return '¡Hoy empieza la serie!';
  if (today <= end) return 'Serie en curso';
  return '';
}

// Arma los datos del póster B/D. `poster` es el de
// sportsPosterForEvent (sin foto: la foto elegida manda y no entra
// aquí); timeText/priceText ya vienen formateados (12 h y precio
// mínimo real). Lo usa el compartir 1080×1350 y el encabezado de la
// ficha (Jonathan, 13 dic 2026: en la ficha va el diseño completo
// del póster, no solo los escudos). Sin hora/precio, las líneas
// quedan vacías ('') y no se pintan. La cuenta atrás de la serie
// («¡Faltan X días!») solo viaja con withCountdown (la ficha): en
// las tarjetas que se comparten no va (15 dic 2026, Jonathan).
export function buildSportsSharePoster(event, poster, { cityName = '', timeText = '', priceText = '', now, withCountdown = false } = {}) {
  if (!poster || poster.generic) return null;
  // Un solo logo (Fórmula 1): logo grande, nombre del GP, circuito
  // (venue_name) y fecha/hora si hay; sin hora/precio no se pone
  // nada, igual que en partido/serie.
  if (poster.kind === 'single-logo' && poster.single) {
    const venue = (event?.venue_name || '').trim();
    const city = (cityName || '').trim();
    return {
      kind: 'single-logo',
      league: poster.league || 'Fórmula 1',
      single: poster.single,
      home: null,
      away: null,
      title: poster.title,
      placeLine: [venue, city].filter(Boolean).join(' · ') || 'Lugar por confirmar',
      priceLine: priceText && priceText !== 'Precio no publicado' ? priceText : '',
      // Fin de semana de GP (rango): «Vie 29 oct – Dom 31 oct»; un
      // solo día: la fecha larga de siempre.
      dateLine:
        event?.end_date && event.end_date > event.date
          ? `${sportsShareDateShort(event.date)} – ${sportsShareDateShort(event.end_date)}`
          : sportsShareDateLong(event?.date) || 'Fecha por confirmar',
      timeLine: timeText || '',
    };
  }
  if (!poster.home || !poster.away) return null;
  const start = parseSportsDate(event?.date);
  const end = parseSportsDate(event?.end_date);
  const venue = (event?.venue_name || '').trim();
  const city = (cityName || '').trim();
  const placeLine = [venue, city].filter(Boolean).join(' · ') || 'Lugar por confirmar';
  const base = {
    league: poster.league || 'Deportes',
    home: poster.home,
    away: poster.away,
    title: poster.title,
    placeLine,
    priceLine: priceText && priceText !== 'Precio no publicado' ? priceText : '',
  };
  if (start && end && end > start) {
    const { byDay, allTime } = sportsSeriesGameTimes(event?.description);
    const games = [];
    // Tope defensivo: una serie real trae 2–4 juegos; un rango largo
    // (feria deportiva) no debe desbordar el póster.
    for (let d = new Date(start); d <= end && games.length < 7; d.setUTCDate(d.getUTCDate() + 1)) {
      const iso = d.toISOString().slice(0, 10);
      const fromDescription = byDay.get(`${d.getUTCDate()}-${d.getUTCMonth()}`) || allTime;
      games.push({
        label: `Juego ${games.length + 1}`,
        dateLine: sportsShareDateShort(iso),
        // La columna time es la del primer juego; los demás solo con
        // hora en la descripción, nunca copiada.
        timeLine: fromDescription || (games.length === 0 ? timeText : '') || '',
      });
    }
    return {
      ...base,
      kind: 'series',
      games,
      countdown: withCountdown ? sportsSeriesCountdown(event.date, event.end_date, now) : '',
    };
  }
  return {
    ...base,
    kind: 'single',
    dateLine: sportsShareDateLong(event?.date) || 'Fecha por confirmar',
    timeLine: timeText || '',
  };
}

