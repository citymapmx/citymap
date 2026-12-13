import { useState, useCallback, useEffect, useRef } from 'react';
import { sb } from '../lib/supabase.js';
import {
  checkGeolocationPermission,
  getCurrentPositionOnce,
  isGeolocationAvailable,
  nativeGeolocationAvailable,
  watchGeolocation,
} from '../lib/geolocationSource.js';

// Coordenadas en caché con frescura (MAPA-NN4, tanda 2): `cg_coords`
// se guarda con `ts`. La frescura de 10 minutos sigue mandando para
// pedir una ruta (no salir desde un punto de hace horas), pero desde
// la tanda C de caché (13 dic 2026) ya no manda para pintar: la
// última ubicación conocida se muestra al instante al abrir, tenga
// la edad que tenga, y el GPS la refresca por detrás si el permiso
// está concedido. Antes, entre entradas la posición se descartaba y
// no había pin hasta el fix nuevo — «siempre me pide la ubicación,
// no se guarda», en palabras de Jonathan.
export const CG_COORDS_MAX_AGE_MS = 10 * 60 * 1000;

// Bandera propia de permiso concedido alguna vez: sobrevive aunque
// las coords se limpien, y evita volver a pedir la tarjeta GPS.
export const CG_LOCATION_GRANTED_KEY = 'cg_location_granted';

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

