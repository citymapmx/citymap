import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import EventShareCardTemplate from '../components/EventShareCardTemplate.jsx';
import {
  clampPhotoOffset,
  normalizePhotoOffset,
  coverObjectPosition,
  drawCoverImage,
} from '../lib/shareCard.js';
import {
  eventShareCardStyle,
  buildEventShareCardData,
  formatEventShareCardPriceAmount,
  eventShareCardFileName,
  eventShareCardDateShort,
  eventShareCardDateRange,
  eventShareCardTimeLabel,
  eventBarcodeBars,
  computeEventShareCardLayout,
  drawEventShareCardCanvas,
  EVENT_SHARE_CARD_FORMATS,
  EVENT_SHARE_CARD_FORMAT_LIST,
  EVENT_SHARE_CARD_LAYOUT,
  EVENT_SHARE_CARD_THEMES,
  EVENT_SHARE_CARD_THEME_LIST,
  EVENT_SHARE_CARD_THEME_COLORS,
  resolveEventShareCardTheme,
  SHARE_CARD_FORMATS,
} from '../lib/eventShareCard.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Tarjeta para compartir el EVENTO (PR #152): botón Compartir en el
// detalle del evento, hoja centrada Historia y Post, PNG dibujado en
// canvas — pero con los datos del evento.
// Versión imagen completa (10 dic 2026, Jonathan): solo el logotipo
// arriba, el póster COMPLETO sin recorte y el pie con la web + los
// botones de apps; el hueco que deja el póster se rellena con el mismo
// póster difuminado. Sin título, fecha, recinto, precio, píldora ni
// código de barras. buildEventShareCardData sigue calculando estilo y
// precio (los tests de datos siguen afirmándolo), pero el layout ya no
// los usa. Sin círculo de logo (eso es solo para negocios con plan
// de pago).

// Eventos reales de la base (167 en total, leídos de PostgREST el 10 nov
// 2026) como casos de prueba: un concierto con precio, una exposición
// sin foto ni hora, una feria de varios días y una conferencia con la
// categoría con espacio final.
const CONCIERTO = {
  title: 'CARLOS RIVERA - FIESTAS DE OCTUBRE',
  event_category: 'Concierto',
  date: '2026-11-02',
  end_date: null,
  time: '20:00',
  end_time: null,
  venue_name: 'Fiestas de octubre',
  city_slug: 'guadalajara',
  price: '1200',
  price_type: 'paid',
  img_url: 'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/carlos-rivera.jpg',
  slug: 'guadalajara-carlos-rivera-fiestas-de-octubre',
  description: 'Carlos Rivera en concierto en las Fiestas de Octubre de Guadalajara.',
};
const EXPOSICION = {
  title: 'Expo Tattoo Puerto Vallarta 2026',
  event_category: 'Exposición',
  date: '2026-11-21',
  end_date: '2026-11-22',
  time: null,
  end_time: null,
  venue_name: 'Auditorio SNTSS',
  city_slug: 'puerto-vallarta',
  price: '',
  price_type: 'paid',
  img_url: null,
  slug: 'puerto-vallarta-expo-tattoo-puerto-vallarta-2026',
  description: 'Exposición de tatuajes con artistas nacionales e internacionales.',
};
const FERIA = {
  title: 'FIL Guadalajara 2026 — 40 aniversario, Italia país invitado',
  event_category: 'Feria del libro',
  date: '2026-11-28',
  end_date: '2026-12-06',
  time: null,
  end_time: null,
  venue_name: 'Expo Guadalajara',
  city_slug: 'guadalajara',
  price: '30',
  price_type: 'paid',
  img_url: 'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/fil.jpg',
  slug: 'guadalajara-fil-guadalajara-2026',
  description: 'La feria del libro más grande en español.',
};
// El caso de la captura de Jonathan (PR #153): título largo de concierto
// SIN precio publicado (Teatro Diana, 13 nov 2026).
const ESLABON = {
  title: 'Eslabón Armado Amor Nocturno Tour en Guadalajara',
  event_category: 'Concierto',
  date: '2026-11-13',
  end_date: null,
  time: '21:00',
  end_time: null,
  venue_name: 'Teatro Diana',
  city_slug: 'guadalajara',
  price: '',
  price_type: 'paid',
  img_url: 'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/eslabon-armado.jpg',
  slug: 'guadalajara-eslabon-armado-amor-nocturno-tour-en-guadalajara',
  description: 'Eslabón Armado en concierto en el Teatro Diana.',
};

describe('tarjeta para compartir el evento: estilo por tipo', () => {
  it('concierto → festival (también con espacio final y navideño)', () => {
    expect(eventShareCardStyle({ event_category: 'Concierto' })).toBe('festival');
    expect(eventShareCardStyle({ event_category: 'Concierto ' })).toBe('festival');
    expect(eventShareCardStyle({ event_category: 'Concierto navideño' })).toBe('festival');
    expect(eventShareCardStyle({ event_category: 'Concierto gratuito' })).toBe('festival');
  });

  it('feria → boleto; festival (el evento) → festival', () => {
    expect(eventShareCardStyle({ event_category: 'Feria del libro' })).toBe('boleto');
    expect(eventShareCardStyle({ event_category: 'Festival' })).toBe('festival');
    expect(eventShareCardStyle({ event_category: 'Festival de tequila' })).toBe('festival');
  });

  it('cata, cocina, gastronomía y experiencia → experiencias', () => {
    expect(eventShareCardStyle({ event_category: 'Gastronomía' })).toBe('experiencias');
    expect(eventShareCardStyle({ event_category: 'Experiencia' })).toBe('experiencias');
    expect(eventShareCardStyle({ event_category: 'Cata de vinos' })).toBe('experiencias');
    expect(eventShareCardStyle({ event_category: 'Clase de cocina' })).toBe('experiencias');
    expect(eventShareCardStyle({ event_category: 'Taller de cocina' })).toBe('experiencias');
  });

  it('mercado, conferencia, congreso y taller local → agenda', () => {
    expect(eventShareCardStyle({ event_category: 'Mercado' })).toBe('agenda');
    expect(eventShareCardStyle({ event_category: 'Conferencia ' })).toBe('agenda');
    expect(eventShareCardStyle({ event_category: 'Congreso / Turismo de aventura' })).toBe('agenda');
    expect(eventShareCardStyle({ event_category: 'Taller' })).toBe('agenda');
  });

  it('exposición, cultural y el resto → editorial (por defecto)', () => {
    expect(eventShareCardStyle({ event_category: 'Exposición' })).toBe('editorial');
    expect(eventShareCardStyle({ event_category: 'Danza / Ballet' })).toBe('editorial');
    expect(eventShareCardStyle({ event_category: 'Obra de teatro' })).toBe('editorial');
    expect(eventShareCardStyle({ event_category: '' })).toBe('editorial');
    expect(eventShareCardStyle({})).toBe('editorial');
  });
});

