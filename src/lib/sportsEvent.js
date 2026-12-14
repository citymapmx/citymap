// Plantilla deportiva «Póster» (Jonathan, 13 dic 2026): la preview
// B — nombre de cada equipo debajo de su escudo, VS entre los
// logos y letras chicas — sin fotos de internet. La plantilla se activa
// con la categoría existente `Deportes` — el interruptor «Evento
// deportivo» de crear/editar guarda exactamente esa categoría, sin
// columna nueva ni migración — y solo sustituye el hueco de la foto
// cuando el evento NO tiene foto. Si Jonathan ya eligió una foto en el
// picker (img_url), esa foto manda en listado, ficha y compartir.
//
// Los escudos son assets propios de la plantilla en Supabase Storage
// (`media/cityguide/escudos/<equipo>.webp`, nombre estable), verificados
// visualmente uno por uno el 13 dic 2026. Un equipo sin escudo verificado
// en este registro NO inventa logo: la plantilla pinta sus iniciales.

const CREST_BASE =
  'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/escudos';

function crest(slug) {
  return `${CREST_BASE}/${slug}.webp`;
}

// color: fondo del lado del equipo en el póster (oscuro, para que el
// escudo resalte). aliases: cómo puede venir escrito en el título.
// crestFile: nombre nuevo cuando un escudo se reemplaza (Jaguares v2,
// logotipo oficial blanco que mandó Jonathan el 13 dic 2026; el v1 era
// solo la «N» y la caché de un año exige nombre nuevo).
const TEAMS = [
  { slug: 'chivas', name: 'Chivas', color: '#8f0a24', aliases: ['chivas', 'guadalajara', 'club deportivo guadalajara'] },
  { slug: 'atlas', name: 'Atlas', color: '#1c1c22', aliases: ['atlas'] },
  { slug: 'leon', name: 'León', color: '#0a5c2e', aliases: ['leon', 'club leon'] },
  { slug: 'atletico-san-luis', name: 'Atlético de San Luis', color: '#7a1020', aliases: ['atletico de san luis', 'atletico san luis'] },
  { slug: 'necaxa', name: 'Necaxa', color: '#8f0a24', aliases: ['necaxa'] },
  { slug: 'puebla', name: 'Puebla', color: '#123a6d', aliases: ['puebla'] },
  { slug: 'pachuca', name: 'Pachuca', color: '#123a6d', aliases: ['pachuca'] },
  { slug: 'santos-laguna', name: 'Santos Laguna', color: '#0a5c2e', aliases: ['santos laguna', 'santos'] },
  { slug: 'toluca', name: 'Toluca', color: '#8f0a24', aliases: ['toluca'] },
  { slug: 'tijuana', name: 'Tijuana', color: '#7a1020', aliases: ['tijuana', 'xolos'] },
  { slug: 'america', name: 'América', color: '#8a6d00', aliases: ['america', 'club america'] },
  { slug: 'cruz-azul', name: 'Cruz Azul', color: '#123a6d', aliases: ['cruz azul'] },
  { slug: 'monterrey', name: 'Monterrey', color: '#102a52', aliases: ['monterrey', 'rayados'] },
  { slug: 'fc-juarez', name: 'FC Juárez', color: '#14532d', aliases: ['fc juarez', 'juarez'] },
  { slug: 'charros-de-jalisco', name: 'Charros de Jalisco', color: '#003da5', aliases: ['charros de jalisco', 'charros'] },
  { slug: 'jaguares-de-nayarit', name: 'Jaguares de Nayarit', color: '#0b2a52', aliases: ['jaguares de nayarit', 'jaguares'], crestFile: 'jaguares-de-nayarit-v2' },
  { slug: 'yaquis-de-obregon', name: 'Yaquis de Obregón', color: '#102a52', aliases: ['yaquis de obregon', 'yaquis de ciudad obregon', 'yaquis'] },
  { slug: 'naranjeros-de-hermosillo', name: 'Naranjeros de Hermosillo', color: '#7a2d00', aliases: ['naranjeros de hermosillo', 'naranjeros'] },
  { slug: 'venados-de-mazatlan', name: 'Venados de Mazatlán', color: '#7d0d1d', aliases: ['venados de mazatlan', 'venados'] },
  { slug: 'aguilas-de-mexicali', name: 'Águilas de Mexicali', color: '#7a1020', aliases: ['aguilas de mexicali', 'aguilas'] },
  { slug: 'astros-de-jalisco', name: 'Astros de Jalisco', color: '#123a6d', aliases: ['astros de jalisco', 'astros'] },
  { slug: 'guaiqueries-de-margarita', name: 'Guaiqueríes de Margarita', color: '#14532d', aliases: ['guaiqueries de margarita', 'guaiqueries'] },
  { slug: 'real-esteli', name: 'Real Estelí', color: '#7a1020', aliases: ['real esteli'] },
  { slug: 'tigres-de-alica', name: 'Tigres de Álica', color: '#7a2d00', aliases: ['tigres de alica'] },
  { slug: 'los-cabos-united', name: 'Los Cabos United', color: '#123a3d', aliases: ['los cabos united'] },
  { slug: 'irapuato', name: 'Irapuato', color: '#123a6d', aliases: ['irapuato'] },
  { slug: 'cordobes-fc', name: 'Cordobés FC', color: '#1c1c22', aliases: ['cordobes fc', 'cordobes'] },
  { slug: 'deportiva-venados', name: 'Deportiva Venados', color: '#14532d', aliases: ['deportiva venados'] },
  { slug: 'atletico-celaya', name: 'Atlético Celaya', color: '#102a52', aliases: ['atletico celaya', 'club atletico celaya', 'celaya'] },
  { slug: 'montaneses-fc', name: 'Montañeses FC', color: '#1c1c22', aliases: ['montaneses fc', 'montaneses'] },
];

