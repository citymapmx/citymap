import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TRANSLATIONS, ensureEnglishTranslations, translateDynamicStatus } from '../lib/i18n.js';
import Gallery from '../components/Gallery.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// F1-P2 (claves faltantes) + F1-P3 (restos hardcodeados de la ficha),
// 4 dic 2026. La interfaz de la ficha ya estaba traducida; lo que
// quedaba en español eran 3 claves usadas con fallback español y
// varios textos hardcodeados (Cargando, Sin fotografías, estado del
// menú, aria-labels). La descripción y la dirección siguen en español
// por datos (F1-P1, columnas _en pendientes).
beforeAll(async () => {
  await ensureEnglishTranslations();
});

const P2_KEYS = {
  detalle_sin_resenas: ['Sin reseñas aún', 'No reviews yet'],
  eventos_hora_por_confirmar: ['Hora por confirmar', 'Time to be confirmed'],
  eventos_precio_no_publicado: ['Precio no publicado', 'Price not published'],
};

const P3_KEYS = {
  detalle_cargando: ['Cargando…', 'Loading…'],
  detalle_cargando_tarjeta: ['Cargando tarjeta...', 'Loading card...'],
  detalle_sin_fotografias: ['Sin fotografías', 'No photos'],
  detalle_galeria_foto_anterior: ['Foto anterior', 'Previous photo'],
  detalle_galeria_foto_siguiente: ['Foto siguiente', 'Next photo'],
  detalle_galeria_foto_de: ['Foto ${n} de la galería', 'Photo ${n} of the gallery'],
  detalle_galeria_foto_n_de_total: ['Foto ${n} de ${total}', 'Photo ${n} of ${total}'],
  detalle_galeria_evento: ['Evento', 'Event'],
  detalle_galeria_pagina: ['Página ${n}', 'Page ${n}'],
  detalle_ver_ubicacion_mapa: ['Ver ubicación en el mapa', 'View location on the map'],
  detalle_mapa_de: ['Mapa de ${lugar}', 'Map of ${lugar}'],
  detalle_el_negocio: ['el negocio', 'the business'],
  'previa cita': ['Previa cita', 'By appointment'],
};

describe('F1-P2: las claves faltantes de la ficha existen en ambos idiomas', () => {
  it.each(Object.entries(P2_KEYS))('%s tiene valor en es y en', (key, [es, en]) => {
    expect(TRANSLATIONS.es[key]).toBe(es);
    expect(TRANSLATIONS.en[key]).toBe(en);
  });

  it('las claves se usan con t() en los sitios del reporte', () => {
    const detail = read('../views/DetailView.jsx');
    expect(detail).toContain("t('detalle_sin_resenas', 'Sin reseñas aún')");
    const eventInfo = read('../components/detail/EventInformation.jsx');
    expect(eventInfo).toContain('eventos_hora_por_confirmar');
    expect(eventInfo).toContain('eventos_precio_no_publicado');
    const eventsView = read('../views/EventsView.jsx');
    expect(eventsView).toContain('eventos_hora_por_confirmar');
    expect(eventsView).toContain('eventos_precio_no_publicado');
  });
});

describe('F1-P3: las claves nuevas existen en ambos idiomas', () => {
  it.each(Object.entries(P3_KEYS))('%s tiene valor en es y en', (key, [es, en]) => {
    expect(TRANSLATIONS.es[key]).toBe(es);
    expect(TRANSLATIONS.en[key]).toBe(en);
  });
});

