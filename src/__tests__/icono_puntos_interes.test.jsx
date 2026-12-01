// Icono de la categoría «Puntos de interés» (lugares): emoji 🏛️ como las
// demás categorías (decisión de Jonathan, 13 nov 2026; antes usaba el
// icono vectorial `landmark` de la PR #280).
// - La píldora de categoría del mapa (MapView) muestra 🏛️ a 14 px, igual
//   que los emojis de las demás categorías (PR #283).
// - Los pines del mapa (GMap) y la tarjeta del pin (MapView) también
//   muestran 🏛️ (14 nov 2026): el override va antes de iconFile porque
//   el archivo de la categoría (lugar.svg) taparía el emoji. Desde el
//   28 nov 2026 ese orden vive dentro de `bizEmoji` (utils.js), que es
//   lo que llaman GMap y MapView, en vez de la cadena en línea.
// - Solo el panel de admin sigue usando el archivo lugar.svg.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { CAT_EMOJI, categoryEmoji, iconFile, bizEmoji } from '../lib/utils.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('emoji 🏛️ para Puntos de interés', () => {
  it('categoryEmoji: lugares → 🏛️, el resto → null', () => {
    expect(categoryEmoji('lugares')).toBe('🏛️');
    expect(categoryEmoji('Lugares')).toBe('🏛️');
    expect(categoryEmoji(' lugares ')).toBe('🏛️');
    expect(categoryEmoji('restaurantes')).toBe(null);
    expect(categoryEmoji('todas')).toBe(null);
    expect(categoryEmoji('playa')).toBe(null);
    expect(categoryEmoji(null)).toBe(null);
    expect(categoryEmoji(undefined)).toBe(null);
    expect(categoryEmoji('')).toBe(null);
  });

  it('CAT_EMOJI: lugares → 🏛️, el resto intacto', () => {
    expect(CAT_EMOJI.lugares).toBe('🏛️');
    expect(CAT_EMOJI.restaurantes).toBe('🍽️');
    expect(CAT_EMOJI.cafe).toBe('☕');
    expect(CAT_EMOJI.salud).toBe('🏥');
  });

  it('la barra de categorías del mapa usa 🏛️ para lugares, como las demás', () => {
    const src = read('../views/MapView.jsx');
    const barStart = src.indexOf('Category Bar (Above Map)');
    const barEnd = src.indexOf('Sección del mapa', barStart);
    expect(barStart).toBeGreaterThan(-1);
    expect(barEnd).toBeGreaterThan(barStart);
    const bar = src.slice(barStart, barEnd);
    expect(bar).toContain('categoryEmoji(c.id)');
    expect(bar).toContain('🏛️');
    expect(bar).toContain('<span style={{ fontSize: 14 }}>{emojiOverride}</span>');
    // Ya no hay icono vectorial ni pin verde en la píldora.
    expect(bar).not.toContain('categoryVectorIcon');
    expect(bar).not.toContain('landmark');
    expect(bar).not.toContain('lugar.svg');
    expect(bar).not.toContain('lugar.png');
  });

  it('los pines del mapa (GMap) muestran 🏛️ para lugares', () => {
    const src = read('../components/GMap.jsx');
    expect(src).toContain('bizEmoji(biz, categories.find');
    // El orden override 🏛️ → archivo vive dentro de bizEmoji: el
    // categoryEmoji va ANTES de iconFile, si no el lugar.svg taparía
    // el emoji. Y el helper lo respeta en vivo.
    const utils = read('../lib/utils.js');
    const fn = utils.slice(utils.indexOf('export function bizEmoji'));
    expect(fn.indexOf('categoryEmoji(cat)')).toBeGreaterThan(-1);
    expect(fn.indexOf('categoryEmoji(cat)')).toBeLessThan(fn.indexOf('iconFile(catIcon'));
    expect(bizEmoji({ name: 'Museo Cabañas', category: 'lugares' }, 'lugar.png')).toBe('🏛️');
  });

  it('la tarjeta del pin (MapView) muestra 🏛️ para lugares', () => {
    const src = read('../views/MapView.jsx');
    expect(src).toContain('bizEmoji(mapPin, cats.find');
    expect(bizEmoji({ name: 'Museo Cabañas', category: 'lugares' }, 'lugar.png')).toBe('🏛️');
  });

  it('el icono landmark y el helper viejo ya no existen', () => {
    expect(read('../components/ui/Icon.jsx')).not.toContain('landmark');
    expect(read('../lib/utils.js')).not.toContain('categoryVectorIcon');
  });

  it('solo el panel de admin sigue usando el archivo lugar.svg', () => {
    // GMap y la tarjeta del pin ya no llevan la cadena en línea: el
    // archivo (para otras categorías con icono de archivo) lo resuelve
    // bizEmoji por dentro. El 🏛️ sigue yendo antes.
    const gmapSrc = read('../components/GMap.jsx');
    expect(gmapSrc).not.toContain("iconFile(categories.find(c => c.id === biz.category)?.icon)");
    const mapSrc = read('../views/MapView.jsx');
    expect(mapSrc).not.toContain("iconFile(cats.find(c => c.id === mapPin.category)?.icon)");
    // El panel de admin sí sigue con el archivo.
    expect(read('../components/admin/AdminCategoriesTab.jsx')).toContain('iconFile(');
    // iconFile sigue mapeando lugar.png → lugar.svg y el archivo sigue ahí.
    expect(iconFile('lugar.png')).toBe('lugar.svg');
    expect(existsSync(new URL('../../public/lugar.svg', import.meta.url))).toBe(true);
    expect(read('../../public/lugar.svg')).toContain('#43A047');
  });
});
