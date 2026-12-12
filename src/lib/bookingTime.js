// Hora de la ciudad del negocio para reservas: «hoy» y «ya pasó» se
// calculan en la zona de la ciudad, no en la del dispositivo (un
// cliente en otra zona veía días/horarios corridos). Y los horarios
// que cruzan medianoche se envuelven a 00:xx–04:xx: nunca «25:00».

export function cityDateParts(timeZone, now = Date.now()) {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || "America/Mexico_City",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false,
    }).formatToParts(new Date(now));
    const get = (type) => Number(parts.find((p) => p.type === type)?.value);
    const year = get("year"), month = get("month"), day = get("day");
    let hour = get("hour");
    if (hour === 24) hour = 0;
    const minute = get("minute");
    if (![year, month, day, hour, minute].every(Number.isFinite)) return null;
    return {
      date: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
      minutes: hour * 60 + minute,
    };
  } catch {
    return null;
  }
}

// Minutos desde medianoche (puede pasar de 1440) → "HH:MM" de reloj.
export function wrapSlotTime(minutes) {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

// "HH:MM" (posiblemente 24+/25:00 de datos viejos) → 12 h legible.
export function formatClock12(timeStr, lang = "es") {
  const [hRaw, mRaw] = String(timeStr || "").split(":");
  let h = parseInt(hRaw, 10);
  const m = String(parseInt(mRaw || "0", 10)).padStart(2, "0");
  if (!Number.isFinite(h)) return String(timeStr || "");
  h = ((h % 24) + 24) % 24;
  const ampm = h >= 12 ? (lang === "en" ? "PM" : "p.m.") : (lang === "en" ? "AM" : "a.m.");
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${m} ${ampm}`;
}
