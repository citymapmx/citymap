// «Tu mes en CityMap» (P2, 29 nov 2026, elegido por Jonathan): tarjeta-
// resumen del mes en curso en Mi Perfil, estilo Wrapped. SOLO datos
// reales del usuario (ver src/lib/monthWrapped.js para las definiciones
// de cada cifra); cada bloque sin datos — o sin poder verificarse — no
// se muestra. Si las dos consultas al servidor fallan (p. ej. con
// Supabase restringido), la tarjeta NO se muestra en absoluto: un
// «Aún no hay actividad» sería mentira cuando lo que falla es la red.
import { useState, useEffect, useMemo } from "react";
import Icon from "./ui/Icon.jsx";
import { sb } from "../lib/supabase.js";
import { currentMonthRange, buildMonthSummary, buildMonthShareText } from "../lib/monthWrapped.js";

export default function MonthWrapped({ user, T, dark, t, toast$, favIds, biz, events, savedEventIds }) {
  // undefined = cargando; null = la consulta falló (dato no verificable);
  // [] = cargó y no hay nada (dato real: cero).
  const [reservations, setReservations] = useState(undefined);
  const [reviews, setReviews] = useState(undefined);
  const [savedEvents, setSavedEvents] = useState(undefined);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    const range = currentMonthRange();
    // Reservaciones propias (la fecha de la reserva, no su creación).
    sb.get("reservations", `?user_id=eq.${user.id}&status=neq.deleted&select=biz_id,date,status&order=date.asc&limit=200`)
      .then((rows) => { if (!cancelled) setReservations(Array.isArray(rows) ? rows : []); })
      .catch(() => { if (!cancelled) setReservations(null); });
    // Reseñas propias creadas en el mes.
    // Ventana en instantes UTC de la medianoche local (E-B, 1 dic 2026):
    // con `range.start`/`range.end` (fechas civiles) la ventana empezaba
    // a las 18:00 del día anterior en hora local y metía reseñas del mes
    // pasado; con startISO/endISO empieza a las 00:00 locales del 1º.
    sb.get("reviews", `?user_id=eq.${user.id}&select=id,biz_id,experience_id,created_at&created_at=gte.${range.startISO}&created_at=lt.${range.endISO}&limit=200`)
      .then((rows) => { if (!cancelled) setReviews(Array.isArray(rows) ? rows : []); })
      .catch(() => { if (!cancelled) setReviews(null); });
    // Eventos guardados: sus fechas reales desde el servidor.
    const ids = [...new Set(savedEventIds || [])];
    if (ids.length === 0) {
      setSavedEvents([]);
    } else {
      sb.get("events", `?id=in.(${ids.join(",")})&select=id,date,end_date`)
        .then((rows) => { if (!cancelled) setSavedEvents(Array.isArray(rows) ? rows : []); })
        .catch(() => { if (!cancelled) setSavedEvents(null); });
    }
    return () => { cancelled = true; };
  }, [user?.id, savedEventIds]);

  // Si la consulta de eventos guardados falló, se resuelven con la lista
  // de eventos que ya trae la app (fechas reales, aunque la lista pueda
  // estar incompleta por paginación).
  const resolvedSavedEvents = useMemo(() => {
    if (savedEvents === undefined) return undefined;
    if (savedEvents === null) {
      const ids = new Set(savedEventIds || []);
      return (events || []).filter((ev) => ids.has(ev?.id));
    }
    return savedEvents;
  }, [savedEvents, events, savedEventIds]);

  const ready = reservations !== undefined && reviews !== undefined && resolvedSavedEvents !== undefined;
  const summary = useMemo(() => {
    if (!ready) return null;
    return buildMonthSummary({
      reservations: reservations === null ? [] : reservations,
      reviews: reviews === null ? [] : reviews,
      savedEvents: resolvedSavedEvents,
      favorites: favIds,
      businesses: biz,
    });
  }, [ready, reservations, reviews, resolvedSavedEvents, favIds, biz]);

  if (!user || !ready || !summary) return null;
  // Sin datos Y sin poder verificar el servidor: no se muestra nada
  // (el estado vacío sería mentira con la red caída).
  const serverOk = reservations !== null && reviews !== null;
  if (!summary.hasData && !serverOk) return null;

  const shareText = buildMonthShareText(summary);
  const onShare = async () => {
    if (!shareText || sharing) return;
    setSharing(true);
    try {
      if (navigator.share) {
        await navigator.share({ title: t("tu_mes_titulo", "Tu mes en CityMap"), text: shareText });
      } else {
        await navigator.clipboard?.writeText(shareText);
        toast$(t("tu_mes_resumen_copiado", "Resumen copiado"));
      }
    } catch {
      // El usuario cerró el diálogo de compartir: no es un error.
    } finally {
      setSharing(false);
    }
  };

  const stat = (icon, count, label) => (
    <div style={{ flex: 1, minWidth: 0, textAlign: "center" }}>
      <Icon name={icon} size={18} color={T.green} />
      <div style={{ fontSize: 22, fontWeight: 900, color: T.text, lineHeight: 1.2, marginTop: 4 }}>{count}</div>
      <div style={{ fontSize: 11, fontWeight: 600, color: T.sub, marginTop: 2, lineHeight: 1.3 }}>{label}</div>
    </div>
  );

  return (
    <div style={{ padding: "16px 16px 0" }}>
      <div style={{ background: T.white, borderRadius: 16, border: `1px solid ${T.border}`, padding: "16px" }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 17, fontWeight: 800, color: T.text }}>{t("tu_mes_titulo", "Tu mes en CityMap")}</div>
            <div style={{ fontSize: 12, color: T.sub, marginTop: 2, textTransform: "capitalize" }}>{summary.monthLabel}</div>
          </div>
          {shareText && (
            <button onClick={onShare} disabled={sharing} className="press" style={{ flexShrink: 0, display: "flex", alignItems: "center", gap: 6, padding: "8px 12px", background: T.bg, border: `1px solid ${T.border}`, borderRadius: 9999, fontSize: 13, fontWeight: 700, color: T.text, cursor: "pointer", fontFamily: "inherit", opacity: sharing ? 0.6 : 1 }}>
              <Icon name="share" size={14} color={T.text} /> {t("compartir", "Compartir")}
            </button>
          )}
        </div>
        {summary.hasData ? (
          <>
            <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
              {summary.visitedCount > 0 && stat("pin", summary.visitedCount, t("tu_mes_lugares", "Lugares visitados"))}
              {summary.savedEventsCount > 0 && stat("calendar", summary.savedEventsCount, t("tu_mes_eventos", "Eventos guardados"))}
              {summary.reviewsCount > 0 && stat("star", summary.reviewsCount, t("tu_mes_resenas", "Reseñas escritas"))}
            </div>
            {summary.topCategories.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: T.sub, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>{t("tu_mes_categorias", "Tus categorías favoritas")}</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {summary.topCategories.map((c) => (
                    <span key={c.name} style={{ padding: "6px 12px", background: T.bg, border: `1px solid ${T.border}`, borderRadius: 9999, fontSize: 13, fontWeight: 700, color: T.text }}>
                      {c.name} · {c.count}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <div style={{ fontSize: 14, color: T.sub, lineHeight: 1.5, marginTop: 12 }}>
            {t("tu_mes_sin_actividad", "Aún no hay actividad este mes. Guarda eventos, reserva o escribe una reseña y aparecerán aquí.")}
          </div>
        )}
      </div>
    </div>
  );
}
