import React from 'react';
export function getEventStatus(ev) {
  if (ev.status === "cancelled") return { lbl: "Cancelado", color: "#D94F3D", bg: "#FEE2E2" };
  if (ev.status === "sold_out") return { lbl: "Agotado", color: "#D97706", bg: "#FEF3C7" };
  if (ev.status === "pending" || !ev.active) return { lbl: "Pendiente", color: "#6B7280", bg: "#F3F4F6" };
  const now = new Date();
  const today = getLocalIsoDate(now);
  if (!ev.date) return { lbl: "Próximamente", color: "#3B82F6", bg: "#EFF6FF" };
  const endDateStr = ev.end_date || ev.date;
  const evDT = ev.time ? new Date(`${endDateStr}T${ev.time}`) : new Date(`${endDateStr}T23:59`);
  if ((now - evDT) > 86400000) return { lbl: "Finalizado", color: "#9CA3AF", bg: "#F3F4F6" };
  if (ev.date === today && (!ev.end_date || ev.end_date === ev.date)) return { lbl: "Hoy", color: "#16A34A", bg: "#DCFCE7" };
  if (ev.date <= today && endDateStr >= today) return { lbl: "Activo", color: "#16A34A", bg: "#DCFCE7" };
  return { lbl: "Próximamente", color: "#3B82F6", bg: "#EFF6FF" };
 
}

// WhatsApp mexicano (25 nov 2026, Jonathan: obligatorio al crear negocio
// y evento): 10 dígitos. Acepta espacios, guiones y el prefijo +52 / 521
// y guarda solo los 10 dígitos. Rechaza números con los 10 dígitos
// iguales (1111111111) y cualquier otra longitud.
export function normalizeWhatsapp(value) {
  const d = String(value || "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("52")) return d.slice(2);
  if (d.length === 13 && d.startsWith("521")) return d.slice(3);
  return d;
}
export function isValidWhatsapp(value) {
  const d = normalizeWhatsapp(value);
  if (d.length !== 10) return false;
  if (/^(\d)\1{9}$/.test(d)) return false;
  return true;
}
export function whatsappLink(value) {
  const d = normalizeWhatsapp(value);
  return d ? `https://wa.me/52${d}` : "";
}

// URL de Google Maps (direcciones) para un negocio o lugar: misma
// regla que goDir en App.jsx (coordenadas si las hay; si no, dirección
// + nombre). La usan los botones «Abrir ubicación en Maps» y «Cómo
// llegar» de BusinessCard; el enlace «Abrir en Google Maps» de la
// tarjeta del pin se quitó el 5 dic 2026 (Jonathan: es la competencia).
export function googleMapsDirectionsUrl(b) {
  if (!b) return "";
  const hasCoords = Number.isFinite(Number(b.lat)) && Number.isFinite(Number(b.lng));
  const destination = hasCoords ? `${b.lat},${b.lng}` : encodeURIComponent([b?.address, b?.name].filter(Boolean).join(", "));
  if (!destination) return "";
  return `https://www.google.com/maps/dir/?api=1&destination=${destination}`;
}

export function getKm(lat1, lon1, lat2, lon2) {
  if (!lat1 || !lon1 || !lat2 || !lon2) return 9999;
  const p = 0.017453292519943295;
  const c = Math.cos;
  const a = 0.5 - c((lat2 - lat1) * p) / 2 + c(lat1 * p) * c(lat2 * p) * (1 - c((lon2 - lon1) * p)) / 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

export const METRO_ZONES = {};

// Enlaces de zona metropolitana conocidos que la base aún no trae
// (MAPA-R14, 4 dic 2026; ver el comentario dentro de
// `updateMetroZones`): ciudad → ciudad cabecera de su zona.
const METRO_LINKS_FALLBACK = {
  'san-pedro-garza-garcia': 'monterrey',
  'bahia-de-banderas': 'puerto-vallarta',
};

// Centros de las ciudades (lat/lng de la tabla cities), para el gate de
// cercanía de `isNear` (1 dic 2026, Villa Ganz en Barcelona). Se puebla
// en el mismo `updateMetroZones` que METRO_ZONES, así que también llega
// con las ciudades en caché cuando la red está caída.
export const CITY_CENTERS = {};

export const updateMetroZones = (citiesList) => {
  if (!citiesList || !Array.isArray(citiesList)) return;
  Object.keys(METRO_ZONES).forEach(k => delete METRO_ZONES[k]);
  Object.keys(CITY_CENTERS).forEach(k => delete CITY_CENTERS[k]);
  citiesList.forEach(c => {
    // MAPA-N-E2 (Top 10 #4): Number(null) es 0 y 0 es finito, así
    // que las 10 ciudades sin coordenadas quedaban en CITY_CENTERS
    // como {lat: 0, lng: 0} y el gate de cercanía devolvía siempre
    // false para ellas. Sin lat/lng la ciudad no entra al mapa de
    // centros: isGpsNearActiveCity devuelve false sin centro (gate
    // cerrado, MAPA-R12) en vez de medir contra el (0, 0).
    const clat = c.lat == null ? NaN : Number(c.lat);
    const clng = c.lng == null ? NaN : Number(c.lng);
    if (Number.isFinite(clat) && Number.isFinite(clng)) CITY_CENTERS[c.slug] = { lat: clat, lng: clng };
    // MAPA-N-E2: la columna metro_zone no existe en cities (42703);
    // el enlace de zona solo sale de `state` con `;` o del fallback
    // de abajo. No se lee la columna.
    let metro;
    if (c.state && c.state.includes(";")) {
      metro = c.state.split(";")[1];
    }
    // MAPA-R14 (4 dic 2026): la base solo trae 4 ciudades con `state`
    // con `;` y la columna metro_zone no existe, así que San Pedro
    // Garza García y Bahía de Banderas quedaban fuera de su zona
    // aunque la fila exista (9 negocios de San Pedro invisibles con
    // Monterrey activa). Este fallback solo rellena lo que el estado
    // no cubre: si la base llega a traer el enlace (state con `;`),
    // el dato manda. Tlajomulco y Tonalá NO tienen fila en cities:
    // su enlace solo puede ir por datos (ver reporte de la PR).
    if (!metro) metro = METRO_LINKS_FALLBACK[c.slug];
    if (metro) {
      if (!METRO_ZONES[c.slug]) METRO_ZONES[c.slug] = [c.slug, metro];
      else if (!METRO_ZONES[c.slug].includes(metro)) METRO_ZONES[c.slug].push(metro);
      
      if (!METRO_ZONES[metro]) METRO_ZONES[metro] = [metro];
      if (!METRO_ZONES[metro].includes(c.slug)) METRO_ZONES[metro].push(c.slug);
    }
  });
};

// Radio dentro del cual el GPS se considera «en la zona» de la ciudad
// activa (1 dic 2026): cubre el área metropolitana (San Agustín está a
// ~20 km del centro de Guadalajara) con margen; una ciudad lejana queda
// a miles de km.
export const NEAR_ACTIVE_CITY_KM = 50;

// ¿Está el GPS dentro de la zona de la ciudad activa? Sin GPS o sin
// ciudad activa se devuelve true (no hay nada que medir). Sin centro
// conocido de la ciudad se devuelve FALSE (MAPA-R12, tanda 1, gate
// cerrado): el true permisivo dejaba pasar por la rama de distancia
// de `isNear` negocios de otra ciudad cerca del GPS en las 10 ciudades
// sin coordenadas (el bug Villa Ganz por datos). La rama de
// pertenencia (city_slug en la ciudad activa o su zona) no pasa por
// este gate, así que los negocios de la propia ciudad no se ven
// afectados; y el centrado inicial cae al centroide de pines de la
// ciudad (getCityCenter) cuando no hay centro.
export function isGpsNearActiveCity(userCoords, activeCity, maxKm = NEAR_ACTIVE_CITY_KM) {
  if (!userCoords?.lat || !userCoords?.lng || !activeCity) return true;
  const center = CITY_CENTERS[activeCity];
  if (!center) return false;
  return getKm(userCoords.lat, userCoords.lng, center.lat, center.lng) <= maxKm;
}

export function isNear(item, userCoords, activeCity, maxKm = 20) {
  if (!item) return false;
  
  // Siempre incluir negocios que pertenezcan explícitamente a la ciudad seleccionada o su zona metropolitana
  const allowedCities = ["all"];
  if (METRO_ZONES[activeCity]) allowedCities.push(...METRO_ZONES[activeCity]);
  else allowedCities.push(activeCity);

  if (item.city_slug && item.city_slug.split(",").some(c => allowedCities.includes(c))) return true;
  
  // Si no pertenece a la ciudad seleccionada, pero está muy cerca (ej. municipio conurbado), incluirlo
  if (userCoords && userCoords.lat && userCoords.lng && item.lat && item.lng) {
    const dist = getKm(userCoords.lat, userCoords.lng, parseFloat(item.lat), parseFloat(item.lng));
    if (dist > maxKm) return false;
    // ...pero solo si el GPS está dentro de la zona de la ciudad
    // activa (1 dic 2026, Villa Ganz en Barcelona): sin este gate,
    // estando físicamente en Guadalajara con Barcelona activa,
    // cualquier negocio a ≤20 km del GPS pasaba aunque fuera de otra
    // ciudad. El caso #490 sigue pasando: San Agustín está a ~20 km
    // del centro de Guadalajara.
    return isGpsNearActiveCity(userCoords, activeCity);
  }
  
  return false;
}

export function getLocalIsoDate(d = new Date()) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, '0') + "-" + String(d.getDate()).padStart(2, '0');
}

