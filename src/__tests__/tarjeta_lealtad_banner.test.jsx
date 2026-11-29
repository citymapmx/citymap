import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import LoyaltyCardModal from '../views/LoyaltyCardModal.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

const noop = () => {};

// Eduardo Barber (Tepic), caso real (29 nov 2026, captura de Jonathan):
// banner_url null y photos[0] es el logo CUADRADO 1254×1254. La #503
// escondía el banner con logos cuadrados (encabezado liso); Jonathan
// pidió la imagen de vuelta, más alta: «Se veía mejor la imagen, solo
// agrega el área de altura para que se vea más».
const CARD = {
  id: 'card-eduardo',
  stamps_required: 5,
  reward_text: 'Corte gratis',
  bg_color: '#1E5AA8',
  text_color: '#FFFFFF',
  primary_color: '#FFFFFF',
  type: 'card|star',
  logo_url: 'https://example.org/eduardo-logo.png',
};
const BIZ_CUADRADA = {
  id: 'biz-eduardo',
  name: 'Eduardo Barber',
  banner_url: null,
  photos: [{ url: 'https://example.org/eduardo-logo.png' }],
};
const BIZ_SIN_FOTO = {
  id: 'biz-sin-foto',
  name: 'Sin Foto',
  banner_url: null,
  photos: [],
};
const MEMBER = { id: 'member-eduardo', stamps: 2 };

function renderModal(biz) {
  return renderToStaticMarkup(
    <LoyaltyCardModal open member={MEMBER} card={CARD} biz={biz} onClose={noop} />,
  );
}

describe('banner de la tarjeta de lealtad', () => {
  const modal = read('../views/LoyaltyCardModal.jsx');

  it('el banner se pinta siempre que haya imagen, sin gate por proporción', () => {
    // La #503 lo condicionaba a coverIsWide (proporción >= 1.5 medida
    // con new Image()); Jonathan pidió la imagen de vuelta: ya no hay
    // gate ni comprobación de proporción.
    expect(modal).not.toContain('coverIsWide');
    expect(modal).not.toContain('naturalWidth');
    expect(modal).toContain('{coverImage ? (');
  });

  it('el marco es alto (180 px) y el thumb es 800×450', () => {
    expect(modal).toContain('height: 180');
    expect(modal).toContain('getThumbUrl(coverImage, 800, 450)');
    expect(modal).not.toContain('getThumbUrl(coverImage, 800, 300)');
    expect(modal).not.toContain('height: 100,');
    expect(modal).toContain('backgroundSize: "cover"');
    expect(modal).toContain('backgroundPosition: "center"');
  });

  it('con foto cuadrada y sin banner_url (Eduardo Barber) el banner SÍ se pinta y la tarjeta sigue completa', () => {
    const html = renderModal(BIZ_CUADRADA);
    // El banner se pinta en el render (también en SSR, sin efecto):
    // marco de 180 px con la imagen de fondo.
    expect(html).toContain('background-image');
    expect(html).toContain('height:180px');
    expect(html).toContain('Eduardo Barber');
    expect(html).toContain('2 DE 5 SELLOS');
    expect(html).toContain('Corte gratis');
  });

  it('el encabezado liso de 80 px solo queda para cuando no hay imagen', () => {
    expect(modal).toContain('height: 80');
    expect(modal).toContain('background: "rgba(0,0,0,0.05)"');
    const html = renderModal(BIZ_SIN_FOTO);
    expect(html).not.toContain('background-image');
    expect(html).toContain('height:80px');
    expect(html).toContain('Sin Foto');
  });
});
