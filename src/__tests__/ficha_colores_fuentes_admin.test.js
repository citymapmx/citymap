// Color y fuente de la ficha (16 dic 2026, Jonathan): los 16 colores
// numerados de la preview con textura sutil + fuentes, asignables
// SOLO desde el admin. El formulario del dueño no los trae ni los
// pisa al guardar; sin color/fuente la ficha queda como hoy.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  DETAIL_THEMES, DETAIL_FONTS,
  detailThemeFor, detailFontFor, detailThemeBackground,
} from '../lib/detailThemes.js';

const detail = readFileSync('src/views/DetailView.jsx', 'utf8');
const admin = readFileSync('src/components/admin/AdminBizTab.jsx', 'utf8');
const owner = readFileSync('src/components/AddBizModal.jsx', 'utf8');
const sql = readFileSync('scripts/sql/add_detail_theme_font_columns.sql', 'utf8');

describe('ficha: 16 colores y fuentes, solo admin', () => {
  it('son los 16 colores numerados de la preview, con textura sutil', () => {
    expect(DETAIL_THEMES).toHaveLength(16);
    expect(DETAIL_THEMES.map(t => t.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
    // Los dos que pidió primero, con los valores exactos de la preview
    const verde = detailThemeFor('verde-mate');
    expect(verde.n).toBe(2);
    expect(verde.bg).toBe('linear-gradient(165deg,#26392C,#16241B 70%)');
    expect(verde.color).toBe('#F3F7F0');
    const piedra = detailThemeFor('piedra-oscura');
    expect(piedra.n).toBe(4);
    expect(piedra.bg).toBe('linear-gradient(160deg,#2B2B2B,#171717 65%)');
    expect(piedra.tex).toBe(0.12);
    for (const t of DETAIL_THEMES) {
      expect(t.tex).toBeGreaterThan(0);
      expect(t.tex).toBeLessThanOrEqual(0.12);
      expect(detailThemeBackground(t)).toContain('feTurbulence');
      expect(detailThemeBackground(t)).toContain(t.bg);
    }
    // Los claros (3, 13, 14) llevan texto oscuro; el resto, claro
    expect(DETAIL_THEMES.filter(t => !t.dark).map(t => t.n)).toEqual([3, 13, 14]);
    expect(detailThemeFor(null)).toBeNull();
    expect(detailThemeFor('inventado')).toBeNull();
  });

  it('fuentes del nombre/títulos, sin tocar el cuerpo', () => {
    expect(DETAIL_FONTS.map(f => f.id)).toEqual([
      'geist', 'dm-sans', 'montserrat', 'playfair', 'lora', 'bebas', 'caveat', 'space-grotesk',
    ]);
    expect(detailFontFor('playfair').stack).toContain('Playfair Display');
    expect(detailFontFor(null)).toBeNull();
    expect(detail).toContain('"--heading": detailFont.stack');
  });

  it('la ficha aplica color+textura y sin color queda como hoy', () => {
    expect(detail).toContain('detailThemeFor(business.detail_theme)');
    expect(detail).toContain('detailThemeBackground(detailTheme)');
    expect(detail).toContain('backgroundBlendMode: detailTheme ? "overlay" : undefined');
    expect(detail).toContain('const sheetDark = detailTheme ? detailTheme.dark : dark;');
    expect(detail).toContain('detailTheme ? detailTheme.btn');
  });

  it('solo el admin los cambia: selector en Admin, nada en el dueño', () => {
    expect(admin).toContain('Color de la ficha (solo admin)');
    expect(admin).toContain('Fuente del nombre y títulos (solo admin)');
    expect(admin).toContain('detail_theme: bizForm.detail_theme || null');
    expect(admin).toContain('detail_font: bizForm.detail_font || null');
    expect(admin).toContain('DETAIL_THEMES.map');
    expect(admin).toContain('DETAIL_FONTS.map');
    // El formulario del dueño ni los muestra ni los manda: su guardado
    // parcial no pisa lo que asignó el admin.
    expect(owner).not.toContain('detail_theme');
    expect(owner).not.toContain('detail_font');
  });

  it('SQL de las columnas, con guardado que avisa si falta', () => {
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS detail_theme TEXT');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS detail_font TEXT');
    expect(admin).toContain('add_detail_theme_font_columns.sql');
  });
});
