import { lazy } from 'react';

// Un import() perezoso sin timeout puede quedarse colgado para siempre
// cuando iOS reanuda la app tras horas en segundo plano: la pila de red
// del WebView no siempre se restablece y la petición del chunk nunca
// resuelve ni rechaza. Como la navegación es una transición de React, el
// contenido nuevo suspende y React conserva la vista vieja visible para
// siempre: el tap corre, la URL ya cambió por dentro, pero la pantalla
// sigue igual y cada tap posterior parece muerto, sin error visible.
// Con timeout, el cuelgue se convierte en un error: un reintento con un
// import() nuevo, y si también falla, el ErrorBoundary muestra la vista
// de fallo que ya existe (LoadFailureView, con su enlace «Reintentar»
// que recarga la página). 8 s: una carga sana tarda menos de 2 s, y el
// tope de fetch del equipo es 15 s (fetchWithTimeout.js).
export const LAZY_IMPORT_TIMEOUT_MS = 8000;
export const LAZY_IMPORT_RETRIES = 1;

function raceWithTimeout(importFn, timeoutMs) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Lazy import timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });
  return Promise.race([importFn(), timeout]).finally(() => clearTimeout(timer));
}

// Carga un módulo perezoso con tope y reintento. El mensaje del error de
// timeout NO casa con isRecoverableChunkError/isStaleAssetError de
// loadRecovery.js a propósito: un cuelgue de red no es evidencia de
// versión nueva, así que no dispara la auto-recarga que limpia cachés;
// el usuario ve LoadFailureView y reintenta.
export async function loadLazyModule(importFn, { timeoutMs = LAZY_IMPORT_TIMEOUT_MS, retries = LAZY_IMPORT_RETRIES } = {}) {
  let attempt = 0;
  for (;;) {
    try {
      return await raceWithTimeout(importFn, timeoutMs);
    } catch (error) {
      if (attempt >= retries) throw error;
      attempt += 1;
    }
  }
}

export function lazyWithTimeout(importFn, options) {
  return lazy(() => loadLazyModule(importFn, options));
}
