import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { keepAliveSettled } from '../lib/homeKeepAlive.js';
import {
  stabilizeByIds,
  stabilizeAntojoGroups,
  snapshotAntojoGroups,
} from '../lib/stableSectionList.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// 14 dic 2026 (Jonathan: «¿Por qué hay secciones que parpadean?»).
// Tres causas con evidencia en el código, ninguna es la aurora ni el
// cristal (viven fuera del keep-alive y solo pausan):
// 1) Keep-alive con display:none: un subárbol sin caja cancela sus
//    animaciones CSS y al volver la entrada finita arranca de cero
//    (título desenfocado, degradado de la ciudad, subtítulo que sube).
// 2) Pool de respaldo -> ciudad completa: la lista por horario y
//    antojos pintan con 20 pines y al llegar cityPins la membresía
//    del corte (8 / top 6) cambia y las tarjetas se intercambian.
// 3) Remontajes: Reveal volvía a opacidad 0 (Virtuoso recicla filas)
//    y OptimizedImage arrancaba invisible aunque la foto ya estuviera
//    en caché, apareciendo de golpe (su transición se quitaba en el
//    mismo render en que la opacidad pasaba a 1: el fundido no corría).

describe('keep-alive asentado: la entrada no se repite al volver', () => {
  it('primera visita visible: aún no asentada (la entrada se ve una vez)', () => {
    expect(keepAliveSettled(false, { mounted: true, visible: true })).toBe(false);
  });

  it('al ocultarse una vez queda asentada, y ya no se desasienta', () => {
    expect(keepAliveSettled(false, { mounted: true, visible: false })).toBe(true);
    expect(keepAliveSettled(true, { mounted: true, visible: true })).toBe(true);
  });

  it('sin montar (enlace frío) no se asienta nada', () => {
    expect(keepAliveSettled(false, { mounted: false, visible: false })).toBe(false);
  });

  it('cableado: el router marca las tres secciones keep-alive', () => {
    const router = read('../router/AppRouter.jsx');
    expect(router).toContain("import { homeKeepAliveState, keepAliveSettled } from '../lib/homeKeepAlive.js';");
    expect(router).toContain("className={homeSettled ? 'keepalive-settled' : undefined}");
    expect(router).toContain("className={eventsSettled ? 'keepalive-settled' : undefined}");
    expect(router).toContain("revistaSettled ? 'keepalive-settled' : null");
    // El ocultado sigue siendo display:none (keep-alive intacto).
    expect(router).toContain("display: homeKeepAlive.visible ? undefined : 'none'");
    expect(router).toContain("display: eventsKeepAlive.visible ? undefined : 'none'");
  });

  it('el CSS apaga solo la entrada finita ya vista, no lo vivo', () => {
    const css = read('../index.css');
    const rule = css.slice(css.indexOf('.keepalive-settled .text-focus-in'));
    expect(rule).toContain('.keepalive-settled .animated-city');
    expect(rule).toContain('.keepalive-settled .exp-city-anim');
    expect(rule).toContain('.keepalive-settled .exp-subtitle-anim');
    expect(rule).toContain('animation: none !important;');
    // Aurora, brillo y lotes transitorios no se apagan.
    const settledBlock = rule.slice(0, rule.indexOf('}'));
    expect(settledBlock).not.toContain('aurora');
    expect(settledBlock).not.toContain('card-shine');
    expect(settledBlock).not.toContain('cascade-in');
    expect(settledBlock).not.toContain('load-more-in');
  });
});