describe('F1-P3: ningún resto hardcodeado en español en la ficha', () => {
  it('DetailView: los fallbacks de Suspense usan t()', () => {
    const src = read('../views/DetailView.jsx');
    expect(src).toContain("t('detalle_cargando_tarjeta', 'Cargando tarjeta...')");
    expect(src).toContain("t('detalle_cargando', 'Cargando…')");
    expect(src).not.toContain('}}>Cargando tarjeta...</div>');
    expect(src).not.toContain('}}>Cargando…</div>');
  });

  it('Gallery: sin fotografías, flechas y puntos usan translate()', () => {
    const src = read('../components/Gallery.jsx');
    expect(src).toContain("import { useTranslation } from \"../hooks/useTranslation.js\"");
    expect(src).toContain("translate('detalle_sin_fotografias', 'Sin fotografías')");
    expect(src).toContain("translate('detalle_galeria_foto_anterior', 'Foto anterior')");
    expect(src).toContain("translate('detalle_galeria_foto_siguiente', 'Foto siguiente')");
    expect(src).toContain("translate('detalle_galeria_fotos', 'Fotos de la galería')");
    expect(src).toContain("translate('detalle_galeria_foto_n_de_total', 'Foto ${n} de ${total}'");
    expect(src).toContain("translate('detalle_galeria_foto_de', 'Foto ${n} de la galería'");
    expect(src).not.toContain('aria-label="Foto anterior"');
    expect(src).not.toContain('aria-label="Foto siguiente"');
    expect(src).not.toContain('>Sin fotografías<');
    expect(src).not.toContain('`Foto ${j + 1} de ${total}`');
    expect(src).not.toContain('`Foto ${i + 1} de la galería`');
  });

  it('BusinessMapPreview: aria-label y alt usan t()', () => {
    const src = read('../components/detail/BusinessMapPreview.jsx');
    expect(src).toContain("import { useTranslation } from '../../hooks/useTranslation.js'");
    expect(src).toContain("t('detalle_ver_ubicacion_mapa', 'Ver ubicación en el mapa')");
    expect(src).toContain("t('detalle_mapa_de', 'Mapa de ${lugar}'");
    expect(src).toContain("t('detalle_el_negocio', 'el negocio')");
    expect(src).not.toContain('aria-label="Ver ubicación en el mapa"');
    expect(src).not.toContain("`Mapa de ${business.name || 'el negocio'}`");
  });

  it('GalleryModals: las etiquetas de foto usan t()', () => {
    const src = read('../components/GalleryModals.jsx');
    expect(src).toContain("import { useTranslation } from '../hooks/useTranslation.js'");
    expect(src).toContain("t('detalle_galeria_evento', 'Evento')");
    expect(src).toContain("t('detalle_galeria_pagina', 'Página ${n}'");
    expect(src).not.toContain('label: "Evento"');
    expect(src).not.toContain('label: `Página ${i+1}`');
  });
});

describe('F1-P3: el estado del menú se traduce (y ya no recorta el texto)', () => {
  it('BusinessStore normaliza cadena o arreglo antes de traducir', () => {
    const src = read('../components/store/BusinessStore.jsx');
    expect(src).toContain("import { useTranslation } from '../../hooks/useTranslation.js'");
    // text[0] sobre una cadena daba solo la primera letra («A»/«C»):
    // un negocio con menú y sin horario mostraba «A» en vez de «Abierto ahora».
    expect(src).not.toContain('scheduleInfo?.text?.[0]');
    expect(src).toContain('Array.isArray(scheduleInfo?.text) ? scheduleInfo.text[0] : scheduleInfo?.text');
    expect(src).toContain('if (raw) return t(raw);');
    expect(src).toContain("t('home_abierto_ahora', 'Abierto ahora')");
    expect(src).toContain("t('cerrado', 'Cerrado')");
  });

  it('todos los textos que puede devolver getSmartScheduleInfo se traducen en inglés', () => {
    // Planos (claves de diccionario): los dinámicos con hora los cubre
    // translateDynamicStatus; el de cita previa es la clave nueva.
    expect(TRANSLATIONS.en['abierto ahora']).toBe('Open now');
    expect(TRANSLATIONS.en['abierto 24/7']).toBe('Open 24/7');
    expect(TRANSLATIONS.en['previa cita']).toBe('By appointment');
    expect(TRANSLATIONS.en['cerrado']).toBe('Closed');
    expect(translateDynamicStatus('Cierra pronto (45m)', 'en')).toBe('Closing soon (45m)');
    expect(translateDynamicStatus('Abre pronto (30m)', 'en')).toBe('Opening soon (30m)');
    expect(translateDynamicStatus('Cerrado, abre hoy a las 9:00am', 'en'))
      .toBe('Closed, opens today at 9:00am');
    expect(translateDynamicStatus('Cerrado, abre mañana a las 9:00am', 'en'))
      .toBe('Closed, opens tomorrow at 9:00am');
  });
});

describe('F1-P3: la galería sin fotos renderiza el texto traducido', () => {
  // En vivo la sección de la galería no se monta cuando photos=[]:
  // GalleryLayout devuelve null (verificado en Cenaduría Doña Guille,
  // 4 dic). El estado vacío de Gallery sí se alcanza cuando el visor
  // recibe una foto sin url, así que se verifica por render, no en vivo.
  // El render en inglés no se puede asertar aquí: renderToStaticMarkup
  // lee el snapshot inicial del store (zustand, SSR) y el `lang` inicial
  // es 'es' en el entorno de test; el valor en inglés de la clave ya
  // está cubierto por el test de diccionarios y el mecanismo t() en
  // inglés está verificado en vivo (Time to be confirmed, Open now).
  it('sin fotos muestra el texto del estado vacío', () => {
    const html = renderToStaticMarkup(<Gallery photos={[]} />);
    expect(html).toContain('Sin fotografías');
  });

  it('una foto sin url muestra el texto del estado vacío', () => {
    const html = renderToStaticMarkup(<Gallery photos={[{ url: '' }]} />);
    expect(html).toContain('Sin fotografías');
  });
});
