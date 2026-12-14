import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { CITY_HERO_BG_FILE, getCityHeroBgImage } from '../lib/cityHeroImages.js';
import { preloadDetailHeroImage, preloadEventPosterImage, DETAIL_HERO_SIZES } from '../lib/heroPreload.js';

// Rapidez H8 + H9 (10 dic 2026, análisis ~/workspace/citymap-analisis-rapidez/REPORTE.md):
// H8 — en ocioso ya no se precargan Uploader, BusinessLanding, AddBizModal
// ni lottieAnimaciones (~68 KB compitiendo con el contenido); van bajo
// demanda. H9 — el héroe de la ciudad se precarga con URL fija por slug
// en cuanto se resuelve la ciudad, sin esperar a la oleada de `cities`;
// la foto de la ficha y el póster del evento se precargan en cuanto
// resuelve su propio dato.

const BASE = 'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/';
const BIZ_PHOTO = 'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/1792909563705_edyp84.jpg';
const EVENT_POSTER = 'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/cascanueces-poster.webp';

// Documento falso (la suite no tiene jsdom): solo lo que usa el helper.
// Un enlace por documento: el querySelector falso devuelve links[0].
function makeDoc() {
  const links = [];
  const head = {
    querySelector: () => links[0] || null,
    appendChild: (el) => { links.push(el); return el; },
  };
  return {
    head,
    links,
    createElement: () => {
      const attrs = {};
      const el = {
        attrs,
        setAttribute: (k, v) => { attrs[k] = String(v); },
        getAttribute: (k) => (k in attrs ? attrs[k] : null),
        remove: () => { const i = links.indexOf(el); if (i >= 0) links.splice(i, 1); },
      };
      return el;
    },
  };
}

function read(rel) {
  return readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', rel), 'utf8');
}

describe('H9: héroe por ciudad con URL fija por slug', () => {
  it('devuelve la URL del bucket para las ciudades con -v2', () => {
    expect(getCityHeroBgImage('guadalajara')).toBe(`${BASE}guadalajara-bg-v2.webp`);
    // Tepic salió del snapshot el 14 dic 2026 (foto borrada en Admin).
    expect(getCityHeroBgImage('tepic')).toBeNull();
    expect(getCityHeroBgImage('zapopan')).toBe(`${BASE}zapopan-bg-v2.webp`);
  });

  it('devuelve la URL del bucket para las ciudades con -bg simple', () => {
    expect(getCityHeroBgImage('cancun')).toBe(`${BASE}cancun-bg.webp`);
    expect(getCityHeroBgImage('tlaquepaque')).toBe(`${BASE}tlaquepaque-bg.webp`);
  });

  it('devuelve null sin foto de fondo o con slug desconocido o inválido', () => {
    expect(getCityHeroBgImage('compostela')).toBeNull();
    expect(getCityHeroBgImage('magdalena')).toBeNull();
    expect(getCityHeroBgImage('ciudad-inexistente')).toBeNull();
    expect(getCityHeroBgImage(null)).toBeNull();
    expect(getCityHeroBgImage('')).toBeNull();
    expect(getCityHeroBgImage(123)).toBeNull();
  });

  it('el mapa cubre las 37 ciudades activas con foto y cada archivo es <slug>-bg[-v2].webp', () => {
    const slugs = Object.keys(CITY_HERO_BG_FILE);
    expect(slugs).toHaveLength(37);
    for (const slug of slugs) {
      expect(CITY_HERO_BG_FILE[slug]).toMatch(new RegExp(`^${slug}-bg(-v2)?\\.webp$`));
    }
  });
});

describe('H9: precarga de la foto de la ficha', () => {
  it('inyecta un preload con el mismo srcset que usará el <img> de DetailView', () => {
    const doc = makeDoc();
    expect(preloadDetailHeroImage(BIZ_PHOTO, doc)).toBe(true);
    expect(doc.links).toHaveLength(1);
    const link = doc.links[0];
    expect(link.attrs.rel).toBe('preload');
    expect(link.attrs.as).toBe('image');
    expect(link.attrs.fetchpriority).toBe('high');
    expect(link.attrs['data-detail-hero-preload']).toBe(BIZ_PHOTO);
    // href = candidato de 1200x900 (igual que el src del <img>).
    expect(link.attrs.href).toContain('/render/image/public/media/cityguide/1792909563705_edyp84.jpg');
    expect(link.attrs.href).toContain('width=1200');
    expect(link.attrs.href).toContain('height=900');
    // imagesrcset = los mismos candidatos del srcset de la ficha
    // (SRCSET_BANNER: 400, 800 y 1200).
    expect(link.attrs.imagesrcset).toContain('width=400');
    expect(link.attrs.imagesrcset).toContain('width=1200');
    expect(link.attrs.imagesrcset).toContain('400w');
    expect(link.attrs.imagesrcset).toContain('1200w');
    expect(link.attrs.imagesizes).toBe(DETAIL_HERO_SIZES);
    expect(DETAIL_HERO_SIZES).toBe('(max-width: 600px) 100vw, 600px');
  });

  it('no duplica, reemplaza si cambia la foto y quita el enlace sin foto', () => {
    const doc = makeDoc();
    preloadDetailHeroImage(BIZ_PHOTO, doc);
    expect(preloadDetailHeroImage(BIZ_PHOTO, doc)).toBe(true);
    expect(doc.links).toHaveLength(1);
    preloadDetailHeroImage(EVENT_POSTER, doc);
    expect(doc.links).toHaveLength(1);
    expect(doc.links[0].attrs['data-detail-hero-preload']).toBe(EVENT_POSTER);
    expect(preloadDetailHeroImage(null, doc)).toBe(false);
    expect(doc.links).toHaveLength(0);
    expect(preloadDetailHeroImage(BIZ_PHOTO, null)).toBe(false);
  });
});

