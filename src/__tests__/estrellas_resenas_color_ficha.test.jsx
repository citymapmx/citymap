// Estrellas de reseñas en la ficha con diseño de color (16 dic 2026,
// Jonathan, captura del verde oscuro: «Cámbiale el color de las
// estrellas a ese color blanco» / «A ese diseño de color»).
//
// Causa: StarRow tomaba el color del tema GLOBAL de la app
// (getT(dark)); con la app en claro y la ficha en un diseño oscuro
// (detail_theme verde-mate), las estrellas salían casi negras sobre
// el fondo verde, mientras el encabezado y el título «Reseñas» ya
// usaban dText (blanco del diseño). Arreglo: la ficha pasa sus
// tokens dText/dSub a StarRow en las dos superficies (reseñas de
// Google y reseñas propias); en diseños claros dText es oscuro, así
// que no quedan blancas invisibles, y las vacías van en dSub.
import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import StarRow from '../components/ui/StarRow.jsx';
import { detailThemeFor } from '../lib/detailThemes.js';

const detail = readFileSync('src/views/DetailView.jsx', 'utf8');
const googleItem = readFileSync('src/components/detail/GoogleReviewItem.jsx', 'utf8');
const starRow = readFileSync('src/components/ui/StarRow.jsx', 'utf8');

describe('estrellas de reseñas siguen al diseño de color de la ficha', () => {
  it('las dos superficies de la ficha pasan dText/dSub a StarRow', () => {
    expect(googleItem).toContain('<StarRow n={r.rating} size={12} color={dText} emptyColor={dSub} />');
    expect(detail).toContain('<StarRow n={r.stars} size={14} color={dText} emptyColor={dSub} />');
    // Sin ninguna superficie de reseña en la ficha sin color del diseño
    expect(detail).not.toContain('<StarRow n={r.stars} size={14} />');
    expect(googleItem).not.toContain('<StarRow n={r.rating} size={12} />');
  });

  it('StarRow respeta color/emptyColor y sin props cae al tema global', () => {
    expect(starRow).toContain('color={i <= Math.round(rating) ? (color || T.text) : (emptyColor || T.sub)}');
  });

  it('en el verde oscuro las ganadas salen blancas del diseño y las vacías en su muted', () => {
    const verde = detailThemeFor('verde-mate');
    const html = renderToStaticMarkup(
      <StarRow n={4} size={12} color={verde.color} emptyColor={verde.sub} />,
    );
    expect(html).toContain(`color:${verde.color}`);
    expect(html).toContain(`color:${verde.sub}`);
    // Nada de negro del tema global en claro
    expect(html).not.toContain('#18181B');
  });

  it('en un diseño claro las ganadas salen oscuras, no blancas invisibles', () => {
    const claro = detailThemeFor('gris-claro');
    const html = renderToStaticMarkup(
      <StarRow n={5} size={14} color={claro.color} emptyColor={claro.sub} />,
    );
    expect(html).toContain(`color:${claro.color}`);
    expect(html).not.toContain('color:#FAFAFA');
    expect(html).not.toContain('color:#fff');
  });
});
