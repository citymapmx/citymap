// Próximos partidos en el perfil de un equipo (13 dic 2026, Jonathan:
// «los equipos que tengan perfil podrían mostrar ahí su calendario;
// ahorita ese de Jaguares se puede utilizar con lo nuestro» y eligió
// A · Próximos partidos con pósters).
//
// El enlace partido ↔ perfil NO toca la base: los partidos de local
// de Jaguares de Nayarit (perfil Fideliza en Tepic, verificado por
// PostgREST el 13 dic 2026) traen `biz_id` NULL, y ligarlos por SQL
// exigiría el editor de Supabase. En código es seguro y general: un
// perfil deportivo (categoría «unidad deportiva») cuyo nombre (o
// slug) es un equipo del registro deportivo (SPORTS_TEAMS) muestra
// los partidos futuros de Deportes donde ese
// equipo es LOCAL según el título («Local vs Visitante — Liga»), más
// los que ya traigan su `biz_id` si algún día se ligan en base. Solo
// futuros (la serie en curso cuenta hasta su end_date), ordenados
// por fecha. Sin inventar datos: lo que no está en el evento no se
// pinta.
import {
  isSportsEvent,
  normalizeSportsText,
  parseSportsMatch,
  SPORTS_TEAMS,
} from './sportsEvent.js';

// Categorías de perfil deportivo (equipo o estadio) en base. Sin
// esta compuerta, un restaurante cuyo slug termina en el nombre de
// una ciudad-equipo («monterrey-casa-prime-monterrey») se confundía
// con el equipo Monterrey y heredaba su calendario (17 dic 2026,
// Jonathan). Jaguares de Nayarit y los estadios en base traen
// «unidad deportiva».
const SPORTS_PROFILE_CATEGORIES = new Set([
  'unidad deportiva',
  'deportes',
  'canchas',
]);

// Equipo del registro que corresponde a este negocio, o null si el
// negocio no es un equipo (la sección ni se pinta). Primero exige
// categoría deportiva; después empareja por nombre exacto
// normalizado contra el nombre y los alias del equipo, o por slug
// que termina en el slug del equipo (p. ej.
// «tepic-jaguares-de-nayarit» o «zapopan-estadio-charros-de-jalisco»).
export function teamForBusiness(business) {
  if (!business) return null;
  const category = normalizeSportsText(business.category);
  if (!SPORTS_PROFILE_CATEGORIES.has(category)) return null;
  const name = normalizeSportsText(business.name);
  const slug = String(business.slug || '').toLowerCase();
  return (
    SPORTS_TEAMS.find(
      (team) =>
        (name && (normalizeSportsText(team.name) === name || team.aliases.includes(name))) ||
        (slug && (slug === team.slug || slug.endsWith(`-${team.slug}`))),
    ) || null
  );
}

function localTodayStr(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Partidos de local futuros del equipo del negocio, ordenados por
// fecha (y hora). `today` inyectable para pruebas ('YYYY-MM-DD').
// Un partido con biz_id del negocio pero con el equipo de visitante
// no entra: la sección es el calendario en casa. Un evento ligado
// por biz_id sin «vs» en el título (genérico) sí entra, porque el
// enlace en base ya dice que es de este perfil.
export function upcomingTeamGames(events, business, { today, limit = 12 } = {}) {
  const team = teamForBusiness(business);
  if (!team || !Array.isArray(events)) return [];
  const todayStr = today || localTodayStr();
  return events
    .filter((ev) => {
      if (!ev || ev.status === 'rejected' || ev.active === false) return false;
      const lastDay = ev.end_date || ev.date || '';
      if (!lastDay || lastDay < todayStr) return false;
      const match = parseSportsMatch(ev.title);
      const isHome = match?.home?.slug === team.slug;
      const linked = business.id && ev.biz_id === business.id;
      if (isHome) return isSportsEvent(ev) || linked;
      return Boolean(linked && !match);
    })
    .sort((a, b) => {
      const byDate = String(a.date || '').localeCompare(String(b.date || ''));
      if (byDate) return byDate;
      return String(a.time || '').localeCompare(String(b.time || ''));
    })
    .slice(0, limit);
}

// «Vie 18 dic» o «18 – 20 dic» para serie, desde las fechas reales
// del evento. Sin fecha válida no se inventa nada ('').
export function teamGameDateLabel(event) {
  const fmt = (value, withWeekday) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return '';
    const d = new Date(`${value}T12:00:00Z`);
    if (!Number.isFinite(d.getTime())) return '';
    const parts = new Intl.DateTimeFormat('es-MX', {
      timeZone: 'UTC',
      ...(withWeekday ? { weekday: 'short' } : {}),
      day: 'numeric',
      month: 'short',
    }).format(d);
    const clean = parts.replace(/\./g, '').replace(',', '');
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  };
  const start = fmt(event?.date, true);
  if (!start) return '';
  if (event?.end_date && event.end_date > event.date) {
    const end = fmt(event.end_date, false);
    if (end) return `${start} – ${end}`;
  }
  return start;
}

// Hora en 12 h desde la columna time ('19:30' → '7:30 p. m.').
// Sin hora publicada no se pone nada.
export function teamGameTimeLabel(event) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(event?.time || ''));
  if (!m) return '';
  const h24 = Number(m[1]);
  if (h24 > 23) return '';
  const suffix = h24 >= 12 ? 'p. m.' : 'a. m.';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${m[2]} ${suffix}`;
}
