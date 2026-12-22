import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { EventsCarouselSk } from '../components/ui/Skeleton.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Esqueleto del carrusel de próximos eventos en el inicio global (`/`).
// La rueda 3D se quitó el 3 dic 2026 y el carrusel B tomó su lugar; el
// esqueleto reserva el mismo hueco para que la página no salte al llegar
// los eventos. Historia del hueco (elegido por Jonathan 11 Nov 2026
// ~11:42): la rueda no tenía hueco reservado mientras cargaban los
// datos: al llegar los eventos aparecía de golpe (355 px en el
// teléfono) y empujaba todo lo de abajo. Medido en local con datos reales
// (Lighthouse 13, Moto G Power, antes del cambio): PERF 32/33, CLS lab
// 0.124–0.125, con un salto dominante de 0.122 que resultó ser el héroe
// (la fuente Montserrat: el saludo pasa de 1 a 2 líneas al cargar —
// comprobado bloqueando fonts.googleapis.com: el CLS cae a 0.020). El
// hueco del carrusel es el salto que queda en cada visita con la fuente
// ya en caché: los datos llegan asíncronos siempre, la fuente no.
// El esqueleto es el mismo de /tepic (Fase 2, PR #203), con su medida real.

describe('inicio global A: la parrilla tiene su esqueleto mientras carga', () => {
  it('GlobalHomeView reserva la parrilla con 8 tarjetas de su misma medida', () => {
    const src = read('../views/GlobalHomeView.jsx');
    expect(src).toContain("{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (");
    expect(src).toContain("aspectRatio: '0.92'");
    expect(src).not.toContain('EventsCarouselSk');
  });

  it('EventsCarouselSk mide como el carrusel real (~203 px en el teléfono)', () => {
    const html = renderToStaticMarkup(<EventsCarouselSk dark={false} />);
    // Encabezado de una línea (26 px) + tarjeta solo con imagen 3/4 (a
    // 390 px la tarjeta mide ~109 px de ancho y ~146 px de alto) = ~203 px
    // en el teléfono (el margen de 16 px queda fuera de la sección). El
    // carrusel real mide ~203 px a 390 px (medido en el render real). Son
    // 4 tarjetas de esqueleto: 3 completas + el adelanto de la 4.ª, como
    // el carrusel real. La tarjeta es SOLO el póster (3 dic 2026,
    // Jonathan): sin cuerpo de título/meta debajo, así que el esqueleto
    // tampoco lleva barras de título (12 px) ni de meta (14 px).
    expect(html).toContain('height:26px');
    expect(html).toContain('aspect-ratio:3 / 4');
    expect(html).toMatch(/min\(28%, ?300px\)/);
    expect(html).not.toContain('height:12px');
    expect(html).not.toContain('height:14px');
    expect(html).toContain('margin:0 0 16px');
    // Sin tambor de la rueda ni pie de puntos.
    expect(html).not.toContain('coverflow-sk-drum');
    expect(html).not.toContain('height:8px');
    expect(html).not.toContain('height:21px');
  });

});
