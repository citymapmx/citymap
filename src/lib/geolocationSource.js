// Fuente única de ubicación (13 dic 2026, tanda C de caché):
// Jonathan notó que cada vez que entraba a la app le pedía la
// ubicación y no se guardaba. Causa: la app usaba
// `navigator.geolocation` dentro del WebView, y el WebView de iOS no
// recuerda el permiso web entre arranques; encima el watch automático
// al abrir disparaba el aviso del sistema en cada entrada.
//
// Ahora, en la app nativa se usa el plugin `@capacitor/geolocation`
// (permiso del sistema operativo, que sí se recuerda entre
// arranques) cuando el binario lo trae registrado; en navegador —o
// en un binario viejo sin el plugin— se cae a la API web de siempre.
// El plugin se importa de forma dinámica para no meterlo en el
// bundle web, igual que el texto a voz de navegación.
//
// Reglas de esta capa:
// - Consultar el permiso nunca lo pide (`checkGeolocationPermission`).
// - Pedirlo solo pasa en acciones explícitas del usuario
//   (`getCurrentPositionOnce` con `requestPermission: true`, el tap
//   en «Activar GPS» / «Mi ubicación» / detectar ciudad). Al arrancar
//   no se pide nada: si el permiso nativo está en «prompt», el watch
//   ni siquiera arranca y la última ubicación guardada se pinta tal
//   cual hasta que el usuario toque algo.
// - Las posiciones y errores salen con la misma forma que la API web
//   (`pos.coords.latitude`, `err.code` 1/2/3) para que el resto de
//   la app no distinga la fuente.
//
// Nota de binarios (verificado en el repo): Android ya incluye el
// plugin en `android/app/capacitor.build.gradle`, así que en Android
// puede llegar por despliegue web si el binario instalado se compiló
// desde este proyecto. En iOS el paquete Swift (`CapApp-SPM`) aún no
// lo incluye: hace falta `npx cap sync` + compilación nueva en la
// Mac para que el permiso se recuerde en iPhone; hasta entonces iOS
// sigue por la API web, como hoy.
//
// Todo acepta un `env` opcional solo para pruebas:
// `{ native, plugin, nav }` simula la app nativa o el navegador sin
// tocar globales (vitest no tiene jsdom).

import { Capacitor } from '@capacitor/core';

// ¿La app nativa con el plugin de geolocalización registrado? En un
// binario viejo (sin el plugin) es false y se usa la API web.
export function nativeGeolocationAvailable(env) {
  if (env && typeof env.native === 'boolean') return env.native;
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Geolocation');
  } catch {
    return false;
  }
}

function navOf(env) {
  if (env && 'nav' in env) return env.nav;
  return typeof navigator !== 'undefined' ? navigator : null;
}

// ¿Hay alguna forma de obtener ubicación (plugin nativo o API web)?
export function isGeolocationAvailable(env) {
  return nativeGeolocationAvailable(env) || !!navOf(env)?.geolocation;
}

async function loadPlugin(env) {
  if (env?.plugin) return env.plugin;
  const mod = await import('@capacitor/geolocation');
  return mod.Geolocation;
}

// Estado del permiso nativo a partir del PermissionStatus del plugin:
// concedido si `location` o `coarseLocation` lo están (Android 12+
// deja elegir aproximada), denegado solo si ambos lo están, y
// cualquier otro valor («prompt», «prompt-with-rationale») es prompt.
export function permissionStateFromStatus(status) {
  if (!status) return null;
  if (status.location === 'granted' || status.coarseLocation === 'granted') return 'granted';
  if (status.location === 'denied' && status.coarseLocation === 'denied') return 'denied';
  return 'prompt';
}