describe('tarjeta para compartir el evento: datos reales', () => {
  it('concierto: estilo festival, precio mínimo real, fecha y hora en 12 h', () => {
    const d = buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' });
    expect(d.style).toBe('festival');
    expect(d.title).toBe('CARLOS RIVERA - FIESTAS DE OCTUBRE');
    expect(d.photoUrl).toContain('carlos-rivera.jpg');
    expect(d.priceText).toBe('Boletos desde $1200 MXN');
    expect(d.priceKind).toBe('paid');
    expect(d.dateText).toBe('Lun, 2 Nov');
    expect(d.timeText).toBe('8:00 p. m.');
    expect(d.infoLines).toEqual([
      '📅 Lun, 2 Nov · 8:00 p. m.',
      '📍 Fiestas de octubre · Guadalajara',
    ]);
    // La URL que se comparte es la del detalle, /evento/:ciudad/:slug-corto.
    expect(d.shareUrl).toBe(
      'https://citymap.mx/evento/guadalajara/carlos-rivera-fiestas-de-octubre',
    );
    expect(eventShareCardFileName(CONCIERTO)).toBe(
      'citymap-evento-carlos-rivera-fiestas-de-octubre.png',
    );
  });

  it('evento en euros (TAEMIN en Madrid, 21 nov 2026): la tarjeta dice EUR', () => {
    const d = buildEventShareCardData(
      {
        ...CONCIERTO,
        title: 'TAEMIN – WORLD TOUR [LIMINAL]',
        price: '65.00',
        price_type: 'desde',
        currency: 'EUR',
        city_slug: 'madrid',
      },
      { cityName: 'Madrid' },
    );
    expect(d.priceText).toBe('Boletos desde $65.00 EUR');
    expect(d.priceKind).toBe('paid');
  });

  it('gratis → «Entrada gratuita»; sin precio publicado → «Precio no publicado» (R2, UX 26 nov 2026)', () => {
    const free = buildEventShareCardData(
      { ...CONCIERTO, price: '0', price_type: 'gratis' },
      { cityName: 'Guadalajara' },
    );
    expect(free.priceText).toBe('Entrada gratuita');
    expect(free.priceKind).toBe('free');
    // Sin precio se dice: «sin precio» no es «gratis» (R2 reemplaza
    // la regla de PR #153, que no mencionaba nada).
    const unknown = buildEventShareCardData(EXPOSICION, {
      cityName: 'Puerto Vallarta',
    });
    expect(unknown.priceText).toBe('Precio no publicado');
    expect(unknown.priceKind).toBe('none');
  });

  it('exposición sin foto ni hora: editorial, sin foto y sin inventar nada', () => {
    const d = buildEventShareCardData(EXPOSICION, { cityName: 'Puerto Vallarta' });
    expect(d.style).toBe('editorial');
    expect(d.photoUrl).toBeNull();
    expect(d.dateText).toBe('Sáb, 21 Nov');
    expect(d.timeText).toBe('');
    expect(d.infoLines).toEqual(['📅 Sáb, 21 Nov', '📍 Auditorio SNTSS · Puerto Vallarta']);
    expect(d.subtitle).toContain('Exposición de tatuajes');
  });

  it('la línea de lugar muestra la ciudad junto al recinto, como las tarjetas de tours (22 nov 2026)', () => {
    // Recinto + ciudad: los dos.
    const conRecinto = buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' });
    expect(conRecinto.infoLines).toContain('📍 Fiestas de octubre · Guadalajara');
    // Sin recinto: solo la ciudad.
    const sinRecinto = buildEventShareCardData(
      { ...CONCIERTO, venue_name: '' },
      { cityName: 'Guadalajara' },
    );
    expect(sinRecinto.infoLines).toContain('📍 Guadalajara');
    // Sin ciudad: solo el recinto.
    const sinCiudad = buildEventShareCardData(CONCIERTO, { cityName: '' });
    expect(sinCiudad.infoLines).toContain('📍 Fiestas de octubre');
    // Sin ninguno: no hay línea de lugar.
    const sinLugar = buildEventShareCardData(
      { ...CONCIERTO, venue_name: '' },
      { cityName: '' },
    );
    expect(sinLugar.infoLines).toEqual(['📅 Lun, 2 Nov · 8:00 p. m.']);
  });

  it('precio con un solo decimal se completa a dos ($73.1 → $73.10); el resto tal cual (22 nov 2026)', () => {
    expect(formatEventShareCardPriceAmount('$73.1 USD')).toBe('$73.10 USD');
    expect(formatEventShareCardPriceAmount('$1,091.5 MXN')).toBe('$1,091.50 MXN');
    expect(formatEventShareCardPriceAmount('$1,091 MXN')).toBe('$1,091 MXN');
    expect(formatEventShareCardPriceAmount('$65.00 EUR')).toBe('$65.00 EUR');
    expect(formatEventShareCardPriceAmount(null)).toBe('');
    const d = buildEventShareCardData(
      { ...CONCIERTO, price: '1091.5', price_type: 'paid' },
      { cityName: 'Guadalajara' },
    );
    expect(d.priceText).toBe('Boletos desde $1091.50 MXN');
  });

  it('feria: rango de fechas «28 Nov – 6 Dic» y precio desde $30', () => {
    const d = buildEventShareCardData(FERIA, { cityName: 'Guadalajara' });
    expect(d.style).toBe('boleto');
    expect(d.dateRangeText).toBe('28 Nov – 6 Dic');
    expect(d.priceText).toBe('Boletos desde $30 MXN');
    expect(eventShareCardDateShort('2026-11-28')).toBe('Sáb, 28 Nov');
    expect(eventShareCardDateRange(FERIA)).toBe('28 Nov – 6 Dic');
    expect(eventShareCardDateRange(CONCIERTO)).toBe('Lun, 2 Nov');
  });

  it('horas en 12 h, como el detalle (nunca 24 h)', () => {
    expect(eventShareCardTimeLabel('20:00')).toBe('8:00 p. m.');
    expect(eventShareCardTimeLabel('09:30')).toBe('9:30 a. m.');
    expect(eventShareCardTimeLabel('12:00')).toBe('12:00 p. m.');
    expect(eventShareCardTimeLabel('00:30')).toBe('12:30 a. m.');
    expect(eventShareCardTimeLabel(null)).toBe('');
    expect(eventShareCardTimeLabel('')).toBe('');
  });

  it('el código de barras es determinista para el mismo evento', () => {
    const a = eventBarcodeBars('guadalajara-fil-guadalajara-2026', 800);
    const b = eventBarcodeBars('guadalajara-fil-guadalajara-2026', 800);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(10);
    const c = eventBarcodeBars('guadalajara-otro-evento', 800);
    expect(c).not.toEqual(a);
  });
});

