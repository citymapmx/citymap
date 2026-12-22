// Letras grandes (en Android el tamaño de fuente ampliado escala el texto
// de la app): el inicio global no debe solapar el título con el enlace
// («ExploraVer todas las ciud…») ni cortar las píldoras de viaje
// («Autos / Hoteles / Vu…»). El saludo y el subtítulo SÍ crecen y se
// parten en varias líneas: eso es lo que pide el ajuste, no se toca.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import TravelAffiliateRow from '../components/home/TravelAffiliateRow.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const T = { border: '#E4E4E7', text: '#111111' };

describe('inicio global con letras grandes', () => {
  it('el encabezado Ciudades · Ver todas no se solapa con letras grandes', () => {
    const src = read('../views/GlobalHomeView.jsx');
    expect(src).toContain("justifyContent: 'space-between'");
    expect(src).toContain("t('home_ciudades', 'Ciudades')");
    expect(src).toContain("t('detalle_ver_todas', 'Ver todas')");
    // El título puede partirse en líneas; el enlace no se monta encima.
    expect(src).toContain("fontSize: 'clamp(24px, 6vw, 30px)'");
  });

  it('la fila de viaje desplaza en horizontal en vez de cortar píldoras', () => {
    const html = renderToStaticMarkup(<TravelAffiliateRow T={T} dark={false} />);
    expect(html).toContain('overflow-x:auto');
    expect(html).toContain('scrollbar-width:none');
    // Las 4 píldoras crecen para llenar la fila pero nunca se encogen
    // por debajo de su contenido: si no caben, la fila desplaza.
    expect(html.match(/flex:1 0 auto/g)).toHaveLength(4);
    for (const label of ['Autos', 'Hoteles', 'Vuelos', 'Tours']) {
      expect(html).toContain(label);
    }
  });
});
