// Los 7 urgentes de la auditoría de las demás secciones (1 dic 2026,
// Jonathan eligió «Los 7 urgentes»): E1 + E2 (Inicio), E-A + E-B
// (Mi Perfil), R1 (Eventos), E-A (aurora en /tours y /eventos) y E-B
// (artículos guardados en Mis Favoritos). E-B de Mi Perfil (fecha local)
// vive en `tu_mes_en_citymap.test.jsx`; aquí van los otros seis.
import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { whatsappLink, normalizeWhatsapp } from '../lib/utils.js';
import { eventsDateFilterOr } from '../lib/eventListing.js';
import ArticulosGuardados from '../components/favoritos/ArticulosGuardados.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

const T = {
  text: '#111', sub: '#666', bg: '#fff', white: '#fff', border: '#ddd',
  red: '#DC2626', gold: '#B8872A', green: '#000', greenL: '#F3F4F6',
  shadow: 'none', dark: false,
};

// t() de pruebas: devuelve el fallback con ${var} interpolado.
const t = (key, fallback, vars) => {
  let s = fallback ?? key;
  if (vars && typeof s === 'string') {
    s = s.replace(/\$\{(\w+)\}/g, (_, n) => (vars[n] ?? ''));
  }
  return s;
};

describe('E1 Inicio: «Explorar {cercana}» pasa por handleCitySelect', () => {
  it('el botón llama a onSelectCity con la ciudad cercana, no al setter crudo', () => {
    const src = read('../components/CityEmptyState.jsx');
    expect(src).toContain('onSelectCity?.(nearest)');
    expect(src).not.toContain('setActiveCity(nearest.slug)');
    expect(src).not.toContain('window.history.pushState');
  });

  it('HomeView (los dos avisos) y TripsView le pasan handleCitySelect del contexto', () => {
    const home = read('../views/HomeView.jsx');
    expect(home.match(/onSelectCity=\{ctx\.handleCitySelect\}/g)?.length).toBe(2);
    const trips = read('../components/TripsView.jsx');
    expect(trips).toContain('onSelectCity={ctx?.handleCitySelect}');
  });

  it('App expone handleCitySelect en el contexto (valor y dependencias del memo)', () => {
    const app = read('../App.jsx');
    expect(app.match(/detectCity, handleCitySelect, setShowCountryPicker/g)?.length).toBe(2);
  });
});

describe('E2 Inicio: el WhatsApp de la ficha lleva el 52', () => {
  it('whatsappLink antepone el 52 a 10 dígitos y no lo duplica si ya lo trae', () => {
    expect(whatsappLink('3326505110')).toBe('https://wa.me/523326505110');
    expect(whatsappLink('523326505110')).toBe('https://wa.me/523326505110');
    expect(whatsappLink('5213326505110')).toBe('https://wa.me/523326505110');
    expect(whatsappLink('33 2650-5110')).toBe('https://wa.me/523326505110');
    expect(whatsappLink('')).toBe('');
    expect(whatsappLink(null)).toBe('');
    expect(normalizeWhatsapp('523326505110')).toBe('3326505110');
  });

  it('goWhatsApp usa whatsappLink (el mismo helper del carrito y las tarjetas)', () => {
    const app = read('../App.jsx');
    expect(app).toContain('whatsappLink } from');
    expect(app).toContain('const url = whatsappLink(b.whatsapp || b.phone);');
    expect(app).toContain('if (url) window.open(url, "_blank");');
    expect(app).not.toContain('window.open(`https://wa.me/${(b.whatsapp');
  });
});

describe('E-A Mi Perfil: «Mi Identificador» se abre y su QR codifica la membresía', () => {
  const acc = () => read('../components/AccountView.jsx');

  it('hay una entrada de menú que abre el modal (antes setShowUserQR(true) no existía)', () => {
    expect(acc()).toContain('act: "mi_identificador"');
    expect(acc()).toContain('else if (act === "mi_identificador") openUserQR();');
    expect(acc()).toContain('const openUserQR = () => {');
  });

  it('el QR codifica el id de la membresía (loyalty_members.id), no el user.id de auth', () => {
    expect(acc()).toContain('`https://citymap.mx/scan/${qrSelectedEntry.member.id}`');
    expect(acc()).not.toContain('`https://citymap.mx/scan/${user.id}`');
    expect(acc()).not.toContain('https://api.qrserver.com/v1/create-qr-code');
  });

  it('las entradas vienen de la misma fuente que el carrusel (una por negocio)', () => {
    expect(acc()).toContain("import { loadLoyaltyEntries, getPrefetchedLoyaltyEntries } from '../lib/loyaltyMemberships.js';");
    expect(acc()).toContain('loadLoyaltyEntries(user)');
    expect(acc()).toContain('getPrefetchedLoyaltyEntries(user)');
  });

  it('con varias tarjetas se elige de qué negocio es el código; sin tarjetas el modal lo dice', () => {
    expect(acc()).toContain('qrEntries.length > 1');
    expect(acc()).toContain('setQrSelectedId(e.member.id)');
    expect(acc()).toContain('cuenta_qr_sin_tarjetas');
  });

  it('el QR se pinta en local con react-qr-code, igual que en la tarjeta de lealtad', () => {
    expect(acc()).toContain("import QRCode from 'react-qr-code';");
    expect(acc()).toContain('<QRCode value=');
  });
});

