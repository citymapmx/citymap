import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { currencyForCity } from '../lib/domain.js';

// Leyenda USD al pie del menú (11 dic 2026, Jonathan, opción A «Solo
// al pie, solo en dólares»): los menús extranjeros van en dólares y
// los mexicanos en pesos (decisión 11 dic 00:29). Al final del menú,
// debajo de la última categoría, aparece: «Los precios están en
// dólares (USD) y pueden variar por el tipo de cambio.» Solo en menús
// USD; los mexicanos no llevan leyenda y quedan exactamente igual.
// La moneda sale de la ciudad del negocio con el mismo helper que
// tours y experiencias (currencyForCity en domain.js).
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const storeSrc = read('../components/store/BusinessStore.jsx');

const LEYENDA = 'Los precios están en dólares (USD) y pueden variar por el tipo de cambio.';

const CITIES = [
  { slug: 'guadalajara', country_code: 'mx' },
  { slug: 'tepic', country_code: 'mx' },
  { slug: 'new-york', country_code: 'us' },
  { slug: 'madrid', country_code: 'es' },
  { slug: 'paris', country_code: 'fr' },
];

describe('Menú: leyenda USD al pie', () => {
  it('el texto exacto de la leyenda está en BusinessStore', () => {
    expect(storeSrc).toContain(LEYENDA);
  });

  it('la leyenda solo se muestra cuando la moneda del menú es USD', () => {
    expect(storeSrc).toContain("menuCurrency === 'USD'");
    expect(storeSrc).not.toContain("menuCurrency === 'MXN'");
  });

  it('la moneda sale de la ciudad del negocio con currencyForCity', () => {
    expect(storeSrc).toContain("import { currencyForCity } from '../../lib/domain.js'");
    expect(storeSrc).toContain('currencyForCity(business?.city_slug, cities || [])');
    // Selector fino (tanda 3): cities sin suscribirse a todo el store.
    expect(storeSrc).toContain('const cities = useDataStore(s => s.cities);');
  });

  it('la leyenda va al pie, después del aviso legal y antes del logo', () => {
    const avisoIdx = storeSrc.indexOf('Aviso legal:');
    const leyendaIdx = storeSrc.indexOf(LEYENDA);
    const logoIdx = storeSrc.indexOf('src="/citymap.mx.png"');
    expect(avisoIdx).toBeGreaterThan(-1);
    expect(leyendaIdx).toBeGreaterThan(avisoIdx);
    expect(logoIdx).toBeGreaterThan(leyendaIdx);
  });

  it('la leyenda vive en el pie del menú (bloque de categorías con contenido)', () => {
    const pieIdx = storeSrc.indexOf('filteredCategories.length > 0');
    const leyendaIdx = storeSrc.indexOf(LEYENDA);
    expect(pieIdx).toBeGreaterThan(-1);
    expect(leyendaIdx).toBeGreaterThan(pieIdx);
  });

  it('la moneda que decide la leyenda: Nueva York y Madrid en USD, México en MXN', () => {
    expect(currencyForCity('new-york', CITIES)).toBe('USD');
    expect(currencyForCity('madrid', CITIES)).toBe('USD');
    expect(currencyForCity('paris', CITIES)).toBe('USD');
    expect(currencyForCity('guadalajara', CITIES)).toBe('MXN');
    expect(currencyForCity('tepic', CITIES)).toBe('MXN');
    expect(currencyForCity('ciudad-que-no-existe', CITIES)).toBe('MXN');
  });

  it('el resto del pie del menú queda intacto', () => {
    expect(storeSrc).toContain('Aviso legal: Los precios, imágenes y descripciones son administrados por cada negocio');
    expect(storeSrc).toContain('src="/citymap.mx.png"');
    expect(storeSrc).toContain('MenuSectionSkeleton');
  });
});
