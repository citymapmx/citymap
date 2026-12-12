import { useState, useCallback, useEffect, useRef } from 'react';
import { sb } from '../lib/supabase.js';

// Coordenadas en caché con frescura (MAPA-NN4, tanda 2): `cg_coords`
// se guardaba como {lat, lng} sin marca de tiempo y se leía tal cual
// al arrancar — con coords de otra sesión/ciudad/día, la primera
// ruta se pedía desde un punto viejo. Ahora se guarda con `ts` y al
// leer solo vale si tiene menos de 10 minutos; sin `ts` (formato
// viejo) o más vieja, se ignora y el GPS la repone. 10 minutos cubre
// reabrir la app en el mismo sitio sin pedir la primera ruta desde
// un punto de hace horas.
export const CG_COORDS_MAX_AGE_MS = 10 * 60 * 1000;

export function parseCachedCoords(raw, now = Date.now()) {
  try {
    const v = JSON.parse(raw);
    if (!v || !Number.isFinite(v.lat) || !Number.isFinite(v.lng)) return null;
    if (!Number.isFinite(v.ts)) return null;
    if (now - v.ts > CG_COORDS_MAX_AGE_MS) return null;
    return { lat: v.lat, lng: v.lng };
  } catch {
    return null;
  }
}

export function serializeCachedCoords(coords, now = Date.now()) {
  return JSON.stringify({ lat: coords.lat, lng: coords.lng, ts: now });
}

export function getCityDisplayName(activeCity, cities = [], fallback = 'tu ciudad') {
  if (!activeCity) return fallback || 'tu ciudad';
  const selected = cities.find(city => city.slug === activeCity);
  if (selected?.name) {
    const state = selected.state?.split(';')[0]?.trim();
    return state ? `${selected.name}, ${state}` : selected.name;
  }
  // The catalogue can still be loading. Never borrow a previous city's name.
  return activeCity.split('-').map(word => word.charAt(0).toLocaleUpperCase('es') + word.slice(1)).join(' ');
}

