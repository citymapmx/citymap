// Colores y fuentes de la ficha del negocio (16 dic 2026, Jonathan:
// preview de 16 colores numerados con textura sutil tipo fondo de
// fotografía de comida; «Todos 16» y «Fuentes también»).
//
// Solo el admin los asigna (Admin → Negocios → editar negocio): el
// formulario del dueño no los trae y su guardado no toca estas
// columnas. En la base se guarda solo el id en
// businesses.detail_theme / businesses.detail_font (null = como hoy:
// neutro claro/oscuro según el modo y Geist). Nada pesado: la textura
// es un grano SVG generado en el navegador, sin imágenes que bajar,
// y las fuentes solo se descargan si la ficha las usa.
//
// Requiere scripts/sql/add_detail_theme_font_columns.sql en Supabase;
// sin las columnas, la ficha se ve como hoy y el guardado en Admin
// avisa que falta correr el SQL (mismo patrón que subcategory).

export const DETAIL_THEMES = [
  { n: 1, id: 'negro-grafito', nombre: 'Negro grafito', sw: '#1C1C1F', bg: 'linear-gradient(180deg,#1C1C1F,#141416)', solid: '#141416', color: '#FAFAFA', sub: '#A1A1AA', card: '#27272A', border: 'rgba(255,255,255,0.14)', btn: '#FAFAFA', btnColor: '#18181B', tex: 0.05, dark: true },
  { n: 2, id: 'verde-mate', nombre: 'Verde oscuro mate', sw: '#1E3226', bg: 'linear-gradient(165deg,#26392C,#1B2C21 70%)', solid: '#1B2C21', color: '#F3F7F0', sub: '#B9C9B4', card: '#2C4234', border: 'rgba(255,255,255,0.14)', btn: '#F3F7F0', btnColor: '#16241B', tex: 0.10, dark: true },
  { n: 3, id: 'gris-claro', nombre: 'Gris claro neutro', sw: '#E9E7E1', bg: 'linear-gradient(180deg,#F1F0EC,#ECEAE4)', solid: '#ECEAE4', color: '#22221F', sub: '#5F5E58', card: '#F7F6F2', border: 'rgba(0,0,0,0.12)', btn: '#22221F', btnColor: '#FAFAFA', tex: 0.07, dark: false },
  { n: 4, id: 'piedra-oscura', nombre: 'Piedra oscura', sw: '#232323', bg: 'linear-gradient(160deg,#2B2B2B,#1F1F1F 65%)', solid: '#1F1F1F', color: '#F5F5F4', sub: '#A8A29E', card: '#333333', border: 'rgba(255,255,255,0.14)', btn: '#F5F5F4', btnColor: '#171717', tex: 0.12, dark: true },
  { n: 5, id: 'terracota', nombre: 'Terracota', sw: '#8A4630', bg: 'linear-gradient(165deg,#9C5138,#86432B 75%)', solid: '#86432B', color: '#FFF6EE', sub: '#EBC9B4', card: '#A55A3E', border: 'rgba(255,255,255,0.16)', btn: '#FFF6EE', btnColor: '#74371F', tex: 0.10, dark: true },
  { n: 6, id: 'azul-petroleo', nombre: 'Azul petróleo', sw: '#12333A', bg: 'linear-gradient(165deg,#17404A,#13353E 72%)', solid: '#13353E', color: '#EDF7F7', sub: '#A9C6C9', card: '#1D4A55', border: 'rgba(255,255,255,0.14)', btn: '#EDF7F7', btnColor: '#0E2A31', tex: 0.10, dark: true },
  { n: 7, id: 'vino-borgona', nombre: 'Vino borgoña', sw: '#431E26', bg: 'linear-gradient(165deg,#52242E,#451D25 72%)', solid: '#451D25', color: '#FBF1F2', sub: '#D8B4B9', card: '#5D2B36', border: 'rgba(255,255,255,0.14)', btn: '#FBF1F2', btnColor: '#37161D', tex: 0.10, dark: true },
  { n: 8, id: 'cafe-espresso', nombre: 'Café espresso', sw: '#2E211A', bg: 'linear-gradient(165deg,#38281E,#2E2018 72%)', solid: '#2E2018', color: '#FAF3EC', sub: '#CBB6A4', card: '#423124', border: 'rgba(255,255,255,0.14)', btn: '#FAF3EC', btnColor: '#241811', tex: 0.10, dark: true },
  { n: 9, id: 'azul-tinta', nombre: 'Azul tinta', sw: '#182238', bg: 'linear-gradient(165deg,#1E2C49,#18243C 72%)', solid: '#18243C', color: '#EFF3FB', sub: '#AEBBD6', card: '#26365A', border: 'rgba(255,255,255,0.14)', btn: '#EFF3FB', btnColor: '#121B2E', tex: 0.09, dark: true },
  { n: 10, id: 'oliva-oscuro', nombre: 'Oliva oscuro', sw: '#33391F', bg: 'linear-gradient(165deg,#3D4426,#323A20 72%)', solid: '#323A20', color: '#F5F7EA', sub: '#C2C9A6', card: '#47502E', border: 'rgba(255,255,255,0.14)', btn: '#F5F7EA', btnColor: '#282E18', tex: 0.10, dark: true },
  { n: 11, id: 'ciruela-mate', nombre: 'Ciruela mate', sw: '#35202E', bg: 'linear-gradient(165deg,#422739,#37202F 72%)', solid: '#37202F', color: '#FAF0F5', sub: '#CFB2C4', card: '#4D3044', border: 'rgba(255,255,255,0.14)', btn: '#FAF0F5', btnColor: '#2B1824', tex: 0.10, dark: true },
  { n: 12, id: 'pizarra', nombre: 'Pizarra', sw: '#2A3138', bg: 'linear-gradient(165deg,#333C45,#29313A 72%)', solid: '#29313A', color: '#F1F5F9', sub: '#A9B7C4', card: '#3B4652', border: 'rgba(255,255,255,0.14)', btn: '#F1F5F9', btnColor: '#20262D', tex: 0.11, dark: true },
  { n: 13, id: 'arena-calida', nombre: 'Arena cálida', sw: '#E7DCC8', bg: 'linear-gradient(180deg,#EFE6D4,#E9DEC9)', solid: '#E9DEC9', color: '#2B2418', sub: '#6B5D45', card: '#F5EEDD', border: 'rgba(0,0,0,0.12)', btn: '#2B2418', btnColor: '#FFF9EE', tex: 0.07, dark: false },
  { n: 14, id: 'salvia-clara', nombre: 'Salvia clara', sw: '#D8DFD2', bg: 'linear-gradient(180deg,#E2E8DC,#D9E0D1)', solid: '#D9E0D1', color: '#232B20', sub: '#55624F', card: '#E9EEE3', border: 'rgba(0,0,0,0.12)', btn: '#232B20', btnColor: '#F4F7EF', tex: 0.07, dark: false },
  { n: 15, id: 'ocre-quemado', nombre: 'Ocre quemado', sw: '#6E4A16', bg: 'linear-gradient(165deg,#7D551B,#6C4715 72%)', solid: '#6C4715', color: '#FFF7E6', sub: '#E3C893', card: '#86601F', border: 'rgba(255,255,255,0.16)', btn: '#FFF7E6', btnColor: '#5A3B10', tex: 0.10, dark: true },
  { n: 16, id: 'arcilla-rosa', nombre: 'Arcilla rosa', sw: '#7A3B3B', bg: 'linear-gradient(165deg,#8A4646,#773A3A 72%)', solid: '#773A3A', color: '#FFF3F0', sub: '#E4BAB2', card: '#945151', border: 'rgba(255,255,255,0.16)', btn: '#FFF3F0', btnColor: '#63302F', tex: 0.10, dark: true },
];

