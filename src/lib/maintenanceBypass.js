// Acceso de administrador para saltar la pantalla de mantenimiento
// (29 nov 2026, Supabase restringido por exceed_egress_quota).
//
// Mientras MAINTENANCE_MODE esté en true, la app muestra SOLO la pantalla
// de mantenimiento. Este bypass es una marca LOCAL (localStorage) en el
// dispositivo: no depende de Supabase ni de la red (ambos caídos) y no
// pide contraseña ni login. Solo sirve para que Jonathan pueda ver el
// sitio normal en su teléfono y seguir probando mejoras mientras los
// visitantes ven el mantenimiento.
//
// ADVERTENCIA: cualquiera que descubra el acceso puede saltarse el
// mantenimiento. Es aceptable para una ventana de 3 días (la cuota se
// resetea el 2 dic 2026), pero hay que quitar el mantenimiento entero
// (MAINTENANCE_MODE = false) en cuanto el servicio vuelva.

export const MAINTENANCE_BYPASS_KEY = 'maintenanceBypass';

const hasWindow = () => typeof window !== 'undefined';

export function getMaintenanceBypass() {
  if (!hasWindow()) return false;
  try {
    return window.localStorage.getItem(MAINTENANCE_BYPASS_KEY) === '1';
  } catch {
    return false;
  }
}

export function setMaintenanceBypass(on) {
  if (!hasWindow()) return false;
  try {
    if (on) window.localStorage.setItem(MAINTENANCE_BYPASS_KEY, '1');
    else window.localStorage.removeItem(MAINTENANCE_BYPASS_KEY);
    return on;
  } catch {
    return false;
  }
}

// Aplica los parámetros de URL y devuelve si el bypass está activo:
//   ?sin-mantenimiento=1  → activa el bypass en este dispositivo
//   ?mantenimiento=1      → quita el bypass (vuelve a verse el mantenimiento)
// El parámetro se limpia de la dirección sin recargar (replaceState).
export function resolveMaintenanceBypass() {
  if (!hasWindow()) return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('sin-mantenimiento') === '1') {
      setMaintenanceBypass(true);
      params.delete('sin-mantenimiento');
      window.history.replaceState(null, '', `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`);
    } else if (params.get('mantenimiento') === '1') {
      setMaintenanceBypass(false);
      params.delete('mantenimiento');
      window.history.replaceState(null, '', `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`);
    }
  } catch {
    // Sin acceso a location/history: se ignora y manda localStorage.
  }
  return getMaintenanceBypass();
}
