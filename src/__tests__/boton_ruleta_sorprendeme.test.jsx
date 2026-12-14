// Botón «Sorpréndeme»: mini ruleta que gira despacio (opción 2 de
// `propuestas-boton-ruleta`, elegida por Jonathan el 6 dic 2026).
// Solo cambia el botón junto al buscador: el dado 🎲 sale y entra la
// rueda SVG con los 8 colores del modal, 34×34, una vuelta cada 16 s,
// quieta con «Reducir movimiento». El botón sigue 40×40, transparente,
// sin borde, radio 12, en el mismo lugar, y al tocar abre el mismo
// modal; la ruleta interior del modal no se toca.
import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import MiniRouletteWheel from '../components/home/MiniRouletteWheel.jsx';
import { ROULETTE_COLORS } from '../lib/rouletteWheel.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('botón «Sorpréndeme»: mini ruleta que gira despacio (opción 2)', () => {
  const heroSrc = read('../components/home/HomeHero.jsx');
  const wheelSrc = read('../components/home/MiniRouletteWheel.jsx');
  const modalSrc = read('../components/SurpriseModal.jsx');

  it('el botón sigue en el mismo lugar y con la misma caja, solo cambia el contenido', () => {
    expect(heroSrc).toContain('MiniRouletteWheel');
    expect(heroSrc).not.toContain('🎲');
    // Misma caja del botón de siempre: 40×40, transparente, sin borde, radio 12.
    expect(heroSrc).toContain('width: 40, height: 40');
    expect(heroSrc).toContain("background: 'transparent', border: 0, borderRadius: 12");
    // Sigue junto al buscador (gap 6) y solo visible sin búsqueda, con el mismo onClick.
    expect(heroSrc).toContain("{!search && onSurprise && <button");
    expect(heroSrc).toContain('onClick={onSurprise}');
    expect(heroSrc).toContain('aria-label={t("home_sorprendeme", "Sorpréndeme")}');
  });

  it('la rueda usa los 8 colores del modal y la geometría de la maqueta', () => {
    expect(wheelSrc).toContain('ROULETTE_COLORS');
    expect(ROULETTE_COLORS).toEqual(['#F59E0B', '#EF4444', '#10B981', '#3B82F6', '#8B5CF6', '#EC4899', '#14B8A6', '#F97316']);
    // SVG de 34×34 con viewBox 0 0 100 100, 8 segmentos de 45°, radio 47, borde blanco de 2.
    expect(wheelSrc).toContain('width={34} height={34}');
    expect(wheelSrc).toContain('viewBox="0 0 100 100"');
    expect(wheelSrc).toContain('const RADIUS = 47');
    expect(wheelSrc).toContain('i * 45');
    expect(wheelSrc).toContain('stroke="#fff" strokeWidth={2}');
    // Centro blanco r=14.5 con punto azul #1D7FE3 r=4.6. Sin sombra
    // desde el 14 dic 2026 (Jonathan): la ruleta del buscador va plana.
    expect(wheelSrc).toContain('r={14.5}');
    expect(wheelSrc).toContain('r={4.6} fill="#1D7FE3"');
    expect(wheelSrc).not.toContain('drop-shadow');
    // Sin puntero ni texto: solo los 8 segmentos y el centro.
    expect(wheelSrc).not.toContain('pointer');
    expect(wheelSrc).not.toContain('<text');
  });

  it('la rueda gira una vuelta cada 16 s y se queda quieta con «Reducir movimiento»', () => {
    expect(wheelSrc).toContain('animation: wheelspin 16s linear infinite');
    expect(wheelSrc).toContain('@keyframes wheelspin');
    expect(wheelSrc).toContain('rotate(360deg)');
    expect(wheelSrc).toContain('transform-origin: 50% 50%');
    expect(wheelSrc).toContain('@media (prefers-reduced-motion: reduce)');
    expect(wheelSrc).toContain('animation: none');
  });

  it('la rueda se ve: 8 cuñas distintas con los 8 colores, sin cuñas vacías', () => {
    const html = renderToStaticMarkup(<MiniRouletteWheel />);
    expect(html).toContain('mini-roulette-wheel');
    expect(html).toContain('viewBox="0 0 100 100"');
    for (const color of ROULETTE_COLORS) {
      expect(html).toContain(`fill="${color}"`);
    }
    // 8 cuñas + centro blanco + punto azul = 8 paths y 2 círculos.
    expect((html.match(/<path /g) || []).length).toBe(8);
    expect((html.match(/<circle /g) || []).length).toBe(2);
  });

  it('la ruleta interior del modal no se tocó', () => {
    expect(modalSrc).toContain('ROULETTE_SPIN_MS');
    expect(modalSrc).toContain('wheelRotationForSegment');
    expect(modalSrc).toContain("t('modal_ruleta_cayo_en', '¡Cayó en {categoria}!')");
    expect(modalSrc).not.toContain('MiniRouletteWheel');
  });
});
