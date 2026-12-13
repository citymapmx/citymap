// Opción A de Jonathan (13 dic 2026, «que se quede la información»):
// TTL de 72 h para la caché local (ya no vence a medianoche) y fotos
// CDN con crossOrigin="anonymous" para que la respuesta 200 entre a
// la caché SW en vez de llegar opaca (status 0) y re-descargarse en
// cada visita. El comportamiento del store (pintar caché de ayer,
// secundaria desde caché) va en velocidad_h2; el de precios del
// carrusel en carrusel_rapidez; el de reanudar sin recarga general en
// app_congelada_reanudacion. Aquí: el helper TTL y las fotos.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CACHE_TTL_MS, cacheSavedAtMs, isCacheFresh } from '../lib/cacheTtl.js';
import { photoCrossOrigin } from '../lib/utils.js';
import OptimizedImage from '../components/ui/OptimizedImage.jsx';

const H = 60 * 60 * 1000;

describe('cacheTtl: frescura de 72 h con timestamp', () => {
  const now = new Date(2026, 11, 13, 12, 0).getTime();

  it('el TTL es 72 h', () => {
    expect(CACHE_TTL_MS).toBe(72 * H);
  });

  it('savedAt de ayer y de hace 71 h es fresco; de hace 73 h no', () => {
    expect(isCacheFresh({ savedAt: now - 24 * H }, now)).toBe(true);
    expect(isCacheFresh({ savedAt: now - 71 * H }, now)).toBe(true);
    expect(isCacheFresh({ savedAt: now - 73 * H }, now)).toBe(false);
  });

  it('caché vieja solo con savedDay/day: se lee como inicio de ese día', () => {
    expect(cacheSavedAtMs({ savedDay: '2026-12-12' }))
      .toBe(new Date(2026, 11, 12).getTime());
    expect(isCacheFresh({ savedDay: '2026-12-12' }, now)).toBe(true);
    expect(isCacheFresh({ day: '2026-12-12' }, now)).toBe(true);
    expect(isCacheFresh({ savedDay: '2026-12-09' }, now)).toBe(false);
  });

  it('sin sello o con sello corrupto no hay frescura (arranque por red)', () => {
    expect(isCacheFresh({}, now)).toBe(false);
    expect(isCacheFresh(null, now)).toBe(false);
    expect(isCacheFresh({ savedAt: 'ayer' }, now)).toBe(false);
    expect(isCacheFresh({ savedDay: '13/12/2026' }, now)).toBe(false);
  });

  it('un sello muy en el futuro (reloj cambiado) no vale como fresco eterno', () => {
    expect(isCacheFresh({ savedAt: now + 24 * H }, now)).toBe(false);
    expect(isCacheFresh({ savedAt: now + 60 * 1000 }, now)).toBe(true);
  });
});

describe('photoCrossOrigin: CORS solo en orígenes CDN con ACAO', () => {
  it('Supabase Storage público (render/image y object/public) pide anonymous', () => {
    expect(photoCrossOrigin('https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/render/image/public/media/cityguide/x.webp?width=400'))
      .toBe('anonymous');
    expect(photoCrossOrigin('https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/x.webp'))
      .toBe('anonymous');
  });

  it('Cloudinary pide anonymous', () => {
    expect(photoCrossOrigin('https://res.cloudinary.com/demo/image/upload/x.jpg'))
      .toBe('anonymous');
  });

  it('orígenes sin ACAO conocido NO piden CORS (la foto no se rompe)', () => {
    expect(photoCrossOrigin('https://example.com/foto.jpg')).toBeUndefined();
    expect(photoCrossOrigin('https://lh3.googleusercontent.com/foto.jpg')).toBeUndefined();
    // Storage no público / API: fuera, igual que la regla SW.
    expect(photoCrossOrigin('https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/sign/media/x.webp'))
      .toBeUndefined();
    expect(photoCrossOrigin('https://dpkjxhjkzdlkvyotoeai.supabase.co/rest/v1/events'))
      .toBeUndefined();
  });

  it('relativas, data: y vacíos van sin crossOrigin', () => {
    expect(photoCrossOrigin('/citymap.mx.png')).toBeUndefined();
    expect(photoCrossOrigin('data:image/svg+xml,x')).toBeUndefined();
    expect(photoCrossOrigin('')).toBeUndefined();
    expect(photoCrossOrigin(null)).toBeUndefined();
    expect(photoCrossOrigin(undefined)).toBeUndefined();
  });
});

describe('OptimizedImage: crossOrigin en el <img> según el origen', () => {
  it('foto Supabase: crossOrigin="anonymous" (respuesta 200 cacheable por el SW)', () => {
    const html = renderToStaticMarkup(
      <OptimizedImage src="https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/x.webp" alt="x" />,
    );
    expect(html).toContain('crossorigin="anonymous"');
  });

  it('foto externa sin ACAO: sin atributo crossOrigin, como siempre', () => {
    const html = renderToStaticMarkup(
      <OptimizedImage src="https://example.com/foto.jpg" alt="x" />,
    );
    expect(html).not.toContain('crossorigin');
  });
});