describe('R1 Eventos: «Más eventos» / «Próximos eventos» solo traen próximos de la ciudad activa', () => {
  it('eventsDateFilterOr pide solo próximos (con end_date o sin ella)', () => {
    expect(eventsDateFilterOr('2026-12-01')).toBe('or=(end_date.gte.2026-12-01,and(end_date.is.null,date.gte.2026-12-01))');
  });

  it('la ficha filtra por fecha y por la ciudad del evento (mismo filtro del resto de la lista)', () => {
    const src = read('../components/modals/EventDetailModal.jsx');
    expect(src).toContain('eventsDateFilterOr(todayLocal)');
    expect(src).toContain('getCityFilterOr(eventCity)');
    expect(src).toContain('or=(city_slug.eq.all,${getCityFilterOr(eventCity)})');
    expect(src).toContain('order=date.asc&limit=40');
    expect(src).not.toContain('&status=eq.approved&order=date.asc&limit=40');
  });

  it('la página de «no disponible» filtra por fecha y por la ciudad activa', () => {
    const src = read('../components/modals/EventNotFound.jsx');
    expect(src).toContain('eventsDateFilterOr(todayLocal)');
    expect(src).toContain('getCityFilterOr(effCity)');
    expect(src).toContain('order=date.asc&limit=40');
    expect(src).not.toContain('&status=eq.approved&order=date.asc&limit=40');
  });

  it('getCityFilterOr está exportado del store para reutilizarlo en los modales', () => {
    expect(read('../store/useDataStore.js')).toContain('export const getCityFilterOr');
  });
});

describe('E-A aurora: raíces transparentes en oscuro en /tours y /eventos', () => {
  it('/tours: raíz transparente en oscuro y cabecera sticky con el cristal de la barra global', () => {
    const src = read('../components/ToursView.jsx');
    expect(src).toContain(`background: dark ? "transparent" : T.bg, color: T.text`);
    expect(src).toContain('background: dark ? "rgba(6,11,20,0.45)" : T.glassBg');
    expect(src).not.toContain(`background: T.bg, color: T.text`);
    expect(src).not.toContain(`background: T.glassBg, backdropFilter: 'blur(24px) saturate(180%)'`);
  });

  it('/eventos: las dos bandas del encabezado son cristal en oscuro y T.bg en claro', () => {
    const src = read('../views/EventsView.jsx');
    expect(src.match(/background: dark \? "rgba\(6,11,20,0\.45\)" : T\.bg/g)?.length).toBe(2);
    expect(src.match(/backdropFilter: dark \? "blur\(24px\) saturate\(180%\)" : undefined/g)?.length).toBe(2);
    expect(src).not.toContain('background: T.bg,\n        borderBottom');
  });

  it('en claro nada cambia: las bandas siguen con T.bg y la raíz de /tours también', () => {
    const tours = read('../components/ToursView.jsx');
    expect(tours).toContain('dark ? "transparent" : T.bg');
    expect(tours).toContain('dark ? "rgba(6,11,20,0.45)" : T.glassBg');
    const events = read('../views/EventsView.jsx');
    expect(events).toContain('dark ? "rgba(6,11,20,0.45)" : T.bg');
  });
});

const EXPS = [
  { id: 'e1', title: 'Tour por el Centro', title_en: 'Downtown Tour', city_slug: 'guadalajara', activity_type: 'Tour', theme: 'cultura', gallery: ['https://example.com/a.jpg'] },
  { id: 'e2', title: 'Cata de café', city_slug: 'guadalajara', activity_type: 'Experiencia', theme: '', gallery: [] },
];

function renderArticulos(props = {}) {
  return renderToStaticMarkup(
    <ArticulosGuardados
      T={T} t={t} lang="es" articles={EXPS}
      onOpen={() => {}} onToggleSave={() => {}}
      {...props}
    />,
  );
}

describe('E-B Revista: artículos guardados en Mis Favoritos', () => {
  it('la sección lista los artículos guardados con foto, título y tipo', () => {
    const html = renderArticulos();
    expect(html).toContain('Artículos guardados');
    expect(html).toContain('Tour por el Centro');
    expect(html).toContain('Cata de café');
    expect(html).toContain('Tour');
    expect(html).toContain('https://example.com/a.jpg');
  });

  it('cada artículo trae su corazón para quitarlo de guardados', () => {
    const html = renderArticulos();
    expect(html).toContain('Quitar de guardados: Tour por el Centro');
    expect(html).toContain('Quitar de guardados: Cata de café');
  });

  it('sin artículos no se pinta nada', () => {
    expect(renderArticulos({ articles: [] })).toBe('');
  });

  it('FavsView resuelve los guardados (ciudad activa o por id, como lugares y eventos) y los pinta', () => {
    const src = read('../views/FavsView.jsx');
    expect(src).toContain('ArticulosGuardados');
    expect(src).toContain('FAV_EXP_SELECT');
    expect(src).toContain('extraExps');
    expect(src).toContain('savedExps');
    expect(src).toContain("fetchByIds('experiences', FAV_EXP_SELECT, missingExpIds, '&status=eq.approved')");
    expect(src).toContain('savedExpIds, setSavedExpIds');
  });

  it('un artículo guardado solo ya cuenta como favorito (no cae en «Aún no hay favoritos»)', () => {
    const src = read('../views/FavsView.jsx');
    expect(src).toContain('const hasFavs = allSavedBiz.length > 0 || savedEv.length > 0 || savedExps.length > 0;');
  });

  it('tocar un artículo lo abre con la misma URL que la tarjeta de Revista', () => {
    const src = read('../views/FavsView.jsx');
    expect(src).toContain('routerNavigate(`/revista/${exp.city_slug || activeCity}/${createSlug(exp.title)}`');
    expect(src).toContain('articleOrigin: true');
  });

  it('el corazón quita el artículo con la misma clave de localStorage que el resto de la app', () => {
    const src = read('../views/FavsView.jsx');
    expect(src).toContain('localStorage.setItem("cg_saved_exp", JSON.stringify(nw))');
  });
});
