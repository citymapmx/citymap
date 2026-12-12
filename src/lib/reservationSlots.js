// Capacidad del día para BookingModal: la RPC reservation_slots
// devuelve solo {time,status,service} sin exponer la tabla
// reservations (que se cierra a anon en base). Fallback a la consulta
// directa mientras la RPC aún no exista: el código se despliega ANTES
// que el SQL y debe funcionar en ambos lados del cambio.
export async function fetchReservationSlots(sbClient, bizId, date) {
  try {
    const rows = await sbClient.rpc('reservation_slots', { p_biz_id: bizId, p_date: date });
    return Array.isArray(rows) ? rows : [];
  } catch {
    const rows = await sbClient.get("reservations", `?select=time,status,service&biz_id=eq.${bizId}&date=eq.${date}`);
    return Array.isArray(rows) ? rows : [];
  }
}
