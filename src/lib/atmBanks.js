// Cajeros solo de bancos (5 dic 2026, Jonathan, con captura de
// Tlaquepaque: el mapa marcaba cajeros cerrados o dentro de tiendas).
// Un cajero pasa solo si su nombre trae un banco de la lista y NO
// trae una tienda: la tienda manda sobre el banco («BBVA Walmart»
// es un cajero dentro de una tienda y queda fuera). Los nombres sin
// banco («Cajero automático», «ATM») también quedan fuera: no se
// puede saber que sean de un banco.
//
// La comparación ignora mayúsculas y acentos y busca cada banco
// como palabras completas y seguidas, igual que `gasBrands.js`.

// Bancos con cajeros en México (nombres tal cual se ven en el mapa).
export const MEXICAN_BANKS = [
  // Los grandes
  "Banamex",
  "Citibanamex",
  "Citi",
  "BBVA",
  "Bancomer",
  "Santander",
  "Banorte",
  "HSBC",
  "Scotiabank",
  "BanBajío",
  "Banco del Bajío",
  "Inbursa",
  "Banco Azteca",
  "BanCoppel",
  "Afirme",
  "Banregio",
  "Monex",
  "Banco del Bienestar",
  "Bansefi",
  "Compartamos",
  "Intercam",
  "Actinver",
  "Multiva",
  "Mifel",
  "Consubanco",
  "Bancrea",
  "Banco Base",
  "Bx+",
  "Ve por Más",
  "Forjadores",
  // Internacionales con presencia en las ciudades de la app
  // (España, EE. UU., Colombia, Brasil): sus cajeros también son
  // de banco, no de tienda.
  "Chase",
  "Bank of America",
  "Wells Fargo",
  "Sabadell",
  "Banco Sabadell",
  "CaixaBank",
  "Itaú",
  "Bradesco",
  "Banco do Brasil",
  "Bancolombia",
  "Davivienda",
  "Banco de Bogotá",
];

// Tiendas (o palabras de tienda): si el nombre trae alguna, el
// cajero está dentro de una tienda y queda fuera aunque traiga
// banco. «Plaza» NO está aquí a propósito: «BBVA Plaza Patria» es
// una sucursal de banco, no un cajero de tienda.
export const ATM_STORE_WORDS = [
  "Oxxo",
  "Walmart",
  "Soriana",
  "Chedraui",
  "Aurrera",
  "Bodega Aurrera",
  "Superama",
  "HEB",
  "Costco",
  "Sam's",
  "7 Eleven",
  "Seven Eleven",
  "Farmacia",
  "Benavides",
  "del Ahorro",
  "Tienda",
  "Supermercado",
  "Mercado",
  "Circle K",
  "Extra",
  "Kiosko",
  "La Comer",
  "City Market",
  "Casa Ley",
  "Calimax",
  "Elektra",
];

function normalizeAtmName(name) {
  return String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function containsPhrase(words, phraseWords) {
  if (!phraseWords.length) return false;
  for (let i = 0; i + phraseWords.length <= words.length; i++) {
    if (phraseWords.every((w, j) => words[i + j] === w)) return true;
  }
  return false;
}

function phraseWords(phrase) {
  return normalizeAtmName(phrase).split(" ").filter(Boolean);
}

// ¿Es un cajero de banco? `businessStatus` es el estado operativo
// de Places (OPERATIONAL / CLOSED_TEMPORARILY / CLOSED_PERMANENTLY):
// si viene y no es OPERATIONAL, queda fuera. Si no viene (Google no
// siempre lo publica), no se castiga: el filtro por nombre ya deja
// fuera los de tienda. No se exige horario: muchos cajeros 24 h no
// publican horario y desaparecerían.
export function isBankAtm(name, businessStatus) {
  if (businessStatus && businessStatus !== "OPERATIONAL") return false;
  const words = normalizeAtmName(name).split(" ").filter(Boolean);
  if (!words.length) return false;
  if (ATM_STORE_WORDS.some((store) => containsPhrase(words, phraseWords(store)))) return false;
  return MEXICAN_BANKS.some((bank) => containsPhrase(words, phraseWords(bank)));
}
