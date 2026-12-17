import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { UpcomingEventThumb } from '../components/modals/EventDetailModal.jsx';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const T = { text: '#111', sub: '#666', white: '#fff', border: '#ddd', shadow: 'none' };

// Captura de Jonathan (17 dic 2026): en «Más eventos en Guadalupe»
// Monterrey vs Atlante y Monterrey vs Puebla salían con el icono
// gris de calendario porque la miniatura solo miraba img_url/img y
// nunca generaba el póster con escudos.
const monterreyAtlante = {
  id: 'ev-1',
  title: 'Monterrey vs Atlante — Liga MX',
  event_category: 'Deportes',
  img_url: null,
  img: null,
};

const monterreyPuebla = {
  id: 'ev-2',
  title: 'Monterrey vs Puebla — Liga MX',
  event_category: 'Deportes',
  img_url: null,
  img: null,
};

const conciertoSinFoto = {
  id: 'ev-3',
  title: 'Concierto sin foto',
  event_category: 'Conciertos',
  img_url: null,
  img: null,
};

describe('miniaturas deportivas en Más eventos', () => {
  it('partido sin foto pinta el mini póster con escudos, no el icono gris', () => {
    const html = renderToStaticMarkup(
      <UpcomingEventThumb event={monterreyAtlante} size={72} T={T} />,
    );
    expect(html).toContain('data-upcoming-sports-thumb=""');
    expect(html).toContain('data-sports-poster=""');
    expect(html).toContain('escudos/monterrey.webp');
    expect(html).toContain('escudos/atlante.webp');
  });

  it('el otro partido de la captura también genera escudos', () => {
    const html = renderToStaticMarkup(
      <UpcomingEventThumb event={monterreyPuebla} size={72} T={T} />,
    );
    expect(html).toContain('data-upcoming-sports-thumb=""');
    expect(html).toContain('escudos/monterrey.webp');
    expect(html).toContain('escudos/puebla.webp');
  });

  it('evento no deportivo sin foto conserva el respaldo de calendario', () => {
    const html = renderToStaticMarkup(
      <UpcomingEventThumb event={conciertoSinFoto} size={72} T={T} />,
    );
    expect(html).not.toContain('data-upcoming-sports-thumb');
    expect(html).not.toContain('data-sports-poster');
    expect(html).toContain('<svg');
  });

  it('con foto elegida, la foto manda también en la miniatura', () => {
    const html = renderToStaticMarkup(
      <UpcomingEventThumb
        event={{ ...monterreyAtlante, img_url: 'https://example.com/foto.webp' }}
        size={72}
        T={T}
      />,
    );
    expect(html).toContain('<img');
    expect(html).not.toContain('data-upcoming-sports-thumb');
  });

  it('cableado: Más eventos y Próximos eventos usan la miniatura común', () => {
    const modal = read('../components/modals/EventDetailModal.jsx');
    expect(modal).toContain('<UpcomingEventThumb event={u} size={72} T={T} />');
    expect(modal).toContain('<UpcomingEventThumb event={u} size={56} T={T} />');
    expect(modal).not.toContain('const thumb = u.img_url || u.img;');
  });
});
