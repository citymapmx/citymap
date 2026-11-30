import { useState, useEffect, useMemo } from "react";
import Icon from "./ui/Icon.jsx";
import { sb } from "../lib/supabase.js";
import { useTranslation } from "../hooks/useTranslation.js";

// ── «Mis reservaciones» en Mi Perfil (29 Nov 2026, Jonathan) ──
// La reserva nace por `secure_reserve` con `p_user_id` (BookingModal):
// si el cliente inició sesión, la fila lleva su `user_id`; si reservó
// como invitado, `user_id` queda en null y esa reserva NO es de nadie
// en Mi Perfil (no se inventa dueño). Por eso la consulta filtra por
// `user_id=eq.<uid>` y el reparto vuelve a exigir `user_id` presente.
//
// Cancelar NO usa `window.confirm`: en el WebView de la app el diálogo
// nativo puede no aparecer y el tap vuelve en silencio (misma lección
// que el borrado del dueño en `reservationDelete.js`). La confirmación
// vive dentro de la propia fila. Y como el PATCH de PostgREST devuelve
// 200 con `[]` cuando RLS no aplica el cambio, la cancelación se
// verifica por relectura antes de mover la reserva al historial.

// ── Lógica pura (exportada para las pruebas) ──
export function todayLocalStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const ACTIVE_STATUSES = ["pending", "confirmed"];

export function isUpcomingReservation(r, todayStr) {
  if (!r || !r.user_id) return false;
  if (!ACTIVE_STATUSES.includes(r.status)) return false;
  if (!r.date) return false;
  return r.date >= todayStr;
}

function byDateTimeAsc(a, b) {
  if (a.date !== b.date) return (a.date || "") < (b.date || "") ? -1 : 1;
  return (a.time || "") < (b.time || "") ? -1 : 1;
}

export function splitReservations(list, todayStr, userId) {
  // Solo filas con dueño Y del usuario actual: una reserva sin `user_id`
  // (invitado) nunca se muestra como propia, aunque llegue en la lista
  // por error, y tampoco las de otro usuario. Las "deleted" (borrado
  // del dueño) no salen ni en el historial.
  const mine = (Array.isArray(list) ? list : []).filter(
    (r) => r && r.user_id && (!userId || r.user_id === userId) && r.status !== "deleted"
  );
  const upcoming = mine.filter((r) => isUpcomingReservation(r, todayStr)).sort(byDateTimeAsc);
  const history = mine.filter((r) => !isUpcomingReservation(r, todayStr)).sort((a, b) => byDateTimeAsc(b, a));
  return { upcoming, history };
}

// Cancelar como cliente: pasa a "cancelled" (no "deleted": ese es el
// borrado del dueño) y se verifica por relectura, igual que
// `softDeleteReservation`. Si RLS bloquea el PATCH, la relectura sigue
// en el estado viejo y se reporta "sin-cambios" en vez de mentir.
export async function cancelMyReservation(sbClient, id) {
  try {
    await sbClient.patch("reservations", id, { status: "cancelled" });
    const rows = await sbClient.get("reservations", `?id=eq.${id}&select=status`);
    const status = Array.isArray(rows) ? rows[0]?.status : rows?.status;
    if (status !== "cancelled") return { ok: false, reason: "sin-cambios" };
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: "error", error: err };
  }
}

export function formatResDate(dateStr, lang) {
  if (!dateStr) return "";
  try {
    return new Date(`${dateStr}T00:00:00`).toLocaleDateString(lang === "en" ? "en-US" : "es-MX", {
      weekday: "short", day: "numeric", month: "short", year: "numeric",
    });
  } catch { return dateStr; }
}

export function formatResTime(timeStr, lang) {
  if (!timeStr) return "";
  if (timeStr === "00:00") return null; // día completo: lo pinta el llamador
  const [h, m] = timeStr.split(":");
  let hh = parseInt(h, 10);
  const ampm = hh >= 12 ? (lang === "en" ? "PM" : "p. m.") : (lang === "en" ? "AM" : "a. m.");
  if (hh === 0) hh = 12;
  if (hh > 12) hh -= 12;
  return `${hh}:${m} ${ampm}`;
}

