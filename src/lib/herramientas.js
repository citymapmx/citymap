// Herramientas de Mi Perfil (15 dic 2026, Jonathan): convertir divisas,
// dividir la cuenta, calculadora de propina y frases útiles según la
// ciudad activa. Todo cliente, sin base de datos ni funciones nuevas.
//
// DIVISAS — honestidad: en el repo NO hay ninguna fuente de tipos de
// cambio (solo la leyenda de menús en USD). Por eso el tipo de cambio es
// EDITABLE por el usuario: los valores de abajo son solo una referencia
// inicial para no empezar en cero, NO son el tipo de cambio de hoy ni en
// vivo. La UI lo dice tal cual («tipo de cambio editable, ajústalo al de
// hoy») y el valor que el usuario ajuste se guarda en su teléfono
// (localStorage) para la próxima vez.

// Monedas de las ciudades que ya maneja la app: México (MXN), EE. UU. y
// menús extranjeros (USD), España/Francia (EUR), Japón (JPY), Colombia
// (COP), Reino Unido (GBP), Canadá (CAD) y Argentina (ARS).
// `referenciaPorUsd`: cuántas unidades de la moneda valen ~1 USD, solo
// como punto de partida editable (ver nota de arriba).
export const MONEDAS = [
  { codigo: 'MXN', simbolo: '$', decimales: 2, referenciaPorUsd: 17, nombreEs: 'Peso mexicano', nombreEn: 'Mexican peso' },
  { codigo: 'USD', simbolo: '$', decimales: 2, referenciaPorUsd: 1, nombreEs: 'Dólar (EE. UU.)', nombreEn: 'US dollar' },
  { codigo: 'EUR', simbolo: '€', decimales: 2, referenciaPorUsd: 0.92, nombreEs: 'Euro', nombreEn: 'Euro' },
  { codigo: 'JPY', simbolo: '¥', decimales: 0, referenciaPorUsd: 155, nombreEs: 'Yen japonés', nombreEn: 'Japanese yen' },
  { codigo: 'COP', simbolo: '$', decimales: 0, referenciaPorUsd: 4000, nombreEs: 'Peso colombiano', nombreEn: 'Colombian peso' },
  { codigo: 'GBP', simbolo: '£', decimales: 2, referenciaPorUsd: 0.79, nombreEs: 'Libra esterlina', nombreEn: 'British pound' },
  { codigo: 'CAD', simbolo: '$', decimales: 2, referenciaPorUsd: 1.36, nombreEs: 'Dólar canadiense', nombreEn: 'Canadian dollar' },
  { codigo: 'ARS', simbolo: '$', decimales: 0, referenciaPorUsd: 1000, nombreEs: 'Peso argentino', nombreEn: 'Argentine peso' },
];

export function monedaPorCodigo(codigo) {
  return MONEDAS.find((m) => m.codigo === codigo) || MONEDAS[0];
}

// Tipo de cambio de referencia: unidades de `hacia` por 1 unidad de
// `desde`, derivado de la tabla editable de arriba. No es en vivo.
export function tipoCambioReferencia(desde, hacia) {
  const d = monedaPorCodigo(desde);
  const h = monedaPorCodigo(hacia);
  if (!d.referenciaPorUsd) return 0;
  return h.referenciaPorUsd / d.referenciaPorUsd;
}

// Convierte con el tipo de cambio que trae la UI (el editado por el
// usuario o, si no lo tocó, el de referencia).
export function convertirDivisa(monto, tipoCambio) {
  const m = Number(monto);
  const tc = Number(tipoCambio);
  if (!Number.isFinite(m) || !Number.isFinite(tc) || m < 0 || tc <= 0) return 0;
  return m * tc;
}

