import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

// Icono Android igual al de iOS (pin negro sobre blanco, PR #825) y PNG
// 512 para la ficha de Play. Los binarios no viajan en el repo: se generan
// en cada build:android desde el mismo pin maestro que iOS.
const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('icono Android estilo iOS', () => {
  it('build:android genera los iconos antes de compilar', () => {
    expect(read('../../scripts/build-android.mjs')).toContain('generar-iconos-android.mjs');
  });

  it('usa el mismo pin maestro que iOS, sin deformar', () => {
    const script = read('../../scripts/generar-iconos-android.mjs');
    expect(script).toContain('public/apple-touch-icon.png');
    expect(script).toContain('.trim()');
    // Solo se escala por ancho: la proporción original se conserva.
    expect(script).not.toMatch(/resize\(\{\s*width:[^}]*height:/);
  });

  it('cubre legacy, redondo, adaptativo y el PNG 512 de Play', () => {
    const script = read('../../scripts/generar-iconos-android.mjs');
    for (const name of [
      'ic_launcher.png',
      'ic_launcher_round.png',
      'ic_launcher_background.png',
      'ic_launcher_foreground.png',
      'android/play-store-icon-512.png',
    ]) {
      expect(script).toContain(name);
    }
    for (const density of ['ldpi', 'mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
      expect(script).toContain(`mipmap-${density}`);
    }
  });
});
