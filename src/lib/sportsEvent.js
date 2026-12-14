// Plantilla deportiva «Póster» (Jonathan, 13 dic 2026): la preview
// B — nombre de cada equipo debajo de su escudo, VS entre los
// logos y letras chicas — sin fotos de internet. La plantilla se activa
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
// crestFile: nombre nuevo cuando un escudo se reemplaza (Jaguares v2,
// logotipo oficial blanco que mandó Jonathan el 13 dic 2026; el v1 era
// solo la «N» y la caché de un año exige nombre nuevo).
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
  { slug: 'jaguares-de-nayarit', name: 'Jaguares de Nayarit', color: '#0b2a52', aliases: ['jaguares de nayarit', 'jaguares'], crestFile: 'jaguares-de-nayarit-v2' },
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
  // Liga MX Clausura 2027 + Tomateros (LMP) (escudos verificados visualmente 13 dic 2026).
  { slug: 'queretaro', name: 'Querétaro', color: '#123a6d', aliases: ['queretaro', 'gallos blancos'] },
  { slug: 'atlante', name: 'Atlante', color: '#123a6d', aliases: ['atlante', 'potros de hierro'] },
  { slug: 'pumas', name: 'Pumas', color: '#102a52', aliases: ['pumas', 'pumas unam', 'club universidad nacional', 'universidad nacional'] },
  { slug: 'tigres', name: 'Tigres', color: '#8a6d00', aliases: ['tigres', 'tigres uanl', 'club tigres'] },
  { slug: 'tomateros-de-culiacan', name: 'Tomateros de Culiacán', color: '#7a1020', aliases: ['tomateros de culiacan', 'tomateros'] },
  { slug: 'capitanes-cdmx', name: 'Capitanes CDMX', color: '#102a52', aliases: ['capitanes cdmx', 'capitanes', 'mexico city capitanes', 'capitanes de la ciudad de mexico'] },
  // NBA G League: Capitanes y rivales (escudos verificados visualmente 13 dic 2026).
  { slug: 'memphis-hustle', name: 'Memphis Hustle', color: '#102a52', aliases: ['memphis hustle'] },
  { slug: 'valley-suns', name: 'Valley Suns', color: '#7a2d00', aliases: ['valley suns'] },
  { slug: 'coachella-valley-lakers', name: 'Coachella Valley Lakers', color: '#3b1d6e', aliases: ['coachella valley lakers', 'south bay lakers'] },
  { slug: 'rip-city-remix', name: 'Rip City Remix', color: '#7a1020', aliases: ['rip city remix'] },
  { slug: 'stockton-kings', name: 'Stockton Kings', color: '#3b1d6e', aliases: ['stockton kings'] },
  { slug: 'oklahoma-city-blue', name: 'Oklahoma City Blue', color: '#123a6d', aliases: ['oklahoma city blue', 'okc blue'] },
  { slug: 'san-diego-clippers', name: 'San Diego Clippers', color: '#102a52', aliases: ['san diego clippers'] },
  { slug: 'sioux-falls-skyforce', name: 'Sioux Falls Skyforce', color: '#7a1020', aliases: ['sioux falls skyforce'] },
  { slug: 'iowa-wolves', name: 'Iowa Wolves', color: '#0b2a52', aliases: ['iowa wolves'] },
  // MLS Sprint 2027 y rivales (escudos verificados visualmente 13 dic 2026).
  { slug: 'inter-miami', name: 'Inter Miami CF', color: '#7a1020', aliases: ['inter miami cf', 'inter miami'] },
  { slug: 'lafc', name: 'LAFC', color: '#1c1c22', aliases: ['lafc', 'los angeles fc'] },
  { slug: 'nycfc', name: 'NYCFC', color: '#123a6d', aliases: ['nycfc', 'new york city fc'] },
  { slug: 'la-galaxy', name: 'LA Galaxy', color: '#102a52', aliases: ['la galaxy', 'los angeles galaxy'] },
  { slug: 'philadelphia-union', name: 'Philadelphia Union', color: '#102a52', aliases: ['philadelphia union'] },
  { slug: 'dc-united', name: 'D.C. United', color: '#1c1c22', aliases: ['d c united', 'dc united'] },
  { slug: 'charlotte-fc', name: 'Charlotte FC', color: '#123a6d', aliases: ['charlotte fc'] },
  { slug: 'red-bull-new-york', name: 'Red Bull New York', color: '#7a1020', aliases: ['red bull new york', 'new york red bulls'] },
  { slug: 'toronto-fc', name: 'Toronto FC', color: '#7a1020', aliases: ['toronto fc'] },
  { slug: 'columbus-crew', name: 'Columbus Crew', color: '#1c1c22', aliases: ['columbus crew'] },
  { slug: 'san-diego-fc', name: 'San Diego FC', color: '#102a52', aliases: ['san diego fc'] },
  { slug: 'vancouver-whitecaps', name: 'Vancouver Whitecaps FC', color: '#102a52', aliases: ['vancouver whitecaps fc', 'vancouver whitecaps'] },
  { slug: 'sporting-kansas-city', name: 'Sporting Kansas City', color: '#123a6d', aliases: ['sporting kansas city'] },
  { slug: 'fc-dallas', name: 'FC Dallas', color: '#7a1020', aliases: ['fc dallas'] },
  { slug: 'houston-dynamo', name: 'Houston Dynamo', color: '#7a2d00', aliases: ['houston dynamo', 'houston dynamo fc'] },
  { slug: 'real-salt-lake', name: 'Real Salt Lake', color: '#7a1020', aliases: ['real salt lake'] },
  { slug: 'colorado-rapids', name: 'Colorado Rapids', color: '#7a1020', aliases: ['colorado rapids'] },
  { slug: 'st-louis-city-sc', name: 'St. Louis CITY SC', color: '#7a1020', aliases: ['st louis city sc', 'st louis city'] },
  { slug: 'san-jose-earthquakes', name: 'San Jose Earthquakes', color: '#123a6d', aliases: ['san jose earthquakes'] },
  { slug: 'portland-timbers', name: 'Portland Timbers', color: '#0a5c2e', aliases: ['portland timbers'] },
  { slug: 'minnesota-united', name: 'Minnesota United FC', color: '#123a6d', aliases: ['minnesota united fc', 'minnesota united'] },
  { slug: 'seattle-sounders', name: 'Seattle Sounders FC', color: '#14532d', aliases: ['seattle sounders fc', 'seattle sounders'] },
  { slug: 'austin-fc', name: 'Austin FC', color: '#14532d', aliases: ['austin fc'] },
  { slug: 'fc-cincinnati', name: 'FC Cincinnati', color: '#7a2d00', aliases: ['fc cincinnati'] },
  { slug: 'nashville-sc', name: 'Nashville SC', color: '#102a52', aliases: ['nashville sc'] },
  { slug: 'cf-montreal', name: 'CF Montréal', color: '#123a6d', aliases: ['cf montreal'] },
  // NBA/NHL/selecciones ya en events (escudos verificados visualmente 13 dic 2026).
  { slug: 'new-york-knicks', name: 'New York Knicks', color: '#7a2d00', aliases: ['new york knicks', 'knicks'] },
  { slug: 'san-antonio-spurs', name: 'San Antonio Spurs', color: '#1c1c22', aliases: ['san antonio spurs', 'spurs'] },
  { slug: 'vancouver-canucks', name: 'Vancouver Canucks', color: '#123a6d', aliases: ['vancouver canucks', 'canucks'] },
  { slug: 'seattle-kraken', name: 'Seattle Kraken', color: '#0b2a52', aliases: ['seattle kraken', 'kraken'] },
  { slug: 'colombia', name: 'Colombia', color: '#8a6d00', aliases: ['colombia', 'duelo de leyendas colombia', 'seleccion colombia'] },
  { slug: 'espana', name: 'España', color: '#7a1020', aliases: ['espana', 'seleccion espana', 'seleccion espanola'] },
  // LMB (escudos verificados visualmente 13 dic 2026).
  { slug: 'acereros-de-monclova', name: 'Acereros de Monclova', color: '#102a52', aliases: ['acereros de monclova', 'acereros'] },
  { slug: 'algodoneros-union-laguna', name: 'Algodoneros Unión Laguna', color: '#7a1020', aliases: ['algodoneros union laguna', 'algodoneros'] },
  { slug: 'caliente-de-durango', name: 'Caliente de Durango', color: '#7a1020', aliases: ['caliente de durango', 'caliente durango', 'caliente'] },
  { slug: 'dorados-de-chihuahua', name: 'Dorados de Chihuahua', color: '#8a6d00', aliases: ['dorados de chihuahua', 'dorados chihuahua', 'dorados'] },
  { slug: 'rieleros-de-aguascalientes', name: 'Rieleros de Aguascalientes', color: '#102a52', aliases: ['rieleros de aguascalientes', 'rieleros'] },
  { slug: 'saraperos-de-saltillo', name: 'Saraperos de Saltillo', color: '#14532d', aliases: ['saraperos de saltillo', 'saraperos'] },
  { slug: 'sultanes-de-monterrey', name: 'Sultanes de Monterrey', color: '#102a52', aliases: ['sultanes de monterrey', 'sultanes'] },
  { slug: 'toros-de-tijuana', name: 'Toros de Tijuana', color: '#7a1020', aliases: ['toros de tijuana', 'toros tijuana'] },
  { slug: 'bravos-de-leon', name: 'Bravos de León', color: '#14532d', aliases: ['bravos de leon', 'bravos leon', 'bravos'] },
  { slug: 'conspiradores-de-queretaro', name: 'Conspiradores de Querétaro', color: '#3b1d6e', aliases: ['conspiradores de queretaro', 'conspiradores'] },
  { slug: 'diablos-rojos-del-mexico', name: 'Diablos Rojos del México', color: '#7a1020', aliases: ['diablos rojos del mexico', 'diablos rojos'] },
  { slug: 'el-aguila-de-veracruz', name: 'El Águila de Veracruz', color: '#7a1020', aliases: ['el aguila de veracruz', 'el aguila'] },
  { slug: 'guerreros-de-oaxaca', name: 'Guerreros de Oaxaca', color: '#102a52', aliases: ['guerreros de oaxaca', 'guerreros oaxaca', 'guerreros'] },
  { slug: 'leones-de-yucatan', name: 'Leones de Yucatán', color: '#8a6d00', aliases: ['leones de yucatan', 'leones yucatan', 'leones'] },
  { slug: 'olmecas-de-tabasco', name: 'Olmecas de Tabasco', color: '#14532d', aliases: ['olmecas de tabasco', 'olmecas'] },
  { slug: 'pericos-de-puebla', name: 'Pericos de Puebla', color: '#14532d', aliases: ['pericos de puebla', 'pericos'] },
  { slug: 'piratas-de-campeche', name: 'Piratas de Campeche', color: '#1c1c22', aliases: ['piratas de campeche', 'piratas campeche', 'piratas'] },
  { slug: 'tigres-de-quintana-roo', name: 'Tigres de Quintana Roo', color: '#102a52', aliases: ['tigres de quintana roo', 'tigres quintana roo'] },
  { slug: 'boston-celtics', name: 'Boston Celtics', color: '#0a5c2e', aliases: ['boston celtics', 'celtics'] },
  // NBA (escudos verificados visualmente 13 dic 2026).
  { slug: 'brooklyn-nets', name: 'Brooklyn Nets', color: '#1c1c22', aliases: ['brooklyn nets', 'nets'] },
  { slug: 'chicago-bulls', name: 'Chicago Bulls', color: '#7a1020', aliases: ['chicago bulls', 'bulls'] },
  { slug: 'dallas-mavericks', name: 'Dallas Mavericks', color: '#123a6d', aliases: ['dallas mavericks', 'mavericks'] },
  { slug: 'denver-nuggets', name: 'Denver Nuggets', color: '#102a52', aliases: ['denver nuggets', 'nuggets'] },
  { slug: 'golden-state-warriors', name: 'Golden State Warriors', color: '#123a6d', aliases: ['golden state warriors', 'warriors'] },
  { slug: 'houston-rockets', name: 'Houston Rockets', color: '#7a1020', aliases: ['houston rockets', 'rockets'] },
  { slug: 'indiana-pacers', name: 'Indiana Pacers', color: '#102a52', aliases: ['indiana pacers', 'pacers'] },
  { slug: 'la-clippers', name: 'LA Clippers', color: '#102a52', aliases: ['la clippers', 'los angeles clippers', 'clippers'] },
  { slug: 'los-angeles-lakers', name: 'Los Angeles Lakers', color: '#3b1d6e', aliases: ['los angeles lakers', 'lakers', 'la lakers'] },
  { slug: 'miami-heat', name: 'Miami Heat', color: '#7a1020', aliases: ['miami heat', 'heat'] },
  { slug: 'milwaukee-bucks', name: 'Milwaukee Bucks', color: '#0a3d2e', aliases: ['milwaukee bucks', 'bucks'] },
  { slug: 'minnesota-timberwolves', name: 'Minnesota Timberwolves', color: '#0b2a52', aliases: ['minnesota timberwolves', 'timberwolves'] },
  { slug: 'oklahoma-city-thunder', name: 'Oklahoma City Thunder', color: '#123a6d', aliases: ['oklahoma city thunder', 'thunder', 'okc thunder'] },
  { slug: 'orlando-magic', name: 'Orlando Magic', color: '#123a6d', aliases: ['orlando magic', 'magic'] },
  { slug: 'philadelphia-76ers', name: 'Philadelphia 76ers', color: '#123a6d', aliases: ['philadelphia 76ers', '76ers', 'sixers'] },
  { slug: 'phoenix-suns', name: 'Phoenix Suns', color: '#3b1d6e', aliases: ['phoenix suns', 'suns'] },
  { slug: 'caudillos-de-chihuahua', name: 'Caudillos de Chihuahua', color: '#7a1020', aliases: ['caudillos de chihuahua', 'caudillos'] },
  // LFA (escudos verificados visualmente 13 dic 2026).
  { slug: 'osos-de-monterrey', name: 'Osos de Monterrey', color: '#102a52', aliases: ['osos de monterrey', 'osos monterrey', 'osos'] },
  { slug: 'dinos-de-saltillo', name: 'Dinos de Saltillo', color: '#14532d', aliases: ['dinos de saltillo', 'dinos'] },
  { slug: 'raptors-del-valle-de-mexico', name: 'Raptors del Valle de México', color: '#14532d', aliases: ['raptors del valle de mexico', 'raptors valle de mexico', 'raptors'] },
  { slug: 'reyes-de-jalisco', name: 'Reyes de Jalisco', color: '#102a52', aliases: ['reyes de jalisco', 'reyes jalisco', 'reyes'] },
  { slug: 'gallos-negros-de-queretaro', name: 'Gallos Negros de Querétaro', color: '#1c1c22', aliases: ['gallos negros de queretaro', 'gallos negros'] },
  { slug: 'mexicas-de-la-ciudad-de-mexico', name: 'Mexicas de la Ciudad de México', color: '#7a1020', aliases: ['mexicas de la ciudad de mexico', 'mexicas'] },
  { slug: 'tecos-de-los-dos-laredos', name: 'Tecos de los Dos Laredos', color: '#7a1020', aliases: ['tecos de los dos laredos', 'tecos', 'tecolotes de los dos laredos'] },
  { slug: 'toros-del-estado-de-mexico', name: 'Toros del Estado de México', color: '#123a6d', aliases: ['toros del estado de mexico', 'toros edo mexico', 'toros estado de mexico'] },
  { slug: 'makos-cancun', name: 'Makos Cancún', color: '#0b2a52', aliases: ['makos cancun', 'makos', 'makos de cancun'] },
  { slug: 'panteras-cdmx', name: 'Panteras CDMX', color: '#1c1c22', aliases: ['panteras cdmx', 'panteras', 'panteras de la ciudad de mexico'] },
  // Tercera lista extranjera (21): España, Turquía, Austria, Italia, Francia y Japón (escudos oficiales verificados visualmente sobre fondo oscuro, HEAD 200, 13 dic 2026).
  { slug: 'atletico-de-madrid', name: 'Atlético de Madrid', color: '#7a1020', aliases: ['atletico de madrid', 'atletico madrid', 'atleti'] },
  { slug: 'real-madrid', name: 'Real Madrid', color: '#102a52', aliases: ['real madrid', 'real madrid cf'] },
  { slug: 'fc-barcelona', name: 'FC Barcelona', color: '#7a1020', aliases: ['fc barcelona', 'barcelona', 'barca'] },
  { slug: 'fenerbahce', name: 'Fenerbahçe', color: '#102a52', aliases: ['fenerbahce', 'fenerbahce sk', 'fenerbahce istanbul'] },
  { slug: 'getafe', name: 'Getafe', color: '#123a6d', aliases: ['getafe', 'getafe cf'] },
  { slug: 'lask', name: 'LASK', color: '#1c1c22', aliases: ['lask', 'lask linz'] },
  { slug: 'real-sociedad', name: 'Real Sociedad', color: '#123a6d', aliases: ['real sociedad'] },
  { slug: 'como-1907', name: 'Como 1907', color: '#123a6d', aliases: ['como 1907', 'como'] },
  { slug: 'psg', name: 'PSG', color: '#102a52', aliases: ['psg', 'paris saint germain', 'paris sg'] },
  { slug: 'aj-auxerre', name: 'AJ Auxerre', color: '#123a6d', aliases: ['aj auxerre', 'auxerre'] },
  { slug: 'galatasaray', name: 'Galatasaray', color: '#7a1020', aliases: ['galatasaray', 'galatasaray sk'] },
  { slug: 'fc-tokyo', name: 'FC Tokyo', color: '#102a52', aliases: ['fc tokyo'] },
  { slug: 'v-varen-nagasaki', name: 'V-Varen Nagasaki', color: '#7a2d00', aliases: ['v varen nagasaki'] },
  { slug: 'cerezo-osaka', name: 'Cerezo Osaka', color: '#7a1020', aliases: ['cerezo osaka'] },
  { slug: 'avispa-fukuoka', name: 'Avispa Fukuoka', color: '#102a52', aliases: ['avispa fukuoka'] },
  { slug: 'fagiano-okayama', name: 'Fagiano Okayama', color: '#7a1020', aliases: ['fagiano okayama'] },
  { slug: 'yokohama-f-marinos', name: 'Yokohama F. Marinos', color: '#123a6d', aliases: ['yokohama f marinos', 'yokohama marinos'] },
  { slug: 'shimizu-s-pulse', name: 'Shimizu S-Pulse', color: '#7a2d00', aliases: ['shimizu s pulse', 'shimizu spulse'] },
  { slug: 'tokyo-verdy', name: 'Tokyo Verdy', color: '#14532d', aliases: ['tokyo verdy'] },
  { slug: 'gamba-osaka', name: 'Gamba Osaka', color: '#123a6d', aliases: ['gamba osaka'] },
  { slug: 'vissel-kobe', name: 'Vissel Kobe', color: '#7a1020', aliases: ['vissel kobe'] },
];

