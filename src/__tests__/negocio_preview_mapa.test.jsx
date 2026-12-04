// Preview del mapa en la ficha del negocio (29 nov 2026, Jonathan:
// «Imagen guardada con el emoji encima», generación en tandas de 100).
// La preview es una imagen estática GUARDADA en Storage, no una petición
// a Google por vista: la ficha solo pinta la imagen guardada con el
// emoji del negocio encima, y si no hay imagen, la ficha queda como hoy.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  MAP_PREVIEW_BATCH_SIZE,
  buildStaticMapUrl,
  emptyManifest,
  hasMapCoords,
  isGenerated,
  mapPreviewFileName,
  mapPreviewUrl,
  pendingBusinesses,
  recordFailed,
  recordGenerated,
  sliceBatch,
} from '../lib/businessMapPreview.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const SB = 'https://dpkjxhjkzdlkvyotoeai.supabase.co';

describe('nombre y URL de la imagen guardada', () => {
  it('el archivo es <slug>-map.webp en cityguide', () => {
    expect(mapPreviewFileName({ slug: 'guadalajara-cafe-palreal' })).toBe('guadalajara-cafe-palreal-map.webp');
  });

  it('sin slug usa el id', () => {
    expect(mapPreviewFileName({ id: 'abc-123' })).toBe('abc-123-map.webp');
  });

  it('sin slug ni id no hay imagen posible', () => {
    expect(mapPreviewFileName({})).toBeNull();
    expect(mapPreviewFileName(null)).toBeNull();
  });

  it('la URL pública apunta a Storage, no a Google', () => {
    const url = mapPreviewUrl({ slug: 'guadalajara-cafe-palreal' }, SB);
    expect(url).toBe(`${SB}/storage/v1/object/public/media/cityguide/guadalajara-cafe-palreal-map.webp`);
    expect(url).not.toContain('googleapis');
  });

  it('sin base de Supabase no hay URL', () => {
    expect(mapPreviewUrl({ slug: 'x' }, '')).toBeNull();
  });
});

describe('URL de Static Maps (solo la usa el script, nunca el cliente)', () => {
  it('lleva centro, zoom y tamaño, SIN marcador (el pin rojo se asomaba detrás del emoji)', () => {
    const url = buildStaticMapUrl({ lat: 20.6597, lng: -103.3496, key: 'TESTKEY' });
    expect(url).toContain('maps.googleapis.com/maps/api/staticmap');
    expect(url).toContain('center=20.6597%2C-103.3496');
    expect(url).not.toContain('markers');
    expect(url).toContain('zoom=16');
    expect(url).toContain('size=640x360');
  });

  it('sin llave o sin coordenadas no hay URL', () => {
    expect(buildStaticMapUrl({ lat: 20.6, lng: -103.3, key: '' })).toBeNull();
    expect(buildStaticMapUrl({ lat: null, lng: -103.3, key: 'TESTKEY' })).toBeNull();
    expect(buildStaticMapUrl({ lat: 'x', lng: -103.3, key: 'TESTKEY' })).toBeNull();
  });
});

describe('tandas de 100 y manifiesto', () => {
  const list = Array.from({ length: 250 }, (_, i) => ({ slug: `negocio-${i}`, lat: 20.6, lng: -103.3 }));

  it('la tanda es de 100 por defecto', () => {
    expect(MAP_PREVIEW_BATCH_SIZE).toBe(100);
    expect(sliceBatch(list)).toHaveLength(100);
    expect(sliceBatch(list, 100)).toHaveLength(100);
    expect(sliceBatch(list, 200)).toHaveLength(50);
    expect(sliceBatch(list, 250)).toHaveLength(0);
  });

  it('los pendientes saltan los ya generados y los sin coordenadas', () => {
    const manifest = recordGenerated(emptyManifest(), 'negocio-0', { file: 'cityguide/negocio-0-map.webp' });
    const withNoCoords = [...list, { slug: 'sin-coords' }, { slug: 'negocio-1', lat: null, lng: -103.3 }];
    const pending = pendingBusinesses(withNoCoords, manifest);
    // 250 con coords menos negocio-0 (ya generado); 'sin-coords' y el
    // duplicado de negocio-1 sin lat quedan fuera.
    expect(pending).toHaveLength(249);
    expect(pending.find((b) => b.slug === 'negocio-0')).toBeUndefined();
    expect(pending.find((b) => b.slug === 'sin-coords')).toBeUndefined();
  });

  it('con --force se regeneran las existentes', () => {
    const manifest = recordGenerated(emptyManifest(), 'negocio-0', { file: 'cityguide/negocio-0-map.webp' });
    expect(pendingBusinesses(list, manifest, { force: true })).toHaveLength(250);
  });

  it('el manifiesto registra generadas y fallidas', () => {
    let m = emptyManifest();
    expect(isGenerated(m, 'negocio-0')).toBe(false);
    m = recordGenerated(m, 'negocio-0', { file: 'cityguide/negocio-0-map.webp' });
    expect(isGenerated(m, 'negocio-0')).toBe(true);
    m = recordFailed(m, 'negocio-1', 'HTTP 500');
    expect(m.failed['negocio-1'].error).toBe('HTTP 500');
    // Al generarse después, sale de fallidas.
    m = recordGenerated(m, 'negocio-1', { file: 'cityguide/negocio-1-map.webp' });
    expect(m.failed['negocio-1']).toBeUndefined();
    expect(isGenerated(m, 'negocio-1')).toBe(true);
  });

  it('hasMapCoords exige lat y lng numéricos', () => {
    expect(hasMapCoords({ lat: 20.6, lng: -103.3 })).toBe(true);
    expect(hasMapCoords({ lat: '20.6', lng: '-103.3' })).toBe(true);
    expect(hasMapCoords({ lat: null, lng: -103.3 })).toBe(false);
    expect(hasMapCoords({})).toBe(false);
  });
});

