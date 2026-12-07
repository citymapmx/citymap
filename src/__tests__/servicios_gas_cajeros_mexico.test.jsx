import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { isKnownGasBrand, isPemexGasBrand } from '../lib/gasBrands.js';
import { MEXICAN_BANKS, ATM_STORE_WORDS, isBankAtm } from '../lib/atmBanks.js';

const gmapSrc = readFileSync(new URL('../components/GMap.jsx', import.meta.url), 'utf8');

// 5 dic 2026 (Jonathan, con captura de Tlaquepaque: el mapa se
// saturaba de gas de varias marcas y marcaba cajeros cerrados o
// dentro de tiendas): en México solo gasolineras Pemex y solo
// cajeros de bancos como tal. Fuera de México, el gas sigue con la
// lista mundial.

describe('servicios México: gas solo Pemex', () => {
  it('isPemexGasBrand pasa solo Pemex, con cualquier escritura', () => {
    expect(isPemexGasBrand('Pemex')).toBe(true);
    expect(isPemexGasBrand('Gasolinera Pemex')).toBe(true);
    expect(isPemexGasBrand('PEMEX')).toBe(true);
    expect(isPemexGasBrand('Pemex Chapalita')).toBe(true);
    expect(isPemexGasBrand('Gasolinera Pemex Las Juntas')).toBe(true);
  });

  it('isPemexGasBrand deja fuera las demás marcas, también las de México', () => {
    expect(isPemexGasBrand('Shell')).toBe(false);
    expect(isPemexGasBrand('Oxxo Gas')).toBe(false);
    expect(isPemexGasBrand('G500')).toBe(false);
    expect(isPemexGasBrand('La Gas')).toBe(false);
    expect(isPemexGasBrand('Rendichicas')).toBe(false);
    expect(isPemexGasBrand('Hidrosina')).toBe(false);
    expect(isPemexGasBrand('Gasolinera Vásquez')).toBe(false);
    expect(isPemexGasBrand('')).toBe(false);
    expect(isPemexGasBrand(null)).toBe(false);
  });

  it('la lista mundial sigue intacta para fuera de México', () => {
    expect(isKnownGasBrand('Shell')).toBe(true);
    expect(isKnownGasBrand('Oxxo Gas')).toBe(true);
    expect(isKnownGasBrand('Repsol')).toBe(true);
  });

  it('el mapa elige Pemex o mundial según el país de la ciudad activa', () => {
    expect(gmapSrc).toContain("import { getCountryCode } from \"../lib/domain.js\"");
    expect(gmapSrc).toContain('getCountryCode(cityKey, cities)');
    expect(gmapSrc).toContain("const isMexico = (getCountryCode(cityKey, cities) || \"mx\").toLowerCase() === \"mx\";");
    expect(gmapSrc).toContain("isMexico ? isPemexGasBrand(place.displayName?.text) : isKnownGasBrand(place.displayName?.text)");
  });

  it('si el país corrige al cargar `cities`, los servicios se vuelven a pedir', () => {
    expect(gmapSrc).toContain('servicesCountryRef');
    expect(gmapSrc).toContain('servicesCountryRef.current !== isMexico');
    expect(gmapSrc).toContain('servicesSeq, isMexico, cityCenter]');
  });
});

describe('servicios México: cajeros solo de bancos', () => {
  it('los bancos mexicanos pasan, con cualquier escritura', () => {
    for (const name of [
      'BBVA', 'Cajero BBVA', 'Banamex', 'Citibanamex', 'Cajero automático Banamex',
      'Santander', 'Banorte', 'HSBC', 'Scotiabank', 'BanBajío', 'Banco del Bajío',
      'Inbursa', 'Banco Azteca', 'Cajero Banco Azteca', 'BanCoppel', 'Afirme',
      'Banregio', 'Monex', 'Banco del Bienestar', 'Intercam', 'Actinver',
      'Multiva', 'Mifel', 'BANORTE', 'Cajero HSBC',
    ]) {
      expect(isBankAtm(name)).toBe(true);
    }
  });

  it('sin banco en el nombre no pasa: no se sabe que sea de un banco', () => {
    expect(isBankAtm('Cajero automático')).toBe(false);
    expect(isBankAtm('ATM')).toBe(false);
    expect(isBankAtm('Cajero')).toBe(false);
    expect(isBankAtm('')).toBe(false);
    expect(isBankAtm(null)).toBe(false);
  });

  it('un cajero dentro de una tienda queda fuera aunque traiga banco', () => {
    expect(isBankAtm('Cajero OXXO')).toBe(false);
    expect(isBankAtm('ATM Walmart')).toBe(false);
    expect(isBankAtm('Cajero Soriana')).toBe(false);
    expect(isBankAtm('Cajero Chedraui')).toBe(false);
    expect(isBankAtm('Cajero Farmacia Guadalajara')).toBe(false);
    expect(isBankAtm('BBVA Walmart')).toBe(false);
    expect(isBankAtm('Cajero automático Bodega Aurrerá')).toBe(false);
    expect(isBankAtm('Santander Superama')).toBe(false);
  });

  it('un cajero cerrado queda fuera cuando Google publica su estado', () => {
    expect(isBankAtm('BBVA', 'CLOSED_PERMANENTLY')).toBe(false);
    expect(isBankAtm('Banorte', 'CLOSED_TEMPORARILY')).toBe(false);
    expect(isBankAtm('BBVA', 'OPERATIONAL')).toBe(true);
  });

  it('si Google no publica el estado, el nombre manda: no se castiga el dato ausente', () => {
    expect(isBankAtm('BBVA')).toBe(true);
    expect(isBankAtm('BBVA', undefined)).toBe(true);
    expect(isBankAtm('BBVA', null)).toBe(true);
  });

  it('no se exige horario: la regla es por nombre y estado, no por horas', () => {
    expect(gmapSrc).not.toContain('openingHours');
    expect(gmapSrc).not.toContain('currentOpeningHours');
  });

  it('la lista de bancos es amplia y la de tiendas está documentada', () => {
    expect(MEXICAN_BANKS.length).toBeGreaterThan(20);
    for (const bank of ['Banamex', 'BBVA', 'Santander', 'Banorte', 'HSBC', 'Scotiabank', 'BanBajío', 'Inbursa', 'Banco Azteca', 'BanCoppel', 'Afirme', 'Banregio', 'Monex']) {
      expect(MEXICAN_BANKS).toContain(bank);
    }
    for (const store of ['Oxxo', 'Walmart', 'Soriana', 'Chedraui', 'Farmacia']) {
      expect(ATM_STORE_WORDS).toContain(store);
    }
    // «Plaza» NO excluye: «BBVA Plaza Patria» es una sucursal de banco.
    expect(ATM_STORE_WORDS).not.toContain('Plaza');
    expect(isBankAtm('BBVA Plaza Patria')).toBe(true);
  });

  it('el mapa pide el estado operativo a Places y filtra los cajeros por banco', () => {
    expect(gmapSrc).toContain('places.businessStatus');
    expect(gmapSrc).toContain("import { isBankAtm } from \"../lib/atmBanks.js\"");
    expect(gmapSrc).toContain("if (type === 'atm') return isBankAtm(place.displayName?.text, place.businessStatus);");
  });
});
