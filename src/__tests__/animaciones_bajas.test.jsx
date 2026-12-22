import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import TwinklingStars from '../components/ui/TwinklingStars.jsx';
import { Sk, CardSk } from '../components/ui/Skeleton.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const count = (src, needle) => src.split(needle).length - 1;

// Tanda de animaciones bajas (13 dic 2026, Jonathan eligió el punto 6:
// los bajos 9–14 del reporte de animaciones basura + transiciones
// seguras). Cero cambio visual cuando la animación sí se ve; aurora,
// cristal y easing de pines intactos.
describe('animaciones bajas: estrellas y esqueletos', () => {
  it('9. las 42 estrellas se quedan, en 7 capas que titilan y pausan fuera de vista', () => {
    const html = renderToStaticMarkup(<TwinklingStars />);
    expect(count(html, 'class="twinkle-star"')).toBe(42);
    expect(count(html, 'class="twinkle-layer"')).toBe(7);
    const src = read('../components/ui/TwinklingStars.jsx');
    expect(src).toContain('TWINKLE_LAYERS = 7');
    expect(src).toContain('IntersectionObserver');
    expect(src).toContain('document.hidden');
    expect(src).toContain('.twinkle-paused .twinkle-layer { animation-play-state: paused; }');
    // Sin la señal global de tapado: el detalle es la vista que tapa
    // al inicio y las estrellas nacerían congeladas.
    expect(src).not.toContain('useAnimationsCovered');
  });

  it('10. cada banda de esqueleto pausa fuera de pantalla, visible barre igual', () => {
    const skeleton = read('../components/ui/Skeleton.jsx');
    expect(skeleton).toContain('export function ShimmerBand()');
    expect(skeleton).toContain('useInViewport({ rootMargin: "0px" })');
    expect(skeleton).toContain('animationPlayState: inView ? "running" : "paused"');
    // Ningún bloque pinta ya su banda a mano: todas van por ShimmerBand.
    expect(skeleton).not.toContain('className="skel-shimmer" aria-hidden="true" />');
    expect(read('../components/home/EventPeekCarousel.jsx')).toContain('<ShimmerBand />');
    const html = renderToStaticMarkup(<><Sk w={100} h={20} dark={false} /><CardSk dark /></>);
    expect(count(html, 'skel-shimmer')).toBe(2);
    expect(html).toContain('animation-play-state:running');
  });
});

describe('animaciones bajas: gradientes y pulse', () => {
  it('11. gradientes con definición única en index.css y 1 iteración', () => {
    const css = read('../index.css');
    expect(count(css, '@keyframes heroGradientFlow')).toBe(1);
    expect(count(css, '@keyframes expGradientFlow {')).toBe(1);
    expect(count(css, '@keyframes expGradientFlowReverse')).toBe(1);
    expect(count(css, '@keyframes expFadeUp')).toBe(1);
    const vistas = [
      '../components/home/HomeHero.jsx',
      '../views/GlobalHomeView.jsx',
      '../components/TripsView.jsx',
      '../views/MapView.jsx',
      '../views/EventsView.jsx',
    ].map(read).join('\n');
    expect(vistas).not.toContain('@keyframes heroGradientFlow');
    expect(vistas).not.toContain('@keyframes expGradientFlow');
    expect(vistas).not.toContain('@keyframes expFadeUp');
    expect(vistas).not.toMatch(/GradientFlow\w* [^;]*infinite/);
    // Inicio global A (21 dic 2026): sin saludo con gradiente; queda el de ciudad.
    expect(count(vistas, 'heroGradientFlow 8s ease-in-out 1;')).toBe(1);
    expect(count(vistas, 'expGradientFlow 4s linear 1;')).toBe(2);
    // Viajes conserva su dirección (100%→0%) con nombre propio.
    expect(vistas).toContain('expGradientFlowReverse 4s linear 1;');
  });

  it('12. pulse de lealtad capado a 3 y el del modal ya no pisa el global', () => {
    expect(read('../components/loyalty/LoyaltyCard.jsx')).toContain('animation: "pulse 2s 3"');
    expect(read('../views/LoyaltyCardView.jsx')).toContain('animation: "pulse 2s 3"');
    const surprise = read('../components/SurpriseModal.jsx');
    expect(surprise).toContain('@keyframes surprisePulse');
    expect(surprise).toContain("animation: 'surprisePulse 1s ease-in-out infinite'");
    expect(surprise).not.toContain('@keyframes pulse');
    // El pulse global sigue definido una sola vez, en index.css.
    expect(count(read('../index.css'), '@keyframes pulse {')).toBe(1);
  });
});

