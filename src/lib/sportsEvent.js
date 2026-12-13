// Plantilla deportiva «Póster» (opción C elegida por Jonathan el 13 dic
// 2026): escudos gigantes, sin fotos de internet. La plantilla se activa
// con la categoría existente `Deportes` — el interruptor «Evento
// deportivo» de crear/editar guarda exactamente esa categoría, sin
// columna nueva ni migración — y solo sustituye el hueco de la foto
// cuando el evento NO tiene foto. Si Jonathan ya eligió una foto en el
// picker (img_url), esa foto manda en listado, ficha y compartir.
//
// Los escudos son assets propios de la plantilla en Supabase Storage
// (`media/cityguide/escudos/<equipo>.webp`, nombre estable), verificados
// visualmente uno por uno el 13 dic 2026. Un equipo sin escudo verificado
// en este registro NO inventa logo: la plantilla pinta sus iniciales.

const CREST_BASE =
  'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/escudos';

function crest(slug) {
  return `${CREST_BASE}/${slug}.webp`;
}

// color: fondo del lado del equipo en el póster (oscuro, para que el
// escudo resalte). aliases: cómo puede venir escrito en el título.
const TEAMS = [
  { slug: 'chivas', name: 'Chivas', color: '#8f0a24', aliases: ['chivas', 'guadalajara', 'club deportivo guadalajara'] },
  { slug: 'atlas', name: 'Atlas', color: '#1c1c22', aliases: ['atlas'] },
  { slug: 'leon', name: 'León', color: '#0a5c2e', aliases: ['leon', 'club leon'] },
  { slug: 'atletico-san-luis', name: 'Atlético de San Luis', color: '#7a1020', aliases: ['atletico de san luis', 'atletico san luis'] },
  { slug: 'necaxa', name: 'Necaxa', color: '#8f0a24', aliases: ['necaxa'] },
  { slug: 'puebla', name: 'Puebla', color: '#123a6d', aliases: ['puebla'] },
  { slug: 'pachuca', name: 'Pachuca', color: '#123a6d', aliases: ['pachuca'] },
  { slug: 'santos-laguna', name: 'Santos Laguna', color: '#0a5c2e', aliases: ['santos laguna', 'santos'] },
  { slug: 'toluca', name: 'Toluca', color: '#8f0a24', aliases: ['toluca'] },
  { slug: 'tijuana', name: 'Tijuana', color: '#7a1020', aliases: ['tijuana', 'xolos'] },
  { slug: 'america', name: 'América', color: '#8a6d00', aliases: ['america', 'club america'] },
  { slug: 'cruz-azul', name: 'Cruz Azul', color: '#123a6d', aliases: ['cruz azul'] },
  { slug: 'monterrey', name: 'Monterrey', color: '#102a52', aliases: ['monterrey', 'rayados'] },
  { slug: 'fc-juarez', name: 'FC Juárez', color: '#14532d', aliases: ['fc juarez', 'juarez'] },
  { slug: 'charros-de-jalisco', name: 'Charros de Jalisco', color: '#003da5', aliases: ['charros de jalisco', 'charros'] },
  { slug: 'jaguares-de-nayarit', name: 'Jaguares de Nayarit', color: '#0b2a52', aliases: ['jaguares de nayarit', 'jaguares'] },
  { slug: 'yaquis-de-obregon', name: 'Yaquis de Obregón', color: '#102a52', aliases: ['yaquis de obregon', 'yaquis de ciudad obregon', 'yaquis'] },
  { slug: 'naranjeros-de-hermosillo', name: 'Naranjeros de Hermosillo', color: '#7a2d00', aliases: ['naranjeros de hermosillo', 'naranjeros'] },
  { slug: 'venados-de-mazatlan', name: 'Venados de Mazatlán', color: '#7d0d1d', aliases: ['venados de mazatlan', 'venados'] },
  { slug: 'aguilas-de-mexicali', name: 'Águilas de Mexicali', color: '#7a1020', aliases: ['aguilas de mexicali', 'aguilas'] },
  { slug: 'astros-de-jalisco', name: 'Astros de Jalisco', color: '#123a6d', aliases: ['astros de jalisco', 'astros'] },
  { slug: 'guaiqueries-de-margarita', name: 'Guaiqueríes de Margarita', color: '#14532d', aliases: ['guaiqueries de margarita', 'guaiqueries'] },
  { slug: 'real-esteli', name: 'Real Estelí', color: '#7a1020', aliases: ['real esteli'] },
  { slug: 'tigres-de-alica', name: 'Tigres de Álica', color: '#7a2d00', aliases: ['tigres de alica'] },
  { slug: 'los-cabos-united', name: 'Los Cabos United', color: '#123a3d', aliases: ['los cabos united'] },
  { slug: 'irapuato', name: 'Irapuato', color: '#123a6d', aliases: ['irapuato'] },
  { slug: 'cordobes-fc', name: 'Cordobés FC', color: '#1c1c22', aliases: ['cordobes fc', 'cordobes'] },
  { slug: 'deportiva-venados', name: 'Deportiva Venados', color: '#14532d', aliases: ['deportiva venados'] },
  { slug: 'atletico-celaya', name: 'Atlético Celaya', color: '#102a52', aliases: ['atletico celaya', 'club atletico celaya', 'celaya'] },
  { slug: 'montaneses-fc', name: 'Montañeses FC', color: '#1c1c22', aliases: ['montaneses fc', 'montaneses'] },
];

