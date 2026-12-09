// Clima del día (8 dic 2026, idea 1): temperatura y condición actuales de
// la ciudad activa desde Open-Meteo (gratis, sin llave), con caché de 30
// min en localStorage. Coordenadas: las de la ciudad en base; si la ciudad
// no trae lat/lng (10 de 40, entre ellas Vancouver), se resuelven por
// geocoding de Open-Meteo (también gratis y sin llave, desambiguado por
// country_code) y se guardan 30 días en localStorage. NUNCA se cae a
// Guadalajara en silencio: Vancouver mostraba 20°, su temperatura, por
// esa caída. Si no hay coords ni geocoding ni internet, el widget
// simplemente no se pinta: sin error visible ni botón de reintentar.
//
// Variante mínima (8 dic 2026, opción A elegida por Jonathan): solo el
// emoji y los grados, centrado arriba del buscador en el hero. Sin
// tarjeta, sin la condición («Despejado») y sin la línea de plan. La
// condición solo vive en el `aria-label`, para el lector de pantalla.
// La tarjeta grande bajo las categorías se quitó (misma fecha).
import React from 'react';
import {
  geocodeCityUrl,
  geocodedCoordsCacheKey,
  openMeteoUrl,
  parseCachedGeocodedCoords,
  pickGeocodeResult,
  resolveWeatherCoords,
  weatherCacheKey,
  weatherCondition,
  WEATHER_CACHE_TTL_MS,
} from '../../lib/delDia.js';

export default function WeatherWidget({ cities, activeCity, dark, hasBg, T }) {
  const city = React.useMemo(
    () => (Array.isArray(cities) ? cities.find((c) => c.slug === activeCity) : undefined),
    [cities, activeCity],
  );
  const storeCoords = React.useMemo(
    () => resolveWeatherCoords(cities, activeCity),
    [cities, activeCity],
  );
  // Coordenadas geocodificadas (solo para ciudades sin lat/lng en base).
  const [geoCoords, setGeoCoords] = React.useState(null);

  // Al cambiar de ciudad se descarta lo geocodificado de la anterior.
  React.useEffect(() => {
    setGeoCoords(null);
  }, [activeCity]);

  // Sin coords en base: caché local y, si no hay, geocoding por nombre
  // (desambiguado por country_code: Vancouver CA, no la de EE. UU.).
  React.useEffect(() => {
    if (storeCoords || !city) return;
    const slug = city.slug || activeCity;
    const name = String(city.name || slug || '').trim();
    if (!name) return;
    let cancelled = false;
    try {
      const cached = parseCachedGeocodedCoords(
        localStorage.getItem(geocodedCoordsCacheKey(slug)),
      );
      if (cached) {
        setGeoCoords(cached);
        return;
      }
    } catch {
      // Caché corrupto: se vuelve a pedir.
    }
    fetch(geocodeCityUrl(name))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => {
        if (cancelled) return;
        const coords = pickGeocodeResult(data && data.results, city.country_code);
        if (!coords) return;
        try {
          localStorage.setItem(
            geocodedCoordsCacheKey(slug),
            JSON.stringify({ at: Date.now(), ...coords }),
          );
        } catch {
          // Sin almacenamiento: el widget igual se pinta esta vez.
        }
        setGeoCoords(coords);
      })
      .catch(() => {
        // Sin internet o geocoding caído: el widget no se pinta.
      });
    return () => {
      cancelled = true;
    };
  }, [storeCoords, city, activeCity]);

  const coords = storeCoords || geoCoords;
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
  const temp =
    typeof weather.temp === 'number' ? `${Math.round(weather.temp)}°` : null;
  if (temp === null) return null;

  // Sobre la foto del hero: blanco con sombra para que se lea en claro y
  // oscuro (mismo tratamiento que el saludo). Sin foto y en claro, texto
  // oscuro del tema.
  const overPhoto = Boolean(hasBg) || Boolean(dark);
  return (
    <div
      data-testid="weather-widget"
      role="status"
      aria-label={`${temp}, ${condition.label}`}
      style={{
        marginTop: 10,
        textAlign: 'center',
        fontSize: 20,
        fontWeight: 800,
        lineHeight: 1.2,
        letterSpacing: '-0.3px',
        color: overPhoto ? '#fff' : T.text,
        textShadow: overPhoto ? '0 1px 10px rgba(0,0,0,0.45)' : 'none',
      }}
    >
      <span aria-hidden="true">{condition.icon}</span> {temp}
    </div>
  );
}
