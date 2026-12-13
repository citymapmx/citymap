import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { getT } from '../lib/constants.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

// 13 dic 2026 (Jonathan, captura de Eventos Tepic en oscuro): le gustó
// el tono del recuadro detrás del buscador de Eventos
// (rgba(6,11,20,0.82) con blur, azul casi negro #060B14) y eligió
// aplicarlo a TODAS las secciones en modo oscuro. La aurora sigue
// como acento sobre esa base y el cristal leve no cambia; el modo
// claro queda intacto.

describe('tono oscuro de secciones: #060B14 en toda la app', () => {
  it('el tema oscuro usa el tono del recuadro como fondo base', () => {
    const T = getT(true);
    expect(T.bg).toBe('#060B14');
    expect(T.glassBg).toBe('rgba(6,11,20,0.82)');
    // Superficies y bordes derivados del mismo azul, no grises neutros.
    expect(T.card).toBe('#0C1424');
    expect(T.surface).toBe('#0C1424');
    expect(T.border).toBe('#22314D');
  });

  it('el modo claro no cambia', () => {
    const T = getT(false);
    expect(T.bg).toBe('#FFFFFF');
    expect(T.card).toBe('#FFFFFF');
    expect(T.glassBg).toBe('rgba(255,255,255,0.82)');
  });

  it('la aurora vive sobre la misma base y conserva sus acentos', () => {
    const src = read('../components/ui/CosmicBackground.jsx');
    expect(src).toContain('background: light ? "transparent" : "#060B14"');
    expect(src).not.toContain('#0F172A');
    // Acentos de aurora intactos.
    expect(src).toContain('rgba(52,211,153,0.30)');
    expect(src).toContain('rgba(56,189,248,0.26)');
  });

  it('barra inferior: cristal leve con el tono, blur intacto', () => {
    const src = read('../components/BottomNav.jsx');
    expect(src).toContain('background: dark ? "rgba(6,11,20,0.82)" : "rgba(255,255,255,0.82)"');
    expect(src).toContain('backdropFilter: "blur(8px)"');
    expect(src).not.toContain('rgba(45,45,49');
  });

  it('menú, mapa y carga usan la base #060B14 en oscuro', () => {
    expect(read('../components/store/BusinessStore.jsx')).toContain("dark ? '#060B14' : '#FAFAFA'");
    expect(read('../components/store/MenuLoadingScreen.jsx')).toContain("effectiveDark ? '#060B14'");
    expect(read('../components/store/NoMenuLanding.jsx')).toContain("background: dark ? '#060B14' : '#FFFFFF'");
    const gmap = read('../components/GMap.jsx');
    expect(gmap).toContain('dark ? "#060B14" : "#f9fafb"');
    expect(gmap).not.toContain('dark ? "#18181B"');
  });

  it('el body en oscuro del sistema parte del mismo tono', () => {
    expect(read('../index.css')).toContain('--bg: #060B14;');
  });
});