describe('tarjeta para compartir el evento: versión imagen completa (10 dic 2026)', () => {
  const CASES = [
    CONCIERTO, // festival
    EXPOSICION, // editorial
    FERIA, // boleto
    { ...CONCIERTO, event_category: 'Gastronomía', price: '' }, // experiencias
    { ...CONCIERTO, event_category: 'Conferencia ' }, // agenda
  ];

  it('la foto va del logo al pie: sin chip, título, subtítulo, información, píldora ni código de barras', () => {
    for (const format of [EVENT_SHARE_CARD_FORMATS.story, EVENT_SHARE_CARD_FORMATS.post]) {
      for (const ev of CASES) {
        const d = buildEventShareCardData(ev, { cityName: 'Guadalajara' });
        const geo = computeEventShareCardLayout(d, format);
        expect(geo.chip).toBeNull();
        expect(geo.title).toBeNull();
        expect(geo.subtitle).toBeNull();
        expect(geo.info).toEqual([]);
        expect(geo.pill).toBeNull();
        expect(geo.barcode).toBeNull();
        // El estilo por tipo se sigue calculando, pero ya no afecta
        // al diseño: los 5 estilos dan la misma geometría.
        expect(geo.style).toBe(d.style);
      }
    }
  });

  it('la foto ocupa todo el espacio entre el logo y el pie, sin hueco ni desbordamiento', () => {
    for (const format of [EVENT_SHARE_CARD_FORMATS.story, EVENT_SHARE_CARD_FORMATS.post]) {
      for (const ev of CASES) {
        const d = buildEventShareCardData(ev, { cityName: 'Guadalajara' });
        const geo = computeEventShareCardLayout(d, format);
        const L = geo.L;
        expect(geo.photo.y).toBe(L.pad + L.logoH + L.logoGap);
        expect(geo.photo.h).toBe(
          geo.height - L.pad * 2 - (L.logoH + L.logoGap) - (L.footGap + L.footSize),
        );
        // Entre el fin de la foto y el pie hay exactamente footGap.
        expect(geo.height - L.pad - L.footSize - (geo.photo.y + geo.photo.h)).toBe(L.footGap);
        // firstGap queda definido para el pie.
        expect(geo.firstGap).toBe(L.footGap);
        expect(geo.footer.y).toBe(geo.height - L.pad - L.footSize / 2);
      }
    }
    // Valores exactos: Historia 1616 px de foto, Post 1110 px.
    const story = computeEventShareCardLayout(
      buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' }),
      EVENT_SHARE_CARD_FORMATS.story,
    );
    expect(story.photo.h).toBe(1616);
    const post = computeEventShareCardLayout(
      buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' }),
      EVENT_SHARE_CARD_FORMATS.post,
    );
    expect(post.photo.h).toBe(1110);
  });

  it('el pie no cambia: sigue la fila web + App Store + Google Play', () => {
    for (const format of [EVENT_SHARE_CARD_FORMATS.story, EVENT_SHARE_CARD_FORMATS.post]) {
      const d = buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' });
      const geo = computeEventShareCardLayout(d, format);
      expect(geo.footerRow.web.text).toBe('🌐 www.citymap.mx');
      expect(geo.footerRow.appStore).toBeDefined();
      expect(geo.footerRow.googlePlay).toBeDefined();
    }
  });

  it('sin precio tampoco hay píldora ni texto de precio en la geometría', () => {
    for (const format of [EVENT_SHARE_CARD_FORMATS.story, EVENT_SHARE_CARD_FORMATS.post]) {
      for (const ev of [EXPOSICION, ESLABON]) {
        const geo = computeEventShareCardLayout(
          buildEventShareCardData(ev, { cityName: 'Guadalajara' }),
          format,
        );
        expect(geo.pill).toBeNull();
      }
    }
  });
});