export const CAT_EMOJI = { restaurantes: "🍽️", cafe: "☕", cafeterias: "☕", "antros y bares": "🍺", foodies: "🍽️", snacks: "🍩", salud: "🏥", belleza: "💅", fitness: "💪", compras: "🛍️", tech: "💻", ocio: "🎭", hoteles: "🏨", hospedaje: "🏨", educacion: "📚", lugares: "🏛️" };

// Rango de precios de un negocio (`businesses.price`): "$", "$$", "$$$"
// o "$$$$". Un precio no estándar («Desde $44 USD», «14 €», «Gratis»)
// se muestra tal cual (TARJ-M2, 7 dic 2026): antes se filtraba y la
// tarjeta y la ficha no mostraban precio. Sin precio devuelve null.
export function formatPriceRange(price) {
  if (typeof price !== "string") return null;
  const v = price.trim();
  return v ? v : null;
}

// El ícono "lugar.png" de la categoría Puntos de interés pesaba 447 KiB
// (500×500) y se mostraba a 14-64 px. Se sustituyó por lugar.svg: el mismo
// pin verde en vector, menos de 1 KiB y nítido a cualquier tamaño.
export function iconFile(icon) {
  if (typeof icon === 'string' && icon.trim().toLowerCase() === 'lugar.png') return 'lugar.svg';
  return icon;
}

// Emoji que sustituye al archivo de icono de una categoría: la categoría
// «Puntos de interés» (lugares) muestra 🏛️ como las demás categorías
// (decisión de Jonathan, 13 nov 2026; antes usaba el icono vectorial
// `landmark`). Se usa donde el archivo de la categoría taparía el emoji:
// la píldora del mapa, los pines del mapa y la tarjeta del pin. El panel
// de admin sigue usando el archivo (iconFile). Devuelve el emoji o null
// si la categoría usa su archivo/emoji.
export function categoryEmoji(catId) {
  if (typeof catId === 'string' && catId.trim().toLowerCase() === 'lugares') return '🏛️';
  return null;
}

// Icono del negocio según lo que vende (28 nov 2026, pedido de Jonathan:
// en el mapa todos los restaurantes mostraban 🍔 aunque casi ninguno
// vende hamburguesas). Prioridad: (1) emoji propio de la fila; (2) reglas
// por subcategoría + nombre, solo para negocios de comida; (3) override
// de categoría (lugares 🏛️, decisión del 13 nov); (4) icono de la
// categoría en base; (5) CAT_EMOJI; (6) 📍. `catIcon` es el icono de la
// categoría ya resuelto por quien llama (o null si no lo tiene, como en
// BusinessCard). Las reglas usan el nombre normalizado sin acentos y en
// minúsculas; los patrones cortos o ambiguos llevan límite de palabra
// para no sobre-asignar: San Carlos no es Carl's Jr, Donatella no vende
// donas, Pangea no es panadería, Barbarella no es un bar.
const FOOD_CATEGORIES = new Set(['restaurantes', 'cafeterias', 'cafe', 'antros y bares', 'snacks', 'foodies']);