export const SPORTS_TEAMS = TEAMS.map((team) => ({ ...team, crestUrl: crest(team.crestFile || team.slug) }));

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
      crestUrl: crest(found.crestFile || found.slug),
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

// Variante de UN SOLO LOGO (13 dic 2026): la Fórmula 1 no es un
// partido «Local vs Visitante», es un Gran Premio. El póster lleva el
// logo oficial F1 grande centrado, el nombre del GP y, en compartir/
// ficha, circuito y fecha/hora si hay (sin inventar). Asset propio
// verificado visualmente sobre fondo oscuro y HEAD 200:
// media/cityguide/escudos/formula-1.webp (500×125, tamaño exacto de
// despliegue). Los logos por GP no se verificaron: todos los GP usan
// el logo F1, nunca uno inventado.
export const FORMULA_1_LOGO = {
  name: 'Fórmula 1',
  displayName: 'Fórmula 1',
  slug: 'formula-1',
  crestUrl: crest('formula-1'),
  color: '#7a0d08',
  initials: 'F1',
  verified: true,
};

// «Gran Premio de México 2027 — Fórmula 1» (también «Formula 1»,
// «F1» o «Grand Prix … — Formula 1»). Devuelve el nombre del GP sin
// el sufijo de la liga, o null si no es un GP de F1.
export function formula1GrandPrixName(title) {
  const text = String(title || '').trim();
  if (!text) return null;
  const normalized = normalizeSportsText(text);
  const isF1 =
    normalized.includes('formula 1') ||
    normalized.includes('formula one') ||
    /(^| )f1( |$)/.test(normalized);
  const isGP =
    normalized.includes('gran premio') || normalized.includes('grand prix');
  if (!isF1 || !isGP) return null;
  const name = text
    .replace(/\s*[—–-]\s*(fórmula 1|formula 1|formula one|f1)\s*$/i, '')
    .trim();
  return name || text;
}

