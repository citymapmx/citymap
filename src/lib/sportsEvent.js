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
  { slug: 'america', name: 'América', color: '#8a6d00', aliases: ['america', 'club america', 'america femenil', 'club america femenil'] },
  { slug: 'cruz-azul', name: 'Cruz Azul', color: '#123a6d', aliases: ['cruz azul'] },
  { slug: 'monterrey', name: 'Monterrey', color: '#102a52', aliases: ['monterrey', 'rayados'] },
  // Liga MX Femenil (17 dic 2026): Rayadas tiene escudo propio (brochazos
  // albiazules con 4 estrellas, distinto al de Rayados); verificado
  // visualmente sobre fondo oscuro y HEAD 200 en Storage. América y
  // Pumas femeniles comparten el escudo del club (alias arriba/abajo).
  { slug: 'rayadas', name: 'Rayadas', color: '#102a52', aliases: ['rayadas', 'rayadas de monterrey', 'monterrey femenil', 'cf monterrey femenil', 'club de futbol monterrey femenil'] },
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
  { slug: 'pumas', name: 'Pumas', color: '#102a52', aliases: ['pumas', 'pumas unam', 'club universidad nacional', 'universidad nacional', 'pumas femenil', 'pumas unam femenil'] },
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
  // Cuarta lista: Premier League (19, escudos oficiales verificados
  // visualmente sobre fondo oscuro, HEAD 200, 14 dic 2026). Sin alias
  // genéricos «city»/«united» (ambiguos) ni «spurs» (ya es de San
  // Antonio Spurs). Tottenham va en blanco monocromo: su azul marino
  // oficial es invisible sobre el fondo oscuro del póster.
  { slug: 'arsenal', name: 'Arsenal', color: '#7a1020', aliases: ['arsenal', 'arsenal fc'] },
  { slug: 'manchester-city', name: 'Manchester City', color: '#123a6d', aliases: ['manchester city', 'man city'] },
  { slug: 'liverpool', name: 'Liverpool', color: '#7a1020', aliases: ['liverpool', 'liverpool fc'] },
  { slug: 'manchester-united', name: 'Manchester United', color: '#7a1020', aliases: ['manchester united', 'man united', 'man utd'] },
  { slug: 'tottenham-hotspur', name: 'Tottenham Hotspur', color: '#102a52', aliases: ['tottenham hotspur', 'tottenham', 'tottenham hotspur fc'] },
  { slug: 'chelsea', name: 'Chelsea', color: '#102a52', aliases: ['chelsea', 'chelsea fc'] },
  { slug: 'ipswich-town', name: 'Ipswich Town', color: '#123a6d', aliases: ['ipswich town', 'ipswich'] },
  { slug: 'brentford', name: 'Brentford', color: '#7a1020', aliases: ['brentford', 'brentford fc'] },
  { slug: 'newcastle-united', name: 'Newcastle United', color: '#1c1c22', aliases: ['newcastle united', 'newcastle'] },
  { slug: 'hull-city', name: 'Hull City', color: '#7a2d00', aliases: ['hull city', 'hull'] },
  { slug: 'nottingham-forest', name: 'Nottingham Forest', color: '#1c1c22', aliases: ['nottingham forest', 'forest', 'nffc'] },
  { slug: 'coventry-city', name: 'Coventry City', color: '#123a6d', aliases: ['coventry city', 'coventry'] },
  { slug: 'crystal-palace', name: 'Crystal Palace', color: '#102a52', aliases: ['crystal palace', 'palace'] },
  { slug: 'everton', name: 'Everton', color: '#123a6d', aliases: ['everton', 'everton fc'] },
  { slug: 'sunderland', name: 'Sunderland', color: '#7a1020', aliases: ['sunderland', 'sunderland afc'] },
  { slug: 'afc-bournemouth', name: 'AFC Bournemouth', color: '#7a1020', aliases: ['afc bournemouth', 'bournemouth'] },
  { slug: 'brighton-hove-albion', name: 'Brighton & Hove Albion', color: '#123a6d', aliases: ['brighton hove albion', 'brighton and hove albion', 'brighton'] },
  { slug: 'leeds-united', name: 'Leeds United', color: '#102a52', aliases: ['leeds united', 'leeds'] },
  { slug: 'aston-villa', name: 'Aston Villa', color: '#6d1220', aliases: ['aston villa', 'villa'] },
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
//
// Caché por título (14 dic 2026, auditoría de regresiones): el
// listado llama esto en cada render de cada tarjeta y devolvía un
// objeto nuevo siempre, así que el póster (memoizado) se
// re-renderizaba entero —rayos con máscara, escudos con
// drop-shadow— aunque nada hubiera cambiado. El póster solo depende
// de título/categoría/foto: mismo título (los partidos de una serie
// y las jornadas comparten «Local vs Visitante — Liga») devuelve el
// MISMO objeto y React salta la tarjeta. Tope chico: si crece, se
// vacía y se reconstruye (es barato, ~4 µs medidos).
const sportsPosterCache = new Map();
export function sportsPosterForEvent(event) {
  if (!isSportsEvent(event)) return null;
  if (event?.img_url || event?.img) return null;
  const cacheKey = `${event?.event_category || event?.category || ''}|${event?.title || ''}`;
  const cachedPoster = sportsPosterCache.get(cacheKey);
  if (cachedPoster) return cachedPoster;
  const poster = buildSportsPoster(event);
  if (sportsPosterCache.size > 400) sportsPosterCache.clear();
  sportsPosterCache.set(cacheKey, poster);
  return poster;
}

function buildSportsPoster(event) {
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
  const base = parseFloat(fontSize) || 3.2;
  const parts = String(padding || '').trim().split(/\s+/).map((p) => parseFloat(p) || 0);
  const padX = parts.length > 1 ? parts[1] : parts[0] || 0;
  const maxPct = parseFloat(maxWidth);
  const available = (Number.isFinite(maxPct) ? maxPct * 0.91 : 91) - padX * 2;
  const em = leaguePillTextEm(text);
  if (!em || available <= 0) return base;
  return Math.min(base, Math.floor((available / em) * 100) / 100);
}
