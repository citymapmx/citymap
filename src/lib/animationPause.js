// Animaciones tapadas pausan (13 dic 2026, auditoría de animaciones,
// elección B de Jonathan): el inicio queda montado bajo la ficha y
// IntersectionObserver no detecta oclusión, así que máquina de
// escribir, banner con video, carruseles, ruleta y brillos seguían
// corriendo detrás del detalle. La aurora ya pausaba tapada
// (auroraCovered.js); esta señal global extiende esa misma decisión
// a todo autoplay gateado con useInViewport y a Lottie. Visible, todo
// anima exactamente igual que siempre; tapado, no hay temporizadores
// ni repintados. App.jsx publica el valor; aquí solo se guarda y se
// avisa a quien escucha.
import React from "react";

let covered = false;
const listeners = new Set();

export function setAnimationsCovered(value) {
  const next = Boolean(value);
  if (next === covered) return;
  covered = next;
  listeners.forEach((fn) => fn());
}

export function areAnimationsCovered() {
  return covered;
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useAnimationsCovered() {
  return React.useSyncExternalStore(subscribe, areAnimationsCovered, areAnimationsCovered);
}