export function useGeolocation({ toast$, cities, mapPins, setActiveCity, activeCity }) {
  const [city, setCity] = useState('');
  const cityLabel = getCityDisplayName(activeCity, cities, city);
  useEffect(() => {
    if (!activeCity) return;
    try { localStorage.setItem('cg_city_name', cityLabel); } catch { /* Storage is optional. */ }
  }, [activeCity, cityLabel]);
  const [locating, setLocating] = useState(false);
  const [userCoords, setUserCoords] = useState(() => {
    try {
      return parseCachedCoords(localStorage.getItem("cg_coords"));
    } catch (e) { console.error(e); }
    return null;
  });
  // Permiso ya concedido o posición ya obtenida (11 dic 2026): la
  // tarjeta «¿Qué hay cerca?» del mapa solo debe salir cuando de
  // verdad no hay permiso ni posición. Antes salía con solo faltar
  // `userCoords` — p. ej. tras recargar con la caché vencida — aunque
  // el GPS ya estuviera activado. Si alguna vez se guardaron coords,
  // el permiso se concedió alguna vez; si luego se deniega, la
  // consulta de permiso de abajo lo apaga.
  const [locationGranted, setLocationGranted] = useState(() => {
    try { return !!localStorage.getItem("cg_coords"); } catch { return false; }
  });
  const everGrantedRef = useRef(locationGranted);
  const markGranted = useCallback(() => {
    everGrantedRef.current = true;
    setLocationGranted(true);
  }, []);
  const [detectedTown, setDetectedTown] = useState(null);
  const [detectedState, setDetectedState] = useState(null);

  // Read position once on mount (and again only if the user moved >50m).
  // watchPosition with high accuracy fires every few seconds on Mac/Android
  // causing cascading re-renders of all userCoords-dependent useMemos.
  useEffect(() => {
    if (!navigator.geolocation) return undefined;

    let watchId = null;
    let permission = null;
    let lastCoords = null;
    const MIN_DISTANCE_M = 50;
    const haversineM = (a, b) => {
      const R = 6371000;
      const dLat = (b.lat - a.lat) * Math.PI / 180;
      const dLng = (b.lng - a.lng) * Math.PI / 180;
      const s = Math.sin(dLat / 2) ** 2 +
        Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) *
        Math.sin(dLng / 2) ** 2;
      return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
    };
    const onSuccess = (pos) => {
      const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      if (lastCoords && haversineM(lastCoords, next) < MIN_DISTANCE_M) return;
      lastCoords = next;
      markGranted();
      setUserCoords(next);
      try { localStorage.setItem("cg_coords", serializeCachedCoords(next)); } catch { /* Storage es opcional. */ }
    };
    const stopWatching = () => {
      if (watchId === null) return;
      navigator.geolocation.clearWatch(watchId);
      watchId = null;
    };
    // GPS solo en primer plano: en segundo plano se apaga el watch
    // (batería y repintados de la raíz) y al volver se reanuda.
    // `lastCoords` sobrevive a la pausa, así reanudar en el mismo
    // sitio no dispara un repintado de más.
    // Ojo iOS/WKWebView (11 dic 2026): al volver de segundo plano el
    // estado del permiso puede reportarse «prompt» aunque el GPS esté
    // concedido; si el watch solo reanudara con «granted», quedaba
    // muerto, `userCoords` nunca llegaba tras recargar y la tarjeta
    // «¿Qué hay cerca?» salía en cada entrada al mapa. Por eso basta
    // que el permiso se haya concedido alguna vez en la sesión (o en
    // una anterior, vía cg_coords): watchPosition por sí solo falla
    // si de verdad está denegado, y el estado «denied» sí apaga todo.
    const startWatching = () => {
      if (watchId !== null || document.hidden) return;
      watchId = navigator.geolocation.watchPosition(
        onSuccess,
        (err) => { console.warn("watchPosition error:", err); },
        { enableHighAccuracy: false, maximumAge: 300000, timeout: 15000 }
      );
    };
    const syncWatching = () => {
      if (document.hidden) { stopWatching(); return; }
      if (permission?.state === 'granted') markGranted();
      if (permission?.state === 'denied') {
        everGrantedRef.current = false;
        setLocationGranted(false);
        stopWatching();
        return;
      }
      if (permission?.state === 'granted' || everGrantedRef.current) startWatching();
      else stopWatching();
    };
    document.addEventListener('visibilitychange', syncWatching);

    if (navigator.permissions) {
      navigator.permissions.query({ name: 'geolocation' }).then(result => {
        permission = result;
        result.onchange = syncWatching;
        syncWatching();
      }).catch(() => {});
    }

    return () => {
      document.removeEventListener('visibilitychange', syncWatching);
      if (permission) permission.onchange = null;
      stopWatching();
    };
  }, []);

