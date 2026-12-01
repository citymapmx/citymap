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

// ¿El nombre del lugar contiene una marca conocida? La marca tiene
// que aparecer como palabras completas y seguidas: «La Gas» pasa,
// pero «La Gasolinera» no (sus palabras son «la» y «gasolinera»).
export function isKnownGasBrand(name) {
  const words = normalizeGasName(name).split(" ").filter(Boolean);
  if (!words.length) return false;
  return GAS_BRANDS.some((brand) => {
    const brandWords = normalizeGasName(brand).split(" ").filter(Boolean);
    if (!brandWords.length) return false;
    for (let i = 0; i + brandWords.length <= words.length; i++) {
      if (brandWords.every((w, j) => words[i + j] === w)) return true;
    }
    return false;
  });
}