describe('la ficha con la preview', () => {
  const detail = read('../views/DetailView.jsx');
  const preview = read('../components/detail/BusinessMapPreview.jsx');

  it('DetailView monta la preview en la fila de Ubicación', () => {
    expect(detail).toContain('BusinessMapPreview');
    expect(detail).toContain('business={business} cats={cats} T={T} onOpenMap={() => { setMapPin(business); setMapFullScreen(true); navigate("map"); }}');
  });

  it('la preview usa el mismo emoji que el pin del mapa', () => {
    expect(preview).toContain('bizEmoji(business');
  });

  it('sin imagen guardada no pinta nada: solo onError la esconde (null); nunca display:none, la imagen sí es lazy (S1)', () => {
    // Bug de la #523 (2 dic 2026): `display: none` hasta onLoad con la
    // imagen en lazy = la imagen nunca se descarga y la preview queda
    // invisible para siempre. El botón siempre se renderiza y la
    // imagen entra con fundido; solo el fallo la esconde. El lazy es
    // seguro ahora (ficha lenta S1): el botón nunca es display:none,
    // así que la imagen intersecta el viewport al hacer scroll.
    expect(preview).not.toContain("display: loaded ? 'block' : 'none'");
    // El comentario explica el bug citando el código viejo, así que el
    // lazy se verifica sobre la etiqueta <img> misma, no sobre
    // todo el archivo. (El comentario menciona `<img>` en texto, así
    // que se busca el <img> real por su src={url}.)
    const imgStart = preview.lastIndexOf('<img', preview.indexOf('src={url}'));
    const imgTag = preview.slice(imgStart, preview.indexOf('/>', imgStart));
    expect(imgTag).toContain('loading="lazy"');
    expect(imgTag).toContain('decoding="async"');
    expect(preview).toContain("display: 'block'");
    expect(preview).toContain('opacity: loaded ? 1 : 0');
    expect(preview).toContain('onLoad={() => setLoaded(true)}');
    expect(preview).toContain('onError={() => setFailed(true)}');
    expect(preview).toContain('if (!business || !url || failed) return null');
  });

  it('tocar la preview abre NUESTRO mapa, no Cómo llegar', () => {
    expect(preview).toContain('onClick={(e) => onOpenMap?.(e)}');
    expect(preview).not.toContain('onOpenDirections');
    expect(preview).not.toContain('goDir');
  });

  it('el cliente nunca pide nada a Google para la preview', () => {
    expect(preview).not.toContain('googleapis');
    expect(preview).not.toContain('fetch(');
    expect(detail).not.toContain('staticmap');
  });
});

describe('el script de generación', () => {
  const script = read('../../scripts/generate-business-map-previews.mjs');

  it('genera en tandas de 100 con manifiesto y sin regenerar', () => {
    expect(script).toContain('MAP_PREVIEW_BATCH_SIZE');
    expect(script).toContain('--batch');
    expect(script).toContain('--offset');
    expect(script).toContain('--manifest');
    expect(script).toContain('pendingBusinesses(');
    expect(script).toContain('--force');
  });

  it('tiene modo --dry-run que no sube ni toca el manifiesto', () => {
    expect(script).toContain('--dry-run');
    expect(script).toContain('dryRun');
  });

  it('no corre solo por importarlo (solo ejecución directa)', () => {
    expect(script).toContain('fileURLToPath(import.meta.url)');
    expect(script).toContain('process.argv[1]');
  });

  it('avisa claro si Supabase está restringido (402) y no genera a ciegas', () => {
    expect(script).toContain('402');
    expect(script).toContain('2 dic');
  });

  it('no trae la llave de Google escrita en el archivo', () => {
    expect(script).not.toContain('AIza');
    expect(script).toContain('GMAPS_KEY');
  });

  it('sube a Storage con x-upsert y caché de 1 año, como las fotos', () => {
    expect(script).toContain("x-upsert': 'true'");
    expect(script).toContain('max-age=31536000');
    expect(script).toContain('/storage/v1/object/media/cityguide/');
  });
});
