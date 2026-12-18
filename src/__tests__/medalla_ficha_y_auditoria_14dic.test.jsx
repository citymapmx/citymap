import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildMapStyles } from '../lib/mapStyles.js';
import { walkingRoutePath, routePolylineOptions } from '../lib/route.js';
import { resolveCityHeroImage } from '../lib/cityHeroImages.js';

// ── Medalla fuera de la ficha + auditoría de lo de hoy (14 dic 2026,
// Jonathan: la medalla de plata junto a «Denny's» en la ficha, y
// «¿se nos pasó otra cosa?» sobre las PRs #740–#748) ──
// La #744 quitó la medalla de las listas Top del inicio, pero la
// ficha seguía pintando el nivel (getBizTier: bronce/plata/oro/
// platino) junto al nombre, y BusinessCard featured conservaba el
// podio con número de puesto (prop `rank`, ya nadie la pasaba).
// Auditoría del resto de hoy, con lo que faltaba arreglado aquí:
// - Barras en imágenes: Sorpréndeme (evento), hero de Revista y
//   miniatura del producto en ProductModal iban en contain (barras);
//   ahora cover, como la tarjeta del pin de la #748. Los contain que
//   quedan son logos/escudos/QR/iconos, galería completa, póster
//   libre de compartir y la vista previa del Admin (intencionales).
// - Compartir: la #747 arregló la hoja del evento deportivo; las de
//   negocio (ficha), artículo (Revista) y centro del dueño seguían
//   con React.lazy sin preload y dos sin boundary local.
// - Mapa claro/oscuro: el principal ya nacía por tema (#744); el
//   selector de ubicación (MapPicker) nacía siempre claro.
// - Parpadeos: el botón ampliar del mapa animaba `top`; los modales
//   de intención (ficha) y lealtad llevaban blur de pantalla
//   completa, el patrón quitado el 11 dic y en la #747.
// Lo verificado bien y sin tocar: rutas (bolitas sobre la geometría
// de pasos, demás modos con la línea del DirectionsRenderer),
// caché de foto de ciudad (sin snapshot, solo bg_image), aviso de
// conexión (dbError solo si todo falla, #742) y keep-alive con
// asentado de secciones (#743).

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.join(here, rel), 'utf8');

function sourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full);
    return /\.(jsx?|css)$/.test(entry.name) ? [full] : [];
  });
}

describe('medalla de ranking/nivel: fuera de todas las superficies', () => {
  it('ningún emoji de medalla se pinta en src (solo queda el cálculo en el lib)', () => {
    const offenders = [];
    for (const file of sourceFiles(path.join(here, '..'))) {
      const rel = path.relative(path.join(here, '..'), file);
      if (rel === 'lib/gamification.js') continue; // cálculo guardado, sin render
      const src = fs.readFileSync(file, 'utf8');
      for (const medal of ['\u{1F947}', '\u{1F948}', '\u{1F949}', '\u{1F48E}']) {
        if (src.includes(medal)) offenders.push(`${rel}: ${medal}`);
      }
      if (src.includes('tier.icon') || src.includes('getBizTier')) offenders.push(`${rel}: tier`);
    }
    expect(offenders).toEqual([]);
  });

  it('la ficha ya no pinta nivel junto al nombre; verificado y rating intactos', () => {
    const detail = read('../views/DetailView.jsx');
    expect(detail).not.toContain('gamification');
    expect(detail).toContain('<VerifiedBadge size={22}');
    expect(detail).toContain('displayRating(business, googleRatings, bizReviews)');
    expect(detail).toContain('<SaveHeartButton');
  });

  it('BusinessCard featured sin podio ni prop rank; logo a la izquierda y verificado intactos', () => {
    const card = read('../components/cards/BusinessCard.jsx');
    expect(card).not.toContain('Podium');
    expect(card).not.toMatch(/\brank\b/);
    expect(card).toContain('top: 12, left: 12, width: 76, height: 76');
    expect(card).toContain('<VerifiedBadge size={18}');
    const grids = read('../components/home/HomeTopGrids.jsx');
    expect(grids).not.toContain('index + 1');
  });
});

