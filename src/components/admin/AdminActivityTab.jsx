import React, { useState, useEffect, useMemo } from "react";
import { activityByBiz } from "../../lib/businessAnalytics.js";
import { MENU_PLANS } from "../../lib/antojos.js";

const TRAFFIC_THRESHOLDS = {
  dead: 5,    // 0-5 vistas = rojo
  low: 30,    // 6-30 = amarillo
  // 31+ = verde
};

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

// Etiquetas del desglose por tipo, en orden fijo. «Menú» es menu_order
// (pedidos enviados desde el menú: la única interacción con el menú que
// registra analytics) y solo se muestra si el negocio tiene menú.
const BREAKDOWN_LABELS = [
  ["view", "Vistas"],
  ["whatsapp", "WhatsApp"],
  ["phone", "Llamadas"],
  ["maps", "Mapa"],
  ["website", "Web"],
  ["menu_order", "Menú"],
];

// Tarjetas negras premium (10 dic 2026, pedido de Jonathan): fondo
// oscuro y texto claro en ambos modos, sin cajas de colores. El único
// color es el del tráfico (punto y número de visitas).
const CARD_BG = "#111111";
const CARD_BORDER = "#262626";
const CARD_TEXT = "#FFFFFF";
const CARD_SUB = "#A1A1AA";

export default function AdminActivityTab({ data, sb, onToast, load, T }) {
  // Vive sobre la cáscara clara fija del admin: paleta clara local en oscuro.
  const LT = T.dark ? { text: "#0F1A14", sub: "#5A6872", border: "#E5E7EB", white: "#FFFFFF", bg: "#FFFFFF" } : T;
  const [cityFilter, setCityFilter] = useState("all");
  const [sortBy, setSortBy] = useState("views_asc");
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState("30"); // días

  // Negocios con menú (misma comprobación que la ficha: plan de pago +
  // al menos una fila en store_categories). Se carga una vez al montar;
  // mientras no resuelve, la línea de Menú no se muestra (nunca
  // «Menú: 0» en negocios sin menú). Con sb de pruebas (sin .get) no
  // se pide nada.
  const [menuBizIds, setMenuBizIds] = useState(null);
  useEffect(() => {
    let alive = true;
    if (typeof sb?.get !== "function") return undefined;
    sb.get("store_categories", "?select=business_id&limit=1000")
      .then((rows) => { if (alive) setMenuBizIds(new Set((rows || []).map((r) => r.business_id))); })
      .catch(() => { if (alive) setMenuBizIds(new Set()); });
    return () => { alive = false; };
  }, []);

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
        const a = perBiz[b.id] || { total: 0, breakdown: { view: 0, phone: 0, whatsapp: 0, menu_order: 0, maps: 0, website: 0 }, last24h: 0 };
        return { ...b, views: a.total, breakdown: a.breakdown, views24h: a.last24h };
      });

    if (sortBy === "views_asc") list.sort((a, b) => a.views - b.views);
    else if (sortBy === "views_desc") list.sort((a, b) => b.views - a.views);
    else if (sortBy === "name") list.sort((a, b) => (a.name || "").localeCompare(b.name || ""));

    return list;
  }, [data.biz, data.analytics, cityFilter, search, sortBy, cutoff]);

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
        {bizWithViews.map(b => {
          // «Menú» solo si el negocio tiene menú (plan de pago + fila en
          // store_categories, como la ficha); sin menú no sale la línea.
          const hasMenu = MENU_PLANS.includes(b.plan) && !!menuBizIds?.has(b.id);
          const breakdownItems = BREAKDOWN_LABELS.filter(([type]) => {
            if (type === "menu_order" && !hasMenu) return false;
            return (b.breakdown?.[type] || 0) > 0;
          }).map(([type, label]) => `${label} ${b.breakdown[type]}`);
          return (
            <div key={b.id} style={{
              background: CARD_BG,
              border: `1px solid ${CARD_BORDER}`,
              borderRadius: 14,
              padding: "14px 16px",
              display: "flex",
              flexDirection: "column",
              gap: 6,
            }}>
              {/* Nombre + visitas */}
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center" }}>
                  <TrafficDot views={b.views} />
                  <span style={{ fontWeight: 800, fontSize: 15, color: CARD_TEXT, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.name}</span>
                </div>
                <div style={{ textAlign: "right", flexShrink: 0 }}>
                  <div style={{ fontSize: 20, fontWeight: 900, color: trafficColor(b.views), lineHeight: 1.1 }}>
                    {b.views}
                  </div>
                  <div style={{ fontSize: 10, fontWeight: 600, color: CARD_SUB }}>vistas</div>
                </div>
                {/* Delete */}
                {b.views <= TRAFFIC_THRESHOLDS.dead && (
                  <button
                    onClick={() => deleteBiz(b.id, b.name)}
                    style={{
                      padding: "8px",
                      background: "transparent",
                      border: `1px solid ${CARD_BORDER}`,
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

              {/* Ciudad y plan (sin categoría: la lista no la trae) */}
              <div style={{ fontSize: 12, color: CARD_SUB }}>
                <span>{b.city_slug || "—"}</span>
                {b.plan && <><span> · </span><span style={{ fontWeight: 700 }}>{b.plan}</span></>}
              </div>

              {/* Desglose por tipo en el periodo (solo tipos con actividad) */}
              {b.views > 0 ? (
                <div style={{ fontSize: 12, color: CARD_SUB }}>
                  {breakdownItems.join(" · ")}
                </div>
              ) : (
                <div style={{ fontSize: 12, color: CARD_SUB }}>Sin actividad en este periodo</div>
              )}

              {/* Últimas 24 horas (ventana móvil) */}
              <div style={{ fontSize: 12, color: CARD_SUB }}>
                Últimas 24 h: {b.views24h}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
