import { sb } from './supabase.js';

// Seguridad Wallet (auditoría 15 dic 2026, P1-1): los endpoints de
// Wallet exigen el JWT de sesión y leen los sellos de la base; el
// cliente ya no manda sellos ni datos del pase, solo member_id.
// ensureFreshSession renueva el token si venció con la app abierta
// (mismo patrón que Admin/MyOrders); si no hay sesión devuelve {}
// y el servidor responde 401 en claro.
export async function walletAuthHeaders() {
  try {
    await sb.ensureFreshSession?.();
  } catch { /* sin sesión fresca se manda el token guardado, si hay */ }
  let token = sb._token || null;
  if (!token) {
    try { token = localStorage.getItem('cg_t'); } catch { token = null; }
  }
  return token ? { Authorization: `Bearer ${token}` } : {};
}