const getKm = useCallback((lat1, lng1, lat2, lng2) => { 
    const R = 6371; 
    const dLat = (lat2 - lat1) * Math.PI / 180; 
    const dLng = (lng2 - lng1) * Math.PI / 180; 
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2); 
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)); 
  }, []);

  const detectCity = useCallback(({ showToast = false, onDone, onError } = {}) => {
    if (!navigator.geolocation) {
      onError?.();
      return;
    }
    setLocating(true);
    
    // Fallback timer for MacOS/Safari bug where getCurrentPosition hangs indefinitely
    const fallbackTimer = setTimeout(() => {
      setLocating(false);
      if (showToast && toast$) toast$("Tiempo de GPS agotado");
      onError?.();
    }, 8000);

    navigator.geolocation.getCurrentPosition(
      pos => {
        clearTimeout(fallbackTimer);
        const { latitude: lat, longitude: lng } = pos.coords;
        const coords = { lat, lng };
        markGranted();
        setUserCoords(coords);
        localStorage.setItem("cg_coords", serializeCachedCoords(coords));
        const nominatimCtrl = new AbortController();
        const nominatimTimer = setTimeout(() => nominatimCtrl.abort(), 6000);
        fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=es`, { signal: nominatimCtrl.signal })
          .then(r => r.json())
          .then(d => {
            clearTimeout(nominatimTimer);
            // Sin ciudad en la respuesta no se adivina ninguna: antes
            // caía a Tepic estuvieras donde estuvieras.
            let name = d.address?.city || d.address?.town || d.address?.village || d.address?.county || "";
            if (!name) {
              if (showToast && toast$) toast$("No se pudo obtener la ciudad");
              onError?.();
              setLocating(false);
              return;
            }
            let state = d.address?.state || "";
            
            setDetectedTown(name);
            setDetectedState(state);

            let slug = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "-");
            let displayName = state ? `${name}, ${state}` : name;

            // Nearest City Logic: if detected city isn't supported, find closest supported city slug for backward compatibility
            // but keep the displayName as the ACTUAL town name.
            const isSupported = cities && cities.some(c => c.slug === slug);
            
            const handleCityUpdate = (finalSlug) => {
              setCity(displayName);
              const currentSlug = localStorage.getItem("cg_city_slug");
              if (setActiveCity && finalSlug !== currentSlug) setActiveCity(finalSlug);
              localStorage.setItem("cg_city_slug", finalSlug);
              localStorage.setItem("cg_city_name", displayName);
              if (showToast && toast$) toast$(name);
              onDone?.(finalSlug);
              setLocating(false);
            };

            if (!isSupported && mapPins && mapPins.length > 0) {
              let closestBiz = null;
              let minD = Infinity;
              for (const b of mapPins) {
                if (!b.lat || !b.lng) continue;
                const dist = getKm(lat, lng, parseFloat(b.lat), parseFloat(b.lng));
                if (dist < minD) { minD = dist; closestBiz = b; }
              }
              if (closestBiz && minD < 60) {
                 const cityObj = cities.find(c => c.slug === closestBiz.city_slug);
                 if (cityObj) slug = cityObj.slug;
              }
              // Solo se cambia a una ciudad soportada; si la detectada
              // no lo es y no hay una cercana, no se toca la ciudad.
              if (cities && cities.some(c => c.slug === slug)) handleCityUpdate(slug);
              else { onError?.(); setLocating(false); }
            } else if (!isSupported) {
              // Si no hay mapPins cargados (porque apenas abrió la app), buscamos el negocio más cercano en BD
              const bounds = { minLat: lat - 0.5, maxLat: lat + 0.5, minLng: lng - 0.5, maxLng: lng + 0.5 };
              sb.get("businesses", `?select=city_slug,lat,lng&lat=gte.${bounds.minLat}&lat=lte.${bounds.maxLat}&lng=gte.${bounds.minLng}&lng=lte.${bounds.maxLng}&status=eq.approved&limit=50`)
                .then(nearby => {
                  let closestSlug = slug;
                  if (nearby && nearby.length > 0) {
                    let minD = Infinity;
                    for (const b of nearby) {
                      const dist = getKm(lat, lng, parseFloat(b.lat), parseFloat(b.lng));
                      if (dist < minD) { minD = dist; closestSlug = b.city_slug; }
                    }
                  }
                  if (cities && cities.some(c => c.slug === closestSlug)) handleCityUpdate(closestSlug);
                  else { onError?.(); setLocating(false); }
                })
                .catch(() => { onError?.(); setLocating(false); });
            } else {
              handleCityUpdate(slug);
            }
          })
          .catch(() => {
            clearTimeout(nominatimTimer);
            if (showToast && toast$) toast$("No se pudo obtener la ciudad"); 
            onError?.();
            setLocating(false);
          });
      },
      () => { 
        clearTimeout(fallbackTimer);
        setLocating(false); 
        if (showToast && toast$) toast$("Activa el GPS en ajustes"); 
        onError?.();
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  }, [cities, mapPins, setActiveCity, toast$, getKm, markGranted]);

  const handleCitySelect = useCallback((c) => {
    const realState = c.state ? c.state.split(";")[0] : "";
    const displayName = realState ? `${c.name}, ${realState}` : c.name;
    setCity(displayName);
    if (setActiveCity) setActiveCity(c.slug);
    setDetectedTown(null);
    setDetectedState(null);
    try {
      localStorage.setItem("cg_city_slug", c.slug);
      localStorage.setItem("cg_city_name", displayName);
      localStorage.setItem("cg_manual_city", "true");
    } catch (e) { console.error(e); }
    if (toast$) toast$(`📍 ${c.name}`);
  }, [setActiveCity, toast$]);

  return {
    city: cityLabel, setCity,
    locating, setLocating,
    userCoords, setUserCoords, locationGranted,
    detectedTown, setDetectedTown,
    detectedState, setDetectedState,
    getKm, detectCity, handleCitySelect
  };
}

