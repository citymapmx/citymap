// Banco amplio de frases del inicio (16 dic 2026, Jonathan: «Cosas
// que tengan que ver con el horario… Hoy el clima es perfecto para
// una pizza. Buen momento para iniciar con un café», «Noche perfecta
// para tacos» y «que realmente sean muchas y de acuerdo al lugar:
// chilaquiles no se comen en el extranjero»).
//
// Cómo funciona: cada ciudad principal y cada región aporta antojos
// y planes propios por franja (madrugada, mañana, mediodía, tarde,
// noche) y se combinan con plantillas de horario. Así salen decenas
// de frases por franja sin repetir la misma toda la tarde, y cada
// lugar recomienda lo suyo: chilaquiles y birria solo en México,
// croissant en París, ramen en Tokio, tapas en España, arepas en
// Colombia, asado en Buenos Aires, pizza y bagels en Nueva York.
// Nada de precios, horarios ni eventos inventados: solo antojos y
// planes genéricos del lugar, en una línea (máx. 40 caracteres).
//
// Cada antojo es [español, inglés] como frase nominal («unos tacos
// al pastor» / «al pastor tacos») para que encaje en todas las
// plantillas de su franja.

const items = (text) => text.split(';').map((pair) => {
  const [es, en] = pair.split('|').map((s) => s.trim());
  return [es, en];
});
const bank = (madrugada, manana, mediodia, tarde, noche) => ({
  madrugada: items(madrugada),
  manana: items(manana),
  mediodia: items(mediodia),
  tarde: items(tarde),
  noche: items(noche),
});

// Plantillas por franja: el horario manda («Noche perfecta para…»,
// «Buen momento para…», «Hoy se antoja…»). En madrugada nunca se
// habla de desayuno.
export const HERO_SUBTITLE_TEMPLATES = {
  madrugada: [
    ['Noche perfecta para {x}', 'Perfect night for {x}'],
    ['A esta hora apetece {x}', 'At this hour, {x} sounds right'],
    ['Buen momento para {x}', 'Good moment for {x}'],
    ['La noche pide {x}', 'The night calls for {x}'],
    ['Hoy se antoja {x}', 'Tonight calls for {x}'],
    ['Para cerrar el día: {x}', 'To end the day: {x}'],
  ],
  manana: [
    ['Buen momento para {x}', 'Good moment for {x}'],
    ['Mañana perfecta para {x}', 'Perfect morning for {x}'],
    ['Hoy se antoja {x}', 'Today calls for {x}'],
    ['Para empezar el día: {x}', 'To start the day: {x}'],
    ['Qué tal {x} hoy', 'How about {x} today'],
    ['El día pide {x}', 'The day calls for {x}'],
  ],
  mediodia: [
    ['Hora perfecta para {x}', 'Perfect time for {x}'],
    ['Hoy se antoja {x}', 'Today calls for {x}'],
    ['Buen momento para {x}', 'Good moment for {x}'],
    ['El mediodía pide {x}', 'Midday calls for {x}'],
    ['Qué tal {x} hoy', 'How about {x} today'],
    ['Para comer hoy: {x}', 'For lunch today: {x}'],
  ],
  tarde: [
    ['Tarde perfecta para {x}', 'Perfect afternoon for {x}'],
    ['Hoy se antoja {x}', 'Today calls for {x}'],
    ['Buen momento para {x}', 'Good moment for {x}'],
    ['La tarde pide {x}', 'The afternoon calls for {x}'],
    ['Qué tal {x} hoy', 'How about {x} today'],
    ['Para la tarde: {x}', 'For the afternoon: {x}'],
  ],
  noche: [
    ['Noche perfecta para {x}', 'Perfect night for {x}'],
    ['Hoy se antoja {x}', 'Tonight calls for {x}'],
    ['Buen momento para {x}', 'Good moment for {x}'],
    ['La noche pide {x}', 'The night calls for {x}'],
    ['Qué tal {x} hoy', 'How about {x} tonight'],
    ['Para cenar hoy: {x}', 'For dinner tonight: {x}'],
  ],
};

