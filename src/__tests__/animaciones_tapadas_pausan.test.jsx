import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { setAnimationsCovered, areAnimationsCovered } from '../lib/animationPause.js';
import { watchCompass } from '../lib/compass.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Tanda de animaciones (13 dic 2026, Jonathan eligió «B · Altos y
// medios en una tanda»): lo tapado o fuera de pantalla pausa, sin
// cambio visual cuando sí se ve. Aurora, cristal y easing de pines
// intactos.
describe('animaciones tapadas pausan', () => {
  it('la señal global de tapado se publica y se lee', () => {
    setAnimationsCovered(true);
    expect(areAnimationsCovered()).toBe(true);
    setAnimationsCovered(false);
    expect(areAnimationsCovered()).toBe(false);
  });

  it('App publica la misma decisión que pausa la aurora', () => {
    const app = read('../App.jsx');
    expect(app).toContain('setAnimationsCovered(auroraCovered)');
    expect(app).toContain('.home-covered *, .home-covered *::before, .home-covered *::after { animation-play-state: paused !important; }');
  });

  it('HomeView lee isBackground y congela su CSS tapado', () => {
    const home = read('../views/HomeView.jsx');
    expect(home).toContain('className={isBackground ? "home-covered" : undefined}');
  });

  it('Eventos y Revista congelan su CSS tapadas o en fondo (keep-alive)', () => {
    expect(read('../views/EventsView.jsx')).toContain('className={isBackground ? "home-covered" : undefined}');
    expect(read('../router/AppRouter.jsx')).toContain("className={!isRevistaPath || showDetail ? 'home-covered' : undefined}");
  });

  it('useInViewport pausa con pestaña oculta y vista opaca encima', () => {
    const hook = read('../hooks/useInViewport.js');
    expect(hook).toContain('useAnimationsCovered()');
    expect(hook).toContain('document.hidden');
    expect(hook).toContain('intersecting && !docHidden && !covered');
  });

  it('Lottie pausa fuera de pantalla y reanuda al verse', () => {
    const lottie = read('../components/LottieAnim.jsx');
    expect(lottie).toContain('useInViewport()');
    expect(lottie).toContain('instancia.pause?.()');
    expect(lottie).toContain('instancia.play?.()');
  });

  it('el carrusel «Ya están» no avanza fuera de vista', () => {
    const landing = read('../components/BusinessLanding.jsx');
    expect(landing).toContain('yaEstanInView');
    expect(landing).toContain('if (yaEstanPaused || !yaEstanInView) return undefined;');
  });

  it('el brillo pausa por tarjeta en Eventos y en el inicio', () => {
    expect(read('../views/EventsView.jsx')).toContain("querySelectorAll('.card-shine')");
    expect(read('../components/home/EventPeekCarousel.jsx')).toContain("querySelectorAll('.card-shine')");
    expect(read('../App.jsx')).toContain('.card-shine.card-shine-paused::after');
  });

  it('pines: latido a 2 s, tope de fiesta y spinner con fin', () => {
    const gmap = read('../components/GMap.jsx');
    expect(gmap).toContain('animation: gmapBounce 2s infinite ease-in-out;');
    expect(gmap).toContain('partyPinsAnimando < 12');
    expect(gmap).toContain('8000');
    expect(read('../index.css')).toContain('.party-pin { animation: party-blink 2s infinite ease-in-out; }');
  });

  it('el selector de ciudad no teclea mientras se escribe', () => {
    expect(read('../components/CountryPickerDropdown.jsx')).toContain('enabled: show && !searchQuery');
  });

  it('basura muerta fuera y popIn definido global', () => {
    const css = read('../index.css') + read('../App.css');
    for (const muerto of ['@keyframes slideDown', '@keyframes dot-typing', '@keyframes fadeInScale', '@keyframes shimmer']) {
      expect(css).not.toContain(muerto);
    }
    expect(css).toContain('@keyframes popIn');
    expect(read('../App.jsx')).not.toContain("from './components/ui/sliders/AutoSlider.jsx'");
  });
});

describe('brújula con throttle', () => {
  it('no emite más de 10 veces por segundo', () => {
    const listeners = {};
    const win = {
      addEventListener: (t, fn) => { listeners[t] = fn; },
      removeEventListener: () => {},
      setTimeout: () => 1,
      clearTimeout: () => {},
      screen: { orientation: { angle: 0 } },
    };
    const doc = { hidden: false, addEventListener: () => {}, removeEventListener: () => {} };
    const onHeading = vi.fn();
    const stop = watchCompass(onHeading, () => {}, win, doc);
    const ev = { type: 'deviceorientationabsolute', absolute: true, alpha: 90 };
    listeners.deviceorientationabsolute(ev);
    listeners.deviceorientationabsolute({ ...ev, alpha: 80 });
    listeners.deviceorientationabsolute({ ...ev, alpha: 70 });
    const emisiones = onHeading.mock.calls.filter(([h]) => h !== null);
    expect(emisiones).toHaveLength(1);
    stop();
  });
});
