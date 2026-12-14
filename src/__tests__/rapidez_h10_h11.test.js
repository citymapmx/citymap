import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { rowsFingerprint, sameRows } from '../lib/rowsFingerprint.js';

// Rapidez H10 + H11 (10 dic 2026, análisis ~/workspace/citymap-analisis-rapidez/REPORTE.md
// y re-medición REPORTE-POST658.md):
// H10 — la ficha/evento en enlace frío pedía su dato propio DESPUÉS de
// la oleada de la home (~220 KB): su fila de 1,4 KB se pedía a los 7,1 s
// (ficha) y 9,5 s (evento). Ahora se pide EN PARALELO con loadData y la
// vista monta en cuanto resuelve su propio dato (3–5 s antes, sin cambio
// visual: el resolver es el mismo, solo el orden).
// H11 — la revalidación diferida re-publicaba las listas aunque nada
// hubiera cambiado y las remezclaba tras el montaje. Ahora solo se
// publica lo que cambió (huella id+updated_at, o JSON para tablas chicas).
// NO se espacia la oleada a 30 s: la promesa de loadData alimenta
// setAuthChecked/perfil/favoritos en el arranque y retrasarla 30 s en
// visita repetida sería una regresión; el salto por identidad logra las
// listas estables sin ese costo.

function read(rel) {
  return readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', rel), 'utf8');
}

const biz = (id, updated_at, extra = {}) => ({ id, updated_at, name: `Negocio ${id}`, ...extra });
const ev = (id, updated_at) => ({ id, updated_at, title: `Evento ${id}` });

describe('H11: rowsFingerprint / sameRows', () => {
  it('mismas filas (id+updated_at) son iguales aunque cambie otro campo', () => {
    // El contrato: updated_at es la señal de cambio (se mantiene en base).
    expect(sameRows([biz('a', '2026-12-10T10:00:00Z', { name: 'Viejo' })], [biz('a', '2026-12-10T10:00:00Z', { name: 'Nuevo' })])).toBe(true);
    expect(rowsFingerprint([ev('e1', '2026-12-10T14:14:02Z')])).toBe('e1@2026-12-10T14:14:02Z');
  });

  it('cambia si cambia updated_at, si hay un alta, una baja o un reorden', () => {
    const base = [biz('a', '2026-12-10T10:00:00Z'), biz('b', '2026-12-09T06:00:00Z')];
    expect(sameRows(base, [biz('a', '2026-12-10T11:00:00Z'), biz('b', '2026-12-09T06:00:00Z')])).toBe(false);
    expect(sameRows(base, [...base, biz('c', '2026-12-10T10:00:00Z')])).toBe(false);
    expect(sameRows(base, [base[0]])).toBe(false);
    expect(sameRows(base, [base[1], base[0]])).toBe(false);
  });

  it('misma referencia y vacíos son iguales; longitudes distintas o no-arrays no', () => {
    const rows = [biz('a', '2026-12-10T10:00:00Z')];
    expect(sameRows(rows, rows)).toBe(true);
    expect(sameRows([], [])).toBe(true);
    expect(sameRows(rows, [])).toBe(false);
    expect(sameRows(null, [])).toBe(false);
    expect(sameRows(rows, null)).toBe(false);
    expect(rowsFingerprint(null)).toBeNull();
    expect(rowsFingerprint([])).toBe('');
  });

  it('sin updated_at compara por JSON si son pocas filas', () => {
    const a = [{ id: 'b1', active: true }, { id: 'b2', active: false }];
    expect(sameRows(a, [{ id: 'b1', active: true }, { id: 'b2', active: false }])).toBe(true);
    expect(sameRows(a, [{ id: 'b1', active: false }, { id: 'b2', active: false }])).toBe(false);
    expect(rowsFingerprint(a)).toBe(JSON.stringify(a));
  });

  it('sin updated_at y muchas filas la huella es null (= distinto, se publica como hoy)', () => {
    const many = Array.from({ length: 150 }, (_, i) => ({ id: `x${i}`, name: `Fila ${i}` }));
    const copy = many.map((r) => ({ ...r }));
    expect(rowsFingerprint(many)).toBeNull();
    expect(sameRows(many, copy)).toBe(false);
  });
});

