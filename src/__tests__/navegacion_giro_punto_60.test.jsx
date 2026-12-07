import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  NAV_ARROW_SCREEN_FRACTION,
  navArrowOffsetPx,
} from '../lib/navigation.js';
import { NAV_COMPASS_LONG_PRESS_MS } from '../components/map/MapCompass.jsx';

const gmapSrc = readFileSync(new URL('../components/GMap.jsx', import.meta.url), 'utf8');
const compassSrc = readFileSync(new URL('../components/map/MapCompass.jsx', import.meta.url), 'utf8');
const i18nEs = readFileSync(new URL('../lib/i18n.js', import.meta.url), 'utf8');
const i18nEn = readFileSync(new URL('../lib/i18n-en.js', import.meta.url), 'utf8');

// 6 dic 2026 (Jonathan: el mapa no giraba y la ruta iba hacia
// abajo): el giro ya existía, pero cada tap en la brújula alternaba
// girado/norte arriba y tocarla para recentrarse dejaba el mapa en
// norte arriba para el resto del viaje. Ahora el tap recentra y
// vuelve al giro con el rumbo; el norte arriba es solo por pulsación
// larga y se ve con una insignia «N». Y la flecha pasa del 72% al
// 60% del alto (Jonathan: más centrada).

describe('punto al 60% del alto en navegación', () => {
  it('la fracción es 0.60 y el desplazamiento es el 10% del alto', () => {
    expect(NAV_ARROW_SCREEN_FRACTION).toBe(0.60);
    expect(navArrowOffsetPx(1000)).toBe(100);
    expect(navArrowOffsetPx(390)).toBe(39);
  });

  it('GMap no menciona ya el 72% como posición de la flecha', () => {
    expect(gmapSrc).not.toContain('al 72% del alto');
    expect(gmapSrc).not.toContain('destino al 72%');
  });
});

describe('brújula en navegación: tap recentra y vuelve al giro', () => {
  it('recenterOnUser pone norte arriba en false, no alterna', () => {
    const start = gmapSrc.indexOf('const recenterOnUser = (opts) => {');
    expect(start).toBeGreaterThan(-1);
    const end = gmapSrc.indexOf('\n  };', start);
    const fn = gmapSrc.slice(start, end);
    expect(fn).toContain('setNavNorthUp(false)');
    expect(fn).not.toContain('setNavNorthUp((v) => !v)');
    // Sigue recentrando a zoom 18 y reanudando el seguimiento.
    expect(fn).toContain('navFollowRef.current = true');
    expect(fn).toContain('map.current.setZoom(18)');
    expect(fn).toContain('refreshMapTiles()');
    // MAPA-N10 (tanda 2): la pulsación larga recentra ADEMÁS de
    // alternar el norte arriba, así que el reseteo del modo se salta
    // con keepNorthUp.
    expect(fn).toContain('if (!opts?.keepNorthUp) setNavNorthUp(false);');
  });

  it('el único alternador es toggleNorthUp, cableado a la pulsación larga', () => {
    expect(gmapSrc).toContain('const toggleNorthUp = () => {');
    expect(gmapSrc).toContain('onToggleNorthUp={toggleNorthUp}');
    expect(gmapSrc.match(/setNavNorthUp\(\(v\) => !v\)/g)).toHaveLength(1);
  });
});

describe('brújula en navegación: pulsación larga para norte arriba', () => {
  it('la pulsación larga dura 600 ms y dispara onToggleNorthUp', () => {
    expect(NAV_COMPASS_LONG_PRESS_MS).toBe(600);
    expect(compassSrc).toContain('NAV_COMPASS_LONG_PRESS_MS');
    expect(compassSrc).toContain('onToggleNorthUp');
    expect(compassSrc).toContain('setTimeout(() => {');
    expect(compassSrc).toContain('longPressedRef.current = true');
    expect(compassSrc).toContain('onToggleNorthUp()');
  });

  it('el temporizador se cancela al soltar, salir o cancelar el gesto', () => {
    expect(compassSrc).toContain('onPointerUp={clearLongPressTimer}');
    expect(compassSrc).toContain('onPointerLeave={clearLongPressTimer}');
    expect(compassSrc).toContain('onPointerCancel={clearLongPressTimer}');
  });

  it('el click que sigue a la pulsación larga se traga (no recentra ni devuelve el giro)', () => {
    expect(compassSrc).toContain('if (longPressedRef.current) {');
    expect(compassSrc).toContain('onClick={handleCompassClick}');
  });

  it('la pulsación larga no abre el menú de contexto del sistema', () => {
    expect(compassSrc).toContain('onContextMenu=');
    expect(compassSrc).toContain('e.preventDefault()');
  });
});

describe('brújula en navegación: el modo norte arriba se ve', () => {
  it('con norte arriba el botón lleva una insignia «N» además del fondo destacado', () => {
    expect(compassSrc).toContain('northUpActive && (');
    expect(compassSrc).toContain('>N</span>');
    expect(compassSrc).toContain("background: '#2563eb'");
  });

  it('las etiquetas dicen qué hace el tap y cómo se entra a norte arriba (ES y EN)', () => {
    for (const dict of [i18nEs, i18nEn]) {
      expect(dict).toContain('mapa_brujula_centrar_giro');
      expect(dict).toContain('mapa_brujula_norte_arriba');
    }
    expect(compassSrc).toContain("t('mapa_brujula_centrar_giro'");
    expect(compassSrc).toContain("t('mapa_brujula_norte_arriba'");
  });
});
