// S6 — Diferir el JS de Google Maps en la ficha (2 dic 2026).
//
// Sin jsdom en el repo, las pruebas de la ficha siguen el patrón
// establecido (aserciones sobre el código fuente, como
// preview_abre_mapa_completo.test.jsx): fijan el cableado exacto que
// hace que el script no se descargue al montar. La lógica de carga en
// sí (promesa, error, reintento) se prueba de verdad en
// google_maps_preload.test.js, y el render real se verifica en vivo
// (R1, R2, R5, R8) antes de fusionar.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('S6: la ficha no inyecta el script al montar', () => {
  const detail = read('../views/DetailView.jsx');

  it('DetailView ya no llama a useGMaps() sin argumentos: la carga va con activación diferida', () => {
    expect(detail).not.toContain('useGMaps()');
    expect(detail).toContain(
      'useGMapsStatus({ enabled: eligibleForGoogleReviews && reviewsNear, retryKey: mapsRetry })'
    );
  });

  it('la puerta 1 es plan de pago + place_id, con datos que la ficha ya tiene', () => {
    expect(detail).toContain('const showGoogleReviews = businessShowsGoogleRating(business);');
    expect(detail).toContain('const googlePlaceId = business?.social_links?.google_place_id;');
    expect(detail).toContain('const eligibleForGoogleReviews = showGoogleReviews && !!googlePlaceId;');
  });

  it('la puerta 2 es un IntersectionObserver sobre un centinela en la sección de reseñas', () => {
    expect(detail).toContain('new IntersectionObserver(');
    expect(detail).toContain('rootMargin: "0px 0px 700px 0px"');
    expect(detail).toContain('observer.observe(sentinel)');
    expect(detail).toContain('observer.disconnect()');
    // El centinela vive justo antes de la sección, solo en elegibles.
    expect(detail).toContain('<div ref={googleReviewsSentinelRef} aria-hidden="true"');
    const sentinelIdx = detail.indexOf('googleReviewsSentinelRef} aria-hidden');
    const sectionIdx = detail.indexOf('Reseñas de Google Maps (solo en negocios de pago');
    expect(sentinelIdx).toBeGreaterThan(-1);
    expect(sectionIdx).toBeGreaterThan(-1);
    expect(sentinelIdx).toBeLessThan(sectionIdx);
  });

  it('sin IntersectionObserver, carga al montar solo si se cumple la puerta 1', () => {
    expect(detail).toContain('if (typeof IntersectionObserver === "undefined") {');
    expect(detail).toContain('setReviewsNear(true);');
    // El fallback está dentro del efecto vigilado por la elegibilidad.
    const effectIdx = detail.indexOf('if (!eligibleForGoogleReviews || mapsOk) return;');
    const fallbackIdx = detail.indexOf('if (typeof IntersectionObserver === "undefined") {');
    expect(effectIdx).toBeGreaterThan(-1);
    expect(fallbackIdx).toBeGreaterThan(effectIdx);
  });
});

describe('S6: skeleton y colapso silencioso', () => {
  const detail = read('../views/DetailView.jsx');

  it('mientras carga tras el disparo, se pinta la cáscara con altura reservada', () => {
    // Cabecera con logo + título (igual que la sección real) y 3 filas
    // esqueleto + botón, para no empujar las reseñas internas.
    expect(detail).toContain('mapsLoading || googleReviewsLoading || (mapsOk && !googleReviewsSettled)');
    expect(detail).toContain('{[0, 1, 2].map((i) => (');
    expect(detail).toContain('reviewsNear && !mapsFailed');
  });

  it('si el script falla o no hay reseñas, la sección colapsa en silencio como hoy', () => {
    // Sin mensaje de error visible: el skeleton exige !mapsFailed y la
    // sección real exige googleData con reseñas.
    expect(detail).toContain('reviewsNear && !mapsFailed');
    expect(detail).toContain('googleData && googleData.reviews && googleData.reviews.length > 0');
    expect(detail).not.toContain('No se pudo cargar');
  });

  it('el fallo marca la petición de reseñas como resuelta para que el skeleton no se quede colgado', () => {
    expect(detail).toContain('setGoogleReviewsSettled(true);');
  });
});

describe('S6: sin reseñas viejas al cambiar de negocio (R4)', () => {
  const detail = read('../views/DetailView.jsx');

  it('googleData se resetea a null durante el render cuando cambia el place_id', () => {
    expect(detail).toContain('if (googlePlaceId !== googlePlaceIdRendered) {');
    expect(detail).toContain('setGoogleData(null);');
    // El reset ocurre antes de que el efecto pida las reseñas nuevas.
    const resetIdx = detail.indexOf('setGooglePlaceIdRendered(googlePlaceId);');
    const detailsIdx = detail.indexOf('fetchGooglePlaceReviews(googlePlaceId)');
    expect(resetIdx).toBeGreaterThan(-1);
    expect(detailsIdx).toBeGreaterThan(-1);
    expect(resetIdx).toBeLessThan(detailsIdx);
  });

  it('la petición del negocio nuevo usa el place_id actual, no el viejo', () => {
    expect(detail).toContain('fetchGooglePlaceReviews(googlePlaceId)');
    expect(detail).toContain('}, [mapsOk, googlePlaceId, showGoogleReviews]);');
  });
});

describe('S6: la precarga global se pausa mientras una ficha está abierta (R1)', () => {
  const app = read('../App.jsx');

  it('la condición de useGoogleMapsPreload añade «y no hay una ficha abierta»', () => {
    expect(app).toContain("const isDetailOpen = isBusinessDetailPath(location.pathname, IS_WORLD) || location.pathname.startsWith('/evento/');");
    expect(app).toContain('useGoogleMapsPreload(!isDetailOpen && !requireCitySelection');
  });

  it('el hook cancela la espera pendiente al desactivarse, así que al cerrar la ficha se reactiva sola', () => {
    const hook = read('../hooks/useGoogleMapsPreload.js');
    expect(hook).toContain('if (!enabled) return;');
    expect(hook).toContain('return scheduleGoogleMapsPreload(window, document, { citySlug });');
  });
});

describe('S6: el mapa a pantalla completa no depende de la ficha (R5)', () => {
  const detail = read('../views/DetailView.jsx');
  const gmap = read('../components/GMap.jsx');

  it('el tap en la preview sigue sin cargar el script: solo pone el pin, amplía y navega', () => {
    expect(detail).toContain(
      'onOpenMap={() => { setMapPin(business); setMapFullScreen(true); navigate("map"); }}'
    );
  });

  it('GMap carga el script por su cuenta al montar, con activación por defecto', () => {
    expect(gmap).toContain('const ok = useGMaps();');
    expect(gmap).toContain('Cargando mapa…');
  });
});
