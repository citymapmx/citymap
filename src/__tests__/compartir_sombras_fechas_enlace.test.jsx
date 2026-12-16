// Compartir sin sombras raras, fechas centradas y enlace que
// resalta (16 dic 2026, Jonathan, captura del Post para Instagram
// de Jaguares vs Charros): «Se ven raras esas sombras, centra las
// fechas de los eventos en esa imagen y quiero que resalte más el
// botón de compartir enlace».
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(join(here, rel), 'utf8');

describe('compartir: sombras, fechas centradas y enlace', () => {
  const sheet = read('../components/EventShareCardSheet.jsx');
  const poster = read('../components/events/SportsSharePoster.jsx');
  const lib = read('../lib/eventShareCard.js');

  it('la vista previa del carrusel ya no lleva la sombra recortada', () => {
    // El hueco mide lo mismo de ancho que la tarjeta y más alto
    // que Post: la sombra se recortaba en los lados y solo se
    // veían franjas grises arriba y abajo.
    expect(sheet).not.toContain("boxShadow: '0 10px 30px rgba(0,0,0,0.25)'");
    expect(sheet).toContain("border: `1px solid ${dark ? '#3F3F46' : '#E4E4E7'}`");
  });

  it('la fecha de cada juego va centrada en su fila, en vista previa y PNG', () => {
    expect(poster).toContain("gridTemplateColumns: '1fr auto 1fr'");
    expect(poster).toContain("textAlign: 'center', justifySelf: 'center'");
    // Canvas: la fecha se dibuja en el centro del póster.
    expect(lib).toContain('ctx.fillText(String(game.dateLine).toUpperCase(), cx,');
  });

  it('«Compartir enlace» resalta con el color del reproductor de Apple Music', () => {
    for (const rel of [
      '../components/EventShareCardSheet.jsx',
      '../components/ShareCardSheet.jsx',
      '../components/ExperienceShareCardSheet.jsx',
    ]) {
      const src = read(rel);
      const idx = src.lastIndexOf('Compartir enlace');
      const before = src.slice(src.lastIndexOf('<button', idx), idx);
      // #FA2D48: el rojo del reproductor de Apple Music que
      // pidió Jonathan («el color que usamos para el reproductor
      // de imusic»), con texto blanco, en las tres hojas.
      expect(before).toContain("background: '#FA2D48'");
      expect(before).toContain("color: '#FFFFFF'");
      expect(before).toContain('fontWeight: 800');
      expect(before).not.toContain("background: 'transparent'");
    }
  });
});