describe('H10: la ficha/evento se resuelve en paralelo con loadData', () => {
  const app = read('App.jsx');
  const bootStart = app.indexOf('const [u] = await Promise.all([');
  // La rama de abajo es la SEGUNDA aparición de `if (urlB) {` (la primera
  // es la continuación que arranca antes del Promise.all).
  const branchStart = app.indexOf('if (urlB) {', bootStart);

  it('el fetch del enlace profundo arranca ANTES de esperar a loadData', () => {
    expect(bootStart).toBeGreaterThan(0);
    const fetchPos = app.indexOf('deepLinkPromise = (async () => {');
    expect(fetchPos).toBeGreaterThan(0);
    expect(fetchPos).toBeLessThan(bootStart);
    // Y el setSelected de la ficha ocurre en esa continuación, no tras loadData.
    expect(app.indexOf('setSelected(parsedB)')).toBeLessThan(bootStart);
    expect(app.indexOf('setSelectedEvent(r[0])')).toBeLessThan(bootStart);
  });

  it('la rama de abajo solo espera la promesa ya arrancada (no vuelve a pedir)', () => {
    const branch = app.slice(branchStart, app.indexOf('} else if (initialJoinParam.current) {', branchStart));
    expect(branch).toContain('await deepLinkPromise;');
    expect(branch).not.toContain('dbService.getBusinesses');
    expect(branch).not.toContain('dbService.getEvents');
  });

  it('el resolver conserva sus fallbacks y sus salidas (mismo comportamiento, otro orden)', () => {
    const early = app.slice(0, bootStart);
    // Negocio: búsqueda por nombre si el slug no existe.
    expect(early).toContain('?name=ilike.*${searchName}*&status=eq.approved');
    // Negocio no encontrado -> inicio; error de red -> inicio.
    expect(early).toContain('else navigate("home")');
    // Evento: reintento con la ciudad antepuesta y búsqueda por título.
    expect(early).toContain('?slug=eq.${citySlug}-${urlEv}');
    expect(early).toContain('?title=ilike.*${searchName}*&status=eq.approved');
    // La búsqueda por título nunca abre un privado.
    expect(early).toContain("r.filter((ev) => ev.visibility !== 'private')");
    // Evento no encontrado -> página «no disponible», sin redirigir.
    expect(early).toContain("setEventNotFound({ slug: urlEv, city: initialParams.current.citySlug || '' })");
    // Evento de otra ciudad -> cambia de ciudad y carga sus datos.
    expect(early).toContain('setActiveCity(r[0].city_slug)');
    // El conteo de la visita por enlace directo sigue siendo uno solo.
    expect(early).toContain('trackDeepLinkView(parsedB.id)');
    // La guarda de ruta y el fin de la resolución viven en la continuación.
    expect(early).toContain('window.location.pathname !== deepLinkPathname');
    expect(app.match(/finally \{ setResolvingDeepLink\(false\); \}/g)).toHaveLength(2);
  });
});

describe('H11: la revalidación solo publica lo que cambió', () => {
  const store = read('store/useDataStore.js');

  it('los SELECT de pines, eventos y experiencias traen updated_at (huella H11)', () => {
    expect(store).toContain('active,updated_at"');
    expect(store).toContain('booking_config,updated_at"');
    expect(store).toContain('created_at,updated_at,slug');
    expect(store).toContain('subcategory,price,updated_at"');
  });

  it('sameRows se usa en todas las publicaciones de la oleada', () => {
    expect(store).toContain("import { sameRows } from '../lib/rowsFingerprint.js'");
    expect(store).toContain('sameRows(get().mapPins, initialPins)');
    expect(store).toContain('sameRows(get().cityPins, pins)');
    expect(store).toContain('sameRows(get().events, validEvents)');
    // Fase 2 publica por fuente al llegar (14 dic 2026): el mismo
    // sameRows, dentro de publishSecondary para las cuatro tablas.
    expect(store).toContain('if (sameRows(get()[key], rows)) return;');
    expect(store).toContain("publishSecondary('experiences', 'ex', rows)");
    expect(store).toContain("publishSecondary('raffles', 'r', rows)");
    expect(store).toContain("publishSecondary('promos', 'p', rows)");
    expect(store).toContain("publishSecondary('coupons', 'c', rows)");
    expect(store).toContain('sameRows(get().banners, banners)');
    expect(store).toContain('sameRows(get().cityCats, cc)');
    expect(store).toContain('sameRows(get().cats, cats)');
    expect(store).toContain('sameRows(get().cities, ci)');
  });

  it('homeSecondaryCity se fija aunque los eventos sean idénticos (la rueda no espera)', () => {
    const phase1 = store.slice(store.indexOf('Fase 1 — eventos'), store.indexOf('Fase 2 — experiences'));
    expect(phase1).toContain('updates.homeSecondaryCity = targetCity;');
    expect(phase1).toContain('sameRows(get().events, validEvents)');
  });

  it('un set() vacío de la oleada core no avisa a los suscriptores', () => {
    expect(store).toContain('if (Object.keys(stateUpdates).length > 0) set(stateUpdates);');
  });

  it('googleRatings no se re-publica si el mapa es idéntico (y no se toca su refresco)', () => {
    expect(store).toContain('Object.entries(map).sort()');
    expect(store).toContain('Object.entries(get().googleRatings).sort()');
    expect(store).toContain('set(same ? { googleRatingsLoaded: true } : { googleRatings: map, googleRatingsLoaded: true });');
  });

  it('la oleada NO se espacia a 30 s: su promesa alimenta setAuthChecked/perfil/favoritos', () => {
    expect(store).toContain('const REVALIDATION_IDLE_TIMEOUT_MS = 1500;');
  });
});
