import { lazy } from 'react';

// Un import() perezoso sin timeout puede quedarse colgado para siempre
// cuando iOS reanuda la app tras horas en segundo plano: la pila de red
// del WebView no siempre se restablece y la petición del chunk nunca
// resuelve ni rechaza. Como la navegación es una transición de React, el
// contenido nuevo suspende y React conserva la vista vieja visible para
// siempre: el tap corre, la URL ya cambió por dentro, pero la pantalla
// sigue igual y cada tap posterior parece muerto, sin error visible.
// Con timeout, el cuelgue se convierte en un error: reintentos con
// espera creciente (11 dic 2026: antes era 1 reintento inmediato, que
// en 4G lento caía en la misma red muerta y la home terminaba en la
// pantalla «Algo salió mal» aunque el servidor respondiera bien), y si
// aun así falla, el ErrorBoundary reintenta solo con espera antes de
// mostrar la vista de fallo. 8 s por intento: una carga sana tarda
// menos de 2 s, y el tope de fetch del equipo es 15 s
// (fetchWithTimeout.js). El import() original no se cancela al perder
// la carrera: si llega tarde, el siguiente intento lo aprovecha desde
// la caché de módulos del navegador.
export const LAZY_IMPORT_TIMEOUT_MS = 8000;
export const LAZY_IMPORT_RETRIES = 2;
export const LAZY_IMPORT_RETRY_DELAYS_MS = [700, 1800];

function raceWithTimeout(importFn, timeoutMs) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(`Lazy import timed out after ${timeoutMs}ms`);
      error.name = 'LazyImportTimeoutError';
      error.code = 'LAZY_IMPORT_TIMEOUT';
      reject(error);
    }, timeoutMs);
  });
  return Promise.race([importFn(), timeout]).finally(() => clearTimeout(timer));
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// Carga un módulo perezoso con tope y reintentos con espera. El error
// de timeout se identifica por nombre/código (isLoadTimeoutError en
// loadRecovery.js) para que la vista de fallo no culpe a la conexión
// cuando sí hay conexión: no casa con isRecoverableChunkError /
// isStaleAssetError a propósito, porque un cuelgue de red no es
// evidencia de versión nueva y no debe disparar la auto-recarga que
// limpia cachés; el reintento automático con tope lo hace el boundary.
export async function loadLazyModule(importFn, {
  timeoutMs = LAZY_IMPORT_TIMEOUT_MS,
  retries = LAZY_IMPORT_RETRIES,
  retryDelaysMs = LAZY_IMPORT_RETRY_DELAYS_MS,
  sleep = wait,
} = {}) {
  let attempt = 0;
  for (;;) {
    try {
      return await raceWithTimeout(importFn, timeoutMs);
    } catch (error) {
      if (attempt >= retries) throw error;
      const delayMs = retryDelaysMs[attempt] ?? retryDelaysMs[retryDelaysMs.length - 1] ?? 0;
      attempt += 1;
      if (delayMs > 0) await sleep(delayMs);
    }
  }
}

export function lazyWithTimeout(importFn, options) {
  return lazy(() => loadLazyModule(importFn, options));
}
