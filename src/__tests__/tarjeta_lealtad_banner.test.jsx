import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import LoyaltyCardModal from '../views/LoyaltyCardModal.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

const noop = () => {};

// Eduardo Barber (Tepic), caso real (29 nov 2026, captura de Jonathan):
// banner_url null y photos[0] es el logo CUADRADO 1254×1254. El modal
// lo usaba como banner y el doble recorte (thumb 800×300 en servidor +
// `cover` en el marco 360×100) dejaba fuera el texto «Barber Shop».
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
const MEMBER = { id: 'member-eduardo', stamps: 2 };

function renderModal(props = {}) {
  return renderToStaticMarkup(
    <LoyaltyCardModal open member={MEMBER} card={CARD} biz={BIZ_CUADRADA} onClose={noop} {...props} />,
  );
}

describe('banner de la tarjeta de lealtad', () => {
  const modal = read('../views/LoyaltyCardModal.jsx');

  it('comprueba la proporción de la imagen ORIGINAL antes de pintar el banner', () => {
    // La proporción se mide sobre coverImage, no sobre el thumb: el
    // thumb ya viene recortado a 800×300 y su proporción no dice nada.
    expect(modal).toContain('new Image()');
    expect(modal).toContain('img.src = coverImage');
    expect(modal).toContain('naturalWidth / img.naturalHeight >= 1.5');
    expect(modal).toContain('const [coverIsWide, setCoverIsWide] = useState(false)');
  });

  it('el banner solo se renderiza con imagen apaisada', () => {
    expect(modal).toContain('{coverImage && coverIsWide ? (');
    // En error de carga no es ancha: nunca se pinta un banner roto.
    expect(modal).toContain('img.onerror');
  });

  it('con foto cuadrada y sin banner_url (Eduardo Barber) no hay banner y la tarjeta sigue completa', () => {
    const html = renderModal();
    // En SSR el efecto no corre: coverIsWide queda en false y se ve
    // el encabezado liso, sin div de banner con backgroundImage.
    expect(html).not.toContain('background-image');
    expect(html).toContain('Eduardo Barber');
    expect(html).toContain('2 DE 5 SELLOS');
    expect(html).toContain('Corte gratis');
  });

  it('el encabezado liso de 80 px sigue existiendo como fallback', () => {
    expect(modal).toContain('height: 80');
    expect(modal).toContain('background: "rgba(0,0,0,0.05)"');
    const html = renderModal();
    // El fallback se pinta en el render: 80 px de alto, sin imagen.
    expect(html).toContain('height:80px');
  });
});