export function isFormula1Event(event) {
  return isSportsEvent(event) && Boolean(formula1GrandPrixName(event?.title));
}

// La plantilla póster solo entra sin foto: una foto elegida por Jonathan
// en el picker (o subida por el organizador) siempre se respeta.
export function sportsPosterForEvent(event) {
  if (!isSportsEvent(event)) return null;
  if (event?.img_url || event?.img) return null;
  const match = parseSportsMatch(event?.title);
  if (match) return { ...match, generic: false };
  const gpName = formula1GrandPrixName(event?.title);
  if (gpName) {
    return {
      home: null,
      away: null,
      single: FORMULA_1_LOGO,
      kind: 'single-logo',
      league: 'Fórmula 1',
      title: gpName,
      generic: false,
    };
  }
  return {
    home: null,
    away: null,
    league: '',
    title: String(event?.title || '').trim(),
    generic: true,
  };
}

// ─── Póster para compartir 1080×1350 (Jonathan, 13 dic 2026) ───
// Dos formatos verticales de Instagram (4:5), elegidos solos según el
// evento:
//   B · Preview B (partido único): liga arriba, nombre bajo cada
//       escudo con el VS entre los logos y letras chicas, fecha
//       pequeña y lugar discretos al pie.
//   D · Serie completa (rango de fechas, p. ej. serie de béisbol):
//       la misma composición achicada, los juegos con fecha y
//       hora, cuenta atrás y estadio/ciudad discretos al pie.
// Datos reales, sin inventar (corrección de Jonathan, 13 dic 2026
// 16:50): si no hay hora o precio publicados NO se pone nada — ni
// «Hora por confirmar» ni «Precio no publicado» — en ninguna
// superficie deportiva; las líneas viajan vacías y cada superficie
// reacomoda el resto. En serie, la hora de cada juego se lee de la
// descripción («Juegos: viernes 18 de diciembre a las 7:30 p.m., …»
// o «…, todos a las 7:30 p.m.»): la columna `time` solo trae la del
// primer juego y las demás pueden diferir, así que un juego sin hora
// en la descripción va sin hora en vez de copiar la del primero.

