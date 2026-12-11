import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createMenuCarouselAutoplay } from '../lib/menuCarousel.js';
import { isOpenNow } from '../lib/utils.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Tanda 1 de la auditoría de desperdicio (11 dic 2026, Jonathan eligió
// «B · Las 3 tandas»): arreglos baratos sin cambio visual. El patrón
// de fondo: casi nada se pausaba cuando dejaba de verse. Aurora y
// cristal de barras NO se tocan (decisión de Jonathan con capturas).
describe('desperdicio tanda 1: pausa fuera de pantalla', () => {
  const hook = read('../hooks/useInViewport.js');

  it('useInViewport observa, limpia y sin observer corre como antes', () => {
    expect(hook).toContain('export function useInViewport');
    expect(hook).toContain('new IntersectionObserver');
    expect(hook).toContain('io.disconnect()');
    expect(hook).toContain('typeof IntersectionObserver === "undefined"');
    // Arranca visible: lo que nace en pantalla no espera un frame.
    expect(hook).toContain('useState(true)');
  });

  it('los 4 carruseles y StoryStrip gatean su autoplay con inView', () => {
    const menu = read('../components/home/MenuCarousel.jsx');
    expect(menu).toContain('useInViewport()');
    expect(menu).toContain('autoplayRef.current?.setVisible(inView)');
    // La precarga de fotos también se pausa fuera de vista.
    expect(menu).toContain('if (count === 0 || !inView) return;');

    const banner = read('../components/home/BannerSlider.jsx');
    expect(banner).toContain('if (count <= 1 || !inView) return;');
    // El video se pausa de verdad, sin desmontar el embed.
    expect(banner).toContain('video.pause?.()');
    expect(banner).toContain('pauseVideo');
    expect(banner).toContain('enablejsapi=1');

    for (const f of ['../components/home/TopImperdibles.jsx', '../components/home/TopLugaresIncreibles.jsx']) {
      const src = read(f);
      expect(src).toContain('useInViewport()');
      expect(src).toContain('reducedMotion || !inView');
      expect(src).toContain('ref={viewportRef}');
    }

    const story = read('../components/home/StoryStrip.jsx');
    expect(story).toContain('dragX === null && inView');
    expect(story).toContain("animationPlayState: inView ? 'running' : 'paused'");
  });

  it('la máquina de escribir solo teclea si se ve y la pista se muestra', () => {
    const bar = read('../components/home/DebouncedSearchBar.jsx');
    expect(bar).toContain('enabled: inView && !localSearch && focusedPlaceholder === null && !reducedMotion');
    // Con reduced-motion la frase queda fija, no vacía.
    expect(bar).toContain('reducedMotion ? (SEARCH_HINTS[0] || "") : typedHint');
  });

  it('el brillo de Eventos se pausa por grupo fuera de pantalla', () => {
    const events = read('../views/EventsView.jsx');
    expect(events).toContain("querySelectorAll('[data-shine-group]')");
    expect(events).toContain("classList.toggle('card-shine-paused', !entry.isIntersecting)");
    expect(events).toContain('data-shine-group=""');
  });
});

describe('desperdicio tanda 1: controlador de autoplay y visibilidad', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('fuera de pantalla no avanza; al volver retoma', () => {
    const onTick = vi.fn();
    const ctrl = createMenuCarouselAutoplay({ onTick });
    ctrl.start();
    vi.advanceTimersByTime(5000);
    expect(onTick).toHaveBeenCalledTimes(1);
    ctrl.setVisible(false);
    vi.advanceTimersByTime(30000);
    expect(onTick).toHaveBeenCalledTimes(1);
    ctrl.setVisible(true);
    vi.advanceTimersByTime(5000);
    expect(onTick).toHaveBeenCalledTimes(2);
    ctrl.stop();
  });

  it('la pausa por toque se conserva al salir y volver de pantalla', () => {
    const onTick = vi.fn();
    const ctrl = createMenuCarouselAutoplay({ onTick });
    ctrl.start();
    ctrl.pause();
    ctrl.setVisible(false);
    vi.advanceTimersByTime(30000);
    // Sigue pausado: la reanudación no corrió tapada.
    expect(ctrl.isPaused()).toBe(true);
    expect(onTick).toHaveBeenCalledTimes(0);
    ctrl.setVisible(true);
    vi.advanceTimersByTime(8000);
    expect(ctrl.isPaused()).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(onTick).toHaveBeenCalledTimes(1);
    ctrl.stop();
  });

  it('reset fuera de pantalla no arranca el intervalo', () => {
    const onTick = vi.fn();
    const ctrl = createMenuCarouselAutoplay({ onTick });
    ctrl.setVisible(false);
    ctrl.start();
    ctrl.reset();
    vi.advanceTimersByTime(30000);
    expect(onTick).toHaveBeenCalledTimes(0);
    ctrl.setVisible(true);
    vi.advanceTimersByTime(5000);
    expect(onTick).toHaveBeenCalledTimes(1);
    ctrl.stop();
  });
});

