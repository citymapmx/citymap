// Listas por horario de la home: "Para iniciar el día" (mañana),
// "Hora de comer" (mediodía) y "Para cerrar el día" (noche).
//
// Reglas:
// - Entran restaurantes, cafeterías y bares/antros sin importar el plan
//   (free, destacado o premium): el plan nunca filtra ni ordena.
// - Solo entran los que están abiertos ahora (según su horario).
// - El orden es aleatorio con semilla: misma semilla = mismo orden (sin
//   parpadeo al resolver el GPS o al llegar más datos), semilla distinta
//   = orden distinto. La home usa una semilla nueva en cada carga.

// Categorías de la BD (vienen en singular o plural según el negocio).
export const NIGHT_CATEGORIES = new Set([
  "restaurantes", "restaurante",
  "cafeterias", "cafeteria", "cafe",
  "antros y bares", "antros", "bar", "club", "cerveceria",
]);

export const LUNCH_CATEGORIES = new Set([
  "restaurantes", "restaurante", "comida rapida", "mariscos", "tacos", "pizzeria",
]);

export const BREAKFAST_CATEGORIES = new Set([
  "restaurantes", "restaurante", "comida rapida", "mariscos", "tacos", "pizzeria", "comida",
]);

export function businessCategory(b) {
  return String(b?.category || "").toLowerCase().trim();
}

export function hasTag(b, tag) {
  return Array.isArray(b?.tags) && b.tags.some(t => typeof t === "string" && t.toLowerCase() === tag);
}

// Noche (19:00-04:00): restaurantes, cafeterías y bares/antros, o con tag "cenas".
export function isNightSpot(b) {
  return NIGHT_CATEGORIES.has(businessCategory(b)) || hasTag(b, "cenas");
}

// Mediodía (12:00-19:00): lugares para comer, o con tag "comidas".
export function isLunchSpot(b) {
  return LUNCH_CATEGORIES.has(businessCategory(b)) || hasTag(b, "comidas");
}

// Mañana (04:00-12:00): cafeterías, lugares con desayunos o para comer.
export function isBreakfastSpot(b) {
  const cat = businessCategory(b);
  return cat === "cafe" || hasTag(b, "desayunos") || BREAKFAST_CATEGORIES.has(cat);
}

// Restaurantes y cafeterías (respaldo cuando no hay nada abierto en la franja).
export function isFoodSpot(b) {
  return ["restaurantes", "restaurante", "cafeterias", "cafeteria", "cafe"].includes(businessCategory(b));
}

// Franja según la hora local (0-23). La noche arranca a las 19:00
// (8 dic 2026, reporte de Jonathan: a las 17:49 ya salía
// "Para cerrar el día" y se veía muy temprano).
export function getTimeSlot(hour) {
  if (hour >= 19 || hour < 4) return { key: "night", title: "Para cerrar el día" };
  if (hour >= 12) return { key: "lunch", title: "Hora de comer" };
  return { key: "morning", title: "Para iniciar el día" };
}

export function spotForSlot(b, slotKey) {
  if (slotKey === "night") return isNightSpot(b);
  if (slotKey === "lunch") return isLunchSpot(b);
  return isBreakfastSpot(b);
}

// Pseudo-aleatorio con semilla: determinista por par (id, semilla).
export function seededRand(id, seed) {
  let h = seed ^ 0xdeadbeef;
  const s = String(id || "");
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 0x9e3779b9);
    h ^= h >>> 16;
  }
  return (h >>> 0) / 0xffffffff;
}

// Orden aleatorio (con semilla) sin modificar la lista original.
export function shuffleBySeed(list, seed) {
  return [...list].sort((a, b) => seededRand(a.id, seed) - seededRand(b.id, seed));
}

// Marca de un negocio para el tope por cadena (16 dic 2026, Jonathan:
// «Para cerrar el día» salía puro Qin). Las sucursales de una cadena
// comparten logotipo (el tigre de Qin) o el arranque del nombre
// («Qin Oriental Food Centro», «Louie Burger Americana»): con eso se
// agrupan sin necesidad de una lista de sucursales.
export function brandKey(b) {
  if (b?.logo_url) return `logo:${b.logo_url}`;
  const name = String(b?.name || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().split(/[-|·]/)[0].trim();
  const words = name.split(/\s+/).filter(Boolean);
  return `name:${words.slice(0, 2).join(" ") || b?.id || ""}`;
}

// Corte con tope por marca: de la lista ya revuelta toma hasta
// `maxPerBrand` tarjetas de cada marca. Si no hay marcas suficientes
// para llenar el corte (ciudad chica), rellena con el resto en orden:
// el tope evita que una cadena llene la fila cuando hay alternativas,
// no deja la sección vacía cuando no las hay.
export function capByBrand(list, limit = 8, maxPerBrand = 2) {
  const taken = [];
  const skipped = [];
  const perBrand = new Map();
  for (const b of list || []) {
    const key = brandKey(b);
    const count = perBrand.get(key) || 0;
    if (count < maxPerBrand && taken.length < limit) {
      taken.push(b);
      perBrand.set(key, count + 1);
    } else {
      skipped.push(b);
    }
  }
  for (const b of skipped) {
    if (taken.length >= limit) break;
    taken.push(b);
  }
  return taken;
}

// Selección de la lista por horario: revuelve con la semilla de la
// carga y corta con tope por marca. El plan no filtra ni ordena.
export function selectTimeList(candidates, seed, limit = 8) {
  return capByBrand(shuffleBySeed(candidates || [], seed), limit, 2);
}

// Semilla numérica del día (AAAAMMDD) para rotaciones diarias.
// Con seededRand la avalancha del hash hace que el orden cambie de
// verdad de un día a otro y sea el mismo todo el día.
export function dailySeed(date = new Date()) {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

// «Experiencias destacadas»: 5 del día, rotando cada día (16 dic
// 2026, Jonathan: siempre salía el mismo tour primero; la semilla
// anterior se pegaba al final del id y casi no movía el orden).
export function pickDailyExperiences(experiences, date = new Date(), limit = 5) {
  if (!Array.isArray(experiences) || experiences.length === 0) return [];
  return shuffleBySeed(experiences, dailySeed(date)).slice(0, limit);
}
