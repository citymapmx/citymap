// Menú del día (8 dic 2026, idea 4): especiales de HOY de la ciudad
// activa (tabla daily_specials). Solo negocios con plan de pago. Al tocar
// abre la ficha del negocio. Se oculta si no hay especiales hoy o si la
// consulta falla (la tabla aún no existe en producción).
import React from 'react';
import { sb } from '../../lib/supabase.js';
import { filterTodaySpecials, isPaidPlan, todayInTimezone } from '../../lib/delDia.js';
import { createSlug } from '../../lib/utils.js';

// Consultas en vuelo por ciudad+fecha: si la sección se remonta
// mientras una sigue pendiente, se comparte en vez de repetirla
// (tanda 2 de la auditoría de desperdicio, 11 dic 2026).
const inFlightSpecials = new Map();

function fetchTodaySpecials(activeCity, today) {
  const key = `${activeCity}|${today}`;
  if (!inFlightSpecials.has(key)) {
    // Filtro de ciudad en servidor (antes bajaban los especiales de
    // todas las ciudades y se filtraba aquí).
    const promise = sb.get(
      'daily_specials',
      `?date=eq.${today}&businesses.city_slug=eq.${encodeURIComponent(activeCity)}&select=*,businesses!inner(id,name,slug,city_slug,plan,menu_pdf_url)&limit=50`,
    ).finally(() => inFlightSpecials.delete(key));
    inFlightSpecials.set(key, promise);
  }
  return inFlightSpecials.get(key);
}

export default function DailySpecialsSection({ activeCity, cities, dark, T, t, navigate }) {
  const [specials, setSpecials] = React.useState(null);

  const timezone = React.useMemo(() => {
    const city = (cities || []).find((c) => c.slug === activeCity);
    return city?.timezone || 'America/Mexico_City';
  }, [cities, activeCity]);

  React.useEffect(() => {
    let cancelled = false;
    const today = todayInTimezone(timezone);
    fetchTodaySpecials(activeCity, today)
      .then((rows) => {
        if (cancelled) return;
        const list = filterTodaySpecials(Array.isArray(rows) ? rows : [], today)
          .map((r) => ({ ...r, business: r.businesses || null }))
          .filter(
            (r) =>
              r.business &&
              r.business.city_slug === activeCity &&
              isPaidPlan(r.business.plan),
          );
        setSpecials(list);
      })
      .catch(() => {
        // Tabla aún sin crear o sin internet: la sección no se pinta.
        if (!cancelled) setSpecials([]);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCity, timezone]);

  if (!specials || specials.length === 0) return null;

  return (
    <div data-testid="daily-specials-section" style={{ padding: '20px 20px 0' }}>
      <h2
        style={{
          fontFamily: 'var(--heading)',
          fontWeight: 900,
          fontSize: 22,
          color: T.text,
          letterSpacing: '-0.5px',
          textAlign: 'center',
          margin: '0 0 12px 0',
          textTransform: 'uppercase',
        }}
      >
        {t('home_menu_del_dia', 'Menú del día')}
      </h2>
      <div
        className="scroll-fade-x"
        style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 4 }}
      >
        {specials.map((s) => {
          const b = s.business;
          return (
            <button
              key={s.id}
              type="button"
              className="press"
              onClick={() =>
                navigate(`/${b.city_slug || activeCity}/${createSlug(b.name || b.id || '')}`)
              }
              style={{
                minWidth: 260,
                flexShrink: 0,
                textAlign: 'left',
                fontFamily: 'inherit',
                background: dark ? 'rgba(255,255,255,0.06)' : '#fff',
                border: `1px solid ${T.border}`,
                borderRadius: 16,
                padding: 14,
                cursor: 'pointer',
                boxShadow: T.shadow,
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  color: T.sub,
                  textTransform: 'uppercase',
                  letterSpacing: 0.6,
                  marginBottom: 4,
                }}
              >
                {b.name}
              </div>
              <div style={{ fontSize: 15, fontWeight: 800, color: T.text, lineHeight: 1.3 }}>
                {s.title}
              </div>
              {s.description ? (
                <div
                  style={{
                    fontSize: 13,
                    color: T.sub,
                    marginTop: 4,
                    lineHeight: 1.35,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {s.description}
                </div>
              ) : null}
              {s.price ? (
                <div style={{ fontSize: 14, fontWeight: 800, color: T.text, marginTop: 8 }}>
                  {s.price}
                </div>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