describe('barras en imágenes: cover en tarjetas/fichas que faltaban', () => {
  it('Sorpréndeme, hero de Revista y producto del menú rellenan sin barras', () => {
    const surprise = read('../components/SurpriseModal.jsx');
    expect(surprise).toContain("objectFit: 'cover'");
    expect(surprise).not.toContain("'contain'");
    const viewer = read('../components/ExperienceViewer.jsx');
    // El hero (coverUrl) en cover; el contain que queda es el icono estrella.
    expect(viewer).toContain('objectFit: "cover",');
    expect(viewer).not.toMatch(/maxHeight: "75vh",\s*objectFit: "contain"/);
    const product = read('../components/store/ProductModal.jsx');
    expect(product).toContain("objectFit: 'cover'");
    expect(product).not.toContain("objectFit: 'contain'");
  });

  it('la tarjeta del pin sigue en cover (evento 4:3 y negocio 16:10, #748)', () => {
    const mapView = read('../views/MapView.jsx');
    expect(mapView).toContain('aspectRatio: "4 / 3"');
    expect(mapView).toContain('aspectRatio: "16 / 10"');
    expect(mapView).not.toContain('objectFit: "contain", background: "#111"');
  });
});

describe('compartir: todas las hojas con lazyWithTimeout, boundary y preload', () => {
  it('negocio (ficha), artículo (Revista), centro del dueño y evento', () => {
    const detail = read('../views/DetailView.jsx');
    expect(detail).toContain("const ShareCardSheet = lazyWithTimeout(() => import('../components/ShareCardSheet.jsx'));");
    expect(detail).toContain('ShareCardSheet.preload();');
    expect(detail).toContain('<ErrorBoundary autoRetry={false}>');

    const viewer = read('../components/ExperienceViewer.jsx');
    expect(viewer).toContain("const ExperienceShareCardSheet = lazyWithTimeout(() => import('./ExperienceShareCardSheet.jsx'));");
    expect(viewer).toContain('ExperienceShareCardSheet.preload()');
    expect(viewer).toContain('<ErrorBoundary autoRetry={false}>');

    const hub = read('../components/BizShareHub.jsx');
    expect(hub).toContain("const ShareCardSheet = lazyWithTimeout(() => import('./ShareCardSheet.jsx'));");
    expect(hub).toContain('ShareCardSheet.preload()');
    expect(hub).toContain('<ErrorBoundary autoRetry={false}>');
    expect(hub).not.toContain('lazy(() => import');

    const modal = read('../components/modals/EventDetailModal.jsx');
    expect(modal).toContain("const EventShareCardSheet = lazyWithTimeout(() => import('../EventShareCardSheet.jsx'));");
  });

  it('ninguna hoja Compartir lleva blur de pantalla completa (ni -webkit-)', () => {
    for (const rel of [
      '../components/EventShareCardSheet.jsx',
      '../components/ShareCardSheet.jsx',
      '../components/ExperienceShareCardSheet.jsx',
    ]) {
      const src = read(rel);
      expect(src, rel).not.toContain('WebkitBackdropFilter:');
      expect(src, rel).not.toContain('backdropFilter:');
    }
  });
});

describe('mapa claro/oscuro: principal y selector de ubicación', () => {
  it('buildMapStyles: geometría neutra B por modo y mismos POI fuera', () => {
    const dark = buildMapStyles(true);
    const light = buildMapStyles(false);
    expect(dark.some((s) => s.elementType === 'geometry' && s.stylers[0].color === '#18181B')).toBe(true);
    expect(light.some((s) => s.elementType === 'geometry' && s.stylers[0].color === '#F4F4F5')).toBe(true);
    expect(light.some((s) => s.stylers?.[0]?.color === '#1D2C3D')).toBe(false);
    for (const styles of [dark, light]) {
      expect(styles.some((s) => s.featureType === 'poi.business')).toBe(true);
    }
  });

  it('GMap y MapPicker nacen con el tema; GMap remonta al cambiarlo', () => {
    const gmap = read('../components/GMap.jsx');
    expect(gmap).toContain("colorScheme: dark ? 'DARK' : 'LIGHT',");
    expect(gmap).toContain("key={dark?'dark':'light'}");
    const picker = read('../components/map/MapPicker.jsx');
    expect(picker).toContain("colorScheme: dark ? 'DARK' : 'LIGHT'");
    expect(picker).toContain('styles: buildMapStyles(dark)');
    expect(picker).toContain('useUIStore((s) => s.dark)');
  });
});

