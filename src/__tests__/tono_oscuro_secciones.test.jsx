import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { getT } from '../lib/constants.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

// 13 dic 2026 (Jonathan, captura de Eventos Tepic en oscuro): le gustó
// el tono del recuadro detrás del buscador de Eventos
// (rgba(6,11,20,0.82) con blur, azul casi negro) y eligió
// aplicarlo a TODAS las secciones en modo oscuro. El 15 dic 2026
// Jonathan eligió la opción B neutra «Gris suave / Grafito»: la
// base oscura es ahora el grafito #18181B y el claro el gris suave
// #F4F4F5, con la aurora intacta sobre la nueva base.

describe('tono oscuro de secciones: #18181B en toda la app', () => {
  it('el tema oscuro usa el tono del recuadro como fondo base', () => {
    const T = getT(true);
    expect(T.bg).toBe('#18181B');
    expect(T.glassBg).toBe('rgba(24,24,27,0.82)');
    // Superficies y bordes de la escala grafito de la preview B.
    expect(T.card).toBe('#27272A');
    expect(T.surface).toBe('#27272A');
    expect(T.border).toBe('#3F3F46');
  });

  it('el modo claro es el gris suave de la opción B', () => {
    const T = getT(false);
    expect(T.bg).toBe('#F4F4F5');
    expect(T.card).toBe('#FFFFFF');
    expect(T.glassBg).toBe('rgba(255,255,255,0.82)');
  });

  it('la aurora vive sobre la misma base y conserva sus acentos', () => {
    const src = read('../components/ui/CosmicBackground.jsx');
    expect(src).toContain('background: light ? "transparent" : "#18181B"');
    expect(src).not.toContain('#0F172A');
    // Acentos de aurora intactos.
    expect(src).toContain('rgba(52,211,153,0.30)');
    expect(src).toContain('rgba(56,189,248,0.26)');
  });

  it('barra inferior: fondo 0.94 exacto de la preview B, blur intacto', () => {
    const src = read('../components/BottomNav.jsx');
    expect(src).toContain('background: dark ? "rgba(24,24,27,0.94)" : "rgba(255,255,255,0.94)"');
    expect(src).toContain('backdropFilter: "blur(8px)"');
    expect(src).not.toContain('rgba(45,45,49');
  });

  it('menú, mapa y carga usan la base #18181B en oscuro', () => {
    expect(read('../components/store/BusinessStore.jsx')).toContain("dark ? '#18181B' : '#F4F4F5'");
    expect(read('../components/store/MenuLoadingScreen.jsx')).toContain("effectiveDark ? '#18181B'");
    expect(read('../components/store/NoMenuLanding.jsx')).toContain("background: dark ? '#18181B' : '#F4F4F5'");
    const gmap = read('../components/GMap.jsx');
    expect(gmap).toContain('dark ? "#18181B" : "#F4F4F5"');
    expect(gmap).not.toContain('#060B14');
  });

  it('el body en oscuro del sistema parte del mismo tono', () => {
    expect(read('../index.css')).toContain('--bg: #18181B;');
  });
});
