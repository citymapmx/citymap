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
// emoji y los grados. Sin tarjeta, sin la condición («Despejado») y
// sin la línea de plan. La condición solo vive en el `aria-label`,
// para el lector de pantalla. La tarjeta grande bajo las categorías
// se quitó (misma fecha). El 16 dic 2026 Jonathan lo regresó abajo
// del título del inicio, dentro de una píldora compacta y un poco
// arriba (pegada al saludo, variante `pill`).
//
// El widget además alimenta el saludo y el subtítulo del héroe (8 dic
// 2026): `onWeather({ temp, code })` para la recomendación según el
// clima, y `onCityClock({ timezone })` / `({ utcOffsetSeconds })` para
// la hora local de la ciudad. La zona horaria geocodificada se guarda
// junto con las coords (30 días) para que el saludo no espere al fetch
// del clima; el offset UTC viene del forecast con timezone=auto y se
// guarda junto con el clima (30 min). Sin coords, sin geocoding o sin
// internet, simplemente no se pinta nada y no se reporta nada.
import React from 'react';
import {
  geocodeCityUrl,
  geocodedCoordsCacheKey,
  isDaytime,
  openMeteoUrl,
  parseCachedGeocodedCoords,
  pickGeocodeResult,
  resolveWeatherCoords,
  weatherCacheKey,
  weatherCondition,
  WEATHER_CACHE_TTL_MS,
} from '../../lib/delDia.js';

export default function WeatherWidget({ cities, activeCity, dark, hasBg, T, onWeather, onCityClock, align = "center", overPhoto: overPhotoProp, pill = false }) {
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
  // La zona horaria que trae el geocoding se reporta al héroe (es la
  // hora local de la ciudad) y se guarda con las coords 30 días.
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
        if (cached.timezone) {
          onCityClock?.({ timezone: cached.timezone });
          return;
        }
        // Entrada vieja sin zona horaria: las coords valen, pero se
        // pide el geocoding en segundo plano solo para traer la zona
        // (una vez; al guardarla ya no se vuelve a pedir).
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
        if (coords.timezone) onCityClock?.({ timezone: coords.timezone });
      })
      .catch(() => {
        // Sin internet o geocoding caído: el widget no se pinta.
      });
    return () => {
      cancelled = true;
    };
  }, [storeCoords, city, activeCity, onCityClock]);

  const coords = storeCoords || geoCoords;
  const [weather, setWeather] = React.useState(null);

  React.useEffect(() => {
    if (!coords) return;
    let cancelled = false;
    const key = weatherCacheKey(coords.lat, coords.lng);
    try {
      const cached = JSON.parse(localStorage.getItem(key) || 'null');
      // Entrada vieja sin is_day (de antes del 9 dic 2026): no vale,
      // se vuelve a pedir para que el icono sepa si es de noche.
      if (
        cached && cached.at && Date.now() - cached.at < WEATHER_CACHE_TTL_MS && cached.data &&
        (cached.data.isDay === 0 || cached.data.isDay === 1)
      ) {
        setWeather(cached.data);
        onWeather?.(cached.data);
        if (Number.isFinite(cached.data.utcOffsetSeconds)) {
          onCityClock?.({ utcOffsetSeconds: cached.data.utcOffsetSeconds });
        }
        return;
      }
    } catch {
      // Caché corrupto: se vuelve a pedir.
    }
    fetch(openMeteoUrl(coords.lat, coords.lng))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => {
        if (cancelled || !data || !data.current) return;
        // timezone=auto: el forecast trae utc_offset_seconds, el
        // desplazamiento vigente de la ciudad; alimenta la hora local
        // del saludo cuando no hay zona IANA (ni en base ni geocodificada).
        // is_day: 1 de día, 0 de noche, en la hora local de la ciudad.
        const offset = Number(data.utc_offset_seconds);
        const isDay = data.current.is_day;
        const current = {
          temp: data.current.temperature_2m,
          code: data.current.weather_code,
          ...(Number.isFinite(offset) ? { utcOffsetSeconds: offset } : {}),
          ...(isDay === 0 || isDay === 1 ? { isDay } : {}),
        };
        try {
          localStorage.setItem(key, JSON.stringify({ at: Date.now(), data: current }));
        } catch {
          // Sin almacenamiento: el widget igual se pinta esta vez.
        }
        setWeather(current);
        onWeather?.(current);
        if (Number.isFinite(offset)) onCityClock?.({ utcOffsetSeconds: offset });
      })
      .catch(() => {
        // Sin internet o Open-Meteo caído: el widget no se pinta.
      });
    return () => {
      cancelled = true;
    };
  }, [coords, onWeather, onCityClock]);

  if (!coords || !weather) return null;
  // De noche, luna y no sol (9 dic 2026): el día/noche es el de la
  // ciudad que se muestra — is_day del forecast; sin él, la hora local
  // por la cadena de la #636 (zona IANA, offset UTC, dispositivo).
  const day = isDaytime({
    isDay: weather.isDay,
    timezone: (city && city.timezone) || (geoCoords && geoCoords.timezone) || null,
    utcOffsetSeconds: weather.utcOffsetSeconds,
  });
  const condition = weatherCondition(weather.code, day);
  const temp =
    typeof weather.temp === 'number' ? `${Math.round(weather.temp)}°` : null;
  if (temp === null) return null;

  // Píldora bajo el título (16 dic 2026, Jonathan: «Regresa el clima
  // abajo del título pero dentro de una píldora» y «Un poco arriba»):
  // compacta, pegada al saludo. Oscura siempre, también en modo claro
  // (16 dic 2026, Jonathan: «La píldora del clima en modo claro
  // también la quiero oscura»): grafito translúcido con texto claro,
  // igual que en modo oscuro, para leerse sobre la foto que se
  // disuelve y sobre el fondo claro. HomeHero reserva su alto desde
  // el primer pintado para que el buscador no se mueva cuando el
  // clima llega; sin clima no pinta nada y el hueco queda vacío.
  if (pill) {
    return (
      <span
        data-testid="weather-widget"
        role="status"
        aria-label={`${temp}, ${condition.label}`}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 4,
          height: 30,
          boxSizing: "border-box",
          padding: "0 12px",
          borderRadius: 999,
          background: "rgba(24,24,27,0.72)",
          border: "1px solid rgba(255,255,255,0.16)",
          backdropFilter: "blur(6px)",
          WebkitBackdropFilter: "blur(6px)",
          whiteSpace: "nowrap",
          fontSize: 15,
          fontWeight: 800,
          lineHeight: 1,
          letterSpacing: "-0.3px",
          color: "#FAFAFA",
        }}
      >
        <span aria-hidden="true">{condition.icon}</span> {temp}
      </span>
    );
  }

  // Sobre la foto del hero: blanco con sombra para que se lea en claro y
  // oscuro. En la foto que se disuelve el clima queda sobre el fondo ya
  // fundido: HomeHero pasa overPhoto=false y manda el color del tema
  // (oscuro en claro, blanco en oscuro).
  const overPhoto = overPhotoProp ?? (Boolean(hasBg) || Boolean(dark));
  return (
    <div
      data-testid="weather-widget"
      role="status"
      aria-label={`${temp}, ${condition.label}`}
      style={{
        marginTop: 10,
        textAlign: align,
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
