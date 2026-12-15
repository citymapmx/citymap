// Calendario mensual al inicio de la sección Eventos (E1, 29 nov 2026,
// elegido por Jonathan): el mes en cuadrícula con un punto por día que
// tiene eventos — rojo si hay concierto, verde si hay evento gratis —;
// al tocar un día, abajo salen solo sus eventos (el padre aplica el
// filtro de fecha personalizada que ya existe). Con flechas para pasar
// de mes. La lista y los filtros actuales no cambian: el calendario va
// arriba de la lista, no la reemplaza.
//
// Las marcas se calculan de `events` (los eventos listados de la ciudad,
// antes de los filtros de categoría/búsqueda/precio): un día con punto
// significa «hay eventos ese día en la ciudad»; los demás filtros
// siguen aplicando al tocarlo. Los días pasados y los días sin eventos
// no se pueden tocar (sin punto no hay nada que ver ese día).
import React, { useState, useEffect, useMemo } from "react";
import { calendarMonthWeeks, calendarDayMarks, monthLabel } from "../../lib/eventListing.js";
import { getEventPrice } from "../../lib/eventDetails.js";
import Icon from "../ui/Icon.jsx";

const WEEKDAY_LETTERS = ["L", "M", "X", "J", "V", "S", "D"];
const CONCERT_DOT = "#EF4444";
const FREE_DOT = "#22C55E";

const monthOf = (dateStr) => {
  const [year, month] = (dateStr || "").split("-").map(Number);
  return year && month ? { year, month } : null;
};

const monthKey = ({ year, month }) => `${year}-${String(month).padStart(2, "0")}`;

const shiftMonth = ({ year, month }, delta) => {
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
};

const formatDayShort = (dateStr) => {
  const [year, month, day] = (dateStr || "").split("-").map(Number);
  if (!year || !month || !day) return dateStr || "";
  return new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" }).format(new Date(year, month - 1, day));
};