export const SPORTS_TEAMS = TEAMS.map((team) => ({ ...team, crestUrl: crest(team.slug) }));

export function normalizeSportsText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function isSportsCategory(category) {
  const normalized = normalizeSportsText(category);
  return normalized === 'deportes' || normalized === 'deporte';
}

export function isSportsEvent(event) {
  return isSportsCategory(event?.event_category || event?.category);
}

export function sportsTeamInitials(name) {
  const words = String(name || '')
    .replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((word) => word && !/^(de|del|la|el|los|las|fc|club)$/i.test(word));
  if (!words.length) return '?';
  return words.slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join('');
}

function resolveTeam(rawName) {
  const name = String(rawName || '').trim();
  const normalized = normalizeSportsText(name);
  const found = TEAMS.find((team) => team.aliases.includes(normalized));
  if (found) {
    return {
      name,
      displayName: found.name,
      slug: found.slug,
      crestUrl: crest(found.slug),
      color: found.color,
      initials: sportsTeamInitials(found.name),
      verified: true,
    };
  }
  return {
    name,
    displayName: name,
    slug: null,
    crestUrl: null,
    color: null,
    initials: sportsTeamInitials(name),
    verified: false,
  };
}

// Título esperado: «Local vs Visitante — Liga» (también «vs.»). La liga
// es lo que va tras el guion largo; si no hay, no se inventa ninguna.
export function parseSportsMatch(title) {
  const text = String(title || '').trim();
  const match = text.match(/^(.+?)\s+vs\.?\s+(.+?)(?:\s+[—–-]\s+(.+))?$/i);
  if (!match) return null;
  const homeName = match[1].trim();
  const awayName = match[2].trim();
  if (!homeName || !awayName) return null;
  return {
    home: resolveTeam(homeName),
    away: resolveTeam(awayName),
    league: (match[3] || '').trim(),
    title: text,
  };
}

// La plantilla póster solo entra sin foto: una foto elegida por Jonathan
// en el picker (o subida por el organizador) siempre se respeta.
export function sportsPosterForEvent(event) {
  if (!isSportsEvent(event)) return null;
  if (event?.img_url || event?.img) return null;
  const match = parseSportsMatch(event?.title);
  if (match) return { ...match, generic: false };
  return {
    home: null,
    away: null,
    league: '',
    title: String(event?.title || '').trim(),
    generic: true,
  };
}