const BIZ_EMOJI_RULES = [
  ['🍣', [/sushi/, /kaiseki/, /omakase/, /izakaya/, /yakitori/, /sakura/, /japones/]],
  ['🌮', [/taqueri/, /\btacos?\b/, /birria/, /antojito/, /cenaduria/, /\btortas?\b/, /loncheria/]],
  ['🍕', [/pizz/, /pizzeria/]],
  ['🦐', [/\bmariscos?\b/, /camaron/, /pescado/, /ostion/, /ceviche/, /pescaderia/, /sinaloense/]],
  ['🍝', [/trattoria/, /italian/, /\bpasta\b/, /spaghetti/, /litali/, /(?:^|[\s'])osteria/]],
  ['🍔', [/hamburguesa/, /burger/, /burguer/, /mcdonald/, /wendy/, /carl's/, /carls jr/, /shake shack/, /five guys/, /burger king/]],
  ['🍗', [/kfc/, /pollo/, /alitas/, /wing/]],
  ['🍜', [/ramen/, /noodle/, /corean/, /thai/, /vietnam/, /\bwok\b/, /dim sum/, /\bchina\b/, /chino/]],
  ['☕', [/cafe/, /coffee/, /barista/, /espresso/, /latte/, /starbucks/]],
  ['🥐', [/panaderia/, /panificadora/]],
  ['🍰', [/pasteleria/, /reposteria/, /crep/, /postre/, /dulceria/, /churro/]],
  ['🍦', [/heladeria/, /helado/, /nieve/, /gelato/, /paleteria/]],
  ['🍳', [/desayuno/, /brunch/, /huevo/, /chilaquiles/]],
  ['🥩', [/steak/, /parrilla/, /asador/, /asada/, /brasa/, /churrasco/, /barbecue/, /\bbbq\b/, /bife/, /ganadera/, /argentin/, /cowboy/, /ribeye/, /\bribs\b/, /\bcarnes?\b/, /karne/, /\bcorte\b/, /brisket/, /entrecote/]],
  ['🥗', [/vegan/, /vegetarian/, /ensalada/, /saludable/, /organico/, /healthy/, /\bbowl\b/]],
  ['🍖', [/costilla/, /barbacoa/, /carnitas/, /lechon/, /cochinita/]],
  ['🍲', [/pozole/, /menudo/, /caldo/, /sopa/, /fonda/, /cocina economica/]],
  ['🥘', [/paella/, /arroz/]],
  ['🧀', [/queso/, /quesadilla/, /fondue/]],
  ['🍫', [/chocolat/]],
  ['🍩', [/\bdonas?\b/, /donut/]],
  ['🌯', [/burrito/, /wrap/, /kebab/, /shawarma/]],
  ['🍞', [/sandwich/]],
  ['🥤', [/jugo/, /smoothie/, /licuado/, /refresqueria/, /raspa/]],
  ['🍺', [/cantina/, /cerveceria/, /mezcaleria/, /tequileria/, /cocteleria/, /michelada/, /chela/, /cerveza/, /mezcal/, /tequila/, /antro/, /coctel/, /\bbar\b/, /\bpub\b/]],
  ['🍷', [/\bvino\b/, /wine/, /vinos/, /vinedo/]],
];

function normalizeBizText(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function bizEmoji(biz, catIcon) {
  if (!biz) return '📍';
  if (typeof biz.emoji === 'string' && biz.emoji.trim()) return biz.emoji.trim();
  const cat = typeof biz.category === 'string' ? biz.category.trim().toLowerCase() : '';
  const catOverride = categoryEmoji(cat);
  if (catOverride) return catOverride;
  if (FOOD_CATEGORIES.has(cat)) {
    const hay = normalizeBizText((biz.name || '') + ' ' + (biz.subcategory || ''));
    for (const [emoji, patterns] of BIZ_EMOJI_RULES) {
      if (patterns.some((re) => re.test(hay))) return emoji;
    }
  }
  if (typeof catIcon === 'string' && catIcon.trim()) return iconFile(catIcon.trim());
  return CAT_EMOJI[cat] || '📍';
}

// Caché de formateadores de horario por zona horaria (11 dic 2026,
// auditoría de desperdicio): crear un Intl.DateTimeFormat es de lo
// más caro de JS en gama baja y se hacía en CADA llamada de horario
// (isOpenNow/getMinutesToClose/getSmartScheduleInfo), dos veces por
// tarjeta y render. El formateador es inmutable y reutilizable: se
// crea una vez por zona y se comparte. Una zona inválida lanza al
// crear y no se cachea (el try/catch de cada llamador lo absorbe,
// como antes).
const scheduleFormatters = new Map();
function scheduleFormatter(tz) {
  const timeZone = tz || (typeof window !== "undefined" && window.CITY_TZ) || "America/Mexico_City";
  let fmt = scheduleFormatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false
    });
    scheduleFormatters.set(timeZone, fmt);
  }
  return fmt;
}

// Sin negocio (b nulo) no hay horario que leer: cerrado y sin texto.
// DetailView montado bajo la ficha de un evento no tiene negocio
// seleccionado y su firma de reloj llamaba getSmartScheduleInfo
// (undefined): TypeError en render → ErrorBoundary → «Algo salió mal
// / Reintentar» al cerrar el evento (13 dic 2026, Android, Eventos).
export function isOpenNow(b, tz, now) {
  const sch = b?.schedule;
  if (!sch || typeof sch !== "object" || Object.keys(sch).length === 0) return !!b?.open;
  if (sch.type === "always_open") return true;
  
  try {
    const d = now || (typeof window !== "undefined" && window.APP_NOW) || new Date();
    const fmt = scheduleFormatter(tz).formatToParts(d);
    const get = type => fmt.find(p => p.type === type)?.value || "";
    const h = parseInt(get("hour"));
    const min = parseInt(get("minute"));
    const dayMap = { Sun: "dom", Mon: "lun", Tue: "mar", Wed: "mie", Thu: "jue", Fri: "vie", Sat: "sab" };
    // Previous day map for overnight shifts
    const prevDayMap = { Sun: "sab", Mon: "dom", Tue: "lun", Wed: "mar", Thu: "mie", Fri: "jue", Sat: "vie" };
    const weekday = get("weekday");
    const txt = sch[dayMap[weekday] || ""];
    
    const toMin = s => {
      const m = s.trim().match(/(\d{1,2})(?:\s*:\s*(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?/i);
      if (!m) return null;
      let hh = parseInt(m[1]);
      const mm = parseInt(m[2] || 0);
      const p = (m[3] || "").replace(/\./g, "").toLowerCase();
      if (p === "pm" && hh !== 12) hh += 12;
      if (p === "am" && hh === 12) hh = 0;
      return hh * 60 + mm;
    };
    
    const cur = (h === 24 ? 0 : h) * 60 + min;
    
    // Check today's schedule
    if (txt && !/cerrado/i.test(txt)) {
      const shifts = txt.split(/\n|,|\by\b/i).map(s => s.trim()).filter(Boolean);
      for (const shift of shifts) {
          const segs = shift.split(/\s*[-–]\s*|\s+a\s+/i).map(s => s.trim());
        if (segs.length < 2) continue;
        const open = toMin(segs[0]);
        const close = toMin(segs[1]);
        if (open === null || close === null) continue;
        
        const isOpenInShift = close <= open ? (cur >= open || cur < close) : (cur >= open && cur < close);
        if (isOpenInShift) return true;
      }
    }
    
    // Check previous day's schedule for overnight shifts (e.g. 10:30 PM - 3:00 AM)
    // Only relevant if current time is before 8 AM (i.e., we could be in a late-night shift from yesterday)
    if (cur < 8 * 60) {
      const prevTxt = sch[prevDayMap[weekday] || ""];
      if (prevTxt && !/cerrado/i.test(prevTxt)) {
        const shifts = prevTxt.split(/\n|,|\by\b/i).map(s => s.trim()).filter(Boolean);
        for (const shift of shifts) {
          const segs = shift.split(/\s*[-–]\s*|\s+a\s+/i).map(s => s.trim());
          if (segs.length < 2) continue;
          const open = toMin(segs[0]);
          const close = toMin(segs[1]);
          if (open === null || close === null) continue;
          // Only consider overnight shifts where close < open (crosses midnight)
          if (close < open && cur < close) return true;
        }
      }
    }
    
    return false;
  } catch { return !!b.open; }
}

// Returns minutes remaining until close for the current shift, or Infinity if always open, or -1 if closed
export function getMinutesToClose(b, tz, now) {
  const sch = b.schedule;
  if (!sch || typeof sch !== "object" || Object.keys(sch).length === 0) return Infinity;
  if (sch.type === "always_open") return Infinity;

  try {
    const d = now || (typeof window !== "undefined" && window.APP_NOW) || new Date();
    const fmt = scheduleFormatter(tz).formatToParts(d);
    const get = type => fmt.find(p => p.type === type)?.value || "";
    const h = parseInt(get("hour"));
    const min = parseInt(get("minute"));
    const dayMap = { Sun: "dom", Mon: "lun", Tue: "mar", Wed: "mie", Thu: "jue", Fri: "vie", Sat: "sab" };
    const prevDayMap = { Sun: "sab", Mon: "dom", Tue: "lun", Wed: "mar", Thu: "mie", Fri: "jue", Sat: "vie" };
    const weekday = get("weekday");
    const txt = sch[dayMap[weekday] || ""];

    const toMin = s => {
      const m = s.trim().match(/(\d{1,2})(?:\s*:\s*(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?/i);
      if (!m) return null;
      let hh = parseInt(m[1]);
      const mm = parseInt(m[2] || 0);
      const p = (m[3] || "").replace(/\./g, "").toLowerCase();
      if (p === "pm" && hh !== 12) hh += 12;
      if (p === "am" && hh === 12) hh = 0;
      return hh * 60 + mm;
    };

    const cur = (h === 24 ? 0 : h) * 60 + min;

    // Check today's shifts
    if (txt && !/cerrado/i.test(txt)) {
      const shifts = txt.split(/\n|,|\by\b/i).map(s => s.trim()).filter(Boolean);
      for (const shift of shifts) {
          const segs = shift.split(/\s*[-–]\s*|\s+a\s+/i).map(s => s.trim());
        if (segs.length < 2) continue;
        const open = toMin(segs[0]);
        const close = toMin(segs[1]);
        if (open === null || close === null) continue;
        const isOpenInShift = close <= open ? (cur >= open || cur < close) : (cur >= open && cur < close);
        if (isOpenInShift) {
          // minutes until close; handle overnight
          return close <= open && cur >= open ? (24 * 60 - cur + close) : (close - cur);
        }
      }
    }

    // Check previous day's overnight shifts
    if (cur < 8 * 60) {
      const prevTxt = sch[prevDayMap[weekday] || ""];
      if (prevTxt && !/cerrado/i.test(prevTxt)) {
        const shifts = prevTxt.split(/\n|,|\by\b/i).map(s => s.trim()).filter(Boolean);
        for (const shift of shifts) {
          const segs = shift.split(/\s*[-–]\s*|\s+a\s+/i).map(s => s.trim());
          if (segs.length < 2) continue;
          const open = toMin(segs[0]);
          const close = toMin(segs[1]);
          if (open === null || close === null) continue;
          if (close < open && cur < close) {
            return close - cur;
          }
        }
      }
    }

    return -1;
  } catch { return Infinity; }
}

export function getScheduleStatus(b, isOpen, short = false) {
  if (b.schedule?.type === "none") return { text: "", color: "transparent", dot: "", bg: "transparent", hidden: true };
  // Sin dato de horario (TARJ-E1, 7 dic 2026): schedule NULL o {} no
  // significa cerrado — la fila se oculta igual que type "none". Antes
  // caía en «Cerrado» en rojo porque isOpenNow devolvía !!b.open (una
  // columna que nunca se selecciona en ninguna consulta).
  if (!b.schedule || typeof b.schedule !== "object" || Object.keys(b.schedule).length === 0) return { text: "", color: "transparent", dot: "", bg: "transparent", hidden: true };
  // Jonathan 14 Nov 2026: un negocio por cita nunca está «Cerrado»: el estado
  // es solo «Previa cita», en negro (antes decía «Cerrado · Previa Cita» en rojo).
  if (b.schedule?.type === "appointment") return { text: ["Previa cita"], color: "#18181B", dot: "dot-n", bg: "rgba(24, 24, 27, 0.08)" };
  let suffix = "";
  if (b.schedule?.type === "delivery") suffix = " · Solo para llevar";
  
  const deliverySuffix = short ? "" : (b.schedule?.type === "delivery" ? React.createElement('span', { key: 's', style: { color: '#F59E0B' } }, suffix) : suffix);

  if (b.schedule?.type === "always_open") return { text: ["Abierto 24/7", deliverySuffix], color: "#16A34A", dot: "dot-o", bg: "rgba(22, 163, 74, 0.1)" };
  
  if (isOpen) return { text: ["Abierto", deliverySuffix], color: "#16A34A", dot: "dot-o", bg: "rgba(22, 163, 74, 0.1)" };
  
  return { text: ["Cerrado", deliverySuffix], color: "#DC2626", dot: "dot-c", bg: "rgba(220, 38, 38, 0.1)" };
}

export function getSmartScheduleInfo(b, tz, now) {
  const sch = b?.schedule;
  if (!b) return { text: "", color: "transparent", hidden: true };
  if (!sch || typeof sch !== "object" || Object.keys(sch).length === 0) return { text: b.open ? "Abierto ahora" : "Cerrado", color: b.open ? "#16A34A" : "#DC2626" };
  if (sch.type === "none") return { text: "", color: "transparent", hidden: true };
  // Jonathan 14 Nov 2026: un negocio por cita nunca está «Cerrado»: el estado
  // es solo «Previa cita», en negro.
  if (sch.type === "appointment") return { text: "Previa cita", color: "#18181B" };
  let suffix = "";
  if (sch.type === "delivery") suffix = " · Solo para llevar";
  
  const deliverySuffix = sch.type === "delivery" ? React.createElement('span', { key: 's', style: { color: '#F59E0B' } }, suffix) : suffix;
  
  if (sch.type === "always_open") return { text: ["Abierto 24/7", deliverySuffix], color: "#16A34A" };
  
  try {
    const d = now || (typeof window !== "undefined" && window.APP_NOW) || new Date();
    const fmt = scheduleFormatter(tz).formatToParts(d);
    const get = type => fmt.find(p => p.type === type)?.value || "";
    const h = parseInt(get("hour"));
    const min = parseInt(get("minute"));
    const dayMap = { Sun: "dom", Mon: "lun", Tue: "mar", Wed: "mie", Thu: "jue", Fri: "vie", Sat: "sab" };
    const cur = (h === 24 ? 0 : h) * 60 + min;
    const daysOrder = ["dom", "lun", "mar", "mie", "jue", "vie", "sab"];
    const currentDayIdx = daysOrder.indexOf(dayMap[get("weekday")] || "dom");

    const toMin = s => {
      const m = s.trim().match(/(\d{1,2})(?:\s*:\s*(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?/i);
      if (!m) return null;
      let hh = parseInt(m[1]);
      const mm = parseInt(m[2] || 0);
      const p = (m[3] || "").replace(/\./g, "").toLowerCase();
      if (p === "pm" && hh !== 12) hh += 12;
      if (p === "am" && hh === 12) hh = 0;
      return hh * 60 + mm;
    };

    let isCurrentlyOpen = false;
    let minUntilClose = Infinity;
    let minUntilOpen = Infinity;

    // Check today's schedule for current status
    const txt = sch[daysOrder[currentDayIdx]];
    if (txt && !/cerrado/i.test(txt)) {
      const shifts = txt.split(/\n|,|\by\b/i).map(s => s.trim()).filter(Boolean);
      for (const shift of shifts) {
          const segs = shift.split(/\s*[-–]\s*|\s+a\s+/i).map(s => s.trim());
        if (segs.length < 2) continue;
        const open = toMin(segs[0]);
        const close = toMin(segs[1]);
        if (open === null || close === null) continue;
        
        let shiftEnd = close;
        if (close <= open) shiftEnd += 1440; 
        
        let curCheck = cur;
        if (close <= open && cur < (shiftEnd - 1440)) curCheck += 1440;
        
        if (curCheck >= open && curCheck < shiftEnd) {
           isCurrentlyOpen = true;
           let m = shiftEnd - curCheck;
           if (m < minUntilClose) minUntilClose = m;
        } else {
           let m = open - cur;
           if (m < 0) m += 1440; 
           if (m < minUntilOpen) minUntilOpen = m;
        }
      }
    }

    // Check previous day's overnight shifts
    if (!isCurrentlyOpen && cur < 8 * 60) {
      const prevDayIdx = (currentDayIdx - 1 + 7) % 7;
      const prevTxt = sch[daysOrder[prevDayIdx]];
      if (prevTxt && !/cerrado/i.test(prevTxt)) {
        const shifts = prevTxt.split(/\n|,|\by\b/i).map(s => s.trim()).filter(Boolean);
        for (const shift of shifts) {
          const segs = shift.split(/\s*[-–]\s*|\s+a\s+/i).map(s => s.trim());
          if (segs.length < 2) continue;
          const open = toMin(segs[0]);
          const close = toMin(segs[1]);
          if (open === null || close === null) continue;
          
          if (close < open && cur < close) {
             isCurrentlyOpen = true;
             let m = close - cur;
             if (m < minUntilClose) minUntilClose = m;
          }
        }
      }
    }

    if (isCurrentlyOpen) {
      if (minUntilClose <= 60) return { text: [`Cierra pronto (${minUntilClose}m)`, deliverySuffix], color: "#F59E0B" };
      return { text: ["Abierto ahora", deliverySuffix], color: "#16A34A" };
    } else {
      if (minUntilOpen <= 60) return { text: [`Abre pronto (${minUntilOpen}m)`, deliverySuffix], color: "#F59E0B" };
      
      // Find next open time
      let nextOpenStr = null;
      for (let i = 0; i < 7; i++) {
        const checkIdx = (currentDayIdx + i) % 7;
        const dayTxt = sch[daysOrder[checkIdx]];
        if (dayTxt && !/cerrado/i.test(dayTxt)) {
          const shifts2 = dayTxt.split(/\n|,|\by\b/i).map(s => s.trim()).filter(Boolean);
          for (const shift2 of shifts2) {
            const segs2 = shift2.split(/\s*[-–]\s*|\s+a\s+/i).map(s => s.trim());
            if (segs2.length < 2) continue;
            const open2 = toMin(segs2[0]);
            if (open2 !== null) {
              if (i === 0 && open2 <= cur) continue;
              
              const h12 = Math.floor(open2 / 60) % 12 || 12;
              const mStr = (open2 % 60).toString().padStart(2, '0');
              const ampm = Math.floor(open2 / 60) >= 12 ? 'pm' : 'am';
              const timeStr = `${h12}:${mStr}${ampm}`;
              const prepStr = h12 === 1 ? "la" : "las";
              
              if (i === 0) nextOpenStr = `abre hoy a ${prepStr} ${timeStr}`;
              else if (i === 1) nextOpenStr = `abre mañana a ${prepStr} ${timeStr}`;
              else {
                const dayNames = {dom:"el domingo", lun:"el lunes", mar:"el martes", mie:"el miércoles", jue:"el jueves", vie:"el viernes", sab:"el sábado"};
                nextOpenStr = `abre ${dayNames[daysOrder[checkIdx]]} a ${prepStr} ${timeStr}`;
              }
              break;
            }
          }
        }
        if (nextOpenStr) break;
      }
      if (nextOpenStr) return { text: [`Cerrado, ${nextOpenStr}`, deliverySuffix], color: "#DC2626" };
      
      return { text: ["Cerrado", deliverySuffix], color: "#DC2626" };
    }
  } catch { return { text: [(b.open ? "Abierto ahora" : "Cerrado"), deliverySuffix], color: b.open ? "#16A34A" : "#DC2626" }; }
}

export function createSlug(name) {
  if (!name) return "";
  return name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

// Código aleatorio corto y legible (sin 0/O/1/l/I) para enlaces secretos.
export function randomToken(length = 6) {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(length);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
  let out = "";
  for (let i = 0; i < length; i++) out += chars[bytes[i] % chars.length];
  return out;
}

export function getIdFromSlug(slugString) {
  if (!slugString) return null;
  const parts = slugString.split('_');
  return parts.length > 1 ? parts[parts.length - 1] : slugString;
}

export function cleanCityPrefix(slug, citySlug) {
  if (!slug || !citySlug) return slug;
  const prefix = citySlug + "-";
  return slug.startsWith(prefix) ? slug.substring(prefix.length) : slug;
}

// Nombre visible de una ciudad por su slug: nombre de la base si está,
// si no el slug capitalizado. Antes vivía en lib/nearbyEvents.js (junto
// al selector de eventos cercanos, eliminado en el PR de «sin eventos
// cerca»); HomeEvents lo sigue usando para el estado vacío.
export function cityDisplayName(slug, cities = []) {
  const found = (cities || []).find(c => c.slug === slug);
  if (found?.name) return found.name;
  if (!slug) return '';
  return slug.charAt(0).toUpperCase() + slug.slice(1).replace(/-/g, ' ');
}

// Parses menu_pdf_url which can be a legacy PDF string or a JSON array of image URLs
export function parseMenuUrls(val) {
  if (!val) return [];
  if (typeof val === "string" && val.startsWith("[")) {
    try {
      return JSON.parse(val);
    } catch(e) {
      return [];
    }
  }
  return [val];
}
export function getThumbUrl(url, w = 400, h = null, fit = "cover") {
  if (!url || typeof url !== "string") return url;
  
  // Bucketing de anchos para estandarizar cache y ahorrar transformaciones
  const bucketWidth = (width) => {
    if (!width) return 400;
    if (width <= 200) return 200;
    if (width <= 400) return 400;
    if (width <= 600) return 600;
    if (width <= 800) return 800;
    if (width <= 1000) return 1000;
    if (width <= 1200) return 1200;
    if (width <= 1600) return 1600;
    return 2400;
  };
  
  const targetW = bucketWidth(w);
  const aspect = (w && h) ? (h / w) : null;
  const targetH = aspect ? Math.round(targetW * aspect) : null;

  if (url.includes("res.cloudinary.com") && url.includes("/upload/")) {
    // Limpiamos transformaciones viejas para que no se acumulen
    let cleanUrl = url;
    const vMatch = url.match(/\/upload\/(?:[a-zA-Z0-9_,]+\/)*(v\d+\/.*)/);
    if (vMatch && vMatch[1]) {
       const base = url.split("/upload/")[0];
       cleanUrl = base + "/upload/" + vMatch[1];
    }
    
    let transform = targetH ? `c_fill,w_${targetW},h_${targetH},q_auto:eco,f_auto` : `c_limit,w_${targetW},q_auto:eco,f_auto`;
    if (fit === "contain" && targetH) {
       transform = `c_pad,w_${targetW},h_${targetH},q_auto:eco,f_auto`;
    }
    return cleanUrl.replace("/upload/", `/upload/${transform}/`);
  }
  
  if (url.includes("supabase.co") && url.includes("/object/public/")) {
    // TEMPORAL: Bypassing Bunny.net porque se acabaron los créditos
    const bunnyUrl = null; // import.meta.env.VITE_BUNNY_CDN_URL;
    if (bunnyUrl) {
      // Usar BunnyCDN si está configurado
      const pathParts = url.split('/public/');
      if (pathParts.length > 1) {
        const path = pathParts[1];
        let bunnyQuery = `?width=${targetW}&quality=75`; // Optimizado para velocidad
        if (targetH) {
          bunnyQuery += `&aspect_ratio=${w}:${h}`;
          if (fit === "cover") bunnyQuery += "&crop=true";
        }
        return `${bunnyUrl.replace(/\/$/, "")}/${path}${bunnyQuery}`;
      }
    }
    
    // Fallback a Supabase Render API
    const joinChar = url.includes("?") ? "&" : "?";
    let renderQuery = `width=${targetW}&quality=75&format=webp`; // Bajamos calidad a 75 para cargar más rápido
    if (targetH) renderQuery += `&height=${targetH}&resize=${fit}`;
    else renderQuery += `&resize=contain`;
    return url.replace("/object/public/", "/render/image/public/") + joinChar + renderQuery;
  }
  
  return url;
}

// Anchos de bucket de getThumbUrl (200/400/600/800/1000/1200/1600/2400): pasar solo
// estos valores para que el descriptor "Nw" del srcset sea exacto.
export const SRCSET_THUMB = Object.freeze([200, 400]);
export const SRCSET_CARD = Object.freeze([400, 800]);
export const SRCSET_BANNER = Object.freeze([400, 800, 1200]);

// srcset para una misma imagen en varios anchos, sin bajar la calidad
// visible: el navegador elige el candidato según el ancho en pantalla
// (sizes) y la densidad de píxeles. Medido en vivo (nov 2026, imágenes
// reales de Supabase): 400w WebP 15-25 KB, 800w WebP 43-57 KB, 1400w
// WebP 57-72 KB — servir 400w en vez de 800w ahorra ~50-65% por imagen.
// El candidato mayor nunca supera el ancho que ya se servía hoy, así que
// ningún dispositivo descarga más que antes; los teléfonos 1x descargan
// el candidato pequeño. hForMaxWidth es la altura del candidato mayor
// (se escala proporcionalmente para conservar el recorte). Devuelve
// undefined si no hay al menos 2 candidatos distintos (p. ej. URL
// externa que getThumbUrl no transforma), para no ensuciar el <img>.
export function getThumbSrcSet(url, widths, hForMaxWidth = null, fit = "cover") {
  if (!url || typeof url !== "string" || !Array.isArray(widths) || widths.length === 0) return undefined;
  const sorted = [...new Set(widths.filter((w) => Number.isFinite(w) && w > 0))].sort((a, b) => a - b);
  if (sorted.length === 0) return undefined;
  const maxW = sorted[sorted.length - 1];
  const byUrl = new Map();
  for (const w of sorted) {
    const h = hForMaxWidth ? Math.round((hForMaxWidth * w) / maxW) : null;
    const u = getThumbUrl(url, w, h, fit);
    if (!u) continue;
    // Si dos anchos caen en el mismo bucket, quédate con el descriptor mayor.
    byUrl.set(u, Math.max(byUrl.get(u) || 0, w));
  }
  if (byUrl.size < 2) return undefined;
  return [...byUrl.entries()].map(([u, w]) => `${u} ${w}w`).join(", ");
}

// crossOrigin para fotos CDN (13 dic 2026, opción A «que se quede la
// información»): un <img> sin crossOrigin pide la foto en modo
// no-cors y la respuesta llega opaca (status 0); la regla SW de
// imágenes solo guarda status 200 (guardar opacas envenenaba la hoja
// Compartir, que pide la misma URL con CORS — bug 7 dic 2026), así
// que las fotos se re-descargaban en cada visita (~1,5 MB medidos).
// Con crossOrigin="anonymous" la respuesta es CORS legible (200) y
// entra a la caché SW de 30 días. Solo se pide CORS a los orígenes
// que sí mandan Access-Control-Allow-Origin y que la regla SW ya
// cubre: Supabase Storage público (render/image y object/public) y
// Cloudinary — la hoja Compartir ya carga esas mismas URLs con CORS
// y funciona. Cualquier otro origen (foto externa pegada a mano, URL
// relativa, data:) devuelve undefined: el <img> va sin crossOrigin
// como siempre, porque pedir CORS a un origen sin ACAO ROMPE la
// foto en vez de cachearla.
const PHOTO_CORS_ORIGIN_RE = /^https:\/\/(?:[a-z0-9-]+\.supabase\.co\/storage\/v1\/(?:render\/image|object)\/public\/|res\.cloudinary\.com\/)/i;
export function photoCrossOrigin(url) {
  if (!url || typeof url !== 'string') return undefined;
  return PHOTO_CORS_ORIGIN_RE.test(url) ? 'anonymous' : undefined;
}

export const getCategoryDescription = (categoryId, categoryLabel, cityLabel) => {
  const city = (cityLabel || "tu ciudad").split(',')[0].trim();
  const label = categoryLabel ? categoryLabel.toLowerCase().trim() : (categoryId || "").toLowerCase().trim();
  const id = (categoryId || "").toLowerCase().trim();
  
  if (['restaurantes', 'restaurante'].includes(id)) {
    return `Deléitate con los mejores restaurantes en ${city}. Encuentra desde joyas locales hasta alta cocina con menús, horarios y reseñas.`;
  }
  if (['cafeterias', 'cafeterías', 'cafe', 'café', 'cafe-postres'].includes(id)) {
    return `Disfruta del mejor café de especialidad y repostería en ${city}. Espacios acogedores con buena vibra, ideales para platicar, leer o trabajar.`;
  }
  if (['antros y bares', 'antros-y-bares', 'bares', 'antros', 'vida-nocturna'].includes(id)) {
    return `Enciende tu noche con los mejores bares, cantinas y antros en ${city}. Descubre el mejor ambiente, coctelería y música para salir con amigos.`;
  }
  if (['foodies', 'gastronomia', 'gourmet'].includes(id)) {
    return `Descubre las experiencias gastronómicas más auténticas y virales de ${city}. Rincones únicos, propuestas de autor y sabores recomendados por la comunidad.`;
  }
  if (['unidad deportiva', 'unidad-deportiva', 'deportes', 'canchas'].includes(id)) {
    return `Mantente activo en las mejores unidades deportivas y canchas de ${city}. Espacios al aire libre e instalaciones para entrenar, jugar y convivir en familia.`;
  }
  if (['fitness', 'gimnasios', 'gimnasio', 'gym', 'padel', 'pádel'].includes(id)) {
    return `Supera tus metas en los mejores gimnasios, estudios de pádel, yoga y fitness en ${city}. Entrena con la mejor motivación y equipamiento de primera.`;
  }
  if (['hospedaje', 'hoteles', 'hotel', 'alojamiento'].includes(id)) {
    return `Encuentra la estancia perfecta en ${city}. Desde hoteles boutique con encanto hasta estancias confortables con todas las comodidades y excelentes ubicaciones.`;
  }
  if (['lugares', 'puntos-de-interes', 'puntos de interés', 'turismo', 'parques'].includes(id)) {
    return `Explora los rincones más emblemáticos, plazas históricas y atractivos naturales de ${city}. Guías, rutas y vistas imperdibles para disfrutar tu día.`;
  }
  if (['ocio', 'entretenimiento', 'diversion'].includes(id)) {
    return `Rompe la rutina con el mejor entretenimiento en ${city}. Cines, boliches, teatros y actividades llenas de diversión para toda la familia.`;
  }
  if (['snacks', 'postres', 'antojitos'].includes(id)) {
    return `Date un gusto con los antojitos, postres y snacks más ricos de ${city}. Nieves, botanas, crepas y delicias irresistibles para consentirte.`;
  }
  if (['servicios', 'servicios profesionales'].includes(id)) {
    return `Conecta con profesionales y servicios de confianza en ${city}. Soluciones expertas para tu hogar, vehículo, salud financiera y proyectos personales.`;
  }
  if (['playa', 'costa', 'playas'].includes(id)) {
    return `Siente la brisa marina en las playas más hermosas de la región. Clubes de playa, atardeceres dorados y gastronomía fresca frente al mar.`;
  }
  if (['salud', 'medicos', 'clinicas'].includes(id)) {
    return `Cuida tu bienestar con médicos especialistas, clínicas y centros de salud de confianza en ${city}. Atención profesional y horarios verificados.`;
  }
  if (['compras', 'tiendas', 'moda'].includes(id)) {
    return `Vete de compras por ${city}. Descubre plazas comerciales, boutiques locales y tiendas exclusivas para encontrar exactamente lo que buscas.`;
  }
  if (['hogar', 'muebles', 'decoracion'].includes(id)) {
    return `Transforma tus espacios con las mejores tiendas de muebles, decoración y artículos para el hogar en ${city}.`;
  }
  if (['tech', 'tecnologia', 'tecnología'].includes(id)) {
    return `Actualízate con las mejores tiendas de tecnología en ${city}. Dispositivos, accesorios y expertos en reparaciones a tu alcance.`;
  }
  if (['belleza', 'spas', 'barberias', 'salones'].includes(id)) {
    return `Consiéntete en los mejores salones, spas y barberías de ${city}. Descubre lugares increíbles para relajarte y cuidar tu estilo e imagen.`;
  }
  if (['educacion', 'educación', 'escuelas'].includes(id)) {
    return `Impulsa tu futuro y talento en las mejores escuelas y academias de ${city}. Instituciones ideales para tu aprendizaje y desarrollo.`;
  }
  if (['eventos', 'planes'].includes(id)) {
    return `Vive la ciudad al máximo con los mejores eventos en ${city}. Conciertos, obras de teatro, festivales y espectáculos para disfrutar en grande.`;
  }
  
  return `Descubre los mejores lugares de ${label} en ${city}. Encuentra ubicaciones, horarios, fotos y reseñas verificadas de la comunidad.`;
};

export function cleanShortAddress(addr) {
  if (!addr) return "";
  const parts = addr.split(",").map(p => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const first = parts[0];
    const second = parts[1].replace(/^(?:C\.?P\.?\s*)?\d{5}\s*/i, "").trim();
    if (second && !/^(?:Nay\.?|Nayarit|Jal\.?|Jalisco|CDMX|México|Mexico)$/i.test(second)) {
      return `${first}, ${second}`;
    }
    return first;
  }
  return parts[0] || addr;
}

export function haptic(pattern = "light") {
  if (typeof navigator !== "undefined" && navigator.vibrate) {
    if (pattern === "light") {
      navigator.vibrate(10); // Very subtle tap
    } else if (pattern === "medium") {
      navigator.vibrate(30);
    } else if (pattern === "heavy") {
      navigator.vibrate([40, 30, 40]);
    } else if (Array.isArray(pattern)) {
      navigator.vibrate(pattern);
    } else {
      navigator.vibrate(pattern);
    }
  }
}

export function levenshtein(a, b) {
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const matrix = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          Math.min(matrix[i][j - 1] + 1, matrix[i - 1][j] + 1) // insertion, deletion
        );
      }
      if (i > 1 && j > 1 && b[i - 1] === a[j - 2] && b[i - 2] === a[j - 1]) {
        matrix[i][j] = Math.min(matrix[i][j], matrix[i - 2][j - 2] + 1);
      }
    }
  }
  return matrix[b.length][a.length];
}

export function fuzzyMatch(query, text) {
  if (!query || !text) return false;
  const qStr = query.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const tStr = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  
  if (tStr.includes(qStr)) return true;
  
  const qWords = qStr.split(/\s+/).filter(Boolean);
  const tWords = tStr.split(/\s+/).filter(Boolean);
  
  if (qWords.length === 0) return true;

  for (const qw of qWords) {
    let matchFound = false;
    // Tolerancia a typos según la longitud: 1 error hasta 6 letras, 2 a
    // partir de 7. Con 2 errores en palabras cortas, "tacos" coincidía con
    // cualquier palabra común ("toros", "tonos", "cascos", "todos") y el
    // buscador devolvía eventos sin relación con la consulta.
    const maxDist = qw.length >= 7 ? 2 : 1;
    
    for (const tw of tWords) {
      if (tw.includes(qw)) {
        matchFound = true; break;
      }
      if (Math.abs(tw.length - qw.length) <= maxDist) {
        if (levenshtein(qw, tw) <= maxDist) {
          matchFound = true; break;
        }
      }
    }
    if (!matchFound) return false;
  }
  
  return true;
}

// Búsqueda local: coincidencia difusa (tolerancia a typos) solo en textos
// cortos (nombre, título, lugar, categoría) y coincidencia literal en
// textos largos (descripción). Un texto largo siempre contiene alguna
// palabra común a distancia 2 de la consulta ("todos", "años", "toros"
// ~ "tacos"), lo que devolvía resultados sin relación con lo buscado.
export function searchMatches(query, shortText, longText) {
  const norm = (v) => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return false;
  if (fuzzyMatch(words.join(' '), shortText)) return true;
  const long = norm(longText);
  return words.every((w) => long.includes(w));
}

export function calculateHaversineDistance(lat1, lon1, lat2, lon2) {
  if (!lat1 || !lon1 || !lat2 || !lon2) return 0;
  const toRad = x => (x * Math.PI) / 180;
  const R = 6371; // Earth radius in km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistance(km) {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

export const isNew = (created_at) => {
  if (!created_at) return false;
  const d = new Date(created_at);
  const diffDays = (new Date() - d) / (1000 * 60 * 60 * 24);
  return diffDays <= 30;
};

export const getDailyScore = (idStr, dailySeed) => {
  let hash = 0;
  const str = String(idStr || "") + "-" + dailySeed;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return hash;
};

export function estimateTravelTime(km) {
  // Assume ~25 km/h average city speed
  const hours = km / 25;
  const minutes = Math.round(hours * 60);
  return minutes;
}

export function formatDuration(minutes) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

/** Returns true if we should show the location modal */
export function shouldShowLocationModal() {
  if (localStorage.getItem("cg_coords")) return false;
  const seen = localStorage.getItem("cg_loc_prompt_seen");
  if (seen) return false;
  if (!navigator.geolocation) return false;
  return true;
}

export const getCityFilterEq = (city) => {
  const zone = METRO_ZONES[city];
  return zone ? `city_slug=in.(${zone.join(',')})` : `city_slug=eq.${city}`;
};