describe('tarjeta para compartir el evento: la plantilla se renderiza (vista previa real)', () => {
  it('festival: solo logo, foto completa con capa difuminada y pie — sin título, fecha, recinto ni precio', () => {
    const d = buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' });
    const html = renderToStaticMarkup(
      <EventShareCardTemplate data={d} format={EVENT_SHARE_CARD_FORMATS.story} />,
    );
    expect(html).toContain('/logo-brand.png');
    // La capa nítida es el póster completo (contain) y la difuminada
    // es el mismo póster en cover ampliado con blur.
    expect(html).toContain('object-fit:contain');
    expect(html).toContain('object-fit:cover');
    expect(html).toContain('blur(26px)');
    expect(html).toContain('transform:scale(1.25)');
    // Pie con las 3 opciones en una fila (22 nov 2026).
    expect(html).toContain('🌐 www.citymap.mx');
    expect(html).toContain('/badges/app-store.svg');
    expect(html).toContain('/badges/google-play.svg');
    // Nada de texto encima ni debajo del póster: el póster ya lo trae.
    expect(html).not.toContain('CARLOS RIVERA');
    expect(html).not.toContain('Boletos desde');
    expect(html).not.toContain('Lun, 2 Nov');
    expect(html).not.toContain('Fiestas de octubre');
    expect(html).not.toContain('Precio no publicado');
  });

  it('sin foto: sale el bloque con la inicial, no una imagen rota', () => {
    const d = buildEventShareCardData(EXPOSICION, { cityName: 'Puerto Vallarta' });
    const html = renderToStaticMarkup(
      <EventShareCardTemplate data={d} format={EVENT_SHARE_CARD_FORMATS.story} />,
    );
    expect(html).toContain('>E</span>');
    expect(html).not.toContain('<img src=""');
    expect(html).not.toContain('Expo Tattoo');
    expect(html).toContain('🌐 www.citymap.mx');
  });

  it('en Post tampoco hay descripción ni categoría en la plantilla', () => {
    const d = buildEventShareCardData(EXPOSICION, { cityName: 'Puerto Vallarta' });
    expect(d.subtitle).toContain('Exposición de tatuajes');
    const postHtml = renderToStaticMarkup(
      <EventShareCardTemplate data={d} format={EVENT_SHARE_CARD_FORMATS.post} />,
    );
    expect(postHtml).not.toContain('Exposición de tatuajes');
    expect(postHtml).not.toContain('EXPOSICIÓN');
    const storyHtml = renderToStaticMarkup(
      <EventShareCardTemplate data={d} format={EVENT_SHARE_CARD_FORMATS.story} />,
    );
    expect(storyHtml).not.toContain('Exposición de tatuajes');
    expect(storyHtml).not.toContain('EXPOSICIÓN');
  });

  it('sin precio la plantilla no pinta ningún texto de precio', () => {
    for (const format of [EVENT_SHARE_CARD_FORMATS.story, EVENT_SHARE_CARD_FORMATS.post]) {
      for (const ev of [EXPOSICION, ESLABON]) {
        const d = buildEventShareCardData(ev, { cityName: 'Guadalajara' });
        const html = renderToStaticMarkup(
          <EventShareCardTemplate data={d} format={format} />,
        );
        expect(html).not.toContain('Precio no publicado');
        expect(html).not.toContain('Precio mínimo');
        expect(html).not.toContain('Boletos desde');
        expect(html).not.toContain('Entrada gratuita');
      }
    }
  });
});

describe('tarjeta para compartir el evento: el canvas dibuja la imagen completa', () => {
  // Sin DOM en vitest: se inyecta un document mínimo con un canvas
  // falso cuyo contexto registra cada llamada.
  function mockCanvas() {
    const calls = [];
    const gradient = { addColorStop: (...a) => calls.push(['addColorStop', ...a]) };
    const ctx = new Proxy(
      {},
      {
        get(_t, prop) {
          if (prop === 'createLinearGradient') return () => gradient;
          if (prop === 'measureText') return () => ({ width: 100 });
          if (typeof prop === 'string') {
            return (...args) => {
              calls.push([prop, ...args]);
            };
          }
          return undefined;
        },
        set(_t, prop, value) {
          calls.push(['set', prop, value]);
          return true;
        },
      },
    );
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ctx,
    };
    return { canvas, ctx, calls };
  }

  function drawWithMock(data, format, photo) {
    const { canvas, calls } = mockCanvas();
    const prevDocument = globalThis.document;
    globalThis.document = { createElement: () => canvas };
    try {
      const out = drawEventShareCardCanvas(data, format, {
        photo: photo === undefined ? { naturalWidth: 800, naturalHeight: 1000 } : photo,
        logoWhite: { naturalWidth: 400, naturalHeight: 120 },
        logoDark: { naturalWidth: 400, naturalHeight: 120 },
        appStore: null,
        googlePlay: null,
      });
      return { out, calls };
    } finally {
      if (prevDocument === undefined) delete globalThis.document;
      else globalThis.document = prevDocument;
    }
  }

  it('con foto: capa difuminada en cover ampliado + velo + póster contenido, sin texto del evento', () => {
    const d = buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' });
    const { out, calls } = drawWithMock(d, EVENT_SHARE_CARD_FORMATS.story);
    expect(out.width).toBe(1080);
    expect(out.height).toBe(1920);
    // El filtro de la capa difuminada lleva los valores aprobados.
    const filterSets = calls.filter(([k, p, v]) => k === 'set' && p === 'filter');
    expect(filterSets.length).toBe(1);
    expect(filterSets[0][2]).toContain('blur(26px)');
    expect(filterSets[0][2]).toContain('saturate(1.3)');
    expect(filterSets[0][2]).toContain('brightness(0.62)');
    // Dos dibujos de la foto: el cover ampliado 1.25× (difuminado) y
    // el contain centrado (nítido). Foto 800×1000 en el marco
    // 952×1616 (x 64, y 152): el contain queda en 952×1190 centrado.
    const draws = calls.filter(([k]) => k === 'drawImage');
    const photo = { naturalWidth: 800, naturalHeight: 1000 };
    const blurred = draws.find((c) => c[8] === 1190 && c[9] === 2020);
    expect(blurred).toBeDefined();
    expect(blurred[1]).toEqual(photo);
    const sharp = draws.find((c) => c[2] === 64 && c[3] === 365 && c[4] === 952 && c[5] === 1190);
    expect(sharp).toBeDefined();
    expect(sharp[1]).toEqual(photo);
    // El velo oscuro va entre las dos capas.
    const veilFills = calls.filter(
      ([k, _p, v]) => k === 'set' && v === 'rgba(8,8,10,0.18)',
    );
    expect(veilFills.length).toBe(1);
    // Ningún texto del evento (título, precio, fecha, recinto).
    const texts = calls.filter(([k]) => k === 'fillText').map((c) => c[1]);
    expect(texts.join(' ')).not.toContain('CARLOS RIVERA');
    expect(texts.join(' ')).not.toContain('Boletos desde');
    expect(texts.join(' ')).not.toContain('Lun, 2 Nov');
  });

  it('en Clara el blur lleva brightness 1.55 y el velo es claro', () => {
    const d = buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' });
    const { calls } = drawWithMock(
      { ...d, theme: 'clara' },
      EVENT_SHARE_CARD_FORMATS.story,
    );
    const filterSets = calls.filter(([k, p, v]) => k === 'set' && p === 'filter');
    expect(filterSets[0][2]).toContain('blur(26px)');
    expect(filterSets[0][2]).toContain('saturate(1.15)');
    expect(filterSets[0][2]).toContain('brightness(1.55)');
    const veilFills = calls.filter(
      ([k, _p, v]) => k === 'set' && v === 'rgba(255,255,255,0.22)',
    );
    expect(veilFills.length).toBe(1);
  });

  it('sin foto: sale el bloque con la inicial, no una imagen rota', () => {
    const d = buildEventShareCardData(EXPOSICION, { cityName: 'Puerto Vallarta' });
    const { calls } = drawWithMock(d, EVENT_SHARE_CARD_FORMATS.story, null);
    const texts = calls.filter(([k]) => k === 'fillText').map((c) => c[1]);
    expect(texts).toContain('E');
    expect(texts.join(' ')).not.toContain('Expo Tattoo');
  });
});

