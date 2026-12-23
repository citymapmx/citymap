import { CITY_TZ } from '../lib/constants.js';
import { create } from 'zustand';
import { saveThemePreference, saveThemeMode, isScheduledDark } from '../lib/theme.js';

// Slugs que nunca pueden ser la ciudad activa: rutas del sistema y
// códigos de país (mx, us, es, ca, ar, co, fr, gb, jp). Un código de país
// guardado o navegado como ciudad dejaba la ciudad fantasma «us»/«es»
// (20 nov 2026): el saludo decía «¡Linda noche! Us» y el muro salía
// vacío. Aquí se bloquea en el arranque y en cada cambio de ciudad.
const INVALID_CITY_SLUGS = new Set([
  "explorar", "explorer", "favoritos", "mapa", "admin", "mis-planes", "revista", "planes", "cuenta", 
  "eventos", "admin_notifs", "user_notifs", "about", "privacy", "terms", 
  "itinerarios", "experiencias", "manage", "stats", "itinerario", "plan", 
  "evento", "precios", "lealtad", "wallet", "scan", "menu", "reservar", "tours", "negocios", "herramientas", "mipanel", "panel", "login",
  "mx", "us", "es", "ca", "ar", "co", "fr", "gb", "jp"
]);

export const useUIStore = create((set) => ({
  eventReminder: null,
  setEventReminder: (eventReminder) => set({ eventReminder }),
  // Notificaciones sin leer (globito de /cuenta y punto de Mi Perfil).
  // Se carga al arrancar la app y se limpia al abrir la lista.
  unreadNotifCount: 0,
  setUnreadNotifCount: (n) => set({ unreadNotifCount: Math.max(0, n | 0) }),
  decUnreadNotifCount: () => set((s) => ({ unreadNotifCount: Math.max(0, (s.unreadNotifCount || 0) - 1) })),
  // Notificaciones de ADMIN sin ver (11 dic 2026, Jonathan: «no se
  // puso el punto rojo en las notificaciones y no me doy cuenta
  // hasta que me meto»). Cuenta los ítems de «Notificaciones de
  // Admin» más recientes que la última apertura de esa lista
  // (marca en localStorage, ver lib/adminNotifs.js). Enciende el
  // punto rojo de la fila «Notificaciones de Admin» y el de la
  // pestaña «Mi Perfil»; se limpia al abrir la lista.
  unreadAdminNotifCount: 0,
  setUnreadAdminNotifCount: (n) => set({ unreadAdminNotifCount: Math.max(0, n | 0) }),
  dark: false,
  themeMode: 'auto',
  setThemeMode: (themeMode) => set(state => {
    if (!['auto', 'light', 'dark'].includes(themeMode)) return state;
    saveThemeMode(themeMode);
    return { themeMode, dark: themeMode === 'auto' ? isScheduledDark(new Date(), CITY_TZ[state.activeCity]) : themeMode === 'dark' };
  }),
  setDark: (val) => set(s => {
    const dark = Boolean(typeof val === 'function' ? val(s.dark) : val);
    saveThemePreference(dark);
    return { dark, themeMode: dark ? 'dark' : 'light' };
  }),
  
  activeCity: (() => { 
    try { 
      const stored = localStorage.getItem("cg_city_slug") || ""; 
      if (stored && INVALID_CITY_SLUGS.has(stored.toLowerCase())) {
        localStorage.removeItem("cg_city_slug");
        return "";
      }
      return stored; 
    } catch { return ""; } 
  })(),
  setActiveCity: (activeCity, { persist = true } = {}) => {
    if (activeCity && INVALID_CITY_SLUGS.has(activeCity.toLowerCase())) {
      return;
    }
    // persist:false es solo para la ciudad por defecto del arranque: vive
    // en memoria para cargar datos, pero no se guarda como elección del
    // usuario, para que "/" no redirija en la primera visita.
    if (activeCity && persist) {
      localStorage.setItem("cg_city_slug", activeCity);
    }
    set({ activeCity });
  },
  
  lang: (() => {
    try {
      const saved = localStorage.getItem("cg_lang");
      if (saved) return saved;
      if (typeof window !== "undefined") {
        const isWorld = window.location.hostname.endsWith("citymap.world");
        if (isWorld) {
          const path = window.location.pathname;
          const segments = path.split('/').filter(Boolean);
          if (segments[0] === "us" || segments[0] === "ca") return "en";
        }
        const navLang = navigator.language || navigator.userLanguage;
        if (navLang && !navLang.startsWith("es")) return "en";
      }
    } catch (e) { console.error(e); }
    return "es";
  })(),
  setLang: (lang) => {
    try { localStorage.setItem("cg_lang", lang); } catch (e) { console.error(e); }
    set({ lang });
  },
  
  showCountryPicker: false,
  setShowCountryPicker: (val) => set(s => ({ showCountryPicker: typeof val === 'function' ? val(s.showCountryPicker) : val })),
  
  toast: null,
  toast$: (msg) => {
    set({ toast: msg });
    setTimeout(() => set({ toast: null }), 3000);
  },

  view: 'inicio',
  setView: (val) => set(s => ({ view: typeof val === 'function' ? val(s.view) : val })),

  lastView: 'inicio',
  setLastView: (val) => set(s => ({ lastView: typeof val === 'function' ? val(s.lastView) : val })),

  activeCat: 'explorar',
  setActiveCat: (val) => set(s => ({ activeCat: typeof val === 'function' ? val(s.activeCat) : val })),

  selected: null,
  setSelected: (val) => set(s => ({ selected: typeof val === 'function' ? val(s.selected) : val })),

  selectedExpSlug: null,
  setSelectedExpSlug: (val) => set(s => ({ selectedExpSlug: typeof val === 'function' ? val(s.selectedExpSlug) : val })),

  mapPin: null,
  openedFromMap: false,
  setOpenedFromMap: (val) => set({ openedFromMap: val }),
  setMapPin: (val) => set(s => ({ mapPin: typeof val === 'function' ? val(s.mapPin) : val })),

  mapFullScreen: false,
  setMapFullScreen: (val) => set(s => ({ mapFullScreen: typeof val === 'function' ? val(s.mapFullScreen) : val })),

  // Navegación guiada activa (30 nov 2026): vive aquí y no como
  // estado local de MapView porque App.jsx la necesita para ocultar
  // la píldora «Volver a mantenimiento», que a bottom: 84 tapaba el
  // botón Finalizar de la barra inferior. MapView la escribe al
  // iniciar/parar y al desmontar (para no dejarla encendida fuera
  // del mapa); App solo la lee.
  navActive: false,
  setNavActive: (val) => set(s => ({ navActive: typeof val === 'function' ? val(s.navActive) : val })),

  // Panel del negocio abierto (21 dic 2026, Jonathan): contador
  // porque puede montarse desde Mi Perfil, /mipanel o admin; App
  // oculta el FAB de administración global mientras esté abierto
  // y lo devuelve al cerrar. Nunca queda encendido fuera.
  ownerPanelOpen: 0,
  setOwnerPanelOpen: (delta) => set(s => ({
    ownerPanelOpen: Math.max(0, s.ownerPanelOpen + (Number(delta) || 0)),
  })),

  showAdmin: false,
  setShowAdmin: (val) => set(s => ({ showAdmin: typeof val === 'function' ? val(s.showAdmin) : val })),

  showItineraryModal: false,
  setShowItineraryModal: (val) => set(s => ({ showItineraryModal: typeof val === 'function' ? val(s.showItineraryModal) : val })),

  itineraryTargetBiz: null,
  setItineraryTargetBiz: (val) => set(s => ({ itineraryTargetBiz: typeof val === 'function' ? val(s.itineraryTargetBiz) : val })),

  showPlans: false,
  setShowPlans: (val) => set(s => ({ showPlans: typeof val === 'function' ? val(s.showPlans) : val })),

  claimBiz: null,
  setClaimBiz: (val) => set(s => ({ claimBiz: typeof val === 'function' ? val(s.claimBiz) : val })),

  showAddBiz: false,
  setShowAddBiz: (val) => set(s => ({ showAddBiz: typeof val === 'function' ? val(s.showAddBiz) : val })),

  showGallery: false,
  setShowGallery: (val) => set(s => ({ showGallery: typeof val === 'function' ? val(s.showGallery) : val })),

  showMenuGallery: false,
  setShowMenuGallery: (val) => set(s => ({ showMenuGallery: typeof val === 'function' ? val(s.showMenuGallery) : val })),

  showSchedule: false,
  setShowSchedule: (val) => set(s => ({ showSchedule: typeof val === 'function' ? val(s.showSchedule) : val })),

  showLocPicker: false,
  setShowLocPicker: (val) => set(s => ({ showLocPicker: typeof val === 'function' ? val(s.showLocPicker) : val })),

  selectedEvent: null,
  setSelectedEvent: (val) => set(s => ({ selectedEvent: typeof val === 'function' ? val(s.selectedEvent) : val })),

  // Página de «evento no disponible» (25 nov 2026): el enlace apunta a un
  // evento que ya no existe (borrado o slug erróneo). { slug, city } o null.
  eventNotFound: null,
  setEventNotFound: (val) => set(s => ({ eventNotFound: typeof val === 'function' ? val(s.eventNotFound) : val })),

  installPromptEvent: null,
  setInstallPromptEvent: (event) => set({ installPromptEvent: event }),

  ownerView: null,
  setOwnerView: (val) => set(s => ({ ownerView: typeof val === 'function' ? val(s.ownerView) : val }))
}));

