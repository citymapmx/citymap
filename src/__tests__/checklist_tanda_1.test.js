import fs from 'node:fs';
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { saveFavorite, removeFavorite } from '../hooks/useFavorites.js';
import { buildBusinessSearchFilters } from '../store/useDataStore.js';
import { galleryWithoutCover } from '../lib/experienceGallery.js';
import { updateMetroZones, METRO_ZONES } from '../lib/utils.js';

// ── Tanda 1 de la checklist (4 dic 2026): 13 arreglos de código ──
// PERFIL-E1 (Top 10 #1), DATOS-T-1 (Top 10 #9), INICIO-E1, INICIO-E3,
// INICIO-E5, INICIO-E6, PERFIL-E4, INICIO-R1 + INICIO-R9, INICIO-R10,
// INICIO-R11, MAPA-R14, MAPA-R15 (5 más elegidos por Jonathan 20:33).
// DATOS-N-3 (contenido) no va en esta PR.

const readSource = (rel) =>
  fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('PERFIL-E1: el favorito solo se confirma si la fila quedó', () => {
  const fakeSb = ({ postResult, getResult = [], postThrows = false } = {}) => ({
    post: async () => {
      if (postThrows) throw new Error('boom');
      return postResult;
    },
    get: async () => getResult,
    delWhere2: async () => true,
  });

  it('saveFavorite: ok cuando el POST devuelve la fila', async () => {
    const res = await saveFavorite(fakeSb({ postResult: [{ biz_id: 'b1' }] }), 'u1', 'b1');
    expect(res.ok).toBe(true);
  });

  it('saveFavorite: NO ok cuando el POST devuelve [] y la relectura no ve la fila (RLS)', async () => {
    const res = await saveFavorite(fakeSb({ postResult: [], getResult: [] }), 'u1', 'b1');
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('sin-cambios');
  });

  it('saveFavorite: ok si la representación vino vacía pero la relectura sí ve la fila', async () => {
    const res = await saveFavorite(fakeSb({ postResult: [], getResult: [{ biz_id: 'b1' }] }), 'u1', 'b1');
    expect(res.ok).toBe(true);
  });

  it('saveFavorite: NO ok cuando el POST lanza', async () => {
    const res = await saveFavorite(fakeSb({ postThrows: true }), 'u1', 'b1');
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('error');
  });

  it('removeFavorite: ok cuando la relectura ya no ve la fila', async () => {
    const res = await removeFavorite(fakeSb({ getResult: [] }), 'u1', 'b1');
    expect(res.ok).toBe(true);
  });

  it('removeFavorite: NO ok cuando la fila sigue tras el DELETE', async () => {
    const res = await removeFavorite(fakeSb({ getResult: [{ biz_id: 'b1' }] }), 'u1', 'b1');
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('sin-cambios');
  });

  it('toggleFav confirma solo tras la verificación, sin efectos dentro del actualizador', () => {
    const favJs = readSource('../hooks/useFavorites.js');
    expect(favJs).toContain('const res = await saveFavorite(sb, user.id, id);');
    expect(favJs).toContain('const res = await removeFavorite(sb, user.id, id);');
    expect(favJs).toContain('if (res.ok) {');
    expect(favJs).toContain('toast$("No se pudo guardar en favoritos")');
    expect(favJs).toContain('toast$("No se pudo eliminar de favoritos")');
    // Sin POST/DELETE directo en el hook: todo pasa por los helpers
    // verificados (el POST directo con .catch(()=>{}) era el bug).
    expect(favJs).not.toContain('sb.post("favorites"');
    expect(favJs).not.toContain('sb.delWhere2("favorites"');
    expect(favJs).not.toMatch(/setFavIds\(prevFavIds => \{[\s\S]*?sb\.(post|delWhere2)/);
  });
});

describe('DATOS-T-1: precio de tour con moneda y formato en tarjeta y muro', () => {
  it('la tarjeta de Revista usa tourPriceLabel (moneda según ciudad + miles) y muestra el precio', () => {
    const tripsJs = readSource('../components/TripsView.jsx');
    expect(tripsJs).toContain('tourPriceLabel, hasTourBooking');
    expect(tripsJs).toContain('const priceLabel = tourPriceLabel(exp, lang, currency);');
    expect(tripsJs).toContain('const showPrice = exp.price > 0 || hasTourBooking(exp);');
    expect(tripsJs).toContain('t("revista_precio_no_publicado", "Precio no publicado")');
    expect(tripsJs).not.toContain('`$${exp.price} ${currency}`');
    expect(tripsJs).not.toContain('const priceFormatted');
  });

  it('el muro usa tourPriceLabel también en Guías y artículos, con fallback', () => {
    const muroJs = readSource('../views/GlobalHomeView.jsx');
    expect(muroJs).toContain('const price = tourPriceLabel(exp, lang, currencyForCountryCode(');
    expect(muroJs).toContain('t("home_precio_no_publicado", "Precio no publicado")');
    expect(muroJs).not.toContain('`$${exp.price} ${currencyForCountryCode(');
  });

  it('la ficha ya mostraba el precio con formato y moneda (no se toca)', () => {
    const viewerJs = readSource('../components/ExperienceViewer.jsx');
    expect(viewerJs).toContain("formatPriceAmount(exp.price, curr, 'en')");
  });
});

describe('INICIO-E1: el contador usa el total real, no la página', () => {
  it('buildBusinessSearchFilters construye los mismos filtros que fetchMoreBiz', () => {
    const f = buildBusinessSearchFilters({ targetCity: 'guadalajara', query: 'tacos', category: 'todas' });
    expect(f).toContain('status=eq.approved');
    expect(f).toContain('city_slug=eq.guadalajara');
    expect(f).toContain('name.ilike.');
    expect(f).toContain('description.ilike.');
    const cat = buildBusinessSearchFilters({ targetCity: 'guadalajara', query: '', category: 'restaurantes' });
    expect(cat).toContain('category=ilike.*restaurantes*');
    expect(cat).not.toContain('or=');
    // «Buscar tacos» busca solo «tacos» (igual que fetchMoreBiz).
    const buscar = buildBusinessSearchFilters({ targetCity: 'tepic', query: 'Buscar tacos', category: 'todas' });
    expect(buscar).toContain('tacos');
    expect(buscar).not.toContain('Buscar');
  });

  it('el store expone countFilteredBiz y App lo cablea al contexto', () => {
    const storeJs = readSource('../store/useDataStore.js');
    expect(storeJs).toContain('countFilteredBiz: async');
    expect(storeJs).toContain('sb.count("businesses"');
    const appJs = readSource('../App.jsx');
    expect(appJs).toContain('countFilteredBiz: s.countFilteredBiz');
    expect(appJs).toContain('businessTotalCount');
    expect(appJs).toContain('businessQuery.total ?? null');
  });

  it('HomeView cuenta el total del servidor y no displayList.length', () => {
    const homeJs = readSource('../views/HomeView.jsx');
    expect(homeJs).toContain('const totalResults = (businessTotalCount ?? displayList.length) + matchingEvents.length;');
    expect(homeJs).toContain('{totalResults} {totalResults === 1 ?');
    expect(homeJs).not.toContain('{displayList.length + matchingEvents.length}');
  });
});

describe('INICIO-E3: la búsqueda de Revista por cuerpo trae las descripciones', () => {
  it('las descripciones se piden bajo demanda al abrir Revista, no en el arranque', () => {
    // 13 dic 2026: fuera de EXPERIENCES_SELECT (131 de 142 KB gzip
    // en Guadalajara, sin uso en el inicio); TripsView las carga con
    // loadExperienceDescriptions y la búsqueda por cuerpo sigue.
    const storeJs = readSource('../store/useDataStore.js');
    expect(storeJs).toContain('?select=id,description,description_en&id=in.(');
    const select = storeJs.match(/const EXPERIENCES_SELECT = "([^"]+)";/)?.[1] || '';
    expect(select).not.toContain('description');
    const trips = readSource('../components/TripsView.jsx');
    expect(trips).toContain('loadExperienceDescriptions()');
  });

  it('el buscador de Revista existe y alimenta searchQ (antes el estado no lo tocaba ningún input)', () => {
    const trips = readSource('../components/TripsView.jsx');
    expect(trips).toContain('value={searchQ}');
    expect(trips).toContain('onChange={e => setSearchQ(e.target.value)}');
    expect(trips).toContain('aria-label={t("revista_buscar", "Buscar en Revista")}');
    const filter = trips.slice(trips.indexOf('if (searchQ) {'), trips.indexOf('if (searchQ) {') + 600);
    expect(filter).toContain('p.description');
    expect(filter).toContain('p.description_en');
  });
});

describe('INICIO-E5: gallery con objetos {url} se normaliza a strings', () => {
  it('galleryWithoutCover normaliza objetos y compara por URL', () => {
    expect(galleryWithoutCover([{ url: 'a.jpg' }, { url: 'b.jpg' }, { url: 'a.jpg' }]))
      .toEqual(['b.jpg']);
    expect(galleryWithoutCover(['a.jpg', { url: 'b.jpg' }, null, undefined]))
      .toEqual(['b.jpg']);
    expect(galleryWithoutCover([])).toEqual([]);
    expect(galleryWithoutCover(null)).toEqual([]);
  });

  it('la tarjeta y la ficha normalizan la galería antes de pintar', () => {
    const tripsJs = readSource('../components/TripsView.jsx');
    expect(tripsJs).toContain(".map(p => typeof p === 'string' ? p : p?.url).filter(Boolean)");
    const viewerJs = readSource('../components/ExperienceViewer.jsx');
    expect(viewerJs).toContain(".map(g => typeof g === 'string' ? g : g?.url).filter(Boolean)");
  });
});

describe('INICIO-E6: la categoría tiene su SEO propio y su canónica con /c/', () => {
  it('useAppSEO pone la canónica de categoría con /c/', () => {
    const seoJs = readSource('../hooks/useAppSEO.js');
    expect(seoJs).toContain('"/c/" + activeCat');
  });

  it('HomeView ya no calcula título/descripción/canónica sin usar', () => {
    const homeJs = readSource('../views/HomeView.jsx');
    expect(homeJs).not.toContain('let currentTitle');
    expect(homeJs).not.toContain('let currentDesc');
    expect(homeJs).not.toContain('const canonicalUrl = `https://citymap.mx/${activeCity}`');
  });
});

describe('PERFIL-E4: «Cómo llegar» usa la regla de goDir, nunca undefined,undefined', () => {
  it('BusinessCard abre googleMapsDirectionsUrl en los dos botones', () => {
    const cardJs = readSource('../components/cards/BusinessCard.jsx');
    expect(cardJs).toContain('googleMapsDirectionsUrl } from "../../lib/utils.js"');
    expect(cardJs.match(/const dirUrl = googleMapsDirectionsUrl\(b\);/g)).toHaveLength(2);
    expect(cardJs).toContain("if (dirUrl) window.open(dirUrl, '_blank');");
    expect(cardJs).not.toContain('destination=${b.lat},${b.lng}');
  });
});

describe('INICIO-R1: fuera el intervalo muerto de 5 s del inicio', () => {
  it('HomeView no tiene setInterval ni placeholders muertos', () => {
    const homeJs = readSource('../views/HomeView.jsx');
    expect(homeJs).not.toContain('setInterval');
    expect(homeJs).not.toContain('phIdx');
    expect(homeJs).not.toContain('localizedPlaceholders');
    expect(homeJs).not.toContain('placeholdersKeys');
  });

  it('HomeHero ya no recibe localizedPlaceholders ni phIdx', () => {
    const heroJs = readSource('../components/home/HomeHero.jsx');
    expect(heroJs).not.toContain('localizedPlaceholders');
    expect(heroJs).not.toContain('phIdx');
  });
});

describe('INICIO-R9: el brillo se pausa cuando el carrusel no se ve (el look no cambia)', () => {
  it('EventPeekCarousel observa su visibilidad y pausa con .card-shine-paused', () => {
    const peek = readSource('../components/home/EventPeekCarousel.jsx');
    expect(peek).toContain('IntersectionObserver');
    expect(peek).toContain('card-shine-paused');
    expect(peek).toContain('isIntersecting');
    expect(peek).toContain('<section ref={sectionRef}');
    // Sin observer (navegador viejo) el brillo sigue como antes.
    expect(peek).toContain("typeof IntersectionObserver === 'undefined'");
  });

  it('App.jsx pausa el barrido con animation-play-state, sin tocar su duración ni su look', () => {
    const app = readSource('../App.jsx');
    expect(app).toContain('.card-shine-paused .card-shine::after, .card-shine.card-shine-paused::after { animation-play-state: paused; }');
    expect(app).toContain('cardShineSweep 7.5s ease-in-out infinite');
  });
});

describe('INICIO-R10: el <style> de la aurora ya no lleva el comentario literal', () => {
  it('el comentario del flujo ondulante vive fuera del <style>, como comentario JSX', () => {
    const src = readSource('../components/ui/CosmicBackground.jsx');
    expect(src).toContain('{/* Flujo ondulante como aurora de verdad:');
    // El <style> arranca directo con los keyframes: nada de `{/*` dentro.
    expect(src).toContain('<style>{`\n          @keyframes auroraDrift {');
    const styleStart = src.indexOf('<style>{`');
    const styleEnd = src.indexOf('`}', styleStart);
    const styleBody = src.slice(styleStart, styleEnd);
    expect(styleBody).not.toContain('{/*');
    expect(styleBody).toContain('@keyframes auroraDrift');
  });

  it('la aurora no se toca: mismos keyframes, duraciones y alfas', () => {
    const src = readSource('../components/ui/CosmicBackground.jsx');
    expect(src).toContain('@keyframes auroraDrift');
    expect(src).toContain('@keyframes auroraDriftAlt');
    expect(src).toContain('rgba(134,239,172,0.55)');
  });
});

describe('INICIO-R11: «Inicio» ya no queda activo en /negocios, /tours ni el resto', () => {
  it('la exclusión de BottomNav incluye las 8 rutas del hallazgo', () => {
    const nav = readSource('../components/BottomNav.jsx');
    for (const p of ['/negocios', '/tours', '/planes', '/login', '/scan', '/lealtad', '/user_notifs', '/admin_notifs']) {
      expect(nav).toContain(`!p.startsWith("${p}")`);
    }
  });

  it('la rama muerta de wallet desapareció y el badge se anuncia', () => {
    const nav = readSource('../components/BottomNav.jsx');
    expect(nav).not.toContain('n.id === "wallet"');
    expect(nav).toContain('role="status"');
    expect(nav).toContain('notificaciones sin leer');
  });
});

describe('MAPA-R14: el fallback de zona metropolitana enlaza San Pedro y Bahía', () => {
  let snapshot;
  beforeEach(() => {
    snapshot = { ...METRO_ZONES };
  });
  afterEach(() => {
    Object.keys(METRO_ZONES).forEach((k) => delete METRO_ZONES[k]);
    Object.assign(METRO_ZONES, snapshot);
  });

  it('San Pedro Garza García (state sin ;) queda enlazado a Monterrey en ambos sentidos', () => {
    updateMetroZones([
      { slug: 'san-pedro-garza-garcia', state: 'Nuevo León ', lat: null, lng: null },
      { slug: 'monterrey', state: 'Nuevo León', lat: 25.6866, lng: -100.3161 },
    ]);
    expect(METRO_ZONES['san-pedro-garza-garcia']).toContain('monterrey');
    expect(METRO_ZONES['monterrey']).toContain('san-pedro-garza-garcia');
  });

  it('Bahía de Banderas queda enlazada a Puerto Vallarta', () => {
    updateMetroZones([
      { slug: 'bahia-de-banderas', state: 'Nayarit', lat: 20.72, lng: -105.29 },
      { slug: 'puerto-vallarta', state: 'Jalisco', lat: 20.6534, lng: -105.2253 },
    ]);
    expect(METRO_ZONES['bahia-de-banderas']).toContain('puerto-vallarta');
    expect(METRO_ZONES['puerto-vallarta']).toContain('bahia-de-banderas');
  });

  it('el dato manda sobre el fallback: si el state trae ;, ese enlace gana', () => {
    updateMetroZones([
      { slug: 'san-pedro-garza-garcia', state: 'Nuevo León;guadalajara', lat: null, lng: null },
      { slug: 'guadalajara', state: 'Jalisco', lat: 20.6597, lng: -103.3496 },
    ]);
    expect(METRO_ZONES['san-pedro-garza-garcia']).toContain('guadalajara');
    expect(METRO_ZONES['san-pedro-garza-garcia']).not.toContain('monterrey');
  });

  it('una ciudad sin enlace sigue sin zona', () => {
    updateMetroZones([{ slug: 'madrid', state: 'Madrid', lat: 40.4168, lng: -3.7038 }]);
    expect(METRO_ZONES['madrid']).toBeUndefined();
  });
});

describe('MAPA-R15: la maniobra en negocio/evento va sin margen negativo', () => {
  it('hay dos variantes con el mismo contenido: con sangrado y sin margen', () => {
    const map = readSource('../views/MapView.jsx');
    // En Transporte la sección de Auto no se monta (la lleva la
    // barra de tramos, transitManeuverSection); en los demás modos
    // es la de siempre.
    expect(map).toContain('const navManeuverSection = navActive && routeMode !== "TRANSIT" && maneuverStep && maneuverSplit');
    expect(map).toContain('const navManeuverSectionInset = navActive && routeMode !== "TRANSIT" && maneuverStep && maneuverSplit');
    expect(map).toContain('style={{ background: "#1877F2", margin: "0 -14px -6px"');
    expect(map).toContain('style={{ background: "#1877F2", margin: "0", padding: "12px 14px"');
    expect(map).toContain('const navManeuverInner = (maneuverStep && maneuverSplit) ? (<>');
  });

  it('las dos variantes se montan: 2 con sangrado (servicio/compacta) y 2 sin margen (evento/negocio)', () => {
    const map = readSource('../views/MapView.jsx');
    expect((map.match(/\{navManeuverSection\}/g) || []).length).toBe(2);
    expect((map.match(/\{navManeuverSectionInset\}/g) || []).length).toBe(2);
  });
});
