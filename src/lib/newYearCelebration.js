// Animación temporal de Año Nuevo 2027 (31 dic 2026, elección A+B de
// Jonathan): activa solo del 31 de diciembre de 2026 al 2 de enero de
// 2027 según la fecha LOCAL del usuario; después se apaga sola sin
// necesidad de otro despliegue.

export const NEW_YEAR_FIREWORKS_STORAGE_KEY = 'cg_new_year_2027_fireworks_date';

const ACTIVE_LOCAL_DATES = new Set(['2026-12-31', '2027-01-01', '2027-01-02']);

// Clave de día en hora local (no UTC): el 31 a las 11 p. m. en Mazatlán
// sigue siendo 31 aunque en UTC ya sea 1 de enero.
export function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isNewYearCelebrationActive(date = new Date()) {
  return ACTIVE_LOCAL_DATES.has(localDateKey(date));
}

// Fuegos (A): solo la primera vez del día, con el inicio en primer
// plano y sin «Reducir movimiento». El confeti al tocar (B) no usa
// esta regla: se puede repetir tocando el título o el logotipo.
export function shouldShowNewYearFireworks({
  date = new Date(),
  lastShownDate = null,
  reducedMotion = false,
  isBackground = false,
} = {}) {
  if (reducedMotion || isBackground) return false;
  if (!isNewYearCelebrationActive(date)) return false;
  return lastShownDate !== localDateKey(date);
}