export default function EventMonthCalendar({ events, selectedDate, onSelectDay, today, T, dark, t }) {
  const translate = (key, fallback) => (typeof t === "function" ? t(key, fallback) : fallback);
  const todayMonth = monthOf(today) || (() => { const d = new Date(); return { year: d.getFullYear(), month: d.getMonth() + 1 }; })();
  const [view, setView] = useState(() => monthOf(selectedDate) || todayMonth);

  // Si el día seleccionado cambia desde fuera (p. ej. la fecha
  // personalizada de la tarjeta de filtros), el calendario salta a su mes.
  useEffect(() => {
    const m = monthOf(selectedDate);
    if (m) setView(m);
  }, [selectedDate]);

  const weeks = useMemo(() => calendarMonthWeeks(view.year, view.month), [view]);
  const marks = useMemo(
    () => calendarDayMarks(events || [], view.year, view.month, (ev) => Boolean(getEventPrice(ev)?.free)),
    [events, view]
  );

  const isCurrentMonth = monthKey(view) === monthKey(todayMonth);
  const isPastMonth = monthKey(view) < monthKey(todayMonth);
  const viewLabel = monthLabel(monthKey(view));

  return (
    <div
      data-testid="event-month-calendar"
      style={{
        background: dark ? "rgba(255,255,255,0.04)" : "#FFFFFF",
        border: `1px solid ${T.border}`,
        borderRadius: 20,
        padding: "14px 14px 10px",
        marginBottom: 16,
      }}
    >
      {/* Encabezado del mes: flechas + «Hoy» para volver al mes actual */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>
        <button
          type="button"
          onClick={() => setView((v) => shiftMonth(v, -1))}
          disabled={isPastMonth}
          aria-label={translate("eventos_calendario_mes_anterior", "Mes anterior")}
          style={{
            width: 36, height: 36, borderRadius: "50%", border: `1px solid ${T.border}`,
            background: "transparent", color: T.text, cursor: isPastMonth ? "default" : "pointer",
            opacity: isPastMonth ? 0.35 : 1, display: "grid", placeItems: "center", flexShrink: 0,
          }}
        >
          <Icon name="chevron" size={18} color={T.text} style={{ transform: "rotate(180deg)" }} />
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <span style={{ fontSize: 17, fontWeight: 800, color: T.text, fontFamily: "var(--heading)", letterSpacing: "-0.3px", whiteSpace: "nowrap" }}>
            {viewLabel}
          </span>
          {!isCurrentMonth && (
            <button
              type="button"
              onClick={() => setView(todayMonth)}
              style={{
                border: "none", background: dark ? "rgba(255,255,255,0.08)" : "#E4E4E7", color: T.sub,
                fontSize: 12, fontWeight: 800, borderRadius: 9999, padding: "5px 10px", cursor: "pointer", fontFamily: "inherit",
              }}
            >
              {translate("eventos_calendario_hoy", "Hoy")}
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setView((v) => shiftMonth(v, 1))}
          aria-label={translate("eventos_calendario_mes_siguiente", "Mes siguiente")}
          style={{
            width: 36, height: 36, borderRadius: "50%", border: `1px solid ${T.border}`,
            background: "transparent", color: T.text, cursor: "pointer",
            display: "grid", placeItems: "center", flexShrink: 0,
          }}
        >
          <Icon name="chevron" size={18} color={T.text} />
        </button>
      </div>

      {/* Letras de los días (lunes primero) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, marginBottom: 2 }}>
        {WEEKDAY_LETTERS.map((letter) => (
          <div key={letter} style={{ textAlign: "center", fontSize: 11, fontWeight: 800, color: T.sub, padding: "4px 0" }}>
            {letter}
          </div>
        ))}
      </div>

      {/* Cuadrícula de días */}
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {weeks.map((week, wi) => (
          <div key={wi} style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}>
            {week.map((dayStr, di) => {
              if (!dayStr) return <div key={di} />;
              const day = Number(dayStr.slice(8, 10));
              const mark = marks.get(day);
              const isPast = today && dayStr < today;
              const isSelected = selectedDate === dayStr;
              const isToday = today === dayStr;
              const disabled = isPast || !mark;
              const label = mark
                ? `${formatDayShort(dayStr)} · ${mark.count} ${mark.count === 1 ? "evento" : "eventos"}`
                : formatDayShort(dayStr);
              return (
                <button
                  key={dayStr}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectDay?.(dayStr)}
                  aria-label={label}
                  aria-pressed={isSelected}
                  style={{
                    aspectRatio: "1",
                    borderRadius: 12,
                    border: "none",
                    background: isSelected ? (dark ? "#FFFFFF" : "#18181B") : "transparent",
                    color: isSelected ? (dark ? "#000000" : "#FFFFFF") : T.text,
                    fontSize: 15,
                    fontWeight: isToday || isSelected ? 800 : 600,
                    cursor: disabled ? "default" : "pointer",
                    opacity: disabled ? 0.35 : 1,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 3,
                    padding: 0,
                    fontFamily: "inherit",
                    boxShadow: !isSelected && isToday ? `inset 0 0 0 2px ${T.green}` : "none",
                  }}
                >
                  <span style={{ lineHeight: 1 }}>{day}</span>
                  <span style={{ display: "flex", gap: 3, height: 5, alignItems: "center" }}>
                    {mark?.concert && (
                      <span style={{ width: 5, height: 5, borderRadius: "50%", background: CONCERT_DOT }} />
                    )}
                    {mark?.free && (
                      <span style={{ width: 5, height: 5, borderRadius: "50%", background: FREE_DOT }} />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Leyenda de los puntos */}
      <div style={{ display: "flex", gap: 14, justifyContent: "center", paddingTop: 8 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 600, color: T.sub }}>
          <span style={{ width: 7, height: 7, borderRadius: "50%", background: CONCERT_DOT }} />
          {translate("eventos_calendario_concierto", "Concierto")}
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 600, color: T.sub }}>
          <span style={{ width: 7, height: 7, borderRadius: "50%", background: FREE_DOT }} />
          {translate("eventos_calendario_gratis", "Gratis")}
        </span>
      </div>

      {/* Día seleccionado: qué día se está viendo + quitar el filtro */}
      {selectedDate && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 10, paddingTop: 10, borderTop: `1px solid ${T.border}` }}>
          <span style={{ fontSize: 13.5, fontWeight: 700, color: T.text, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {translate("eventos_calendario_eventos_dia", "Eventos del")}{" "}{formatDayShort(selectedDate)}
          </span>
          <button
            type="button"
            onClick={() => onSelectDay?.(selectedDate)}
            style={{
              border: "none", background: dark ? "rgba(255,255,255,0.08)" : "#E4E4E7", color: T.sub,
              fontSize: 12.5, fontWeight: 800, borderRadius: 9999, padding: "6px 12px", cursor: "pointer",
              fontFamily: "inherit", flexShrink: 0,
            }}
          >
            {translate("eventos_calendario_quitar", "Quitar")} ×
          </button>
        </div>
      )}
    </div>
  );
}