describe('tarjeta para compartir el evento: cableado', () => {
  const lib = read('../lib/eventShareCard.js');
  const template = read('../components/EventShareCardTemplate.jsx');
  const sheet = read('../components/EventShareCardSheet.jsx');
  const modal = read('../components/modals/EventDetailModal.jsx');

  it('el botón Compartir del detalle abre la hoja de la tarjeta', () => {
    expect(modal).toContain(
      "const EventShareCardSheet = lazy(() => import('../EventShareCardSheet.jsx'))",
    );
    expect(modal).toContain('const [showShareCard, setShowShareCard] = useState(false)');
    // Los botones de compartir abren la hoja en vez de compartir solo
    // el enlace (eso queda dentro): 2 en el modal (héroe y evento
    // pasado) + 1 en la barra fija de boletos (mejora 3, 11 nov 2026:
    // onShare junto a boletos, en EventTicketBar, una sola vez como
    // hija directa del wrapper del modal).
    expect(modal.match(/setShowShareCard\(true\)/g)?.length).toBe(3);
    expect(modal).toContain('<EventShareCardSheet event={evLocalized}');
    expect(modal).toContain('onShareLink={() => shareEvent()}');
    // shareEvent sigue existiendo para el «Compartir enlace».
    expect(modal).toContain('navigator.share');
    expect(modal).toContain('eventUrl(ev, window.location.origin)');
  });

  it('la hoja es la misma centrada de los negocios, con Historia y Post y selector de tema', () => {
    // La hoja lista los dos formatos (Historia/Post) y los dos temas
    // (Oscura/Clara) como botones.
    expect(sheet).toContain('EVENT_SHARE_CARD_FORMAT_LIST');
    expect(sheet).toContain('Post IG');
    expect(sheet).toContain('formatId');
    expect(sheet).toContain('EVENT_SHARE_CARD_THEME_LIST.map');
    expect(sheet).toContain('Oscura');
    expect(sheet).toContain('Clara');
    expect(sheet).toContain('Fondo oscuro');
    expect(sheet).toContain('Fondo claro');
    expect(sheet).toContain('EVENT_SHARE_CARD_FORMAT_LIST.find((f) => f.id === formatId)');
    expect(sheet).toContain('Compartir imagen');
    expect(sheet).toContain('Compartir enlace');
    expect(sheet).toContain("e?.name === 'AbortError'");
    expect(sheet).toContain('buildEventShareCardData(event, { cityName })');
    expect(sheet).toContain('exportEventShareCardPng(dataToExport, format)');
    expect(sheet).toContain('eventShareCardFileName(event, format)');
    expect(sheet).toContain('La foto no se pudo cargar');
    // Tarjeta centrada con las 4 esquinas redondeadas (PR #147).
    expect(sheet).toContain("alignItems: 'center'");
    expect(sheet).toContain('borderRadius: 24,');
    expect(sheet).toContain("width: 'calc(100vw - 32px)'");
    expect(sheet).toContain('maxWidth: 460');
    expect(sheet).toContain("maxHeight: '92dvh'");
    expect(sheet).toContain('className="scale-in-center"');
    expect(sheet).not.toContain("position: 'sticky'");
    expect(sheet).not.toContain('Publicar en Instagram');
    const m = sheet.match(/const PREVIEW_W = (\d+)/);
    expect(m).not.toBeNull();
    expect(Number(m[1])).toBeLessThanOrEqual(220);
  });

  it('la hoja ya no arrastra la foto: con la imagen completa no hay nada que reposicionar (10 dic 2026)', () => {
    expect(sheet).not.toContain('photoOffset');
    expect(sheet).not.toContain('setPhotoOffset');
    expect(sheet).not.toContain('onPointerDown');
    expect(sheet).not.toContain('onPointerMove');
    expect(sheet).not.toContain('onPointerUp');
    expect(sheet).not.toContain('setPointerCapture');
    expect(sheet).not.toContain('Arrastra la foto');
    expect(sheet).not.toContain('Centrar foto');
    expect(sheet).not.toContain('clampPhotoOffset');
    expect(sheet).not.toContain('isDragging');
    expect(sheet).not.toContain('computeEventShareCardLayout');
    expect(sheet).toContain('theme: themeId');
  });

  it('la plantilla lleva el logo oficial, la foto completa con su capa difuminada y el pie', () => {
    expect(template).toContain('src="/logo-brand.png"');
    // En Oscura el logo va en blanco (brightness(0) invert(1)); en
    // Clara va en negro (brightness(0)) — ver el bloque de Clara abajo.
    expect(template).toContain('brightness(0) invert(1)');
    // La foto completa: capa nítida en contain y capa difuminada en
    // cover ampliada con blur (valores del ejemplo aprobado).
    expect(template).toContain("objectFit: 'contain'");
    expect(template).toContain("objectFit: 'cover'");
    expect(template).toContain('blur(26px)');
    expect(template).toContain("transform: 'scale(1.25)'");
    expect(template).not.toContain('coverObjectPosition');
    expect(template).not.toContain('objectPosition');
    expect(template).not.toContain('photoOffset');
    // El pie con las 3 opciones en una fila (22 nov 2026): la píldora
    // web + los badges de App Store y Google Play.
    expect(template).toContain('ShareCardFooterRow');
    expect(template).toContain('layout.footerRow');
    expect(template).not.toContain('Descúbrelo en');
    expect(template).toContain('crossOrigin="anonymous"');
    expect(template).toContain('{photoSrc ? (');
    expect(template).toContain('computeEventShareCardLayout');
    expect(template).toContain('minHeight: L.photoMinH');
    expect(template).toContain('flex: 1');
    // Sin círculo de logo del negocio: eso es solo para negocios.
    expect(template).not.toContain('bizLogo');
    expect(template).not.toContain('logo circular');
  });

  it('la imagen se genera dibujando en canvas, nunca en blanco', () => {
    // PR #143: html-to-image sobre el nodo fuera de pantalla devolvía
    // un PNG 100% transparente. La tarjeta de eventos nace ya en
    // canvas 2D, con el mismo guarda anti-blanco de los negocios.
    expect(lib).toContain("getContext('2d')");
    expect(lib).toContain('canvas.toBlob');
    expect(lib).toContain('assertCanvasNotBlank');
    expect(lib).not.toContain("import('html-to-image')");
    expect(lib).toContain('loadShareCardPhoto');
    expect(lib).toContain('loadShareCardLogoWhite');
    expect(lib).toContain('drawCoverImage');
    expect(lib).toContain('drawContainImage');
    expect(lib).toContain("ctx.filter = palette.logoWhite");
    expect(lib).toContain('blur(26px)');
    expect(sheet).not.toContain('left: -10000');
    // La vista previa y el PNG comparten UNA geometría.
    expect(lib).toContain('EVENT_SHARE_CARD_LAYOUT');
    expect(lib).toContain('computeEventShareCardLayout');
    expect(template).toContain('computeEventShareCardLayout');
  });
});

