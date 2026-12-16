// Sombra tras «VER MENÚ» (16 dic 2026, Jonathan, captura de
// Donatella en verde mate): no era la sombra del botón —el botón no
// lleva boxShadow—, era la costura entre la tarjeta superior
// (degradado+grano del color) y el resto de la ficha (sólido). El
// degradado terminaba más oscuro que el sólido y el corte se marcaba
// como una sombra horizontal justo al pie del botón.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  DETAIL_THEMES, detailThemeFor, detailThemeNoise,
} from '../lib/detailThemes.js';

const detail = readFileSync('src/views/DetailView.jsx', 'utf8');

describe('ficha con color: sin costura tras VER MENÚ', () => {
  it('cada degradado termina exacto en su sólido', () => {
    for (const t of DETAIL_THEMES) {
      const hexes = t.bg.match(/#[0-9A-Fa-f]{6}/g);
      expect(hexes[hexes.length - 1]).toBe(t.solid);
    }
    // El caso de la captura: verde mate de Donatella
    const verde = detailThemeFor('verde-mate');
    expect(verde.bg).toContain(verde.solid);
  });

  it('el grano sigue en el contenedor que desplaza, sobre el sólido', () => {
    expect(detail).toContain('detailThemeNoise(detailTheme)');
    expect(detail).toContain('backgroundColor: dBg');
    expect(detailThemeNoise(detailThemeFor('verde-mate'))).toContain('feTurbulence');
  });

  it('el botón VER MENÚ sigue sin sombra propia', () => {
    const i = detail.indexOf("detalle_ver_menu', 'VER MENÚ'");
    const boton = detail.slice(detail.lastIndexOf('<m.button', i), i);
    expect(boton).not.toContain('boxShadow');
  });
});
