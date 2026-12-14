// Entrada rápida + cierre de evento (13 dic 2026, Jonathan: «Ya entro
// pero tardó muchísimo» y «al cerrar un evento aparece mucho Algo
// salió mal / Reintentar»).
//
// Tardanza: con la caché completa, el arranque en «/» esperaba la
// revalidación diferida (idle hasta 1,5 s + oleada de red) y cinco
// consultas del usuario antes de soltar el splash, aunque el
// fast-path H2 ya hubiera restaurado y pintado la ciudad. El Admin
// bloqueaba hasta su Inicio (sin datos) tras 13 tablas, con la
// actividad paginada en serie. Las experiencias traían las
// descripciones completas en el arranque (131 de 142 KB gzip en
// Guadalajara) sin que el inicio las pinte.
//
// Error al cerrar: la ruta del evento montaba DetailView (ficha de
// NEGOCIO) tras el modal; sin negocio seleccionado su firma de reloj
// llamaba getSmartScheduleInfo(undefined) → TypeError en render →
// ErrorBoundary sustituía Eventos tras el modal y la tarjeta se
// revelaba al cerrar.
import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { isBootFastPathReady } from '../lib/bootGate.js';
import { ADMIN_TAB_TABLES, isAdminTabReady, fetchAnalyticsPages } from '../lib/adminLoad.js';
import { getSmartScheduleInfo, isOpenNow } from '../lib/utils.js';
import { useDataStore } from '../store/useDataStore.js';
import { sb } from '../lib/supabase.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

describe('arranque: el splash no espera la revalidación con caché completa', () => {
  const ready = { dbReady: true, homeCoreCity: 'guadalajara', mapPinsCity: 'guadalajara', initialBizCount: 120 };

  it('gate completo de la ciudad guardada → listo sin red', () => {
    expect(isBootFastPathReady(ready, 'guadalajara')).toBe(true);
  });

  it('en frío o con caché incompleta se sigue esperando la red', () => {
    expect(isBootFastPathReady({ ...ready, dbReady: false }, 'guadalajara')).toBe(false);
    expect(isBootFastPathReady({ ...ready, homeCoreCity: null }, 'guadalajara')).toBe(false);
    expect(isBootFastPathReady({ ...ready, mapPinsCity: null }, 'guadalajara')).toBe(false);
    expect(isBootFastPathReady({ ...ready, initialBizCount: null }, 'guadalajara')).toBe(false);
    expect(isBootFastPathReady(ready, 'zapopan')).toBe(false);
    expect(isBootFastPathReady(ready, null)).toBe(false);
    expect(isBootFastPathReady(null, 'guadalajara')).toBe(false);
  });

  it('App no espera loadData ni los datos del usuario con fast-path (salvo ?manage=)', () => {
    const app = read('../App.jsx');
    expect(app).toContain('if (!isBootFastPathReady(useDataStore.getState(), savedCitySlug)) {');
    expect(app).toContain('await loadPromise;');
    expect(app).toContain('loadPromise.catch(() => {});');
    expect(app).toContain('const myBizLoaded = initialManageParam.current');
    expect(app).toContain('? await userDataPromise.catch(() => [])');
  });
});

describe('Admin progresivo: cada pestaña espera solo sus tablas', () => {
  it('Inicio y Push no esperan ninguna tabla', () => {
    expect(ADMIN_TAB_TABLES.welcome).toEqual([]);
    expect(isAdminTabReady('welcome', new Set())).toBe(true);
    expect(isAdminTabReady('push', new Set())).toBe(true);
  });

  it('Actividad espera negocios y actividad, no eventos ni reservas', () => {
    expect(isAdminTabReady('activity', new Set(['businesses']))).toBe(false);
    expect(isAdminTabReady('activity', new Set(['businesses', 'analytics']))).toBe(true);
  });

  it('AdminPanel publica por tabla y el esqueleto es por pestaña', () => {
    const panel = read('../components/AdminPanel.jsx');
    expect(panel).toContain('const publishTable = async (t) => {');
    // 14 dic 2026: el esqueleto ya no depende del flag global de
    // carga (al cambiar de pestaña pintaba vacía un instante).
    expect(panel).toContain('const tabLoading = !isAdminTabReady(tab, loadedTables);');
    // Actividad fusionada no se bloquea entera: las visitas de
    // arriba entran sin esperar las tablas de negocios.
    expect(panel).toContain('const showTabSkeleton = tabLoading && tab !== "activity";');
    expect(panel).toContain('{showTabSkeleton &&');
    expect(panel).not.toContain('setData(Object.assign({}, ...patches));');
  });
});

