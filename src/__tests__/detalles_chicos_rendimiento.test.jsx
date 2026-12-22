import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import MiniRouletteWheel from '../components/home/MiniRouletteWheel.jsx';
import TwinklingStars from '../components/ui/TwinklingStars.jsx';
import { Sk, CardSk } from '../components/ui/Skeleton.jsx';
import MenuLoadingScreen, { MenuSectionSkeleton } from '../components/store/MenuLoadingScreen.jsx';
import StorePromotions from '../components/store/StorePromotions.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Detalles chicos de la auditoría de desperdicio (11 dic 2026,
// Jonathan eligió «C · Detalles chicos»): arreglos sin cambio visual
// perceptible. Cristal de barras fuera (decisión con captura) y
// aurora ya pausada tapada en la PR anterior.
describe('detalles chicos: efectos visuales', () => {
  it('el pin de fiesta anima solo transform, sin filter en el keyframe', () => {
    const css = read('../index.css');
    const keyframe = css.match(/@keyframes party-blink \{[^}]+\}[^}]+\}[^}]+\}/)?.[0] || '';
    expect(keyframe).toContain('transform: scale(1.15)');
    expect(keyframe).not.toContain('filter');
    expect(css).toContain('.party-pin { animation: party-blink 2s infinite ease-in-out; }');
  });

  it('los destellos siguen siendo 42 y titilando, sin box-shadow por estrella', () => {
    const html = renderToStaticMarkup(<TwinklingStars />);
    expect(html.split('class="twinkle-star"').length - 1).toBe(42);
    expect(html).toContain('@keyframes twinkleStar');
    expect(read('../components/ui/TwinklingStars.jsx')).not.toContain('box-shadow');
  });

  it('la mini-ruleta pausa fuera de vista y gira igual en pantalla', () => {
    const src = read('../components/home/MiniRouletteWheel.jsx');
    expect(src).toContain('useInViewport()');
    expect(src).toContain('mini-roulette-wheel-paused');
    expect(src).toContain('animation-play-state: paused');
    expect(src).toContain('animation: wheelspin 16s linear infinite');
    const html = renderToStaticMarkup(<MiniRouletteWheel />);
    expect(html).toContain('mini-roulette-wheel');
    expect((html.match(/<path /g) || []).length).toBe(8);
  });

  it('StoryStrip pausa fuera de pantalla y ya no va en el inicio global A', () => {
    const story = read('../components/home/StoryStrip.jsx');
    expect(story).toContain('dragX === null && inView');
    expect(story).toContain("animationPlayState: inView ? 'running' : 'paused'");
    const global = read('../views/GlobalHomeView.jsx');
    expect(global.split('<StoryStrip').length - 1).toBe(0);
  });

  it('blur imperceptible fuera: agenda y logo premium; sin badge de ranking (14 dic 2026)', () => {
    expect(read('../components/ReservationsAgenda.jsx')).not.toContain('backdropFilter');
    const card = read('../components/cards/BusinessCard.jsx');
    // Logo premium: la imagen cubre el círculo, el blur no se percibía.
    expect(card).not.toContain('backdropFilter: "blur(8px)"');
    // Badge/podio de ranking: fuera por completo (14 dic 2026),
    // tampoco queda su blur(10px).
    expect(card).not.toContain('backdropFilter: "blur(10px)"');
    // Cristal de la barra inferior intacto (decisión de Jonathan).
    expect(read('../components/BottomNav.jsx')).toContain('backdropFilter');
  });
});

describe('detalles chicos: esqueletos con una sola animación', () => {
  it('Skeleton se queda con la banda de luz y pierde el pulso de fondo', () => {
    const src = read('../components/ui/Skeleton.jsx');
    expect(src).not.toContain('skelPulse');
    const html = renderToStaticMarkup(<><Sk w={100} h={20} dark={false} /><CardSk dark /></>);
    expect(html).toContain('skel-shimmer');
    expect(html).not.toContain('skelPulse');
  });

  it('el menú en carga pulsa por grupo, no barra por barra', () => {
    const src = read('../components/store/MenuLoadingScreen.jsx');
    // Logo, nombre, grupo de categorías y grupo de sección: 4 pulsos
    // (+ las 2 definiciones del keyframe), no uno por barra.
    expect(src.split("animation: 'menuSkeletonPulse").length - 1).toBe(4);
    const html = renderToStaticMarkup(<MenuLoadingScreen />);
    expect(html).toContain('Cargando menú…');
    const section = renderToStaticMarkup(<MenuSectionSkeleton title="Tacos" />);
    expect(section).toContain('Tacos');
  });
});

