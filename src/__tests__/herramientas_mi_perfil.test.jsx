import React from 'react';
import { describe, expect, it, vi, beforeAll, afterAll } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { MemoryRouter } from 'react-router-dom';
import AccountView from '../components/AccountView.jsx';
import HerramientasPanel from '../components/HerramientasPanel.jsx';
import { AppContext } from '../context/AppContext.jsx';
import {
  parseMonto,
  formatearMonto,
  tipoCambioReferencia,
  convertirDivisa,
  calcularPropina,
  dividirCuenta,
  idiomaDeCiudad,
  monedaDeCiudad,
  FRASES_UTILES,
  fraseEnIdioma,
} from '../lib/herramientas.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

const T = {
  text: '#111', sub: '#666', bg: '#fff', white: '#fff', border: '#eee',
  green: '#000', greenL: '#EDE9FE', red: '#DC2626', dark: false,
};

const USER = {
  id: 'user-jonathan',
  email: 'jgarana18@gmail.com',
  user_metadata: { name: 'Jonathan Arana', avatar_url: null },
};

const fn = () => vi.fn();

function renderAccount() {
  const ctx = {
    savedEventIds: [],
    setSelectedEvent: fn(),
    T, dark: false, navigate: fn(), setShowPlans: fn(),
    setShowAddBiz: fn(), setShowAuth: fn(), user: USER,
  };
  return renderToStaticMarkup(
    <MemoryRouter>
      <AppContext.Provider value={ctx}>
        <AccountView
          user={USER}
          profile={null}
          isAdmin={false}
          T={T}
          dark={false}
          favIds={[]}
          reviews={[]}
          wallet={[]}
          coupons={[]}
          claimedCoupons={{}}
          biz={[]}
          myBizList={[{
            id: 'biz-carrito', name: 'Carrito La Paz', status: 'approved',
            plan: 'premium', city_slug: 'tepic', slug: 'tepic-carrito',
            category: 'restaurantes',
          }]}
          setShowAuth={fn()}
          setAuthMode={fn()}
          setEditBizId={fn()}
          setAddBizForm={fn()}
          setShowAddBiz={fn()}
          setOwnerView={fn()}
          setSelected={fn()}
          navigate={fn()}
          doSignOut={fn()}
          toast$={fn()}
          viewStyle={{}}
          setUser={fn()}
          authChecked
          setShowAdmin={fn()}
          setStoreAdminBiz={fn()}
        />
      </AppContext.Provider>
    </MemoryRouter>,
  );
}