describe('tarjeta para compartir el evento: pie con las 3 opciones (22 nov 2026)', () => {
  const lib = read('../lib/eventShareCard.js');
  const template = read('../components/EventShareCardTemplate.jsx');
  const bizLib = read('../lib/shareCard.js');
  const bizTemplate = read('../components/ShareCardTemplate.jsx');

  it('el pie de eventos es la fila con web + App Store + Google Play, en canvas y vista previa', () => {
    expect(lib).toContain('drawShareCardFooterRow');
    expect(lib).toContain('loadShareCardFooterBadges');
    expect(lib).toContain('computeShareCardFooterRow');
    expect(lib).not.toContain("const run1 = 'Descubre más eventos en ';");
    expect(template).toContain('ShareCardFooterRow');
    expect(template).toContain('layout.footerRow');
    expect(template).not.toContain('Descubre más eventos en');
    // La plantilla pinta el pie nuevo en los dos temas (ver Clara abajo).
    for (const theme of [undefined, 'clara']) {
      const d = buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' });
      const html = renderToStaticMarkup(
        <EventShareCardTemplate
          data={theme ? { ...d, theme } : d}
          format={EVENT_SHARE_CARD_FORMATS.story}
        />,
      );
      expect(html).toContain('🌐 www.citymap.mx');
      expect(html).toContain('/badges/app-store.svg');
      expect(html).toContain('/badges/google-play.svg');
    }
  });

  it('el pie de negocios TAMBIÉN cambia: la misma fila de 3 opciones (22 nov 2026)', () => {
    expect(bizLib).toContain('drawShareCardFooterRow');
    expect(bizLib).toContain('loadShareCardFooterBadges');
    expect(bizLib).not.toContain("const run1 = 'Descúbrelo en ';");
    expect(bizTemplate).toContain('ShareCardFooterRow');
    expect(bizTemplate).toContain('layout.footerRow');
  });
});

