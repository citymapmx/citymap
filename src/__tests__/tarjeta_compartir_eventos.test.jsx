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
  computeEventShareCardLayout,
  drawEventShareCardCanvas,
  resolveEventShareCardStyle,
  resolveEventShareCardPhotoAspect,
  EVENT_SHARE_CARD_FORMATS,
  EVENT_SHARE_CARD_FORMAT_LIST,
  EVENT_SHARE_CARD_LAYOUT,
  EVENT_SHARE_CARD_STYLES,
  EVENT_SHARE_CARD_STYLE_LIST,
  EVENT_SHARE_CARD_COVER_STYLES,
  EVENT_SHARE_CARD_LIBRE_BAR_PAD,
  EVENT_SHARE_CARD_THEMES,
  EVENT_SHARE_CARD_THEME_LIST,
  EVENT_SHARE_CARD_THEME_COLORS,
  resolveEventShareCardTheme,
  SHARE_CARD_FORMATS,
} from '../lib/eventShareCard.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Tarjeta para compartir el EVENTO (PR #152): lo mismo que la tarjeta
// de los negocios (PRs #142–#147) — botón Compartir en el detalle del
// evento, hoja centrada Historia y Post, PNG dibujado en canvas — pero
// con los datos del evento y uno de los 2 estilos a elegir en la hoja
// (10 dic 2026, Jonathan): Festival («Historia Instagram») y Póster
// libre (la tarjeta adaptada a la proporción del póster). Por defecto
// el estilo es Festival. Sin círculo de logo (eso es solo para
// negocios con plan de pago). El chip «Automático» se borró el 10 dic
// 2026 por decisión de Jonathan: un valor viejo ('automatico', 'auto')
// o desconocido resuelve a Festival.
// Experiencias, Agenda y Póster + datos se borraron el 10 dic 2026
// por decisión de Jonathan; antes, Editorial, Boleto y Completa;
// «A sangre» se renombró a «Póster libre».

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
// SIN precio publicado (Teatro Diana, 13 nov 2026) — en la tarjeta vieja
// salía cortado como «ESLABÓN ARMADO TOUR E...» y con la píldora
// «Precio mínimo no publicado».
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
// La Posada Navideña de Puerta Negra (Tepic, 18 dic 2026): evento
// gratis con póster vertical, el de la captura de Jonathan del 10 dic
// 2026 al pedir las opciones de estilo.
const POSADA = {
  title: 'Posada Navideña — Puerta Negra',
  event_category: 'Fiesta',
  date: '2026-12-18',
  end_date: null,
  time: null,
  end_time: null,
  venue_name: 'Puerta Negra Cantina Mexicana',
  city_slug: 'tepic',
  price: '',
  price_type: 'gratis',
  img_url: 'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/tepic-posada-navidena-puerta-negra.webp',
  slug: 'tepic-posada-navidena-puerta-negra',
  description: 'Cóctel de bienvenida, DJ en vivo, trivia y premios, lotería de shots y rifa del 10% de descuento. Dress code vaquero.',
};
// Peor caso de geometría (PR #153): título que necesita 3 líneas +
// 2 filas de información + píldora. Sin subtítulo: Festival nunca lo
// lleva (era de Experiencias/Agenda, borrados el 10 dic 2026).
const LARGO_TITULO = {
  title: 'Gran Exposición Internacional de Arte Contemporáneo y Fotografía de Guadalajara 2026',
  event_category: 'Exposición',
  date: '2026-11-21',
  end_date: null,
  time: '18:00',
  end_time: '23:00',
  venue_name: 'Museo de las Artes de la Universidad de Guadalajara',
  city_slug: 'guadalajara',
  price: '250',
  price_type: 'paid',
  img_url: 'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/expo.jpg',
  slug: 'guadalajara-expo-internacional-arte-contemporaneo-2026',
  description:
    'Una exposición con artistas nacionales e internacionales, instalaciones, fotografía y pintura contemporánea de todo el mundo.',
};

