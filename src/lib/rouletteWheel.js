// Ruleta del modal «Sorpréndeme»: segmentos y matemática del giro.
// La rueda cae en una categoría y de ahí se elige un lugar al azar.
// Los 8 segmentos fijos son los de la opción 1 de la página de propuestas
// (la página ya no está en el workspace, así que los colores y el tamaño
// de la rueda se fijaron aquí; los textos del modal no cambian).

export const ROULETTE_TURNS = 5;
export const ROULETTE_SPIN_MS = 2000;
export const ROULETTE_DWELL_MS = 500;
export const ROULETTE_COLORS = ['#F59E0B', '#EF4444', '#10B981', '#3B82F6', '#8B5CF6', '#EC4899', '#14B8A6', '#F97316'];

// Los 8 segmentos de la propuesta: se usan para 'sorpresa' (sin categorías
// propias) y para 'eventos' (ahí la rueda es solo la animación; los eventos
// no se filtran por categoría, igual que el dado no filtraba nada).
export const ROULETTE_FIXED_CATEGORIES = ['pizza', 'hamburguesa', 'taco', 'cafe', 'postre', 'sushi', 'cerveza', 'antro'];

const CATEGORY_META = {
  restaurante: { emoji: '🍽️', label: 'Restaurante' },
  marisco: { emoji: '🦐', label: 'Marisco' },
  taco: { emoji: '🌮', label: 'Tacos' },
  pizza: { emoji: '🍕', label: 'Pizza' },
  sushi: { emoji: '🍣', label: 'Sushi' },
  hamburguesa: { emoji: '🍔', label: 'Hamburguesa' },
  alitas: { emoji: '🍗', label: 'Alitas' },
  comida: { emoji: '🍲', label: 'Comida' },
  cenaduria: { emoji: '🍲', label: 'Cenaduría' },
  cena: { emoji: '🍽️', label: 'Cena' },
  cafeteria: { emoji: '☕', label: 'Cafetería' },
  cafe: { emoji: '☕', label: 'Café' },
  postre: { emoji: '🍰', label: 'Postres' },
  helado: { emoji: '🍦', label: 'Helado' },
  churro: { emoji: '🍩', label: 'Churros' },
  crepa: { emoji: '🥞', label: 'Crepas' },
  bar: { emoji: '🍸', label: 'Bar' },
  antro: { emoji: '🪩', label: 'Antro' },
  cantina: { emoji: '🍺', label: 'Cantina' },
  coctel: { emoji: '🍹', label: 'Cóctel' },
  cocteleria: { emoji: '🍹', label: 'Coctelería' },
  cerveza: { emoji: '🍺', label: 'Cerveza' },
  cerveceria: { emoji: '🍻', label: 'Cervecería' },
  michelada: { emoji: '🍺', label: 'Michelada' },
  mezcaleria: { emoji: '🥃', label: 'Mezcalería' },
  pub: { emoji: '🍻', label: 'Pub' },
  botanero: { emoji: '🥜', label: 'Botanero' },
  'club nocturno': { emoji: '🌃', label: 'Club nocturno' },
  discoteca: { emoji: '🪩', label: 'Discoteca' },
  disco: { emoji: '💿', label: 'Disco' },
  karaoke: { emoji: '🎤', label: 'Karaoke' },
  'punto de interes': { emoji: '📍', label: 'Punto de interés' },
  atraccion: { emoji: '🎡', label: 'Atracción' },
  turismo: { emoji: '🧭', label: 'Turismo' },
  parque: { emoji: '🌳', label: 'Parque' },
  museo: { emoji: '🏛️', label: 'Museo' },
  senderismo: { emoji: '🥾', label: 'Senderismo' },
  tour: { emoji: '🗺️', label: 'Tour' },
  lugar: { emoji: '📍', label: 'Lugar' },
  experiencia: { emoji: '🧭', label: 'Experiencia' },
  mirador: { emoji: '🌄', label: 'Mirador' },
  playa: { emoji: '🏖️', label: 'Playa' },
  laguna: { emoji: '🌊', label: 'Laguna' },
  rancho: { emoji: '🐴', label: 'Rancho' },
  balneario: { emoji: '🏊', label: 'Balneario' },
  paseo: { emoji: '🚶', label: 'Paseo' },
  reserva: { emoji: '🌿', label: 'Reserva' },
  cascada: { emoji: '💧', label: 'Cascada' },
  zoologico: { emoji: '🦁', label: 'Zoológico' },
  compras: { emoji: '🛍️', label: 'Compras' },
  tienda: { emoji: '🏬', label: 'Tienda' },
  boutique: { emoji: '👗', label: 'Boutique' },
  plaza: { emoji: '🏬', label: 'Plaza' },
  comercial: { emoji: '🛒', label: 'Centro comercial' },
  ropa: { emoji: '👕', label: 'Ropa' },
  moda: { emoji: '👗', label: 'Moda' },
  zapateria: { emoji: '👟', label: 'Zapatería' },
  mall: { emoji: '🛍️', label: 'Mall' },
  departamental: { emoji: '🏬', label: 'Departamental' },
};