const MONTHS_ES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

function parseSportsDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
  const d = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value ? d : null;
}

function capFirstSports(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

// «Sábado 10 de abril de 2027» (fecha protagonista de la opción A).
export function sportsShareDateLong(value) {
  const d = parseSportsDate(value);
  if (!d) return '';
  const weekday = capFirstSports(
    new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', weekday: 'long' }).format(d),
  );
  return `${weekday} ${d.getUTCDate()} de ${MONTHS_ES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}

// «Vie 18 dic» (fila de juego de la opción D).
export function sportsShareDateShort(value) {
  const d = parseSportsDate(value);
  if (!d) return '';
  const weekday = capFirstSports(
    new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', weekday: 'short' }).format(d),
  ).replace(/\.$/, '');
  const month = capFirstSports(
    new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', month: 'short' }).format(d),
  ).replace(/\.$/, '');
  return `${weekday} ${d.getUTCDate()} ${month}`;
}

function normalizeShareTime(hour, minutes, meridiem) {
  const h = Number(hour);
  if (!h || h > 12) return '';
  const suffix = meridiem.toLowerCase().startsWith('p') ? 'p. m.' : 'a. m.';
  return `${h}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

// Horas por juego desde la descripción de la serie. Devuelve un mapa
// «día-mes» (mes 0-11) → «7:30 p. m.» y la hora común si dice
// «todos a las …». Sin descripción o sin patrón: mapa vacío.
export function sportsSeriesGameTimes(description) {
  // Sin normalizeSportsText: esa quita los «:» de la hora. Aquí solo
  // minúsculas y sin acentos, conservando «7:30 p.m.».
  const text = String(description || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const byDay = new Map();
  const monthAlt = MONTHS_ES.join('|');
  const explicit = new RegExp(
    `(\\d{1,2}) de (${monthAlt})[^0-9]{0,24}?(\\d{1,2}):(\\d{2})\\s*([ap])\\.?\\s*m\\b`,
    'g',
  );
  for (const m of text.matchAll(explicit)) {
    const time = normalizeShareTime(m[3], m[4], m[5]);
    if (time) byDay.set(`${Number(m[1])}-${MONTHS_ES.indexOf(m[2])}`, time);
  }
  const all = text.match(/todos a las (\d{1,2}):(\d{2})\s*([ap])\.?\s*m\b/);
  return { byDay, allTime: all ? normalizeShareTime(all[1], all[2], all[3]) : '' };
}

// Cuenta atrás de la serie (opción D), en días de calendario según
// `now` (inyectable para pruebas). Serie terminada: sin cuenta atrás.
export function sportsSeriesCountdown(startValue, endValue, now = new Date()) {
  const start = parseSportsDate(startValue);
  if (!start) return '';
  const end = parseSportsDate(endValue) || start;
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 12));
  const days = Math.round((start - today) / 86400000);
  if (days > 1) return `¡Faltan ${days} días!`;
  if (days === 1) return '¡Mañana empieza la serie!';
  if (days === 0) return '¡Hoy empieza la serie!';
  if (today <= end) return 'Serie en curso';
  return '';
}

// Arma los datos del póster B/D. `poster` es el de
// sportsPosterForEvent (sin foto: la foto elegida manda y no entra
// aquí); timeText/priceText ya vienen formateados (12 h y precio
// mínimo real). Lo usa el compartir 1080×1350 y el encabezado de la
// ficha (Jonathan, 13 dic 2026: en la ficha va el diseño completo
// del póster, no solo los escudos). Sin hora/precio, las líneas
// quedan vacías ('') y no se pintan.
export function buildSportsSharePoster(event, poster, { cityName = '', timeText = '', priceText = '', now } = {}) {
  if (!poster || poster.generic) return null;
  // Un solo logo (Fórmula 1): logo grande, nombre del GP, circuito
  // (venue_name) y fecha/hora si hay; sin hora/precio no se pone
  // nada, igual que en partido/serie.
  if (poster.kind === 'single-logo' && poster.single) {
    const venue = (event?.venue_name || '').trim();
    const city = (cityName || '').trim();
    return {
      kind: 'single-logo',
      league: poster.league || 'Fórmula 1',
      single: poster.single,
      home: null,
      away: null,
      title: poster.title,
      placeLine: [venue, city].filter(Boolean).join(' · ') || 'Lugar por confirmar',
      priceLine: priceText && priceText !== 'Precio no publicado' ? priceText : '',
      // Fin de semana de GP (rango): «Vie 29 oct – Dom 31 oct»; un
      // solo día: la fecha larga de siempre.
      dateLine:
        event?.end_date && event.end_date > event.date
          ? `${sportsShareDateShort(event.date)} – ${sportsShareDateShort(event.end_date)}`
          : sportsShareDateLong(event?.date) || 'Fecha por confirmar',
      timeLine: timeText || '',
    };
  }
  if (!poster.home || !poster.away) return null;
  const start = parseSportsDate(event?.date);
  const end = parseSportsDate(event?.end_date);
  const venue = (event?.venue_name || '').trim();
  const city = (cityName || '').trim();
  const placeLine = [venue, city].filter(Boolean).join(' · ') || 'Lugar por confirmar';
  const base = {
    league: poster.league || 'Deportes',
    home: poster.home,
    away: poster.away,
    title: poster.title,
    placeLine,
    priceLine: priceText && priceText !== 'Precio no publicado' ? priceText : '',
  };
  if (start && end && end > start) {
    const { byDay, allTime } = sportsSeriesGameTimes(event?.description);
    const games = [];
    // Tope defensivo: una serie real trae 2–4 juegos; un rango largo
    // (feria deportiva) no debe desbordar el póster.
    for (let d = new Date(start); d <= end && games.length < 7; d.setUTCDate(d.getUTCDate() + 1)) {
      const iso = d.toISOString().slice(0, 10);
      const fromDescription = byDay.get(`${d.getUTCDate()}-${d.getUTCMonth()}`) || allTime;
      games.push({
        label: `Juego ${games.length + 1}`,
        dateLine: sportsShareDateShort(iso),
        // La columna time es la del primer juego; los demás solo con
        // hora en la descripción, nunca copiada.
        timeLine: fromDescription || (games.length === 0 ? timeText : '') || '',
      });
    }
    return {
      ...base,
      kind: 'series',
      games,
      countdown: sportsSeriesCountdown(event.date, event.end_date, now),
    };
  }
  return {
    ...base,
    kind: 'single',
    dateLine: sportsShareDateLong(event?.date) || 'Fecha por confirmar',
    timeLine: timeText || '',
  };
}

// Ancho estimado del texto de la píldora en em (mayúsculas peso
// 900 de system-ui + tracking .14em), con un margen de seguridad.
// Sirve para achicar la letra hasta que la liga quepa en UNA línea
// dentro de su maxWidth, sin partirse nunca (Jonathan, 13 dic
// 18:12: «Haz más chica la píldora de clausura para que no se haga
// de 2 líneas»; en la ficha el maxWidth es 64% para no meterse
// debajo de atrás/corazón/compartir y a 4.4cqw «CLAUSURA 2027»
// se partía, mientras en compartir, con 94%, sí cabía).
function leaguePillTextEm(text) {
  let em = 0;
  for (const ch of String(text || '').toUpperCase()) {
    if (ch === ' ') em += 0.32;
    else if (ch >= '0' && ch <= '9') em += 0.64;
    else if (ch === 'I' || ch === 'Í' || ch === '|' || ch === '.') em += 0.34;
    else if (ch === 'J') em += 0.5;
    else if (ch === 'M') em += 0.92;
    else if (ch === 'W') em += 1;
    else if (ch === '-') em += 0.42;
    else em += 0.76;
    em += 0.14; // tracking
  }
  return em * 1.04;
}

// Tamaño de letra (cqw) con el que la liga cabe en una línea: el
// base, o menos si el texto es largo para el maxWidth dado. El
// maxWidth es % del contenido del póster, que lleva 4.5cqw de
// padding por lado (contenido = 91cqw), y hay que restar el
// padding horizontal de la propia píldora.
export function fitSportsLeaguePillFontSize(text, fontSize, padding, maxWidth) {
  const base = parseFloat(fontSize) || 3.9;
  const parts = String(padding || '').trim().split(/\s+/).map((p) => parseFloat(p) || 0);
  const padX = parts.length > 1 ? parts[1] : parts[0] || 0;
  const maxPct = parseFloat(maxWidth);
  const available = (Number.isFinite(maxPct) ? maxPct * 0.91 : 91) - padX * 2;
  const em = leaguePillTextEm(text);
  if (!em || available <= 0) return base;
  return Math.min(base, Math.floor((available / em) * 100) / 100);
}
