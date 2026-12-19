import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Optimización 1+2+4 (nov 2026): selects recortados en el arranque,
// precaché del SW solo primera pantalla y favicon sin duplicar.
// Cada afirmación tiene su número medido en el PR.

const store = read('../store/useDataStore.js');
const trips = read('../components/TripsView.jsx');
const vite = read('../../vite.config.js');
const html = read('../../index.html');

const selectConst = (src, name) => {
  const m = src.match(new RegExp(`const ${name} = "([^"]+)"`));
  expect(m, `${name} debe existir`).not.toBeNull();
  return m[1].split(',');
};

describe('optimización 1: selects recortados en el arranque', () => {
  it('eventos: select explícito con las columnas que lee toda la cadena (rueda + ficha + búsqueda)', () => {
    const cols = selectConst(store, 'EVENTS_SELECT');
    // La ficha lee el objeto de la lista (no hay full fetch: getEventBySlugOrId
    // está sin usar), así que description, website (de ahí sale
    // booking_config), lat/lng, is_recurring, status y visibility VAN.
    // La lista es la misma que ya usaba EventDetailModal para «Más eventos».
    // `currency` VA desde nov 2026: el precio se muestra con su código
    // (TAEMIN en Madrid: «$65.00 EUR»), así que la ficha y la tarjeta de
    // compartir la leen del objeto de la lista.
    for (const col of ['id', 'title', 'title_en', 'description_en', 'slug', 'date', 'end_date', 'time', 'end_time', 'venue_name', 'venue_address', 'lat', 'lng', 'city_slug', 'img_url', 'img', 'status', 'description', 'event_category', 'is_recurring', 'biz_id', 'price', 'price_type', 'currency', 'website', 'visibility', 'active']) {
      expect(cols).toContain(col);
    }
    // Muertas en el arranque (medido: nadie las lee): fuera.
    // H11 (rapidez gama baja, 10 dic 2026) es la excepción: `updated_at`
    // VA porque es la huella de cambio (id+updated_at) con la que la
    // revalidación sabe si los eventos cambiaron sin comparar JSON
    // completo; no se muestra en ningún lado y pesa ~30 B por fila.
    expect(cols).toContain('updated_at');
    for (const col of ['created_at', 'tag', 'whatsapp']) {
      expect(cols).not.toContain(col);
    }
  });

  it('experiencias: select ligero con solo lo que leen las tarjetas (la ficha pide la fila completa bajo demanda)', () => {
    // Auditoría Supabase 24 nov 2026 (PR #464): el select completo pesaba
    // 141 KB gzip en Guadalajara; el ligero, 10 KB. La lista (tarjetas,
    // TopImperdibles, hoja de compartir) solo lee estas 16 columnas;
    // faq, includes y demás solo los usa la ficha, que pide
    // la fila completa con experienceLookup.js al abrir el detalle.
    // INICIO-E3 (4 dic 2026): description y description_en iban en
    // el select de la lista para la búsqueda de Revista por cuerpo.
    // 13 dic 2026 («tardó muchísimo» al entrar): eran 131 de los
    // 142 KB gzip de la consulta en Guadalajara y el inicio no las
    // pinta; salen del arranque y TripsView las pide al abrir
    // Revista (loadExperienceDescriptions), así la búsqueda por
    // cuerpo sigue funcionando sin pagarlas en cada entrada.
    const cols = selectConst(store, 'EXPERIENCES_SELECT');
    for (const col of ['id', 'slug', 'title', 'title_en', 'city_slug', 'price', 'duration', 'gallery', 'booking_config', 'activity_type', 'theme', 'languages', 'people', 'created_at']) {
      expect(cols).toContain(col);
    }
    for (const col of ['description', 'description_en', 'meeting_point', 'meeting_url', 'route_url', 'includes', 'not_includes', 'faq', 'author_name', 'affiliate_products', 'biz_id']) {
      expect(cols).not.toContain(col);
    }
    // H11 (rapidez gama baja, 10 dic 2026): `updated_at` VA como huella
    // de cambio de la revalidación (ver el test de eventos arriba).
    expect(cols).toContain('updated_at');
    for (const col of ['status', 'active', 'rating', 'review_count']) {
      expect(cols).not.toContain(col);
    }
  });

  it('ciudades: sin civitatis_widget_code ni created_at (el widget es el 79 % del payload)', () => {
    const cols = selectConst(store, 'CITIES_SELECT');
    for (const col of ['id', 'slug', 'name', 'state', 'country', 'country_code', 'lat', 'lng', 'bg_image', 'timezone', 'active']) {
      expect(cols).toContain(col);
    }
    expect(cols).not.toContain('civitatis_widget_code');
    expect(cols).not.toContain('created_at');
  });

  it('las consultas de eventos (3), experiencias (1) y ciudades (2) usan las constantes', () => {
    expect(store.match(/\?select=\$\{EVENTS_SELECT\}/g)).toHaveLength(3);
    // H2 (rapidez gama baja, 10 dic 2026): experiences se pide una sola
    // vez, en la fase 2 tras montar la rueda; el early + el refetch de
    // la #166 ya no existen.
    expect(store.match(/\?select=\$\{EXPERIENCES_SELECT\}/g)).toHaveLength(1);
    expect(store.match(/\?select=\$\{CITIES_SELECT\}/g)).toHaveLength(2);
    // No queda ningún select=* en el arranque para estas tres tablas.
    expect(store).not.toMatch(/sb\.get\("events", `\?status=/);
    expect(store).not.toMatch(/sb\.get\("experiences", `\?status=/);
    expect(store).not.toMatch(/sb\.get\('cities','\?order=/);
    expect(store).not.toMatch(/sb\.get\("cities", "\?order=/);
  });

  it('loadCityPins NO se recorta: sus columnas son de primer render (Reservar, fotos, Abiertos ahora)', () => {
    const m = store.match(/loadCityPins[\s\S]*?const selectCols = "([^"]+)"/);
    expect(m).not.toBeNull();
    const cols = m[1].split(',');
    for (const col of ['schedule', 'rating', 'review_count', 'booking_config', 'photos']) {
      expect(cols).toContain(col);
    }
  });

  it('TripsView pide el código del widget bajo demanda para la ciudad activa', () => {
    expect(trips).toContain('?select=civitatis_widget_code&slug=eq.');
    // Y sigue aceptando el código si viene en el store (caché vieja).
    expect(trips).toContain("cities.find(c => c.slug === activeCity)?.civitatis_widget_code");
  });
});

describe('optimización 2: precaché del SW solo primera pantalla', () => {
  it('navigateFallback y el registro del SW no se tocan (PR #392)', () => {
    expect(vite).toContain("navigateFallback: 'index.html'");
    expect(vite).toContain('cleanupOutdatedCaches: true');
  });

  it('globIgnores excluye las imágenes pesadas fuera de la primera pantalla', () => {
    for (const entry of ['scooter-reparto.png', 'plans/**', 'onboarding_1.jpg', 'onboarding_2.jpg', 'pedido.png', 'tripadvisor.png', 'hoteles.com.png', 'expedia.png', 'getyourguide.png', 'tiqets.png', 'civitatis.png', 'booking.png', 'airbnb.svg', 'google*.html', 'Coolvetica*.otf', 'favicon.png', 'apple-icon.png', 'apple-touch-icon.png']) {
      expect(vite).toContain(entry);
    }
  });

  it('includeAssets ya no mete los iconos viejos de 136 KB', () => {
    expect(vite).toContain("includeAssets: ['icon-192.png']");
    expect(vite).not.toContain("includeAssets: ['favicon.png', 'apple-icon.png']");
  });
});

describe('optimización 4: favicon sin duplicar', () => {
  it('index.html ya no referencia los 3 archivos idénticos de 136 KB', () => {
    expect(html).not.toContain('href="/favicon.png"');
    expect(html).not.toContain('href="/apple-icon.png"');
    expect(html).not.toContain('href="/apple-touch-icon.png"');
    // 18 dic 2026: el favicon es el pin sobre blanco redondeado
    // (favicon-192.png, generado en el build), el logotipo que
    // Jonathan quiere en Google; sigue sin duplicar archivos.
    expect(html).toContain('<link rel="apple-touch-icon" href="/favicon-192.png" />');
    expect(html).toContain('<link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png" />');
  });

  it('el manifest sigue declarando el icono de 512 px para instalar la PWA', () => {
    expect(vite).toContain("src: 'icon-512.png'");
    expect(vite).toContain("src: 'icon-192.png'");
  });
});
