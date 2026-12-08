import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import CosmicBackground from '../components/ui/CosmicBackground.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Aurora boreal en la ficha de negocio (8 dic 2026, a pedido de Jonathan
// con captura de la ficha de Cenaduría Los Merequetengues, fondo oscuro
// plano): la ficha monta el mismo CosmicBackground fijo del inicio detrás
// de su contenido, con el scroll transparente y la tarjeta superior como
// velo translúcido. La raíz del overlay se queda opaca: la aurora es
// hija y se pinta por encima de ella, pero la raíz opaca sigue tapando
// la cabecera y la barra inferior del inicio que viven detrás.
describe('ficha de negocio: fondo de aurora boreal como el inicio', () => {
  const src = read('../views/DetailView.jsx');

  it('la ficha monta CosmicBackground en oscuro y en claro, como el inicio', () => {
    expect(src).toContain("import CosmicBackground from '../components/ui/CosmicBackground.jsx';");
    expect((src.match(/\{dark && <CosmicBackground \/>\}/g) || []).length).toBe(1);
    expect((src.match(/\{!dark && <CosmicBackground light \/>\}/g) || []).length).toBe(1);
  });

  it('la aurora va primero en el árbol; la raíz se queda opaca y el scroll es transparente', () => {
    // La aurora se pinta detrás del contenido: va antes del contenedor
    // de scroll en el árbol. La RAÍZ del overlay se queda opaca (T.bg):
    // la aurora es hija, así que se pinta por encima del fondo de la
    // raíz, pero la raíz opaca sigue tapando lo que vive detrás de la
    // ficha — la cabecera y la barra inferior global del inicio
    // (zIndex 998) y la aurora global de App.jsx. Con la raíz
    // transparente, la barra inferior y la cabecera del inicio se veían
    // flotando sobre la ficha en modo claro (verificado en vivo 8 dic
    // 2026) y la aurora clara se duplicaba (global + local). El
    // contenedor de scroll y el héroe sí son transparentes: por ellos
    // se ve la aurora local.
    const mount = src.indexOf('{dark && <CosmicBackground />}');
    const scroll = src.indexOf('onClick={e => e.stopPropagation()}');
    expect(mount).toBeGreaterThan(-1);
    expect(scroll).toBeGreaterThan(-1);
    expect(mount).toBeLessThan(scroll);
    expect(src).toContain('zIndex: 9999, background: T.bg');
    expect(src).toContain('overflowY: "auto", overflowX: "hidden", background: "transparent"');
    expect(src).toContain('background: "transparent", overflow: "hidden", flexShrink: 0');
  });

  it('la tarjeta es un velo translúcido, no T.bg opaco', () => {
    // Con T.bg opaco la aurora no se vería en la zona de la tarjeta
    // (nombre, descripción y botones). El velo deja pasar la aurora y
    // a la vez sostiene el contraste; el alfa vive en [0.65, 0.85]:
    // más opaco y la aurora desaparece, más transparente y el texto
    // pierde contraste (ver test siguiente). El velo oscuro es más
    // fino (0.70) que el claro (0.78) porque las manchas oscuras son
    // más tenues (alfas 0.20-0.30 frente a 0.46-0.55 en claro).
    expect(src).not.toContain('const dBg = T.bg;');
    const veil = src.match(/const dBg = dark \? "rgba\(24,24,27,([0-9.]+)\)" : "rgba\(255,255,255,([0-9.]+)\)"/);
    expect(veil).not.toBeNull();
    const darkAlpha = parseFloat(veil[1]);
    const lightAlpha = parseFloat(veil[2]);
    expect(darkAlpha).toBeGreaterThanOrEqual(0.65);
    expect(darkAlpha).toBeLessThanOrEqual(0.85);
    expect(lightAlpha).toBeGreaterThanOrEqual(0.65);
    expect(lightAlpha).toBeLessThanOrEqual(0.85);
  });

  it('el contraste del texto sobrevive al peor centro de mancha en ambos modos, con velo y sin velo', () => {
    // Peor caso por cálculo WCAG: el centro de la mancha más fuerte
    // de CosmicBackground (fijado por aurora_mas_movimiento: oscuro
    // verde 52,211,153 alfa 0.30 sobre #060B14; claro menta
    // 134,239,172 alfa 0.55 y lavanda 167,139,250 alfa 0.50 sobre
    // blanco) con el pulso en 1, y encima el velo de la tarjeta con su
    // alfa real del código. La capa clara es ÚNICA: la raíz opaca
    // tapa la aurora global de App.jsx, así que no se duplica el
    // pastel (con la raíz transparente sí se duplicaba).
    // Dos zonas: CON velo (tarjeta superior: nombre, descripción,
    // botones) y SIN velo (debajo de la tarjeta: horario, ubicación,
    // reseñas — el texto va directo sobre la aurora, como en el
    // inicio). Sin velo, el texto principal sigue ≥ 9:1 en ambos
    // modos y el secundario oscuro ≥ 5:1; el secundario claro baja en
    // el peor caso transitorio (centro de la mancha lavanda, 3.40:1),
    // el MISMO compromiso que el inicio aceptó para su aurora clara
    // (idéntica aurora de una capa y mismos colores de texto) — por
    // eso el piso sin velo en claro es 3.0 y no 4.5.
    const veil = src.match(/const dBg = dark \? "rgba\(24,24,27,([0-9.]+)\)" : "rgba\(255,255,255,([0-9.]+)\)"/);
    const darkAlpha = parseFloat(veil[1]);
    const lightAlpha = parseFloat(veil[2]);
    const lin = (c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    const contrast = (fg, bg) => (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
    const hex = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    const blend = (top, a, bottom) => top.map((c, i) => a * c + (1 - a) * bottom[i]);

    // Oscuro: mancha verde al 0.30 sobre #060B14, con velo y sin velo.
    const darkBlob = blend([52, 211, 153], 0.30, [6, 11, 20]);
    const darkBg = blend([24, 24, 27], darkAlpha, darkBlob);
    expect(contrast(lum(hex('F4F4F5')), lum(darkBg))).toBeGreaterThanOrEqual(7);
    expect(contrast(lum(hex('B0B7C3')), lum(darkBg))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(lum(hex('F4F4F5')), lum(darkBlob))).toBeGreaterThanOrEqual(7);
    expect(contrast(lum(hex('B0B7C3')), lum(darkBlob))).toBeGreaterThanOrEqual(4.5);
    // Claro: mancha menta al 0.55 sobre blanco, con velo; y lavanda al
    // 0.50 sin velo (peor caso para el secundario).
    const lightBlob = blend([134, 239, 172], 0.55, [255, 255, 255]);
    const lightBg = blend([255, 255, 255], lightAlpha, lightBlob);
    expect(contrast(lum(hex('0F1A14')), lum(lightBg))).toBeGreaterThanOrEqual(7);
    expect(contrast(lum(hex('5F6B7A')), lum(lightBg))).toBeGreaterThanOrEqual(4.5);
    const lavender = blend([167, 139, 250], 0.50, [255, 255, 255]);
    expect(contrast(lum(hex('0F1A14')), lum(lavender))).toBeGreaterThanOrEqual(7);
    expect(contrast(lum(hex('5F6B7A')), lum(lavender))).toBeGreaterThanOrEqual(3.0);
  });

  it('sin animaciones nuevas ni backdrop-filter nuevo: la aurora es la del inicio, sin capas sobre el mapa', () => {
    // La ficha no define keyframes ni reutiliza auroraDrift: son las
    // mismas 5 manchas del componente compartido. Y no se agrega ningún
    // backdrop-filter (causa del parpadeo del mapa, #608): los 2 que
    // hay son preexistentes (precio del afiliado sobre su imagen y el
    // modal de intención sobre su propio velo oscuro), y la preview del
    // mapa no lleva ninguno.
    expect(src).not.toContain('auroraDrift');
    expect(src).not.toContain('@keyframes');
    expect((src.match(/backdropFilter/g) || []).length).toBe(2);
    const mapPreview = read('../components/detail/BusinessMapPreview.jsx');
    expect(mapPreview).not.toContain('backdropFilter');
    const darkHtml = renderToStaticMarkup(<CosmicBackground />);
    // class="aurora-blob" (no el nombre en el <style>, que suma 2 más).
    expect((darkHtml.match(/class="aurora-blob"/g) || []).length).toBe(5);
    const lightHtml = renderToStaticMarkup(<CosmicBackground light />);
    expect((lightHtml.match(/class="aurora-blob"/g) || []).length).toBe(5);
  });

  it('el menú no se toca: MenuView sigue sin aurora propia', () => {
    const menu = read('../views/MenuView.jsx');
    expect(menu).not.toContain('CosmicBackground');
  });
});
