import React, { useState, useEffect, useMemo } from "react";
import { activityByBiz } from "../../lib/businessAnalytics.js";

const TRAFFIC_THRESHOLDS = {
  dead: 5,    // 0-5 vistas = rojo
  low: 30,    // 6-30 = amarillo
  // 31+ = verde
};

// La lista muestra solo los primeros 10 y carga de 10 en 10 (10 dic 2026).
const PAGE_SIZE = 10;

// Color del tráfico (umbrales sin tocar, 10 dic 2026): lo llevan el
// punto y el NÚMERO de visitas. Las cajas ya no tienen color.
function trafficColor(views) {
  return views <= TRAFFIC_THRESHOLDS.dead
    ? "#EF4444"
    : views <= TRAFFIC_THRESHOLDS.low
      ? "#F59E0B"
      : "#10B981";
}

function TrafficDot({ views }) {
  return (
    <span style={{
      display: "inline-block",
      width: 8, height: 8,
      borderRadius: "50%",
      background: trafficColor(views),
      flexShrink: 0,
      marginRight: 6
    }} />
  );
}

// Filas blancas y compactas (reversión 10 dic 2026, pedido de Jonathan:
// las tarjetas negras eran muy grandes). En la fila solo queda el conteo
// de visitas; el desglose y las últimas 24 h viven en la tarjeta de
// detalle del negocio, que se abre al presionar la fila (onOpenAnalytics).
export default function AdminActivityTab({ data, sb, onToast, load, T, onOpenAnalytics }) {
  // Vive sobre la cáscara clara fija del admin: paleta clara local en oscuro.
  const LT = T.dark ? { text: "#18181B", sub: "#71717A", border: "#E4E4E7", white: "#FFFFFF", bg: "#FFFFFF" } : { ...T, bg: "#FFFFFF" };
  const [cityFilter, setCityFilter] = useState("all");
  const [sortBy, setSortBy] = useState("views_desc"); // Más vistas primero al abrir (10 dic 2026)
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState("7"); // días; Últimos 7 días al abrir (10 dic 2026)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const cities = useMemo(() => {
    const seen = new Set();
    (data.biz || []).forEach(b => {
      if (b.city_slug) b.city_slug.split(",").forEach(c => seen.add(c.trim()));
    });
    return Array.from(seen).sort();
  }, [data.biz]);

  const cutoff = useMemo(() => {
    if (period === "all") return null;
    const d = new Date();
    d.setDate(d.getDate() - Number(period));
    return d.toISOString();
  }, [period]);

  // «Todo el tiempo» pide la historia completa una sola vez (la lista
  // trae solo 90 días por defecto: optimización Admin 24 nov 2026).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (period === "all") load("analytics-all");
  }, [period]);

  const bizWithViews = useMemo(() => {
    const perBiz = activityByBiz(data.analytics || [], cutoff);

    let list = (data.biz || [])
      .filter(b => b.status === "approved")
      .filter(b => cityFilter === "all" || (b.city_slug && b.city_slug.split(",").map(s => s.trim()).includes(cityFilter)))
      .filter(b => !search || b.name?.toLowerCase().includes(search.toLowerCase()))
      .map(b => {
        const a = perBiz[b.id] || { total: 0 };
        return { ...b, views: a.total };
      });

    if (sortBy === "views_asc") list.sort((a, b) => a.views - b.views);
    else if (sortBy === "views_desc") list.sort((a, b) => b.views - a.views);
    else if (sortBy === "name") list.sort((a, b) => (a.name || "").localeCompare(b.name || ""));

    return list;
  }, [data.biz, data.analytics, cityFilter, search, sortBy, cutoff]);

  // Paginación de 10 en 10 (10 dic 2026): la lista muestra solo los
  // primeros 10 y «Cargar más» suma 10. Al cambiar cualquier filtro
  // (búsqueda, periodo, ciudad, orden) vuelve a los primeros 10.
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [search, period, cityFilter, sortBy]);

  const visibleBiz = useMemo(
    () => bizWithViews.slice(0, visibleCount),
    [bizWithViews, visibleCount]
  );

  const stats = useMemo(() => ({
    dead: bizWithViews.filter(b => b.views <= TRAFFIC_THRESHOLDS.dead).length,
    low: bizWithViews.filter(b => b.views > TRAFFIC_THRESHOLDS.dead && b.views <= TRAFFIC_THRESHOLDS.low).length,
    active: bizWithViews.filter(b => b.views > TRAFFIC_THRESHOLDS.low).length,
  }), [bizWithViews]);

  const deleteBiz = async (id, name) => {
    if (!window.confirm(`¿Eliminar "${name}"? Esta acción no se puede deshacer.`)) return;
    await sb.del("businesses", id);
    onToast(`"${name}" eliminado`);
    await load("businesses");
  };

  return (
    <div style={{ padding: "0 0 80px 0" }}>
      {/* Header */}
      <div style={{ padding: "20px 20px 12px", borderBottom: `1px solid ${LT.border}` }}>
        <h2 style={{ margin: "0 0 4px 0", fontSize: 18, fontWeight: 800, color: LT.text }}>📊 Actividad de Negocios</h2>
        <p style={{ margin: 0, fontSize: 13, color: LT.sub }}>Identifica negocios sin tráfico para depurar la base de datos</p>
      </div>

      {/* Summary chips: sin color de fondo, solo el número en color de tráfico */}
      <div style={{ display: "flex", gap: 10, padding: "16px 20px", flexWrap: "wrap" }}>
        {[
          { label: "Sin tráfico", count: stats.dead, color: "#EF4444" },
          { label: "Bajo tráfico", count: stats.low, color: "#F59E0B" },
          { label: "Activos", count: stats.active, color: "#10B981" },
        ].map(s => (
          <div key={s.label} style={{ flex: 1, minWidth: 90, background: LT.bg, border: `1px solid ${LT.border}`, borderRadius: 12, padding: "10px 14px", textAlign: "center" }}>
            <div style={{ fontSize: 22, fontWeight: 900, color: s.color }}>{s.count}</div>
            <div style={{ fontSize: 11, fontWeight: 600, color: LT.sub }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div style={{ padding: "0 20px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Buscar negocio..."
          style={{ width: "100%", boxSizing: "border-box", padding: "10px 14px", borderRadius: 10, border: `1px solid ${LT.border}`, fontSize: 14, fontFamily: "inherit", background: LT.bg, color: LT.text, outline: "none" }}
        />
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <select value={period} onChange={e => setPeriod(e.target.value)}
            style={{ flex: 1, padding: "8px 10px", borderRadius: 10, border: `1px solid ${LT.border}`, fontSize: 13, background: LT.bg, color: LT.text, fontFamily: "inherit" }}>
            <option value="7">Últimos 7 días</option>
            <option value="30">Últimos 30 días</option>
            <option value="90">Últimos 90 días</option>
            <option value="all">Todo el tiempo</option>
          </select>
          <select value={cityFilter} onChange={e => setCityFilter(e.target.value)}
            style={{ flex: 1, padding: "8px 10px", borderRadius: 10, border: `1px solid ${LT.border}`, fontSize: 13, background: LT.bg, color: LT.text, fontFamily: "inherit" }}>
            <option value="all">Todas las ciudades</option>
            {cities.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={sortBy} onChange={e => setSortBy(e.target.value)}
            style={{ flex: 1, padding: "8px 10px", borderRadius: 10, border: `1px solid ${LT.border}`, fontSize: 13, background: LT.bg, color: LT.text, fontFamily: "inherit" }}>
            <option value="views_asc">↑ Menos vistas primero</option>
            <option value="views_desc">↓ Más vistas primero</option>
            <option value="name">A-Z por nombre</option>
          </select>
        </div>
      </div>

      {/* List */}
      <div style={{ padding: "0 20px", display: "flex", flexDirection: "column", gap: 8 }}>
        {bizWithViews.length === 0 && (
          <div style={{ textAlign: "center", padding: 40, color: LT.sub, fontSize: 14 }}>No hay negocios con estos filtros</div>
        )}
        {visibleBiz.map(b => {
          return (
            <div
              key={b.id}
              role="button"
              tabIndex={0}
              onClick={() => onOpenAnalytics?.(b.id)}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpenAnalytics?.(b.id); }
              }}
              style={{
                background: LT.bg,
                border: `1px solid ${LT.border}`,
                borderRadius: 12,
                padding: "12px 14px",
                display: "flex",
                alignItems: "center",
                gap: 10,
                boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
                cursor: onOpenAnalytics ? "pointer" : "default",
              }}
            >
              {/* Nombre + ciudad y plan (sin categoría: la lista no la trae) */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center" }}>
                  <TrafficDot views={b.views} />
                  <span style={{ fontWeight: 700, fontSize: 14, color: LT.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.name}</span>
                </div>
                <div style={{ fontSize: 12, color: LT.sub, marginTop: 2, display: "flex", gap: 8 }}>
                  <span>{b.city_slug || "—"}</span>
                  {b.plan && <><span>·</span><span style={{ fontWeight: 600, color: "#6366F1" }}>{b.plan}</span></>}
                </div>
              </div>

              {/* Conteo de visitas (número con color de tráfico) */}
              <div style={{ textAlign: "center", flexShrink: 0 }}>
                <div style={{ fontSize: 16, fontWeight: 900, color: trafficColor(b.views), lineHeight: 1.1 }}>
                  {b.views}
                </div>
                <div style={{ fontSize: 9, fontWeight: 600, color: LT.sub }}>vistas</div>
              </div>

              {/* Delete */}
              {b.views <= TRAFFIC_THRESHOLDS.dead && (
                <button
                  onClick={(e) => { e.stopPropagation(); deleteBiz(b.id, b.name); }}
                  style={{
                    padding: "8px",
                    background: "transparent",
                    border: `1px solid ${LT.border}`,
                    borderRadius: 8,
                    cursor: "pointer",
                    color: "#EF4444",
                    fontSize: 13,
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                  title="Eliminar negocio"
                >
                  🗑
                </button>
              )}
            </div>
          );
        })}
        {visibleCount < bizWithViews.length && (
          <button
            onClick={() => setVisibleCount(c => c + PAGE_SIZE)}
            style={{
              width: "100%", padding: "10px 14px", borderRadius: 10,
              border: `1px solid ${LT.border}`, background: LT.bg, color: LT.text,
              fontSize: 14, fontWeight: 700, fontFamily: "inherit", cursor: "pointer",
            }}
          >
            Cargar más
          </button>
        )}
        {bizWithViews.length > 0 && (
          <div style={{ textAlign: "center", fontSize: 12, color: LT.sub, padding: "4px 0" }}>
            Mostrando {visibleBiz.length} de {bizWithViews.length} negocios
          </div>
        )}
      </div>
    </div>
  );
}
