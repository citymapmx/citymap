import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  buildEventShareCardData,
  computeEventShareCardLayout,
  defaultEventShareCardOptionId,
  eventShareCardFileName,
  eventShareCardOptionsForEvent,
  resolveEventShareCardOption,
  EVENT_SHARE_CARD_FORMAT_LIST,
  EVENT_SHARE_CARD_OPTION_LIST,
} from '../lib/eventShareCard.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Carrusel de opciones al compartir un evento (13 dic 2026, Jonathan:
// «es un poco confuso la selección y es mejor que sea como un carrusel
// donde lo deslices para ver las opciones y abajo la descripción de
// cómo lo puedes usar»). Fuera los tres selectores sueltos (formato,
// tema y estilo): cada tarjeta del carrusel es una opción completa ya
// combinada, con vista previa real y descripción de uso abajo. La
// opción visible es la que se comparte/exporta, con las mismas
// dimensiones de siempre.

const CONCIERTO = {
  title: 'CARLOS RIVERA - FIESTAS DE OCTUBRE',
  event_category: 'Concierto',
  date: '2026-11-02',
  time: '21:00',
  venue_name: 'Auditorio Telmex',
  city_slug: 'zapopan',
  price: 'Boletos desde $1200 MXN',
  img_url: 'https://example.com/poster.jpg',
};

const PARTIDO = {
  title: 'Chivas vs América — Liga MX',
  event_category: 'Deportes',
  date: '2027-04-10',
  venue_name: 'Estadio Akron',
  city_slug: 'zapopan',
};

describe('compartir en carrusel: opciones combinadas', () => {
  it('son 5 opciones en orden: Historia/Post × Oscura/Clara + Póster libre', () => {
    expect(EVENT_SHARE_CARD_OPTION_LIST.map((o) => o.id)).toEqual([
      'historia-oscura',
      'historia-clara',
      'post-oscura',
      'post-clara',
      'poster-libre',
    ]);
    expect(EVENT_SHARE_CARD_OPTION_LIST.map((o) => o.label)).toEqual([
      'Historia · Oscura',
      'Historia · Clara',
      'Post · Oscura',
      'Post · Clara',
      'Póster libre',
    ]);
    // Cada opción ya trae formato + tema + estilo combinados: no hay
    // nada más que elegir en la hoja.
    for (const o of EVENT_SHARE_CARD_OPTION_LIST) {
      expect(['story', 'post']).toContain(o.formatId);
      expect(['oscura', 'clara']).toContain(o.themeId);
      expect(['festival', 'libre']).toContain(o.styleId);
    }
    const libre = resolveEventShareCardOption('poster-libre');
    expect(libre.styleId).toBe('libre');
    expect(libre.sizeLabel).toBe('Tamaño del póster');
  });

  it('cada opción trae su tamaño y la descripción de cómo se puede usar', () => {
    const byId = Object.fromEntries(
      EVENT_SHARE_CARD_OPTION_LIST.map((o) => [o.id, o]),
    );
    expect(byId['historia-oscura'].sizeLabel).toBe('1080 × 1920');
    expect(byId['historia-clara'].sizeLabel).toBe('1080 × 1920');
    expect(byId['post-oscura'].sizeLabel).toBe('1080 × 1350');
    expect(byId['post-clara'].sizeLabel).toBe('1080 × 1350');
    for (const o of EVENT_SHARE_CARD_OPTION_LIST) {
      expect(o.description.length).toBeGreaterThan(40);
    }
    expect(byId['historia-oscura'].description).toContain('historias de Instagram');
    expect(byId['historia-oscura'].description).toContain('WhatsApp');
    expect(byId['historia-clara'].description).toContain('fondo claro');
    expect(byId['post-oscura'].description).toContain('feed de Instagram');
    expect(byId['post-clara'].description).toContain('WhatsApp');
    expect(byId['poster-libre'].description).toContain('sin recortar');
    expect(byId['poster-libre'].description).toContain('tamaño del póster');
  });

  it('la opción visible exporta con las dimensiones de siempre', () => {
    for (const o of EVENT_SHARE_CARD_OPTION_LIST) {
      const format = EVENT_SHARE_CARD_FORMAT_LIST.find(
        (f) => f.id === o.formatId,
      );
      let data = buildEventShareCardData(CONCIERTO, {
        cityName: 'Zapopan',
        style: o.styleId,
      });
      data = { ...data, theme: o.themeId, photoAspect: 1 };
      const layout = computeEventShareCardLayout(data, format);
      expect(layout.width).toBe(1080);
      if (o.formatId === 'story' && o.styleId === 'festival') {
        expect(layout.height).toBe(1920);
      }
      if (o.formatId === 'post') {
        expect(layout.height).toBe(1350);
      }
      if (o.styleId === 'libre') {
        // Póster cuadrado: 1080 de póster + las dos barras.
        expect(layout.height).toBeGreaterThan(1080);
      }
      expect(layout.theme.id).toBe(o.themeId);
    }
    // El nombre de archivo sigue distinguiendo Post y Póster libre.
    const post = resolveEventShareCardOption('post-oscura');
    const postFormat = EVENT_SHARE_CARD_FORMAT_LIST.find(
      (f) => f.id === post.formatId,
    );
    expect(eventShareCardFileName(CONCIERTO, postFormat, post.styleId)).toMatch(
      /-post\.png$/,
    );
    expect(
      eventShareCardFileName(CONCIERTO, postFormat, 'libre'),
    ).toMatch(/-libre\.png$/);
  });

  it('un id desconocido cae en Historia · Oscura, la de siempre', () => {
    expect(resolveEventShareCardOption('otro').id).toBe('historia-oscura');
    expect(resolveEventShareCardOption(undefined).id).toBe('historia-oscura');
    expect(resolveEventShareCardOption(' POST-CLARA ').id).toBe('post-clara');
  });
});