// Fuentes del nombre y los títulos de la ficha (el cuerpo se queda en
// Geist para que se lea bien). Geist, DM Sans y Montserrat ya cargan
// en la página; las demás se piden en index.css y el navegador solo
// baja el archivo de la que una ficha realmente usa.
export const DETAIL_FONTS = [
  { n: 1, id: 'geist', nombre: 'Geist (actual)', stack: "'Geist', system-ui, -apple-system, sans-serif" },
  { n: 2, id: 'dm-sans', nombre: 'DM Sans', stack: "'DM Sans', system-ui, sans-serif" },
  { n: 3, id: 'montserrat', nombre: 'Montserrat', stack: "'Montserrat', system-ui, sans-serif" },
  { n: 4, id: 'playfair', nombre: 'Playfair Display', stack: "'Playfair Display', Georgia, serif" },
  { n: 5, id: 'lora', nombre: 'Lora', stack: "'Lora', Georgia, serif" },
  { n: 6, id: 'bebas', nombre: 'Bebas Neue', stack: "'Bebas Neue', 'Arial Narrow', sans-serif" },
  { n: 7, id: 'caveat', nombre: 'Caveat', stack: "'Caveat', cursive" },
  { n: 8, id: 'space-grotesk', nombre: 'Space Grotesk', stack: "'Space Grotesk', system-ui, sans-serif" },
];

export const detailThemeFor = (id) => DETAIL_THEMES.find(t => t.id === id) || null;
export const detailFontFor = (id) => DETAIL_FONTS.find(f => f.id === id) || null;

// Fondo de la hoja: grano sutil (SVG generado, sin descargar nada)
// sobre el degradado mate del color, igual que la preview.
//
// Sin costura tras «VER MENÚ» (16 dic 2026, Jonathan: «Atrás del
// botón de menú se marca una sombra y se ve raro» en Donatella): el
// degradado solo cubre la tarjeta superior y el resto de la ficha
// (galería, reseñas) va sobre el sólido. Antes el degradado terminaba
// en un tono más oscuro que el sólido y el corte entre ambos se
// marcaba como una sombra horizontal justo al pie del botón. Ahora
// cada degradado termina EXACTO en su sólido y el grano sigue en el
// contenedor que desplaza, así el fondo es continuo.
export const detailThemeNoise = (theme) =>
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='${theme.tex}'/%3E%3C/svg%3E")`;

export const detailThemeBackground = (theme) =>
  `${detailThemeNoise(theme)}, ${theme.bg}`;