describe('tarjeta para compartir el evento: Post vertical 1080×1350 (25 nov 2026)', () => {
  it('el Post de eventos es vertical 1080×1350; el de negocios también (25 nov 2026, PR #469)', () => {
    expect(EVENT_SHARE_CARD_FORMATS.post).toEqual({
      id: 'post',
      label: 'Post IG',
      width: 1080,
      height: 1350,
    });
    expect(EVENT_SHARE_CARD_FORMATS.story).toBe(SHARE_CARD_FORMATS.story);
    expect(SHARE_CARD_FORMATS.post).toEqual({
      id: 'post',
      label: 'Post IG',
      width: 1080,
      height: 1350,
    });
    expect(EVENT_SHARE_CARD_FORMAT_LIST.map((f) => f.id)).toEqual(['story', 'post']);
  });

  it('la foto en Post vertical es 270 px más alta que en el cuadrado', () => {
    const d = buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' });
    const vertical = computeEventShareCardLayout(d, EVENT_SHARE_CARD_FORMATS.post);
    const cuadrado = computeEventShareCardLayout(d, {
      id: 'post',
      label: 'Post IG',
      width: 1080,
      height: 1080,
    });
    expect(vertical.height).toBe(1350);
    expect(vertical.photo.h - cuadrado.photo.h).toBe(270);
    expect(vertical.photo.h).toBeGreaterThan(700);
  });

  it('la plantilla Post se renderiza a 1080×1350', () => {
    const d = buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' });
    const html = renderToStaticMarkup(
      <EventShareCardTemplate data={d} format={EVENT_SHARE_CARD_FORMATS.post} />,
    );
    expect(html).toContain('width:1080px');
    expect(html).toContain('height:1350px');
  });

  it('la geometría de eventos tiene entrada de Post con las medidas de antes', () => {
    expect(EVENT_SHARE_CARD_LAYOUT.story).toBeDefined();
    expect(EVENT_SHARE_CARD_LAYOUT.post).toBeDefined();
    expect(Object.keys(EVENT_SHARE_CARD_LAYOUT)).toEqual(['story', 'post']);
    expect(EVENT_SHARE_CARD_LAYOUT.post.logoH).toBe(44);
    expect(EVENT_SHARE_CARD_LAYOUT.post.catSize).toBe(28);
    expect(EVENT_SHARE_CARD_LAYOUT.post.pillSize).toBe(30);
    expect(EVENT_SHARE_CARD_LAYOUT.post.photoMinH).toBe(300);
  });

  it('la hoja ofrece Post: Historia y Post con sus medidas, y el archivo de Post lleva -post', () => {
    const sheet = read('../components/EventShareCardSheet.jsx');
    expect(sheet).toContain('EVENT_SHARE_CARD_FORMAT_LIST');
    expect(sheet).toContain('Post IG');
    expect(sheet).toContain('{f.width} × {f.height}');
    expect(sheet).toContain('formatId');
    expect(sheet).toContain('EVENT_SHARE_CARD_FORMAT_LIST.find((f) => f.id === formatId)');
    expect(eventShareCardFileName(CONCIERTO)).toBe(
      'citymap-evento-carlos-rivera-fiestas-de-octubre.png',
    );
    expect(eventShareCardFileName(CONCIERTO, EVENT_SHARE_CARD_FORMATS.post)).toBe(
      'citymap-evento-carlos-rivera-fiestas-de-octubre-post.png',
    );
  });
});

describe('tarjeta para compartir el evento: versión Clara', () => {
  it('el tema se resuelve: clara solo si se pide, oscura por defecto', () => {
    expect(resolveEventShareCardTheme('clara').id).toBe('clara');
    expect(resolveEventShareCardTheme('oscura').id).toBe('oscura');
    expect(resolveEventShareCardTheme(undefined).id).toBe('oscura');
    expect(resolveEventShareCardTheme('').id).toBe('oscura');
    expect(resolveEventShareCardTheme('otro').id).toBe('oscura');
    expect(EVENT_SHARE_CARD_THEME_LIST.map((t) => t.id)).toEqual([
      'oscura',
      'clara',
    ]);
    expect(EVENT_SHARE_CARD_THEMES.clara.label).toBe('Clara');
    expect(EVENT_SHARE_CARD_THEMES.oscura.label).toBe('Oscura');
  });

  it('la geometría lleva el tema y su paleta: Clara con fondo blanco y texto oscuro', () => {
    const d = buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' });
    const dark = computeEventShareCardLayout(d, EVENT_SHARE_CARD_FORMATS.story);
    expect(dark.theme.id).toBe('oscura');
    expect(dark.palette.bg).toEqual(['#1B1B1B', '#0B0B0B']);
    expect(dark.palette.text).toBe('#FFFFFF');
    expect(dark.palette.logoWhite).toBe(true);
    const light = computeEventShareCardLayout(
      { ...d, theme: 'clara' },
      EVENT_SHARE_CARD_FORMATS.story,
    );
    expect(light.theme.id).toBe('clara');
    expect(light.palette).toBe(EVENT_SHARE_CARD_THEME_COLORS.clara);
    expect(light.palette.bg).toEqual(['#FFFFFF', '#FAF9F6']);
    expect(light.palette.text).toBe('#111111');
    expect(light.palette.logoWhite).toBe(false);
    // La geometría (foto, pie) es la misma en los dos temas: solo
    // cambian los colores (la píldora del pie lleva el color del tema).
    expect(light.photo).toEqual(dark.photo);
    expect(light.footer).toEqual(dark.footer);
    expect(light.footerRow.web.text).toBe(dark.footerRow.web.text);
    expect(light.footerRow.web.x).toBe(dark.footerRow.web.x);
    expect(light.footerRow.pill.bg).not.toBe(dark.footerRow.pill.bg);
  });

  it('la plantilla Clara: fondo blanco, texto oscuro, logo en negro y pie con las 3 opciones', () => {
    const d = buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' });
    const html = renderToStaticMarkup(
      <EventShareCardTemplate
        data={{ ...d, theme: 'clara' }}
        format={EVENT_SHARE_CARD_FORMATS.story}
      />,
    );
    expect(html).toContain('linear-gradient(180deg, #FFFFFF 0%, #FAF9F6 100%)');
    expect(html).toContain('color:#111111');
    // El logo va en negro (brightness(0) sin invert) sobre fondo claro.
    expect(html).toContain('filter:brightness(0)');
    expect(html).not.toContain('brightness(0) invert(1)');
    // Pie con las 3 opciones en una fila (22 nov 2026).
    expect(html).toContain('🌐 www.citymap.mx');
    expect(html).toContain('/badges/app-store.svg');
    expect(html).toContain('/badges/google-play.svg');
    // Sin título, precio ni fecha en ningún tema.
    expect(html).not.toContain('CARLOS RIVERA');
    expect(html).not.toContain('Boletos desde');
    expect(html).not.toContain('Lun, 2 Nov');
  });

  it('la plantilla Oscura sigue igual: fondo oscuro y logo en blanco', () => {
    const d = buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' });
    const html = renderToStaticMarkup(
      <EventShareCardTemplate data={d} format={EVENT_SHARE_CARD_FORMATS.story} />,
    );
    expect(html).toContain('linear-gradient(180deg, #1B1B1B 0%, #0B0B0B 100%)');
    expect(html).toContain('filter:brightness(0) invert(1)');
    // Pie con las 3 opciones en una fila (22 nov 2026).
    expect(html).toContain('🌐 www.citymap.mx');
    expect(html).toContain('/badges/app-store.svg');
    expect(html).toContain('/badges/google-play.svg');
  });

  it('en Clara tampoco hay código de barras ni píldora', () => {
    const d = buildEventShareCardData(FERIA, { cityName: 'Guadalajara' });
    const html = renderToStaticMarkup(
      <EventShareCardTemplate
        data={{ ...d, theme: 'clara' }}
        format={EVENT_SHARE_CARD_FORMATS.story}
      />,
    );
    expect(html).not.toContain('background:#111111');
    expect(html).not.toContain('Boletos desde');
    expect(html).not.toContain('28 Nov');
  });

  it('la hoja ofrece Clara como opción junto a Oscura', () => {
    const sheet = read('../components/EventShareCardSheet.jsx');
    expect(sheet).toContain('EVENT_SHARE_CARD_THEME_LIST.map');
    expect(sheet).toContain("useState('oscura')");
    expect(sheet).toContain('{t.label}');
    expect(sheet).toContain('Fondo oscuro');
    expect(sheet).toContain('Fondo claro');
    expect(sheet).toContain('theme: themeId');
  });
});

