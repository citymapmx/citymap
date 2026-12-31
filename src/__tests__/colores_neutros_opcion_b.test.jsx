import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { getT } from '../lib/constants.js';
import { buildMapStyles } from '../lib/mapStyles.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

// Opción B neutra «Gris suave / Grafito» (15 dic 2026, elección de
// Jonathan en la preview de colores neutros claro/oscuro, pantalla
// de inicio con Restaurante Alcalde, El Pastor del Rica y Vulcanos
// Chapalita). Valores exactos de la preview:
//   claro:  fondo #F4F4F5, superficie #FFFFFF, texto #18181B,
//           muted #71717A, borde/chip #E4E4E7,
//           barra rgba(255,255,255,0.94)
//   oscuro: fondo #18181B, superficie #27272A, texto #FAFAFA,
//           muted #A1A1AA, borde/chip #3F3F46,
//           barra rgba(24,24,27,0.94)
// La píldora activa invierte texto/fondo. La aurora no se quita ni
// se degrada: mismas manchas sobre la nueva base grafito.

describe('opción B neutra: tema central exacto de la preview', () => {
  it('claro: gris suave', () => {
    const T = getT(false);
    expect(T.bg).toBe('#F4F4F5');
    expect(T.white).toBe('#FFFFFF');
    expect(T.card).toBe('#FFFFFF');
    expect(T.surface).toBe('#FFFFFF');
    expect(T.text).toBe('#18181B');
    expect(T.sub).toBe('#71717A');
    expect(T.border).toBe('#E4E4E7');
    expect(T.green).toBe('#18181B');
    expect(T.greenL).toBe('#E4E4E7');
    expect(T.iconBg).toBe('#E4E4E7');
  });

  it('oscuro: grafito', () => {
    const T = getT(true);
    expect(T.bg).toBe('#18181B');
    expect(T.white).toBe('#27272A');
    expect(T.card).toBe('#27272A');
    expect(T.surface).toBe('#27272A');
    expect(T.text).toBe('#FAFAFA');
    expect(T.sub).toBe('#A1A1AA');
    expect(T.border).toBe('#3F3F46');
    expect(T.green).toBe('#FAFAFA');
    expect(T.greenL).toBe('#3F3F46');
    expect(T.iconBg).toBe('#3F3F46');
  });

  it('sin restos del esquema azul anterior en el tema', () => {
    const src = read('../lib/constants.js');
    for (const old of ['#060B14', '#0C1424', '#16233A', '#22314D', '#A8B6C8', '#0F1A14']) {
      expect(src).not.toContain(old);
    }
  });
});

describe('opción B neutra: superficies principales', () => {
  it('barra inferior con fondo 0.94, borde, chip activo y muted de la preview', () => {
    const nav = read('../components/BottomNav.jsx');
    expect(nav).toContain('background: dark ? "rgba(24,24,27,0.94)" : "rgba(255,255,255,0.94)"');
    expect(nav).toContain('borderTop: dark ? "1px solid #3F3F46" : "1px solid #E4E4E7"');
    expect(nav).toContain('background: isHome ? HOME_BUTTON_BACKGROUND : isActive ? (dark ? "#3F3F46" : "#E4E4E7") : "none"');
    expect(nav).toContain('(dark ? "#FAFAFA" : "#18181B") : (dark ? "#A1A1AA" : "#71717A")');
  });

  it('buscador del inicio: superficie neutra, sin degradado azul/violeta', () => {
    const hero = read('../components/home/HomeHero.jsx');
    expect(hero).toContain("background: ${dark ? '#27272A' : '#FFFFFF'};");
    expect(hero).toContain("border: ${dark ? '1px solid #3F3F46' : '1px solid #E4E4E7'};");
    expect(hero).not.toContain('rgba(56,150,255');
    expect(hero).not.toContain('rgba(150,90,255');
    const bar = read('../components/home/DebouncedSearchBar.jsx');
    expect(bar).toContain("color: dark ? '#A1A1AA' : '#71717A'");
    expect(bar).not.toContain('#60A5FA');
    expect(bar).not.toContain('#1D4ED8');
  });

  it('categorías del inicio: superficie y activa invertida como la preview', () => {
    const hero = read('../components/home/HomeHero.jsx');
    expect(hero).toContain('background: isActive ? (dark ? "#FAFAFA" : "#18181B") : (dark ? "#27272A" : "#FFFFFF")');
    expect(hero).toContain('color: isActive ? (dark ? "#18181B" : "#F4F4F5") : (dark ? "#FAFAFA" : "#18181B")');
  });

  it('tarjetas de negocio: superficie y borde del tema en ambos modos', () => {
    const card = read('../components/cards/BusinessCard.jsx');
    expect(card).toContain('background: T.white');
    expect(card).toContain('border: `1px solid ${T.border}`');
    expect(card).not.toContain('#52525B');
  });

  it('mapa: fondo grafito/gris suave y respaldo raster neutro', () => {
    const gmap = read('../components/GMap.jsx');
    expect(gmap).toContain('backgroundColor: dark ? "#18181B" : "#F4F4F5"');
    const dark = JSON.stringify(buildMapStyles(true));
    expect(dark).toContain('#18181B');
    expect(dark).toContain('#27272A');
    expect(dark).toContain('#3F3F46');
    expect(dark).not.toContain('#1D2C3D');
    const light = JSON.stringify(buildMapStyles(false));
    expect(light).toContain('#F4F4F5');
    expect(light).toContain('#E4E4E7');
  });

  it('panel del negocio ya nace en la paleta B', () => {
    const panel = read('../views/OwnerPanelView.jsx');
    expect(panel).toContain("background: dark ? '#18181B' : '#F4F4F5'");
  });
});

describe('opción B neutra: la aurora sigue intacta sobre el grafito', () => {
  it('base grafito en oscuro, transparente en claro, mismas 5 manchas', () => {
    const src = read('../components/ui/CosmicBackground.jsx');
    expect(src).toContain('background: light ? "transparent" : "#18181B"');
    expect(src).not.toContain('#060B14');
    expect([...src.matchAll(/className="aurora-blob"/g)]).toHaveLength(5);
    // Mismos tonos y alfas de siempre, en claro y en oscuro.
    for (const blob of [
      'rgba(52,211,153,0.30)', 'rgba(56,189,248,0.26)', 'rgba(45,212,191,0.20)',
      'rgba(134,239,172,0.55)', 'rgba(125,211,252,0.52)',
    ]) {
      expect(src).toContain(blob);
    }
    expect(src).toContain('filter: blur(36px)');
  });
});