describe('actividad del Admin en paralelo especulativo', () => {
  const page = (offset, n) => Array.from({ length: n }, (_, i) => ({ id: offset + i }));

  it('una página corta corta la lectura y descarta las especulativas', async () => {
    const calls = [];
    const rows = await fetchAnalyticsPages(async (offset, limit) => {
      calls.push(offset);
      return page(offset, offset === 1000 ? 300 : limit);
    });
    expect(rows).toHaveLength(1300);
    expect(rows[1299].id).toBe(1299);
    // Primera ronda: 4 páginas en paralelo, no una a una.
    expect(calls).toEqual([0, 1000, 2000, 3000]);
  });

  it('historia vacía: una ronda y cero filas', async () => {
    const rows = await fetchAnalyticsPages(async () => []);
    expect(rows).toEqual([]);
  });

  it('un fallo antes del final propaga, no publica parcial como total', async () => {
    await expect(fetchAnalyticsPages(async (offset, limit) => {
      if (offset === 1000) throw new Error('red');
      return page(offset, limit);
    })).rejects.toThrow('red');
  });
});

describe('experiencias ligeras en el arranque', () => {
  it('el select del arranque ya no trae descripciones', () => {
    const store = read('../store/useDataStore.js');
    const select = store.match(/const EXPERIENCES_SELECT = "([^"]+)";/)?.[1] || '';
    expect(select).not.toContain('description');
    expect(select).toContain('title');
    expect(select).toContain('gallery');
  });

  it('Revista pide las descripciones al abrirse (búsqueda por cuerpo)', () => {
    const trips = read('../components/TripsView.jsx');
    expect(trips).toContain('loadExperienceDescriptions()');
  });

  it('loadExperienceDescriptions pide solo las que faltan y las fusiona', async () => {
    useDataStore.setState({
      experiences: [
        { id: 'a', title: 'Con cuerpo ya' },
        { id: 'b', title: 'Ya completa', description: 'texto', description_en: null },
      ],
    });
    const get = vi.spyOn(sb, 'get').mockResolvedValue([
      { id: 'a', description: 'cuerpo A', description_en: 'body A' },
    ]);
    try {
      await useDataStore.getState().loadExperienceDescriptions();
      expect(get).toHaveBeenCalledTimes(1);
      expect(get.mock.calls[0][1]).toContain('id=in.(a)');
      const ex = useDataStore.getState().experiences;
      expect(ex.find((e) => e.id === 'a').description).toBe('cuerpo A');
      expect(ex.find((e) => e.id === 'b').description).toBe('texto');
      // Ya completas: no se vuelve a pedir.
      await useDataStore.getState().loadExperienceDescriptions();
      expect(get).toHaveBeenCalledTimes(1);
    } finally {
      get.mockRestore();
    }
  });
});

describe('cierre de evento sin «Algo salió mal»', () => {
  it('horario sin negocio no truena', () => {
    expect(() => getSmartScheduleInfo(undefined)).not.toThrow();
    expect(getSmartScheduleInfo(undefined).hidden).toBe(true);
    expect(getSmartScheduleInfo(null).hidden).toBe(true);
    expect(isOpenNow(undefined)).toBe(false);
    expect(isOpenNow(null)).toBe(false);
  });

  it('la ruta del evento no monta la ficha de negocio tras el modal', () => {
    const router = read('../router/AppRouter.jsx');
    expect(router).toContain('<Route path="/evento/:slug" element={null} />');
    expect(router).toContain('<Route path="/evento/:city/:slug" element={null} />');
    expect(router).not.toContain('path="/evento/:slug" element={<DetailView');
    expect(router).not.toContain('path="/evento/:city/:slug" element={<DetailView');
    // El negocio («Ofrecido por» desde el evento) sigue con su ficha.
    expect(router).toContain('<Route path="/:city/:slug" element={<DetailView />} />');
  });
});