describe('compartir en carrusel: opción inicial', () => {
  it('evento normal abre en Historia · Oscura, como siempre', () => {
    expect(defaultEventShareCardOptionId(CONCIERTO)).toBe('historia-oscura');
    expect(defaultEventShareCardOptionId(null)).toBe('historia-oscura');
  });

  it('partido sin foto abre en «Post para Instagram» (el póster deportivo B/D)', () => {
    expect(defaultEventShareCardOptionId(PARTIDO)).toBe('post-oscura');
  });

  it('partido con foto elegida abre en Historia: la foto manda', () => {
    expect(
      defaultEventShareCardOptionId({
        ...PARTIDO,
        img_url: 'https://example.com/foto.jpg',
      }),
    ).toBe('historia-oscura');
  });

  it('deportivo genérico (sin «vs») abre en Historia, como antes', () => {
    expect(
      defaultEventShareCardOptionId({
        ...PARTIDO,
        title: 'Maratón de Guadalajara 2027',
      }),
    ).toBe('historia-oscura');
  });
});

describe('compartir en carrusel: sin tarjetas duplicadas', () => {
  // 13 dic 2026, Jonathan (capturas): «Estas muestran lo mismo borra
  // una y ponle otro nombre a la tarjeta». En un deportivo sin foto
  // Post · Clara y Post · Oscura mostraban el mismo póster B/D.
  it('deportivo sin foto: 4 opciones, una sola Post renombrada', () => {
    const options = eventShareCardOptionsForEvent(PARTIDO);
    expect(options.map((o) => o.id)).toEqual([
      'historia-oscura',
      'historia-clara',
      'post-oscura',
      'poster-libre',
    ]);
    expect(options.map((o) => o.label)).toEqual([
      'Historia · Oscura',
      'Historia · Clara',
      'Post para Instagram',
      'Póster libre',
    ]);
    const post = options.find((o) => o.id === 'post-oscura');
    expect(post.formatId).toBe('post');
    expect(post.sizeLabel).toBe('1080 × 1350');
    expect(post.description).toContain('póster deportivo completo');
    expect(post.description).toContain('feed de Instagram');
    expect(post.description).not.toContain('Fondo oscuro');
    expect(post.description).not.toContain('fondo claro');
    // La lista base no se muta: el evento normal sigue con sus 5.
    expect(EVENT_SHARE_CARD_OPTION_LIST).toHaveLength(5);
    expect(resolveEventShareCardOption('post-oscura').label).toBe('Post · Oscura');
  });

  it('serie y Fórmula 1 sin foto también quedan con una sola Post', () => {
    const serie = {
      ...PARTIDO,
      title: 'Charros de Jalisco vs Naranjeros de Hermosillo — LMP 2026-27',
      date: '2026-12-18',
      end_date: '2026-12-20',
    };
    const gp = {
      ...PARTIDO,
      title: 'Gran Premio de México 2027 — Fórmula 1',
    };
    for (const ev of [serie, gp]) {
      const labels = eventShareCardOptionsForEvent(ev).map((o) => o.label);
      expect(labels).toContain('Post para Instagram');
      expect(labels).not.toContain('Post · Clara');
      expect(labels).toHaveLength(4);
    }
  });

  it('evento normal, deportivo con foto y genérico conservan las 5', () => {
    const conFoto = { ...PARTIDO, img_url: 'https://example.com/foto.jpg' };
    const generico = { ...PARTIDO, title: 'Maratón de Guadalajara 2027' };
    const normalSinFoto = { ...CONCIERTO, img_url: null };
    for (const ev of [CONCIERTO, normalSinFoto, conFoto, generico, null]) {
      expect(eventShareCardOptionsForEvent(ev)).toBe(EVENT_SHARE_CARD_OPTION_LIST);
    }
  });

  it('si la foto elegida falla, la duplicada se quita igual', () => {
    const conFoto = { ...PARTIDO, img_url: 'https://example.com/foto.jpg' };
    const labels = eventShareCardOptionsForEvent(conFoto, {
      photoFailed: true,
    }).map((o) => o.label);
    expect(labels).toContain('Post para Instagram');
    expect(labels).not.toContain('Post · Clara');
  });

  it('Historia clara/oscura sí se distinguen en deportivos y normales', () => {
    // El fondo (y el texto) de la tarjeta cambia con el tema: solo
    // Post deportivo ignoraba el tema, porque la tarjeta completa
    // es el póster B/D con su propio fondo.
    const story = EVENT_SHARE_CARD_FORMAT_LIST.find((f) => f.id === 'story');
    const post = EVENT_SHARE_CARD_FORMAT_LIST.find((f) => f.id === 'post');
    for (const ev of [PARTIDO, CONCIERTO]) {
      const data = buildEventShareCardData(ev, { cityName: 'Zapopan' });
      const oscura = computeEventShareCardLayout(
        { ...data, theme: 'oscura' },
        story,
      );
      const clara = computeEventShareCardLayout(
        { ...data, theme: 'clara' },
        story,
      );
      expect(clara.palette.bg).not.toEqual(oscura.palette.bg);
      expect(clara.palette.text).not.toBe(oscura.palette.text);
    }
    // En Post normal clara/oscura también difieren; en Post
    // deportivo sin foto el layout es el póster completo y el tema
    // no pinta nada (por eso esa tarjeta era la duplicada).
    const normal = buildEventShareCardData(CONCIERTO, { cityName: 'Zapopan' });
    expect(
      computeEventShareCardLayout({ ...normal, theme: 'clara' }, post).palette.bg,
    ).not.toEqual(
      computeEventShareCardLayout({ ...normal, theme: 'oscura' }, post).palette.bg,
    );
    const partido = buildEventShareCardData(PARTIDO, { cityName: 'Zapopan' });
    const postOscura = computeEventShareCardLayout(
      { ...partido, theme: 'oscura' },
      post,
    );
    const postClara = computeEventShareCardLayout(
      { ...partido, theme: 'clara' },
      post,
    );
    expect(postOscura.sportsShare).toBeTruthy();
    expect(postClara.sportsShare).toEqual(postOscura.sportsShare);
    expect(postClara.logoWhite).toBe(postOscura.logoWhite);
  });
});

