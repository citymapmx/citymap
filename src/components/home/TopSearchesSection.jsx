// Lo más buscado hoy (8 dic 2026, idea 7): top 5 consultas de HOY en la
// ciudad activa (tabla search_logs, conteo por `query`). Al tocar una,
// corre esa búsqueda. Se oculta si no hay datos hoy o si la consulta falla
// (la tabla aún no existe en producción).
import React from 'react';
import { sb } from '../../lib/supabase.js';
import { todayInTimezone, topSearches } from '../../lib/delDia.js';

export default function TopSearchesSection({ activeCity, cities, dark, T, t, onSelect }) {
  const [items, setItems] = React.useState(null);

  const timezone = React.useMemo(() => {
    const city = (cities || []).find((c) => c.slug === activeCity);
    return city?.timezone || 'America/Mexico_City';
  }, [cities, activeCity]);

  React.useEffect(() => {
    let cancelled = false;
    const today = todayInTimezone(timezone);
    sb.get(
      'search_logs',
      `?city_slug=eq.${activeCity}&select=query,created_at&order=created_at.desc&limit=1000`,
    )
      .then((rows) => {
        if (cancelled) return;
        setItems(topSearches(Array.isArray(rows) ? rows : [], { today, timezone, limit: 5 }));
      })
      .catch(() => {
        // Tabla aún sin crear o sin internet: la sección no se pinta.
        if (!cancelled) setItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCity, timezone]);

  if (!items || items.length === 0) return null;

  return (
    <div data-testid="top-searches-section" style={{ padding: '20px 20px 0' }}>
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
        {t('home_lo_mas_buscado', 'Lo más buscado hoy')}
      </h2>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        {items.map((item, i) => (
          <button
            key={item.query}
            type="button"
            className="press"
            onClick={() => onSelect && onSelect(item.query)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              borderRadius: 20,
              fontSize: 13,
              fontWeight: 700,
              border: `1px solid ${dark ? 'rgba(255,255,255,0.12)' : '#ECEFF2'}`,
              background: dark ? 'rgba(255,255,255,0.06)' : '#F8FAFC',
              color: T.text,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                fontSize: 11,
                fontWeight: 900,
                color: '#fff',
                background: '#0EA5E9',
                borderRadius: 10,
                minWidth: 18,
                height: 18,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '0 4px',
              }}
            >
              {i + 1}
            </span>
            {item.query}
          </button>
        ))}
      </div>
    </div>
  );
}