describe('listas estables al crecer el pool (respaldo -> ciudad completa)', () => {
  const biz = (id, extra = {}) => ({ id, ...extra });

  it('lo ya pintado se queda aunque entren negocios nuevos al corte', () => {
    const painted = ['a', 'b', 'c'];
    // El pool completo reordena por semilla: x/y quedarían antes.
    const fullPool = [biz('x'), biz('a'), biz('y'), biz('b'), biz('c'), biz('z')];
    expect(stabilizeByIds(painted, fullPool, 3).map((b) => b.id)).toEqual(['a', 'b', 'c']);
  });

  it('si algo pintado ya no está (cerró), el hueco se rellena en orden', () => {
    const fullPool = [biz('x'), biz('a'), biz('c'), biz('z')];
    expect(stabilizeByIds(['a', 'b', 'c'], fullPool, 3).map((b) => b.id)).toEqual(['a', 'c', 'x']);
  });

  it('usa los objetos frescos del pool nuevo, no los viejos', () => {
    const fresh = biz('a', { rating: 5 });
    expect(stabilizeByIds(['a'], [fresh, biz('b')], 2)[0]).toBe(fresh);
  });

  it('sin nada pintado devuelve el corte tal cual (primera pintura)', () => {
    expect(stabilizeByIds([], [biz('a'), biz('b'), biz('c')], 2).map((b) => b.id)).toEqual(['a', 'b']);
    expect(stabilizeByIds(null, [], 8)).toEqual([]);
  });

  it('antojos: grupos y lugares pintados se quedan; lo nuevo va detrás', () => {
    const painted = snapshotAntojoGroups([
      { id: 'tacos', places: [biz('t1'), biz('t2')] },
      { id: 'sushi', places: [biz('s1')] },
    ]);
    const full = [
      { id: 'pizza', places: [biz('p1')] },
      { id: 'sushi', places: [biz('s9'), biz('s1')] },
      { id: 'tacos', places: [biz('t9'), biz('t2'), biz('t1')] },
    ];
    const out = stabilizeAntojoGroups(painted, full);
    expect(out.map((g) => g.id)).toEqual(['tacos', 'sushi', 'pizza']);
    expect(out[0].places.map((b) => b.id)).toEqual(['t1', 't2', 't9']);
    expect(out[1].places.map((b) => b.id)).toEqual(['s1', 's9']);
  });

  it('cableado: HomeView estabiliza horario y antojos y registra lo pintado', () => {
    const home = read('../views/HomeView.jsx');
    expect(home).toContain("from \"../lib/stableSectionList.js\"");
    expect(home).toContain('stabilizeByIds(');
    expect(home).toContain('stabilizeAntojoGroups(');
    expect(home).toContain('stableTimeRef.current = {');
    expect(home).toContain('stableAntojosRef.current = { key: activeCity, value: snapshotAntojoGroups(antojosGroups) };');
  });
});

describe('remontajes sin parpadeo: Reveal y fotos en caché', () => {
  it('Reveal recuerda lo ya revelado por revealKey', () => {
    const reveal = read('../components/ui/Reveal.jsx');
    expect(reveal).toContain('revealKey = null');
    expect(reveal).toContain('revealedKeys.has(revealKey)');
    expect(reveal).toContain('rememberRevealed(revealKey)');
    const card = read('../components/cards/BusinessCard.jsx');
    expect(card).toContain('<Reveal fadeOnly revealKey={`${variant}:${b.id}`} instant={revealInstant}>');
  });

  it('OptimizedImage pinta directo si la foto ya está completa en caché', () => {
    const img = read('../components/ui/OptimizedImage.jsx');
    expect(img).toContain('node.complete && node.naturalWidth > 0');
    expect(img).toContain('setInstantSrc(optimizedSrc)');
    // El fundido de la foto nueva sí corre: la transición no se quita
    // al cargar, solo cuando ya estaba en caché o es prioritaria.
    expect(img).toContain('transition: (priority || instant) ? "none" : "opacity 0.2s ease-out"');
    expect(img).not.toContain('transition: (priority || loaded)');
  });

  it('«Los más guardados» se reordena deslizándose (FLIP), como valorados', () => {
    const grids = read('../components/home/HomeTopGrids.jsx');
    expect(grids).toContain('const registerFavs = useFlipList(visibleFavs.map(b => b.id).join(\',\'));');
    expect(grids).toContain('registerFavs(b.id)(el)');
    expect(grids).toContain('registerRated(b.id)(el)');
  });
});

