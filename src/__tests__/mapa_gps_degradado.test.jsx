import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Mapa (MAPA-M10 + MAPA-M12): `ratingStr` era una variable muerta en
// «Cerca de ti» (se calculaba y nunca se pintaba), y el degradado de
// GPS a baja precisión nunca volvía a alta; POSITION_UNAVAILABLE
// tampoco degradaba.
describe('mapa: sin ratingStr muerta y GPS que recupera la alta precisión', () => {
  const mapSrc = read('../views/MapView.jsx');
  const navSrc = read('../lib/navigation.js');

  it('ratingStr y hasRating ya no existen en «Cerca de ti» (MAPA-M10)', () => {
    expect(mapSrc).not.toContain('ratingStr');
    expect(mapSrc).not.toContain('hasRating');
  });

  it('existe el umbral de recuperación: 3 fixes buenos seguidos (MAPA-M12)', () => {
    expect(navSrc).toContain('NAV_LOW_ACCURACY_RECOVER_FIXES = 3');
    expect(mapSrc).toContain('NAV_LOW_ACCURACY_RECOVER_FIXES');
    expect(mapSrc).toContain('NAV_BAD_FIX_ACCURACY_METERS');
  });

  it('con fixes buenos seguidos se vuelve a alta precisión', () => {
    expect(mapSrc).toContain('goodFixStreakRef');
    expect(mapSrc).toContain('setNavLowAccuracy(false)');
    // Un fix malo resetea la racha (un bueno aislado no basta).
    expect(mapSrc).toContain('goodFixStreakRef.current = 0;');
  });

  it('POSITION_UNAVAILABLE degrada a baja precisión en vez de quedarse colgado', () => {
    expect(mapSrc).toContain('if (code === 2)');
    // El aviso sigue siendo uno solo por sesión.
    expect(mapSrc).toContain('gpsErrorToastedRef.current.has(2)');
  });
});
