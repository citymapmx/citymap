// Horario de pedidos (14 dic 2026, Jonathan): solo se puede pedir
// cuando el negocio está abierto según su horario publicado
// (`businesses.schedule`); fuera de horario el menú se sigue viendo
// pero no deja agregar ni confirmar, con aviso claro.
//
// Regla de la casa: no inventar horarios. Si el negocio NO tiene
// horario publicado (schedule NULL, {}, type "none" o "appointment",
// o solo texto que no se puede leer), NO se bloquea por eso: se
// degrada con gracia y se puede pedir como hoy. Solo bloquea un
// horario real y legible que dice cerrado ahora (incluye el día
// marcado «Cerrado» y los turnos que cruzan medianoche, que ya sabe
// leer isOpenNow de utils.js, la misma función de la ficha).
import { getSmartScheduleInfo, isOpenNow } from './utils.js';

export const SCHEDULE_DAYS = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'];

// El schedule puede venir como objeto (PostgREST) o como texto JSON
// en algunos caminos viejos de carga; se normaliza sin inventar nada.
export function parseSchedule(biz) {
  const raw = biz?.schedule;
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }
  return typeof raw === 'object' ? raw : null;
}

const TIME_RE = /(\d{1,2})(?:\s*:\s*(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?/i;

function dayValueIsReadable(value) {
  if (typeof value !== 'string') return false;
  const text = value.trim();
  if (!text) return false;
  if (/cerrado/i.test(text)) return true;
  // Un rango legible trae al menos dos horas separadas por guión o «a».
  const shifts = text.split(/\n|,|\by\b/i).map((s) => s.trim()).filter(Boolean);
  return shifts.some((shift) => {
    const segs = shift.split(/\s*[-–]\s*|\s+a\s+/i).map((s) => s.trim());
    return segs.length >= 2 && TIME_RE.test(segs[0]) && TIME_RE.test(segs[1]);
  });
}

// ¿Hay horario publicado y legible? "always_open" sí (abierto 24/7).
// "none" (sin horario) y "appointment" (previa cita) no son horario
// de pedidos: no bloquean.
export function hasPublishedSchedule(biz) {
  const sch = parseSchedule(biz);
  if (!sch || Object.keys(sch).length === 0) return false;
  if (sch.type === 'always_open') return true;
  if (sch.type === 'none' || sch.type === 'appointment') return false;
  return SCHEDULE_DAYS.some((day) => dayValueIsReadable(sch[day]));
}

function todayKey(timeZone, now) {
  try {
    const weekday = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone || undefined, weekday: 'short',
    }).format(now);
    return { Sun: 'dom', Mon: 'lun', Tue: 'mar', Wed: 'mie', Thu: 'jue', Fri: 'vie', Sat: 'sab' }[weekday] || null;
  } catch {
    return null;
  }
}

// Una hora suelta a 12 h («9:00 a.m.»). Si ya trae a.m./p.m. se
// respeta; si viene en 24 h se convierte (regla de la casa: 12 h).
function formatTime12h(segment) {
  const m = String(segment || '').trim().match(TIME_RE);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2] || '0', 10);
  const period = (m[3] || '').replace(/\./g, '').toLowerCase();
  if (period === 'pm' && h !== 12) h += 12;
  if (period === 'am' && h === 12) h = 0;
  if (h > 24 || min > 59) return null;
  const h12 = h % 12 || 12;
  return `${h12}:${String(min).padStart(2, '0')} ${h >= 12 && h < 24 ? 'p.m.' : 'a.m.'}`;
}

// Rango de hoy tal como está publicado, en 12 h:
// «9:00 a.m. – 10:00 p.m.» (varios turnos separados por coma), o
// null si hoy no hay rango (cerrado o sin dato de hoy).
export function todayScheduleLabel(biz, { timeZone = null, now = new Date() } = {}) {
  const sch = parseSchedule(biz);
  if (!sch) return null;
  if (sch.type === 'always_open') return 'Abierto 24/7';
  const key = todayKey(timeZone, now);
  const txt = key ? sch[key] : null;
  if (!txt || typeof txt !== 'string' || /cerrado/i.test(txt)) return null;
  const ranges = txt.split(/\n|,|\by\b/i).map((s) => s.trim()).filter(Boolean)
    .map((shift) => {
      const segs = shift.split(/\s*[-–]\s*|\s+a\s+/i).map((s) => s.trim());
      if (segs.length < 2) return null;
      const from = formatTime12h(segs[0]);
      const to = formatTime12h(segs[1]);
      return from && to ? `${from} – ${to}` : null;
    })
    .filter(Boolean);
  return ranges.length ? ranges.join(', ') : null;
}

// Estado de pedidos ahora: { known, open, blocked, todayLabel,
// statusText }. Sin horario publicado: known=false, open=true,
// blocked=false (no se inventa un cierre). Con horario: open sale de
// isOpenNow (misma lectura que la ficha, con turnos nocturnos) y
// statusText es el texto dinámico de getSmartScheduleInfo («Cerrado,
// abre hoy a las 9:00am»), que t() ya sabe traducir a inglés.
export function orderingStatus(biz, { timeZone = null, now = new Date() } = {}) {
  const known = hasPublishedSchedule(biz);
  if (!known) {
    return { known: false, open: true, blocked: false, todayLabel: null, statusText: null };
  }
  const sch = parseSchedule(biz);
  const normalizedBiz = { ...biz, schedule: sch };
  const open = sch.type === 'always_open' ? true : isOpenNow(normalizedBiz, timeZone || undefined, now);
  const info = getSmartScheduleInfo(normalizedBiz, timeZone || undefined, now);
  const statusText = Array.isArray(info?.text)
    ? (info.text.find((part) => typeof part === 'string' && part.trim()) || null)
    : (typeof info?.text === 'string' && info.text.trim() ? info.text : null);
  return {
    known: true,
    open,
    blocked: !open,
    todayLabel: todayScheduleLabel(biz, { timeZone, now }),
    statusText,
  };
}

// Aviso de cerrado del menú, opción C (15 dic 2026, Jonathan, tras ver
// la tarjeta amarilla de Campomar Puerto Vallarta): sin tarjeta, solo
// el texto ámbar bajo el nombre del negocio, en una sola mención:
// «Cerrado · Abre hoy 12:30 p. m.». Sale del mismo statusText de
// getSmartScheduleInfo («Cerrado, abre hoy a las 12:30pm»): no se
// inventa ninguna hora, solo se acorta la redacción y la hora queda
// en 12 h con «a. m.» / «p. m.». t() lo traduce a inglés con los
// patrones de translateDynamicStatus (i18n.js). Si el texto no
// coincide con ningún patrón conocido se devuelve tal cual.
export function closedMenuNoticeText(statusText) {
  const text = typeof statusText === 'string' ? statusText.trim() : '';
  if (!text) return 'Cerrado';
  let m = text.match(/^cerrado, abre (hoy|mañana|el (?:domingo|lunes|martes|miércoles|jueves|viernes|sábado)) a las? (\d{1,2}:\d{2})(am|pm)$/i);
  if (m) {
    const when = m[1].toLowerCase();
    const period = m[3].toLowerCase() === 'pm' ? 'p. m.' : 'a. m.';
    return `Cerrado · Abre ${when} ${m[2]} ${period}`;
  }
  m = text.match(/^abre pronto \((\d+)m\)$/i);
  if (m) return `Cerrado · Abre pronto (${m[1]}m)`;
  return text;
}