export const SPORTS_TEAMS = TEAMS.map((team) => ({ ...team, crestUrl: crest(team.crestFile || team.slug) }));

export function normalizeSportsText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function isSportsCategory(category) {
  const normalized = normalizeSportsText(category);
  return normalized === 'deportes' || normalized === 'deporte';
}

export function isSportsEvent(event) {
  return isSportsCategory(event?.event_category || event?.category);
}

export function sportsTeamInitials(name) {
  const words = String(name || '')
    .replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((word) => word && !/^(de|del|la|el|los|las|fc|club)$/i.test(word));
  if (!words.length) return '?';
  return words.slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join('');
}

function resolveTeam(rawName) {
  const name = String(rawName || '').trim();
  const normalized = normalizeSportsText(name);
  const found = TEAMS.find((team) => team.aliases.includes(normalized));
  if (found) {
    return {
      name,
      displayName: found.name,
      slug: found.slug,
      crestUrl: crest(found.crestFile || found.slug),
      color: found.color,
      initials: sportsTeamInitials(found.name),
      verified: true,
    };
  }
  return {
    name,
    displayName: name,
    slug: null,
    crestUrl: null,
    color: null,
    initials: sportsTeamInitials(name),
    verified: false,
  };
}

// Título esperado: «Local vs Visitante — Liga» (también «vs.»). La liga
// es lo que va tras el guion largo; si no hay, no se inventa ninguna.
export function parseSportsMatch(title) {
  const text = String(title || '').trim();
  const match = text.match(/^(.+?)\s+vs\.?\s+(.+?)(?:\s+[—–-]\s+(.+))?$/i);
  if (!match) return null;
  const homeName = match[1].trim();
  const awayName = match[2].trim();
  if (!homeName || !awayName) return null;
  return {
    home: resolveTeam(homeName),
    away: resolveTeam(awayName),
    league: (match[3] || '').trim(),
    title: text,
  };
}

// La plantilla póster solo entra sin foto: una foto elegida por Jonathan
// en el picker (o subida por el organizador) siempre se respeta.
export function sportsPosterForEvent(event) {
  if (!isSportsEvent(event)) return null;
  if (event?.img_url || event?.img) return null;
  const match = parseSportsMatch(event?.title);
  if (match) return { ...match, generic: false };
  return {
    home: null,
    away: null,
    league: '',
    title: String(event?.title || '').trim(),
    generic: true,
  };
}

// ─── Póster para compartir 1080×1350 (Jonathan, 13 dic 2026) ───
// Dos formatos verticales de Instagram (4:5), elegidos solos según el
// evento:
//   B · Preview B (partido único): liga arriba, nombre bajo cada
//       escudo con el VS entre los logos y letras chicas, fecha
//       pequeña y lugar discretos al pie.
//   D · Serie completa (rango de fechas, p. ej. serie de béisbol):
//       la misma composición achicada, los juegos con fecha y
//       hora, cuenta atrás y estadio/ciudad discretos al pie.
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
// quedan vacías ('') y no se pintan.
export function buildSportsSharePoster(event, poster, { cityName = '', timeText = '', priceText = '', now } = {}) {
  if (!poster || poster.generic || !poster.home || !poster.away) return null;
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
      countdown: sportsSeriesCountdown(event.date, event.end_date, now),
    };
  }
  return {
    ...base,
    kind: 'single',
    dateLine: sportsShareDateLong(event?.date) || 'Fecha por confirmar',
    timeLine: timeText || '',
  };
}

// Ancho estimado del texto de la píldora en em (mayúsculas peso
// 900 de system-ui + tracking .14em), con un margen de seguridad.
// Sirve para achicar la letra hasta que la liga quepa en UNA línea
// dentro de su maxWidth, sin partirse nunca (Jonathan, 13 dic
// 18:12: «Haz más chica la píldora de clausura para que no se haga
// de 2 líneas»; en la ficha el maxWidth es 64% para no meterse
// debajo de atrás/corazón/compartir y a 4.4cqw «CLAUSURA 2027»
// se partía, mientras en compartir, con 94%, sí cabía).
function leaguePillTextEm(text) {
  let em = 0;
  for (const ch of String(text || '').toUpperCase()) {
    if (ch === ' ') em += 0.32;
    else if (ch >= '0' && ch <= '9') em += 0.64;
    else if (ch === 'I' || ch === 'Í' || ch === '|' || ch === '.') em += 0.34;
    else if (ch === 'J') em += 0.5;
    else if (ch === 'M') em += 0.92;
    else if (ch === 'W') em += 1;
    else if (ch === '-') em += 0.42;
    else em += 0.76;
    em += 0.14; // tracking
  }
  return em * 1.04;
}

// Tamaño de letra (cqw) con el que la liga cabe en una línea: el
// base, o menos si el texto es largo para el maxWidth dado. El
// maxWidth es % del contenido del póster, que lleva 4.5cqw de
// padding por lado (contenido = 91cqw), y hay que restar el
// padding horizontal de la propia píldora.
export function fitSportsLeaguePillFontSize(text, fontSize, padding, maxWidth) {
  const base = parseFloat(fontSize) || 3.9;
  const parts = String(padding || '').trim().split(/\s+/).map((p) => parseFloat(p) || 0);
  const padX = parts.length > 1 ? parts[1] : parts[0] || 0;
  const maxPct = parseFloat(maxWidth);
  const available = (Number.isFinite(maxPct) ? maxPct * 0.91 : 91) - padX * 2;
  const em = leaguePillTextEm(text);
  if (!em || available <= 0) return base;
  return Math.min(base, Math.floor((available / em) * 100) / 100);
}