describe('animaciones bajas: galería y scroll', () => {
  it('13. la galería cede 9 s tras el toque manual y luego retoma 3 s', () => {
    const gallery = read('../components/Gallery.jsx');
    expect(gallery).toContain('const MANUAL_PAUSE_MS = 9000;');
    expect(gallery).toContain('setManualPauseUntil(Date.now() + MANUAL_PAUSE_MS)');
    expect(gallery).toContain('const delay = Math.max(AUTOPLAY_MS, manualPauseUntil - Date.now());');
    // Flechas, puntos y miniaturas marcan el toque como manual.
    expect(gallery).toContain('const goTo = (j) => { markManual(); setI(j); };');
    expect(count(gallery, 'onClick={() => goTo(j)}')).toBe(2);
  });

  it('14. scroll con guard+rAF, parallax sin leer layout y FLIP cancela al desmontar', () => {
    const app = read('../App.jsx');
    expect(app).toContain('if (next !== visible)');
    expect(app).toContain('raf = window.requestAnimationFrame(update);');
    expect(app).toContain('window.cancelAnimationFrame(raf);');
    const hero = read('../components/home/HomeHero.jsx');
    expect(hero).toContain('let heroHeight = heroEl.offsetHeight || 1;');
    expect(hero).toContain('const h = heroHeight || 1;');
    expect(hero).not.toContain('const h = heroEl.offsetHeight');
    expect(hero).toContain('new ResizeObserver');
    const flip = read('../lib/useFlipList.js');
    expect(flip).toContain('pendingFrames');
    expect(flip).toContain('window.cancelAnimationFrame(id);');
    expect(flip).toContain('pendingTimers.current.forEach((id) => clearTimeout(id));');
    expect(flip).not.toContain('          nextFrame(() => {');
  });
});

describe('animaciones bajas: transiciones seguras', () => {
  it('pines y listas nombran propiedades en vez de all', () => {
    expect(read('../components/GMap.jsx')).toContain(
      'content.style.transition = "transform 0.2s ease, width 0.2s ease, height 0.2s ease, border-color 0.2s ease, font-size 0.2s ease";',
    );
    expect(read('../views/HomeView.jsx')).not.toContain('transition: "all 0.2s cubic-bezier(0.16, 1, 0.3, 1)"');
    expect(read('../views/EventsView.jsx')).toContain('transition: "background-color 0.2s ease, color 0.2s ease, border-color 0.2s ease, border-width 0.2s ease, font-weight 0.2s ease",');
    expect(read('../views/MapView.jsx')).not.toContain('transition: "all');
    expect(read('../components/Gallery.jsx')).not.toContain('transition: "all');
    expect(read('../components/BusinessLanding.jsx')).not.toContain("transition: 'all");
    // En BookingModal solo se nombran las tarjetas de selección y el
    // punto de pasos; los `all` de inputs/botones del formulario no
    // son pines ni listas y quedan fuera de esta tanda.
    expect(read('../components/BookingModal.jsx')).toContain(
      'transition: "width 0.3s cubic-bezier(0.4, 0, 0.2, 1), background-color 0.3s cubic-bezier(0.4, 0, 0.2, 1)"',
    );
  });

  it('puntos de carrusel con ranura fija: scaleX en vez de width (5 sitios)', () => {
    for (const f of [
      '../components/home/BannerSlider.jsx',
      '../components/home/MenuCarousel.jsx',
      '../components/home/TopImperdibles.jsx',
      '../components/home/TopLugaresIncreibles.jsx',
      '../components/loyalty/ProfileLoyaltyCarousel.jsx',
    ]) {
      const src = read(f);
      expect(src).toContain('transform: i === ');
      expect(src).toContain('"scaleX(1)"');
      expect(src).toContain('"scaleX(0.3333)"');
      expect(src).toContain('transition: "transform 0.3s ease, background-color 0.3s ease",');
      expect(src).not.toContain('transition: "width 0.3s ease, background 0.3s ease",');
    }
  });

  it('toggles con translateX y barras sólidas con scaleX', () => {
    const toggles = [
      '../components/BookingManager.jsx',
      '../components/admin/AdminBizTab.jsx',
      '../components/admin/AdminBannersTab.jsx',
      '../components/modals/CreateEventModal.jsx',
    ].map(read).join('\n');
    expect(toggles).not.toContain('transition: "left');
    expect(count(toggles, 'translateX(20px)')).toBe(4); // + interruptor «Evento deportivo»
    expect(count(toggles, 'translateX(22px)')).toBe(2);
    for (const f of [
      '../components/Uploader.jsx',
      '../components/loyalty/LoyaltyMemberDetail.jsx',
      '../components/modals/ItinerarySettingsModal.jsx',
    ]) {
      const src = read(f);
      expect(src).toContain('transformOrigin');
      expect(src).toContain('scaleX(${Math.min(100, Math.max(0, ');
      expect(src).not.toMatch(/transition: ["']width/);
    }
  });
});