describe('H9: precarga del póster del evento', () => {
  it('inyecta un preload a 1200 px, igual que el <img> de EventPoster y sin srcset', () => {
    const doc = makeDoc();
    expect(preloadEventPosterImage(EVENT_POSTER, doc)).toBe(true);
    expect(doc.links).toHaveLength(1);
    const link = doc.links[0];
    expect(link.attrs.rel).toBe('preload');
    expect(link.attrs.as).toBe('image');
    expect(link.attrs.fetchpriority).toBe('high');
    expect(link.attrs['data-event-poster-preload']).toBe(EVENT_POSTER);
    expect(link.attrs.href).toContain('/render/image/public/media/cityguide/cascanueces-poster.webp');
    expect(link.attrs.href).toContain('width=1200');
    // EventPoster no usa srcset: el enlace tampoco lo lleva.
    expect(link.attrs.imagesrcset).toBeUndefined();
  });

  it('no duplica y quita el enlace sin póster', () => {
    const doc = makeDoc();
    preloadEventPosterImage(EVENT_POSTER, doc);
    expect(preloadEventPosterImage(EVENT_POSTER, doc)).toBe(true);
    expect(doc.links).toHaveLength(1);
    expect(preloadEventPosterImage(null, doc)).toBe(false);
    expect(doc.links).toHaveLength(0);
  });
});

describe('H8 + H9: cableado', () => {
  it('H8: warmProfileChunks solo calienta UserNotifs; los demás van bajo demanda', () => {
    const src = read('lib/warmProfileChunks.js');
    expect(src).toContain("import('../components/UserNotifs.jsx')");
    expect(src).not.toContain("import('../views/FavsView.jsx')");
    expect(src).not.toContain("import('../components/BusinessLanding.jsx')");
    expect(src).not.toContain("import('../components/AddBizModal.jsx')");
    const app = read('App.jsx');
    expect(app).toMatch(/warmProfileChunks\(\);/);
  });

  it('H8: las rutas perezosas de los chunks quitados del preload siguen existiendo', () => {
    const router = read('router/AppRouter.jsx');
    expect(router).toContain("const BusinessLanding = lazyWithTimeout(() => import('../components/BusinessLanding.jsx'))");
    expect(router).toContain("const FavsView = lazyWithTimeout(() => import('../views/FavsView.jsx'))");
    const app = read('App.jsx');
    expect(app).toContain("const AddBizModal = lazyWithTimeout(() => import('./components/AddBizModal.jsx'))");
  });

  it('H9: App resuelve el héroe con resolveCityHeroImage (snapshot solo sin fila)', () => {
    const app = read('App.jsx');
    expect(app).toContain("import { resolveCityHeroImage } from './lib/cityHeroImages.js'");
    expect(app).toContain("const cityImg = resolveCityHeroImage(cities, activeCity);");
  });

  it('H9: App precarga la foto de la ficha y el póster del evento al resolver su dato', () => {
    const app = read('App.jsx');
    expect(app).toContain("import { preloadCityHeroImage, preloadDetailHeroImage, preloadEventPosterImage } from './lib/heroPreload.js'");
    expect(app).toContain('preloadDetailHeroImage(detailHeroUrl)');
    expect(app).toContain('preloadEventPosterImage(eventPosterUrl)');
    // detailHeroUrl es el mismo que usa DetailView: primera foto con url,
    // si no banner_url, si no logo_url.
    expect(app).toContain("selected?.photos?.find(p => p?.url)?.url || selected?.banner_url || selected?.logo_url || null");
    expect(app).toContain('selectedEvent?.img_url || selectedEvent?.img || null');
  });
});