describe('superficies de las capturas: ficha de evento, menú y categoría', () => {
  it('categoría (Restaurantes): la cascada no suma el fundido Reveal encima', () => {
    const home = read('../views/HomeView.jsx');
    // Las 6 tarjetas de búsqueda/categoría pasan revealInstant en el lote inicial.
    expect(home.match(/revealInstant=\{isInitialBatch\}/g)).toHaveLength(6);
    const reveal = read('../components/ui/Reveal.jsx');
    expect(reveal).toContain('instant = false');
    expect(reveal).toContain('() => instant || prefersReducedMotion()');
    const grids = read('../components/home/HomeTopGrids.jsx');
    expect(grids.match(/revealInstant=\{cascadeActive && index < 5\}/g)).toHaveLength(2);
  });

  it('ficha de evento: póster en caché sin caja gris y detalle que se funde', () => {
    const poster = read('../components/detail/EventPoster.jsx');
    expect(poster).toContain('node.complete && node.naturalWidth > 0');
    expect(poster).toContain("transition: 'opacity 250ms ease'");
    const modal = read('../components/modals/EventDetailModal.jsx');
    // La tarjeta ya nace unificada: al llegar la música no cambian
    // esquinas ni margen (antes unified esperaba a musicTracks).
    expect(modal).toContain('unified={Boolean(musicQuery)}');
    expect(modal).not.toContain('unified={Boolean(musicQuery && musicTracks)}');
  });

  it('menú: en página las secciones no re-animan de esqueleto a lista', () => {
    const store = read('../components/store/BusinessStore.jsx');
    expect(store).toContain("initial={inline ? false : { opacity: 0, y: 20 }}");
    const promos = read('../components/store/StorePromotions.jsx');
    expect(promos).toContain('menuPromoIn');
  });
});

describe('mapa y sus botones sin parpadeo (14 dic 2026)', () => {
  const router = read('../router/AppRouter.jsx');
  const mapView = read('../views/MapView.jsx');
  const gmap = read('../components/GMap.jsx');
  const compass = read('../components/map/MapCompass.jsx');

  it('el mapa es keep-alive: montado una vez, oculto con display:none y asentado', () => {
    expect(router).toContain("const isMapPath = contentLocation.pathname === '/mapa'");
    expect(router).toContain('const [mapMounted, setMapMounted] = useState(isMapPath);');
    expect(router).toContain("display: isMapPath ? undefined : 'none'");
    expect(router).toContain('mapSettled');
    expect(router).toContain('<Route path="/mapa" element={null} />');
  });

  it('en fondo se pausan GPS de navegación, brújula y voz; al volver se reanudan', () => {
    expect(mapView).toContain('export default function MapView({ isBackground = false })');
    expect(mapView).toContain('if (!navActive || isBackground) return;');
    expect(mapView).toContain('}, [navActive, navLowAccuracy, isBackground]);');
    expect(mapView).toContain('}, [navActive, isBackground]);');
    expect(mapView).toContain('if (!navActive || !navVoiceOn || isBackground) {');
  });

  it('logo premium en caché pinta sin spinner; botones con capa propia y deslizamiento', () => {
    expect(gmap).toContain('if (img.complete && img.naturalWidth > 0) {');
    // 14 dic 2026 (parpadeo al pin): el deslizamiento va por
    // transform, no animando bottom (layout + sombra por frame).
    expect(gmap).toContain('transition: "transform 0.3s ease"');
    expect(gmap).not.toContain('transition: "bottom 0.3s ease"');
    expect(gmap).toContain('willChange: "transform"');
    expect(compass).toContain("willChange: 'transform', transition: 'transform 0.3s ease'");
    // Botón ampliar del mapa: por transform en el envoltorio, no
    // animando top (14 dic 2026, auditoría de parpadeos).
    expect(mapView).not.toContain('transition: "top 0.3s ease"');
    expect(mapView).toContain('transform: mapFullScreen ? `translateY(env(safe-area-inset-top, 0px))` : "translateY(0)"');
  });
});