describe('desperdicio tanda 1: trabajo repetido', () => {
  it('pinPool va memoizado y ya no derrota los memos del mapa', () => {
    const map = read('../views/MapView.jsx');
    expect(map).toContain('const pinPool = useMemo(');
    expect(map).toContain('[cityPinsFull, mapPins, activeCity]');
  });

  it('el formateador de horario se crea una vez por zona y se reutiliza', () => {
    const utils = read('../lib/utils.js');
    expect(utils).toContain('const scheduleFormatters = new Map()');
    expect(utils.match(/new Intl\.DateTimeFormat/g)).toHaveLength(1);
    expect(utils.match(/scheduleFormatter\(tz\)\.formatToParts\(d\)/g)).toHaveLength(3);
    // Y el horario sigue calculándose igual con el formateador cacheado.
    const biz = { schedule: { lun: '9:00 a.m. - 10:00 p.m.' } };
    const mondayNoonMx = new Date('2026-12-14T18:00:00Z'); // lunes 12:00 en CDMX
    expect(isOpenNow(biz, 'America/Mexico_City', mondayNoonMx)).toBe(true);
    expect(isOpenNow(biz, 'America/Mexico_City', mondayNoonMx)).toBe(true);
    const mondayNightMx = new Date('2026-12-15T06:00:00Z'); // lunes 24:00 en CDMX
    expect(isOpenNow(biz, 'America/Mexico_City', mondayNightMx)).toBe(false);
  });

  it('theme.js no reescribe variables si el tema ya es el aplicado', () => {
    const theme = read('../lib/theme.js');
    expect(theme).toContain('lastAppliedDark === dark');
    expect(theme).toContain("document.documentElement.dataset.theme === (dark ? 'dark' : 'light')");
  });
});

describe('desperdicio tanda 1: efectos caros sin cambio visual', () => {
  it('fuera el blur inútil de BookingModal y BusinessLanding', () => {
    // El panel de reserva es opaco: el blur de adentro no se veía.
    expect(read('../components/BookingModal.jsx')).not.toContain('backdropFilter');
    // Header con alfa 0.92: el blur ni se percibía.
    expect(read('../components/BusinessLanding.jsx')).not.toContain("backdropFilter: 'blur(20px)'");
  });

  it('el gradiente de texto ya no anima infinito', () => {
    for (const f of ['../components/home/HomeHero.jsx', '../views/GlobalHomeView.jsx', '../views/EventsView.jsx', '../views/MapView.jsx']) {
      const src = read(f);
      expect(src).not.toMatch(/GradientFlow [^;]*infinite/);
      expect(src).toMatch(/GradientFlow [^;]* 2;/);
    }
  });

  it('will-change de imágenes solo mientras cargan', () => {
    const img = read('../components/ui/OptimizedImage.jsx');
    expect(img).toContain('willChange: (priority || loaded) ? "auto" : "opacity"');
  });

  it('aurora y cristal de barras intactos (decisión de Jonathan)', () => {
    expect(read('../components/ui/CosmicBackground.jsx')).toContain('blur(36px)');
    expect(read('../components/BottomNav.jsx')).toContain('backdropFilter');
  });
});
