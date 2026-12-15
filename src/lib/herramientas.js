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

// Set corto pero completo de lo que un viajero realmente usa (15 dic
// 2026, Jonathan: fuera el selector «Mesa para N» y su frase; dentro
// las más usadas; fuera también la frase de alergia). 15 frases:
// cortesía y comunicación, dinero y comida, lugares y servicios,
// transporte y
// ayuda. Sin «¿Tienen menú?» (el menú suele llegar solo o se señala)
// ni mesa para N (se resuelve con los dedos al llegar).
//
// Cada frase: significado en español e inglés + texto en el idioma local
// y cómo se lee (pronunciación aproximada pensada para hispanohablantes;
// en español, para angloparlantes). Revisada contra guías de viajero
// (15 dic 2026): en francés «zh» es la j suave (bon-zhur) y wifi se
// dice «ui-fí»; en inglés «th» va con la lengua entre los dientes; en
// japonés la vocal doble se alarga (a-ri-ga-tóo, kaa-do). Tocar una
// frase la copia; el botón de altavoz la lee en voz alta con la voz
// del dispositivo en ese
// idioma (ver navVoice.js: Web Speech en iOS/web, plugin nativo en
// Android; sin archivos de audio ni costos).
export const FRASES_UTILES = [
  {
    id: 'hola', es: 'Hola, buenos días', en: 'Hello, good morning',
    textos: {
      es: { texto: 'Hola, buenos días', lectura: 'OH-lah, BWEH-nos DEE-as' },
      en: { texto: 'Hello, good morning', lectura: 'jelóu, gud mórning' },
      fr: { texto: 'Bonjour', lectura: 'bon-zhur' },
      ja: { texto: 'こんにちは', lectura: 'kon-ni-chi-wa' },
    },
  },
  {
    id: 'gracias', es: 'Gracias / por favor', en: 'Thank you / please',
    textos: {
      es: { texto: 'Muchas gracias. Por favor', lectura: 'MOO-chas GRAH-see-as. por fah-VOR' },
      en: { texto: 'Thank you very much. Please', lectura: 'thánk iu veri mach. plis' },
      fr: { texto: 'Merci beaucoup. S\'il vous plaît', lectura: 'mer-sí bo-kú. sil vu plé' },
      ja: { texto: 'ありがとうございます。お願いします', lectura: 'a-ri-ga-tóo go-zai-mas. o-ne-gai shi-mas' },
    },
  },
  {
    id: 'perdon', es: 'Perdón / disculpe', en: 'Excuse me / sorry',
    textos: {
      es: { texto: 'Perdón, disculpe', lectura: 'per-DON, dees-KOOL-peh' },
      en: { texto: 'Excuse me, sorry', lectura: 'eks-kiús mi, sóri' },
      fr: { texto: 'Pardon, excusez-moi', lectura: 'par-dón, eks-kiu-zé muá' },
      ja: { texto: 'すみません', lectura: 'su-mi-ma-sen' },
    },
  },
  {
    id: 'habla', es: '¿Habla español o inglés?', en: 'Do you speak Spanish or English?',
    textos: {
      es: { texto: '¿Habla español o inglés?', lectura: 'AH-blah es-pah-NYOL oh een-GLES?' },
      en: { texto: 'Do you speak Spanish or English?', lectura: 'du iu spik spánish or ínglish?' },
      fr: { texto: 'Vous parlez espagnol ou anglais ?', lectura: 'vu par-lé es-pa-ñol u an-glé?' },
      ja: { texto: 'スペイン語か英語は話せますか？', lectura: 'su-pe-in-go ka ee-go wa ha-na-se-mas ka?' },
    },
  },
  {
    id: 'cuanto', es: '¿Cuánto cuesta?', en: 'How much is it?',
    textos: {
      es: { texto: '¿Cuánto cuesta?', lectura: 'KWAN-toh KWES-tah?' },
      en: { texto: 'How much is it?', lectura: 'jau mach is it?' },
      fr: { texto: 'Combien ça coûte ?', lectura: 'com-bién sa kut?' },
      ja: { texto: 'いくらですか？', lectura: 'i-ku-ra des ka?' },
    },
  },
  {
    id: 'tarjeta', es: '¿Aceptan tarjeta?', en: 'Do you take cards?',
    textos: {
      es: { texto: '¿Aceptan tarjeta?', lectura: 'ah-SEP-tan tar-HEH-tah?' },
      en: { texto: 'Do you take cards?', lectura: 'du iu teik kards?' },
      fr: { texto: 'Vous acceptez la carte ?', lectura: 'vu zak-sep-té la kart?' },
      ja: { texto: 'カードは使えますか？', lectura: 'kaa-do wa tsu-ka-e-mas ka?' },
    },
  },
  {
    id: 'cuenta', es: 'La cuenta, por favor', en: 'The check, please',
    textos: {
      es: { texto: 'La cuenta, por favor', lectura: 'lah KWEN-tah, por fah-VOR' },
      en: { texto: 'The check, please', lectura: 'da chek, plis' },
      fr: { texto: "L'addition, s'il vous plaît", lectura: 'la-di-sión, sil vu plé' },
      ja: { texto: 'お会計をお願いします', lectura: 'o-kai-kee o o-ne-gai shi-mas' },
    },
  },
  {
    id: 'agua', es: 'Agua, por favor', en: 'Water, please',
    textos: {
      es: { texto: 'Agua, por favor', lectura: 'AH-gwah, por fah-VOR' },
      en: { texto: 'Water, please', lectura: 'uóter, plis' },
      fr: { texto: "De l'eau, s'il vous plaît", lectura: 'de ló, sil vu plé' },
      ja: { texto: 'お水をお願いします', lectura: 'o-mi-zu o o-ne-gai shi-mas' },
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
    id: 'bano', es: '¿Dónde está el baño?', en: 'Where is the bathroom?',
    textos: {
      es: { texto: '¿Dónde está el baño?', lectura: 'DON-deh es-TAH el BAH-nyo?' },
      en: { texto: 'Where is the bathroom?', lectura: 'uer is da báth-rum?' },
      fr: { texto: 'Où sont les toilettes ?', lectura: 'u son le tua-let?' },
      ja: { texto: 'トイレはどこですか？', lectura: 'toi-re wa do-ko des ka?' },
    },
  },
  {
    id: 'donde', es: '¿Dónde está…?', en: 'Where is…?',
    textos: {
      es: { texto: '¿Dónde está…?', lectura: 'DON-deh es-TAH…?' },
      en: { texto: 'Where is…?', lectura: 'uer is…?' },
      fr: { texto: 'Où est… ?', lectura: 'u é…?' },
      ja: { texto: '…はどこですか？', lectura: '…wa do-ko des ka?' },
    },
  },
  {
    id: 'wifi', es: '¿Cuál es la contraseña del wifi?', en: "What's the wifi password?",
    textos: {
      es: { texto: '¿Cuál es la contraseña del wifi?', lectura: 'KWAL es lah kon-trah-SEH-nyah del WAI-fai?' },
      en: { texto: "What's the wifi password?", lectura: 'uats da uái-fai pás-uord?' },
      fr: { texto: 'Quel est le mot de passe du wifi ?', lectura: 'kel é le mo de pas diu ui-fí?' },
      ja: { texto: 'Wi-Fiのパスワードは何ですか？', lectura: 'uái-fai no pa-su-waa-do wa nan des ka?' },
    },
  },
  {
    id: 'hora_cierra', es: '¿A qué hora cierra?', en: 'What time does it close?',
    textos: {
      es: { texto: '¿A qué hora cierra?', lectura: 'ah KEH OH-rah see-EH-rrah?' },
      en: { texto: 'What time does it close?', lectura: 'uat taim das it clous?' },
      fr: { texto: 'À quelle heure ça ferme ?', lectura: 'a kel er sa ferm?' },
      ja: { texto: '何時に閉まりますか？', lectura: 'nan-ji ni shi-ma-ri-mas ka?' },
    },
  },
  {
    id: 'lleveme', es: 'Lléveme a esta dirección, por favor', en: 'Take me to this address, please',
    textos: {
      es: { texto: 'Lléveme a esta dirección, por favor', lectura: 'YEH-veh-meh ah ES-tah dee-rek-see-ON, por fah-VOR' },
      en: { texto: 'Take me to this address, please', lectura: 'teik mi tu this a-dres, plis' },
      fr: { texto: 'Emmenez-moi à cette adresse, s\'il vous plaît', lectura: 'am-ne-muá a set a-dres, sil vu plé' },
      ja: { texto: 'この住所までお願いします', lectura: 'ko-no juu-sho ma-de o-ne-gai shi-mas' },
    },
  },
  {
    id: 'ayuda', es: 'Necesito ayuda', en: 'I need help',
    textos: {
      es: { texto: 'Necesito ayuda, por favor', lectura: 'neh-seh-SEE-toh ah-YOO-dah, por fah-VOR' },
      en: { texto: 'I need help, please', lectura: 'ai nid jelp, plis' },
      fr: { texto: "J'ai besoin d'aide, s'il vous plaît", lectura: 'zhe be-suán ded, sil vu plé' },
      ja: { texto: '助けてください', lectura: 'ta-su-ke-te ku-da-sai' },
    },
  },
];

// Voz del dispositivo para leer cada frase en su idioma (etiqueta
// BCP 47 que entiende la síntesis del sistema). Sin voz de ese idioma
// instalada, el sistema cae a otra o no suena: la UI avisa, no se
// inventa audio.
const VOZ_POR_IDIOMA_FRASES = { es: 'es-MX', en: 'en-US', fr: 'fr-FR', ja: 'ja-JP' };

export function vozDeIdiomaFrases(idioma) {
  return VOZ_POR_IDIOMA_FRASES[idioma] || VOZ_POR_IDIOMA_FRASES.es;
}

// Frase lista para mostrar/copiar en un idioma.
export function fraseEnIdioma(frase, idioma) {
  const lang = IDIOMAS_FRASES.includes(idioma) ? idioma : 'es';
  const entrada = frase?.textos?.[lang] || frase?.textos?.es || { texto: '', lectura: '' };
  return { texto: entrada.texto, lectura: entrada.lectura };
}