describe('detalles chicos: trabajo que ya no corre de más', () => {
  it('StorePromotions sin promos que puedan activarse no arma el tick', () => {
    const src = read('../components/store/StorePromotions.jsx');
    expect(src).toContain('hasScheduledPromotion');
    expect(src).toContain('if(!hasScheduledPromotion) return undefined;');
    // Sin promos no se pinta nada, como antes.
    const html = renderToStaticMarkup(
      <StorePromotions products={[]} intent="delivery" timeZone="America/Mazatlan" T={{ text: '#111', sub: '#666' }} onSelect={() => {}} />,
    );
    expect(html).toBe('');
  });

  it('el splash sondea fino (100 ms) solo mientras está puesto y deja de sondear tras el error', () => {
    const src = read('../components/CityArrivalSplash.jsx');
    // 14 dic 2026 (cambio de ciudad pesado): el sondeo de 300 ms +
    // el timer de salida de 100 ms añadían hasta 400 ms de pantalla
    // negra con la ciudad ya lista. Sondeo de 100 ms acotado al
    // splash (máx. el tope de 3 s) y salida inmediata al cumplir.
    expect(src).toContain('setInterval(inspect, 100)');
    expect(src).not.toContain('setInterval(inspect, 300)');
    expect(src).toContain('if (error) return undefined;');
    // La regla de esperar a que cargue todo no se tocó.
    expect(src).toContain('shouldExitSplash({ready, error, visual, elapsedMs: elapsed})');
  });

  it('el parallax del hero se apaga cuando el hero sale de pantalla', () => {
    const hero = read('../components/home/HomeHero.jsx');
    expect(hero).toContain('new IntersectionObserver');
    expect(hero).toContain('if (!heroVisible || ticking) return;');
    expect(hero).toContain('observer?.disconnect()');
    // El efecto visible es el mismo: 22 px de retraso y desvanecido.
    expect(hero).toContain('progress * 22');
    expect(hero).toContain('1 - progress * 0.3');
  });

  it('el GPS global pausa en segundo plano y reanuda al volver', () => {
    const geo = read('../hooks/useGeolocation.js');
    expect(geo).toContain("document.addEventListener('visibilitychange', onVisibility)");
    expect(geo).toContain('stopWatch();');
    // Reanuda con permiso concedido; en web también si ya se
    // concedió antes (en iOS/WKWebView puede decir «prompt» al
    // volver de segundo plano, 11 dic 2026). Con plugin nativo el
    // watch solo arranca con el permiso del sistema concedido, sin
    // pedirlo al abrir (tanda C, 13 dic 2026).
    expect(geo).toContain("else if (!nativeGeolocationAvailable() && everGrantedRef.current) startWatching()");
    expect(geo).toContain('if (stopWatch || document.hidden) return;');
    // La puerta de 50 m sigue igual.
    expect(geo).toContain('const MIN_DISTANCE_M = 50;');
  });

  it('el arranque logueado carga en paralelo lo que no depende entre sí', () => {
    const app = read('../App.jsx');
    // 13 dic 2026 («tardó muchísimo»): la oleada sigue en paralelo
    // pero ya no se espera para terminar el arranque; solo el enlace
    // ?manage= la aguarda.
    expect(app).toContain('const userDataPromise = Promise.all([');
    expect(app).toContain('const myBizLoaded = initialManageParam.current');
    expect(app).toContain('loadProfileWithFixes()');
    expect(app).toContain('loadFavs(u.id)');
    expect(app).toContain('loadSavedEvents(u.id)');
    expect(app).toContain('loadMyBiz(u.id)');
    expect(app).toContain('dbService.getUserItineraries(u.id)');
    expect(app).not.toContain('await loadFavs(u.id);\n        await loadSavedEvents(u.id);');
    const favs = read('../hooks/useFavorites.js');
    expect(favs).toContain('const [r, c] = await Promise.all([');
  });
});