// Última ubicación conocida, sin TTL: para pintar al instante.
// `fresh` dice si además vale como origen de ruta (<10 min). El
// formato viejo sin `ts` también pinta, pero nunca es fresco.
export function parseLastKnownCoords(raw, now = Date.now()) {
  try {
    const v = JSON.parse(raw);
    if (!v || !Number.isFinite(v.lat) || !Number.isFinite(v.lng)) return null;
    const ts = Number.isFinite(v.ts) ? v.ts : null;
    return {
      lat: v.lat,
      lng: v.lng,
      ts,
      fresh: ts !== null && now - ts <= CG_COORDS_MAX_AGE_MS,
    };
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
  // Última ubicación conocida pintada al instante, sin TTL (tanda C):
  // `userCoordsFresh` separa «se pinta» de «vale como origen de
  // ruta» (fix de menos de 10 minutos o recién obtenido).
  const [initialCoords] = useState(() => {
    try {
      return parseLastKnownCoords(localStorage.getItem("cg_coords"));
    } catch (e) { console.error(e); }
    return null;
  });
  const [userCoords, setUserCoordsState] = useState(() =>
    initialCoords ? { lat: initialCoords.lat, lng: initialCoords.lng } : null);
  const [userCoordsFresh, setUserCoordsFresh] = useState(() => !!initialCoords?.fresh);
  // Permiso ya concedido o posición ya obtenida (11 dic 2026): la
  // tarjeta «¿Qué hay cerca?» del mapa solo debe salir cuando de
  // verdad no hay permiso ni posición. Si alguna vez se guardaron
  // coords o la bandera propia, el permiso se concedió alguna vez;
  // si luego se deniega, la consulta de permiso de abajo lo apaga.
  const [locationGranted, setLocationGranted] = useState(() => {
    try {
      return !!localStorage.getItem("cg_coords") ||
        localStorage.getItem(CG_LOCATION_GRANTED_KEY) === '1';
    } catch { return false; }
  });
  const everGrantedRef = useRef(locationGranted);
  const markGranted = useCallback(() => {
    everGrantedRef.current = true;
    setLocationGranted(true);
    try { localStorage.setItem(CG_LOCATION_GRANTED_KEY, '1'); } catch { /* Storage es opcional. */ }
  }, []);
  // Aceptar una posición real (watch, detectar ciudad o «Mi
  // ubicación»): marca permiso, pinta, la deja fresca y la guarda
  // como última conocida. Es el único camino de escritura.
  const acceptCoords = useCallback((coords) => {
    if (!coords || !Number.isFinite(coords.lat) || !Number.isFinite(coords.lng)) return;
    markGranted();
    setUserCoordsState(coords);
    setUserCoordsFresh(true);
    try { localStorage.setItem("cg_coords", serializeCachedCoords(coords)); } catch { /* Storage es opcional. */ }
  }, [markGranted]);
  const setUserCoords = useCallback((coords) => {
    if (coords) acceptCoords(coords);
    else { setUserCoordsState(null); setUserCoordsFresh(false); }
  }, [acceptCoords]);
  const [detectedTown, setDetectedTown] = useState(null);
  const [detectedState, setDetectedState] = useState(null);

  // Watch de baja precisión en primer plano (solo repinta si el
  // usuario se movió >50 m; un fix quieto solo confirma frescura).
  // Tanda C (13 dic 2026): el watch ya no dispara el aviso de
  // permiso al abrir. Con plugin nativo solo arranca si el permiso
  // del sistema ya está concedido —consultarlo no lo pide—; si está
  // en «prompt» no se pide nada al arrancar y la última ubicación
  // guardada se queda pintada hasta que el usuario toque «Activar
  // GPS» / «Mi ubicación». En web se conserva el legado de
  // WKWebView (11 dic): el permiso puede reportarse «prompt» aunque
  // esté concedido, así que basta que se haya concedido alguna vez;
  // watchPosition falla solo si de verdad está denegado, y el estado
  // «denied» sí apaga todo.
  useEffect(() => {
    if (!isGeolocationAvailable()) return undefined;

    let stopWatch = null;
    let permissionState = null;
    let lastCoords = initialCoords
      ? { lat: initialCoords.lat, lng: initialCoords.lng }
      : null;
    let lastPersistAt = initialCoords?.ts ?? 0;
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
      const moved = !lastCoords || haversineM(lastCoords, next) >= MIN_DISTANCE_M;
      lastCoords = next;
      if (moved) {
        lastPersistAt = Date.now();
        acceptCoords(next);
        return;
      }
      // Quieto en el mismo sitio: no repintar, pero el fix confirma
      // que la ubicación pintada sigue vigente (frescura de ruta) y
      // se renueva su marca como mucho una vez por minuto.
      markGranted();
      setUserCoordsFresh(true);
      if (Date.now() - lastPersistAt > 60 * 1000) {
        lastPersistAt = Date.now();
        try { localStorage.setItem("cg_coords", serializeCachedCoords(next)); } catch { /* Storage es opcional. */ }
      }
    };
    const stopWatching = () => {
      if (!stopWatch) return;
      stopWatch();
      stopWatch = null;
    };
    const startWatching = () => {
      if (stopWatch || document.hidden) return;
      stopWatch = watchGeolocation(
        onSuccess,
        (err) => {
          console.warn("watchPosition error:", err);
          if (err?.code === 1) {
            everGrantedRef.current = false;
            setLocationGranted(false);
            stopWatching();
          }
        },
        { enableHighAccuracy: false, maximumAge: 300000, timeout: 15000 }
      );
    };
    const syncWatching = () => {
      if (document.hidden) { stopWatching(); return; }
      if (permissionState === 'granted') markGranted();
      if (permissionState === 'denied') {
        everGrantedRef.current = false;
        setLocationGranted(false);
        try { localStorage.removeItem(CG_LOCATION_GRANTED_KEY); } catch { /* Storage es opcional. */ }
        stopWatching();
        return;
      }
      if (permissionState === 'granted') startWatching();
      // Sin permiso concedido: con plugin nativo no se arranca (eso
      // pediría el permiso al abrir); en web, el legado WKWebView.
      else if (!nativeGeolocationAvailable() && everGrantedRef.current) startWatching();
      else stopWatching();
    };
    // Consultar el permiso nunca lo pide. Se re-consulta al volver a
    // primer plano: si el usuario lo concedió en Ajustes mientras la
    // app estaba detrás, el watch arranca solo al volver.
    const refreshPermission = () => {
      checkGeolocationPermission().then((state) => {
        permissionState = state;
        syncWatching();
      }).catch(() => {});
    };
    const onVisibility = () => {
      if (document.hidden) stopWatching();
      else refreshPermission();
    };
    document.addEventListener('visibilitychange', onVisibility);
    refreshPermission();

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stopWatching();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

const getKm = useCallback((lat1, lng1, lat2, lng2) => { 
    const R = 6371; 
    const dLat = (lat2 - lat1) * Math.PI / 180; 
    const dLng = (lng2 - lng1) * Math.PI / 180; 
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2); 
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)); 
  }, []);

  // Un solo vuelo de detección (13 dic 2026, Jonathan: selector en
  // «Buscando...» y botón de ciudad muerto tras las tandas de
  // caché): la auto-detección al abrir y el tap en «Cerca de mí»
  // podían apilarse, y si una promesa de GPS/red colgaba, `locating`
  // quedaba en true para siempre y el botón deshabilitado. Ahora la
  // segunda llamada se suma como espera del mismo vuelo y un
  // watchdog total garantiza que `locating` siempre se limpia y los
  // callbacks se llaman una sola vez.
  const detectWaitersRef = useRef(null);
  const detectCity = useCallback(({ showToast = false, onDone, onError } = {}) => {
    if (!isGeolocationAvailable()) {
      onError?.();
      return;
    }
    if (detectWaitersRef.current) {
      detectWaitersRef.current.push({ showToast, onDone, onError });
      return;
    }
    const waiters = [{ showToast, onDone, onError }];
    detectWaitersRef.current = waiters;
    setLocating(true);
    let settled = false;
    const settle = (fn) => {
      if (settled) return;
      settled = true;
      clearTimeout(watchdog);
      detectWaitersRef.current = null;
      setLocating(false);
      fn(waiters);
    };
    const fail = (toastMsg) => settle((ws) => {
      if (toastMsg && toast$ && ws.some(w => w.showToast)) toast$(toastMsg);
      ws.forEach(w => w.onError?.());
    });
    const done = (slug, toastName) => settle((ws) => {
      if (toastName && toast$ && ws.some(w => w.showToast)) toast$(toastName);
      ws.forEach(w => w.onDone?.(slug));
    });
    // Watchdog total: GPS (8 s) + geocodificación (6 s) + cercanía
    // caben de sobra; si algo cuelga sin responder, se libera el
    // botón y se avisa, en vez de «Buscando...» eterno.
    const watchdog = setTimeout(() => fail("Tiempo de GPS agotado"), 18000);

    // Pedir el permiso solo en la acción explícita (showToast: el
    // tap en detectar ciudad); la llamada automática al abrir ya
    // viene filtrada por permiso concedido y nunca debe pedirlo.
    getCurrentPositionOnce(
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 },
      { requestPermission: showToast },
    ).then(
      pos => {
        if (settled) return;
        const { latitude: lat, longitude: lng } = pos.coords;
        const coords = { lat, lng };
        acceptCoords(coords);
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
              fail("No se pudo obtener la ciudad");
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
              done(finalSlug, name);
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
              else { fail(); }
            } else if (!isSupported) {
              // Si no hay mapPins cargados (porque apenas abrió la app), buscamos el negocio más cercano en BD
              const bounds = { minLat: lat - 0.5, maxLat: lat + 0.5, minLng: lng - 0.5, maxLng: lng + 0.5 };
              Promise.race([sb.get("businesses", `?select=city_slug,lat,lng&lat=gte.${bounds.minLat}&lat=lte.${bounds.maxLat}&lng=gte.${bounds.minLng}&lng=lte.${bounds.maxLng}&status=eq.approved&limit=50`), new Promise((_, reject) => setTimeout(reject, 6000))])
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
                  else { fail(); }
                })
                .catch(() => { fail(); });
            } else {
              handleCityUpdate(slug);
            }
          })
          .catch(() => {
            clearTimeout(nominatimTimer);
            fail("No se pudo obtener la ciudad");
          });
      },
      () => {
        fail("Activa el GPS en ajustes");
      },
    );
  }, [cities, mapPins, setActiveCity, toast$, getKm, acceptCoords]);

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
    userCoords, setUserCoords, userCoordsFresh, locationGranted,
    detectedTown, setDetectedTown,
    detectedState, setDetectedState,
    getKm, detectCity, handleCitySelect
  };
}

