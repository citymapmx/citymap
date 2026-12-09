// Clima del día (8 dic 2026, idea 1): temperatura y condición actuales de
// la ciudad activa desde Open-Meteo (gratis, sin llave), con caché de 30
// min en localStorage. Si la ciudad no tiene coordenadas se usan las de
// Guadalajara; si tampoco hay, o no hay internet, el widget simplemente
// no se pinta: sin error visible ni botón de reintentar.
import React from 'react';
import {
  openMeteoUrl,
  resolveWeatherCoords,
  weatherCacheKey,
  weatherCondition,
  weatherPlanKind,
  WEATHER_CACHE_TTL_MS,
} from '../../lib/delDia.js';

const PLAN_LINES = {
  rain: ['home_clima_lluvia', 'Hoy llueve: mejor bajo techo.'],
  heat: ['home_clima_calor', 'Calor de 30° o más: terrazas y helados.'],
  neutral: ['home_clima_neutro', 'Buen día para salir a explorar la ciudad.'],
};

export default function WeatherWidget({ cities, activeCity, dark, T, t }) {
  const coords = React.useMemo(
    () => resolveWeatherCoords(cities, activeCity),
    [cities, activeCity],
  );
  const [weather, setWeather] = React.useState(null);

  React.useEffect(() => {
    if (!coords) return;
    let cancelled = false;
    const key = weatherCacheKey(coords.lat, coords.lng);
    try {
      const cached = JSON.parse(localStorage.getItem(key) || 'null');
      if (cached && cached.at && Date.now() - cached.at < WEATHER_CACHE_TTL_MS && cached.data) {
        setWeather(cached.data);
        return;
      }
    } catch {
      // Caché corrupto: se vuelve a pedir.
    }
    fetch(openMeteoUrl(coords.lat, coords.lng))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => {
        if (cancelled || !data || !data.current) return;
        const current = {
          temp: data.current.temperature_2m,
          code: data.current.weather_code,
        };
        try {
          localStorage.setItem(key, JSON.stringify({ at: Date.now(), data: current }));
        } catch {
          // Sin almacenamiento: el widget igual se pinta esta vez.
        }
        setWeather(current);
      })
      .catch(() => {
        // Sin internet o Open-Meteo caído: el widget no se pinta.
      });
    return () => {
      cancelled = true;
    };
  }, [coords]);

  if (!coords || !weather) return null;
  const condition = weatherCondition(weather.code);
  const planKind = weatherPlanKind(weather.code, weather.temp);
  const [planKey, planFallback] = PLAN_LINES[planKind];
  const temp =
    typeof weather.temp === 'number' ? `${Math.round(weather.temp)}°` : null;
  if (temp === null) return null;

  return (
    <div
      data-testid="weather-widget"
      style={{
        margin: '14px 20px 0',
        padding: '12px 16px',
        borderRadius: 16,
        background: dark ? 'rgba(255,255,255,0.06)' : '#F8FAFC',
        border: `1px solid ${T.border}`,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
      }}
    >
      <span aria-hidden="true" style={{ fontSize: 30, lineHeight: 1 }}>
        {condition.icon}
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontSize: 22, fontWeight: 900, color: T.text, lineHeight: 1.1 }}>
            {temp}
          </span>
          <span style={{ fontSize: 13, fontWeight: 700, color: T.text }}>
            {condition.label}
          </span>
        </div>
        <div style={{ fontSize: 12, color: T.sub, marginTop: 2, lineHeight: 1.35 }}>
          {t(planKey, planFallback)}
        </div>
      </div>
    </div>
  );
}