// Lee lo que teclea el usuario: acepta coma o punto decimal y separadores
// de miles («1,250.50», «1.250,50», «1250»). Vacío o basura = 0.
export function parseMonto(texto) {
  if (typeof texto === 'number') return Number.isFinite(texto) && texto > 0 ? texto : 0;
  let s = String(texto ?? '').replace(/[^0-9.,]/g, '').trim();
  if (!s) return 0;
  const ultimaComa = s.lastIndexOf(',');
  const ultimoPunto = s.lastIndexOf('.');
  if (ultimaComa > -1 && ultimoPunto > -1) {
    // El último separador es el decimal; el otro es de miles.
    if (ultimaComa > ultimoPunto) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (ultimaComa > -1) {
    // Una sola coma: decimal si deja 1-2 dígitos, miles si deja 3.
    const decimales = s.length - ultimaComa - 1;
    s = decimales === 3 && s.indexOf(',') === ultimaComa
      ? s.replace(',', '')
      : s.replace(',', '.');
  } else if (ultimoPunto > -1 && s.indexOf('.') !== ultimoPunto) {
    s = s.replace(/\./g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// Formato con separadores según idioma; JPY/COP/ARS sin centavos.
export function formatearMonto(valor, codigo, lang = 'es') {
  const moneda = monedaPorCodigo(codigo);
  const n = Number(valor);
  const seguro = Number.isFinite(n) && n > 0 ? n : 0;
  const numero = seguro.toLocaleString(lang === 'en' ? 'en-US' : 'es-MX', {
    minimumFractionDigits: moneda.decimales,
    maximumFractionDigits: moneda.decimales,
  });
  return `${moneda.simbolo}${numero} ${moneda.codigo}`;
}

// Propina: monto + % (rápido o personalizado) → propina y total.
export function calcularPropina(monto, porcentaje) {
  const m = Number(monto);
  const p = Number(porcentaje);
  const base = Number.isFinite(m) && m > 0 ? m : 0;
  const pct = Number.isFinite(p) && p > 0 ? p : 0;
  const propina = base * (pct / 100);
  return { propina, total: base + propina };
}

// Dividir la cuenta entre amigos, con propina opcional. Con
// `redondearPorPersona` cada quien paga el entero siguiente (sin
// centavos) y se dice cuánto sobra para que nadie adivine.
export function dividirCuenta({ total, personas, porcentajePropina = 0, redondearPorPersona = false } = {}) {
  const base = Number(total);
  const monto = Number.isFinite(base) && base > 0 ? base : 0;
  const gente = Math.max(1, Math.floor(Number(personas)) || 1);
  const { propina, total: totalConPropina } = calcularPropina(monto, porcentajePropina);
  const exactoPorPersona = totalConPropina / gente;
  const porPersona = redondearPorPersona ? Math.ceil(exactoPorPersona) : exactoPorPersona;
  return {
    propina,
    totalConPropina,
    porPersona,
    exactoPorPersona,
    sobra: redondearPorPersona ? porPersona * gente - totalConPropina : 0,
    personas: gente,
  };
}

// ─── Frases útiles por ciudad ─────────────────────────────────────────
// Idioma local según la ciudad activa: primero por slug conocido y, si
// no, por el country_code que ya trae la lista de ciudades. Sin mapeo,
// respaldo en español (la app es mexicana; no se inventa un idioma).
const IDIOMA_POR_SLUG = {
  paris: 'fr', lyon: 'fr',
  tokio: 'ja', kioto: 'ja',
  londres: 'en', 'new-york': 'en', miami: 'en', chicago: 'en',
  houston: 'en', 'los-angeles': 'en', 'san-antonio': 'en',
  'san-diego': 'en', vancouver: 'en',
  madrid: 'es', barcelona: 'es', sevilla: 'es', valencia: 'es',
  bogota: 'es', medellin: 'es', 'buenos-aires': 'es',
};

const IDIOMA_POR_PAIS = {
  fr: 'fr', jp: 'ja', gb: 'en', us: 'en', ca: 'en',
  es: 'es', co: 'es', ar: 'es', mx: 'es',
};

export const IDIOMAS_FRASES = ['es', 'en', 'fr', 'ja'];

export function idiomaDeCiudad(citySlug, cities = []) {
  const slug = String(citySlug || '').trim().toLowerCase();
  if (IDIOMA_POR_SLUG[slug]) return IDIOMA_POR_SLUG[slug];
  const ciudad = (cities || []).find((c) => c?.slug === slug);
  const pais = String(ciudad?.country_code || '').trim().toLowerCase();
  return IDIOMA_POR_PAIS[pais] || 'es';
}

// Moneda que se preselecciona al convertir según la ciudad activa
// (misma idea que currencyForCity, pero con la moneda local real).
const MONEDA_POR_IDIOMA_CIUDAD = { fr: 'EUR', ja: 'JPY', en: 'USD', es: 'MXN' };
const MONEDA_POR_PAIS = {
  mx: 'MXN', us: 'USD', es: 'EUR', fr: 'EUR', jp: 'JPY',
  co: 'COP', gb: 'GBP', ca: 'CAD', ar: 'ARS',
};

export function monedaDeCiudad(citySlug, cities = []) {
  const slug = String(citySlug || '').trim().toLowerCase();
  const ciudad = (cities || []).find((c) => c?.slug === slug);
  const pais = String(ciudad?.country_code || '').trim().toLowerCase();
  if (MONEDA_POR_PAIS[pais]) return MONEDA_POR_PAIS[pais];
  // Sin country_code: por slug conocido; España/Colombia/Argentina no
  // se adivinan como MXN si el slug dice otra cosa.
  if (['madrid', 'barcelona', 'sevilla', 'valencia', 'paris', 'lyon'].includes(slug)) return 'EUR';
  if (['bogota', 'medellin'].includes(slug)) return 'COP';
  if (slug === 'buenos-aires') return 'ARS';
  if (slug === 'londres') return 'GBP';
  if (slug === 'vancouver') return 'CAD';
  return MONEDA_POR_IDIOMA_CIUDAD[idiomaDeCiudad(slug, cities)] || 'MXN';
}

// Números 1-8 por idioma para «una mesa para N».
export const NUMEROS_FRASES = {
  es: ['una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho'],
  en: ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'],
  fr: ['une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit'],
  ja: ['一人 (hitori)', '二人 (futari)', '三人 (san-nin)', '四人 (yon-nin)', '五人 (go-nin)', '六人 (roku-nin)', '七人 (nana-nin)', '八人 (hachi-nin)'],
};
const NUMEROS_LECTURA = {
  es: ['OO-nah', 'dohs', 'trehs', 'KWAH-troh', 'SEEN-koh', 'says', 'see-EH-teh', 'OH-choh'],
  en: ['uan', 'tu', 'zri', 'for', 'faiv', 'six', 'seven', 'eit'],
  fr: ['iun', 'dö', 'truá', 'katr', 'sank', 'sis', 'set', 'uit'],
  ja: ['jitori', 'futari', 'san-nin', 'yon-nin', 'go-nin', 'roku-nin', 'nana-nin', 'hachi-nin'],
};

// Cada frase: significado en español e inglés + texto en el idioma local
// y cómo se lee (pronunciación aproximada pensada para hispanohablantes;
// en español, para angloparlantes). `{n}` se sustituye por el número de
// personas elegido. Tocar una frase la copia.
export const FRASES_UTILES = [
  {
    id: 'cuenta', es: 'La cuenta, por favor', en: 'The check, please',
    textos: {
      es: { texto: 'La cuenta, por favor', lectura: 'lah KWEN-tah, por fah-VOR' },
      en: { texto: 'The check, please', lectura: 'da chek, plis' },
      fr: { texto: "L'addition, s'il vous plaît", lectura: 'la-di-sión, sil vu plé' },
      ja: { texto: 'お会計をお願いします', lectura: 'o-kai-kei o o-ne-gai shi-mas' },
    },
  },
  {
    id: 'tarjeta', es: '¿Aceptan tarjeta?', en: 'Do you take cards?',
    textos: {
      es: { texto: '¿Aceptan tarjeta?', lectura: 'ah-SEP-tan tar-HEH-tah?' },
      en: { texto: 'Do you take cards?', lectura: 'du iu teik cards?' },
      fr: { texto: 'Vous acceptez la carte ?', lectura: 'vu zak-sep-té la cart?' },
      ja: { texto: 'カードは使えますか？', lectura: 'kaa-do wa tsu-ka-e-mas ka?' },
    },
  },
  {
    id: 'menu', es: '¿Tienen menú?', en: 'Do you have a menu?',
    textos: {
      es: { texto: '¿Tienen menú?', lectura: 'tee-EH-nen meh-NOO?' },
      en: { texto: 'Do you have a menu?', lectura: 'du iu jav a mé-niu?' },
      fr: { texto: 'Vous avez la carte ?', lectura: 'vu za-vé la cart?' },
      ja: { texto: 'メニューはありますか？', lectura: 'me-nyuu wa a-ri-mas ka?' },
    },
  },
  {
    id: 'mesa', es: 'Una mesa para {n}', en: 'A table for {n}',
    textos: {
      es: { texto: 'Una mesa para {n}, por favor', lectura: 'OO-nah MEH-sah PAH-rah {n}, por fah-VOR' },
      en: { texto: 'A table for {n}, please', lectura: 'a téibol for {n}, plis' },
      fr: { texto: 'Une table pour {n}, s\'il vous plaît', lectura: 'iun tabl pur {n}, sil vu plé' },
      ja: { texto: '{n}です。席はありますか？', lectura: '{n} des. se-ki wa a-ri-mas ka?' },
    },
  },
  {
    id: 'sin_picante', es: 'Sin picante, por favor', en: 'Not spicy, please',
    textos: {
      es: { texto: 'Sin picante, por favor', lectura: 'seen pee-KAN-teh, por fah-VOR' },
      en: { texto: 'Not spicy, please', lectura: 'not spáisi, plis' },
      fr: { texto: 'Sans piment, s\'il vous plaît', lectura: 'san pi-mán, sil vu plé' },
      ja: { texto: '辛くしないでください', lectura: 'ka-ra-ku shi-nai-de ku-da-sai' },
    },
  },
  {
    id: 'alergia', es: 'Tengo alergia, ¿lleva…?', en: 'I have an allergy, does it have…?',
    textos: {
      es: { texto: 'Tengo alergia. ¿Esto lleva nueces o mariscos?', lectura: 'TEN-go ah-LER-hee-ah. ES-toh YEH-vah NWEH-ses oh mah-REES-kos?' },
      en: { texto: 'I have an allergy. Does this have nuts or shellfish?', lectura: 'ai jav an áler-yi. das dis jav nats or shélfish?' },
      fr: { texto: 'Je suis allergique. Il y a des noix ou des fruits de mer ?', lectura: 'ye sui a-ler-yik. il i a de nuá u de fruí de mer?' },
      ja: { texto: 'アレルギーがあります。ナッツや貝は入っていますか？', lectura: 'a-re-ru-gii ga a-ri-mas. nat-tsu ya kai wa hait-te i-mas ka?' },
    },
  },
  {
    id: 'bano', es: '¿Dónde está el baño?', en: 'Where is the bathroom?',
    textos: {
      es: { texto: '¿Dónde está el baño?', lectura: 'DON-deh es-TAH el BAH-nyo?' },
      en: { texto: 'Where is the bathroom?', lectura: 'uer is da bázrum?' },
      fr: { texto: 'Où sont les toilettes ?', lectura: 'u son le tua-let?' },
      ja: { texto: 'トイレはどこですか？', lectura: 'toi-re wa do-ko des ka?' },
    },
  },
  {
    id: 'gracias', es: 'Gracias / por favor', en: 'Thank you / please',
    textos: {
      es: { texto: 'Muchas gracias. Por favor', lectura: 'MOO-chas GRAH-see-as. por fah-VOR' },
      en: { texto: 'Thank you very much. Please', lectura: 'zank iu veri mach. plis' },
      fr: { texto: 'Merci beaucoup. S\'il vous plaît', lectura: 'mer-sí bo-kú. sil vu plé' },
      ja: { texto: 'ありがとうございます。お願いします', lectura: 'a-ri-ga-tou go-zai-mas. o-ne-gai shi-mas' },
    },
  },
  {
    id: 'cuanto', es: '¿Cuánto cuesta?', en: 'How much is it?',
    textos: {
      es: { texto: '¿Cuánto cuesta?', lectura: 'KWAN-toh KWES-tah?' },
      en: { texto: 'How much is it?', lectura: 'jau mach is it?' },
      fr: { texto: 'Combien ça coûte ?', lectura: 'com-bién sa cut?' },
      ja: { texto: 'いくらですか？', lectura: 'i-ku-ra des ka?' },
    },
  },
  {
    id: 'ayuda', es: '¿Me puede ayudar?', en: 'Can you help me?',
    textos: {
      es: { texto: '¿Me puede ayudar, por favor?', lectura: 'meh PWEH-deh ah-yoo-DAR, por fah-VOR?' },
      en: { texto: 'Can you help me, please?', lectura: 'can iu jelp mi, plis?' },
      fr: { texto: 'Vous pouvez m\'aider, s\'il vous plaît ?', lectura: 'vu pu-vé me-dé, sil vu plé?' },
      ja: { texto: '手伝ってもらえますか？', lectura: 'te-tsu-dat-te mo-ra-e-mas ka?' },
    },
  },
  {
    id: 'lleveme', es: 'Lléveme a esta dirección, por favor', en: 'Take me to this address, please',
    textos: {
      es: { texto: 'Lléveme a esta dirección, por favor', lectura: 'YEH-veh-meh ah ES-tah dee-rek-see-ON, por fah-VOR' },
      en: { texto: 'Take me to this address, please', lectura: 'teik mi tu dis a-dres, plis' },
      fr: { texto: 'Emmenez-moi à cette adresse, s\'il vous plaît', lectura: 'am-ne-muá a set a-dres, sil vu plé' },
      ja: { texto: 'この住所までお願いします', lectura: 'ko-no juu-sho ma-de o-ne-gai shi-mas' },
    },
  },
  {
    id: 'hola', es: 'Hola, buenos días', en: 'Hello, good morning',
    textos: {
      es: { texto: 'Hola, buenos días', lectura: 'OH-lah, BWEH-nos DEE-as' },
      en: { texto: 'Hello, good morning', lectura: 'jelóu, gud mórning' },
      fr: { texto: 'Bonjour', lectura: 'bon-yur' },
      ja: { texto: 'こんにちは', lectura: 'kon-ni-chi-wa' },
    },
  },
];

// Frase lista para mostrar/copiar en un idioma, con el número de
// personas ya puesto donde aplica.
export function fraseEnIdioma(frase, idioma, personas = 2) {
  const lang = IDIOMAS_FRASES.includes(idioma) ? idioma : 'es';
  const entrada = frase?.textos?.[lang] || frase?.textos?.es || { texto: '', lectura: '' };
  const n = Math.min(8, Math.max(1, Math.floor(Number(personas)) || 2));
  const numero = NUMEROS_FRASES[lang][n - 1];
  const numeroLectura = NUMEROS_LECTURA[lang][n - 1];
  return {
    texto: entrada.texto.replaceAll('{n}', numero),
    lectura: entrada.lectura.replaceAll('{n}', numeroLectura),
  };
}