beforeAll(() => {
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Linux; Android 14)' });
  vi.stubGlobal('window', { MSStream: undefined });
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe('Herramientas: lógica de dinero', () => {
  it('parseMonto acepta coma/punto decimal y miles, y basura vale 0', () => {
    expect(parseMonto('1,250.50')).toBe(1250.5);
    expect(parseMonto('1.250,50')).toBe(1250.5);
    expect(parseMonto('250,5')).toBe(250.5);
    expect(parseMonto('1,250')).toBe(1250);
    expect(parseMonto('')).toBe(0);
    expect(parseMonto('abc')).toBe(0);
    expect(parseMonto('-5')).toBe(5); // el signo se ignora al teclear
  });

  it('formatearMonto pone separadores y respeta decimales por moneda', () => {
    expect(formatearMonto(1234.5, 'MXN')).toContain('1,234.50');
    expect(formatearMonto(1234.5, 'MXN')).toContain('MXN');
    expect(formatearMonto(1234.5, 'JPY')).toContain('1,235');
    expect(formatearMonto(1234.5, 'JPY')).not.toContain('.');
  });

  it('divisas: el tipo de cambio es de referencia editable, no en vivo', () => {
    // 1 USD de referencia = 17 MXN; el usuario lo puede ajustar y la
    // conversión usa el valor ajustado, no el de la tabla.
    expect(tipoCambioReferencia('USD', 'MXN')).toBe(17);
    expect(convertirDivisa(10, 17)).toBe(170);
    expect(convertirDivisa(10, 20)).toBe(200);
    expect(convertirDivisa(0, 17)).toBe(0);
    expect(convertirDivisa(10, 0)).toBe(0);
  });

  it('propina: % rápido y total', () => {
    expect(calcularPropina(200, 15)).toEqual({ propina: 30, total: 230 });
    expect(calcularPropina(200, 0)).toEqual({ propina: 0, total: 200 });
    expect(calcularPropina(0, 15)).toEqual({ propina: 0, total: 0 });
  });

  it('dividir cuenta con propina y redondeo por persona', () => {
    const d = dividirCuenta({ total: 600, personas: 3, porcentajePropina: 15 });
    expect(d.propina).toBe(90);
    expect(d.totalConPropina).toBe(690);
    expect(d.porPersona).toBe(230);

    const r = dividirCuenta({ total: 500, personas: 3, porcentajePropina: 10, redondearPorPersona: true });
    expect(r.totalConPropina).toBe(550);
    expect(r.porPersona).toBe(184); // entero siguiente, sin centavos
    expect(r.sobra).toBe(2);

    // Nunca divide entre cero.
    expect(dividirCuenta({ total: 100, personas: 0 }).personas).toBe(1);
  });
});

describe('Herramientas: frases según la ciudad activa', () => {
  it('idioma local por ciudad y respaldo sensato sin mapeo', () => {
    expect(idiomaDeCiudad('paris')).toBe('fr');
    expect(idiomaDeCiudad('tokio')).toBe('ja');
    expect(idiomaDeCiudad('new-york')).toBe('en');
    expect(idiomaDeCiudad('madrid')).toBe('es');
    expect(idiomaDeCiudad('guadalajara')).toBe('es');
    expect(idiomaDeCiudad('ciudad-nueva', [{ slug: 'ciudad-nueva', country_code: 'fr' }])).toBe('fr');
    expect(idiomaDeCiudad('ciudad-nueva', [])).toBe('es');
    expect(idiomaDeCiudad('')).toBe('es');
  });

  it('moneda preseleccionada por ciudad', () => {
    expect(monedaDeCiudad('paris')).toBe('EUR');
    expect(monedaDeCiudad('tokio')).toBe('JPY');
    expect(monedaDeCiudad('bogota')).toBe('COP');
    expect(monedaDeCiudad('new-york')).toBe('USD');
    expect(monedaDeCiudad('guadalajara')).toBe('MXN');
  });

  it('set final exacto: las 16 más usadas por un viajero, sin «Mesa para» ni menú', () => {
    // 15 dic 2026 (Jonathan): fuera el selector «Mesa para N» y su
    // frase; el set cubre lo que un viajero realmente usa. Este orden
    // y estos textos son el set aprobado: cambiarlos exige tocar aquí.
    expect(FRASES_UTILES.map((f) => f.id)).toEqual([
      'hola', 'gracias', 'perdon', 'habla', 'cuanto', 'tarjeta', 'cuenta',
      'agua', 'sin_picante', 'alergia', 'bano', 'donde', 'wifi',
      'hora_cierra', 'lleveme', 'ayuda',
    ]);
    const textos = (idioma) => FRASES_UTILES.map((f) => fraseEnIdioma(f, idioma).texto);
    expect(textos('es')).toEqual([
      'Hola, buenos días', 'Muchas gracias. Por favor', 'Perdón, disculpe',
      '¿Habla español o inglés?', '¿Cuánto cuesta?', '¿Aceptan tarjeta?',
      'La cuenta, por favor', 'Agua, por favor', 'Sin picante, por favor',
      'Soy alérgico. ¿Esto lleva nueces o mariscos?', '¿Dónde está el baño?',
      '¿Dónde está…?', '¿Cuál es la contraseña del wifi?',
      '¿A qué hora cierra?', 'Lléveme a esta dirección, por favor',
      'Necesito ayuda, por favor',
    ]);
    expect(textos('en')).toEqual([
      'Hello, good morning', 'Thank you very much. Please', 'Excuse me, sorry',
      'Do you speak Spanish or English?', 'How much is it?', 'Do you take cards?',
      'The check, please', 'Water, please', 'Not spicy, please',
      "I'm allergic. Does this have nuts or shellfish?", 'Where is the bathroom?',
      'Where is…?', "What's the wifi password?", 'What time does it close?',
      'Take me to this address, please', 'I need help, please',
    ]);
    expect(textos('fr')).toEqual([
      'Bonjour', "Merci beaucoup. S'il vous plaît", 'Pardon, excusez-moi',
      'Vous parlez espagnol ou anglais ?', 'Combien ça coûte ?',
      'Vous acceptez la carte ?', "L'addition, s'il vous plaît",
      "De l'eau, s'il vous plaît", "Sans piment, s'il vous plaît",
      'Je suis allergique. Il y a des noix ou des fruits de mer ?',
      'Où sont les toilettes ?', 'Où est… ?',
      'Quel est le mot de passe du wifi ?', 'À quelle heure ça ferme ?',
      "Emmenez-moi à cette adresse, s'il vous plaît",
      "J'ai besoin d'aide, s'il vous plaît",
    ]);
    expect(textos('ja')).toEqual([
      'こんにちは', 'ありがとうございます。お願いします', 'すみません',
      'スペイン語か英語は話せますか？', 'いくらですか？', 'カードは使えますか？',
      'お会計をお願いします', 'お水をお願いします', '辛くしないでください',
      'アレルギーがあります。ナッツや貝は入っていますか？',
      'トイレはどこですか？', '…はどこですか？',
      'Wi-Fiのパスワードは何ですか？', '何時に閉まりますか？',
      'この住所までお願いします', '助けてください',
    ]);
    for (const frase of FRASES_UTILES) {
      expect(frase.es.length).toBeGreaterThan(0);
      expect(frase.en.length).toBeGreaterThan(0);
      for (const idioma of ['es', 'en', 'fr', 'ja']) {
        const { texto, lectura } = fraseEnIdioma(frase, idioma);
        expect(texto.length).toBeGreaterThan(0);
        expect(lectura.length).toBeGreaterThan(0);
        expect(texto).not.toContain('{n}');
        expect(texto.toLowerCase()).not.toContain('mesa para');
      }
    }
  });

  it('sin rastro del selector «Mesa para» en panel, lógica ni i18n', () => {
    const panel = read('../components/HerramientasPanel.jsx');
    const logica = read('../lib/herramientas.js');
    for (const src of [panel, logica]) {
      expect(src).not.toContain('personasMesa');
      expect(src).not.toContain('herramientas_mesa_personas');
      expect(src).not.toContain('NUMEROS_FRASES');
      expect(src).not.toContain("'mesa'");
    }
    expect(panel).not.toContain('Mesa para');
    expect(read('../lib/i18n.js')).not.toContain('herramientas_mesa_personas');
    expect(read('../lib/i18n-en.js')).not.toContain('herramientas_mesa_personas');
  });
});

describe('Herramientas: sección en Mi Perfil', () => {
  it('va tras Mi actividad y antes de Mi Negocio, sin tocar su orden', () => {
    const html = renderAccount();
    const actividad = html.indexOf('Mi actividad');
    const herramientas = html.indexOf('Herramientas');
    const negocio = html.indexOf('Mi Negocio');
    expect(actividad).toBeGreaterThan(-1);
    expect(herramientas).toBeGreaterThan(actividad);
    expect(negocio).toBeGreaterThan(herramientas);
    for (const label of ['Divisas', 'Dividir cuenta', 'Propina', 'Frases útiles']) {
      expect(html).toContain(label);
    }
    // Mi actividad sigue con Mis pedidos primero y Mi Negocio con
    // Pedidos → Clientes → Reservaciones primero.
    expect(html.indexOf('Mis pedidos')).toBeLessThan(herramientas);
    expect(html.indexOf('Pedidos')).toBeLessThan(html.indexOf('Clientes'));
    expect(html.indexOf('Clientes')).toBeLessThan(html.indexOf('Reservaciones'));
  });

  it('el panel es lazy (lazyWithTimeout) y no se descarga en el arranque', () => {
    const src = read('../components/AccountView.jsx');
    expect(src).toContain("lazyWithTimeout(() => import('./HerramientasPanel.jsx'))");
    expect(src).not.toContain("from './HerramientasPanel.jsx'");
  });

  it('el panel de divisas etiqueta el tipo de cambio como referencia editable', () => {
    const html = renderToStaticMarkup(
      <HerramientasPanel
        T={T}
        dark={false}
        onClose={fn()}
        toast$={fn()}
        activeCity="paris"
        cities={[{ slug: 'paris', name: 'París', country_code: 'fr' }]}
        initialTool="divisas"
      />,
    );
    expect(html).toContain('Tipo de cambio editable');
    expect(html).toContain('no el tipo de cambio en vivo');
    expect(html).toContain('EUR');
    expect(html).toContain('MXN');
  });

  it('el panel de frases en Tokio abre en japonés con romanización', () => {
    const html = renderToStaticMarkup(
      <HerramientasPanel
        T={T}
        dark={false}
        onClose={fn()}
        toast$={fn()}
        activeCity="tokio"
        cities={[{ slug: 'tokio', name: 'Tokio', country_code: 'jp' }]}
        initialTool="frases"
      />,
    );
    expect(html).toContain('お会計をお願いします');
    expect(html).toContain('o-kai-kei');
    expect(html).toContain('La cuenta, por favor');
  });

  it('el panel de frases en Guadalajara no trae selector «Mesa para» y sí las 16', () => {
    const html = renderToStaticMarkup(
      <HerramientasPanel
        T={T}
        dark={false}
        onClose={fn()}
        toast$={fn()}
        activeCity="guadalajara"
        cities={[{ slug: 'guadalajara', name: 'Guadalajara', country_code: 'mx' }]}
        initialTool="frases"
      />,
    );
    expect(html).not.toContain('Mesa para');
    expect(html).not.toContain('¿Tienen menú?');
    // Una tarjeta por frase: 16 «Se lee» con su pronunciación.
    expect(html.split('Se lee').length - 1).toBe(16);
    for (const frase of ['Hola, buenos días', '¿Habla español o inglés?', '¿Cuál es la contraseña del wifi?', '¿A qué hora cierra?', 'Lléveme a esta dirección, por favor', 'Necesito ayuda, por favor']) {
      expect(html).toContain(frase);
    }
    // El selector de idioma sigue ahí.
    for (const idioma of ['Español', 'English', 'Français', '日本語']) {
      expect(html).toContain(idioma);
    }
  });

  it('las claves i18n existen en español e inglés', () => {
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    for (const clave of ['herramientas_titulo', 'herramientas_divisas', 'herramientas_dividir', 'herramientas_propina', 'herramientas_frases', 'herramientas_tc_nota']) {
      expect(es).toContain(`"${clave}"`);
      expect(en).toContain(`"${clave}"`);
    }
  });
});