// Antojos y planes propios de cada ciudad principal.
export const CITY_SUBTITLE_ITEMS = {
  guadalajara: bank(
    'unos tacos al pastor|al pastor tacos; una birria calientita|warm birria; mariachi en el centro|mariachi downtown; unos lonches bañados|lonches bañados',
    'chilaquiles tapatíos|tapatío chilaquiles; un café en Chapultepec|coffee on Chapultepec; birria para despertar|birria to wake up; pan dulce y café|sweet bread and coffee',
    'una torta ahogada|a torta ahogada; carne en su jugo|carne en su jugo; birria tapatía|tapatía birria; tacos de barbacoa|barbacoa tacos',
    'un tejuino bien frío|ice-cold tejuino; una jericalla doradita|golden jericalla; café en Chapultepec|coffee on Chapultepec; helado de garrafa|garrafa ice cream',
    'tacos al pastor|al pastor tacos; mariachi y tequila|mariachi and tequila; una cena tapatía|a tapatía dinner; pizza con amigos|pizza with friends',
  ),
  zapopan: bank(
    'unos tacos al pastor|al pastor tacos; birria de Tesistán|birria from Tesistán; antojo en el centro|a downtown snack; mariscos frescos|fresh seafood',
    'café frente a la Basílica|coffee by the basilica; chilaquiles zapopanos|Zapopan chilaquiles; pan dulce y café|sweet bread and coffee; desayuno en el mercado|market breakfast',
    'birria de Tesistán|birria from Tesistán; mariscos del Mercado del Mar|Mercado del Mar seafood; una torta ahogada|a torta ahogada; carne en su jugo|carne en su jugo',
    'café en el Andador|coffee on the Andador; un paseo por la Basílica|a basilica stroll; helado de garrafa|garrafa ice cream; artesanías y café|crafts and coffee',
    'tacos zapopanos|Zapopan tacos; cena en el centro|dinner downtown; pizza con amigos|pizza with friends; mariscos para cenar|seafood for dinner',
  ),
  tepic: bank(
    'tacos de asada|carne asada tacos; mariscos estilo Nayarit|Nayarit-style seafood; antojo en el centro|a downtown snack; pescado zarandeado|zarandeado fish',
    'café de Nayarit|Nayarit coffee; chilaquiles tepicenses|Tepic chilaquiles; pan de plátano y café|banana bread and coffee; fruta fresca y jugo|fresh fruit and juice',
    'pescado zarandeado|zarandeado fish; mariscos frescos|fresh seafood; ceviche nayarita|Nayarit ceviche; tacos de pescado|fish tacos',
    'café nayarita|Nayarit coffee; pan de plátano|banana bread; un paseo por la Alameda|a La Alameda stroll; agua fresca bien fría|ice-cold agua fresca',
    'mariscos para cenar|seafood for dinner; tacos de asada|carne asada tacos; cena en la plaza|dinner by the plaza; pizza con amigos|pizza with friends',
  ),
  'puerto-vallarta': bank(
    'tacos junto a la playa|tacos by the beach; mariscos frescos|fresh seafood; un paseo por el Malecón|a Malecón stroll; pescado embarazado|pescado embarazado',
    'café frente a la bahía|coffee facing the bay; chilaquiles con vista al mar|chilaquiles by the sea; fruta fresca y jugo|fresh fruit and juice; caminata por el Malecón|a Malecón walk',
    'mariscos frente al mar|seafood facing the sea; pescado embarazado|pescado embarazado; ceviche fresco|fresh ceviche; tacos de pescado|fish tacos',
    'café en Zona Romántica|coffee in Zona Romántica; helado frente al mar|ice cream by the sea; galerías y café|galleries and coffee; un paseo por el Malecón|a Malecón stroll',
    'cena frente al muelle|dinner by the pier; mariscos para cenar|seafood for dinner; tacos al pastor|al pastor tacos; música en el Malecón|music on the Malecón',
  ),
  'ciudad-de-mexico': bank(
    'tacos al pastor|al pastor tacos; mariachi en Garibaldi|mariachi at Garibaldi; una torta de tamal|a tamal torta; esquites calientitos|warm esquites',
    'chilaquiles verdes|green chilaquiles; tamales y atole|tamales and atole; café en la Condesa|coffee in Condesa; pan dulce y café|sweet bread and coffee',
    'tacos de canasta|tacos de canasta; comida corrida|comida corrida; una torta cubana|a torta cubana; pozole capitalino|capital pozole',
    'café en Coyoacán|coffee in Coyoacán; churros con chocolate|churros and chocolate; un paseo por la Condesa|a Condesa stroll; helado de garrafa|garrafa ice cream',
    'tacos al pastor|al pastor tacos; mezcal con amigos|mezcal with friends; cena en el Centro|dinner downtown; pizza con amigos|pizza with friends',
  ),
  monterrey: bank(
    'tacos de trompo|trompo tacos; carne asada regia|regio carne asada; antojo en Barrio Antiguo|a Barrio Antiguo snack; tacos de bistec|steak tacos',
    'machacado con huevo|machacado with eggs; café con vista a la Silla|coffee facing La Silla; chilaquiles regios|regio chilaquiles; pan dulce y café|sweet bread and coffee',
    'carne asada regia|regio carne asada; cabrito al pastor|cabrito al pastor; tacos de trompo|trompo tacos; enchiladas regias|regio enchiladas',
    'café en Barrio Antiguo|coffee in Barrio Antiguo; un paseo Santa Lucía|a Santa Lucía stroll; helado regio|regio ice cream; pan dulce de tarde|afternoon sweet bread',
    'carne asada con amigos|carne asada with friends; tacos de trompo|trompo tacos; cena en Barrio Antiguo|dinner in Barrio Antiguo; pizza con amigos|pizza with friends',
  ),
  madrid: bank(
    'churros con chocolate|churros and chocolate; tapas en Malasaña|tapas in Malasaña; una caña bien fría|an ice-cold caña; bocadillo de calamares|a calamari bocadillo',
    'churros con chocolate|churros and chocolate; tostada y café|toast and coffee; tortilla española|Spanish tortilla; café en Malasaña|coffee in Malasaña',
    'tapas y vermut|tapas and vermouth; cocido madrileño|cocido madrileño; bocadillo de calamares|a calamari bocadillo; menú del día|the menu of the day',
    'vermut en Lavapiés|vermouth in Lavapiés; terraza en La Latina|a La Latina terrace; café con tarta|coffee and cake; tapas de tarde|afternoon tapas',
    'tapas de barrio|neighborhood tapas; cena en Chueca|dinner in Chueca; tortilla y caña|tortilla and caña; sobremesa con amigos|sobremesa with friends',
  ),
  tlaquepaque: bank(
    'mariachi en El Parián|mariachi at El Parián; tacos al pastor|al pastor tacos; antojo en el andador|an andador snack; birria tapatía|tapatía birria',
    'café en el andador|coffee on the andador; chilaquiles tapatíos|tapatío chilaquiles; pan dulce y café|sweet bread and coffee; desayuno en El Parián|breakfast at El Parián',
    'birria tapatía|tapatía birria; comida en El Parián|lunch at El Parián; una torta ahogada|a torta ahogada; carne en su jugo|carne en su jugo',
    'café entre galerías|coffee among galleries; vidrio soplado y café|blown glass and coffee; helado de garrafa|garrafa ice cream; un paseo por el andador|an andador stroll',
    'mariachi y tequila|mariachi and tequila; cena en El Parián|dinner at El Parián; tacos al pastor|al pastor tacos; cazuela con amigos|cazuela with friends',
  ),
  barcelona: bank(
    'tapas en el Born|tapas in El Born; vermut en Gràcia|vermouth in Gràcia; pan con tomate|pa amb tomàquet; cava con amigos|cava with friends',
    'café en el Gòtic|coffee in the Gothic Quarter; pan con tomate|pa amb tomàquet; croissant y café|croissant and coffee; tortilla española|Spanish tortilla',
    'paella frente al mar|paella facing the sea; tapas marineras|seafood tapas; menú del día|the menu of the day; fideuà catalana|Catalan fideuà',
    'vermut en Gràcia|vermouth in Gràcia; café en una plaza|coffee in a square; helado artesano|artisan ice cream; paseo por el Gòtic|a Gothic Quarter stroll',
    'tapas y cava|tapas and cava; cena en el Born|dinner in El Born; copas en el Raval|drinks in El Raval; paella con amigos|paella with friends',
  ),
  paris: bank(
    'un croissant recién hecho|a fresh croissant; queso y vino|cheese and wine; una crêpe dulce|a sweet crêpe; café en una terraza|coffee on a terrace',
    'un croissant y café|a croissant and coffee; pain au chocolat|pain au chocolat; café en una terraza|coffee on a terrace; pan recién horneado|freshly baked bread',
    'un croque-monsieur|a croque-monsieur; quiche del día|quiche of the day; sopa de cebolla|French onion soup; ensalada niçoise|niçoise salad',
    'una crêpe dulce|a sweet crêpe; café en el Marais|coffee in Le Marais; macarons de colores|colorful macarons; paseo junto al Sena|a Seine stroll',
    'queso y vino|cheese and wine; cena en un bistró|dinner at a bistro; pato confitado|duck confit; crêpes con amigos|crêpes with friends',
  ),
  tokio: bank(
    'ramen calientito|warm ramen; sushi fresco|fresh sushi; yakitori a la parrilla|grilled yakitori; onigiri de la tienda|store onigiri',
    'sopa de miso y arroz|miso soup and rice; café en Shimokitazawa|coffee in Shimokitazawa; pan de melón|melon pan; té verde bien caliente|hot green tea',
    'ramen tonkotsu|tonkotsu ramen; sushi del mercado|market sushi; tempura crujiente|crispy tempura; katsudon casero|homemade katsudon',
    'matcha con dulce|matcha with sweets; café en Daikanyama|coffee in Daikanyama; helado de matcha|matcha ice cream; paseo por Asakusa|an Asakusa stroll',
    'sushi para cenar|sushi for dinner; ramen de noche|night ramen; yakitori y cerveza|yakitori and beer; izakaya con amigos|izakaya with friends',
  ),
  bogota: bank(
    'arepas calientitas|warm arepas; empanadas bogotanas|Bogotá empanadas; chocolate con queso|chocolate with cheese; tamal santafereño|santafereño tamal',
    'calentado con arepa|calentado with arepa; chocolate con queso|chocolate with cheese; café colombiano|Colombian coffee; tamal santafereño|santafereño tamal',
    'ajiaco santafereño|santafereño ajiaco; bandeja paisa|bandeja paisa; arepas rellenas|stuffed arepas; sancocho casero|homemade sancocho',
    'café colombiano|Colombian coffee; obleas con arequipe|obleas with arequipe; paseo por La Candelaria|a La Candelaria stroll; chocolate de tarde|afternoon chocolate',
    'arepas para cenar|arepas for dinner; empanadas con ají|empanadas with ají; cena en la Zona T|dinner in Zona T; pizza con amigos|pizza with friends',
  ),
  'buenos-aires': bank(
    'pizza a la piedra|stone-baked pizza; empanadas calientes|warm empanadas; fernet con amigos|fernet with friends; medialunas dulces|sweet medialunas',
    'medialunas y café|medialunas and coffee; café en San Telmo|coffee in San Telmo; tostadas con dulce de leche|dulce de leche toast; mate con facturas|mate with facturas',
    'asado argentino|Argentine asado; milanesa a la napolitana|milanesa napolitana; empanadas salteñas|Salta empanadas; pasta casera|homemade pasta',
    'café en San Telmo|coffee in San Telmo; helado de dulce de leche|dulce de leche ice cream; medialunas de tarde|afternoon medialunas; paseo por Palermo|a Palermo stroll',
    'asado con amigos|asado with friends; pizza a la piedra|stone-baked pizza; cena en Palermo|dinner in Palermo; empanadas y vino|empanadas and wine',
  ),
  'new-york': bank(
    'pizza por rebanada|pizza by the slice; bagel con queso crema|a cream cheese bagel; hot dog callejero|a street hot dog; café para llevar|coffee to go',
    'bagel con queso crema|a cream cheese bagel; café en Brooklyn|coffee in Brooklyn; pancakes con maple|maple pancakes; huevos revueltos|scrambled eggs',
    'pizza por rebanada|pizza by the slice; hamburguesa clásica|a classic burger; sándwich de pastrami|a pastrami sandwich; ensalada fresca|a fresh salad',
    'café en el Village|coffee in the Village; cheesecake neoyorquino|New York cheesecake; paseo por Central Park|a Central Park stroll; helado artesano|artisan ice cream',
    'pizza con amigos|pizza with friends; cena en Brooklyn|dinner in Brooklyn; hamburguesa clásica|a classic burger; ramen de noche|night ramen',
  ),
  'los-angeles': bank(
    'tacos callejeros|street tacos; hamburguesa clásica|a classic burger; ramen calientito|warm ramen; café para llevar|coffee to go',
    'café en Silver Lake|coffee in Silver Lake; avocado toast|avocado toast; pancakes con maple|maple pancakes; jugo verde fresco|fresh green juice',
    'tacos callejeros|street tacos; hamburguesa clásica|a classic burger; ensalada fresca|a fresh salad; sushi fresco|fresh sushi',
    'café en Venice|coffee in Venice; helado artesano|artisan ice cream; paseo junto al mar|a seaside stroll; smoothie bien frío|an ice-cold smoothie',
    'tacos con amigos|tacos with friends; cena en Koreatown|dinner in Koreatown; pizza al horno|oven-baked pizza; sushi para cenar|sushi for dinner',
  ),
  londres: bank(
    'fish and chips|fish and chips; curry calientito|warm curry; té bien caliente|hot tea; kebab de noche|a late-night kebab',
    'desayuno inglés completo|a full English breakfast; té con leche|tea with milk; café en Soho|coffee in Soho; tostadas con mermelada|toast with jam',
    'fish and chips|fish and chips; curry del día|curry of the day; sándwich fresco|a fresh sandwich; sopa calientita|warm soup',
    'té de la tarde|afternoon tea; café en Notting Hill|coffee in Notting Hill; scones con crema|scones with cream; paseo junto al Támesis|a Thames stroll',
    'curry con amigos|curry with friends; cena en Soho|dinner in Soho; fish and chips|fish and chips; pizza al horno|oven-baked pizza',
  ),
};

