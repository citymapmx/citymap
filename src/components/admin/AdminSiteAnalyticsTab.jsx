import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  EXIT_KIND_LABELS,
  SECTION_LABELS,
  SITE_ANALYTICS_PERIODS,
  aggregateSiteAnalytics,
} from "../../lib/siteAnalytics.js";

// Analítica propia (14 dic 2026): visitas por ciudad, búsquedas y
// salidas, visible solo en Admin, arriba de la sección Actividad
// fusionada. Carga perezosa: este bloque se monta al entrar a la
// sección (lazy en AdminPanel) y pide solo sus filas de
// los últimos 30 días; los periodos hoy/7/30 se filtran en cliente.
// Si la tabla falla, la pestaña muestra error con reintentar y el
// resto del Admin sigue igual. Si la columna `meta` aún no existe
// (SQL de la PR sin correr), se reintenta sin detalle y se avisa:
// las visitas cuentan, el detalle (término/tipo/sección) no.

const SITE_EVENT_TYPES = "session_start,search,exit,session_end,whatsapp,phone,website,maps,menu_order";

function sinceISO(days) {
  const d = new Date();
  d.setDate(d.getDate() - (days - 1));
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function prettyCity(slug, names) {
  if (names[slug]) return names[slug];
  if (slug === "sin-ciudad") return "Sin ciudad elegida";
  return slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function Card({ label, value, sub }) {
  return (
    <div style={{ background: "#fff", borderRadius: 14, padding: "14px 16px", boxShadow: "0 2px 8px rgba(0,0,0,.05)", flex: 1, minWidth: 0 }}>
      <div className="text-xs" style={{ fontWeight: 700, color: "#71717A", textTransform: "uppercase", letterSpacing: 0.6 }}>{label}</div>
      <div className="text-2xl" style={{ fontWeight: 800, color: "#18181B", marginTop: 4 }}>{value}</div>
      {sub ? <div className="text-xs" style={{ color: "#71717A", fontWeight: 600, marginTop: 2 }}>{sub}</div> : null}
    </div>
  );
}

function RankList({ title, items, emptyText }) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <div style={{ background: "#fff", borderRadius: 14, padding: 16, boxShadow: "0 2px 8px rgba(0,0,0,.05)", marginBottom: 12 }}>
      <p className="text-base" style={{ fontWeight: 800, color: "#18181B", margin: "0 0 12px 0" }}>{title}</p>
      {items.length === 0 ? (
        <p className="text-sm" style={{ color: "#71717A", margin: 0 }}>{emptyText}</p>
      ) : items.map((item) => (
        <div key={item.key} style={{ marginBottom: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginBottom: 4 }}>
            <span className="text-sm" style={{ fontWeight: 600, color: "#18181B", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.label}</span>
            <span className="text-sm" style={{ fontWeight: 800, color: "#18181B" }}>{item.count}</span>
          </div>
          <div style={{ height: 6, borderRadius: 999, background: "#EEF2EE", overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${Math.round((item.count / max) * 100)}%`, background: "#18181B", borderRadius: 999 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function AdminSiteAnalyticsTab({ sb }) {
  const [period, setPeriod] = useState("7");
  const [state, setState] = useState({ status: "loading", rows: [], searchRows: [], cityNames: {}, metaMissing: false, error: "" });
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, status: "loading", error: "" }));
    const since = sinceISO(30);
    try {
      await sb.ensureFreshSession?.().catch(() => false);
      let metaMissing = false;
      let rows;
      try {
        rows = await sb.getAll("analytics", `?select=event_type,city_slug,created_at,meta&event_type=in.(${SITE_EVENT_TYPES})&created_at=gte.${since}&order=created_at.asc,id.asc`);
      } catch (e) {
        if (!/meta/i.test(String(e?.message || e || ""))) throw e;
        metaMissing = true;
        rows = await sb.getAll("analytics", `?select=event_type,city_slug,created_at&event_type=in.(${SITE_EVENT_TYPES})&created_at=gte.${since}&order=created_at.asc,id.asc`);
      }
      const [searchRows, cities] = await Promise.all([
        sb.getAll("search_logs", `?select=query,city_slug,created_at&created_at=gte.${since}&order=created_at.asc,id.asc`).catch(() => []),
        sb.get("cities", "?select=slug,name&order=name.asc").catch(() => []),
      ]);
      const cityNames = {};
      (cities || []).forEach((c) => { if (c.slug) cityNames[c.slug] = c.name || c.slug; });
      setState({ status: "ready", rows: rows || [], searchRows: searchRows || [], cityNames, metaMissing, error: "" });
    } catch (e) {
      setState((prev) => ({ ...prev, status: "error", error: String(e?.message || e || "Error cargando la analítica") }));
    }
  }, [sb]);

  useEffect(() => { load(); }, [load, reloadKey]);

  const summary = useMemo(
    () => aggregateSiteAnalytics(state.rows, state.searchRows, period),
    [state.rows, state.searchRows, period]
  );
  const isEmpty = summary.visits === 0 && summary.searches === 0 && summary.exits === 0;
  const maxDay = Math.max(1, ...summary.byDay.map((d) => d.count));

  return (
    <div>
      <p className="text-xl" style={{ fontFamily: "var(--heading)", color: "#18181B", margin: "0 0 4px 0" }}>📈 Visitas y búsquedas</p>
      <p className="text-sm" style={{ color: "#71717A", margin: "0 0 16px 0" }}>
        Analítica propia, sin datos personales: visitas por ciudad, qué busca la gente y por dónde sale.
      </p>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 }}>
        {SITE_ANALYTICS_PERIODS.map((p) => (
          <button
            key={p.id}
            onClick={() => setPeriod(p.id)}
            style={{ padding: "7px 12px", borderRadius: 999, border: "none", cursor: "pointer", fontSize: 12, fontWeight: 700, background: period === p.id ? "#18181B" : "#E4E4E7", color: period === p.id ? "#FFFFFF" : "#71717A", fontFamily: "inherit" }}
          >
            {p.label}
          </button>
        ))}
        <button
          onClick={() => setReloadKey((k) => k + 1)}
          style={{ padding: "7px 12px", borderRadius: 999, border: "1px solid #E4E4E7", cursor: "pointer", fontSize: 12, fontWeight: 700, background: "#fff", color: "#71717A", fontFamily: "inherit", marginLeft: "auto" }}
        >
          Actualizar
        </button>
      </div>

      {state.status === "loading" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }} aria-label="Cargando analítica">
          {[1, 2, 3].map((i) => <div key={i} style={{ background: "#fff", borderRadius: 12, height: 70, boxShadow: "0 2px 8px rgba(0,0,0,.05)" }} />)}
        </div>
      )}

      {state.status === "error" && (
        <div style={{ background: "#FFF5F5", border: "1px solid #FEE2E2", borderRadius: 14, padding: 16 }}>
          <p className="text-base" style={{ fontWeight: 800, color: "#991B1B", margin: "0 0 6px 0" }}>No se pudo cargar la analítica</p>
          <p className="text-sm" style={{ color: "#B91C1C", margin: "0 0 12px 0" }}>{state.error}</p>
          <button
            onClick={() => setReloadKey((k) => k + 1)}
            style={{ background: "#991B1B", color: "#fff", border: "none", borderRadius: 10, padding: "9px 16px", fontWeight: 800, fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}
          >
            Reintentar
          </button>
        </div>
      )}

      {state.status === "ready" && (
        <>
          {state.metaMissing && (
            <div style={{ background: "#FEF3C7", border: "1px solid #FDE68A", borderRadius: 14, padding: 14, marginBottom: 12 }}>
              <p className="text-sm" style={{ color: "#92400E", margin: 0, fontWeight: 600 }}>
                Falta correr el SQL de la columna <strong>meta</strong> en Supabase: las visitas cuentan, pero el detalle
                (término buscado, tipo de salida y última sección) se guarda limitado hasta correrlo.
              </p>
            </div>
          )}

          <div style={{ display: "flex", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
            <Card label="Visitas" value={summary.visits} sub="sesiones de pestaña" />
            <Card label="Búsquedas" value={summary.searches} sub="buscador principal" />
            <Card label="Salidas" value={summary.exits} sub="WhatsApp, boletos, enlaces…" />
          </div>

          {isEmpty ? (
            <div style={{ background: "#fff", borderRadius: 14, padding: 24, textAlign: "center", boxShadow: "0 2px 8px rgba(0,0,0,.05)" }}>
              <p className="text-base" style={{ fontWeight: 800, color: "#18181B", margin: "0 0 6px 0" }}>Todavía no hay datos en este periodo</p>
              <p className="text-sm" style={{ color: "#71717A", margin: 0 }}>
                La medición empieza cuando esta versión esté en vivo; vuelve en unas horas o elige un periodo más largo.
              </p>
            </div>
          ) : (
            <>
              <div style={{ background: "#fff", borderRadius: 14, padding: 16, boxShadow: "0 2px 8px rgba(0,0,0,.05)", marginBottom: 12 }}>
                <p className="text-base" style={{ fontWeight: 800, color: "#18181B", margin: "0 0 12px 0" }}>Visitas por día</p>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 90 }}>
                  {summary.byDay.map((d) => (
                    <div key={d.day} title={`${d.day}: ${d.count}`} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%" }}>
                      {d.count > 0 && <span style={{ fontSize: 9, fontWeight: 800, color: "#18181B", marginBottom: 2 }}>{d.count}</span>}
                      <div style={{ width: "100%", maxWidth: 22, height: `${Math.max(d.count ? 6 : 2, (d.count / maxDay) * 100)}%`, background: d.count ? "#18181B" : "#E4E4E7", borderRadius: "3px 3px 0 0" }} />
                    </div>
                  ))}
                </div>
              </div>

              <RankList
                title="Visitas por ciudad"
                emptyText="Sin visitas registradas en este periodo."
                items={summary.byCity.map((i) => ({ ...i, label: prettyCity(i.key, state.cityNames) }))}
              />
              <RankList
                title="Búsquedas más hechas"
                emptyText="Sin búsquedas registradas en este periodo."
                items={summary.topSearches.map((i) => ({ ...i, label: i.key }))}
              />
              <p className="text-xs" style={{ color: "#9CA3AF", margin: "-4px 0 12px 0" }}>
                Cada búsqueda cuenta una vez con su término final: los tecleos parciales de una misma escritura
                («eag», «eagle», «eagle point»…) se agrupan en el término completo.
              </p>
              <RankList
                title="Salidas por tipo"
                emptyText="Sin salidas registradas en este periodo."
                items={summary.exitsByKind.map((i) => ({ ...i, label: EXIT_KIND_LABELS[i.key] || i.key }))}
              />
              <RankList
                title="Última sección vista antes de salir"
                emptyText="Todavía no hay cierres registrados (se anota al cerrar la pestaña o la app)."
                items={summary.lastSections.map((i) => ({ ...i, label: SECTION_LABELS[i.key] || i.key }))}
              />
            </>
          )}
          <p className="text-xs" style={{ color: "#9CA3AF", marginTop: 4 }}>
            Sin IP, sin usuario y sin id de sesión. No se cuenta tu visita de admin ni a quien pide no ser medido (DNT/GPC).
            Las salidas incluyen los leads que ya se medían (WhatsApp, teléfono, web, mapas y pedidos por menú).
          </p>
        </>
      )}
    </div>
  );
}
