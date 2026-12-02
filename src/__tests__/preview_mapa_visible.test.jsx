// Preview del mapa visible de verdad (2 dic 2026, bug de la #523).
//
// Causa raíz: el botón empezaba en `display: none` hasta `onLoad` y la
// imagen llevaba `loading="lazy"`. Una imagen lazy dentro de un subárbol
// `display: none` NUNCA se descarga en el navegador (no tiene caja,
// nunca intersecta el viewport), así que `onLoad` nunca se disparaba y
// la preview quedaba invisible PARA SIEMPRE, en todos los negocios —
// aunque la imagen existiera en Storage (caso Restaurante Casa Luna).
// El arreglo: el botón siempre se renderiza y reserva el espacio 16/9,
// la imagen carga ansiosa y entra con fundido 0→1, y solo `onError`
// (404) esconde el bloque entero.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('la preview del mapa se ve (bug display:none + lazy de la #523)', () => {
  const preview = read('../components/detail/BusinessMapPreview.jsx');

  it('el botón nunca empieza en display:none: siempre se renderiza', () => {
    expect(preview).not.toContain("display: loaded ? 'block' : 'none'");
    expect(preview).toContain("display: 'block'");
  });

  it('la imagen no es lazy: carga ansiosa para que onLoad se dispare', () => {
    // El comentario del componente cita el código viejo, así que se
    // verifica sobre la etiqueta <img> misma, no sobre todo el archivo.
    const imgTag = preview.split('<img')[1].split('/>')[0];
    expect(imgTag).not.toContain('loading');
    expect(preview).toContain('onLoad={() => setLoaded(true)}');
  });

  it('la imagen entra con fundido de opacidad 0→1 al cargar', () => {
    expect(preview).toContain('opacity: loaded ? 1 : 0');
    expect(preview).toContain("transition: 'opacity 300ms ease'");
  });

  it('el espacio 16/9 se reserva desde el inicio (sin salto de contenido)', () => {
    expect(preview).toContain("aspectRatio: '16 / 9'");
  });

  it('solo el fallo de carga esconde el bloque (404 → null, sin hueco)', () => {
    expect(preview).toContain('onError={() => setFailed(true)}');
    expect(preview).toContain('if (!business || !url || failed) return null');
  });

  it('el emoji del pin también entra con el fundido, encima de la imagen', () => {
    const emoji = preview.split('Pin con el emoji del negocio')[1];
    expect(emoji).toContain('opacity: loaded ? 1 : 0');
  });

  it('nada más cambió: mismo 16/9, mismo emoji, mismo tap a nuestro mapa', () => {
    expect(preview).toContain('bizEmoji(business');
    expect(preview).toContain('onClick={(e) => onOpenMap?.(e)}');
    expect(preview).toContain('mapPreviewUrl(business, SUPABASE_URL)');
    expect(preview).not.toContain('googleapis');
  });
});