function statusStyle(status, dark) {
  if (status === "confirmed") return { bg: dark ? "rgba(34,197,94,0.15)" : "#DCFCE7", color: dark ? "#4ADE80" : "#16A34A" };
  if (status === "pending") return { bg: dark ? "rgba(245,158,11,0.15)" : "#FEF3C7", color: dark ? "#FBBF24" : "#B45309" };
  if (status === "cancelled") return { bg: dark ? "rgba(220,38,38,0.15)" : "#FEE2E2", color: dark ? "#F87171" : "#DC2626" };
  return { bg: dark ? "rgba(255,255,255,0.06)" : "#F3F4F6", color: dark ? "#A1A1AA" : "#6B7280" };
}

// ── Lista (presentacional: recibe la lista ya filtrada por usuario) ──
export function MyReservationsList({ list, userId, bizNameById, T, dark, t, lang, onCancel }) {
  const [confirmingId, setConfirmingId] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);
  const { upcoming, history } = useMemo(
    () => splitReservations(list, todayLocalStr(), userId),
    [list, userId]
  );

  const statusLabel = (status) => {
    if (status === "pending") return t("cuenta_reservaciones_pendiente", "Pendiente");
    if (status === "confirmed") return t("cuenta_reservaciones_confirmada", "Confirmada");
    if (status === "cancelled") return t("cuenta_reservaciones_cancelada_estado", "Cancelada");
    if (status === "completed") return t("cuenta_reservaciones_completada", "Completada");
    if (status === "noshow") return t("cuenta_reservaciones_no_asistio", "No asistió");
    return status || "";
  };

  const card = (r, canCancel) => {
    const st = statusStyle(r.status, dark);
    const bizName = bizNameById?.get(r.biz_id) || bizNameById?.get(r.business_id) || "";
    const time = formatResTime(r.time, lang);
    const confirming = confirmingId === r.id;
    const cancelling = cancellingId === r.id;
    return (
      <div key={r.id} style={{ background: T.white, borderRadius: 12, padding: "12px 14px", marginBottom: 8, border: `1px solid ${T.border}` }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: T.text }}>{bizName || r.service || ""}</div>
            {bizName && r.service && (
              <div style={{ fontSize: 12, color: T.sub, marginTop: 2 }}>{r.service}</div>
            )}
            <div style={{ fontSize: 12, color: T.sub, marginTop: 4, display: "flex", alignItems: "center", gap: 4 }}>
              <Icon name="calendar" size={13} color={T.sub} />
              {formatResDate(r.date, lang)}
              {time ? ` · ${time}` : ` · ${t("cuenta_reservaciones_todo_el_dia", "Todo el día")}`}
            </div>
          </div>
          <span style={{ background: st.bg, color: st.color, borderRadius: 20, padding: "3px 10px", fontSize: 10, fontWeight: 700, flexShrink: 0, whiteSpace: "nowrap" }}>{statusLabel(r.status)}</span>
        </div>
        {canCancel && !confirming && (
          <button
            onClick={() => setConfirmingId(r.id)}
            style={{ width: "100%", marginTop: 10, padding: "9px 0", background: "transparent", border: `1px solid ${dark ? "rgba(220,38,38,0.35)" : "rgba(220,38,38,0.2)"}`, borderRadius: 10, fontSize: 13, fontWeight: 700, color: dark ? "#F87171" : "#DC2626", cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
          >
            <Icon name="x" size={14} color={dark ? "#F87171" : "#DC2626"} /> {t("cuenta_reservaciones_cancelar", "Cancelar")}
          </button>
        )}
        {canCancel && confirming && (
          <div style={{ marginTop: 10, background: dark ? "rgba(220,38,38,0.12)" : "#FEF2F2", border: `1px solid ${dark ? "rgba(220,38,38,0.35)" : "#FECACA"}`, borderRadius: 10, padding: "10px 12px" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: T.text, marginBottom: 8, textAlign: "center" }}>{t("cuenta_reservaciones_cancelar_pregunta", "¿Cancelar esta reservación?")}</div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={() => setConfirmingId(null)}
                disabled={cancelling}
                style={{ flex: 1, padding: "9px 0", background: T.bg, border: `1px solid ${T.border}`, borderRadius: 10, fontSize: 13, fontWeight: 700, color: T.text, cursor: "pointer", fontFamily: "inherit", opacity: cancelling ? 0.6 : 1 }}
              >
                {t("cancelar", "Cancelar")}
              </button>
              <button
                onClick={async () => {
                  if (cancelling) return;
                  setCancellingId(r.id);
                  try { await onCancel?.(r.id); } finally { setCancellingId(null); setConfirmingId(null); }
                }}
                disabled={cancelling}
                style={{ flex: 1, padding: "9px 0", background: "#DC2626", border: "none", borderRadius: 10, fontSize: 13, fontWeight: 700, color: "#fff", cursor: "pointer", fontFamily: "inherit", opacity: cancelling ? 0.7 : 1 }}
              >
                {cancelling ? t("cuenta_reservaciones_cancelando", "Cancelando…") : t("cuenta_reservaciones_si_cancelar", "Sí, cancelar")}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ padding: "16px 16px 0" }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: T.sub, marginBottom: 10, textTransform: "uppercase", letterSpacing: 0.5 }}>{t("cuenta_mis_reservaciones", "Mis reservaciones")}</div>
      {upcoming.length === 0 && history.length === 0 && (
        <div style={{ background: T.white, borderRadius: 12, padding: "16px 14px", border: `1px solid ${T.border}`, fontSize: 13, color: T.sub, textAlign: "center" }}>
          {t("cuenta_reservaciones_vacio", "Aún no tienes reservaciones")}
        </div>
      )}
      {upcoming.length > 0 && (
        <>
          <div style={{ fontSize: 12, fontWeight: 800, color: T.text, marginBottom: 8 }}>{t("cuenta_reservaciones_proximas", "Próximas")}</div>
          {upcoming.map((r) => card(r, true))}
        </>
      )}
      {history.length > 0 && (
        <>
          <div style={{ fontSize: 12, fontWeight: 800, color: T.text, marginBottom: 8, marginTop: upcoming.length > 0 ? 8 : 0 }}>{t("cuenta_reservaciones_historial", "Historial")}</div>
          {history.map((r) => card(r, false))}
        </>
      )}
    </div>
  );
}