describe('tarjeta para compartir el evento: helpers de foto de la base (siguen para negocios)', () => {
  it('el offset se fija a [-1, 1] y por defecto es 0 (centrada)', () => {
    expect(clampPhotoOffset(0)).toBe(0);
    expect(clampPhotoOffset(0.5)).toBe(0.5);
    expect(clampPhotoOffset(-0.5)).toBe(-0.5);
    expect(clampPhotoOffset(2)).toBe(1);
    expect(clampPhotoOffset(-2)).toBe(-1);
    expect(clampPhotoOffset(NaN)).toBe(0);
    expect(clampPhotoOffset(undefined)).toBe(0);
    expect(clampPhotoOffset('0.3')).toBe(0.3);
    expect(normalizePhotoOffset(undefined)).toEqual({ x: 0, y: 0 });
    expect(normalizePhotoOffset({ x: 2 })).toEqual({ x: 1, y: 0 });
    expect(normalizePhotoOffset({ x: -0.5, y: 0.25 })).toEqual({ x: -0.5, y: 0.25 });
  });

  it('object-position es la misma posición que la ventana de origen del canvas', () => {
    // 50% = centrada; 100% = el borde derecho/inferior pegado al
    // marco; 0% = el izquierdo/superior. Es la misma matemática que
    // drawCoverImage (ver el test del rectángulo de origen abajo).
    expect(coverObjectPosition({ x: 0, y: 0 })).toBe('50% 50%');
    expect(coverObjectPosition({ x: 1, y: 1 })).toBe('100% 100%');
    expect(coverObjectPosition({ x: -1, y: -1 })).toBe('0% 0%');
    expect(coverObjectPosition({ x: 0.5, y: -0.5 })).toBe('75% 25%');
    expect(coverObjectPosition(undefined)).toBe('50% 50%');
  });

  it('drawCoverImage mueve la ventana de origen sin salirse de la foto', () => {
    const calls = [];
    const ctx = { drawImage: (...args) => calls.push(args) };
    // Foto apaisada 1000×500 en marco 400×400: escala 0.8, ventana
    // 500×500; el sobrante horizontal es 500 (sx de 0 a 500) y el
    // vertical es 0 (sy siempre 0).
    const wide = { naturalWidth: 1000, naturalHeight: 500 };
    drawCoverImage(ctx, wide, 0, 0, 400, 400);
    expect(calls[0]).toEqual([wide, 250, 0, 500, 500, 0, 0, 400, 400]);
    drawCoverImage(ctx, wide, 0, 0, 400, 400, { x: 1, y: 0 });
    expect(calls[1]).toEqual([wide, 500, 0, 500, 500, 0, 0, 400, 400]);
    drawCoverImage(ctx, wide, 0, 0, 400, 400, { x: -1, y: 1 });
    expect(calls[2]).toEqual([wide, 0, 0, 500, 500, 0, 0, 400, 400]);
    // Fuera de rango se fija al borde, no se sale de la foto.
    drawCoverImage(ctx, wide, 0, 0, 400, 400, { x: 2, y: -2 });
    expect(calls[3]).toEqual([wide, 500, 0, 500, 500, 0, 0, 400, 400]);
    // Foto vertical 500×1000 en el mismo marco: el sobrante es
    // vertical (sy de 0 a 500) y el horizontal es 0.
    const tall = { naturalWidth: 500, naturalHeight: 1000 };
    drawCoverImage(ctx, tall, 0, 0, 400, 400, { x: 1, y: -1 });
    expect(calls[4]).toEqual([tall, 0, 0, 500, 500, 0, 0, 400, 400]);
    drawCoverImage(ctx, tall, 0, 0, 400, 400, { x: -1, y: 1 });
    expect(calls[5]).toEqual([tall, 0, 500, 500, 500, 0, 0, 400, 400]);
    // Sin sobrante en ningún eje, el offset no mueve nada.
    const exact = { naturalWidth: 400, naturalHeight: 400 };
    drawCoverImage(ctx, exact, 0, 0, 400, 400, { x: 1, y: 1 });
    expect(calls[6]).toEqual([exact, 0, 0, 400, 400, 0, 0, 400, 400]);
  });
});