// Regiones para ciudades sin banco propio: el antojo sigue siendo del
// lugar (México con chilaquiles; fuera de México, nunca).
export const REGION_SUBTITLE_ITEMS = {
  mexico: bank(
    'unos tacos al pastor|al pastor tacos; antojo mexicano|a Mexican snack; pozole calientito|warm pozole; esquites con chile|esquites with chile',
    'chilaquiles bien hechos|well-made chilaquiles; café recién hecho|freshly brewed coffee; pan dulce y café|sweet bread and coffee; fruta fresca y jugo|fresh fruit and juice',
    'comida mexicana|Mexican food; tacos de guisado|guisado tacos; pozole casero|homemade pozole; una torta bien servida|a hearty torta',
    'café de tarde|afternoon coffee; helado de garrafa|garrafa ice cream; churros con chocolate|churros and chocolate; agua fresca bien fría|ice-cold agua fresca',
    'tacos al pastor|al pastor tacos; cena mexicana|a Mexican dinner; pizza con amigos|pizza with friends; antojo de noche|a night snack',
  ),
  espana: bank(
    'churros con chocolate|churros and chocolate; tapas de barrio|neighborhood tapas; una caña bien fría|an ice-cold caña; tortilla española|Spanish tortilla',
    'tostada y café|toast and coffee; churros con chocolate|churros and chocolate; tortilla española|Spanish tortilla; café en la plaza|coffee in the square',
    'tapas y vermut|tapas and vermouth; menú del día|the menu of the day; paella con amigos|paella with friends; bocadillo recién hecho|a fresh bocadillo',
    'vermut de tarde|afternoon vermouth; café con tarta|coffee and cake; helado artesano|artisan ice cream; paseo por el barrio|a neighborhood stroll',
    'tapas para cenar|tapas for dinner; cena con amigos|dinner with friends; tortilla y caña|tortilla and caña; sobremesa tranquila|a relaxed sobremesa',
  ),
  francia: bank(
    'un croissant recién hecho|a fresh croissant; queso y vino|cheese and wine; una crêpe dulce|a sweet crêpe; café en una terraza|coffee on a terrace',
    'un croissant y café|a croissant and coffee; pain au chocolat|pain au chocolat; pan recién horneado|freshly baked bread; café en una terraza|coffee on a terrace',
    'quiche del día|quiche of the day; ensalada fresca|a fresh salad; sopa calientita|warm soup; un croque-monsieur|a croque-monsieur',
    'una crêpe dulce|a sweet crêpe; macarons de colores|colorful macarons; café de tarde|afternoon coffee; paseo por el barrio|a neighborhood stroll',
    'queso y vino|cheese and wine; cena en un bistró|dinner at a bistro; crêpes con amigos|crêpes with friends; sopa de cebolla|French onion soup',
  ),
  japon: bank(
    'ramen calientito|warm ramen; sushi fresco|fresh sushi; yakitori a la parrilla|grilled yakitori; onigiri de la tienda|store onigiri',
    'sopa de miso y arroz|miso soup and rice; té verde bien caliente|hot green tea; pan dulce japonés|Japanese sweet bread; café tranquilo|a quiet coffee',
    'ramen tonkotsu|tonkotsu ramen; sushi fresco|fresh sushi; tempura crujiente|crispy tempura; katsudon casero|homemade katsudon',
    'matcha con dulce|matcha with sweets; helado de matcha|matcha ice cream; café de tarde|afternoon coffee; paseo tranquilo|a quiet stroll',
    'sushi para cenar|sushi for dinner; ramen de noche|night ramen; yakitori y cerveza|yakitori and beer; izakaya con amigos|izakaya with friends',
  ),
  colombia: bank(
    'arepas calientitas|warm arepas; empanadas con ají|empanadas with ají; chocolate con queso|chocolate with cheese; café colombiano|Colombian coffee',
    'calentado con arepa|calentado with arepa; café colombiano|Colombian coffee; chocolate con queso|chocolate with cheese; fruta fresca|fresh fruit',
    'bandeja paisa|bandeja paisa; sancocho casero|homemade sancocho; arepas rellenas|stuffed arepas; ajiaco casero|homemade ajiaco',
    'café colombiano|Colombian coffee; obleas con arequipe|obleas with arequipe; jugo natural bien frío|ice-cold natural juice; paseo por el barrio|a neighborhood stroll',
    'arepas para cenar|arepas for dinner; empanadas con ají|empanadas with ají; cena con amigos|dinner with friends; pizza al horno|oven-baked pizza',
  ),
  argentina: bank(
    'pizza a la piedra|stone-baked pizza; empanadas calientes|warm empanadas; medialunas dulces|sweet medialunas; fernet con amigos|fernet with friends',
    'medialunas y café|medialunas and coffee; mate con facturas|mate with facturas; tostadas con dulce de leche|dulce de leche toast; café de barrio|neighborhood coffee',
    'asado argentino|Argentine asado; milanesa casera|homemade milanesa; empanadas salteñas|Salta empanadas; pasta casera|homemade pasta',
    'helado de dulce de leche|dulce de leche ice cream; café de tarde|afternoon coffee; medialunas dulces|sweet medialunas; paseo por el barrio|a neighborhood stroll',
    'asado con amigos|asado with friends; pizza a la piedra|stone-baked pizza; empanadas y vino|empanadas and wine; cena tranquila|a relaxed dinner',
  ),
  'estados-unidos': bank(
    'pizza por rebanada|pizza by the slice; hamburguesa clásica|a classic burger; café para llevar|coffee to go; tacos callejeros|street tacos',
    'pancakes con maple|maple pancakes; café recién hecho|freshly brewed coffee; bagel con queso crema|a cream cheese bagel; huevos revueltos|scrambled eggs',
    'hamburguesa clásica|a classic burger; pizza por rebanada|pizza by the slice; ensalada fresca|a fresh salad; sándwich del día|sandwich of the day',
    'café de tarde|afternoon coffee; helado artesano|artisan ice cream; cheesecake casero|homemade cheesecake; paseo por el barrio|a neighborhood stroll',
    'pizza con amigos|pizza with friends; hamburguesa clásica|a classic burger; cena tranquila|a relaxed dinner; tacos con amigos|tacos with friends',
  ),
  canada: bank(
    'poutine calientita|warm poutine; café para llevar|coffee to go; pizza por rebanada|pizza by the slice; sopa calientita|warm soup',
    'pancakes con maple|maple pancakes; café recién hecho|freshly brewed coffee; bagel tostado|a toasted bagel; fruta fresca|fresh fruit',
    'poutine clásica|classic poutine; ensalada fresca|a fresh salad; sándwich del día|sandwich of the day; sopa calientita|warm soup',
    'café de tarde|afternoon coffee; helado artesano|artisan ice cream; paseo junto al agua|a waterfront stroll; té bien caliente|hot tea',
    'poutine con amigos|poutine with friends; pizza al horno|oven-baked pizza; cena tranquila|a relaxed dinner; hamburguesa clásica|a classic burger',
  ),
  'reino-unido': bank(
    'fish and chips|fish and chips; curry calientito|warm curry; té bien caliente|hot tea; kebab de noche|a late-night kebab',
    'desayuno inglés completo|a full English breakfast; té con leche|tea with milk; tostadas con mermelada|toast with jam; café tranquilo|a quiet coffee',
    'fish and chips|fish and chips; curry del día|curry of the day; sándwich fresco|a fresh sandwich; sopa calientita|warm soup',
    'té de la tarde|afternoon tea; scones con crema|scones with cream; café de tarde|afternoon coffee; paseo por el barrio|a neighborhood stroll',
    'curry con amigos|curry with friends; fish and chips|fish and chips; cena tranquila|a relaxed dinner; pizza al horno|oven-baked pizza',
  ),
  neutro: bank(
    'una pizza al horno|oven-baked pizza; café bien caliente|hot coffee; antojo de noche|a night snack; sopa calientita|warm soup',
    'café recién hecho|freshly brewed coffee; pan recién horneado|freshly baked bread; fruta fresca y jugo|fresh fruit and juice; huevos revueltos|scrambled eggs',
    'una pizza al horno|oven-baked pizza; ensalada fresca|a fresh salad; pasta casera|homemade pasta; sopa calientita|warm soup',
    'café de tarde|afternoon coffee; helado artesano|artisan ice cream; pastel recién hecho|freshly baked cake; paseo tranquilo|a quiet stroll',
    'pizza con amigos|pizza with friends; cena tranquila|a relaxed dinner; pasta casera|homemade pasta; ensalada fresca|a fresh salad',
  ),
};