describe('compartir en carrusel: cableado de la hoja', () => {
  const sheet = read('../components/EventShareCardSheet.jsx');

  it('ya no hay tres selectores sueltos que se pisen entre sí', () => {
    expect(sheet).not.toContain('setFormatId');
    expect(sheet).not.toContain('setThemeId');
    expect(sheet).not.toContain('setStyleId');
    expect(sheet).not.toContain('EVENT_SHARE_CARD_THEME_LIST.map');
    expect(sheet).not.toContain('EVENT_SHARE_CARD_STYLE_LIST.map');
    expect(sheet).not.toContain('Selector de formato');
    expect(sheet).not.toContain('disabled={isLibre}');
  });

  it('el carrusel desliza, sigue al dedo y da la vuelta con clones', () => {
    expect(sheet).toContain('eventShareCardOptionsForEvent(event, { photoFailed })');
    expect(sheet).toContain('Desliza para ver las opciones');
    expect(sheet).toContain('onCarouselPointerDown');
    expect(sheet).toContain('onCarouselPointerMove');
    expect(sheet).toContain('onCarouselPointerEnd');
    expect(sheet).toContain('SWIPE_MIN_PX');
    expect(sheet).toContain('goOption(start.dx < 0 ? 1 : -1)');
    // Pista con clones en los extremos (bucle sin barrer hacia atrás).
    expect(sheet).toContain('trackSlides');
    expect(sheet).toContain('...options.map(slideFor)');
    expect(sheet).toContain('{options.map((o, n) => (');
    expect(sheet).not.toContain('EVENT_SHARE_CARD_OPTION_LIST');
    // Selección por id: si Post · Clara desaparece (foto fallida),
    // la visible cae en «Post para Instagram», sin saltar de tarjeta.
    expect(sheet).toContain('selectedOptionId');
    expect(sheet).toContain("options.findIndex((o) => o.id === 'post-oscura')");
    expect(sheet).toContain('translateX(${-trackPos * PREVIEW_W');
    expect(sheet).toContain('aria-roledescription="carrusel"');
  });

  it('accesible sin swipe: botones anterior/siguiente y puntos tocables', () => {
    expect(sheet).toContain('aria-label="Opción anterior"');
    expect(sheet).toContain('aria-label="Opción siguiente"');
    expect(sheet).toContain('onClick={() => goOption(-1)}');
    expect(sheet).toContain('onClick={() => goOption(1)}');
    expect(sheet).toContain('aria-label={`Opción ${o.label}`}');
    expect(sheet).toContain('onClick={() => goToOption(n)}');
    expect(sheet).toContain('aria-live="polite"');
  });

  it('abajo va el nombre, el tamaño y la descripción de uso de la visible', () => {
    expect(sheet).toContain('{option.label}');
    expect(sheet).toContain('{option.sizeLabel}');
    expect(sheet).toContain('{option.description}');
  });

  it('cada tarjeta pinta su vista previa real con su formato y tema', () => {
    expect(sheet).toContain('slideFor');
    expect(sheet).toContain('style: o.styleId');
    expect(sheet).toContain('theme: o.themeId');
    expect(sheet).toContain('<EventShareCardTemplate');
    expect(sheet).toContain('data={slide.data}');
    expect(sheet).toContain('format={slide.format}');
    // La proporción del póster viaja en la tarjeta de Póster libre
    // aunque no sea la visible, para que no se recorte al llegar.
    expect(sheet).toContain("o.styleId === 'libre' && photoAspect");
  });

  it('la opción visible es la que se comparte; imagen y enlace se quedan', () => {
    expect(sheet).toContain('const option = options[optionIndex]');
    expect(sheet).toContain('defaultEventShareCardOptionId(event)');
    expect(sheet).toContain('exportEventShareCardPng(dataToExport, format)');
    expect(sheet).toContain('eventShareCardFileName(event, format, style)');
    expect(sheet).toContain('Compartir imagen');
    expect(sheet).toContain('Compartir enlace');
  });

  it('el gesto vertical sigue reposicionando la foto en cover', () => {
    expect(sheet).toContain("start.mode = 'photo'");
    expect(sheet).toContain('previewLayout.draggable');
    expect(sheet).toContain('clampPhotoOffset');
    expect(sheet).toContain('Centrar foto');
  });
});