const fallbackMeta = key => ({ emoji: '📍', label: key.charAt(0).toUpperCase() + key.slice(1) });

// Segmentos de la rueda para un plan: las primeras 8 categorías del plan.
// 'sorpresa' y 'eventos' no tienen categorías propias y usan las 8 fijas.
export function wheelSegmentsForMood(mood) {
  const keys = (mood.id === 'sorpresa' || mood.id === 'eventos')
    ? ROULETTE_FIXED_CATEGORIES
    : (mood.cats || []).slice(0, 8);
  return keys.map((key, i) => ({ key, ...(CATEGORY_META[key] || fallbackMeta(key)), color: ROULETTE_COLORS[i % ROULETTE_COLORS.length] }));
}

// Grados que debe girar la rueda para que el centro del segmento `index`
// quede bajo el puntero (arriba, -90°), tras `turns` vueltas completas.
// Los ángulos se miden en sentido horario desde el este (como en SVG).
export function wheelRotationForSegment(index, count, turns = ROULETTE_TURNS) {
  const seg = 360 / count;
  const center = index * seg + seg / 2;
  const rot = (((-90 - center) % 360) + 360) % 360;
  return turns * 360 + rot;
}

// Categorías que la base distingue de verdad (category/type, verificado
// por PostgREST el 6 dic 2026 sobre los 868 negocios aprobados, con la
// misma lógica de `isValidMatch`): la rueda no cae en taco, pizza, sushi,
// postre, alitas, helado, churro ni crepa porque ningún negocio las trae
// — todo es categoría «restaurantes» con type vacío. Si la base empieza a
// distinguir alguna (p. ej. un type «Taquerías» con suficientes filas),
// se agrega aquí.
export const ROULETTE_DB_CATEGORIES = new Set([
  'restaurante', 'marisco', 'hamburguesa', 'comida',
  'cafeteria', 'cafe', 'bar', 'antro', 'cerveza',
  'parque', 'lugar', 'playa', 'compras', 'plaza',
]);

// Elige el segmento en el que cae la rueda: solo entre los que tienen al
// menos un lugar (hasMatch), para que la categoría marcada sea la que luego
// se busca. Si ninguno tiene, cae solo en segmentos que la base distingue
// (keys ∩ ROULETTE_DB_CATEGORIES) y, si ni eso hay, en cualquiera (el
// resultado usa el plan completo, como el dado).
// El regreso a «cualquiera» NO puede ser el primer recurso: los pines
// cargados son solo los 20 primeros por rating y en Guadalajara ninguno
// es cafetería, así que el 6 dic la rueda de «café» cayó en Postres por
// este regreso aleatorio (Postres tiene 0 coincidencias en toda la base).
export function pickLandingIndex(count, hasMatch, keys) {
  const available = [];
  for (let i = 0; i < count; i++) if (hasMatch(i)) available.push(i);
  if (available.length) return available[Math.floor(Math.random() * available.length)];
  const dbPool = [];
  if (keys) for (let i = 0; i < count; i++) if (ROULETTE_DB_CATEGORIES.has(keys[i])) dbPool.push(i);
  const pool = dbPool.length ? dbPool : Array.from({ length: count }, (_, i) => i);
  return pool[Math.floor(Math.random() * pool.length)];
}

// Qué segmento queda bajo el puntero tras girar `rotation` grados.
export function segmentAtTopAfterRotation(rotation, count) {
  const seg = 360 / count;
  const norm = (((rotation % 360) + 360) % 360);
  for (let i = 0; i < count; i++) {
    const center = (i * seg + seg / 2 + norm) % 360;
    if (Math.abs(center - 270) < seg / 2) return i;
  }
  return 0;
}
