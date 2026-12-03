import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { getThumbSrcSet, getThumbUrl, SRCSET_CARD } from '../lib/utils.js';
import { EVENT_IMG_W } from '../lib/eventPreload.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Punto 3 de la lista de lentitud (18 nov 2026): las imágenes de la
// primera pantalla frenaban la salida del splash. La primera imagen del
// carrusel se pedía a 800 px con decoding="sync" (decodificación
// síncrona en el hilo principal). Arreglo: frente a 600 px (la cara se
// veía a ~216 px CSS, a 3x son ~650 px de dispositivo: 600 cubre sin que
// se vea blando, a 400 sí se veía, PR #264) y decoding="async".
// Con la opción B (26 Nov 2026) la cara del frente creció a ~263 px CSS
// (~790 px de dispositivo a 3x), así que el frente vuelve a 800 px;
// el decoding sigue en async.
//
// Ojo: getThumbUrl redondea a buckets (200/400/600/800/1000/1200/1600/2400), así que
// pedir 600 devolvía el archivo de 800. El bucket de 600 es lo que hace
// real el cambio; sin él, EVENT_IMG_W = 600 sería un no-op.
//
// 3 dic 2026: la rueda 3D se quitó y el carrusel B tomó su lugar. La
// primera tarjeta mide min(78%, 300px) — en un teléfono de 390 px son
// ~304 px CSS, ~912 px de dispositivo a 3x — así que la imagen sigue
// a 800 px (SRCSET_CARD) y la primera tarjeta sigue con prioridad.
//
// 3 dic 2026 (tarjetas chicas, Jonathan): la tarjeta pasa a
// min(28%, 300px) — ~109 px CSS en teléfono, ~330 px de dispositivo
// a 3x — así que la primera imagen baja a 400 px (SRCSET_CARD); el
// 800w sigue en el srcset para la tarjeta de 300 px de escritorio.
const POSTER_SB = 'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/poster.jpg';
const POSTER_CLOUD = 'https://res.cloudinary.com/demo/image/upload/sample.jpg';

describe('primera pantalla: primera tarjeta del carrusel a 400 px, decodificación asíncrona', () => {
  it('EVENT_IMG_W es 400', () => {
    expect(EVENT_IMG_W).toBe(400);
  });

  it('getThumbUrl: pedir 600 sirve un archivo de 600 (bucket nuevo)', () => {
    expect(getThumbUrl(POSTER_SB, 600)).toContain('width=600');
    expect(getThumbUrl(POSTER_SB, 600)).not.toContain('width=800');
    expect(getThumbUrl(POSTER_CLOUD, 600)).toContain('w_600');
  });

  it('getThumbUrl: los límites del bucket no se mueven (400→400, 601→800)', () => {
    expect(getThumbUrl(POSTER_SB, 400)).toContain('width=400');
    expect(getThumbUrl(POSTER_SB, 601)).toContain('width=800');
    expect(getThumbUrl(POSTER_SB, 800)).toContain('width=800');
  });

  it('SRCSET_CARD es [400, 800] y su srcset ofrece 800', () => {
    expect([...SRCSET_CARD]).toEqual([400, 800]);
    const srcset = getThumbSrcSet(POSTER_SB, SRCSET_CARD);
    expect(srcset).toContain('400w');
    expect(srcset).toContain('800w');
  });

  it('EventPeekCarousel: la primera imagen va a 400 con prioridad y el resto lazy', () => {
    const src = read('../components/home/EventPeekCarousel.jsx');
    expect(src).toContain('widthRequest={EVENT_IMG_W}');
    expect(src).toContain('priority={i === 0}');
    expect(src).toContain('srcSetWidths={SRCSET_CARD}');
    expect(src).not.toContain('decoding="sync"');
  });

  it('ExperienceViewer y DetailView: la foto de reseña sigue pidiendo 800×800 (sin tocar)', () => {
    // Con el bucket nuevo, el viejo (600, 600) serviría 600: se pidió
    // 800 explícito para que la foto se vea igual que antes.
    const exp = read('../components/ExperienceViewer.jsx');
    expect(exp).toContain('getThumbUrl(r.img_url, 800, 800)');
    const det = read('../views/DetailView.jsx');
    expect(det).toContain('getThumbUrl(r.img_url, 800, 800)');
    const url = getThumbUrl(POSTER_SB, 800, 800);
    expect(url).toContain('width=800');
    expect(url).toContain('height=800');
  });
});
