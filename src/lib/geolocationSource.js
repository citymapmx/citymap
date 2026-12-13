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

// Tope de tiempo para cada llamada (13 dic 2026, Jonathan: botones
// de GPS muertos y selector en «Buscando...» tras la tanda C). En
// iPhone el plugin puede figurar registrado pero no responder nunca
// (binario sin compilar con él, permiso a medias), y la API web de
// WKWebView también cuelga a veces sin resolver ni rechazar: sin
// tope, la promesa queda viva para siempre, `locating` nunca se
// limpia y el botón «Cerca de mí» queda deshabilitado. Con tope, el
// fallo llega como timeout (code 3) y quien llama puede reintentar
// o caer a la otra fuente.
export function withGeolocationTimeout(promise, ms, message = 'Location timeout') {
  let timer;
  return Promise.race([
    Promise.resolve(promise).finally(() => clearTimeout(timer)),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(geolocationError(new Error(message))), ms);
    }),
  ]);
}

// ¿El fallo nativo merece caer a la API web? Sí si el plugin no está
// implementado, no está disponible o no respondió a tiempo. No si el
// usuario denegó el permiso (code 1): pedirlo por web justo después
// sería insistir contra su decisión.
export function shouldFallbackToWeb(err) {
  if (!err || err.code === 1) return false;
  const message = String(err?.message ?? err ?? '');
  return err.code === 3 || /not implemented|unavailable|not available/i.test(message);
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
      const plugin = await withGeolocationTimeout(loadPlugin(env), 3000);
      return permissionStateFromStatus(
        await withGeolocationTimeout(plugin.checkPermissions(), 3000),
      );
    } catch {
      return null;
    }
  }
  const nav = navOf(env);
  if (!nav?.permissions?.query) return null;
  try {
    const result = await withGeolocationTimeout(nav.permissions.query({ name: 'geolocation' }), 3000);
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
  const position = new Promise((resolve, reject) => {
    if (!nav?.geolocation) {
      reject(geolocationError(new Error('Geolocation not available')));
      return;
    }
    nav.geolocation.getCurrentPosition(resolve, (err) => reject(geolocationError(err)), options);
  });
  // WKWebView a veces no llama ni al éxito ni al error aunque lleve
  // `timeout`: el tope propio garantiza que el botón siempre termina
  // (posición, error o aviso), nunca queda «Buscando...» eterno.
  const timeoutMs = Number.isFinite(options?.timeout) ? options.timeout + 2000 : 12000;
  return withGeolocationTimeout(position, timeoutMs);
}

// Una posición, una vez. Con `requestPermission: true` (acción
// explícita del usuario) el permiso nativo se pide si está en
// prompt; sin eso, si no está concedido se falla con code 1 sin
// mostrar ningún aviso — así ningún arranque pide ubicación solo.
export async function getCurrentPositionOnce(options = {}, { requestPermission = false, env } = {}) {
  if (nativeGeolocationAvailable(env)) {
    try {
      const plugin = await withGeolocationTimeout(loadPlugin(env), 3000);
      let state;
      try {
        state = permissionStateFromStatus(
          await withGeolocationTimeout(plugin.checkPermissions(), 3000),
        );
      } catch {
        state = null;
      }
      if (state === 'prompt' && requestPermission) {
        state = permissionStateFromStatus(
          await withGeolocationTimeout(plugin.requestPermissions(), 10000),
        );
      }
      if (state === 'denied' || (state === 'prompt' && !requestPermission)) {
        throw geolocationError(new Error('Location permission denied'));
      }
      const timeoutMs = Number.isFinite(options?.timeout) ? options.timeout + 2000 : 12000;
      return await withGeolocationTimeout(plugin.getCurrentPosition(options), timeoutMs);
    } catch (err) {
      const geoErr = geolocationError(err);
      // Plugin registrado pero mudo/no implementado en este binario:
      // la API web de siempre sigue funcionando en el WebView, así
      // que el botón de GPS no muere por la tanda C. Denegado (1)
      // no cae a web: es la decisión del usuario.
      if (shouldFallbackToWeb(geoErr) && navOf(env)?.geolocation) {
        return getWebPosition(navOf(env), options);
      }
      throw geoErr;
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
  const startWebWatch = () => {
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
  };
  if (nativeGeolocationAvailable(env)) {
    let watchId = null;
    let stopped = false;
    let stopWebWatch = null;
    let gotPosition = false;
    const fallbackToWeb = (err) => {
      if (stopped || gotPosition || stopWebWatch) return false;
      if (!shouldFallbackToWeb(geolocationError(err)) || !navOf(env)?.geolocation) return false;
      stopWebWatch = startWebWatch();
      return true;
    };
    withGeolocationTimeout(loadPlugin(env), 3000)
      .then((plugin) => withGeolocationTimeout(plugin.watchPosition(options, (pos, err) => {
        if (stopped) return;
        if (err) {
          if (!fallbackToWeb(err)) onError?.(geolocationError(err));
        } else if (pos) {
          gotPosition = true;
          onSuccess(pos);
        }
      }), 5000).then((id) => {
        watchId = id;
        if (stopped) plugin.clearWatch({ id }).catch(() => {});
      }))
      .catch((err) => {
        if (stopped) return;
        if (!fallbackToWeb(err)) onError?.(geolocationError(err));
      });
    return () => {
      stopped = true;
      if (stopWebWatch) stopWebWatch();
      if (watchId !== null) {
        const id = watchId;
        watchId = null;
        loadPlugin(env).then((plugin) => plugin.clearWatch({ id })).catch(() => {});
      }
    };
  }
  return startWebWatch();
}
