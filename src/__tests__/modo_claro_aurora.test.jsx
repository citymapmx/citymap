import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import CosmicBackground from '../components/ui/CosmicBackground.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Modo claro, variante C (3 dic 2026, elección de Jonathan en la página
// de propuestas `propuestas-modo-claro`: aurora pastel tenue en claro +
// brillo suave en las tarjetas, SIN partículas; la aurora clara se mueve
// como la oscura). Y retirada de la nieve de Navidad del modo oscuro
// (3 dic 2026, Jonathan: «quita las partículas del oscuro», corrigiendo
// «del claro»): los copos eran las únicas partículas del oscuro.
describe('modo claro: aurora pastel con el mismo movimiento que la oscura', () => {
  const src = read('../components/ui/CosmicBackground.jsx');
  const app = read('../App.jsx');

  it('la versión clara existe: tonos pastel (menta, celeste, lavanda, durazno) con opacidad SUFICIENTE para verse sobre blanco', () => {
    expect(src).toContain('rgba(134,239,172,0.55)'); // menta
    expect(src).toContain('rgba(125,211,252,0.52)'); // celeste
    expect(src).toContain('rgba(167,139,250,0.50)'); // lavanda
    expect(src).toContain('rgba(253,186,116,0.48)'); // durazno
    expect(src).toContain('rgba(94,234,212,0.46)'); // aqua-menta
    // BUG 3 dic 2026 (Jonathan: «El modo claro no tiene aurora»): con
    // alfas 0.22-0.30 el tinte MEDIDO sobre blanco era ΔRGB ≈ 5,
    // invisible en el teléfono. Los alfas claros tienen que ser altos
    // (mínimo 0.45, para que con el pulso en 0.7 el tinte siga en
    // ΔRGB ≈ 25) y con tonos más saturados que el pastel pálido de
    // antes. (La rama clara es la parte `light ? "radial-gradient..."`
    // de cada línea: la misma línea trae también la rama oscura.)
    const lightAlphas = [...src.matchAll(/light \? "radial-gradient\(ellipse, rgba\(\d+,\d+,\d+,([0-9.]+)\)/g)]
      .map((m) => parseFloat(m[1]));
    expect(lightAlphas.length).toBe(5);
    expect(Math.min(...lightAlphas)).toBeGreaterThanOrEqual(0.45);
    expect(Math.max(...lightAlphas)).toBeLessThanOrEqual(0.60);
    // Los colores oscuros siguen intactos en su rama.
    expect(src).toContain('rgba(52,211,153,0.30)');
    expect(src).toContain('rgba(56,189,248,0.26)');
  });

  it('el movimiento es EL MISMO que el de la oscura: keyframes y duraciones compartidos, sin keyframes nuevos', () => {
    // Un solo juego de 5 manchas: la clara y la oscura son las mismas
    // divs, solo cambia el color. Las duraciones aparecen una sola vez.
    const durations = [...src.matchAll(/auroraDrift(?:Alt)? (\d+)s/g)].map((m) => parseInt(m[1], 10));
    expect(durations.length).toBe(5);
    expect(Math.min(...durations)).toBeGreaterThanOrEqual(8);
    expect(Math.max(...durations)).toBeLessThanOrEqual(10);
    expect([...src.matchAll(/@keyframes aurora\w+/g)].length).toBe(2);
    expect(src).not.toContain('DriftLight');
    expect(src).not.toContain('LightDrift');
    expect(src).not.toContain('auroraLight');
    // Mismo recorrido amplio que la variante B de la oscura.
    expect(src).toMatch(/translateX\(-20%\)/);
    expect(src).toMatch(/translateX\(20%\)/);
  });

  it('la clara YA NO se monta (15 dic 2026, Jonathan: sin aurora en claro) y la oscura sigue igual', () => {
    const darkMounts = [...app.matchAll(/\{dark && <CosmicBackground( paused=\{auroraCovered\})? \/>\}/g)];
    expect(darkMounts.length).toBe(2);
    const lightMounts = [...app.matchAll(/\{!dark && <CosmicBackground light( paused=\{auroraCovered\})? \/>\}/g)];
    expect(lightMounts.length).toBe(0);
    expect(app).not.toContain('<CosmicBackground light');
  });

  it('la clara pinta transparente (sin fondo oscuro) y la oscura conserva su base', () => {
    const lightHtml = renderToStaticMarkup(<CosmicBackground light />);
    expect(lightHtml).toContain('transparent');
    expect(lightHtml).toContain('rgba(134,239,172,0.55)');
    expect(lightHtml).not.toContain('#060B14');
    expect(lightHtml).not.toContain('#0F172A');
    const darkHtml = renderToStaticMarkup(<CosmicBackground />);
    expect(darkHtml).toContain('#18181B');
    expect(darkHtml).toContain('#18181B');
  });

  it('los contenedores de la app son transparentes en ambos modos (si no, la aurora clara quedaría tapada)', () => {
    // T.bg en claro (#FFFFFF) es igual al --bg del body (#fff): hacerlos
    // transparentes no cambia nada visual, solo deja ver la aurora.
    expect(app).not.toContain('dark ? "transparent" : T.bg');
  });

  it('la clara respeta prefers-reduced-motion y no tapa el contenido, como la oscura', () => {
    expect(src).toContain('prefers-reduced-motion');
    const html = renderToStaticMarkup(<CosmicBackground light />);
    expect(html).toContain('pointer-events:none');
    expect(html).toContain('z-index:0');
    expect(html).not.toContain('z-index:-1');
  });
});

describe('modo claro: brillo que recorre las tarjetas de EVENTOS, solo en claro, más sutil', () => {
  const app = read('../App.jsx');
  const card = read('../components/cards/BusinessCard.jsx');
  const events = read('../views/EventsView.jsx');
  const peek = read('../components/home/EventPeekCarousel.jsx');

  it('el CSS del barrido existe: cada 7.5 s, más tenue (pico 0.30), y se apaga con reducir movimiento', () => {
    expect(app).toContain('@keyframes cardShineSweep');
    expect(app).toContain('cardShineSweep 7.5s');
    expect(app).toContain('rgba(255,255,255,0.30)');
    expect(app).not.toContain('rgba(255,255,255,0.55)');
    expect(app).not.toContain('cardShineSweep 5.5s');
    expect(app).toContain('.card-shine::after');
    expect(app).toContain('@media (prefers-reduced-motion: reduce) { .card-shine::after { animation: none; display: none; } }');
  });

  it('la clase SOLO se añade en las tarjetas de eventos (carrusel del inicio y lista de eventos), nunca en negocios', () => {
    // 3 dic 2026, Jonathan: «Ese resplandor lo quiero solo en los
    // eventos y un poquito más sutil. En lo demás quítalo».
    expect(card).not.toContain('card-shine');
    expect(events).toContain('"event-list-card" + (!dark ? " card-shine" : "")');
    expect(peek).toContain('!T.dark ? "card-shine"');
    // En oscuro no hay brillo: la lista de eventos no lo añade con `dark`.
    expect(events).not.toContain('(dark ? " card-shine"');
  });

  it('los 4 montajes de BusinessCard pasan dark (incluidas las tarjetas de ejemplo de /negocios)', () => {
    // BusinessLanding.jsx renderiza las tarjetas de ejemplo de cada plan
    // (Dalila, Akami, Four Seasons, SSAM). Sin dark={dark}, dark era
    // undefined en BusinessCard → !dark era true y el brillo salía
    // también en oscuro (cazado en la verificación real). Todos los
    // montajes de BusinessCard deben pasar dark.
    const landing = read('../components/BusinessLanding.jsx');
    // La línea de las tarjetas de ejemplo de cada plan (free/pro/
    // fideliza/elite) es la que monta BusinessCard 4 veces; cada una
    // debe pasar dark={dark}.
    const line = landing.split('\n').find((l) => l.includes('EJEMPLO_POR_PLAN.free'));
    expect(line).toBeTruthy();
    expect(line.split('dark={dark}').length - 1).toBe(4);
    expect(line.split('EJEMPLO_POR_PLAN.').length - 1).toBe(4);
  });
});

describe('cero partículas: ni nieve en oscuro ni nada flotando en claro', () => {
  const app = read('../App.jsx');

  it('la nieve de Navidad desapareció por completo del sitio', () => {
    expect(app).not.toContain('ChristmasSnow');
    expect(app).not.toContain('isChristmasSeason');
    expect(existsSync(new URL('../components/ui/ChristmasSnow.jsx', import.meta.url))).toBe(false);
    expect(existsSync(new URL('../__tests__/navidad_temporada.test.jsx', import.meta.url))).toBe(false);
  });

  it('no hay partículas flotantes en ningún modo (FloatingParticles se quitó en la #510 y no vuelve)', () => {
    expect(app).not.toContain('FloatingParticles');
    expect(app).not.toContain('stardust');
    const cosmic = read('../components/ui/CosmicBackground.jsx');
    expect(cosmic).not.toContain('FloatingParticles');
    expect(cosmic).not.toContain('particle');
  });
});