describe('tarjeta para compartir el evento: estilo por tipo', () => {
  it('concierto → festival (también con espacio final y navideño)', () => {
    expect(eventShareCardStyle({ event_category: 'Concierto' })).toBe('festival');
    expect(eventShareCardStyle({ event_category: 'Concierto ' })).toBe('festival');
    expect(eventShareCardStyle({ event_category: 'Concierto navideño' })).toBe('festival');
    expect(eventShareCardStyle({ event_category: 'Concierto gratuito' })).toBe('festival');
  });

  it('feria → festival; festival (el evento) → festival', () => {
    expect(eventShareCardStyle({ event_category: 'Feria del libro' })).toBe('festival');
    expect(eventShareCardStyle({ event_category: 'Festival' })).toBe('festival');
    expect(eventShareCardStyle({ event_category: 'Festival de tequila' })).toBe('festival');
  });

  it('cata, cocina, gastronomía y experiencia → festival (por defecto siempre es Festival)', () => {
    expect(eventShareCardStyle({ event_category: 'Gastronomía' })).toBe('festival');
    expect(eventShareCardStyle({ event_category: 'Experiencia' })).toBe('festival');
    expect(eventShareCardStyle({ event_category: 'Cata de vinos' })).toBe('festival');
    expect(eventShareCardStyle({ event_category: 'Clase de cocina' })).toBe('festival');
    expect(eventShareCardStyle({ event_category: 'Taller de cocina' })).toBe('festival');
  });

  it('mercado, conferencia, congreso y taller local → festival (por defecto siempre es Festival)', () => {
    expect(eventShareCardStyle({ event_category: 'Mercado' })).toBe('festival');
    expect(eventShareCardStyle({ event_category: 'Conferencia ' })).toBe('festival');
    expect(eventShareCardStyle({ event_category: 'Congreso / Turismo de aventura' })).toBe('festival');
    expect(eventShareCardStyle({ event_category: 'Taller' })).toBe('festival');
  });

  it('exposición, cultural y el resto → festival (por defecto)', () => {
    expect(eventShareCardStyle({ event_category: 'Exposición' })).toBe('festival');
    expect(eventShareCardStyle({ event_category: 'Danza / Ballet' })).toBe('festival');
    expect(eventShareCardStyle({ event_category: 'Obra de teatro' })).toBe('festival');
    expect(eventShareCardStyle({ event_category: '' })).toBe('festival');
    expect(eventShareCardStyle({})).toBe('festival');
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

  it('exposición sin foto ni hora: festival (por defecto), sin foto y sin inventar nada', () => {
    const d = buildEventShareCardData(EXPOSICION, { cityName: 'Puerto Vallarta' });
    expect(d.style).toBe('festival');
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
    expect(d.style).toBe('festival');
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

});

describe('tarjeta para compartir el evento: geometría (vista previa = PNG)', () => {
  it('la foto crece y no queda franja vacía entre el último bloque y el pie', () => {
    for (const format of [EVENT_SHARE_CARD_FORMATS.story, EVENT_SHARE_CARD_FORMATS.post]) {
      for (const ev of [CONCIERTO, EXPOSICION, FERIA]) {
        const d = buildEventShareCardData(ev, { cityName: 'Guadalajara' });
        const geo = computeEventShareCardLayout(d, format);
        // La foto es más alta que su mínimo: se comió el espacio libre.
        expect(geo.photo.h).toBeGreaterThan(geo.L.photoMinH);
        // Entre el fin del último bloque y el pie hay exactamente el
        // hueco diseñado (footGap), no un tercio de tarjeta vacía.
        const ends = [];
        if (geo.chip) ends.push(geo.chip.y + geo.chip.size / 2);
        if (geo.title) {
          ends.push(
            geo.title.y +
              (geo.title.lines.length - 1) * geo.title.lineH +
              geo.title.lineH / 2,
          );
        }
        if (geo.subtitle) {
          ends.push(
            geo.subtitle.y +
              (geo.subtitle.lines.length - 1) * geo.subtitle.lineH +
              geo.subtitle.lineH / 2,
          );
        }
        for (const row of geo.info) ends.push(row.y + (row.size * geo.L.infoLineH) / 2);
        if (geo.pill) ends.push(geo.pill.y + geo.pill.h);
        const lastEnd = Math.max(...ends);
        const footTop = geo.height - geo.L.pad - geo.L.footSize;
        // Tolerancia de 1e-9 px: las alturas de línea (tamaño × 1.12)
        // son decimales no exactos en binario y la suma arrastra polvo
        // de coma flotante; el hueco diseñado es footGap, sin hueco
        // vacío ni desbordamiento.
        expect(footTop - lastEnd).toBeCloseTo(geo.L.footGap, 9);
      }
    }
  });

  it('la píldora es siempre el precio en Festival (el único estilo con píldora)', () => {
    const fest = computeEventShareCardLayout(
      buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' }),
      EVENT_SHARE_CARD_FORMATS.story,
    );
    expect(fest.pill?.text).toBe('Boletos desde $1200 MXN');
    // Exposición y feria caen a festival por defecto: también llevan
    // píldora de precio. Sin precio publicado dice «Precio no
    // publicado» (R2).
    const expo = computeEventShareCardLayout(
      buildEventShareCardData(EXPOSICION, { cityName: 'Puerto Vallarta' }),
      EVENT_SHARE_CARD_FORMATS.story,
    );
    expect(expo.pill?.text).toBe('Precio no publicado');
    const feria = computeEventShareCardLayout(
      buildEventShareCardData(FERIA, { cityName: 'Guadalajara' }),
      EVENT_SHARE_CARD_FORMATS.story,
    );
    expect(feria.pill?.text).toBe('Boletos desde $30 MXN');
    // Gastronomía y conferencia también caen a Festival: la píldora
    // es el precio, nunca «Cupo limitado» (ese estilo se borró).
    const gastro = computeEventShareCardLayout(
      buildEventShareCardData(
        { ...CONCIERTO, event_category: 'Gastronomía', price: '', price_type: 'paid' },
        { cityName: 'Guadalajara' },
      ),
      EVENT_SHARE_CARD_FORMATS.story,
    );
    expect(gastro.pill?.text).toBe('Precio no publicado');
    const conf = computeEventShareCardLayout(
      buildEventShareCardData(
        { ...CONCIERTO, event_category: 'Conferencia ' },
        { cityName: 'Guadalajara' },
      ),
      EVENT_SHARE_CARD_FORMATS.story,
    );
    expect(conf.pill?.text).toBe('Boletos desde $1200 MXN');
  });

  it('el título en Festival va en mayúsculas y más grande; nunca hay subtítulo', () => {
    const fest = computeEventShareCardLayout(
      buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' }),
      EVENT_SHARE_CARD_FORMATS.story,
    );
    expect(fest.title.lines.join(' ')).toBe('CARLOS RIVERA - FIESTAS DE OCTUBRE');
    expect(fest.title.size).toBe(EVENT_SHARE_CARD_LAYOUT.story.titleSizeFestival);
    expect(fest.title.size).toBeGreaterThan(
      EVENT_SHARE_CARD_LAYOUT.story.titleSize,
    );
    expect(fest.subtitle).toBeNull();
    // Exposición y feria caen a festival: título en mayúsculas, grande
    // y sin subtítulo.
    const expo = computeEventShareCardLayout(
      buildEventShareCardData(EXPOSICION, { cityName: 'Puerto Vallarta' }),
      EVENT_SHARE_CARD_FORMATS.story,
    );
    expect(expo.title.size).toBe(EVENT_SHARE_CARD_LAYOUT.story.titleSizeFestival);
    expect(expo.subtitle).toBeNull();
    // Gastronomía también cae a Festival: título en mayúsculas y
    // grande, sin subtítulo (el subtítulo era de Experiencias/Agenda,
    // borrados el 10 dic 2026).
    const gastro = computeEventShareCardLayout(
      buildEventShareCardData(
        { ...CONCIERTO, event_category: 'Gastronomía' },
        { cityName: 'Guadalajara' },
      ),
      EVENT_SHARE_CARD_FORMATS.story,
    );
    expect(gastro.title.size).toBe(EVENT_SHARE_CARD_LAYOUT.story.titleSizeFestival);
    expect(gastro.subtitle).toBeNull();
  });
});

describe('tarjeta para compartir el evento: la plantilla se renderiza (vista previa real)', () => {
  it('festival: título en mayúsculas, precio y logo en Historia', () => {
    const d = buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' });
    const html = renderToStaticMarkup(
      <EventShareCardTemplate data={d} format={EVENT_SHARE_CARD_FORMATS.story} />,
    );
    // El título va en dos líneas (una por div), así que se afirman
    // las dos partes.
    expect(html).toContain('CARLOS RIVERA -');
    expect(html).toContain('FIESTAS DE OCTUBRE');
    expect(html).toContain('Boletos desde $1200 MXN');
    expect(html).toContain('Lun, 2 Nov');
    expect(html).toContain('Fiestas de octubre');
    expect(html).toContain('/logo-brand.png');
    // Pie con las 3 opciones en una fila (22 nov 2026).
    expect(html).toContain('🌐 www.citymap.mx');
    expect(html).toContain('/badges/app-store.svg');
    expect(html).toContain('/badges/google-play.svg');
  });

  it('sin foto: sale el bloque con la inicial, no una imagen rota', () => {
    const d = buildEventShareCardData(EXPOSICION, { cityName: 'Puerto Vallarta' });
    const html = renderToStaticMarkup(
      <EventShareCardTemplate data={d} format={EVENT_SHARE_CARD_FORMATS.story} />,
    );
    // El título va en mayúsculas (festival) en varias líneas.
    for (const word of ['EXPO', 'TATTOO', 'PUERTO', 'VALLARTA']) {
      expect(html).toContain(word);
    }
    expect(html).toContain('>E</span>');
    expect(html).not.toContain('<img src=""');
  });
});

describe('tarjeta para compartir el evento: sin precio se lee «Precio no publicado» (R2, UX 26 nov 2026)', () => {
  it('sin precio: la geometría lleva la píldora «Precio no publicado» en cualquier formato y estilo', () => {
    for (const format of [EVENT_SHARE_CARD_FORMATS.story, EVENT_SHARE_CARD_FORMATS.post]) {
      // Festival sin precio (Expo Tattoo y Eslabón).
      for (const ev of [EXPOSICION, ESLABON]) {
        const geo = computeEventShareCardLayout(
          buildEventShareCardData(ev, { cityName: 'Guadalajara' }),
          format,
        );
        expect(geo.pill?.text).toBe('Precio no publicado');
      }
    }
    // Con precio y gratis la píldora sigue como antes.
    const paid = computeEventShareCardLayout(
      buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' }),
      EVENT_SHARE_CARD_FORMATS.story,
    );
    expect(paid.pill?.text).toBe('Boletos desde $1200 MXN');
    const free = computeEventShareCardLayout(
      buildEventShareCardData(
        { ...CONCIERTO, price: '0', price_type: 'gratis' },
        { cityName: 'Guadalajara' },
      ),
      EVENT_SHARE_CARD_FORMATS.story,
    );
    expect(free.pill?.text).toBe('Entrada gratuita');
  });

  it('la plantilla sin precio pinta «Precio no publicado», no otro precio', () => {
    for (const format of [EVENT_SHARE_CARD_FORMATS.story, EVENT_SHARE_CARD_FORMATS.post]) {
      for (const ev of [EXPOSICION, ESLABON]) {
        const d = buildEventShareCardData(ev, { cityName: 'Guadalajara' });
        const html = renderToStaticMarkup(
          <EventShareCardTemplate data={d} format={format} />,
        );
        expect(html).toContain('Precio no publicado');
        expect(html).not.toContain('Precio mínimo');
        expect(html).not.toContain('Boletos desde');
        expect(html).not.toContain('Entrada gratuita');
      }
    }
  });
});

describe('tarjeta para compartir el evento: el título siempre completo (PR #153)', () => {
  it('título largo (Eslabón Armado): cabe completo sin «…» en Historia', () => {
    for (const format of [EVENT_SHARE_CARD_FORMATS.story, EVENT_SHARE_CARD_FORMATS.post]) {
      const d = buildEventShareCardData(ESLABON, { cityName: 'Guadalajara' });
      const geo = computeEventShareCardLayout(d, format);
      expect(geo.title.lines.length).toBeGreaterThan(0);
      expect(geo.title.lines.length).toBeLessThanOrEqual(3);
      for (const line of geo.title.lines) expect(line).not.toContain('…');
      // En festival el título va en mayúsculas y completo, sin cortar.
      expect(geo.title.lines.join(' ')).toBe(
        'ESLABÓN ARMADO AMOR NOCTURNO TOUR EN GUADALAJARA',
      );
      // La fuente nunca es mayor que la del estilo.
      expect(geo.title.size).toBeLessThanOrEqual(
        EVENT_SHARE_CARD_LAYOUT[format.id].titleSizeFestival,
      );
    }
  });

  it('título muy largo en festival: la fuente se achica hasta caber en 3 líneas', () => {
    for (const format of [EVENT_SHARE_CARD_FORMATS.story, EVENT_SHARE_CARD_FORMATS.post]) {
      const d = buildEventShareCardData(LARGO_TITULO, {
        cityName: 'Guadalajara',
      });
      const geo = computeEventShareCardLayout(d, format);
      expect(geo.title.lines.length).toBeLessThanOrEqual(3);
      for (const line of geo.title.lines) expect(line).not.toContain('…');
      expect(geo.title.lines.join(' ')).toBe(
        'GRAN EXPOSICIÓN INTERNACIONAL DE ARTE CONTEMPORÁNEO Y FOTOGRAFÍA DE GUADALAJARA 2026',
      );
      // Tuvo que achicarse: a tamaño completo no cabe en 3 líneas.
      expect(geo.title.size).toBeLessThan(
        EVENT_SHARE_CARD_LAYOUT[format.id].titleSizeFestival,
      );
    }
  });

  it('la geometría no desborda con el peor caso (título a 3 líneas + 2 filas + píldora)', () => {
    for (const format of [EVENT_SHARE_CARD_FORMATS.story, EVENT_SHARE_CARD_FORMATS.post]) {
      for (const ev of [LARGO_TITULO, ESLABON, FERIA]) {
        const d = buildEventShareCardData(ev, { cityName: 'Guadalajara' });
        const geo = computeEventShareCardLayout(d, format);
        // La foto nunca baja de su mínimo: nada se sale de la tarjeta.
        expect(geo.photo.h).toBeGreaterThanOrEqual(geo.L.photoMinH);
        const ends = [];
        if (geo.chip) ends.push(geo.chip.y + geo.chip.size / 2);
        if (geo.title) {
          ends.push(
            geo.title.y +
              (geo.title.lines.length - 1) * geo.title.lineH +
              geo.title.lineH / 2,
          );
        }
        if (geo.subtitle) {
          ends.push(
            geo.subtitle.y +
              (geo.subtitle.lines.length - 1) * geo.subtitle.lineH +
              geo.subtitle.lineH / 2,
          );
        }
        for (const row of geo.info) ends.push(row.y + (row.size * geo.L.infoLineH) / 2);
        if (geo.pill) ends.push(geo.pill.y + geo.pill.h);
        const lastEnd = Math.max(...ends);
        const footTop = geo.height - geo.L.pad - geo.L.footSize;
        // Misma tolerancia de 1e-9 px que el test de geometría de
        // arriba: polvo de coma flotante de las alturas de línea.
        expect(footTop - lastEnd).toBeCloseTo(geo.L.footGap, 9);
      }
    }
  });

  it('la plantilla renderiza el título largo completo, sin «…» en ningún lado', () => {
    const d = buildEventShareCardData(ESLABON, { cityName: 'Guadalajara' });
    const html = renderToStaticMarkup(
      <EventShareCardTemplate data={d} format={EVENT_SHARE_CARD_FORMATS.story} />,
    );
    // El título va en varias líneas (una por div): todas sus palabras
    // están en la plantilla y ninguna línea se cortó con «…».
    for (const word of 'ESLABÓN ARMADO AMOR NOCTURNO TOUR EN GUADALAJARA'.split(' ')) {
      expect(html).toContain(word);
    }
    expect(html).not.toContain('…');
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
    // El Post volvió el 11 nov 2026: la hoja lista los dos formatos
    // (Historia/Post) y los dos temas (Oscura/Clara) como botones.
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
    expect(sheet).toContain('buildEventShareCardData(event, { cityName, style })');
    expect(sheet).toContain('exportEventShareCardPng(dataToExport, format)');
    expect(sheet).toContain('eventShareCardFileName(event, format, style)');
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

  it('la plantilla lleva el logo oficial, la foto con CORS y el pie', () => {
    expect(template).toContain('src="/logo-brand.png"');
    // En Oscura el logo va en blanco (brightness(0) invert(1)); en
    // Clara va en negro (brightness(0)) — ver el bloque de Clara abajo.
    expect(template).toContain('brightness(0) invert(1)');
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

describe('tarjeta para compartir el evento: Post de vuelta, sin descripción (11 nov 2026)', () => {
  it('la geometría de eventos tiene entrada de Post con las medidas de antes', () => {
    expect(EVENT_SHARE_CARD_LAYOUT.story).toBeDefined();
    expect(EVENT_SHARE_CARD_LAYOUT.post).toBeDefined();
    expect(Object.keys(EVENT_SHARE_CARD_LAYOUT)).toEqual(['story', 'post']);
    expect(EVENT_SHARE_CARD_LAYOUT.post.logoH).toBe(44);
    expect(EVENT_SHARE_CARD_LAYOUT.post.catSize).toBe(28);
    expect(EVENT_SHARE_CARD_LAYOUT.post.pillSize).toBe(30);
    expect(EVENT_SHARE_CARD_LAYOUT.post.photoMinH).toBe(300);
  });

  it('en Post no va la descripción: sin subtítulo en la geometría ni en la plantilla; en Historia tampoco', () => {
    // Festival nunca lleva subtítulo (era de Experiencias/Agenda,
    // borrados el 10 dic 2026): el dato sí lleva la descripción, pero
    // la geometría no la pinta en ningún formato.
    const d = buildEventShareCardData(
      { ...EXPOSICION, event_category: 'Gastronomía' },
      { cityName: 'Puerto Vallarta' },
    );
    expect(d.subtitle).toContain('Exposición de tatuajes');
    const post = computeEventShareCardLayout(d, EVENT_SHARE_CARD_FORMATS.post);
    expect(post.subtitle).toBeNull();
    const postHtml = renderToStaticMarkup(
      <EventShareCardTemplate data={d} format={EVENT_SHARE_CARD_FORMATS.post} />,
    );
    expect(postHtml).not.toContain('Exposición de tatuajes');
    const story = computeEventShareCardLayout(d, EVENT_SHARE_CARD_FORMATS.story);
    expect(story.subtitle).toBeNull();
    const storyHtml = renderToStaticMarkup(
      <EventShareCardTemplate data={d} format={EVENT_SHARE_CARD_FORMATS.story} />,
    );
    expect(storyHtml).not.toContain('Exposición de tatuajes');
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

  it('la foto en Post vertical es 270 px más alta que en el cuadrado (título abajo, como siempre)', () => {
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
    // El título sigue DEBAJO de la foto, como siempre (decisión 25 nov 2026).
    expect(vertical.photo.y).toBeLessThan(vertical.title.y);
    expect(vertical.title.y).toBeLessThan(vertical.info[0].y);
  });

  it('la plantilla Post se renderiza a 1080×1350', () => {
    const d = buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' });
    const html = renderToStaticMarkup(
      <EventShareCardTemplate data={d} format={EVENT_SHARE_CARD_FORMATS.post} />,
    );
    expect(html).toContain('width:1080px');
    expect(html).toContain('height:1350px');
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
    // La geometría (foto, título, pie) es la misma en los dos temas:
    // solo cambian los colores.
    expect(light.photo.h).toBe(dark.photo.h);
    expect(light.title.lines).toEqual(dark.title.lines);
    expect(light.footer).toEqual(dark.footer);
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
    // Título, precio y fecha siguen ahí.
    expect(html).toContain('CARLOS RIVERA -');
    expect(html).toContain('Boletos desde $1200 MXN');
    expect(html).toContain('Lun, 2 Nov');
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

describe('tarjeta para compartir el evento: Post sin categoría (11 nov 2026)', () => {
  // En Post ya no va la etiqueta de categoría (para ahorrar espacio):
  // el chip no se produce en la geometría ni en la plantilla, y la
  // foto crece y se come ese hueco (catGap + catSize). En Historia
  // se queda como está.
  it('en Post el chip es null en todos los casos; en Historia sigue', () => {
    const cases = [
      CONCIERTO, // festival
      EXPOSICION, // festival (por defecto)
      FERIA, // festival (por defecto)
    ];
    for (const ev of cases) {
      const d = buildEventShareCardData(ev, { cityName: 'Guadalajara' });
      const post = computeEventShareCardLayout(d, EVENT_SHARE_CARD_FORMATS.post);
      expect(post.chip).toBeNull();
      const story = computeEventShareCardLayout(d, EVENT_SHARE_CARD_FORMATS.story);
      expect(story.chip).not.toBeNull();
      expect(story.chip.text).toBe(d.category.toUpperCase());
    }
  });

  it('la plantilla Post no pinta la categoría; la de Historia sí', () => {
    for (const ev of [CONCIERTO, EXPOSICION, FERIA]) {
      const d = buildEventShareCardData(ev, { cityName: 'Guadalajara' });
      const postHtml = renderToStaticMarkup(
        <EventShareCardTemplate data={d} format={EVENT_SHARE_CARD_FORMATS.post} />,
      );
      expect(postHtml).not.toContain(d.category.toUpperCase());
      const storyHtml = renderToStaticMarkup(
        <EventShareCardTemplate data={d} format={EVENT_SHARE_CARD_FORMATS.story} />,
      );
      expect(storyHtml).toContain(d.category.toUpperCase());
    }
  });

  it('en Post la foto crece el hueco de la categoría (catGap + catSize) sin desbordar', () => {
    // La geometría sin chip reserva 0 para la categoría: la foto es
    // catGap + catSize más alta que si el chip existiera. Se comprueba
    // contra la altura que tendría con el chip (foto + hueco).
    const d = buildEventShareCardData(EXPOSICION, { cityName: 'Puerto Vallarta' });
    const post = computeEventShareCardLayout(d, EVENT_SHARE_CARD_FORMATS.post);
    const L = EVENT_SHARE_CARD_LAYOUT.post;
    expect(post.chip).toBeNull();
    // Sin precio, la píldora «Precio no publicado» también quita
    // espacio a la foto (R2): pillGap + alto de píldora.
    expect(post.pill?.text).toBe('Precio no publicado');
    const pillBlockH = L.pillGap + L.pillSize + L.pillPadY * 2;
    expect(post.photo.h).toBeGreaterThan(L.photoMinH);
    // Sin chip ni subtítulo en Post, todo el espacio libre es foto:
    // la foto mide la tarjeta menos logo, título, información, píldora y pie.
    const titleBlockH =
      post.title.lines.length * post.title.size * L.titleLineH;
    const infoBlockH = post.info.length * L.infoSize * L.infoLineH;
    const expected =
      post.height -
      L.pad * 2 -
      (L.logoH + L.logoGap) -
      (L.titleGap + titleBlockH) -
      (L.infoGap + infoBlockH) -
      pillBlockH -
      (L.footGap + L.footSize);
    expect(post.photo.h).toBeCloseTo(expected, 9);
    expect(post.photo.h - L.photoMinH).toBeGreaterThanOrEqual(L.catGap + L.catSize);
  });
});

describe('tarjeta para compartir el evento: foto reposicionable (11 nov 2026)', () => {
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

  it('el layout lleva el offset (normalizado) y por defecto es centrado', () => {
    const d = buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' });
    const centered = computeEventShareCardLayout(d, EVENT_SHARE_CARD_FORMATS.post);
    expect(centered.photoOffset).toEqual({ x: 0, y: 0 });
    const moved = computeEventShareCardLayout(
      { ...d, photoOffset: { x: 0.5, y: -1 } },
      EVENT_SHARE_CARD_FORMATS.post,
    );
    expect(moved.photoOffset).toEqual({ x: 0.5, y: -1 });
    const clamped = computeEventShareCardLayout(
      { ...d, photoOffset: { x: 2, y: -3 } },
      EVENT_SHARE_CARD_FORMATS.story,
    );
    expect(clamped.photoOffset).toEqual({ x: 1, y: -1 });
    // El offset no cambia la geometría: solo mueve la foto dentro del
    // marco (misma foto, mismo título, mismo pie).
    expect(moved.photo).toEqual(centered.photo);
    expect(moved.title).toEqual(centered.title);
    expect(moved.footer).toEqual(centered.footer);
  });

  it('la plantilla aplica el offset con object-position', () => {
    const d = buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' });
    const centeredHtml = renderToStaticMarkup(
      <EventShareCardTemplate data={d} format={EVENT_SHARE_CARD_FORMATS.post} />,
    );
    expect(centeredHtml).toContain('object-position:50% 50%');
    const movedHtml = renderToStaticMarkup(
      <EventShareCardTemplate
        data={{ ...d, photoOffset: { x: 1, y: 0 } }}
        format={EVENT_SHARE_CARD_FORMATS.post}
      />,
    );
    expect(movedHtml).toContain('object-position:100% 50%');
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

  it('la hoja cablea el arrastre: puntero, ayuda, centrar y el offset en la exportación', () => {
    const sheet = read('../components/EventShareCardSheet.jsx');
    const template = read('../components/EventShareCardTemplate.jsx');
    expect(sheet).toContain('photoOffset');
    expect(sheet).toContain('setPhotoOffset');
    expect(sheet).toContain('onPointerDown');
    expect(sheet).toContain('onPointerMove');
    expect(sheet).toContain('onPointerUp');
    expect(sheet).toContain("touchAction: canDragPhoto ? 'none' : 'auto'");
    expect(sheet).toContain('setPointerCapture');
    expect(sheet).toContain('Arrastra la foto para ajustar su posición');
    expect(sheet).toContain('Centrar foto');
    expect(sheet).toContain('setPhotoOffset({ x: 0, y: 0 })');
    expect(sheet).toContain('clampPhotoOffset');
    expect(sheet).toContain('computeEventShareCardLayout');
    expect(sheet).toContain('theme: themeId, photoOffset');
    expect(template).toContain('objectPosition');
    expect(template).toContain('coverObjectPosition');
  });
});

describe('tarjeta para compartir el evento: estilo explícito (opciones, 10 dic 2026)', () => {
  it('los 2 estilos existen con su etiqueta, en el orden del selector', () => {
    expect(EVENT_SHARE_CARD_STYLE_LIST.map((s) => s.id)).toEqual([
      'festival',
      'libre',
    ]);
    // Festival se llama «Historia Instagram» (el id interno sigue
    // siendo 'festival').
    expect(EVENT_SHARE_CARD_STYLES.festival.label).toBe('Historia Instagram');
    expect(EVENT_SHARE_CARD_STYLES.libre.label).toBe('Póster libre');
  });

  it('el estilo se resuelve a Festival si no es válido (sin Automático)', () => {
    expect(resolveEventShareCardStyle('festival')).toBe('festival');
    expect(resolveEventShareCardStyle('LIBRE')).toBe('libre');
    // Sin chip «Automático» (10 dic 2026, Jonathan): un valor guardado
    // viejo o desconocido resuelve a Festival, nunca a null.
    expect(resolveEventShareCardStyle('automatico')).toBe('festival');
    expect(resolveEventShareCardStyle('auto')).toBe('festival');
    expect(resolveEventShareCardStyle('')).toBe('festival');
    expect(resolveEventShareCardStyle(undefined)).toBe('festival');
    expect(resolveEventShareCardStyle('otro')).toBe('festival');
    // Los estilos borrados tampoco resuelven: caen a Festival.
    expect(resolveEventShareCardStyle('editorial')).toBe('festival');
    expect(resolveEventShareCardStyle('boleto')).toBe('festival');
    expect(resolveEventShareCardStyle('completa')).toBe('festival');
    expect(resolveEventShareCardStyle('a-sangre')).toBe('festival');
    expect(resolveEventShareCardStyle('experiencias')).toBe('festival');
    expect(resolveEventShareCardStyle('agenda')).toBe('festival');
    expect(resolveEventShareCardStyle('poster-datos')).toBe('festival');
  });

  it('por defecto el estilo es Festival; con estilo explícito manda el elegido', () => {
    // La Posada es Fiesta → festival por defecto; forzada a libre, es libre.
    const def = buildEventShareCardData(POSADA, { cityName: 'Tepic' });
    expect(def.style).toBe('festival');
    const forced = buildEventShareCardData(POSADA, { cityName: 'Tepic', style: 'libre' });
    expect(forced.style).toBe('libre');
    // Un estilo inválido vuelve a Festival, nunca rompe.
    const invalid = buildEventShareCardData(POSADA, { cityName: 'Tepic', style: 'otro' });
    expect(invalid.style).toBe('festival');
    // Un valor guardado viejo ('automatico') también vuelve a Festival.
    const oldAuto = buildEventShareCardData(POSADA, { cityName: 'Tepic', style: 'automatico' });
    expect(oldAuto.style).toBe('festival');
    // La geometría con estilo desconocido cae a festival.
    const geo = computeEventShareCardLayout(
      { ...def, style: 'otro' },
      EVENT_SHARE_CARD_FORMATS.story,
    );
    expect(geo.style).toBe('festival');
    expect(geo.title).not.toBeNull();
  });

  it('el arrastre solo existe en Festival (foto en cover)', () => {
    expect(EVENT_SHARE_CARD_COVER_STYLES).toEqual(['festival']);
    for (const style of EVENT_SHARE_CARD_COVER_STYLES) {
      const geo = computeEventShareCardLayout(
        buildEventShareCardData(POSADA, { cityName: 'Tepic', style }),
        EVENT_SHARE_CARD_FORMATS.story,
      );
      expect(geo.draggable).toBe(true);
    }
    for (const style of ['libre']) {
      const geo = computeEventShareCardLayout(
        buildEventShareCardData(POSADA, { cityName: 'Tepic', style }),
        EVENT_SHARE_CARD_FORMATS.story,
      );
      expect(geo.draggable).toBe(false);
    }
  });
});

describe('tarjeta para compartir el evento: el canvas dibuja cada estilo (sin DOM)', () => {
  // Sin DOM en vitest: se inyecta un document mínimo con un canvas
  // falso cuyo contexto registra cada llamada.
  function mockCanvas() {
    const calls = [];
    const gradient = { addColorStop: (...a) => calls.push(['addColorStop', ...a]) };
    const ctx = new Proxy(
      {},
      {
        get(_t, prop) {
          if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient;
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

  it('festival en canvas: título en mayúsculas y píldora de precio, sin blur', () => {
    const d = buildEventShareCardData(CONCIERTO, { cityName: 'Guadalajara' });
    const { calls } = drawWithMock(d, EVENT_SHARE_CARD_FORMATS.story);
    // Sin filtro de blur: ningún estilo difumina.
    const filterSets = calls.filter(([k, p]) => k === 'set' && p === 'filter');
    expect(filterSets).toEqual([]);
    const texts = calls.filter(([k]) => k === 'fillText').map((c) => c[1]);
    // El chip y el título se dibujan letra por letra (espaciado), así
    // que el texto unido lleva espacios entre letras: se quitan para
    // comprobar el contenido.
    const joined = texts.join('').replace(/ /g, '');
    expect(joined).toContain('CARLOSRIVERA');
    expect(joined).toContain('Boletosdesde$1200MXN');
  });

  it('Póster libre en canvas: la tarjeta es el póster apaisado 16:9 entre 2 barras negras (1080×788), sin fondo del tema', () => {
    const d = buildEventShareCardData(POSADA, { cityName: 'Tepic', style: 'libre' });
    // Assets con marca propia para distinguir el logo blanco del oscuro.
    const photo = { naturalWidth: 1600, naturalHeight: 900 };
    const logoWhite = { naturalWidth: 400, naturalHeight: 120, white: true };
    const logoDark = { naturalWidth: 400, naturalHeight: 120, white: false };
    const { canvas, calls } = mockCanvas();
    const prevDocument = globalThis.document;
    globalThis.document = { createElement: () => canvas };
    let out;
    try {
      out = drawEventShareCardCanvas(
        { ...d, photoAspect: 16 / 9 },
        EVENT_SHARE_CARD_FORMATS.story,
        { photo, logoWhite, logoDark, appStore: null, googlePlay: null },
      );
    } finally {
      if (prevDocument === undefined) delete globalThis.document;
      else globalThis.document = prevDocument;
    }
    // El canvas mide barra superior (96) + póster (608) + barra
    // inferior (84) = 788, no 1080×608 ni 1080×1920.
    expect(out.width).toBe(1080);
    expect(out.height).toBe(788);
    // El póster llena todo el ancho ENTRE las barras (y=96, 1080×608).
    const draws = calls.filter(([k]) => k === 'drawImage');
    const poster = draws.find(
      (c) =>
        c[1] === photo &&
        Math.abs(c[2]) < 1 &&
        Math.abs(c[3] - 96) < 1 &&
        Math.abs(c[4] - 1080) < 1 &&
        Math.abs(c[5] - 608) < 1,
    );
    expect(poster).toBeDefined();
    // Fondo negro de la tarjeta (las barras): un rectángulo negro de
    // toda la tarjeta; sin fondo del tema (las franjas blancas del
    // bug de Jonathan).
    const themeStops = calls.filter(
      ([k, _o, v]) => k === 'addColorStop' && (v === '#1B1B1B' || v === '#0B0B0B'),
    );
    expect(themeStops).toEqual([]);
    const blackFills = calls.filter(
      ([k, _x, _y, w, h]) => k === 'fillRect' && w === 1080 && h === 788,
    );
    expect(blackFills.length).toBe(1);
    // Sin blur: Póster libre no difumina nada.
    const filterSets = calls.filter(([k, p]) => k === 'set' && p === 'filter');
    expect(filterSets).toEqual([]);
    // Sin degradados sobre el póster: nada tapa la imagen.
    const darkStops = calls.filter(
      ([k, _o, v]) => k === 'addColorStop' && v === 'rgba(0,0,0,0.55)',
    );
    expect(darkStops).toEqual([]);
    // El logo que se dibuja es el blanco, nunca el oscuro, y va en la
    // barra superior (y=20, el aire de la barra), no sobre el póster.
    const logoDraws = draws.filter((c) => c[1] === logoWhite || c[1] === logoDark);
    expect(logoDraws.length).toBe(1);
    expect(logoDraws[0][1]).toBe(logoWhite);
    expect(logoDraws[0][3]).toBe(EVENT_SHARE_CARD_LIBRE_BAR_PAD);
    // Ningún texto del evento (título, fecha, recinto, precio).
    const texts = calls.filter(([k]) => k === 'fillText').map((c) => c[1]);
    expect(texts.join(' ')).not.toContain('Posada Navideña');
    expect(texts.join(' ')).not.toContain('Vie, 18 Dic');
    expect(texts.join(' ')).not.toContain('Gratis');
    // El pie sí va: web + badges.
    expect(texts.join(' ')).toContain('www.citymap.mx');
  });

  it('Póster libre en canvas: el póster horizontal 3:2 del Cascanueces sale 1080×720 entre las barras, sin franjas', () => {
    const d = buildEventShareCardData(POSADA, { cityName: 'Tepic', style: 'libre' });
    // El póster real del Cascanueces: 900×600 (aspecto 1.5).
    const photo = { naturalWidth: 900, naturalHeight: 600 };
    const logoWhite = { naturalWidth: 400, naturalHeight: 120, white: true };
    const logoDark = { naturalWidth: 400, naturalHeight: 120, white: false };
    const { canvas, calls } = mockCanvas();
    const prevDocument = globalThis.document;
    globalThis.document = { createElement: () => canvas };
    let out;
    try {
      out = drawEventShareCardCanvas(
        { ...d, photoAspect: 900 / 600 },
        EVENT_SHARE_CARD_FORMATS.story,
        { photo, logoWhite, logoDark, appStore: null, googlePlay: null },
      );
    } finally {
      if (prevDocument === undefined) delete globalThis.document;
      else globalThis.document = prevDocument;
    }
    // El canvas mide barra superior (96) + póster (720) + barra
    // inferior (84) = 900: la tarjeta abraza el póster horizontal,
    // sin franjas vacías arriba ni abajo (bug de Jonathan, 10 dic 2026).
    expect(out.width).toBe(1080);
    expect(out.height).toBe(900);
    // El póster llena todo el ancho ENTRE las barras (y=96, 1080×720).
    const draws = calls.filter(([k]) => k === 'drawImage');
    const poster = draws.find(
      (c) =>
        c[1] === photo &&
        Math.abs(c[2]) < 1 &&
        Math.abs(c[3] - 96) < 1 &&
        Math.abs(c[4] - 1080) < 1 &&
        Math.abs(c[5] - 720) < 1,
    );
    expect(poster).toBeDefined();
    // Fondo negro de la tarjeta (las barras): un rectángulo negro de
    // toda la tarjeta; sin fondo del tema.
    const blackFills = calls.filter(
      ([k, _x, _y, w, h]) => k === 'fillRect' && w === 1080 && h === 900,
    );
    expect(blackFills.length).toBe(1);
    // El logo que se dibuja es el blanco, nunca el oscuro, y va en la
    // barra superior (y=20), no sobre el póster.
    const logoDraws = draws.filter((c) => c[1] === logoWhite || c[1] === logoDark);
    expect(logoDraws.length).toBe(1);
    expect(logoDraws[0][1]).toBe(logoWhite);
    expect(logoDraws[0][3]).toBe(EVENT_SHARE_CARD_LIBRE_BAR_PAD);
    // El pie sí va: web + badges.
    const texts = calls.filter(([k]) => k === 'fillText').map((c) => c[1]);
    expect(texts.join(' ')).toContain('www.citymap.mx');
  });

  it('Póster libre en canvas: el póster 3:4 del Croquetón sale 1080×1440 entre las barras, completo', () => {
    const d = buildEventShareCardData(POSADA, { cityName: 'Tepic', style: 'libre' });
    // El póster real del Croquetón: 1086×1448 (aspecto 0.75).
    const photo = { naturalWidth: 1086, naturalHeight: 1448 };
    const logoWhite = { naturalWidth: 400, naturalHeight: 120, white: true };
    const logoDark = { naturalWidth: 400, naturalHeight: 120, white: false };
    const { canvas, calls } = mockCanvas();
    const prevDocument = globalThis.document;
    globalThis.document = { createElement: () => canvas };
    let out;
    try {
      out = drawEventShareCardCanvas(
        { ...d, photoAspect: 1086 / 1448 },
        EVENT_SHARE_CARD_FORMATS.story,
        { photo, logoWhite, logoDark, appStore: null, googlePlay: null },
      );
    } finally {
      if (prevDocument === undefined) delete globalThis.document;
      else globalThis.document = prevDocument;
    }
    // El canvas mide barra superior (96) + póster (1440) + barra
    // inferior (84) = 1620, no 1080×1440 ni 1080×1350.
    expect(out.width).toBe(1080);
    expect(out.height).toBe(1620);
    // El póster llena todo el ancho ENTRE las barras, sin recorte.
    const draws = calls.filter(([k]) => k === 'drawImage');
    const poster = draws.find(
      (c) =>
        c[1] === photo &&
        Math.abs(c[2]) < 1 &&
        Math.abs(c[3] - 96) < 1 &&
        Math.abs(c[4] - 1080) < 1 &&
        Math.abs(c[5] - 1440) < 1,
    );
    expect(poster).toBeDefined();
    // Sin fondo del tema: no hay degradado de fondo ni rectángulo que
    // cubra la tarjeta (las franjas blancas del bug de Jonathan).
    const themeStops = calls.filter(
      ([k, _o, v]) => k === 'addColorStop' && (v === '#1B1B1B' || v === '#0B0B0B'),
    );
    expect(themeStops).toEqual([]);
    // Sin degradados sobre el póster: nada tapa la imagen.
    const darkStops = calls.filter(
      ([k, _o, v]) => k === 'addColorStop' && v === 'rgba(0,0,0,0.55)',
    );
    expect(darkStops).toEqual([]);
    // El logo que se dibuja es el blanco, nunca el oscuro, y va en la
    // barra superior (y=20), no sobre el póster.
    const logoDraws = draws.filter((c) => c[1] === logoWhite || c[1] === logoDark);
    expect(logoDraws.length).toBe(1);
    expect(logoDraws[0][1]).toBe(logoWhite);
    expect(logoDraws[0][3]).toBe(EVENT_SHARE_CARD_LIBRE_BAR_PAD);
    // El pie sí va: web + badges.
    const texts = calls.filter(([k]) => k === 'fillText').map((c) => c[1]);
    expect(texts.join(' ')).toContain('www.citymap.mx');
  });

  it('sin foto: sale el bloque con la inicial, no una imagen rota', () => {
    const d = buildEventShareCardData(EXPOSICION, { cityName: 'Puerto Vallarta' });
    const { calls } = drawWithMock(d, EVENT_SHARE_CARD_FORMATS.story, null);
    const texts = calls.filter(([k]) => k === 'fillText').map((c) => c[1]);
    expect(texts).toContain('E');
    expect(texts.join(' ')).not.toContain('Expo Tattoo');
  });
});

describe('tarjeta para compartir el evento: Póster libre (10 dic 2026)', () => {
  it('la proporción del póster: real cuando se conoce, 4:5 por defecto', () => {
    expect(resolveEventShareCardPhotoAspect(undefined)).toBe(4 / 5);
    expect(resolveEventShareCardPhotoAspect(0)).toBe(4 / 5);
    expect(resolveEventShareCardPhotoAspect(-1)).toBe(4 / 5);
    expect(resolveEventShareCardPhotoAspect('x')).toBe(4 / 5);
    expect(resolveEventShareCardPhotoAspect(1.5)).toBe(1.5);
    expect(resolveEventShareCardPhotoAspect(16 / 9)).toBe(16 / 9);
  });

  it('la geometría: barra superior + póster + barra inferior — 1080 de ancho y el alto del póster más las barras, sin bloques de texto', () => {
    // Póster apaisado 16:9 (el ballet de la captura de Jonathan):
    // 96 (barra superior) + 608 (póster) + 84 (barra inferior) = 788,
    // igual en Historia y en Post — el formato no aplica.
    for (const format of [EVENT_SHARE_CARD_FORMATS.story, EVENT_SHARE_CARD_FORMATS.post]) {
      const d = buildEventShareCardData(POSADA, { cityName: 'Tepic', style: 'libre' });
      const geo = computeEventShareCardLayout(
        { ...d, photoAspect: 16 / 9 },
        format,
      );
      expect(geo.style).toBe('libre');
      expect(geo.width).toBe(1080);
      expect(geo.height).toBe(788);
      // Las barras son delgadas: logo (56) + aire (2×20) arriba, pie
      // (44) + aire (2×20) abajo.
      expect(geo.topBar).toEqual({ x: 0, y: 0, w: 1080, h: 96 });
      expect(geo.bottomBar).toEqual({ x: 0, y: 704, w: 1080, h: 84 });
      // El póster va ENTRE las barras, completo y sin nada encima.
      expect(geo.photo).toEqual({ x: 0, y: 96, w: 1080, h: 608, radius: 0 });
      expect(geo.chip).toBeNull();
      expect(geo.title).toBeNull();
      expect(geo.subtitle).toBeNull();
      expect(geo.info).toEqual([]);
      expect(geo.pill).toBeNull();
      expect(geo.barcode).toBeNull();
      expect(geo.draggable).toBe(false);
      expect(geo.logoWhite).toBe(true);
      // Sin degradados sobre el póster: nada lo tapa.
      expect(geo.topScrim).toBeUndefined();
      expect(geo.bottomScrim).toBeUndefined();
      // El logo va dentro de la barra superior (con el aire de la
      // barra arriba y abajo) y nunca sobre el póster.
      expect(geo.logo.y).toBe(geo.topBar.y + EVENT_SHARE_CARD_LIBRE_BAR_PAD);
      expect(geo.logo.y + geo.logo.h).toBeLessThanOrEqual(geo.topBar.y + geo.topBar.h);
      expect(geo.logo.y + geo.logo.h).toBeLessThanOrEqual(geo.photo.y);
      // El pie va dentro de la barra inferior y nunca sobre el póster.
      const footTop = geo.footer.y - geo.footer.size / 2;
      const footBottom = geo.footer.y + geo.footer.size / 2;
      expect(footTop).toBeGreaterThanOrEqual(geo.bottomBar.y);
      expect(footBottom).toBeLessThanOrEqual(geo.bottomBar.y + geo.bottomBar.h);
      expect(footTop).toBeGreaterThanOrEqual(geo.photo.y + geo.photo.h);
      expect(geo.footerRow.y).toBeGreaterThanOrEqual(geo.bottomBar.y);
      expect(geo.footerRow.y + geo.footerRow.h).toBeLessThanOrEqual(
        geo.bottomBar.y + geo.bottomBar.h,
      );
      // El pie es la fila en blanco sobre la barra negra, en los dos
      // temas: misma píldora en Oscura y en Clara.
      expect(geo.footerRow.pill.text).toBe('#FFFFFF');
      expect(geo.footerRow.web.text).toBe('🌐 www.citymap.mx');
    }
    // Póster vertical 4:5 (la Posada): 96 + 1350 + 84 = 1530.
    const vertical = computeEventShareCardLayout(
      { ...buildEventShareCardData(POSADA, { cityName: 'Tepic', style: 'libre' }), photoAspect: 0.8 },
      EVENT_SHARE_CARD_FORMATS.story,
    );
    expect(vertical.width).toBe(1080);
    expect(vertical.height).toBe(1530);
    expect(vertical.photo).toEqual({ x: 0, y: 96, w: 1080, h: 1350, radius: 0 });
    // Sin proporción conocida, 4:5 por defecto: 96 + 1350 + 84 = 1530.
    const def = computeEventShareCardLayout(
      buildEventShareCardData(POSADA, { cityName: 'Tepic', style: 'libre' }),
      EVENT_SHARE_CARD_FORMATS.story,
    );
    expect(def.width).toBe(1080);
    expect(def.height).toBe(1530);
    // En Clara la geometría es la misma: solo cambian los colores.
    const light = computeEventShareCardLayout(
      { ...buildEventShareCardData(POSADA, { cityName: 'Tepic', style: 'libre' }), theme: 'clara', photoAspect: 0.8 },
      EVENT_SHARE_CARD_FORMATS.story,
    );
    expect(light.photo).toEqual(vertical.photo);
    expect(light.logo).toEqual(vertical.logo);
    expect(light.footerRow.pill).toEqual(vertical.footerRow.pill);
    expect(light.logoWhite).toBe(true);
  });

  it('póster 3:4 (el Croquetón de la captura de Jonathan): 1080×1440 entre las barras, logo y pie fuera del póster', () => {
    // El póster real del Croquetón mide 1086×1448 (aspecto 0.75): la
    // tarjeta es 96 + 1440 + 84 = 1620, no 1080×1440 (el póster solo)
    // ni 1080×1350 (el 4:5 por defecto).
    for (const format of [EVENT_SHARE_CARD_FORMATS.story, EVENT_SHARE_CARD_FORMATS.post]) {
      const d = buildEventShareCardData(POSADA, { cityName: 'Tepic', style: 'libre' });
      const geo = computeEventShareCardLayout(
        { ...d, photoAspect: 1086 / 1448 },
        format,
      );
      expect(geo.style).toBe('libre');
      expect(geo.width).toBe(1080);
      expect(geo.height).toBe(1620);
      expect(geo.photo).toEqual({ x: 0, y: 96, w: 1080, h: 1440, radius: 0 });
      expect(geo.topBar).toEqual({ x: 0, y: 0, w: 1080, h: 96 });
      expect(geo.bottomBar).toEqual({ x: 0, y: 1536, w: 1080, h: 84 });
      // El logo va dentro de la barra superior y el pie dentro de la
      // inferior: nada se sale de la tarjeta, nada tapa el póster ni
      // se recorta.
      expect(geo.logo.y).toBe(geo.topBar.y + EVENT_SHARE_CARD_LIBRE_BAR_PAD);
      expect(geo.logo.y + geo.logo.h).toBeLessThanOrEqual(geo.topBar.y + geo.topBar.h);
      expect(geo.logo.y + geo.logo.h).toBeLessThanOrEqual(geo.photo.y);
      const footTop = geo.footer.y - geo.footer.size / 2;
      const footBottom = geo.footer.y + geo.footer.size / 2;
      expect(footTop).toBeGreaterThanOrEqual(geo.bottomBar.y);
      expect(footBottom).toBeLessThanOrEqual(geo.bottomBar.y + geo.bottomBar.h);
      expect(footTop).toBeGreaterThanOrEqual(geo.photo.y + geo.photo.h);
      expect(geo.footerRow.y + geo.footerRow.h).toBeLessThanOrEqual(1620);
    }
  });

  it('póster horizontal 3:2 (el Cascanueces de la captura de Jonathan): 1080×720 entre las barras, sin franjas vacías', () => {
    // El póster real del Cascanueces mide 900×600 (aspecto 1.5): la
    // tarjeta es 96 + 720 + 84 = 900. Con el 4:5 por defecto (1350)
    // la imagen quedaba en una banda angosta con franjas vacías
    // arriba y abajo (captura de Jonathan, 10 dic 2026): el hueco
    // debe abrazar la proporción real, no reservar el alto por
    // defecto.
    for (const format of [EVENT_SHARE_CARD_FORMATS.story, EVENT_SHARE_CARD_FORMATS.post]) {
      const d = buildEventShareCardData(POSADA, { cityName: 'Tepic', style: 'libre' });
      const geo = computeEventShareCardLayout(
        { ...d, photoAspect: 900 / 600 },
        format,
      );
      expect(geo.style).toBe('libre');
      expect(geo.width).toBe(1080);
      expect(geo.height).toBe(900);
      expect(geo.photo).toEqual({ x: 0, y: 96, w: 1080, h: 720, radius: 0 });
      expect(geo.topBar).toEqual({ x: 0, y: 0, w: 1080, h: 96 });
      expect(geo.bottomBar).toEqual({ x: 0, y: 816, w: 1080, h: 84 });
      // La foto ocupa TODO el espacio entre las barras: su alto es
      // exactamente el del póster a 1080 de ancho, sin hueco del tema
      // arriba ni abajo.
      expect(geo.photo.h).toBe(Math.round(1080 / (900 / 600)));
      expect(geo.photo.y).toBe(geo.topBar.h);
      expect(geo.photo.y + geo.photo.h).toBe(geo.bottomBar.y);
      // El logo va dentro de la barra superior y el pie dentro de la
      // inferior: nada se sale de la tarjeta, nada tapa el póster.
      expect(geo.logo.y).toBe(geo.topBar.y + EVENT_SHARE_CARD_LIBRE_BAR_PAD);
      expect(geo.logo.y + geo.logo.h).toBeLessThanOrEqual(geo.topBar.y + geo.topBar.h);
      expect(geo.logo.y + geo.logo.h).toBeLessThanOrEqual(geo.photo.y);
      const footTop = geo.footer.y - geo.footer.size / 2;
      const footBottom = geo.footer.y + geo.footer.size / 2;
      expect(footTop).toBeGreaterThanOrEqual(geo.bottomBar.y);
      expect(footBottom).toBeLessThanOrEqual(geo.bottomBar.y + geo.bottomBar.h);
      expect(footTop).toBeGreaterThanOrEqual(geo.photo.y + geo.photo.h);
      expect(geo.footerRow.y + geo.footerRow.h).toBeLessThanOrEqual(900);
    }
  });

  it('póster horizontal 21:9 (otro aspecto ancho): la tarjeta abraza la proporción, sin franjas', () => {
    const d = buildEventShareCardData(POSADA, { cityName: 'Tepic', style: 'libre' });
    const geo = computeEventShareCardLayout(
      { ...d, photoAspect: 21 / 9 },
      EVENT_SHARE_CARD_FORMATS.story,
    );
    // 96 + 463 (1080 / (21/9) = 462.86 → 463) + 84 = 643.
    expect(geo.width).toBe(1080);
    expect(geo.height).toBe(643);
    expect(geo.photo).toEqual({ x: 0, y: 96, w: 1080, h: 463, radius: 0 });
    expect(geo.photo.y).toBe(geo.topBar.h);
    expect(geo.photo.y + geo.photo.h).toBe(geo.bottomBar.y);
  });

  it('el formato no cambia sus medidas: Historia y Post dan la misma tarjeta', () => {
    const d = buildEventShareCardData(POSADA, { cityName: 'Tepic', style: 'libre' });
    const story = computeEventShareCardLayout(
      { ...d, photoAspect: 16 / 9 },
      EVENT_SHARE_CARD_FORMATS.story,
    );
    const post = computeEventShareCardLayout(
      { ...d, photoAspect: 16 / 9 },
      EVENT_SHARE_CARD_FORMATS.post,
    );
    expect(post.width).toBe(story.width);
    expect(post.height).toBe(story.height);
    expect(post.photo).toEqual(story.photo);
    expect(post.logo).toEqual(story.logo);
    expect(post.footer).toEqual(story.footer);
    expect(post.topBar).toEqual(story.topBar);
    expect(post.bottomBar).toEqual(story.bottomBar);
  });

  it('el nombre de archivo lleva -libre, sin depender del formato', () => {
    expect(
      eventShareCardFileName(POSADA, EVENT_SHARE_CARD_FORMATS.story, 'libre'),
    ).toBe('citymap-evento-posada-navidena-puerta-negra-libre.png');
    expect(
      eventShareCardFileName(POSADA, EVENT_SHARE_CARD_FORMATS.post, 'libre'),
    ).toBe('citymap-evento-posada-navidena-puerta-negra-libre.png');
  });

  it('la plantilla: tamaño del póster más las barras, logo y pie en barras negras, sin degradados sobre el póster ni fondo del tema', () => {
    for (const theme of [undefined, 'clara']) {
      const d = buildEventShareCardData(POSADA, { cityName: 'Tepic', style: 'libre' });
      const html = renderToStaticMarkup(
        <EventShareCardTemplate
          data={theme ? { ...d, theme } : d}
          format={EVENT_SHARE_CARD_FORMATS.story}
        />,
      );
      expect(html).toContain('/logo-brand.png');
      // El logo va en blanco en los dos temas (sobre la barra negra).
      expect(html).toContain('filter:brightness(0) invert(1)');
      // Sin degradados sobre el póster: nada tapa la imagen (el logo
      // y el pie van en las barras, fuera de ella).
      expect(html).not.toContain('rgba(0,0,0,0.55)');
      expect(html).not.toContain('linear-gradient(180deg, rgba(0,0,0,0.55)');
      expect(html).not.toContain('linear-gradient(0deg, rgba(0,0,0,0.55)');
      // El póster completo (contain), sin recorte.
      expect(html).toContain('object-fit:contain');
      // La tarjeta mide barra superior (96) + póster (1350) + barra
      // inferior (84) = 1530 en el render estático (4:5 por defecto,
      // sin carga real), no 1080×1350 ni 1080×1920.
      expect(html).toContain('width:1080px');
      expect(html).toContain('height:1530px');
      // Las barras son negras: fondo negro en la tarjeta y en las 2
      // barras.
      expect(html).toContain('background:#000000');
      // Sin fondo del tema: el degradado del tema no aparece (las
      // franjas blancas del bug de Jonathan).
      expect(html).not.toContain('linear-gradient(180deg, #1B1B1B');
      expect(html).not.toContain('linear-gradient(180deg, #FFFFFF');
      // Pie con las 3 opciones en una fila.
      expect(html).toContain('🌐 www.citymap.mx');
      expect(html).toContain('/badges/app-store.svg');
      expect(html).toContain('/badges/google-play.svg');
      // Nada de texto del evento sobre el póster.
      expect(html).not.toContain('Posada Navideña');
      expect(html).not.toContain('Vie, 18 Dic');
      expect(html).not.toContain('Puerta Negra Cantina');
      expect(html).not.toContain('Gratis');
    }
  });

  it('la plantilla con la proporción real 3:4 mide 1080×1620 y el pie queda en la barra inferior (sin recorte)', () => {
    // El bug de Jonathan (10 dic 2026): la vista previa calculaba el
    // alto con el 4:5 por defecto (1350) y el póster 3:4 (1440) se
    // recortaba por abajo con el pie a medias. Con la proporción real
    // en el dato, la plantilla mide 96 + 1440 + 84 = 1620 y el pie
    // queda en la barra inferior, fuera del póster.
    for (const theme of [undefined, 'clara']) {
      const d = buildEventShareCardData(POSADA, { cityName: 'Tepic', style: 'libre' });
      const html = renderToStaticMarkup(
        <EventShareCardTemplate
          data={
            theme
              ? { ...d, theme, photoAspect: 1086 / 1448 }
              : { ...d, photoAspect: 1086 / 1448 }
          }
          format={EVENT_SHARE_CARD_FORMATS.story}
        />,
      );
      expect(html).toContain('width:1080px');
      expect(html).toContain('height:1620px');
      expect(html).not.toContain('height:1530px');
      // El pie (web + badges) va en la barra inferior: su borde
      // inferior no pasa de 1620 y empieza después del póster.
      const geo = computeEventShareCardLayout(
        { ...d, photoAspect: 1086 / 1448 },
        EVENT_SHARE_CARD_FORMATS.story,
      );
      expect(geo.footerRow.y).toBeGreaterThanOrEqual(geo.bottomBar.y);
      expect(geo.footerRow.y + geo.footerRow.h).toBeLessThanOrEqual(1620);
      expect(html).toContain('🌐 www.citymap.mx');
      expect(html).toContain('/badges/app-store.svg');
      expect(html).toContain('/badges/google-play.svg');
      expect(html).toContain('/logo-brand.png');
    }
  });

  it('la plantilla con la proporción real 3:2 mide 1080×900, sin franjas vacías', () => {
    // El Cascanueces (900×600, aspecto 1.5): 96 + 720 + 84 = 900.
    // Con el 4:5 por defecto la plantilla medía 1530 y la imagen
    // quedaba en una banda angosta con franjas vacías arriba y abajo
    // (captura de Jonathan, 10 dic 2026).
    for (const theme of [undefined, 'clara']) {
      const d = buildEventShareCardData(POSADA, { cityName: 'Tepic', style: 'libre' });
      const html = renderToStaticMarkup(
        <EventShareCardTemplate
          data={theme ? { ...d, theme, photoAspect: 900 / 600 } : { ...d, photoAspect: 900 / 600 }}
          format={EVENT_SHARE_CARD_FORMATS.story}
        />,
      );
      expect(html).toContain('width:1080px');
      expect(html).toContain('height:900px');
      expect(html).not.toContain('height:1530px');
      expect(html).toContain('🌐 www.citymap.mx');
      expect(html).toContain('/logo-brand.png');
    }
  });

  it('sin foto: sale el bloque con la inicial dentro del área del póster, con logo y pie', () => {
    const d = buildEventShareCardData(EXPOSICION, { cityName: 'Puerto Vallarta', style: 'libre' });
    const html = renderToStaticMarkup(
      <EventShareCardTemplate data={d} format={EVENT_SHARE_CARD_FORMATS.story} />,
    );
    expect(html).toContain('>E</span>');
    expect(html).toContain('/logo-brand.png');
    expect(html).toContain('🌐 www.citymap.mx');
    expect(html).not.toContain('Expo Tattoo');
  });
});

describe('tarjeta para compartir el evento: selector de estilo en la hoja (10 dic 2026)', () => {
  const sheet = read('../components/EventShareCardSheet.jsx');

  it('la hoja ofrece «Estilo» solo con los 2 estilos en chips con scroll, sin Automático', () => {
    expect(sheet).toContain('Estilo');
    expect(sheet).toContain('EVENT_SHARE_CARD_STYLE_LIST');
    expect(sheet).toContain("useState('festival')");
    expect(sheet).toContain('setStyleId');
    expect(sheet).toContain("overflowX: 'auto'");
    // Los 2 estilos salen de la lista, no hardcodeados uno por uno.
    expect(sheet).toContain('EVENT_SHARE_CARD_STYLE_LIST.map');
    // Sin chip «Automático» (borrado el 10 dic 2026, Jonathan): ni el
    // chip, ni el estado 'auto', ni el sufijo viejo.
    expect(sheet).not.toContain('Automático');
    expect(sheet).not.toContain("useState('auto')");
    expect(sheet).not.toContain('key="auto"');
    expect(sheet).not.toContain('Automático ·');
    expect(sheet).not.toContain('EVENT_SHARE_CARD_STYLE_LIST.find((s) => s.id === autoStyle)');
  });

  it('la vista previa de Póster libre crece con la proporción real del póster (sin recorte)', () => {
    // Causa raíz del recorte (captura de Jonathan, 10 dic 2026): la
    // hoja calculaba el alto de la vista previa con el 4:5 por
    // defecto y la plantilla crecía a la proporción real al cargar la
    // foto, así el hueco con overflow oculto cortaba el pie por abajo.
    // La plantilla sube la proporción medida a la hoja (onPhotoAspect)
    // y el dato la lleva para que el hueco use el alto real.
    expect(sheet).toContain('onPhotoAspect');
    expect(sheet).toContain('const [photoAspect, setPhotoAspect] = useState(null)');
    expect(sheet).toContain('onPhotoAspect={setPhotoAspect}');
    expect(sheet).toContain('if (isLibre && photoAspect) exportData = { ...exportData, photoAspect }');
    const template = read('../components/EventShareCardTemplate.jsx');
    expect(template).toContain('onPhotoAspect');
    expect(template).toContain('onLoad={(e) => measurePhoto(e.currentTarget)}');
  });

  it('la proporción se mide precargando la foto en la hoja (también si ya está en caché), no solo con el onLoad de la plantilla', () => {
    // Causa raíz de las franjas vacías (captura de Jonathan, 10 dic
    // 2026): el póster horizontal del Cascanueces (900×600) se quedaba
    // en el 4:5 por defecto porque la única medición era el onLoad
    // del <img> de la plantilla, que se pierde cuando la imagen ya
    // está en caché: la hoja se abre desde la ficha, donde el póster
    // ya se mostró, y el <img> monta completo sin disparar load. La
    // hoja precarga la misma miniatura que dibuja la plantilla y mide
    // también si ya está completa (img.complete), en useLayoutEffect
    // para que el hueco nazca con el alto real, sin salto.
    expect(sheet).toContain('useLayoutEffect');
    expect(sheet).toContain('new Image()');
    expect(sheet).toContain('img.complete');
    expect(sheet).toContain('getThumbUrl(data.photoUrl, 1080)');
    expect(sheet).toContain('img.naturalWidth');
    expect(sheet).toContain('img.naturalHeight');
    expect(sheet).toContain("setPhotoAspect(img.naturalWidth / img.naturalHeight)");
    // Ya no hay un efecto que solo olvide la proporción sin medir la
    // nueva al cambiar la foto.
    expect(sheet).not.toContain(
      "useEffect(() => {\n    setPhotoAspect(null);\n  }, [data.photoUrl]);",
    );
    const template = read('../components/EventShareCardTemplate.jsx');
    // La plantilla también mide si la imagen ya está completa al
    // montar (ref), no solo con onLoad.
    expect(template).toContain('el.complete');
    expect(template).toContain('el.naturalWidth');
    expect(template).toContain('el.naturalHeight');
    expect(template).toContain('onPhotoAspect?.(a)');
    // El onLoad sigue como respaldo para la carga en red, midiendo con
    // la misma función que el ref.
    expect(template).toContain('onLoad={(e) => measurePhoto(e.currentTarget)}');
  });

  it('por defecto el estilo es Festival; al elegir uno, ese manda', () => {
    expect(sheet).toContain("useState('festival')");
    expect(sheet).toContain('resolveEventShareCardStyle(styleId)');
    expect(sheet).not.toContain("styleId === 'auto'");
    expect(sheet).not.toContain('eventShareCardStyle(event)');
    expect(sheet).toContain('buildEventShareCardData(event, { cityName, style })');
    expect(sheet).toContain('exportData = { ...exportData, theme: themeId, photoOffset }');
  });

  it('el arrastre solo se ofrece en los estilos con foto en cover', () => {
    expect(sheet).toContain('previewLayout.draggable');
    expect(sheet).toContain('const canDragPhoto =');
    expect(sheet).toContain('!photoFailed && previewLayout.draggable');
  });

  it('en Póster libre el formato se deshabilita: no aplica y la vista previa usa las medidas del layout', () => {
    expect(sheet).toContain("const isLibre = style === 'libre'");
    expect(sheet).toContain('disabled={isLibre}');
    expect(sheet).toContain('Póster libre usa el tamaño del póster, sin formato fijo.');
    // La vista previa usa las medidas del layout (que en Libre son
    // las del póster), no las del formato.
    expect(sheet).toContain('const previewScale = PREVIEW_W / previewLayout.width');
    expect(sheet).toContain('const previewH = Math.round(previewLayout.height * previewScale)');
    expect(sheet).toContain('width: previewLayout.width');
    expect(sheet).toContain('height: previewLayout.height');
    // El archivo de Póster libre lleva su propio sufijo.
    expect(sheet).toContain('eventShareCardFileName(event, format, style)');
  });
});
