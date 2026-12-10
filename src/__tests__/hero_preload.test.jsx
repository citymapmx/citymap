import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { preloadCityHeroImage, HERO_IMG_W, HERO_PRELOAD_SIZES } from '../lib/heroPreload.js';

// Velocidad H4 (5 dic 2026): el héroe de la ciudad se pedía a t≈22 s y era
// el LCP (26,1 s en frío), porque solo se renderiza cuando sale el splash
// y HomeView (lazy) monta — pero su URL (cities.bg_image) se conoce mucho
// antes, con la oleada 1 de ciudades. Estas pruebas cubren las dos partes
// del arreglo: la precarga del héroe en cuanto se conoce bg_image, y el
// cableado en App.jsx (que ya está montada cuando llegan las ciudades).

const IMG = 'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/guadalajara-bg-v2.webp';
const IMG2 = 'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/tepic-bg.webp';

// Documento falso (la suite no tiene jsdom): solo lo que usa el helper.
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

describe('heroPreload: el héroe va a 800 px con los sizes del <img>', () => {
  it('HERO_IMG_W es 800 y los sizes son 100vw, como HomeHero', () => {
    expect(HERO_IMG_W).toBe(800);
    expect(HERO_PRELOAD_SIZES).toBe('100vw');
  });
});

describe('heroPreload: enlace de precarga', () => {
  it('inyecta un preload con el mismo srcset que usará el <img> del héroe', () => {
    const doc = makeDoc();
    expect(preloadCityHeroImage(IMG, doc)).toBe(true);
    expect(doc.links).toHaveLength(1);
    const link = doc.links[0];
    expect(link.attrs.rel).toBe('preload');
    expect(link.attrs.as).toBe('image');
    expect(link.attrs.fetchpriority).toBe('high');
    expect(link.attrs['data-hero-preload']).toBe(IMG);
    // href = candidato de 800 px (igual que el src del <img>:
    // widthRequest 800). Es la URL que el informe midió a t=22,1 s.
    expect(link.attrs.href).toContain('/render/image/public/media/cityguide/guadalajara-bg-v2.webp');
    expect(link.attrs.href).toContain('width=800');
    // imagesrcset = los mismos candidatos del srcset del héroe
    // (SRCSET_CARD: 400 y 800), para que el navegador reutilice la
    // precarga y no descargue la imagen dos veces.
    expect(link.attrs.imagesrcset).toContain('width=400');
    expect(link.attrs.imagesrcset).toContain('width=800');
    expect(link.attrs.imagesrcset).toContain('400w');
    expect(link.attrs.imagesrcset).toContain('800w');
    expect(link.attrs.imagesizes).toBe('100vw');
  });

  it('no duplica el enlace si el héroe es el mismo', () => {
    const doc = makeDoc();
    preloadCityHeroImage(IMG, doc);
    expect(preloadCityHeroImage(IMG, doc)).toBe(true);
    expect(doc.links).toHaveLength(1);
  });

  it('reemplaza el enlace si cambia el héroe (cambio de ciudad)', () => {
    const doc = makeDoc();
    preloadCityHeroImage(IMG, doc);
    preloadCityHeroImage(IMG2, doc);
    expect(doc.links).toHaveLength(1);
    expect(doc.links[0].attrs['data-hero-preload']).toBe(IMG2);
  });

  it('no inyecta nada sin héroe o sin documento', () => {
    const doc = makeDoc();
    expect(preloadCityHeroImage(null, doc)).toBe(false);
    expect(preloadCityHeroImage('', doc)).toBe(false);
    expect(preloadCityHeroImage(IMG, null)).toBe(false);
    expect(doc.links).toHaveLength(0);
  });

  it('quita el enlace si ya no hay héroe', () => {
    const doc = makeDoc();
    preloadCityHeroImage(IMG, doc);
    expect(doc.links).toHaveLength(1);
    expect(preloadCityHeroImage(null, doc)).toBe(false);
    expect(doc.links).toHaveLength(0);
  });
});

describe('heroPreload: cableado en App.jsx (H4)', () => {
  it('App precarga el héroe cuando cambia cityImg y solo en la home de ciudad', () => {
    const appPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'App.jsx');
    const src = readFileSync(appPath, 'utf8');
    expect(src).toContain("import { preloadCityHeroImage, preloadDetailHeroImage, preloadEventPosterImage } from './lib/heroPreload.js'");
    expect(src).toContain('preloadCityHeroImage(onCityHero ? cityImg : null)');
    // El efecto depende de cityImg y onCityHero: se dispara en cuanto se
    // conocen las ciudades, sin esperar al splash ni a HomeView.
    expect(src).toMatch(/useEffect\(\(\) => \{\s*preloadCityHeroImage\(onCityHero \? cityImg : null\);\s*\}, \[cityImg, onCityHero\]\)/);
  });
});
