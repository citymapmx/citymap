import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { EventsCarouselSk } from '../components/ui/Skeleton.jsx';
import { TRANSLATIONS, ensureEnglishTranslations } from '../lib/i18n.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// PR #188 — rendimiento en teléfono (/tepic, PageSpeed móvil 10 Nov 2026:
// Rendimiento 68, LCP lab 8.1 s, CLS 0.23, JS sin usar 133 KiB, caché
// 467 KiB). Cada cambio con su número medido está en su prueba.

describe('rendimiento teléfono: el esqueleto del carrusel mide como el carrusel (CLS)', () => {
  it('EventsCarouselSk tiene la geometría de EventPeekCarousel (encabezado + tarjeta 3/4 solo póster + 16 px)', () => {
    const html = renderToStaticMarkup(<EventsCarouselSk dark={false} />);
    // Tarjeta a min(28%, 300px) con imagen 3/4: en un teléfono de 390 px
    // la tarjeta mide ~109 px de ancho y ~146 px de alto; el esqueleto
    // reserva esa misma altura para que la página no salte al llegar los
    // eventos. Medido en el render real a 390 px: el carrusel mide ~203 px
    // (encabezado 26 + 16 + tarjeta 145 + 16 de padding; el margen
    // inferior de 16 px queda fuera de la sección). La tarjeta es SOLO el
    // póster (3 dic 2026, Jonathan): sin cuerpo de título ni meta debajo,
    // así que el esqueleto tampoco lleva barras de título (12 px) ni de
    // meta (14 px).
    expect(html).toContain('aspect-ratio:3 / 4');
    expect(html).toMatch(/min\(28%, ?300px\)/);
    expect(html).toContain('margin:0 0 16px');
    // El encabezado es UNA línea (26 px, como el h2 del carrusel).
    expect(html).toContain('height:26px');
    expect(html).not.toContain('height:19px');
    // Sin barras de título (12 px) ni de meta (14 px): la tarjeta es
    // solo el póster.
    expect(html).not.toContain('height:12px');
    expect(html).not.toContain('height:14px');
    // Sin tambor de la rueda ni pie de puntos: el carrusel no tiene
    // puntos ni nombre del evento de enfrente.
    expect(html).not.toContain('coverflow-sk-drum');
    expect(html).not.toContain('height:8px');
    expect(html).not.toContain('height:21px');
    const headerPos = html.indexOf('height:26px');
    const cardPos = html.indexOf('aspect-ratio:3 / 4');
    expect(headerPos).toBeGreaterThan(-1);
    expect(cardPos).toBeGreaterThan(-1);
    expect(headerPos).toBeLessThan(cardPos);
  });
});

describe('rendimiento teléfono: caché de 24 h para los archivos de public/ (vercel.json)', () => {
  const vercel = JSON.parse(read('../../vercel.json'));
  const rule = vercel.headers.find((h) =>
    h.headers.some((x) => x.key === 'Cache-Control' && x.value === 'public, max-age=86400'),
  );

  it('existe la regla de caché para imágenes y fuentes sueltas', () => {
    expect(rule).toBeDefined();
  });

  it('la regla cubre /logo-brand.png y /favicon.png pero no /assets/ ni el HTML', () => {
    const re = new RegExp(`^${rule.source}$`);
    expect(re.test('/logo-brand.png')).toBe(true);
    expect(re.test('/favicon.png')).toBe(true);
    expect(re.test('/Coolvetica Rg.otf')).toBe(true);
    expect(re.test('/manifest.webmanifest')).toBe(true);
    expect(re.test('/index.html')).toBe(false);
    expect(re.test('/api/og')).toBe(false);
    expect(re.test('/assets/index-abc123.js')).toBe(false);
  });

  it('la regla de /assets/ sigue con immutable 1 año (no se pisa)', () => {
    const assets = vercel.headers.find((h) => h.source === '/assets/(.*)');
    expect(assets).toBeDefined();
    expect(assets.headers).toContainEqual({
      key: 'Cache-Control',
      value: 'public, max-age=31536000, immutable',
    });
  });
});

