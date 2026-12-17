import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { topLugaresCandidates, LUGARES_CANDIDATOS_N } from '../lib/lugaresIncreibles.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Fluidez 3ª pasada (28 nov 2026): los 3 hallazgos NUEVOS medios.
// N1 «Cerca de ti» (loadNearbyBusinesses), N3 loadTopLugares derivado de
// cityPins, N2 Antojos con la hora congelada. M16 (banner) y M17
// (Bunny) quedan FUERA por decisión de Jonathan («Solo los 3 nuevos»).

describe('N1 «Cerca de ti»: el vacío queda cacheado y el fallback es ligero', () => {
  const fnSrc = () => {
    const store = read('../store/useDataStore.js');
    const fnAt = store.indexOf('loadNearbyBusinesses: async');
    const fnEnd = store.indexOf('loadData:', fnAt);
    return store.slice(fnAt, fnEnd);
  };

  it('la guarda de caché es solo por clave (también con 0 cercanos)', () => {
    const src = fnSrc();
    // Misma celda: no se re-pide, salvo que el pool local mejorara
    // (fluidez 4ª pasada, nº 2: de los 20 por plan a la ciudad completa).
    expect(src).toContain('if (get().nearbyBusinessesKey === key) {');
    expect(src).toContain('shouldRecomputeNearby');
    expect(src).not.toContain('nearbyBusinesses.length > 0');
    // El vacío se publica con su clave, así que la siguiente llamada
    // con la misma celda ya no re-dispara la consulta.
    expect(src).toContain("set({ nearbyBusinesses: [], nearbyBusinessesKey: key, nearbyBusinessesPool: 'network' })");
  });

  it('el fallback pide primero solo id+lat+lng y luego las completas de los 20', () => {
    const src = fnSrc();
    // Paso 1: ligero (sin photos, schedule ni booking_config).
    expect(src).toContain('?select=id,lat,lng&status=eq.approved');
    expect(src).toContain('lat=gte.');
    expect(src).toContain('lng=lte.');
    // Paso 2: columnas completas solo de los más cercanos.
    expect(src).toContain('id=in.(');
    // El único limit=1000 es el del paso ligero; las filas pesadas ya
    // no se descargan enteras para quedarse con 20.
    expect(src.match(/limit=1000/g)).toHaveLength(1);
    expect(src.indexOf('select=id,lat,lng')).toBeLessThan(src.indexOf('limit=1000'));
    expect(src.indexOf('limit=1000')).toBeLessThan(src.indexOf('id=in.('));
    // Sin filtro de ciudad: es por distancia, no por ciudad.
    expect(src).not.toContain('getCityFilterEq');
  });

  it('HomeView re-dispara cuando llegan los cityPins (fluidez 4ª pasada, nº 2)', () => {
    const home = read('../views/HomeView.jsx');
    // La regla de la 3ª pasada se mantiene: no existe cityPinsCount.
    // Lo que cambia en la 4ª es intencional: el efecto depende de
    // `cityPins.length` para que el loader re-evalúe con la ciudad
    // completa cuando llega (antes la lista se quedaba calculada con
    // los 20 por plan hasta moverse 50 m).
    expect(home).not.toContain('cityPinsCount');
    const at = home.indexOf('loadNearbyBusinesses(userCoords.lat');
    const effect = home.slice(home.lastIndexOf('React.useEffect', at), home.indexOf(']);', at) + 2);
    expect(effect).toContain('[userCoords, cityPinsLength, loadNearbyBusinesses]');
  });
});

describe('N3 topLugaresCandidates: mismo top 10 que la consulta vieja', () => {
  const lugar = (over = {}) => ({
    id: over.id || `l-${Math.random().toString(36).slice(2, 8)}`,
    name: over.name || 'Lugar',
    category: over.category || 'lugares',
    photos: over.photos ?? [{ url: 'https://example.org/foto.jpg' }],
    rating: over.rating ?? 4.5,
    review_count: over.review_count ?? 10,
    ...over,
  });

  it('ordena por rating DESC, desempate review_count DESC', () => {
    const rows = topLugaresCandidates([
      lugar({ id: 'a', rating: 4.8, review_count: 100 }),
      lugar({ id: 'b', rating: 5.0, review_count: 1 }),
      lugar({ id: 'c', rating: 4.8, review_count: 500 }),
      lugar({ id: 'd', rating: 4.9, review_count: 1 }),
    ]);
    expect(rows.map((b) => b.id)).toEqual(['b', 'd', 'c', 'a']);
  });

  it('los sin rating van al final (nulls last), como rating.desc.nullslast', () => {
    const rows = topLugaresCandidates([
      lugar({ id: 'a', rating: null, review_count: 9999 }),
      lugar({ id: 'b', rating: 4.0, review_count: 1 }),
      lugar({ id: 'c', rating: null, review_count: 5 }),
    ]);
    expect(rows.map((b) => b.id)).toEqual(['b', 'a', 'c']);
  });

  it('corta en 10 y excluye lo que no es lugares', () => {
    const many = Array.from({ length: 12 }, (_, i) => lugar({ id: `l-${i}`, rating: 5.0 - i * 0.01 }));
    many.push(lugar({ id: 'r-1', category: 'restaurantes', rating: 5.0, review_count: 99999 }));
    const rows = topLugaresCandidates(many);
    expect(rows).toHaveLength(LUGARES_CANDIDATOS_N);
    expect(rows.map((b) => b.id)).not.toContain('r-1');
    expect(rows[0].id).toBe('l-0');
  });

  it('no filtra por foto ni rating: eso lo hace topLugaresIncreibles después', () => {
    const rows = topLugaresCandidates([
      lugar({ id: 'a', photos: [], rating: 5.0 }),
      lugar({ id: 'b', photos: [{ url: 'https://example.org/b.jpg' }], rating: null }),
    ]);
    expect(rows.map((b) => b.id)).toEqual(['a', 'b']);
  });

  it('acepta rating como texto con coma decimal', () => {
    const rows = topLugaresCandidates([
      lugar({ id: 'a', rating: '4,9', review_count: 1 }),
      lugar({ id: 'b', rating: 4.8, review_count: 1 }),
    ]);
    expect(rows.map((b) => b.id)).toEqual(['a', 'b']);
  });
});

describe('N2 Antojos: los memos dependen de la hora y el GPS', () => {
  it('timeBasedListsMemo usa la hora por firma y depende de ella y de userCoords', () => {
    const home = read('../views/HomeView.jsx');
    const at = home.indexOf('const timeBasedListsMemo');
    const end = home.indexOf('const antojosGroups', at);
    const src = home.slice(at, end);
    // Tanda 3 (hallazgo 8): reloj por firma — hora (nowHour) y
    // estados abierto/cerrado (openSig) en vez de `now` cada minuto.
    expect(src).toContain('const h = nowHour;');
    expect(src).not.toContain('new Date().getHours()');
    // 16 dic 2026: además depende de que el pool completo esté listo
    // (timeFullPoolReady/timeListWaiting) para no pintar con el corto.
    expect(src).toContain('[mapPins, timeBasedBiz, activeCity, nowHour, openSig, userCoords, timeFullPoolReady, timeListWaiting]');
  });

  it('antojosGroups depende de la firma de abiertos y userCoords', () => {
    const home = read('../views/HomeView.jsx');
    const at = home.indexOf('const antojosGroups');
    const end = home.indexOf('const activeBannersMemo', at);
    const src = home.slice(at, end);
    expect(src).toContain('[mapPins, timeBasedBiz, activeCity, isOpen, openSig, userCoords]');
  });
});
