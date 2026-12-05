import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, existsSync } from 'node:fs';
import VerifiedBadge, {
  VERIFIED_BADGE_BLUE,
  VERIFIED_BADGE_ROSETTE_PATH,
  VERIFIED_BADGE_CHECK_POINTS,
} from '../components/ui/VerifiedBadge.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Velocidad H3b (5 dic 2026): el sello «Verificado» era un PNG de 500x500 y
// 107 KB pedido eager en cada tarjeta de negocio con plan (a t≈22 s en frío).
// Ahora es un SVG en línea: 0 peticiones de red, mismo dibujo (azul y
// palomita medidos en el PNG original).

describe('verificado.png sustituido por SVG en línea (H3b)', () => {
  it('el PNG ya no existe y nadie lo referencia en el código', () => {
    expect(existsSync(new URL('../../public/verificado.png', import.meta.url))).toBe(false);
    for (const p of [
      '../components/cards/BusinessCard.jsx',
      '../components/store/BusinessStore.jsx',
      '../views/DetailView.jsx',
      '../../vite.config.js',
    ]) {
      expect(read(p)).not.toContain('verificado.png');
    }
  });

  it('los 5 usos son <VerifiedBadge> con el tamaño de antes (18 en tarjetas, 22 en ficha/menú)', () => {
    const card = read('../components/cards/BusinessCard.jsx');
    expect(card.match(/<VerifiedBadge size=\{18\}/g)?.length).toBe(3);
    expect(read('../components/store/BusinessStore.jsx')).toContain('<VerifiedBadge size={22}');
    expect(read('../views/DetailView.jsx')).toContain('<VerifiedBadge size={22}');
  });

  it('el azul es el muestreado del PNG (#0F7CFD) y la roseta es un path cerrado de 10 lóbulos', () => {
    expect(VERIFIED_BADGE_BLUE).toBe('#0F7CFD');
    expect(VERIFIED_BADGE_ROSETTE_PATH.startsWith('M ')).toBe(true);
    expect(VERIFIED_BADGE_ROSETTE_PATH.endsWith('Z')).toBe(true);
    expect((VERIFIED_BADGE_ROSETTE_PATH.match(/C /g) || []).length).toBe(60);
  });

  it('la palomita es blanca, trazo 11, con los puntos medidos en el PNG', () => {
    expect(VERIFIED_BADGE_CHECK_POINTS).toBe('24,53 43,66 76,38');
  });

  it('renderiza un <svg> accesible con la roseta azul y la palomita blanca', () => {
    const html = renderToStaticMarkup(<VerifiedBadge size={18} label="Verificado" />);
    expect(html).toContain('<svg');
    expect(html).toContain('viewBox="0 0 100 100"');
    expect(html).toContain('width="18"');
    expect(html).toContain('height="18"');
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Verificado"');
    expect(html).toContain('fill="#0F7CFD"');
    expect(html).toContain('points="24,53 43,66 76,38"');
    expect(html).toContain('stroke="#fff"');
    expect(html).toContain('stroke-width="11"');
  });

  it('respeta el tamaño pedido (22 en ficha/menú) y el estilo que le pasan', () => {
    const html = renderToStaticMarkup(
      <VerifiedBadge size={22} style={{ marginLeft: 6, filter: 'drop-shadow(0px 1px 2px rgba(0,0,0,0.5))' }} />
    );
    expect(html).toContain('width="22"');
    expect(html).toContain('margin-left:6px');
    expect(html).toContain('drop-shadow(0px 1px 2px rgba(0,0,0,0.5))');
  });
});