// Consulta el permiso SIN pedirlo. Devuelve 'granted' | 'denied' |
// 'prompt', o null si no se puede saber (navegador sin Permissions
// API, servicios de ubicación apagados, plugin que falla).
export async function checkGeolocationPermission(env) {
  if (nativeGeolocationAvailable(env)) {
    try {
      const plugin = await loadPlugin(env);
      return permissionStateFromStatus(await plugin.checkPermissions());
    } catch {
      return null;
    }
  }
  const nav = navOf(env);
  if (!nav?.permissions?.query) return null;
  try {
    const result = await nav.permissions.query({ name: 'geolocation' });
    return result?.state ?? null;
  } catch {
    return null;
  }
}

// Error con la forma de la API web (code 1 denegado, 2 no disponible,
// 3 timeout) a partir del error del plugin, que solo trae mensaje.
export function geolocationError(err) {
  if (err && [1, 2, 3].includes(err.code)) return err;
  const message = String(err?.message ?? err ?? '');
  let code = 2;
  if (/permission|denied|not authorized/i.test(message)) code = 1;
  else if (/timeout|timed out/i.test(message)) code = 3;
  const out = new Error(message || 'Ubicación no disponible');
  out.code = code;
  return out;
}

function getWebPosition(nav, options) {
  return new Promise((resolve, reject) => {
    if (!nav?.geolocation) {
      reject(geolocationError(new Error('Geolocation not available')));
      return;
    }
    nav.geolocation.getCurrentPosition(resolve, (err) => reject(geolocationError(err)), options);
  });
}

// Una posición, una vez. Con `requestPermission: true` (acción
// explícita del usuario) el permiso nativo se pide si está en
// prompt; sin eso, si no está concedido se falla con code 1 sin
// mostrar ningún aviso — así ningún arranque pide ubicación solo.
export async function getCurrentPositionOnce(options = {}, { requestPermission = false, env } = {}) {
  if (nativeGeolocationAvailable(env)) {
    const plugin = await loadPlugin(env);
    let state;
    try {
      state = permissionStateFromStatus(await plugin.checkPermissions());
    } catch {
      state = null;
    }
    if (state === 'prompt' && requestPermission) {
      try {
        state = permissionStateFromStatus(await plugin.requestPermissions());
      } catch (err) {
        throw geolocationError(err);
      }
    }
    if (state === 'denied' || (state === 'prompt' && !requestPermission)) {
      throw geolocationError(new Error('Location permission denied'));
    }
    try {
      return await plugin.getCurrentPosition(options);
    } catch (err) {
      throw geolocationError(err);
    }
  }
  return getWebPosition(navOf(env), options);
}

// Watch de posiciones con la misma forma que la API web. Devuelve
// una función para pararlo (síncrona, aunque el id nativo llegue
// después: si se para antes, se limpia en cuanto exista). Quien
// llama decide cuándo arrancar: esta capa no pide permiso por su
// cuenta, así que el watch solo debe arrancarse con el permiso ya
// concedido (o en web con el legado de WKWebView, ver useGeolocation).
export function watchGeolocation(onSuccess, onError, options = {}, env) {
  if (nativeGeolocationAvailable(env)) {
    let watchId = null;
    let stopped = false;
    loadPlugin(env)
      .then((plugin) => plugin.watchPosition(options, (pos, err) => {
        if (stopped) return;
        if (err) onError?.(geolocationError(err));
        else if (pos) onSuccess(pos);
      }).then((id) => {
        watchId = id;
        if (stopped) plugin.clearWatch({ id }).catch(() => {});
      }))
      .catch((err) => { if (!stopped) onError?.(geolocationError(err)); });
    return () => {
      stopped = true;
      if (watchId !== null) {
        const id = watchId;
        watchId = null;
        loadPlugin(env).then((plugin) => plugin.clearWatch({ id })).catch(() => {});
      }
    };
  }
  const nav = navOf(env);
  if (!nav?.geolocation) {
    onError?.(geolocationError(new Error('Geolocation not available')));
    return () => {};
  }
  const watchId = nav.geolocation.watchPosition(
    onSuccess,
    (err) => onError?.(geolocationError(err)),
    options,
  );
  return () => nav.geolocation.clearWatch(watchId);
}