describe('parpadeos: botón ampliar por transform y sin blur completo en modales', () => {
  it('el botón ampliar/reducir se desliza por transform, no animando top', () => {
    const mapView = read('../views/MapView.jsx');
    expect(mapView).not.toContain('transition: "top 0.3s ease"');
    expect(mapView).not.toContain('transition: "bottom 0.3s ease"');
    expect(mapView).toContain('transition: "transform 0.3s ease", willChange: "transform"');
  });

  it('intención (ficha) y lealtad sin backdrop blur de pantalla completa', () => {
    const detail = read('../views/DetailView.jsx');
    expect(detail).not.toContain("backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)', display: 'flex'");
    const loyalty = read('../views/LoyaltyCardModal.jsx');
    expect(loyalty).not.toContain("backdropFilter: 'blur(10px)', zIndex: 100000");
  });

  it('secciones keep-alive asentadas siguen en el router y el CSS', () => {
    const router = read('../router/AppRouter.jsx');
    for (const settled of ['homeSettled', 'eventsSettled', 'revistaSettled', 'mapSettled']) {
      expect(router).toContain(settled);
    }
    expect(read('../index.css')).toContain('.keepalive-settled .exp-subtitle-anim');
  });
});

describe('verificado bien hoy: rutas y caché de foto de ciudad', () => {
  it('bolitas a pie sobre la geometría de pasos; demás modos línea sólida', () => {
    const p = (lat, lng) => ({ lat: () => lat, lng: () => lng });
    const leg = { steps: [{ path: [p(1, 1), p(1, 2)] }, { path: [p(1, 2), p(1, 3)] }] };
    expect(walkingRoutePath(leg, [p(9, 9), p(9, 10)])).toHaveLength(3);
    expect(routePolylineOptions('WALKING', true).strokeOpacity).toBe(0);
    for (const mode of ['DRIVING', 'TRANSIT', 'BICYCLING']) {
      expect(routePolylineOptions(mode, false).strokeOpacity).toBe(0.95);
    }
    const gmap = read('../components/GMap.jsx');
    expect(gmap).toContain('walkingRoutePath(leg, result.routes?.[0]?.overview_path)');
    expect(gmap).toContain('geodesic: false');
  });

  it('foto de ciudad borrada no resucita: solo manda bg_image de su fila', () => {
    const cities = [
      { slug: 'tepic', bg_image: null },
      { slug: 'xalisco', bg_image: 'https://example.com/xalisco.webp' },
    ];
    expect(resolveCityHeroImage(cities, 'tepic')).toBeNull();
    expect(resolveCityHeroImage([], 'tepic')).toBeNull();
    expect(resolveCityHeroImage(cities, 'xalisco')).toBe('https://example.com/xalisco.webp');
  });
});

describe('aurora fija también en Mi Perfil', () => {
  it('raíz y encabezado transparentes; tarjetas con su superficie', () => {
    const account = read('../components/AccountView.jsx');
    expect(account).toContain('background: "transparent", minHeight: "100vh"');
    expect(account).not.toContain('paddingBottom: 84, background: T.white');
    expect(account).toContain('background: "transparent", borderBottom:');
    // Las tarjetas/modales conservan T.white (solo el fondo deja pasar).
    expect(account).toContain('background: T.white, borderRadius: 12');
  });

  it('es la misma aurora global del inicio, congelada sin gastar', () => {
    const app = read('../App.jsx');
    expect(app).toContain('{dark && <CosmicBackground paused={auroraCovered} />}');
    expect(app).not.toContain('<CosmicBackground light'); // sin aurora en claro (15 dic 2026); la oscura sigue
    const cosmic = read('../components/ui/CosmicBackground.jsx');
    expect(cosmic).toContain('const animationPlayState = "paused";');
    expect(cosmic).toContain('filter: blur(36px)');
    expect([...cosmic.matchAll(/className="aurora-blob"/g)]).toHaveLength(5);
    // /cuenta no está en la lista de tapada: la aurora se ve en el perfil.
    const covered = read('../lib/auroraCovered.js');
    expect(covered).not.toContain('/cuenta');
  });
});
