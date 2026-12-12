// Madrid seguía viejo tras la #694 y la #697 (11 dic 2026, 22:00):
// la #697 puso ?cg_v=<despliegue> en el salto por ruta
// (crossDomainCityUrl), pero Jonathan entra a Madrid por el selector
// de ciudades (globo → CountryPickerDropdown.handleSelectCity →
// citySelectionTarget en domain.js), y ese salto NO llevaba cg_v.
// La WebView reusaba su copia guardada de citymap.world y el diseño
// viejo se quedaba, aunque Guadalajara (.mx) sí cargaba lo nuevo.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { citySelectionTarget } from '../lib/domain.js';

const cities = [
  { slug: 'tepic', country_code: 'mx' },
  { slug: 'guadalajara', country_code: 'mx' },
  { slug: 'madrid', country_code: 'es' },
  { slug: 'paris', country_code: 'fr' },
];

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe('selector de ciudades: el salto entre dominios lleva cg_v', () => {
  it('en .mx, elegir Madrid salta a .world con la versión del despliegue', () => {
    expect(citySelectionTarget('madrid', cities, '12345'))
      .toEqual({ crossDomain: true, url: 'https://www.citymap.world/es/madrid?cg_v=12345' });
    expect(citySelectionTarget('paris', cities, '12345'))
      .toEqual({ crossDomain: true, url: 'https://www.citymap.world/fr/paris?cg_v=12345' });
  });

  it('en .mx, una ciudad mexicana sigue interna, sin salto', () => {
    expect(citySelectionTarget('tepic', cities, '12345'))
      .toEqual({ crossDomain: false, url: null });
  });

  it('en .world, elegir Tepic salta a .mx también con cg_v', async () => {
    vi.stubGlobal('window', { location: { hostname: 'www.citymap.world' } });
    vi.resetModules();
    const worldDomain = await import('../lib/domain.js');
    expect(worldDomain.citySelectionTarget('tepic', cities, '12345'))
      .toEqual({ crossDomain: true, url: 'https://citymap.mx/tepic?cg_v=12345' });
    expect(worldDomain.citySelectionTarget('madrid', cities, '12345'))
      .toEqual({ crossDomain: false, url: null });
  });

  it('sin id de despliegue la URL queda como siempre (dev/tests)', () => {
    expect(citySelectionTarget('madrid', cities, ''))
      .toEqual({ crossDomain: true, url: 'https://www.citymap.world/es/madrid' });
  });

  it('el selector usa citySelectionTarget (el camino real de Jonathan)', () => {
    const picker = readFileSync(
      new URL('../components/CountryPickerDropdown.jsx', import.meta.url), 'utf8');
    expect(picker).toContain('citySelectionTarget(city?.slug, cities)');
    expect(picker).toContain('window.location.href = target.url');
  });
});
