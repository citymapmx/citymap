// Primera transición a citymap.world desde una copia vieja (11 dic 2026):
// la recarga de la #694 vive en el JS nuevo y nunca corre si la copia
// guardada de .world sirve el HTML viejo. El salto desde .mx (que sí
// trae lo nuevo) lleva ?cg_v=<id del despliegue> para forzar HTML fresco.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { crossDomainCityUrl, withCrossDomainVersion } from '../lib/seoRoutes.js';

describe('salto entre dominios con versión del despliegue', () => {
  it('de .mx a Madrid lleva cg_v con el id del despliegue', () => {
    expect(crossDomainCityUrl('/madrid', false, '', '12345'))
      .toBe('https://www.citymap.world/es/madrid?cg_v=12345');
  });

  it('de .world a una ciudad mexicana también lleva cg_v', () => {
    expect(crossDomainCityUrl('/es/guadalajara', true, '', '12345'))
      .toBe('https://citymap.mx/guadalajara?cg_v=12345');
  });

  it('respeta el search existente y agrega cg_v con &', () => {
    expect(crossDomainCityUrl('/madrid', false, '?vista=mapa', '9'))
      .toBe('https://www.citymap.world/es/madrid?vista=mapa&cg_v=9');
  });

  it('sin id de despliegue la URL queda como siempre (dev/tests)', () => {
    expect(crossDomainCityUrl('/madrid', false, '', ''))
      .toBe('https://www.citymap.world/es/madrid');
    expect(withCrossDomainVersion('https://www.citymap.world/es/madrid', null))
      .toBe('https://www.citymap.world/es/madrid');
  });

  it('en su propio dominio no salta, con o sin versión', () => {
    expect(crossDomainCityUrl('/es/madrid', true, '', '12345')).toBeNull();
    expect(crossDomainCityUrl('/guadalajara', false, '', '12345')).toBeNull();
  });

  it('vite inyecta el id del despliegue y el SW excluye cg_v del fallback', () => {
    const vite = readFileSync(new URL('../../vite.config.js', import.meta.url), 'utf8');
    expect(vite).toContain('VITE_BUILD_ID');
    expect(vite).toContain('cg_v');
    expect(vite).toMatch(/navigateFallbackDenylist:.*cg_v/);
  });

  it('App quita cg_v de la URL al aterrizar, sin recargar', () => {
    const app = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
    expect(app).toContain("params.delete('cg_v')");
    expect(app).toContain('history.replaceState');
  });
});
