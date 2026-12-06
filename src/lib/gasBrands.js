// Marcas conocidas de gasolinera (30 nov 2026, Jonathan: solo
// marcas conocidas — Google clasifica como gasolinera lugares que no
// lo son, p. ej. «Refa Aceite» en Tepic, una refaccionaria de aceites).
//
// La lista es MUNDIAL porque la app tiene ciudades de todo el mundo:
// globales + México + España, Colombia, Argentina, Brasil, Perú,
// Chile, Estados Unidos, Canadá, Reino Unido, Australia, Japón y
// Oriente Medio. Para agregar una marca, añade su nombre tal cual se
// ve en el mapa (con mayúsculas y acentos); la comparación ignora
// mayúsculas y acentos y busca el nombre como palabras completas y
// seguidas dentro del nombre del lugar.
//
// Compromiso que Jonathan aceptó: las gasolineras independientes sin
// marca (p. ej. «Gasolinera Vásquez», «Gasolinera El Cien») ya NO
// aparecen, porque su nombre no trae marca conocida.

export const GAS_BRANDS = [
  // Globales
  "Shell",
  "BP",
  "Mobil",
  "Exxon",
  "Esso",
  "Chevron",
  "Texaco",
  "TotalEnergies",
  "Total",
  "Gulf",
  "Sunoco",
  "Arco",
  "Valero",
  "Repsol",
  "Petrobras",
  "YPF",
  "Ecopetrol",
  "Terpel",
  "Primax",
  "Puma Energy",
  "Eni",
  "Agip",
  "OMV",
  "MOL",
  "Lukoil",
  "Orlen",
  "Circle K",
  "7-Eleven",
  "Costco",
  "Sam's Club",
  "QuikTrip",
  "Wawa",
  "Sheetz",
  "Speedway",
  "Marathon",
  "Citgo",
  "Sinclair",
  "Phillips 66",
  "Conoco",
  "76",
  "Irving",
  "Petronas",
  "Caltex",
  "Ampol",
  "Z Energy",
  "Equinor",
  "Statoil",
  "Aramco",
  "Q8",
  "Tamoil",
  "Avia",
  "Jet",
  "Eneos",
  "Idemitsu",
  "Gazprom",
  "Rompetrol",
  // México
  "Pemex",
  "Oxxo Gas",
  "G500",
  "Rendichicas",
  "Hidrosina",
  "La Gas",
  "FullGas",
  "Petro Seven",
  "KPetrom",
  "Red Energy",
  "Akron",
  "Gasmart",
  "CombuExpress",
  "Eco Gas",
  "Gasomax",
  "Súper Servicio",
  // España y resto de Europa
  "Cepsa",
  "Galp",
  "Disa",
  "Ballenoil",
  "Plenergy",
  "Petroprix",
  "Eroski",
  "Murco",
  "Applegreen",
  // Latinoamérica
  "Axion",
  "Dapsa",
  "Refinor",
  "Ipiranga",
  "Ale",
  "Copec",
  "Biomax",
  "Zeuss",
  "Pecsa",
  "Petroperu",
  // Estados Unidos y Canadá
  "Love's",
  "Pilot",
  "Flying J",
  "Buc-ee's",
  "Petro-Canada",
  "Ultramar",
  "Canadian Tire",
  "Co-op",
  // Asia, Oceanía y Oriente Medio
  "Indian Oil",
  "Bharat",
  "Gull",
  "ADNOC",
  "Emarat",
  "ENOC",
  "Cosmo",
];

// Nombre → palabras en minúsculas sin acentos ni puntuación, para
// comparar «PEMEX», «Súper Servicio» o «7-Eleven» sin importar cómo
// vengan escritos.
function normalizeGasName(name) {
  return String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Palabras que pueden acompañar a una marca corta sin que el nombre
// deje de ser una gasolinera («Gasolinera Pemex», «Shell Select»,
// «76 Station»): todo lo demás hace sospechar que es otro negocio
// con esa palabra («Arco Iris», «Total Parts», «Ale's»).
const GAS_CONTEXT_WORDS = new Set([
  "gas", "gasolinera", "gasolineria", "estacion", "servicio", "servicios",
  "super", "auto", "express", "station", "energy", "energies", "mart",
  "food", "stop", "center", "centro", "plaza", "petrol", "fuel", "fuels",
  "oil", "travel", "go", "plus", "24h", "select", "shop", "mini",
  "prime", "elite", "premium", "diesel", "magna",
]);

// 5 dic 2026 (Jonathan: en México solo Pemex, para no saturar el
// mapa de gas): en ciudades mexicanas el filtro de gas es solo
// Pemex; fuera de México sigue la lista mundial de arriba. Pemex
// como palabra completa: «Gasolinera Pemex» pasa, «Pemex» sola pasa.
export function isPemexGasBrand(name) {
  const words = normalizeGasName(name).split(" ").filter(Boolean);
  return words.includes("pemex");
}

// ¿El nombre del lugar contiene una marca conocida? La marca tiene
// que aparecer como palabras completas y seguidas: «La Gas» pasa,
// pero «La Gasolinera» no (sus palabras son «la» y «gasolinera»).
// Marcas cortas (5 letras o menos juntando sus palabras: Total,
// Arco, Jet, Ale, 76, Q8, Shell, Esso…): solo valen si TODO lo demás
// del nombre es contexto de gas; si no, es otro negocio con esa
// palabra y pasa el filtro (30 nov 2026, análisis de la sección).
export function isKnownGasBrand(name) {
  const words = normalizeGasName(name).split(" ").filter(Boolean);
  if (!words.length) return false;
  return GAS_BRANDS.some((brand) => {
    const brandWords = normalizeGasName(brand).split(" ").filter(Boolean);
    if (!brandWords.length) return false;
    const isShort = brandWords.join("").length <= 5;
    for (let i = 0; i + brandWords.length <= words.length; i++) {
      if (!brandWords.every((w, j) => words[i + j] === w)) continue;
      if (!isShort) return true;
      const rest = [...words.slice(0, i), ...words.slice(i + brandWords.length)];
      if (rest.every((w) => GAS_CONTEXT_WORDS.has(w) || /^\d+$/.test(w))) return true;
    }
    return false;
  });
}
