import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const gmapSrc = readFileSync(new URL('../components/GMap.jsx', import.meta.url), 'utf8');
const compassSrc = readFileSync(new URL('../components/map/MapCompass.jsx', import.meta.url), 'utf8');

// 2 dic 2026 (Jonathan, caminando a Pastelería Esperanza
// Tlaquepaque, modo «A pie», ruta 682 m • 9 min): tres problemas de
// la navegación en la misma caminata — (1) huecos BLANCOS al tocar
// la brújula para recentrar; (2) el mapa NO GIRA para nada tras
// tocar la brújula (se queda en norte arriba); (3) la flecha azul
// de su ubicación se ve grande.

describe('navegación: el giro no se congela por el intervalo (TDZ)', () => {
  it('el intervalo del giro se crea ANTES del primer tick', () => {
    // Causa del punto 2 (una de ellas): el tick del giro llama a
    // clearInterval(id) al llegar al objetivo, y con el orden viejo
    // (tick() antes de crear el intervalo) ese primer tick síncrono
    // lanzaba ReferenceError («Cannot access id before
    // initialization») si el mapa ya estaba en el objetivo — p. ej.
    // con cada cambio pequeño de rumbo caminando recto, o con cada
    // cambio de rumbo en norte arriba — y el giro se quedaba
    // congelado sin intervalo que lo moviera.
    const start = gmapSrc.indexOf('Giro del mapa con el rumbo en navegación');
    const end = gmapSrc.indexOf('Al iniciar la navegación el seguimiento arranca', start);
    const effect = gmapSrc.slice(start, end);
    const createIdx = effect.indexOf('const id = setInterval(tick, 60);');
    const firstTickIdx = effect.indexOf('\n    tick();');
    expect(createIdx).toBeGreaterThan(-1);
    expect(firstTickIdx).toBeGreaterThan(-1);
    expect(createIdx).toBeLessThan(firstTickIdx);
    // Al llegar al objetivo el intervalo se sigue limpiando solo, y
    // la limpieza del efecto sigue existiendo.
    expect(effect).toContain('clearInterval(id);');
    expect(effect).toContain('return () => clearInterval(id);');
  });

  it('el giro sigue siendo solo vectorial, con el rumbo unificado', () => {
    expect(gmapSrc).toContain('if (!isVectorMap(map.current)) return;');
    expect(gmapSrc).toContain('(navNorthUp ? 0 : (Number.isFinite(navHeading)');
    expect(gmapSrc).toContain('smoothMapHeading(cur, target)');
    expect(gmapSrc).toContain('m.setHeading(next)');
    expect(gmapSrc).toContain('m.setHeading(target)');
  });
});

describe('navegación: la brújula alterna en cada tap', () => {
  it('cada tap recentra Y alterna girado/norte arriba, sin gate', () => {
    // Causa del punto 2 (la principal): el tap solo alternaba si el
    // mapa ya estaba centrado. Un segundo tap durante el giro o el
    // deslizamiento de la cámara no hacía nada y el mapa se quedaba
    // en norte arriba para el resto de la navegación. Ahora cada tap
    // alterna, como Google Maps: un tap norte arriba, otro tap vuelve
    // a seguir el rumbo.
    expect(gmapSrc).toContain('setNavNorthUp((v) => !v)');
    expect(gmapSrc).not.toContain('alreadyCentered');
    // El tap sigue recentrando a zoom 18 y reanudando el seguimiento.
    expect(gmapSrc).toContain('navFollowRef.current = true');
    expect(gmapSrc).toContain('map.current.setZoom(18)');
    // La brújula sigue mostrando en qué modo está.
    expect(compassSrc).toContain('const northUpActive = navMode && northUp');
    expect(compassSrc).toContain("northUpActive ? t('mapa_brujula_volver_giro'");
  });
});

describe('navegación: sin huecos blancos al recentrar ni al volver la conexión', () => {
  it('existe la recarga de mosaicos (resize + micro-desplazamiento)', () => {
    // Causa del punto 1: si un mosaico falló sin conexión o llegó
    // tarde, el renderizador no lo reintenta solo una vez la cámara
    // converge (el setCenter por frame del loop deja de mover el
    // mapa). El 'resize' obliga a re-evaluar el viewport y el
    // micro-desplazamiento del centro fuerza la re-petición de los
    // mosaicos que faltan.
    expect(gmapSrc).toContain('const refreshMapTiles = () => {');
    expect(gmapSrc).toContain("window.google?.maps?.event?.trigger(m, 'resize')");
    expect(gmapSrc).toContain('m.setCenter({ lat: center.lat() + 0.000001, lng: center.lng() })');
  });

  it('al volver la conexión se recargan los mosaicos solos', () => {
    // Sin esto, al recuperar la señal los huecos blancos se quedaban
    // hasta que la cámara se moviera de forma apreciable (Jonathan
    // salió «Sin conexión» a las 9:05).
    expect(gmapSrc).toContain("window.addEventListener('online', onOnline)");
    expect(gmapSrc).toContain("window.removeEventListener('online', onOnline)");
  });

  it('el tap en la brújula recarga los mosaicos tras el giro y el zoom', () => {
    // El giro expone zonas nuevas del mapa: si sus mosaicos fallan,
    // hay que pedirlos de nuevo en ese mismo tap, no esperar a que la
    // cámara se mueva.
    const start = gmapSrc.indexOf('const recenterOnUser = (opts) => {');
    const end = gmapSrc.indexOf('if (!ok) return (', start);
    const fn = gmapSrc.slice(start, end);
    expect(fn).toContain('refreshMapTiles();');
    expect(fn).toContain('map.current.setZoom(18)');
  });

  it('el ResizeObserver del contenedor sigue existiendo', () => {
    expect(gmapSrc).toContain('new ResizeObserver');
    // 13 dic 2026 (mapa en negro): al cambiar el tamaño ya no basta
    // el 'resize' suelto; se re-piden las teselas enteras con
    // refreshMapTiles (resize + micro-desplazamiento).
    expect(gmapSrc).toContain('rafId = requestAnimationFrame(() => { rafId = null; refreshMapTiles(); });');
  });
});

describe('navegación: la flecha azul un poco más chica', () => {
  it('el pin de navegación es más chico, sin tocar el resto', () => {
    // Antes: envoltura 48 px, círculo 44 px, flecha SVG 22 px.
    // Ahora: 40 px, 36 px y 18 px (un poco más chico, misma
    // proporción). El punto azul fuera de navegación no se toca.
    expect(gmapSrc).toContain("wrap.style.width = '40px'");
    expect(gmapSrc).toContain("wrap.style.height = '40px'");
    expect(gmapSrc).toContain("circle.style.width = '36px'");
    expect(gmapSrc).toContain("circle.style.height = '36px'");
    expect(gmapSrc).toContain("circle.style.border = '2.5px solid #fff'");
    expect(gmapSrc).toContain('<svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"');
    expect(gmapSrc).not.toContain("wrap.style.width = '48px'");
    expect(gmapSrc).not.toContain("circle.style.width = '44px'");
    expect(gmapSrc).not.toContain('<svg width="22" height="22" viewBox="0 0 24 24" fill="#fff"');
    // Sigue al 60% del alto, con su cono y su deslizamiento suave.
    expect(gmapSrc).toContain('navArrowOffsetPx(containerEl?.clientHeight)');
    expect(gmapSrc).toContain("title: 'Vas aquí'");
    expect(gmapSrc).toContain('rotate(${mapRotated ? 0 : heading}deg)');
    expect(compassSrc).toContain('width:96px;height:96px');
  });
});