describe('rendimiento teléfono: fuentes muertas fuera de la primera pintura', () => {
  const html = read('../../index.html');
  const css = read('../index.css');
  const vite = read('../../vite.config.js');

  it('Coolvetica ya no se precarga ni se declara (ningún componente la usa)', () => {
    expect(html).not.toContain('Coolvetica Rg.otf');
    expect(css).not.toContain("font-family: 'Coolvetica'");
    expect(vite).not.toContain('Coolvetica Rg.otf');
  });

  it('la URL de Google Fonts solo trae las familias que se usan (DM Sans y Montserrat)', () => {
    expect(html).not.toContain('DM+Serif+Display');
    expect(html).not.toContain('Plus+Jakarta+Sans');
    expect(html).toContain('family=DM+Sans');
    expect(html).toContain('family=Montserrat');
  });
});

describe('rendimiento teléfono: puntos de 24×24 con el punto visual de 6 px', () => {
  it('BannerSlider: el botón del punto mide 24×24 y el punto visual sigue en 6 px', () => {
    const src = read('../components/home/BannerSlider.jsx');
    // El botón táctil (24×24, WCAG 2.2) y el span interior con el punto
    // visual de 6 px; el margen negativo evita que la fila crezca.
    expect(src).toContain('width: 24,');
    expect(src).toContain('height: 24,');
    expect(src).toContain("margin: \"-9px 0\"");
    expect(src).toContain('height: 6,');
  });

  it('StoryStrip: el botón del punto mide 24×24 y el punto visual sigue en 6 px', () => {
    const src = read('../components/home/StoryStrip.jsx');
    expect(src).toContain('width: 24,');
    expect(src).toContain('height: 24,');
    expect(src).toContain("margin: '-9px 0'");
    expect(src).toContain('height: 6,');
  });
});

describe('rendimiento teléfono: el inglés no entra en el bundle inicial', () => {
  it('TRANSLATIONS.en no existe hasta pedirlo, y luego tiene las mismas claves que es', async () => {
    expect(TRANSLATIONS.en).toBeUndefined();
    const en = await ensureEnglishTranslations();
    expect(en).toBe(TRANSLATIONS.en);
    expect(Object.keys(TRANSLATIONS.en).sort()).toEqual(Object.keys(TRANSLATIONS.es).sort());
    // Segunda llamada: no vuelve a importar el módulo.
    await expect(ensureEnglishTranslations()).resolves.toBe(TRANSLATIONS.en);
  });
});

describe('rendimiento novedades deportivas (13 dic 2026)', () => {
  // Jonathan: «Con estas novedades no volvemos más lenta la app?»
  // Medido antes/después (#720 → #732): JS total +45.367 B
  // (+14.720 gzip, +1,6%) pero el arranque casi igual (+330 B gzip
  // en los assets del index); el chunk deportivo nuevo (20.444 B,
  // 6.464 gzip) es perezoso. Arreglos sin cambio visual:
  it('el constructor del póster B/D no viaja en el chunk del inicio/listado', () => {
    const sportsEvent = read('../lib/sportsEvent.js');
    expect(sportsEvent).not.toContain('buildSportsSharePoster');
    const peek = read('../components/home/EventPeekCarousel.jsx');
    const events = read('../views/EventsView.jsx');
    expect(peek).not.toContain('sportsShare');
    expect(events).not.toContain('sportsShare');
    // Solo lo importan la ficha y la hoja de compartir (perezosos).
    expect(read('../components/modals/EventDetailModal.jsx'))
      .toContain("from '../../lib/sportsShare.js'");
    expect(read('../lib/eventShareCard.js'))
      .toContain("from './sportsShare.js'");
  });

  it('el carrusel de compartir solo pinta la tarjeta visible y sus vecinas', () => {
    const sheet = read('../components/EventShareCardSheet.jsx');
    expect(sheet).toContain('Math.abs(i - trackPos) <= 1');
    // La pista conserva clones y geometría: el hueco no salta.
    expect(sheet).toContain('trackSlides');
    expect(sheet).toContain('width: PREVIEW_W');
  });

  it('el carrusel de inicio parsea el póster deportivo una sola vez', () => {
    const peek = read('../components/home/EventPeekCarousel.jsx');
    expect(peek.match(/sportsPosterForEvent\(/g)).toHaveLength(1);
    expect(peek).toContain('<SportsEventPoster poster={sportsPoster} />');
  });
});