// Ciudad activa → región, para las que no tienen banco propio.
const REGION_BY_CITY = {
  cancun: 'mexico', tijuana: 'mexico', hermosillo: 'mexico',
  merida: 'mexico', chihuahua: 'mexico', culiacan: 'mexico',
  mazatlan: 'mexico', 'nuevo-vallarta': 'mexico', 'los-cabos': 'mexico',
  'playa-del-carmen': 'mexico', xalisco: 'mexico', compostela: 'mexico',
  magdalena: 'mexico', 'bahia-de-banderas': 'mexico',
  'riviera-nayarit': 'mexico', sayulita: 'mexico', colima: 'mexico',
  manzanillo: 'mexico', puebla: 'mexico', queretaro: 'mexico',
  'san-miguel-de-allende': 'mexico', 'san-pedro-garza-garcia': 'mexico',
  sevilla: 'espana', valencia: 'espana',
  lyon: 'francia',
  kioto: 'japon',
  medellin: 'colombia',
  'san-antonio': 'estados-unidos', 'san-diego': 'estados-unidos',
  miami: 'estados-unidos', chicago: 'estados-unidos',
  houston: 'estados-unidos',
  vancouver: 'canada',
};

export function heroSubtitleRegion(citySlug) {
  if (CITY_SUBTITLE_ITEMS[citySlug]) return citySlug;
  return REGION_BY_CITY[citySlug] || 'neutro';
}

// Frases generadas de una ciudad+franja: todas las combinaciones
// plantilla × antojo que caben en la píldora, ordenadas en diagonal
// para que entradas seguidas cambien plantilla y antojo a la vez.
export function generatedHeroSubtitles(citySlug, slot, maxLength = 40) {
  const scope = heroSubtitleRegion(citySlug);
  const bankForScope = CITY_SUBTITLE_ITEMS[scope] || REGION_SUBTITLE_ITEMS[scope];
  const localItems = bankForScope?.[slot] || [];
  const templates = HERO_SUBTITLE_TEMPLATES[slot] || [];
  const out = [];
  const seen = new Set();
  const total = templates.length * localItems.length;
  for (let k = 0; k < total; k++) {
    const t = k % templates.length;
    const i = (k + Math.floor(k / templates.length)) % localItems.length;
    const [itemEs, itemEn] = localItems[i];
    const es = templates[t][0].replace('{x}', itemEs);
    const en = templates[t][1].replace('{x}', itemEn);
    if (es.length > maxLength || en.length > maxLength || seen.has(es)) continue;
    seen.add(es);
    out.push({ key: `home_hero_x_${scope}_${slot}_${t}_${i}`, es, en });
  }
  return out;
}