// ── Contenedor: carga solo las reservaciones del usuario actual ──
export default function MyReservations({ user, biz, T, dark, toast$ }) {
  const { t, lang } = useTranslation();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);

  const bizNameById = useMemo(() => {
    const m = new Map();
    (Array.isArray(biz) ? biz : []).forEach((b) => { if (b?.id) m.set(b.id, b.name); });
    return m;
  }, [biz]);

  useEffect(() => {
    if (!user?.id) { setList([]); setLoading(false); return; }
    let live = true;
    setLoading(true);
    sb.get("reservations", `?user_id=eq.${user.id}&status=neq.deleted&order=date.asc&limit=100`)
      .then((res) => { if (live && Array.isArray(res)) setList(res); })
      .catch(() => { if (live) setList([]); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [user?.id]);

  if (!user) return null;

  const handleCancel = async (id) => {
    const res = await cancelMyReservation(sb, id);
    if (res.ok) {
      setList((prev) => prev.map((r) => (r.id === id ? { ...r, status: "cancelled" } : r)));
      toast$?.(t("cuenta_reservaciones_cancelada", "Reservación cancelada"));
    } else {
      toast$?.(t("cuenta_reservaciones_no_cancelada", "No se pudo cancelar la reservación, inténtalo de nuevo"));
    }
  };

  if (loading) {
    return (
      <div style={{ padding: "16px 16px 0" }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: T.sub, marginBottom: 10, textTransform: "uppercase", letterSpacing: 0.5 }}>{t("cuenta_mis_reservaciones", "Mis reservaciones")}</div>
        <div style={{ fontSize: 13, color: T.sub }}>{t("cuenta_reservaciones_cargando", "Cargando tus reservaciones…")}</div>
      </div>
    );
  }

  return (
    <MyReservationsList
      list={list}
      userId={user?.id}
      bizNameById={bizNameById}
      T={T}
      dark={dark}
      t={t}
      lang={lang}
      onCancel={handleCancel}
    />
  );
}
