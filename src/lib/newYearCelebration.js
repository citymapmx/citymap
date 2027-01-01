// Animación temporal de Año Nuevo 2027 (31 dic 2026, elección A+B de
// Jonathan): activa solo del 31 de diciembre de 2026 al 2 de enero de
// 2027 según la fecha LOCAL del usuario; después se apaga sola sin
// necesidad de otro despliegue.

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

// Fuegos (A): bucle continuo mientras se está en el inicio de
// ciudad durante la ventana activa («que no se detengan mientras
// estás en el inicio», Jonathan 31 dic 2026), con el inicio en
// primer plano y sin «Reducir movimiento». El componente pausa el
// bucle al salir del inicio, en fondo y con el héroe fuera de
// pantalla. El confeti al tocar (B) se repite tocando título/logotipo.
export function shouldShowNewYearFireworks({
  date = new Date(),
  reducedMotion = false,
  isBackground = false,
} = {}) {
  if (reducedMotion || isBackground) return false;
  return isNewYearCelebrationActive(date);
}
